export function classifyValidationRun(run) {
  if (!run || typeof run !== 'object') {
    return { conclusion: 'unknown', evidenceRequired: true };
  }
  if (run.status === 'completed' && run.conclusion === 'success') {
    return { conclusion: 'success', evidenceRequired: false };
  }
  if (run.status === 'completed') {
    return { conclusion: run.conclusion || 'failed', evidenceRequired: true };
  }
  return { conclusion: 'pending', evidenceRequired: true };
}

export function buildValidationEvidence({ workflowRun, checkSuiteId, headSha, logsLocation }) {
  return [
    { type: 'workflow_run', id: workflowRun?.id || null, url: workflowRun?.html_url || null },
    { type: 'check_suite', id: checkSuiteId || null },
    { type: 'head_sha', sha: headSha || null },
    { type: 'logs', location: logsLocation || null }
  ];
}
