-- =====================================================================
-- 006 Member listing drafts (draft -> preview -> submit for review)
-- Non-destructive: CREATE TABLE IF NOT EXISTS only. No ALTER, no DROP.
-- Rollback: migrations/006_opportunity_drafts.rollback.sql
--
-- Drafts live apart from `opportunities` so unfinished listings can never reach
-- the marketplace, moderation queue, alerts or search, and so the existing
-- opportunities.status values stay unchanged.
-- =====================================================================
CREATE TABLE IF NOT EXISTS opportunity_drafts (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  org_id VARCHAR(36) NOT NULL,
  member_id VARCHAR(36) NOT NULL,
  status ENUM('draft', 'submitted', 'discarded') NOT NULL DEFAULT 'draft',
  category VARCHAR(40) NOT NULL DEFAULT 'subcontracting',
  title VARCHAR(255) NOT NULL DEFAULT '',
  summary TEXT NULL,
  requirements TEXT NULL,
  capabilities_csv VARCHAR(1000) NULL,
  naics_csv VARCHAR(500) NULL,
  location VARCHAR(255) NULL,
  issuer VARCHAR(255) NULL,
  estimated_value DECIMAL(16,2) NULL,
  currency CHAR(3) NOT NULL DEFAULT 'USD',
  deadline_local VARCHAR(16) NULL,
  deadline_tz VARCHAR(64) NOT NULL DEFAULT 'America/Chicago',
  teaming_policy ENUM('open', 'invite_only', 'no_teaming') NOT NULL DEFAULT 'open',
  external_url VARCHAR(1000) NULL,
  submitted_opportunity_id VARCHAR(36) NULL,
  submitted_at DATETIME NULL,
  created_by_user_id VARCHAR(36) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_draft_member (member_id, status),
  UNIQUE KEY uq_draft_submission (submitted_opportunity_id),
  FOREIGN KEY (member_id) REFERENCES members(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
