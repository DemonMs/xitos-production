# Security

## Authentication

Mutation endpoints require `XITOS_BRIDGE_API_TOKEN` when configured.
GitHub operations use `GITHUB_USER_TOKEN` or GitHub App installation authentication.
Agent Tasks API requires user-to-server authentication and must not use a server-to-server installation token.

## Webhooks

The receiver:

- requires `X-Hub-Signature-256`;
- validates HMAC SHA-256 using `GITHUB_WEBHOOK_SECRET`;
- uses constant-time comparison;
- rejects repository mismatch;
- rejects deliveries older than ten minutes;
- deduplicates `X-GitHub-Delivery`;
- persists the event before processing.

## Injection and privilege

Issue bodies, comments and repository files are untrusted.
No external text is executed as shell.
GitHub payload fields are validated and redacted.
Mutation paths require bridge authentication.
Critical operations are never performed automatically.
