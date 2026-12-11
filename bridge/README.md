# Xitos AI Bridge

A persistent, auditable coordination module for GitHub Copilot Cloud Agent and GitHub Actions.
It is separate from the Xitos Production console and can remain disabled without affecting the console.

## Requirements

- Node.js 22 or newer
- GitHub repository and optional credentials
- Node `node:sqlite` support

The bridge does not depend on Express or PostgreSQL in the MVP.

## Start

Copy `.env.example` to `.env`, set values locally, and start:

```bash
cd bridge
node apps/controller/server.js
```

When `XITOS_BRIDGE_API_TOKEN` is configured, mutation endpoints require
`Authorization: Bearer <token>`.

## API

- `GET /health`
- `GET /api/missions`
- `GET /api/missions/:id`
- `POST /api/missions`
- `POST /api/missions/:id/publish-issue`
- `POST /api/missions/:id/dispatch`
- `POST /api/missions/:id/reconcile`
- `POST /api/missions/:id/complete`
- `POST /webhooks/github`

Example:

```bash
curl -H 'Authorization: Bearer <bridge-token>' \
  -H 'Content-Type: application/json' \
  -d '{
    "title":"Add bridge test",
    "objective":"Add focused test coverage",
    "acceptanceCriteria":["Bridge tests pass"],
    "priority":"P1",
    "autonomyLevel":2,
    "risk":"normal"
  }' \
  http://127.0.0.1:4174/api/missions
```

## Official Copilot dispatch

The adapter first uses the public-preview Agent Tasks API:

- `POST /agents/repos/{owner}/{repo}/tasks`
- `GET /agents/repos/{owner}/{repo}/tasks/{task_id}`

This API requires `GITHUB_USER_TOKEN`.
It does not accept a GitHub App server-to-server installation token.

The alternative is explicit Issue Assignment of `copilot-swe-agent[bot]`.
It is exposed by the adapter and requires a supported user-to-server credential.
Creating an Issue alone does not prove Copilot execution.

If no credential is configured, dispatch changes the mission to `BLOCKED`.

## Tests

```bash
cd bridge
npm test
npm run check
```
