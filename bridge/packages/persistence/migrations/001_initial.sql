PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS missions (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  objective TEXT NOT NULL,
  acceptance_criteria TEXT NOT NULL,
  priority TEXT NOT NULL,
  dependencies TEXT NOT NULL,
  autonomy_level INTEGER NOT NULL,
  risk TEXT NOT NULL,
  state TEXT NOT NULL,
  parent_mission_id TEXT,
  issue_number INTEGER,
  issue_node_id TEXT,
  pr_number INTEGER,
  copilot_task_id TEXT,
  head_sha TEXT,
  branch TEXT,
  base_ref TEXT NOT NULL,
  idempotency_key TEXT NOT NULL UNIQUE,
  attempt_count INTEGER NOT NULL DEFAULT 0,
  child_count INTEGER NOT NULL DEFAULT 0,
  dispatch_count INTEGER NOT NULL DEFAULT 0,
  max_attempts INTEGER NOT NULL,
  max_child_missions INTEGER NOT NULL,
  max_dispatches INTEGER NOT NULL,
  timeout_at TEXT,
  last_error TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY(parent_mission_id) REFERENCES missions(id)
);

CREATE TABLE IF NOT EXISTS state_transitions (
  id TEXT PRIMARY KEY,
  mission_id TEXT NOT NULL,
  from_state TEXT NOT NULL,
  to_state TEXT NOT NULL,
  reason TEXT,
  created_at TEXT NOT NULL,
  FOREIGN KEY(mission_id) REFERENCES missions(id)
);

CREATE TABLE IF NOT EXISTS tasks (
  id TEXT PRIMARY KEY,
  mission_id TEXT NOT NULL,
  kind TEXT NOT NULL,
  prompt TEXT NOT NULL,
  base_ref TEXT NOT NULL,
  copilot_task_id TEXT,
  state TEXT NOT NULL,
  attempt INTEGER NOT NULL,
  error TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY(mission_id) REFERENCES missions(id)
);

CREATE TABLE IF NOT EXISTS pull_requests (
  id TEXT PRIMARY KEY,
  mission_id TEXT NOT NULL,
  repository TEXT NOT NULL,
  number INTEGER NOT NULL,
  head_sha TEXT,
  branch TEXT,
  state TEXT,
  merged_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(repository, number)
);

CREATE TABLE IF NOT EXISTS validation_runs (
  id TEXT PRIMARY KEY,
  mission_id TEXT NOT NULL,
  pull_request_id TEXT,
  workflow_run_id TEXT,
  check_suite_id TEXT,
  status TEXT,
  conclusion TEXT,
  evidence TEXT NOT NULL,
  logs_location TEXT,
  started_at TEXT,
  finished_at TEXT,
  created_at TEXT NOT NULL,
  FOREIGN KEY(mission_id) REFERENCES missions(id),
  FOREIGN KEY(pull_request_id) REFERENCES pull_requests(id)
);

CREATE TABLE IF NOT EXISTS communication_events (
  id TEXT PRIMARY KEY,
  delivery_id TEXT NOT NULL UNIQUE,
  source TEXT NOT NULL,
  event_type TEXT NOT NULL,
  payload_digest TEXT NOT NULL,
  payload_redacted TEXT,
  repository TEXT,
  processed_at TEXT,
  received_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS approvals (
  id TEXT PRIMARY KEY,
  mission_id TEXT NOT NULL,
  scope TEXT NOT NULL,
  requester TEXT,
  approver TEXT,
  decision TEXT NOT NULL,
  expires_at TEXT,
  reason TEXT,
  github_event_id TEXT,
  created_at TEXT NOT NULL,
  FOREIGN KEY(mission_id) REFERENCES missions(id)
);

CREATE TABLE IF NOT EXISTS outbox (
  id TEXT PRIMARY KEY,
  aggregate_type TEXT NOT NULL,
  aggregate_id TEXT NOT NULL,
  event_type TEXT NOT NULL,
  payload TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  available_at TEXT NOT NULL,
  processed_at TEXT,
  last_error TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_missions_state ON missions(state);
CREATE INDEX IF NOT EXISTS idx_missions_issue ON missions(issue_number);
CREATE INDEX IF NOT EXISTS idx_missions_pr ON missions(pr_number);
CREATE INDEX IF NOT EXISTS idx_tasks_mission ON tasks(mission_id);
CREATE INDEX IF NOT EXISTS idx_validation_mission ON validation_runs(mission_id);
CREATE INDEX IF NOT EXISTS idx_outbox_pending ON outbox(processed_at, available_at);
