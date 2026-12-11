import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createMission, assertTransition, InvalidStateTransitionError } from '../packages/domain/index.js';
import { BridgeDatabase } from '../packages/persistence/index.js';

test('createMission validates and persists a mission', () => {
  const mission = createMission({
    title: 'Add bridge test',
    objective: 'Verify mission persistence',
    acceptanceCriteria: ['Tests pass'],
    priority: 'P1',
    autonomyLevel: 2,
    risk: 'normal'
  });
  assert.equal(mission.state, 'CREATED');
  assert.equal(mission.acceptanceCriteria.length, 1);
  assert.throws(() => createMission({ title: '', objective: '', acceptanceCriteria: [] }), /Invalid mission contract/);
});

test('state transitions reject invalid moves', () => {
  assert.doesNotThrow(() => assertTransition('CREATED', 'QUEUED'));
  assert.throws(() => assertTransition('COMPLETED', 'QUEUED'), InvalidStateTransitionError);
});

test('SQLite persists mission, transition, task and outbox state', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'xitos-bridge-'));
  const databasePath = path.join(dir, 'bridge.sqlite');
  const database = new BridgeDatabase(databasePath);
  try {
    const mission = createMission({
      title: 'Persist mission',
      objective: 'Verify restart recovery',
      acceptanceCriteria: ['Database state survives reopening'],
      autonomyLevel: 2,
      risk: 'normal'
    });
    database.createMission(mission);
    database.transitionMission(mission.id, 'QUEUED', 'Test');
    database.setExternalReferences(mission.id, {
      issueNumber: 42,
      prNumber: 7,
      headSha: 'abc123',
      copilotTaskId: 'task-123'
    });
    assert.equal(database.getMission(mission.id).state, 'QUEUED');
    assert.equal(database.getMission(mission.id).issueNumber, 42);

    database.enqueueOutbox({
      aggregateType: 'mission',
      aggregateId: mission.id,
      eventType: 'mission.created',
      payload: { missionId: mission.id }
    });
    assert.equal(database.getPendingOutbox().length, 1);
  } finally {
    database.close();
  }
  const reopened = new BridgeDatabase(databasePath);
  try {
    assert.equal(reopened.listMissions().length, 1);
  } finally {
    reopened.close();
  }
  fs.rmSync(dir, { recursive: true, force: true });
});

test('completion requires SHA and pull request evidence', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'xitos-bridge-'));
  const database = new BridgeDatabase(path.join(dir, 'bridge.sqlite'));
  try {
    const mission = createMission({
      title: 'Safe completion',
      objective: 'Verify evidence gate',
      acceptanceCriteria: ['Evidence exists'],
      autonomyLevel: 2,
      risk: 'normal'
    });
    database.createMission(mission);
    database.transitionMission(mission.id, 'QUEUED');
    database.transitionMission(mission.id, 'DISPATCHED');
    database.transitionMission(mission.id, 'IN_PROGRESS');
    database.transitionMission(mission.id, 'REVIEW_REQUIRED');
    database.transitionMission(mission.id, 'VALIDATING');
    database.transitionMission(mission.id, 'APPROVED');
    assert.throws(
      () => database.transitionMission(mission.id, 'COMPLETED', 'No evidence'),
      /head SHA/
    );
  } finally {
    database.close();
  }
  fs.rmSync(dir, { recursive: true, force: true });
});
