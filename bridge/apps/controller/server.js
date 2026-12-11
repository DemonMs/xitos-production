import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { BridgeDatabase } from '../../packages/persistence/index.js';
import { GitHubClient } from '../../packages/github-client/index.js';
import { CopilotExecutionAdapter } from '../../packages/copilot-adapter/index.js';
import { MissionController } from './mission-controller.js';

const env = process.env;
const host = env.HOST || '127.0.0.1';
const port = Number(env.PORT || 4174);
const databasePath = env.XITOS_BRIDGE_DATABASE || './data/xitos-bridge.sqlite';
const owner = env.GITHUB_OWNER;
const repository = env.GITHUB_REPOSITORY;
const apiToken = env.XITOS_BRIDGE_API_TOKEN;
const webhookSecret = env.GITHUB_WEBHOOK_SECRET;

const database = new BridgeDatabase(databasePath);
const github = new GitHubClient({
  owner,
  repository,
  userToken: env.GITHUB_USER_TOKEN,
  appId: env.GITHUB_APP_ID,
  privateKey: env.GITHUB_PRIVATE_KEY,
  installationId: env.GITHUB_INSTALLATION_ID
});
const copilot = new CopilotExecutionAdapter(github, {
  timeoutMs: Number(env.XITOS_BRIDGE_TASK_TIMEOUT_MS || 3600000)
});
const controller = new MissionController({
  database,
  github,
  copilot,
  config: {
    maxAttempts: Number(env.XITOS_BRIDGE_MAX_ATTEMPTS || 3),
    taskTimeoutMs: Number(env.XITOS_BRIDGE_TASK_TIMEOUT_MS || 3600000)
  }
});

function json(response, status, value) {
  const body = JSON.stringify(value);
  response.writeHead(status, {
    'Content-Type': 'application/json',
    'Content-Length': Buffer.byteLength(body),
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'no-store'
  });
  response.end(body);
}

function readJson(request) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    request.on('data', chunk => {
      size += chunk.length;
      if (size > 64 * 1024) {
        reject(new Error('Payload too large'));
        request.destroy();
        return;
      }
      chunks.push(chunk);
    });
    request.on('end', () => {
      try {
        resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {});
      } catch {
        reject(new Error('Malformed JSON'));
      }
    });
  });
}

function authorize(request) {
  if (!apiToken) return false;
  const header = request.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  if (!token || token.length !== apiToken.length) return false;
  return crypto.timingSafeEqual(Buffer.from(token), Buffer.from(apiToken));
}

function verifyWebhook(requestBody, signature) {
  if (!webhookSecret || !signature?.startsWith('sha256=')) return false;
  const expected = `sha256=${crypto.createHmac('sha256', webhookSecret).update(requestBody).digest('hex')}`;
  const a = Buffer.from(expected);
  const b = Buffer.from(signature);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

async function handleWebhook(request, response) {
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > 1024 * 1024) {
      json(response, 413, { error: 'Webhook payload too large' });
      return;
    }
    chunks.push(chunk);
  }
  const body = Buffer.concat(chunks);
  if (!verifyWebhook(body, request.headers['x-hub-signature-256'])) {
    json(response, 401, { error: 'Invalid webhook signature' });
    return;
  }
  let payload;
  try {
    payload = JSON.parse(body.toString('utf8'));
  } catch {
    json(response, 400, { error: 'Malformed webhook payload' });
    return;
  }
  const deliveryId = request.headers['x-github-delivery'];
  if (!deliveryId) {
    json(response, 400, { error: 'Missing X-GitHub-Delivery' });
    return;
  }
  const eventType = request.headers['x-github-event'];
  const webhookRepository = payload.repository?.full_name;
  const expectedRepository = owner && repository ? `${owner}/${repository}` : null;
  if (expectedRepository && webhookRepository && webhookRepository !== expectedRepository) {
    json(response, 403, { error: 'Webhook repository mismatch' });
    return;
  }
  const deliveredAt = payload.hook?.delivery_time || payload.sent_at;
  if (deliveredAt) {
    const ageMs = Date.now() - Date.parse(deliveredAt);
    if (Number.isFinite(ageMs) && ageMs > 10 * 60 * 1000) {
      json(response, 408, { error: 'Webhook delivery too old' });
      return;
    }
  }
  const payloadDigest = crypto.createHash('sha256').update(body).digest('hex');
  const inserted = database.recordCommunicationEvent({
    deliveryId,
    source: 'github',
    eventType,
    payloadDigest,
    payloadRedacted: JSON.stringify({
      action: payload.action,
      repository: webhookRepository,
      number: payload.issue?.number || payload.pull_request?.number,
      workflowRunId: payload.workflow_run?.id
    }),
    repository: webhookRepository,
    receivedAt: new Date().toISOString()
  });
  if (!inserted) {
    json(response, 200, { duplicate: true });
    return;
  }
  try {
    if (eventType === 'pull_request') {
      const pr = payload.pull_request;
      const mission = pr?.number ? database.getMissionByPrNumber(pr.number) : null;
      if (mission) {
        const headSha = pr.head?.sha || null;
        const branch = pr.head?.ref || null;
        database.setExternalReferences(mission.id, { prNumber: pr.number, headSha, branch });
        database.upsertPullRequest({
          id: `github-pr-${pr.id}`,
          missionId: mission.id,
          repository: webhookRepository,
          number: pr.number,
          headSha,
          branch,
          state: pr.state,
          mergedAt: pr.merged_at,
          createdAt: pr.created_at || new Date().toISOString(),
          updatedAt: new Date().toISOString()
        });
        if (pr.merged_at) {
          database.transitionMission(mission.id, 'APPROVED', 'Pull request merged');
        } else if (mission.state === 'DISPATCHED' || mission.state === 'IN_PROGRESS') {
          database.transitionMission(mission.id, 'REVIEW_REQUIRED', 'Pull request received');
        }
      }
    }
    if (eventType === 'workflow_run') {
      const run = payload.workflow_run;
      const prNumber = run?.pull_requests?.[0]?.number;
      const mission = prNumber ? database.getMissionByPrNumber(prNumber) : null;
      if (mission && run) {
        if (run.status === 'in_progress' || run.status === 'queued') {
          if (mission.state !== 'VALIDATING') {
            database.transitionMission(mission.id, 'VALIDATING', `Workflow ${run.status}`);
          }
        } else if (run.status === 'completed') {
          database.createValidationRun({
            id: `github-workflow-${run.id}`,
            missionId: mission.id,
            workflowRunId: String(run.id),
            checkSuiteId: run.check_suite_id ? String(run.check_suite_id) : null,
            status: run.status,
            conclusion: run.conclusion,
            evidence: [
              { type: 'workflow_run', id: run.id, url: run.html_url, conclusion: run.conclusion },
              { type: 'head_sha', sha: run.head_sha }
            ],
            logsLocation: run.logs_url,
            startedAt: run.run_started_at,
            finishedAt: run.updated_at,
            createdAt: new Date().toISOString()
          });
          if (run.conclusion === 'success') {
            if (mission.headSha) {
              database.transitionMission(mission.id, 'APPROVED', 'Validation succeeded');
            } else {
              database.transitionMission(mission.id, 'VALIDATING', 'Validation succeeded but SHA evidence is pending');
            }
          } else {
            database.transitionMission(mission.id, 'FAILED', `Validation conclusion: ${run.conclusion}`, {
              lastError: `Workflow ${run.id}: ${run.conclusion}`
            });
          }
        }
      }
    }
    database.markCommunicationEventProcessed(deliveryId);
    json(response, 200, { processed: true });
  } catch (error) {
    json(response, 500, { error: 'Webhook processing failed', detail: error.message });
  }
}

async function processOutbox() {
  for (const event of database.getPendingOutbox(20)) {
    try {
      database.markOutboxProcessed(event.id);
    } catch (error) {
      const retryAt = new Date(Date.now() + Math.min(60_000 * 2 ** event.attempts, 3600_000)).toISOString();
      database.markOutboxFailed(event.id, error.message, retryAt);
    }
  }
}

async function reconcileMissions() {
  for (const mission of database.listMissions()) {
    if (['DISPATCHED', 'IN_PROGRESS', 'VALIDATING', 'REVIEW_REQUIRED'].includes(mission.state)) {
      try {
        await controller.reconcile(mission.id);
      } catch {
        // Failure remains available for the next reconciliation cycle.
      }
    }
  }
}

async function handleApi(request, response, url) {
  const method = request.method || 'GET';
  if (url.pathname === '/health') {
    json(response, 200, {
      ok: true,
      service: 'xitos-ai-bridge',
      node: process.version,
      githubOwner: owner || null,
      githubRepository: repository || null,
      githubConfigured: Boolean(owner && repository),
      copilotUserTokenConfigured: Boolean(env.GITHUB_USER_TOKEN),
      webhookConfigured: Boolean(webhookSecret),
      database: path.resolve(databasePath)
    });
    return;
  }

  if (['POST', 'PATCH', 'PUT', 'DELETE'].includes(method) && !authorize(request)) {
    json(response, 401, { error: 'Bridge API authentication required' });
    return;
  }

  if (method === 'GET' && url.pathname === '/api/missions') {
    json(response, 200, { missions: database.listMissions() });
    return;
  }

  const missionMatch = url.pathname.match(/^\/api\/missions\/([^/]+)$/);
  if (method === 'GET' && missionMatch) {
    const mission = database.getMission(decodeURIComponent(missionMatch[1]));
    if (!mission) return json(response, 404, { error: 'Mission not found' });
    json(response, 200, {
      mission,
      transitions: database.getTransitions(mission.id),
      validations: database.getValidationRuns(mission.id)
    });
    return;
  }

  if (method === 'POST' && url.pathname === '/api/missions') {
    try {
      const input = await readJson(request);
      const result = controller.create(input);
      json(response, result.duplicate ? 200 : 201, result);
    } catch (error) {
      json(response, 400, { error: error.message });
    }
    return;
  }

  const dispatchMatch = url.pathname.match(/^\/api\/missions\/([^/]+)\/dispatch$/);
  if (method === 'POST' && dispatchMatch) {
    try {
      const mission = await controller.dispatch(decodeURIComponent(dispatchMatch[1]));
      json(response, 202, { mission });
    } catch (error) {
      json(response, 400, { error: error.message });
    }
    return;
  }

  const reconcileMatch = url.pathname.match(/^\/api\/missions\/([^/]+)\/reconcile$/);
  if (method === 'POST' && reconcileMatch) {
    try {
      const mission = await controller.reconcile(decodeURIComponent(reconcileMatch[1]));
      json(response, 200, { mission });
    } catch (error) {
      json(response, 400, { error: error.message });
    }
    return;
  }

  const issueMatch = url.pathname.match(/^\/api\/missions\/([^/]+)\/publish-issue$/);
  if (method === 'POST' && issueMatch) {
    try {
      const issue = await controller.publishIssue(decodeURIComponent(issueMatch[1]));
      json(response, 201, { issue });
    } catch (error) {
      json(response, 502, { error: error.message });
    }
    return;
  }

  const completeMatch = url.pathname.match(/^\/api\/missions\/([^/]+)\/complete$/);
  if (method === 'POST' && completeMatch) {
    const mission = database.getMission(decodeURIComponent(completeMatch[1]));
    if (!mission) return json(response, 404, { error: 'Mission not found' });
    const validationRuns = database.getValidationRuns(mission.id);
    const successfulValidation = validationRuns.some(run => run.conclusion === 'success');
    if (!successfulValidation) {
      return json(response, 409, { error: 'Mission requires a successful validation run before completion' });
    }
    try {
      const completed = database.transitionMission(mission.id, 'COMPLETED', 'Mission completion approved');
      json(response, 200, { mission: completed });
    } catch (error) {
      json(response, 409, { error: error.message });
    }
    return;
  }

  json(response, 404, { error: 'Not found' });
}

const server = http.createServer(async (request, response) => {
  const url = new URL(request.url || '/', `http://${request.headers.host || 'localhost'}`);
  if (url.pathname === '/webhooks/github' && request.method === 'POST') {
    await handleWebhook(request, response);
    return;
  }
  await handleApi(request, response, url);
});

process.on('SIGINT', () => {
  clearInterval(outboxTimer);
  clearInterval(reconcileTimer);
  server.close(() => {
    database.close();
    process.exit(0);
  });
});
process.on('SIGTERM', () => process.emit('SIGINT'));

const outboxTimer = setInterval(processOutbox, 5000).unref();
const reconcileTimer = setInterval(reconcileMissions, Number(env.XITOS_BRIDGE_RECONCILE_INTERVAL_MS || 60000)).unref();

server.listen(port, host, () => {
  console.log(JSON.stringify({
    event: 'bridge.started',
    host,
    port,
    database: path.resolve(databasePath)
  }));
});
