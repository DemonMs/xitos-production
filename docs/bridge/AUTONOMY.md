# Autonomy

The implementation supports Levels 1-4 within explicit limits.

- Level 1: create missions and Issues.
- Level 2: dispatch official Copilot tasks and track PRs.
- Level 3: reconcile failures and create bounded child missions.
- Level 4: continuous retries, polling and evidence collection.
- Level 5: reserved; not implemented.

The configured maximum attempt count, child mission count and dispatch count stop chains.
Timeout, blocked credentials and dispatch limits cause `BLOCKED` or `FAILED`.
No infinite correction loop is allowed.

Human approval remains mandatory for merge, deploy, destructive data operations,
paid service usage and permission/secret changes.
