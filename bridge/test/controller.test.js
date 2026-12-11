import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { BridgeDatabase } from '../packages/persistence/index.js';
import { MissionController } from '../apps/controller/mission-controller.js';

function fixture() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'xitos-controller-'));
  const database = new BridgeDatabase(path.join(dir, 'bridge.sqlite'));
  const github = {
    createIssue: async input => ({ number: 22, node_id: 'I_22', title: input.title })
  };
  const copilot = {
    dispatch: async () => ({ mechanism: 'agent-tasks-api', taskId: 'task-22', state: 'queued' }),
    status: async () => ({ state: 'in_progress' })
  };
  const controller = new MissionController({ database, github, copilot, config: { maxAttempts: 3 } });
  return { dir, database, controller };
}

test('MissionController creates, deduplicates, publishes and dispatches', async () => {
  const { dir, database, controller } = fixture();
  try {
    const input = {
      title: 'Add coverage',
      objective: 'Add focused tests',
      acceptanceCriteria: ['Bridge tests pass'],
      priority: 'P1',
      autonomyLevel: 2,
      risk: 'normal',
      idempotencyKey: 'mission-test-key'
    };
    const first = controller.create(input);
    const duplicate = controller.create(input);
    assert.equal(duplicate.duplicate, true);
    assert.equal(duplicate.mission.id, first.mission.id);

    await controller.publishIssue(first.mission.id);
    assert.equal(database.getMission(first.mission.id).issueNumber, 22);

    const dispatched = await controller.dispatch(first.mission.id);
    assert.equal(dispatched.state, 'DISPATCHED');
    assert.equal(dispatched.copilotTaskId, 'task-22');
  } finally {
    database.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('MissionController stops a mission when dispatch credentials are absent', async () => {
  const { dir, database } = fixture();
  const controller = new MissionController({
    database,
    github: {},
    copilot: {
      dispatch: async () => {
        throw Object.assign(new Error('GITHUB_USER_TOKEN is required'), { code: 'COPILOT_AUTH_BLOCKED' });
      }
    },
    config: { maxAttempts: 3 }
  });
  try {
    const { mission } = controller.create({
      title: 'Blocked mission',
      objective: 'Wait for credentials',
      acceptanceCriteria: ['Credible credential is supplied'],
      autonomyLevel: 2,
      risk: 'normal'
    });
    const blocked = await controller.dispatch(mission.id);
    assert.equal(blocked.state, 'BLOCKED');
    assert.match(blocked.lastError, /GITHUB_USER_TOKEN/);
  } finally {
    database.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
