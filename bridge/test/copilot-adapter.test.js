import test from 'node:test';
import assert from 'node:assert/strict';
import { CopilotExecutionAdapter } from '../packages/copilot-adapter/index.js';

test('Copilot adapter dispatches through Agent Tasks REST with real credential shape', async () => {
  const github = {
    owner: 'DemonMs',
    repository: 'xitos-production',
    userToken: 'test-user-token',
    agentTaskPrompt: async (prompt, options) => ({
      id: 'task-123',
      state: 'queued',
      prompt,
      base_ref: options.baseRef
    }),
    getAgentTask: async id => ({ id, state: 'in_progress' })
  };
  const adapter = new CopilotExecutionAdapter(github);
  const result = await adapter.dispatch({
    mission: { id: 'mission-1' },
    prompt: 'Implement tests',
    baseRef: 'main'
  });
  assert.equal(result.mechanism, 'agent-tasks-api');
  assert.equal(result.taskId, 'task-123');
  assert.equal((await adapter.status('task-123')).state, 'in_progress');
});

test('Copilot adapter blocks instead of fabricating dispatch without credentials', async () => {
  const adapter = new CopilotExecutionAdapter({
    owner: 'DemonMs',
    repository: 'xitos-production',
    userToken: null
  });
  await assert.rejects(
    () => adapter.dispatch({ mission: { id: 'mission-1' }, prompt: 'Implement tests' }),
    error => error.code === 'COPILOT_AUTH_BLOCKED'
  );
});

test('Copilot Issue Assignment uses the official assignee mechanism', async () => {
  let captured = null;
  const adapter = new CopilotExecutionAdapter({
    owner: 'DemonMs',
    repository: 'xitos-production',
    userToken: 'test-user-token',
    addAssignees: async (number, assignees, assignment) => {
      captured = { number, assignees, assignment };
      return { ok: true };
    }
  });
  await adapter.assignIssue({
    issueNumber: 12,
    baseRef: 'main',
    customInstructions: 'Add tests'
  });
  assert.deepEqual(captured.assignees, ['copilot-swe-agent[bot]']);
  assert.equal(captured.assignment.target_repo, 'DemonMs/xitos-production');
});
