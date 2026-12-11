export class CopilotExecutionAdapter {
  constructor(githubClient, options = {}) {
    this.github = githubClient;
    this.timeoutMs = Number(options.timeoutMs || 60 * 60 * 1000);
  }

  async availability() {
    if (!this.github.owner || !this.github.repository) {
      return { available: false, reason: 'GITHUB_OWNER and GITHUB_REPOSITORY are required' };
    }
    if (!this.github.userToken) {
      return {
        available: false,
        reason: 'GITHUB_USER_TOKEN is required for Agent Tasks; Issue Assignment must be checked explicitly',
        alternativeAvailable: false
      };
    }
    try {
      const actors = await this.github.listSuggestedCopilotActors();
      const copilot = actors.find(actor => actor.login === 'copilot-swe-agent');
      return {
        available: true,
        actors,
        copilotActor: copilot || null,
        mechanism: 'agent-tasks-api'
      };
    } catch (error) {
      return { available: false, reason: error.message, mechanism: 'agent-tasks-api' };
    }
  }

  async dispatch({ mission, prompt, baseRef }) {
    const startedAt = Date.now();
    if (!mission?.id) throw new Error('Mission is required');
    if (!prompt?.trim()) throw new Error('Prompt is required');

    if (this.github.userToken) {
      try {
        const result = await this.github.agentTaskPrompt(prompt, {
          baseRef: baseRef || 'main',
          createPullRequest: true
        });
        if (Date.now() - startedAt > this.timeoutMs) throw new Error('Copilot dispatch timed out');
        return {
          mechanism: 'agent-tasks-api',
          taskId: result?.id || result?.task_id || result?.taskId || null,
          state: result?.state || 'queued',
          raw: result
        };
      } catch (error) {
        if (error.code === 'COPILOT_AUTH_BLOCKED') throw error;
        throw new Error(`Agent Tasks dispatch failed: ${error.message}`);
      }
    }

    throw Object.assign(
      new Error('No official Copilot dispatch credential is configured. Set GITHUB_USER_TOKEN for Agent Tasks or configure an authorized user token for Issue Assignment.'),
      { code: 'COPILOT_AUTH_BLOCKED' }
    );
  }

  async status(taskId) {
    if (!taskId) throw new Error('Task ID is required');
    return this.github.getAgentTask(taskId);
  }

  async assignIssue({ issueNumber, baseRef, customInstructions, model }) {
    if (!this.github.userToken) {
      throw Object.assign(
        new Error('GITHUB_USER_TOKEN is required for official Copilot Issue Assignment'),
        { code: 'COPILOT_AUTH_BLOCKED' }
      );
    }
    const agentAssignment = {
      target_repo: `${this.github.owner}/${this.github.repository}`,
      base_branch: baseRef || 'main',
      custom_instructions: customInstructions || '',
      custom_agent: '',
      model: model || ''
    };
    return this.github.addAssignees(issueNumber, ['copilot-swe-agent[bot]'], agentAssignment);
  }
}
