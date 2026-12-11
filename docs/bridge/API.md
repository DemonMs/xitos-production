# Bridge API

## `GET /health`

Returns bridge and configuration availability. It does not expose secrets or tokens.

## `GET /api/missions`

Lists persisted missions.

## `POST /api/missions`

Creates a mission. Requires bridge authentication for mutations.
Idempotent when `idempotencyKey` is reused.

## `POST /api/missions/:id/publish-issue`

Creates an Issue in the configured repository.
This does not prove Copilot execution.

## `POST /api/missions/:id/dispatch`

Starts the official Copilot mechanism.
Returns `BLOCKED` with exact enablement instructions if credentials or permissions are missing.

## `POST /api/missions/:id/reconcile`

Reconciles the task status through GitHub.

## `POST /api/missions/:id/complete`

Completes only if a successful validation run exists and the mission has SHA and PR evidence.

## `POST /webhooks/github`

Receives signed GitHub webhook events.
