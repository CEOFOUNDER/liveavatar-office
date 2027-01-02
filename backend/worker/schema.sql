-- AI Coach Entretien Cadre: backend storage (Cloudflare D1). Times are epoch milliseconds.
CREATE TABLE IF NOT EXISTS accounts (
  email TEXT PRIMARY KEY,
  limit_seconds INTEGER NOT NULL DEFAULT 0,
  used_seconds INTEGER NOT NULL DEFAULT 0,
  sessions INTEGER NOT NULL DEFAULT 0,
  note TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS grants (
  session_id TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  grant_seconds INTEGER NOT NULL,
  used_seconds INTEGER NOT NULL DEFAULT -1, -- -1 = reserved, not settled yet
  created_at INTEGER NOT NULL,
  closed_at INTEGER
);
CREATE INDEX IF NOT EXISTS grants_email ON grants(email, used_seconds);
CREATE TABLE IF NOT EXISTS bank_details (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  holder TEXT NOT NULL DEFAULT '', bank_name TEXT NOT NULL DEFAULT '', iban TEXT NOT NULL DEFAULT '',
  bic TEXT NOT NULL DEFAULT '', country TEXT NOT NULL DEFAULT '', currency TEXT NOT NULL DEFAULT 'EUR',
  vat_status TEXT NOT NULL DEFAULT '', vat_number TEXT NOT NULL DEFAULT '', payout_schedule TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '', updated_by TEXT NOT NULL DEFAULT '', updated_at INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS bank_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  actor TEXT NOT NULL, method TEXT NOT NULL, before_json TEXT NOT NULL, after_json TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS daily (
  day TEXT NOT NULL, kind TEXT NOT NULL, key TEXT NOT NULL, n INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, kind, key)
);

-- Delivery events received from Resend webhooks (no interview content): identifier, event type, recipient, times.
CREATE TABLE IF NOT EXISTS email_events (
  id TEXT PRIMARY KEY,
  email_id TEXT NOT NULL,
  type TEXT NOT NULL,
  recipient TEXT,
  created_at TEXT,
  received_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS email_events_email ON email_events(email_id);

-- Detailed report written at the end of the interview (F13): report text and first name only, never the transcript.
-- Kept FR_DETAIL_TTL_HOURS (default 24) hours, then deleted (on read after expiry and on every new report).
CREATE TABLE IF NOT EXISTS detailed_reports (
  token TEXT PRIMARY KEY,
  email_id TEXT NOT NULL DEFAULT '',
  name TEXT NOT NULL DEFAULT '',
  markdown TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  paid INTEGER NOT NULL DEFAULT 0 -- 1 once paid (Stripe, to build): the page then shows the full text
);
CREATE INDEX IF NOT EXISTS detailed_reports_exp ON detailed_reports(expires_at);
CREATE INDEX IF NOT EXISTS detailed_reports_email ON detailed_reports(email_id);

-- Detailed report PDF (spec v2.0): deterministic layout of the report plan, Liberation Sans (SIL OFL) subset embedded.
-- Same lifetime as detailed_reports (FR_DETAIL_TTL_HOURS, default 24 h); served only once paid (or to the admin).
CREATE TABLE IF NOT EXISTS report_pdfs (
  token TEXT PRIMARY KEY,
  bytes BLOB NOT NULL,
  pages INTEGER NOT NULL DEFAULT 0,
  info TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS report_pdfs_exp ON report_pdfs(expires_at);
CREATE TABLE IF NOT EXISTS report_plans (
  token TEXT PRIMARY KEY,
  plan TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS report_plans_exp ON report_plans(expires_at);

-- Detailed-report PDF build queue (cron trigger runs one job at a time; 3 attempts max).
CREATE TABLE IF NOT EXISTS pdf_jobs (token TEXT PRIMARY KEY, ctx TEXT NOT NULL, attempts INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'pending', err TEXT, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, expires_at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS pdf_jobs_status ON pdf_jobs(status, created_at);
