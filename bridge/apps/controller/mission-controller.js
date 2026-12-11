import crypto from 'node:crypto';
import { createMission } from '../../packages/domain/index.js';

export class MissionController {
  constructor({ database, github, copilot, config = {} }) {
    this.database = database;
    this.github = github;
    this.copilot = copilot;
    this.maxAttempts = Number(config.maxAttempts || 3);
    this.timeoutMs = Number(config.taskTimeoutMs || 60 * 60 * 1000);
  }

  create(input) {
    const existing = input.idempotencyKey
      ? this.database.getMissionByIdempotencyKey(input.idempotencyKey)
      : null;
    if (existing) return { mission: existing, duplicate: true };
    const mission = createMission({
      ...input,
      maxAttempts: input.maxAttempts ?? this.maxAttempts
    });
    const saved = this.database.createMission(mission);
    this.database.enqueueOutbox({
      aggregateType: 'mission',
      aggregateId: mission.id,
      eventType: 'mission.created',
      payload: { missionId: mission.id, idempotencyKey: mission.idempotencyKey }
    });
    return { mission: saved, duplicate: false };
  }

  queue(id) {
    return this.database.transitionMission(id, 'QUEUED', 'Mission ready for dispatch');
  }

  async dispatch(id) {
    const mission = this.database.getMission(id);
    if (!mission) throw new Error(`Mission not found: ${id}`);
    if (mission.state !== 'CREATED' && mission.state !== 'QUEUED') {
      throw new Error(`Mission cannot be dispatched from ${mission.state}`);
    }
    if (mission.dispatchCount >= mission.maxDispatches) {
      return this.database.transitionMission(id, 'BLOCKED', 'Maximum dispatch count reached');
    }
    if (mission.attemptCount >= mission.maxAttempts) {
      return this.database.transitionMission(id, 'BLOCKED', 'Maximum attempt count reached');
    }

    this.queue(id);
    const prompt = [
      `Mission ID: ${mission.id}`,
      `Title: ${mission.title}`,
      `Objective: ${mission.objective}`,
      'Acceptance criteria:',
      ...mission.acceptanceCriteria.map((criterion, index) => `${index + 1}. ${criterion}`),
      'Repository constraints:',
      '- Preserve existing Xitos Production behavior.',
      '- Do not alter character JSON files or production assets.',
      '- Use an independent branch.',
      '- Open or update a pull request.',
      '- Do not merge, deploy, delete data, or change permissions/secrets.',
      '- Add verification evidence and tests for changed behavior.'
    ].join('\n');

    try {
      const result = await this.copilot.dispatch({
        mission,
        prompt,
        baseRef: mission.baseRef
      });
      this.database.incrementDispatch(id);
      this.database.setExternalReferences(id, { copilotTaskId: result.taskId });
      this.database.createTask({
        id: crypto.randomUUID(),
        missionId: id,
        kind: 'copilot-agent-task',
        prompt,
        baseRef: mission.baseRef,
        copilotTaskId: result.taskId,
        state: result.state,
        attempt: mission.attemptCount + 1,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      });
      this.database.enqueueOutbox({
        aggregateType: 'mission',
        aggregateId: id,
        eventType: 'mission.dispatched',
        payload: { missionId: id, copilotTaskId: result.taskId }
      });
      const dispatched = this.database.transitionMission(id, 'DISPATCHED', 'Copilot task dispatched', {
        copilotTaskId: result.taskId
      });
      return dispatched;
    } catch (error) {
      if (error.code === 'COPILOT_AUTH_BLOCKED') {
        return this.database.transitionMission(id, 'BLOCKED', error.message, { lastError: error.message });
      }
      this.database.incrementDispatch(id);
      const updated = this.database.transitionMission(id, 'FAILED', error.message, { lastError: error.message });
      this.database.createTask({
        id: crypto.randomUUID(),
        missionId: id,
        kind: 'copilot-agent-task',
        prompt,
        baseRef: mission.baseRef,
        state: 'failed',
        attempt: mission.attemptCount + 1,
        error: error.message,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      });
      return updated;
    }
  }

  async reconcile(id) {
    const mission = this.database.getMission(id);
    if (!mission) throw new Error(`Mission not found: ${id}`);
    if (mission.copilotTaskId) {
      try {
        const task = await this.copilot.status(mission.copilotTaskId);
        const state = String(task?.state || task?.status || '').toLowerCase();
        if (['in_progress', 'running'].includes(state) && mission.state !== 'IN_PROGRESS') {
          if (mission.state === 'DISPATCHED') {
            return this.database.transitionMission(id, 'IN_PROGRESS', 'Copilot task is running');
          }
        }
        if (['failed', 'timed_out', 'cancelled'].includes(state)) {
          return this.database.transitionMission(id, 'FAILED', `Copilot task state: ${state}`);
        }
      } catch (error) {
        this.database.transitionMission(id, 'BLOCKED', `Reconciliation blocked: ${error.message}`);
      }
    }
    return this.database.getMission(id);
  }

  async publishIssue(id) {
    const mission = this.database.getMission(id);
    if (!mission) throw new Error(`Mission not found: ${id}`);
    const body = [
      `## Xitos Mission ${mission.id}`,
      '',
      mission.objective,
      '',
      '### Acceptance criteria',
      ...mission.acceptanceCriteria.map(value => `- [ ] ${value}`),
      '',
      '### Xitos bridge metadata',
      '```yaml',
      `missionId: ${mission.id}`,
      `idempotencyKey: ${mission.idempotencyKey}`,
      `baseRef: ${mission.baseRef}`,
      `autonomyLevel: ${mission.autonomyLevel}`,
      `risk: ${mission.risk}`,
      '```',
      '',
      '> This issue is communication metadata. It does not itself prove or authorize Copilot execution.'
    ].join('\n');

    const issue = await this.github.createIssue({
      title: `[XITOS][${mission.priority}] ${mission.title}`,
      body,
      labels: ['xitos-mission', `risk-${mission.risk}`]
    });
    this.database.setExternalReferences(id, { issueNumber: issue.number, issueNodeId: issue.node_id });
    return issue;
  }

  createChild(parentId, input) {
    const parent = this.database.getMission(parentId);
    if (!parent) throw new Error(`Mission not found: ${parentId}`);
    this.database.createChildMission(parent, input);
    return this.create({
      ...input,
      parentMissionId: parentId,
      idempotencyKey: input.idempotencyKey || `${parent.idempotencyKey}:child:${crypto.randomUUID()}`
    });
  }
}
