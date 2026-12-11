# Xitos AI Bridge Architecture

The bridge has separate modules:

- `apps/controller`: HTTP API and mission orchestration.
- `apps/webhook`: webhook behavior in the controller server.
- `apps/validator`: validation reconciliation is represented by server/webhook integration and workflow evidence.
- `packages/domain`: mission contracts and state transition rules.
- `packages/github-client`: official REST, GraphQL, Issue, PR and Actions calls.
- `packages/copilot-adapter`: official Agent Tasks API and Issue Assignment alternative.
- `packages/persistence`: SQLite, migrations, outbox and state history.
- `packages/contracts`: state machine and input contract.

GitHub is the external communication channel. SQLite is the internal source of truth.
GitHub Actions is the independent validation system.

No direct ChatGPT/Copilot session-to-session channel is assumed.
