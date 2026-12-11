# Configuration

| Variable | Purpose |
|---|---|
| `HOST` | HTTP bind address |
| `PORT` | HTTP port |
| `GITHUB_OWNER` | Repository owner |
| `GITHUB_REPOSITORY` | Repository name |
| `GITHUB_USER_TOKEN` | User-to-server token for Copilot Agent Tasks and Issue Assignment |
| `GITHUB_APP_ID` | GitHub App ID |
| `GITHUB_PRIVATE_KEY` | GitHub App private key in environment-secret form |
| `GITHUB_INSTALLATION_ID` | GitHub App installation ID |
| `GITHUB_WEBHOOK_SECRET` | HMAC webhook secret |
| `XITOS_BRIDGE_DATABASE` | SQLite database path |
| `XITOS_BRIDGE_API_TOKEN` | Bearer token for bridge mutation endpoints |
| `XITOS_BRIDGE_AUTONOMY_LEVEL` | Initial autonomy policy |
| `XITOS_BRIDGE_MAX_ATTEMPTS` | Maximum Copilot attempts |
| `XITOS_BRIDGE_MAX_CHILD_MISSIONS` | Maximum child missions |
| `XITOS_BRIDGE_TASK_TIMEOUT_MS` | Dispatch timeout |
| `XITOS_BRIDGE_RECONCILE_INTERVAL_MS` | Polling interval |

Do not commit `.env`, private keys or tokens.
