-- =====================================================================
-- EVOALLIANCE Migration 003 — Full ChamberCore Feature Parity Tables
-- Non-destructive (`CREATE TABLE IF NOT EXISTS`). Safe to run in phpMyAdmin.
-- =====================================================================

-- 1. Community Stories & Member Spotlights
CREATE TABLE IF NOT EXISTS community_stories (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  org_id VARCHAR(36) NOT NULL,
  member_id VARCHAR(36) NULL,
  title VARCHAR(255) NOT NULL,
  category ENUM('milestone', 'community_impact', 'innovation', 'partnership_win', 'member_spotlight') NOT NULL DEFAULT 'member_spotlight',
  summary TEXT NOT NULL,
  body TEXT NOT NULL,
  image_url TEXT NULL,
  status ENUM('pending', 'published', 'returned', 'archived') NOT NULL DEFAULT 'pending',
  review_notes TEXT NULL,
  published_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE,
  FOREIGN KEY (member_id) REFERENCES members(id) ON DELETE SET NULL,
  INDEX idx_stories_org_status (org_id, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. Ribbon Cuttings, Grand Openings & Business Milestones
CREATE TABLE IF NOT EXISTS milestone_requests (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  org_id VARCHAR(36) NOT NULL,
  member_id VARCHAR(36) NOT NULL,
  milestone_type ENUM('ribbon_cutting', 'grand_opening', 'expansion', 'anniversary', 'business_showcase') NOT NULL DEFAULT 'ribbon_cutting',
  title VARCHAR(255) NOT NULL,
  preferred_date DATE NOT NULL,
  location VARCHAR(255) NOT NULL,
  expected_guests INT NULL DEFAULT 25,
  notes TEXT NULL,
  status ENUM('pending', 'approved', 'scheduled', 'completed', 'declined') NOT NULL DEFAULT 'pending',
  staff_notes TEXT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE,
  FOREIGN KEY (member_id) REFERENCES members(id) ON DELETE CASCADE,
  INDEX idx_milestones_org_status (org_id, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. Sponsorship Packages & Commitments
CREATE TABLE IF NOT EXISTS sponsorship_packages (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  org_id VARCHAR(36) NOT NULL,
  name VARCHAR(255) NOT NULL,
  tier_level ENUM('title', 'platinum', 'gold', 'event', 'community') NOT NULL DEFAULT 'event',
  price DECIMAL(10,2) NULL DEFAULT NULL,
  slots_total INT NOT NULL DEFAULT 5,
  deliverables TEXT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sponsorship_commitments (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  org_id VARCHAR(36) NOT NULL,
  package_id VARCHAR(36) NOT NULL,
  member_id VARCHAR(36) NULL,
  sponsor_name VARCHAR(255) NOT NULL,
  amount DECIMAL(10,2) NULL DEFAULT NULL,
  status ENUM('inquiry', 'committed', 'paid', 'completed', 'cancelled') NOT NULL DEFAULT 'inquiry',
  notes TEXT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE,
  FOREIGN KEY (package_id) REFERENCES sponsorship_packages(id) ON DELETE CASCADE,
  FOREIGN KEY (member_id) REFERENCES members(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. Communications Hub Announcements & Broadcasts
CREATE TABLE IF NOT EXISTS alliance_announcements (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  org_id VARCHAR(36) NOT NULL,
  subject VARCHAR(255) NOT NULL,
  audience ENUM('all_active', 'founding_cohort', 'pending_members', 'board_leadership') NOT NULL DEFAULT 'all_active',
  body TEXT NOT NULL,
  send_email TINYINT(1) NOT NULL DEFAULT 0,
  recipients_count INT NOT NULL DEFAULT 0,
  sent_by_user_id VARCHAR(36) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE,
  INDEX idx_announcements_org (org_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5. AI Executive Sandbox Cohort Reservations
CREATE TABLE IF NOT EXISTS sandbox_cohort_reservations (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  org_id VARCHAR(36) NOT NULL,
  member_id VARCHAR(36) NOT NULL,
  cohort_code VARCHAR(80) NOT NULL,
  cohort_title VARCHAR(255) NOT NULL,
  session_date VARCHAR(80) NOT NULL,
  role_track ENUM('owner', 'operations', 'finance', 'marketing') NOT NULL DEFAULT 'owner',
  status ENUM('reserved', 'cancelled') NOT NULL DEFAULT 'reserved',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_member_cohort (member_id, cohort_code),
  FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE,
  FOREIGN KEY (member_id) REFERENCES members(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 6. Member Profile Rich Media (Validated HTTPS Images & YouTube/Vimeo Video)
CREATE TABLE IF NOT EXISTS member_profile_media (
  member_id VARCHAR(36) NOT NULL PRIMARY KEY,
  org_id VARCHAR(36) NOT NULL,
  cover_image_url TEXT NULL,
  logo_image_url TEXT NULL,
  video_url TEXT NULL,
  gallery_urls_json JSON NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE,
  FOREIGN KEY (member_id) REFERENCES members(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 7. Personal Profile Analytics (Anonymized, Deduplicated Per Day)
CREATE TABLE IF NOT EXISTS profile_engagement_events (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  org_id VARCHAR(36) NOT NULL,
  target_member_id VARCHAR(36) NOT NULL,
  event_kind ENUM('profile_view', 'website_click', 'video_open', 'connection_click') NOT NULL,
  viewer_hash VARCHAR(64) NOT NULL,
  event_day DATE NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_daily_engagement (target_member_id, event_kind, viewer_hash, event_day),
  FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE,
  FOREIGN KEY (target_member_id) REFERENCES members(id) ON DELETE CASCADE,
  INDEX idx_engagement_target_day (target_member_id, event_day)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO schema_migrations (version) VALUES ('003_chambercore_full_parity');
