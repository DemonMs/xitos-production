# Operations

## Create and dispatch

```bash
curl -H 'Authorization: Bearer <bridge-token>' \
  -H 'Content-Type: application/json' \
  -d '{"title":"Mission","objective":"Objective","acceptanceCriteria":["Tests pass"],"priority":"P1","autonomyLevel":2,"risk":"normal"}' \
  http://127.0.0.1:4174/api/missions
```

Use the returned mission ID to dispatch:

```bash
curl -X POST -H 'Authorization: Bearer <bridge-token>' \
  http://127.0.0.1:4174/api/missions/<id>/dispatch
```

Inspect:

```bash
curl http://127.0.0.1:4174/api/missions/<id>
```

## Recovery

On restart:

- SQLite restores mission state and external identifiers.
- Pending outbox entries are retried.
- Polling reconciles active missions.
- Repeated delivery IDs are ignored.

## Backup

Back up `XITOS_BRIDGE_DATABASE` and its `-wal` and `-shm` files as a consistent SQLite backup set.
