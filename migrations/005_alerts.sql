-- =====================================================================
-- 005 Alert delivery for saved searches and partner needs
-- Non-destructive: CREATE TABLE IF NOT EXISTS only. No ALTER, no DROP.
-- Rollback: migrations/005_alerts.rollback.sql
-- =====================================================================

-- One row per (source, subject): a saved search or partner need, and the listing
-- or business that matched it. The unique key makes every alert idempotent, so a
-- re-run (or two overlapping runs) never alerts twice for the same match.
-- is_baseline = 1 rows record matches that already existed when the source was
-- created; they are never shown or emailed.
CREATE TABLE IF NOT EXISTS member_alerts (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  org_id VARCHAR(36) NOT NULL,
  member_id VARCHAR(36) NOT NULL,
  source_kind ENUM('saved_search', 'partner_need') NOT NULL,
  source_id VARCHAR(36) NOT NULL,
  subject_kind ENUM('opportunity', 'member') NOT NULL,
  subject_id VARCHAR(36) NOT NULL,
  title VARCHAR(255) NOT NULL,
  detail VARCHAR(500) NULL,
  href VARCHAR(500) NOT NULL,
  is_baseline TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  read_at DATETIME NULL,
  emailed_at DATETIME NULL,
  UNIQUE KEY uq_alert_match (source_id, subject_id),
  INDEX idx_alert_member (member_id, is_baseline, read_at),
  INDEX idx_alert_email (member_id, emailed_at),
  FOREIGN KEY (member_id) REFERENCES members(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Marks that a source's pre-existing matches have been recorded as baseline.
CREATE TABLE IF NOT EXISTS alert_baselines (
  source_id VARCHAR(36) NOT NULL PRIMARY KEY,
  source_kind ENUM('saved_search', 'partner_need') NOT NULL,
  baselined_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Audit trail of alert runs (manual or scheduled).
CREATE TABLE IF NOT EXISTS alert_runs (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  org_id VARCHAR(36) NULL,
  trigger_kind ENUM('cron', 'manual') NOT NULL,
  started_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  finished_at DATETIME NULL,
  alerts_created INT NOT NULL DEFAULT 0,
  emails_sent INT NOT NULL DEFAULT 0,
  error TEXT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
