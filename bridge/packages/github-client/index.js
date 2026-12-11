import crypto from 'node:crypto';

export class GitHubApiError extends Error {
  constructor(message, status, responseBody) {
    super(message);
    this.name = 'GitHubApiError';
    this.status = status;
    this.responseBody = responseBody;
  }
}

export class GitHubClient {
  constructor(options = {}) {
    this.owner = options.owner;
    this.repository = options.repository;
    this.userToken = options.userToken;
    this.appId = options.appId;
    this.privateKey = options.privateKey;
    this.installationId = options.installationId;
    this.apiVersion = '2022-11-28';
  }

  async request(method, route, body, headers = {}) {
    const token = await this.getBearerToken();
    if (!token) throw new GitHubApiError('No GitHub credentials configured', 401);
    const response = await fetch(`https://api.github.com${route}`, {
      method,
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${token}`,
        'X-GitHub-Api-Version': this.apiVersion,
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...headers
      },
      body: body === undefined ? undefined : JSON.stringify(body)
    });
    const text = await response.text();
    let data = null;
    if (text) {
      try { data = JSON.parse(text); } catch { data = text; }
    }
    if (!response.ok) {
      throw new GitHubApiError(`GitHub API ${method} ${route} failed`, response.status, data);
    }
    return data;
  }

  async getBearerToken() {
    if (this.userToken) return this.userToken;
    if (!this.appId || !this.privateKey || !this.installationId) return null;
    const now = Math.floor(Date.now() / 1000);
    const header = Buffer.from(JSON.stringify({ alg: 'RS256', typ: 'JWT' })).toString('base64url');
    const payload = Buffer.from(JSON.stringify({ iat: now - 60, exp: now + 540, iss: this.appId })).toString('base64url');
    const unsigned = `${header}.${payload}`;
    const signature = crypto.sign('RSA-SHA256', Buffer.from(unsigned), this.privateKey).toString('base64url');
    const jwt = `${unsigned}.${signature}`;
    const response = await fetch(`https://api.github.com/app/installations/${this.installationId}/access_tokens`, {
      method: 'POST',
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${jwt}`,
        'X-GitHub-Api-Version': this.apiVersion
      }
    });
    const text = await response.text();
    if (!response.ok) throw new GitHubApiError('GitHub App installation token failed', response.status, text);
    return JSON.parse(text).token;
  }

  graphql(query, variables = {}) {
    return this.request('POST', '/graphql', { query, variables });
  }

  createIssue(input) {
    return this.request('POST', `/repos/${this.owner}/${this.repository}/issues`, input);
  }

  updateIssue(number, input) {
    return this.request('PATCH', `/repos/${this.owner}/${this.repository}/issues/${number}`, input);
  }

  addComment(number, body) {
    return this.request('POST', `/repos/${this.owner}/${this.repository}/issues/${number}/comments`, { body });
  }

  getIssue(number) {
    return this.request('GET', `/repos/${this.owner}/${this.repository}/issues/${number}`);
  }

  addAssignees(number, assignees, agentAssignment) {
    return this.request('POST', `/repos/${this.owner}/${this.repository}/issues/${number}/assignees`, {
      assignees,
      agent_assignment: agentAssignment
    });
  }

  getPullRequest(number) {
    return this.request('GET', `/repos/${this.owner}/${this.repository}/pulls/${number}`);
  }

  listPullRequests(params = {}) {
    const query = new URLSearchParams(params).toString();
    return this.request('GET', `/repos/${this.owner}/${this.repository}/pulls${query ? `?${query}` : ''}`);
  }

  listWorkflowRuns(params = {}) {
    const query = new URLSearchParams(params).toString();
    return this.request('GET', `/repos/${this.owner}/${this.repository}/actions/runs${query ? `?${query}` : ''}`);
  }

  getWorkflowRun(runId) {
    return this.request('GET', `/repos/${this.owner}/${this.repository}/actions/runs/${runId}`);
  }

  getCheckRuns(checkSuiteId) {
    return this.request('GET', `/repos/${this.owner}/${this.repository}/check-suites/${checkSuiteId}/check-runs`);
  }

  async agentTaskPrompt(prompt, options = {}) {
    if (!this.userToken) {
      const error = new Error('GITHUB_USER_TOKEN is required for the public-preview Agent Tasks API');
      error.code = 'COPILOT_AUTH_BLOCKED';
      throw error;
    }
    return this.request('POST', `/agents/repos/${this.owner}/${this.repository}/tasks`, {
      prompt,
      base_ref: options.baseRef || 'main',
      model: options.model || undefined,
      create_pull_request: options.createPullRequest !== false
    });
  }

  getAgentTask(taskId) {
    if (!this.userToken) {
      const error = new Error('GITHUB_USER_TOKEN is required for the public-preview Agent Tasks API');
      error.code = 'COPILOT_AUTH_BLOCKED';
      throw error;
    }
    return this.request('GET', `/agents/repos/${this.owner}/${this.repository}/tasks/${taskId}`);
  }

  async listSuggestedCopilotActors() {
    const data = await this.graphql(`
      query($owner:String!, $name:String!) {
        repository(owner:$owner, name:$name) {
          suggestedActors(capabilities:[CAN_BE_ASSIGNED], first:100) {
            nodes { login __typename ... on Bot { id } }
          }
        }
      }
    `, { owner: this.owner, name: this.repository });
    return data?.data?.repository?.suggestedActors?.nodes || [];
  }
}
