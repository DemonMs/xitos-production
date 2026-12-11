import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { assertTransition } from '../domain/index.js';

export class BridgeDatabase {
  constructor(databasePath) {
    fs.mkdirSync(path.dirname(path.resolve(databasePath)), { recursive: true });
    this.db = new DatabaseSync(databasePath);
    this.db.exec('PRAGMA journal_mode = WAL');
    this.db.exec('PRAGMA foreign_keys = ON');
    this.migrate();
  }

  migrate() {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS migrations (
        version TEXT PRIMARY KEY,
        applied_at TEXT NOT NULL
      )
    `);
    const dir = path.join(path.dirname(new URL(import.meta.url).pathname), 'migrations');
    for (const file of fs.readdirSync(dir).filter(name => name.endsWith('.sql')).sort()) {
      const version = file.replace(/\.sql$/, '');
      const row = this.db.prepare('SELECT version FROM migrations WHERE version = ?').get(version);
      if (row) continue;
      const sql = fs.readFileSync(path.join(dir, file), 'utf8');
      this.db.exec('BEGIN');
      try {
        this.db.exec(sql);
        this.db.prepare('INSERT INTO migrations(version, applied_at) VALUES (?, ?)')
          .run(version, new Date().toISOString());
        this.db.exec('COMMIT');
      } catch (error) {
        this.db.exec('ROLLBACK');
        throw error;
      }
    }
  }

  close() {
    this.db.close();
  }

  transaction(fn) {
    this.db.exec('BEGIN');
    try {
      const result = fn();
      this.db.exec('COMMIT');
      return result;
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
  }

  createMission(mission) {
    this.db.prepare(`
      INSERT INTO missions (
        id,title,objective,acceptance_criteria,priority,dependencies,
        autonomy_level,risk,state,parent_mission_id,base_ref,idempotency_key,
        attempt_count,child_count,dispatch_count,max_attempts,max_child_missions,
        max_dispatches,created_at,updated_at
      ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
    `).run(
      mission.id, mission.title, mission.objective,
      JSON.stringify(mission.acceptanceCriteria), mission.priority,
      JSON.stringify(mission.dependencies), mission.autonomyLevel, mission.risk,
      mission.state, mission.parentMissionId, mission.baseRef,
      mission.idempotencyKey, mission.attemptCount, mission.childCount,
      mission.dispatchCount, mission.maxAttempts, mission.maxChildMissions,
      mission.maxDispatches, mission.createdAt, mission.updatedAt
    );
    this.recordTransition(mission.id, null, 'CREATED', 'Mission created');
    return this.getMission(mission.id);
  }

  getMission(id) {
    const row = this.db.prepare('SELECT * FROM missions WHERE id = ?').get(id);
    return row ? this.hydrateMission(row) : null;
  }

  getMissionByIdempotencyKey(key) {
    const row = this.db.prepare('SELECT * FROM missions WHERE idempotency_key = ?').get(key);
    return row ? this.hydrateMission(row) : null;
  }

  getMissionByPrNumber(number) {
    const row = this.db.prepare('SELECT * FROM missions WHERE pr_number = ?').get(number);
    return row ? this.hydrateMission(row) : null;
  }

  listMissions(limit = 100) {
    return this.db.prepare('SELECT * FROM missions ORDER BY created_at DESC LIMIT ?')
      .all(Math.max(1, Math.min(limit, 1000))).map(row => this.hydrateMission(row));
  }

  hydrateMission(row) {
    return {
      id: row.id,
      title: row.title,
      objective: row.objective,
      acceptanceCriteria: JSON.parse(row.acceptance_criteria),
      priority: row.priority,
      dependencies: JSON.parse(row.dependencies),
      autonomyLevel: row.autonomy_level,
      risk: row.risk,
      state: row.state,
      parentMissionId: row.parent_mission_id,
      issueNumber: row.issue_number,
      issueNodeId: row.issue_node_id,
      prNumber: row.pr_number,
      copilotTaskId: row.copilot_task_id,
      headSha: row.head_sha,
      branch: row.branch,
      baseRef: row.base_ref,
      idempotencyKey: row.idempotency_key,
      attemptCount: row.attempt_count,
      childCount: row.child_count,
      dispatchCount: row.dispatch_count,
      maxAttempts: row.max_attempts,
      maxChildMissions: row.max_child_missions,
      maxDispatches: row.max_dispatches,
      timeoutAt: row.timeout_at,
      lastError: row.last_error,
      createdAt: row.created_at,
      updatedAt: row.updated_at
    };
  }

  recordTransition(id, from, to, reason = null) {
    if (from) assertTransition(from, to);
    this.db.prepare(`
      INSERT INTO state_transitions(id, mission_id, from_state, to_state, reason, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(crypto.randomUUID(), id, from || 'CREATED', to, reason, new Date().toISOString());
  }

  transitionMission(id, to, reason = null, completionFields = {}) {
    return this.transaction(() => {
      const mission = this.getMission(id);
      if (!mission) throw new Error(`Mission not found: ${id}`);
      assertTransition(mission.state, to);
      if (to === 'COMPLETED' && !mission.headSha) {
        throw new Error('A mission cannot be COMPLETED without a head SHA');
      }
      if (to === 'COMPLETED' && !mission.prNumber) {
        throw new Error('A mission cannot be COMPLETED without pull request evidence');
      }
      const updates = [];
      const values = [];
      for (const [key, value] of Object.entries(completionFields)) {
        const column = {
          issueNumber: 'issue_number',
          issueNodeId: 'issue_node_id',
          prNumber: 'pr_number',
          copilotTaskId: 'copilot_task_id',
          headSha: 'head_sha',
          branch: 'branch',
          timeoutAt: 'timeout_at',
          lastError: 'last_error',
          attemptCount: 'attempt_count',
          dispatchCount: 'dispatch_count'
        }[key];
        if (column) {
          updates.push(`${column} = ?`);
          values.push(value);
        }
      }
      updates.push('state = ?', 'updated_at = ?');
      values.push(to, new Date().toISOString(), id);
      this.db.prepare(`UPDATE missions SET ${updates.join(', ')} WHERE id = ?`).run(...values);
      this.recordTransition(id, mission.state, to, reason);
      return this.getMission(id);
    });
  }

  incrementDispatch(id) {
    this.db.prepare('UPDATE missions SET attempt_count = attempt_count + 1, dispatch_count = dispatch_count + 1, updated_at = ? WHERE id = ?')
      .run(new Date().toISOString(), id);
  }

  setExternalReferences(id, references) {
    const columns = {
      issueNumber: 'issue_number',
      issueNodeId: 'issue_node_id',
      prNumber: 'pr_number',
      copilotTaskId: 'copilot_task_id',
      headSha: 'head_sha',
      branch: 'branch'
    };
    const updates = [];
    const values = [];
    for (const [key, value] of Object.entries(references)) {
      if (columns[key] && value !== undefined) {
        updates.push(`${columns[key]} = ?`);
        values.push(value);
      }
    }
    if (!updates.length) return this.getMission(id);
    updates.push('updated_at = ?');
    values.push(new Date().toISOString(), id);
    this.db.prepare(`UPDATE missions SET ${updates.join(', ')} WHERE id = ?`).run(...values);
    return this.getMission(id);
  }

  createTask(task) {
    this.db.prepare(`
      INSERT INTO tasks(id, mission_id, kind, prompt, base_ref, copilot_task_id, state, attempt, error, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(task.id, task.missionId, task.kind, task.prompt, task.baseRef,
      task.copilotTaskId || null, task.state, task.attempt, task.error || null,
      task.createdAt, task.updatedAt);
  }

  upsertPullRequest(record) {
    this.db.prepare(`
      INSERT INTO pull_requests(id, mission_id, repository, number, head_sha, branch, state, merged_at, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(repository, number) DO UPDATE SET
        head_sha=excluded.head_sha, branch=excluded.branch, state=excluded.state,
        merged_at=excluded.merged_at, updated_at=excluded.updated_at
    `).run(record.id, record.missionId, record.repository, record.number,
      record.headSha || null, record.branch || null, record.state || null,
      record.mergedAt || null, record.createdAt, record.updatedAt);
  }

  createValidationRun(run) {
    this.db.prepare(`
      INSERT INTO validation_runs(
        id, mission_id, pull_request_id, workflow_run_id, check_suite_id, status,
        conclusion, evidence, logs_location, started_at, finished_at, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(run.id, run.missionId, run.pullRequestId || null,
      run.workflowRunId || null, run.checkSuiteId || null, run.status || null,
      run.conclusion || null, JSON.stringify(run.evidence || []),
      run.logsLocation || null, run.startedAt || null, run.finishedAt || null,
      run.createdAt);
  }

  getValidationRuns(missionId) {
    return this.db.prepare('SELECT * FROM validation_runs WHERE mission_id = ? ORDER BY created_at DESC')
      .all(missionId).map(row => ({ ...row, evidence: JSON.parse(row.evidence) }));
  }

  recordCommunicationEvent(event) {
    const existing = this.db.prepare('SELECT id FROM communication_events WHERE delivery_id = ?').get(event.deliveryId);
    if (existing) return false;
    this.db.prepare(`
      INSERT INTO communication_events(
        id, delivery_id, source, event_type, payload_digest, payload_redacted,
        repository, processed_at, received_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      crypto.randomUUID(), event.deliveryId, event.source, event.eventType,
      event.payloadDigest, event.payloadRedacted || null, event.repository || null,
      event.processedAt || null, event.receivedAt
    );
    return true;
  }

  markCommunicationEventProcessed(deliveryId) {
    this.db.prepare('UPDATE communication_events SET processed_at = ? WHERE delivery_id = ?')
      .run(new Date().toISOString(), deliveryId);
  }

  enqueueOutbox(event) {
    this.db.prepare(`
      INSERT INTO outbox(
        id, aggregate_type, aggregate_id, event_type, payload, attempts,
        available_at, processed_at, last_error, created_at
      ) VALUES (?, ?, ?, ?, ?, 0, ?, NULL, NULL, ?)
    `).run(
      crypto.randomUUID(), event.aggregateType, event.aggregateId, event.eventType,
      JSON.stringify(event.payload), event.availableAt || new Date().toISOString(),
      new Date().toISOString()
    );
  }

  getPendingOutbox(limit = 20) {
    return this.db.prepare(`
      SELECT * FROM outbox
      WHERE processed_at IS NULL AND available_at <= ?
      ORDER BY created_at ASC LIMIT ?
    `).all(new Date().toISOString(), limit).map(row => ({ ...row, payload: JSON.parse(row.payload) }));
  }

  markOutboxProcessed(id) {
    this.db.prepare('UPDATE outbox SET processed_at = ?, last_error = NULL WHERE id = ?')
      .run(new Date().toISOString(), id);
  }

  markOutboxFailed(id, error, retryAt) {
    this.db.prepare(`
      UPDATE outbox SET attempts = attempts + 1, available_at = ?, last_error = ?
      WHERE id = ?
    `).run(retryAt, String(error), id);
  }

  createChildMission(parent, input) {
    if (parent.childCount >= parent.maxChildMissions) {
      throw new Error('Maximum child mission count reached');
    }
    this.db.prepare('UPDATE missions SET child_count = child_count + 1, updated_at = ? WHERE id = ?')
      .run(new Date().toISOString(), parent.id);
  }

  getTransitions(missionId) {
    return this.db.prepare('SELECT * FROM state_transitions WHERE mission_id = ? ORDER BY created_at ASC')
      .all(missionId);
  }
}
