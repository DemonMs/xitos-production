# Troubleshooting

## Mission is BLOCKED

Check `lastError` and transitions through:

```bash
curl http://127.0.0.1:4174/api/missions/<id>
```

Common causes:

- missing `GITHUB_USER_TOKEN`;
- repository or organization policy disables Copilot;
- Copilot actor is unavailable;
- Agent Tasks API not enabled;
- GitHub App permissions insufficient.

## Webhook not processed

- verify `GITHUB_WEBHOOK_SECRET`;
- verify repository name;
- inspect delivery ID;
- resend only after confirming the signing secret;
- use polling reconciliation as fallback.

## Mission remains in DISPATCHED

- verify the task ID exists;
- call reconcile;
- verify Agent Tasks status;
- check GitHub App/branch/PR events.
