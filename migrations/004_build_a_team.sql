-- =====================================================================
-- 004 Build a Team, business evidence, growth plan and impact reporting
-- Non-destructive: CREATE TABLE IF NOT EXISTS only. No ALTER, no DROP.
-- Rollback: migrations/004_build_a_team.rollback.sql (drops only these tables).
-- Compatible with MySQL 5.7+/8.x and MariaDB 10.3+ (uses STORED generated columns).
-- =====================================================================

-- ---------- Shared business information ----------

-- Stable capability identifiers with synonyms. org_id NULL = platform taxonomy;
-- custom entries carry the creating business so they can be reviewed later.
CREATE TABLE IF NOT EXISTS capability_taxonomy (
  id VARCHAR(80) NOT NULL PRIMARY KEY,
  label VARCHAR(160) NOT NULL,
  sector ENUM('construction', 'technology', 'creative', 'professional_services', 'other') NOT NULL DEFAULT 'other',
  synonyms_json JSON NULL,
  is_custom TINYINT(1) NOT NULL DEFAULT 0,
  created_by_member_id VARCHAR(36) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_cap_sector (sector)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Structured profile extensions. Columns are NULL when unknown; an explicit
-- "no" is stored as 0, so unknown and confirmed absence stay distinct.
CREATE TABLE IF NOT EXISTS business_profile_extras (
  member_id VARCHAR(36) NOT NULL PRIMARY KEY,
  org_id VARCHAR(36) NOT NULL,
  contact_preference ENUM('email', 'phone', 'platform_message') NULL,
  remote_available TINYINT(1) NULL,
  locations_json JSON NULL,
  workforce_size INT NULL,
  equipment_json JSON NULL,
  availability ENUM('available_now', 'limited', 'booked', 'unknown') NOT NULL DEFAULT 'unknown',
  min_project_value DECIMAL(14,2) NULL,
  max_project_value DECIMAL(14,2) NULL,
  willing_to_lead TINYINT(1) NULL,
  willing_to_join TINYINT(1) NULL,
  desired_customers_json JSON NULL,
  desired_partner_types_json JSON NULL,
  growth_obstacles_json JSON NULL,
  target_projects TEXT NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (member_id) REFERENCES members(id) ON DELETE CASCADE,
  FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS business_capabilities (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  org_id VARCHAR(36) NOT NULL,
  member_id VARCHAR(36) NOT NULL,
  capability_id VARCHAR(80) NOT NULL,
  detail VARCHAR(255) NULL,
  years_experience INT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_member_capability (member_id, capability_id),
  FOREIGN KEY (member_id) REFERENCES members(id) ON DELETE CASCADE,
  FOREIGN KEY (capability_id) REFERENCES capability_taxonomy(id),
  INDEX idx_bcap_capability (org_id, capability_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Licenses, certifications, insurance, past projects, capability statements.
CREATE TABLE IF NOT EXISTS business_credentials (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  org_id VARCHAR(36) NOT NULL,
  member_id VARCHAR(36) NOT NULL,
  kind ENUM('license', 'certification', 'insurance', 'past_project', 'capability_statement', 'reference') NOT NULL,
  title VARCHAR(255) NOT NULL,
  issuer VARCHAR(255) NULL,
  identifier VARCHAR(120) NULL,
  capability_id VARCHAR(80) NULL,
  project_value DECIMAL(14,2) NULL,
  currency CHAR(3) NULL,
  issued_at DATE NULL,
  expires_at DATE NULL,
  evidence_status ENUM('self_reported', 'documented', 'verified') NOT NULL DEFAULT 'self_reported',
  verification_source VARCHAR(255) NULL,
  verified_by_user_id VARCHAR(36) NULL,
  verified_at DATETIME NULL,
  visibility ENUM('members', 'teams_only', 'private') NOT NULL DEFAULT 'private',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (member_id) REFERENCES members(id) ON DELETE CASCADE,
  INDEX idx_cred_member (member_id),
  INDEX idx_cred_capability (org_id, capability_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------- Opportunity marketplace extensions ----------

CREATE TABLE IF NOT EXISTS opportunity_details (
  opportunity_id VARCHAR(36) NOT NULL PRIMARY KEY,
  org_id VARCHAR(36) NOT NULL,
  issuer VARCHAR(255) NULL,
  estimated_value DECIMAL(16,2) NULL,
  currency CHAR(3) NULL,
  deadline_at DATETIME NULL,
  deadline_tz VARCHAR(64) NULL,
  teaming_policy ENUM('open', 'invite_only', 'no_teaming') NOT NULL DEFAULT 'open',
  application_instructions TEXT NULL,
  listing_kind ENUM('open', 'forecast', 'historical_award') NOT NULL DEFAULT 'open',
  closed_at DATETIME NULL,
  closed_reason VARCHAR(255) NULL,
  amended_at DATETIME NULL,
  amendment_note TEXT NULL,
  source_checked_at DATETIME NULL,
  duplicate_of_id VARCHAR(36) NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (opportunity_id) REFERENCES opportunities(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS saved_searches (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  org_id VARCHAR(36) NOT NULL,
  member_id VARCHAR(36) NOT NULL,
  label VARCHAR(160) NOT NULL,
  query_json JSON NOT NULL,
  alerts_opt_in TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (member_id) REFERENCES members(id) ON DELETE CASCADE,
  INDEX idx_saved_search_member (member_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS opportunity_reports (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  org_id VARCHAR(36) NOT NULL,
  opportunity_id VARCHAR(36) NOT NULL,
  reporter_member_id VARCHAR(36) NOT NULL,
  reason ENUM('expired', 'duplicate', 'inaccurate', 'inappropriate', 'other') NOT NULL,
  note TEXT NULL,
  status ENUM('open', 'resolved', 'dismissed') NOT NULL DEFAULT 'open',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_opp_report (opportunity_id, reporter_member_id),
  FOREIGN KEY (opportunity_id) REFERENCES opportunities(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------- Build a Team ----------

CREATE TABLE IF NOT EXISTS team_pursuits (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  org_id VARCHAR(36) NOT NULL,
  owner_member_id VARCHAR(36) NOT NULL,
  kind ENUM('opportunity', 'alliance') NOT NULL DEFAULT 'opportunity',
  opportunity_id VARCHAR(36) NULL,
  source ENUM('published_listing', 'saved_project', 'manual', 'document', 'alliance') NOT NULL DEFAULT 'manual',
  title VARCHAR(255) NOT NULL,
  scope TEXT NULL,
  location VARCHAR(255) NULL,
  estimated_value DECIMAL(16,2) NULL,
  currency CHAR(3) NULL,
  deadline_at DATETIME NULL,
  deadline_tz VARCHAR(64) NULL,
  deliverables TEXT NULL,
  qualifications TEXT NULL,
  visibility ENUM('private', 'members', 'public') NOT NULL DEFAULT 'private',
  recruitment_open TINYINT(1) NOT NULL DEFAULT 0,
  status ENUM('draft', 'recruiting', 'qualification_review', 'active_pursuit', 'proposal_development',
              'submitted', 'under_review', 'awarded', 'not_awarded', 'withdrawn', 'completed', 'archived')
         NOT NULL DEFAULT 'draft',
  proposed_amount DECIMAL(16,2) NULL,
  proposed_currency CHAR(3) NULL,
  submitted_at DATETIME NULL,
  opportunity_changed_at DATETIME NULL,
  created_by_user_id VARCHAR(36) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE,
  FOREIGN KEY (owner_member_id) REFERENCES members(id) ON DELETE CASCADE,
  FOREIGN KEY (opportunity_id) REFERENCES opportunities(id) ON DELETE SET NULL,
  INDEX idx_pursuit_owner (owner_member_id),
  INDEX idx_pursuit_recruiting (org_id, recruitment_open, visibility, status),
  INDEX idx_pursuit_opp (opportunity_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS team_status_history (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  pursuit_id VARCHAR(36) NOT NULL,
  from_status VARCHAR(32) NULL,
  to_status VARCHAR(32) NOT NULL,
  changed_by_user_id VARCHAR(36) NULL,
  changed_by_member_id VARCHAR(36) NULL,
  note VARCHAR(500) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (pursuit_id) REFERENCES team_pursuits(id) ON DELETE CASCADE,
  INDEX idx_tsh_pursuit (pursuit_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- One row per participating business. Removal keeps the row (audit history)
-- with status 'removed'/'left'; access checks require status = 'active'.
CREATE TABLE IF NOT EXISTS team_members (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  pursuit_id VARCHAR(36) NOT NULL,
  member_id VARCHAR(36) NOT NULL,
  role ENUM('owner', 'administrator', 'proposal_manager', 'contributor', 'reviewer', 'observer') NOT NULL DEFAULT 'contributor',
  team_role_label VARCHAR(160) NULL,
  responsibilities TEXT NULL,
  status ENUM('active', 'removed', 'left') NOT NULL DEFAULT 'active',
  joined_via_invitation_id VARCHAR(36) NULL,
  joined_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ended_at DATETIME NULL,
  UNIQUE KEY uq_team_member (pursuit_id, member_id),
  FOREIGN KEY (pursuit_id) REFERENCES team_pursuits(id) ON DELETE CASCADE,
  FOREIGN KEY (member_id) REFERENCES members(id) ON DELETE CASCADE,
  INDEX idx_tm_member (member_id, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS team_requirements (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  pursuit_id VARCHAR(36) NOT NULL,
  capability_id VARCHAR(80) NULL,
  label VARCHAR(255) NOT NULL,
  description TEXT NULL,
  importance ENUM('mandatory', 'preferred', 'optional') NOT NULL DEFAULT 'mandatory',
  weight DECIMAL(6,2) NOT NULL DEFAULT 1.00,
  holder_scope ENUM('lead', 'specific', 'team') NOT NULL DEFAULT 'team',
  responsible_member_id VARCHAR(36) NULL,
  source_ref VARCHAR(255) NULL,
  needs_professional_review TINYINT(1) NOT NULL DEFAULT 0,
  suggestion_state ENUM('manual', 'suggested', 'approved', 'rejected') NOT NULL DEFAULT 'manual',
  sort_order INT NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (pursuit_id) REFERENCES team_pursuits(id) ON DELETE CASCADE,
  INDEX idx_treq_pursuit (pursuit_id, sort_order)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Claims that a business covers a requirement. Only rows with status
-- 'confirmed' from an ACTIVE team member, not expired, count toward confirmed
-- coverage; every requirement counts once (see lib/services/coverage.ts).
CREATE TABLE IF NOT EXISTS team_requirement_coverage (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  pursuit_id VARCHAR(36) NOT NULL,
  requirement_id VARCHAR(36) NOT NULL,
  member_id VARCHAR(36) NOT NULL,
  status ENUM('potential', 'partial', 'claimed', 'confirmed', 'rejected') NOT NULL DEFAULT 'claimed',
  evidence_note TEXT NULL,
  credential_id VARCHAR(36) NULL,
  evidence_expires_at DATE NULL,
  claimed_by_user_id VARCHAR(36) NULL,
  reviewed_by_user_id VARCHAR(36) NULL,
  reviewed_by_name VARCHAR(255) NULL,
  reviewed_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_req_member (requirement_id, member_id),
  FOREIGN KEY (requirement_id) REFERENCES team_requirements(id) ON DELETE CASCADE,
  FOREIGN KEY (pursuit_id) REFERENCES team_pursuits(id) ON DELETE CASCADE,
  FOREIGN KEY (member_id) REFERENCES members(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS team_shortlist (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  pursuit_id VARCHAR(36) NOT NULL,
  member_id VARCHAR(36) NOT NULL,
  requirement_id VARCHAR(36) NULL,
  state ENUM('shortlisted', 'dismissed', 'info_requested', 'introduced') NOT NULL DEFAULT 'shortlisted',
  manual_reason TEXT NULL,
  created_by_user_id VARCHAR(36) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_shortlist (pursuit_id, member_id),
  FOREIGN KEY (pursuit_id) REFERENCES team_pursuits(id) ON DELETE CASCADE,
  FOREIGN KEY (member_id) REFERENCES members(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- open_member_key is non-NULL only while an invitation is open, so the unique
-- key allows any number of closed invitations but at most one open one per
-- business per pursuit.
CREATE TABLE IF NOT EXISTS team_invitations (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  pursuit_id VARCHAR(36) NOT NULL,
  invited_member_id VARCHAR(36) NULL,
  invited_email VARCHAR(255) NULL,
  invited_business_name VARCHAR(255) NULL,
  requested_role ENUM('administrator', 'proposal_manager', 'contributor', 'reviewer', 'observer') NOT NULL DEFAULT 'contributor',
  team_role_label VARCHAR(160) NULL,
  responsibilities TEXT NULL,
  respond_by DATETIME NULL,
  qualifications TEXT NULL,
  opportunity_summary TEXT NULL,
  personal_message TEXT NULL,
  requirement_ids_json JSON NULL,
  status ENUM('draft', 'pending', 'viewed', 'accepted', 'declined', 'expired', 'withdrawn') NOT NULL DEFAULT 'draft',
  token_hash CHAR(64) NULL,
  token_used_at DATETIME NULL,
  expires_at DATETIME NULL,
  idempotency_key VARCHAR(80) NOT NULL,
  external_send_confirmed TINYINT(1) NOT NULL DEFAULT 0,
  sent_at DATETIME NULL,
  viewed_at DATETIME NULL,
  responded_at DATETIME NULL,
  responded_by_user_id VARCHAR(36) NULL,
  decline_reason VARCHAR(500) NULL,
  created_by_user_id VARCHAR(36) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  open_member_key VARCHAR(80) AS (
    CASE WHEN status IN ('draft', 'pending', 'viewed')
         THEN COALESCE(invited_member_id, CONCAT('email:', LOWER(invited_email)))
         ELSE NULL END
  ) STORED,
  UNIQUE KEY uq_invite_idem (idempotency_key),
  UNIQUE KEY uq_invite_token (token_hash),
  UNIQUE KEY uq_invite_open (pursuit_id, open_member_key),
  FOREIGN KEY (pursuit_id) REFERENCES team_pursuits(id) ON DELETE CASCADE,
  INDEX idx_inv_member (invited_member_id, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS team_invitation_messages (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  invitation_id VARCHAR(36) NOT NULL,
  author_member_id VARCHAR(36) NULL,
  author_user_id VARCHAR(36) NULL,
  body TEXT NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (invitation_id) REFERENCES team_invitations(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS team_applications (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  pursuit_id VARCHAR(36) NOT NULL,
  applicant_member_id VARCHAR(36) NOT NULL,
  requirement_id VARCHAR(36) NULL,
  proposed_role_label VARCHAR(160) NULL,
  message TEXT NULL,
  status ENUM('pending', 'accepted', 'declined', 'withdrawn') NOT NULL DEFAULT 'pending',
  reviewed_by_user_id VARCHAR(36) NULL,
  reviewed_at DATETIME NULL,
  created_by_user_id VARCHAR(36) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  open_key VARCHAR(36) AS (CASE WHEN status = 'pending' THEN applicant_member_id ELSE NULL END) STORED,
  UNIQUE KEY uq_app_open (pursuit_id, open_key),
  FOREIGN KEY (pursuit_id) REFERENCES team_pursuits(id) ON DELETE CASCADE,
  FOREIGN KEY (applicant_member_id) REFERENCES members(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS team_tasks (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  pursuit_id VARCHAR(36) NOT NULL,
  kind ENUM('task', 'proposal_section', 'milestone') NOT NULL DEFAULT 'task',
  title VARCHAR(255) NOT NULL,
  description TEXT NULL,
  assignee_member_id VARCHAR(36) NULL,
  assignee_name VARCHAR(255) NULL,
  reviewer_member_id VARCHAR(36) NULL,
  due_at DATETIME NULL,
  depends_on_task_id VARCHAR(36) NULL,
  status ENUM('todo', 'in_progress', 'in_review', 'done') NOT NULL DEFAULT 'todo',
  review_status ENUM('none', 'requested', 'approved', 'changes_requested') NOT NULL DEFAULT 'none',
  reviewed_by_user_id VARCHAR(36) NULL,
  reviewed_at DATETIME NULL,
  reminder_at DATETIME NULL,
  completed_at DATETIME NULL,
  created_by_user_id VARCHAR(36) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (pursuit_id) REFERENCES team_pursuits(id) ON DELETE CASCADE,
  INDEX idx_ttask_pursuit (pursuit_id, status),
  INDEX idx_ttask_assignee (assignee_member_id, status, due_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS team_comments (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  pursuit_id VARCHAR(36) NOT NULL,
  task_id VARCHAR(36) NULL,
  author_member_id VARCHAR(36) NOT NULL,
  author_user_id VARCHAR(36) NULL,
  author_name VARCHAR(255) NULL,
  body TEXT NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (pursuit_id) REFERENCES team_pursuits(id) ON DELETE CASCADE,
  INDEX idx_tcomment (pursuit_id, task_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Versioned files. Each upload is a new row; logical_key groups versions.
-- visibility: team = all active members; managers = owner/administrator/
-- proposal_manager; uploader_only = the uploading business (confidential pricing).
CREATE TABLE IF NOT EXISTS team_files (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  pursuit_id VARCHAR(36) NOT NULL,
  logical_key VARCHAR(36) NOT NULL,
  version INT NOT NULL DEFAULT 1,
  title VARCHAR(255) NOT NULL,
  file_path VARCHAR(500) NOT NULL,
  file_name VARCHAR(255) NOT NULL,
  file_size BIGINT NULL,
  content_type VARCHAR(100) NULL,
  sha256 CHAR(64) NULL,
  visibility ENUM('team', 'managers', 'uploader_only') NOT NULL DEFAULT 'team',
  is_confidential_pricing TINYINT(1) NOT NULL DEFAULT 0,
  include_in_package TINYINT(1) NOT NULL DEFAULT 0,
  approval_status ENUM('none', 'approved', 'rejected') NOT NULL DEFAULT 'none',
  approved_by_user_id VARCHAR(36) NULL,
  approved_at DATETIME NULL,
  uploaded_by_member_id VARCHAR(36) NOT NULL,
  uploaded_by_user_id VARCHAR(36) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_file_version (logical_key, version),
  FOREIGN KEY (pursuit_id) REFERENCES team_pursuits(id) ON DELETE CASCADE,
  INDEX idx_tfile_pursuit (pursuit_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS team_activity (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  pursuit_id VARCHAR(36) NOT NULL,
  actor_user_id VARCHAR(36) NULL,
  actor_member_id VARCHAR(36) NULL,
  action VARCHAR(80) NOT NULL,
  summary VARCHAR(500) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (pursuit_id) REFERENCES team_pursuits(id) ON DELETE CASCADE,
  INDEX idx_tact (pursuit_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------- Outcomes and impact ----------

-- One award per pursuit; award_ref is the stable external identifier (contract
-- number) and is unique per org so the same award cannot be recorded twice.
CREATE TABLE IF NOT EXISTS pursuit_awards (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  org_id VARCHAR(36) NOT NULL,
  pursuit_id VARCHAR(36) NOT NULL,
  opportunity_id VARCHAR(36) NULL,
  award_ref VARCHAR(120) NULL,
  awarded_amount DECIMAL(16,2) NOT NULL,
  currency CHAR(3) NOT NULL DEFAULT 'USD',
  awarded_at DATE NOT NULL,
  evidence_status ENUM('self_reported', 'documented', 'verified') NOT NULL DEFAULT 'self_reported',
  evidence_note VARCHAR(500) NULL,
  recorded_by_user_id VARCHAR(36) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_award_pursuit (pursuit_id),
  UNIQUE KEY uq_award_ref (org_id, award_ref),
  FOREIGN KEY (pursuit_id) REFERENCES team_pursuits(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS award_member_shares (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  award_id VARCHAR(36) NOT NULL,
  member_id VARCHAR(36) NOT NULL,
  share_amount DECIMAL(16,2) NOT NULL,
  currency CHAR(3) NOT NULL DEFAULT 'USD',
  evidence_status ENUM('self_reported', 'documented', 'verified') NOT NULL DEFAULT 'self_reported',
  recorded_by_user_id VARCHAR(36) NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_award_member (award_id, member_id),
  FOREIGN KEY (award_id) REFERENCES pursuit_awards(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS award_receipts (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  award_id VARCHAR(36) NOT NULL,
  member_id VARCHAR(36) NOT NULL,
  amount DECIMAL(16,2) NOT NULL,
  currency CHAR(3) NOT NULL DEFAULT 'USD',
  received_at DATE NOT NULL,
  evidence_status ENUM('self_reported', 'documented', 'verified') NOT NULL DEFAULT 'self_reported',
  note VARCHAR(500) NULL,
  idempotency_key VARCHAR(80) NOT NULL,
  recorded_by_user_id VARCHAR(36) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_receipt_idem (idempotency_key),
  FOREIGN KEY (award_id) REFERENCES pursuit_awards(id) ON DELETE CASCADE,
  INDEX idx_receipt_member (member_id, received_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Matching feedback and dismissals (respected by every recommender).
CREATE TABLE IF NOT EXISTS match_feedback (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  org_id VARCHAR(36) NOT NULL,
  member_id VARCHAR(36) NOT NULL,
  candidate_member_id VARCHAR(36) NOT NULL,
  context_type ENUM('strategic', 'pursuit') NOT NULL DEFAULT 'strategic',
  context_id VARCHAR(36) NOT NULL DEFAULT '',
  feedback ENUM('relevant', 'unsuitable', 'already_connected', 'introduction_requested',
                'meeting_held', 'collaboration_started', 'dismissed') NOT NULL,
  note VARCHAR(500) NULL,
  created_by_user_id VARCHAR(36) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_feedback (member_id, candidate_member_id, context_type, context_id, feedback),
  INDEX idx_feedback_member (member_id, feedback)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------- Assessment, plan, dashboard, assistance ----------

CREATE TABLE IF NOT EXISTS growth_assessments (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  org_id VARCHAR(36) NOT NULL,
  member_id VARCHAR(36) NOT NULL,
  answers_json JSON NOT NULL,
  result_json JSON NULL,
  status ENUM('in_progress', 'complete') NOT NULL DEFAULT 'in_progress',
  started_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  completed_at DATETIME NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (member_id) REFERENCES members(id) ON DELETE CASCADE,
  INDEX idx_ga_member (member_id, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS growth_plan_tasks (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  org_id VARCHAR(36) NOT NULL,
  member_id VARCHAR(36) NOT NULL,
  week INT NOT NULL DEFAULT 1,
  title VARCHAR(255) NOT NULL,
  detail TEXT NULL,
  owner_name VARCHAR(255) NULL,
  due_date DATE NULL,
  status ENUM('todo', 'in_progress', 'done', 'skipped') NOT NULL DEFAULT 'todo',
  link_href VARCHAR(255) NULL,
  source ENUM('assessment', 'manual') NOT NULL DEFAULT 'assessment',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (member_id) REFERENCES members(id) ON DELETE CASCADE,
  INDEX idx_gpt_member (member_id, week)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS dashboard_action_state (
  member_id VARCHAR(36) NOT NULL,
  action_key VARCHAR(160) NOT NULL,
  state ENUM('done', 'dismissed', 'snoozed') NOT NULL,
  snoozed_until DATETIME NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (member_id, action_key),
  FOREIGN KEY (member_id) REFERENCES members(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS partner_needs (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  org_id VARCHAR(36) NOT NULL,
  member_id VARCHAR(36) NOT NULL,
  capability_id VARCHAR(80) NULL,
  description TEXT NOT NULL,
  partner_type VARCHAR(80) NULL,
  alerts_opt_in TINYINT(1) NOT NULL DEFAULT 0,
  visibility ENUM('private', 'members') NOT NULL DEFAULT 'members',
  status ENUM('open', 'fulfilled', 'closed') NOT NULL DEFAULT 'open',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (member_id) REFERENCES members(id) ON DELETE CASCADE,
  INDEX idx_need_org (org_id, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS concierge_requests (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  org_id VARCHAR(36) NOT NULL,
  member_id VARCHAR(36) NOT NULL,
  pursuit_id VARCHAR(36) NULL,
  kind ENUM('partner_search', 'introduction', 'pursuit_help', 'profile_help', 'other') NOT NULL DEFAULT 'partner_search',
  description TEXT NOT NULL,
  consent_to_share TINYINT(1) NOT NULL DEFAULT 0,
  status ENUM('open', 'assigned', 'in_progress', 'resolved', 'closed') NOT NULL DEFAULT 'open',
  assigned_user_id VARCHAR(36) NULL,
  follow_up_at DATE NULL,
  resolution TEXT NULL,
  is_pilot TINYINT(1) NOT NULL DEFAULT 0,
  created_by_user_id VARCHAR(36) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (member_id) REFERENCES members(id) ON DELETE CASCADE,
  INDEX idx_concierge_org (org_id, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Pilot cohort (optional). Enrollment is an explicit admin action with consent;
-- nothing in the app enrolls or contacts members automatically.
CREATE TABLE IF NOT EXISTS pilot_enrollments (
  member_id VARCHAR(36) NOT NULL PRIMARY KEY,
  org_id VARCHAR(36) NOT NULL,
  cohort VARCHAR(80) NOT NULL DEFAULT 'pilot-50',
  consent_recorded_at DATETIME NOT NULL,
  baseline_goals TEXT NULL,
  last_review_at DATE NULL,
  feedback TEXT NULL,
  enrolled_by_user_id VARCHAR(36) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (member_id) REFERENCES members(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------- Seed: platform capability taxonomy ----------
INSERT IGNORE INTO capability_taxonomy (id, label, sector, synonyms_json) VALUES
  ('general_contracting', 'General contracting', 'construction', JSON_ARRAY('gc', 'general contractor', 'prime contractor', 'construction management')),
  ('electrical', 'Electrical contracting', 'construction', JSON_ARRAY('electrical', 'electrician', 'electrical contractor', 'power distribution', 'lighting')),
  ('plumbing', 'Plumbing', 'construction', JSON_ARRAY('plumber', 'plumbing contractor', 'piping', 'water and sewer')),
  ('hvac', 'HVAC / mechanical', 'construction', JSON_ARRAY('hvac', 'mechanical', 'heating', 'air conditioning', 'ventilation')),
  ('concrete', 'Concrete and foundations', 'construction', JSON_ARRAY('concrete', 'foundation', 'flatwork')),
  ('roofing', 'Roofing', 'construction', JSON_ARRAY('roofer', 'roof')),
  ('fire_protection', 'Fire protection', 'construction', JSON_ARRAY('fire sprinkler', 'fire alarm', 'life safety')),
  ('site_work', 'Site work and excavation', 'construction', JSON_ARRAY('excavation', 'grading', 'earthwork', 'civil site')),
  ('architecture', 'Architecture and design', 'construction', JSON_ARRAY('architect', 'architectural design')),
  ('cloud_infrastructure', 'Cloud infrastructure', 'technology', JSON_ARRAY('cloud', 'aws', 'azure', 'gcp', 'cloud migration', 'devops')),
  ('cybersecurity', 'Cybersecurity', 'technology', JSON_ARRAY('security', 'infosec', 'soc', 'penetration testing', 'zero trust', 'cmmc')),
  ('software_development', 'Software development', 'technology', JSON_ARRAY('software', 'app development', 'custom software', 'web application')),
  ('data_analytics', 'Data and analytics', 'technology', JSON_ARRAY('data', 'analytics', 'business intelligence', 'bi', 'data engineering')),
  ('ai_ml', 'AI and machine learning', 'technology', JSON_ARRAY('ai', 'machine learning', 'ml', 'artificial intelligence', 'automation')),
  ('it_managed_services', 'IT managed services', 'technology', JSON_ARRAY('msp', 'managed it', 'help desk', 'it support')),
  ('networking', 'Networking and telecom', 'technology', JSON_ARRAY('network', 'telecom', 'low voltage', 'structured cabling')),
  ('branding', 'Branding and identity', 'creative', JSON_ARRAY('brand', 'brand strategy', 'logo', 'visual identity')),
  ('video_production', 'Video and media production', 'creative', JSON_ARRAY('video', 'production', 'film', 'photography', 'media production')),
  ('web_design', 'Web design', 'creative', JSON_ARRAY('website', 'web development', 'ux', 'ui design')),
  ('copywriting', 'Copywriting and content', 'creative', JSON_ARRAY('content', 'copy', 'writing', 'content marketing')),
  ('digital_marketing', 'Digital marketing', 'creative', JSON_ARRAY('marketing', 'seo', 'social media', 'paid media', 'advertising')),
  ('event_production', 'Event production', 'creative', JSON_ARRAY('events', 'event planning', 'av production')),
  ('legal', 'Legal services', 'professional_services', JSON_ARRAY('attorney', 'lawyer', 'contracts')),
  ('accounting', 'Accounting and finance', 'professional_services', JSON_ARRAY('accountant', 'cpa', 'bookkeeping', 'audit', 'finance')),
  ('hr_staffing', 'HR and staffing', 'professional_services', JSON_ARRAY('staffing', 'recruiting', 'human resources', 'workforce')),
  ('management_consulting', 'Management consulting', 'professional_services', JSON_ARRAY('consulting', 'strategy', 'operations consulting')),
  ('project_management', 'Project management', 'professional_services', JSON_ARRAY('pmp', 'program management', 'project manager')),
  ('proposal_writing', 'Proposal writing', 'professional_services', JSON_ARRAY('proposal', 'grant writing', 'bid writing', 'capture management')),
  ('training', 'Training and education', 'professional_services', JSON_ARRAY('training', 'workshops', 'curriculum')),
  ('logistics', 'Logistics and supply', 'professional_services', JSON_ARRAY('logistics', 'supply chain', 'distribution', 'procurement')),
  ('janitorial', 'Janitorial and facilities', 'professional_services', JSON_ARRAY('cleaning', 'facilities maintenance', 'custodial'));

INSERT IGNORE INTO schema_migrations (version) VALUES ('004_build_a_team');
