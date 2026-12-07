-- =====================================================================
-- EVOALLIANCE — Authoritative Non-Destructive MySQL Schema DDL
-- EVOBRAND CONCEPTS, LLC | EVOBRAND ONE (CONNECT Pillar)
-- Safe idempotent bootstrap (`CREATE TABLE IF NOT EXISTS` — zero DROP TABLE)
-- =====================================================================

-- 0. Schema Migrations Ledger
CREATE TABLE IF NOT EXISTS schema_migrations (
  version VARCHAR(64) NOT NULL PRIMARY KEY,
  applied_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 1. Users (Authentication & Ecosystem Identity Hooks)
CREATE TABLE IF NOT EXISTS users (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  email VARCHAR(255) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  full_name VARCHAR(255) NULL,
  role VARCHAR(50) NOT NULL DEFAULT 'user',
  ecosystem_user_id VARCHAR(64) NULL UNIQUE,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_users_email (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. Organizations (Canonical EVOALLIANCE Network + Regional Chapters/Tenants)
CREATE TABLE IF NOT EXISTS organizations (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  slug VARCHAR(255) NOT NULL UNIQUE,
  logo_url TEXT NULL,
  primary_color VARCHAR(50) NOT NULL DEFAULT '#003258',
  market_region VARCHAR(120) NOT NULL DEFAULT 'Dallas-Fort Worth, TX',
  advocacy_enabled TINYINT(1) NOT NULL DEFAULT 1,
  plan_tier ENUM('starter', 'professional', 'enterprise') NOT NULL DEFAULT 'enterprise',
  member_limit INT NULL DEFAULT NULL,
  stripe_customer_id VARCHAR(255) NULL UNIQUE,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. Organization Administrators & Staff
CREATE TABLE IF NOT EXISTS org_members (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  org_id VARCHAR(36) NOT NULL,
  user_id VARCHAR(255) NOT NULL,
  role ENUM('owner', 'admin', 'staff') NOT NULL DEFAULT 'staff',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_org_user (org_id, user_id),
  FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE,
  INDEX idx_org_members_user (user_id),
  INDEX idx_org_members_org (org_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. Configurable Membership Plans & Tiers (Admin-Managed, Zero Hardcoded Pricing)
CREATE TABLE IF NOT EXISTS membership_plans (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  org_id VARCHAR(36) NOT NULL,
  slug VARCHAR(100) NOT NULL,
  name VARCHAR(255) NOT NULL,
  tier_category ENUM('founding', 'individual', 'business', 'corporate', 'enterprise', 'strategic_partner', 'sponsorship') NOT NULL DEFAULT 'business',
  tagline VARCHAR(255) NULL,
  description TEXT NULL,
  monthly_price DECIMAL(10,2) NULL DEFAULT NULL,
  annual_price DECIMAL(10,2) NULL DEFAULT NULL,
  promotional_price DECIMAL(10,2) NULL DEFAULT NULL,
  promotional_label VARCHAR(120) NULL,
  stripe_monthly_price_id VARCHAR(255) NULL,
  stripe_annual_price_id VARCHAR(255) NULL,
  included_seats INT NOT NULL DEFAULT 1,
  is_founding TINYINT(1) NOT NULL DEFAULT 0,
  is_public TINYINT(1) NOT NULL DEFAULT 1,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  sort_order INT NOT NULL DEFAULT 0,
  entitlements_json JSON NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_org_plan_slug (org_id, slug),
  FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5. Alliance Members (Business Accounts)
CREATE TABLE IF NOT EXISTS members (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  org_id VARCHAR(36) NOT NULL,
  user_id VARCHAR(255) NULL,
  plan_id VARCHAR(36) NULL,
  business_name VARCHAR(255) NOT NULL,
  contact_name VARCHAR(255) NULL,
  email VARCHAR(255) NULL,
  phone VARCHAR(100) NULL,
  category VARCHAR(100) NULL,
  market_region VARCHAR(120) NOT NULL DEFAULT 'Dallas-Fort Worth, TX',
  tier ENUM('bronze', 'silver', 'gold') NOT NULL DEFAULT 'bronze',
  billing_interval ENUM('monthly', 'annual', 'custom') NOT NULL DEFAULT 'annual',
  is_founding TINYINT(1) NOT NULL DEFAULT 0,
  auto_renew TINYINT(1) NOT NULL DEFAULT 1,
  status ENUM('active', 'pending', 'lapsed', 'archived') NOT NULL DEFAULT 'active',
  member_since DATE NOT NULL,
  notes TEXT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE,
  FOREIGN KEY (plan_id) REFERENCES membership_plans(id) ON DELETE SET NULL,
  INDEX idx_members_org (org_id),
  INDEX idx_members_status (status),
  INDEX idx_members_region (market_region)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 6. Authorized Business Representatives (Multi-Seat Support per Business Account)
CREATE TABLE IF NOT EXISTS business_representatives (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  org_id VARCHAR(36) NOT NULL,
  member_id VARCHAR(36) NOT NULL,
  user_id VARCHAR(36) NULL,
  full_name VARCHAR(255) NOT NULL,
  title VARCHAR(150) NULL,
  email VARCHAR(255) NOT NULL,
  phone VARCHAR(100) NULL,
  rep_role ENUM('primary', 'representative', 'billing') NOT NULL DEFAULT 'representative',
  is_public_contact TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_member_rep_email (member_id, email),
  FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE,
  FOREIGN KEY (member_id) REFERENCES members(id) ON DELETE CASCADE,
  INDEX idx_rep_user (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 7. Intelligent Business Profiles (Structured Business Intelligence & Privacy)
CREATE TABLE IF NOT EXISTS business_profiles (
  member_id VARCHAR(36) NOT NULL PRIMARY KEY,
  org_id VARCHAR(36) NOT NULL,
  ecosystem_business_id VARCHAR(64) NULL UNIQUE,
  headline VARCHAR(255) NULL,
  industry VARCHAR(120) NULL,
  business_size ENUM('solo', '2_10', '11_50', '51_200', '201_500', '500_plus') NULL,
  years_in_business INT NULL,
  headquarters_city VARCHAR(120) NULL DEFAULT 'Dallas-Fort Worth',
  headquarters_state VARCHAR(60) NULL DEFAULT 'TX',
  service_areas_json JSON NULL,
  products_services_json JSON NULL,
  core_capabilities_json JSON NULL,
  target_customers_json JSON NULL,
  business_objectives_json JSON NULL,
  partnership_interests_json JSON NULL,
  business_challenges_json JSON NULL,
  naics_codes_json JSON NULL,
  govcon_experience ENUM('none', 'exploring', 'subcontractor', 'prime_contractor') NOT NULL DEFAULT 'none',
  certifications_json JSON NULL,
  capability_statement_doc_id VARCHAR(36) NULL,
  capability_statement_url TEXT NULL,
  social_profiles_json JSON NULL,
  ai_readiness_level ENUM('unassessed', 'exploring', 'piloting', 'operational', 'ai_native') NOT NULL DEFAULT 'unassessed',
  technology_needs_json JSON NULL,
  collaboration_preferences_json JSON NULL,
  open_to_introductions TINYINT(1) NOT NULL DEFAULT 1,
  allow_direct_messages TINYINT(1) NOT NULL DEFAULT 1,
  visibility_level ENUM('public', 'members_only', 'private') NOT NULL DEFAULT 'members_only',
  privacy_controls_json JSON NULL,
  completeness_score INT NOT NULL DEFAULT 20,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (member_id) REFERENCES members(id) ON DELETE CASCADE,
  FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE,
  INDEX idx_bp_org_industry (org_id, industry),
  INDEX idx_bp_visibility (visibility_level)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 8. Business Network Directory Listings (Preserved + Linked)
CREATE TABLE IF NOT EXISTS directory_listings (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  org_id VARCHAR(36) NOT NULL,
  member_id VARCHAR(36) NOT NULL UNIQUE,
  is_public TINYINT(1) NOT NULL DEFAULT 1,
  description TEXT NULL,
  website_url TEXT NULL,
  address TEXT NULL,
  logo_url TEXT NULL,
  featured TINYINT(1) NOT NULL DEFAULT 0,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE,
  FOREIGN KEY (member_id) REFERENCES members(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 9. Saved Business Profiles
CREATE TABLE IF NOT EXISTS saved_businesses (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  org_id VARCHAR(36) NOT NULL,
  member_id VARCHAR(36) NOT NULL,
  saved_member_id VARCHAR(36) NOT NULL,
  notes VARCHAR(255) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_saved_business (member_id, saved_member_id),
  FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE,
  FOREIGN KEY (member_id) REFERENCES members(id) ON DELETE CASCADE,
  FOREIGN KEY (saved_member_id) REFERENCES members(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 10. Strategic Business Connections & Introductions
CREATE TABLE IF NOT EXISTS business_connections (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  org_id VARCHAR(36) NOT NULL,
  requester_member_id VARCHAR(36) NOT NULL,
  recipient_member_id VARCHAR(36) NOT NULL,
  connection_type ENUM('connection', 'partnership', 'strategic_intro') NOT NULL DEFAULT 'connection',
  status ENUM('pending', 'accepted', 'declined', 'archived') NOT NULL DEFAULT 'pending',
  intro_message TEXT NULL,
  match_reasons_json JSON NULL,
  brokered_by_user_id VARCHAR(36) NULL,
  responded_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_member_pair (requester_member_id, recipient_member_id),
  FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE,
  FOREIGN KEY (requester_member_id) REFERENCES members(id) ON DELETE CASCADE,
  FOREIGN KEY (recipient_member_id) REFERENCES members(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 11. Strategic Referrals Tracking
CREATE TABLE IF NOT EXISTS referrals (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  org_id VARCHAR(36) NOT NULL,
  from_member_id VARCHAR(36) NOT NULL,
  to_member_id VARCHAR(36) NOT NULL,
  prospect_organization VARCHAR(255) NOT NULL,
  prospect_contact VARCHAR(255) NULL,
  summary TEXT NOT NULL,
  referral_type ENUM('client_lead', 'teaming_partner', 'supplier_vendor', 'ecosystem_handoff') NOT NULL DEFAULT 'client_lead',
  status ENUM('sent', 'accepted', 'in_progress', 'closed_won', 'closed_no_fit') NOT NULL DEFAULT 'sent',
  self_reported_value DECIMAL(12,2) NULL,
  outcome_notes TEXT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE,
  FOREIGN KEY (from_member_id) REFERENCES members(id) ON DELETE CASCADE,
  FOREIGN KEY (to_member_id) REFERENCES members(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 12. Private Member Messaging
CREATE TABLE IF NOT EXISTS message_threads (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  org_id VARCHAR(36) NOT NULL,
  member_a_id VARCHAR(36) NOT NULL,
  member_b_id VARCHAR(36) NOT NULL,
  subject VARCHAR(255) NULL,
  last_message_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_thread_members (member_a_id, member_b_id),
  FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE,
  FOREIGN KEY (member_a_id) REFERENCES members(id) ON DELETE CASCADE,
  FOREIGN KEY (member_b_id) REFERENCES members(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS messages (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  org_id VARCHAR(36) NOT NULL,
  thread_id VARCHAR(36) NOT NULL,
  sender_member_id VARCHAR(36) NOT NULL,
  body TEXT NOT NULL,
  read_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE,
  FOREIGN KEY (thread_id) REFERENCES message_threads(id) ON DELETE CASCADE,
  FOREIGN KEY (sender_member_id) REFERENCES members(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 13. Business Opportunity Center
CREATE TABLE IF NOT EXISTS opportunities (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  org_id VARCHAR(36) NOT NULL,
  member_id VARCHAR(36) NULL,
  source_type ENUM('member', 'alliance', 'evogovcon', 'partner') NOT NULL DEFAULT 'member',
  external_source_id VARCHAR(191) NULL,
  category ENUM(
    'strategic_partnership',
    'gov_contract',
    'commercial_contract',
    'subcontracting',
    'supplier_opportunity',
    'rfp',
    'rfq',
    'business_referral',
    'joint_venture',
    'collaboration',
    'workforce',
    'sponsorship'
  ) NOT NULL DEFAULT 'strategic_partnership',
  title VARCHAR(255) NOT NULL,
  summary TEXT NOT NULL,
  requirements TEXT NULL,
  naics_codes_json JSON NULL,
  capabilities_needed_json JSON NULL,
  location VARCHAR(255) NULL DEFAULT 'Dallas-Fort Worth, TX',
  estimated_value_band VARCHAR(100) NULL,
  external_url TEXT NULL,
  external_updated_at DATETIME NULL,
  expires_at DATETIME NULL,
  status ENUM('pending', 'approved', 'archived', 'expired') NOT NULL DEFAULT 'pending',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE,
  FOREIGN KEY (member_id) REFERENCES members(id) ON DELETE SET NULL,
  UNIQUE KEY uq_opp_external_source (org_id, source_type, external_source_id),
  INDEX idx_opp_org_status (org_id, status),
  INDEX idx_opp_category (category)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS saved_opportunities (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  org_id VARCHAR(36) NOT NULL,
  member_id VARCHAR(36) NOT NULL,
  opportunity_id VARCHAR(36) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_saved_opp (member_id, opportunity_id),
  FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE,
  FOREIGN KEY (member_id) REFERENCES members(id) ON DELETE CASCADE,
  FOREIGN KEY (opportunity_id) REFERENCES opportunities(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 14. Subscriptions, Promotional Codes, Dues Tier Pricing & Invoices (Preserved + Fixed)
CREATE TABLE IF NOT EXISTS subscriptions (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  org_id VARCHAR(36) NOT NULL UNIQUE,
  stripe_subscription_id VARCHAR(255) NULL UNIQUE,
  stripe_price_id VARCHAR(255) NULL,
  plan_tier ENUM('starter', 'professional', 'enterprise') NOT NULL DEFAULT 'enterprise',
  status VARCHAR(50) NOT NULL DEFAULT 'active',
  current_period_end DATETIME NULL,
  cancel_at_period_end TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS promotional_codes (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  org_id VARCHAR(36) NOT NULL,
  code VARCHAR(64) NOT NULL,
  discount_type ENUM('percent', 'fixed') NOT NULL DEFAULT 'percent',
  discount_value DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  applies_to_plan_id VARCHAR(36) NULL,
  max_redemptions INT NULL,
  redeemed_count INT NOT NULL DEFAULT 0,
  expires_at DATETIME NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_org_promo (org_id, code),
  FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS org_invites (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  org_id VARCHAR(36) NOT NULL,
  email VARCHAR(255) NOT NULL,
  role ENUM('admin', 'staff', 'member') NOT NULL DEFAULT 'staff',
  token VARCHAR(255) NOT NULL UNIQUE,
  member_id VARCHAR(36) NULL,
  invited_by VARCHAR(255) NULL,
  accepted_at DATETIME NULL,
  expires_at DATETIME NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS dues_tier_pricing (
  org_id VARCHAR(36) NOT NULL,
  tier ENUM('bronze', 'silver', 'gold') NOT NULL,
  annual_price DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (org_id, tier),
  FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS dues_invoices (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  org_id VARCHAR(36) NOT NULL,
  member_id VARCHAR(36) NOT NULL,
  plan_id VARCHAR(36) NULL,
  description VARCHAR(255) NOT NULL,
  amount DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  due_date DATE NOT NULL,
  status ENUM('pending', 'paid', 'void') NOT NULL DEFAULT 'pending',
  payment_method ENUM('cash', 'check', 'card', 'ach', 'other') NULL,
  paid_at DATETIME NULL,
  notes TEXT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE,
  FOREIGN KEY (member_id) REFERENCES members(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 15. Alliance Events, Sponsorships & Registrations
CREATE TABLE IF NOT EXISTS events (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  org_id VARCHAR(36) NOT NULL,
  title VARCHAR(255) NOT NULL,
  event_type ENUM(
    'executive_roundtable',
    'strategic_networking',
    'business_matchmaking',
    'govcon_workshop',
    'ai_workshop',
    'procurement_readiness',
    'business_showcase',
    'partner_hosted',
    'founding_gathering',
    'general'
  ) NOT NULL DEFAULT 'strategic_networking',
  format ENUM('in_person', 'virtual', 'hybrid') NOT NULL DEFAULT 'in_person',
  is_private TINYINT(1) NOT NULL DEFAULT 0,
  description TEXT NULL,
  location VARCHAR(255) NULL,
  virtual_url TEXT NULL,
  starts_at DATETIME NOT NULL,
  price DECIMAL(10,2) NULL DEFAULT 0.00,
  capacity INT NULL,
  sponsorship_available TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS event_registrations (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  org_id VARCHAR(36) NOT NULL,
  event_id VARCHAR(36) NOT NULL,
  member_id VARCHAR(36) NOT NULL,
  registered_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  attended_at DATETIME NULL,
  UNIQUE KEY uq_event_member (event_id, member_id),
  FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE,
  FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE,
  FOREIGN KEY (member_id) REFERENCES members(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 16. Legacy Marketplace Listings (Preserved for 100% Backward Compatibility)
CREATE TABLE IF NOT EXISTS marketplace_listings (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  org_id VARCHAR(36) NOT NULL,
  member_id VARCHAR(36) NOT NULL,
  kind ENUM('deal', 'job') NOT NULL,
  title VARCHAR(255) NOT NULL,
  category VARCHAR(100) NULL,
  description TEXT NULL,
  status ENUM('pending', 'approved', 'archived') NOT NULL DEFAULT 'pending',
  discount_label VARCHAR(255) NULL,
  promo_code VARCHAR(100) NULL,
  expires_at DATETIME NULL,
  employment_type ENUM('full_time', 'part_time', 'contract', 'internship') NULL,
  location VARCHAR(255) NULL,
  pay_range VARCHAR(100) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE,
  FOREIGN KEY (member_id) REFERENCES members(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 17. Document Vault & Governance Suite (Preserved)
CREATE TABLE IF NOT EXISTS documents (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  org_id VARCHAR(36) NOT NULL,
  title VARCHAR(255) NOT NULL,
  category ENUM('governing', 'minutes', 'financial', 'policies', 'capability_statement', 'readiness_guide', 'other') NOT NULL DEFAULT 'other',
  file_path TEXT NOT NULL,
  file_name VARCHAR(255) NOT NULL,
  file_size BIGINT NULL,
  content_type VARCHAR(100) NULL,
  uploaded_by VARCHAR(255) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS meetings (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  org_id VARCHAR(36) NOT NULL,
  title VARCHAR(255) NOT NULL,
  meeting_type VARCHAR(100) NULL,
  format ENUM('in_person', 'virtual', 'hybrid') NOT NULL DEFAULT 'in_person',
  location VARCHAR(255) NULL,
  starts_at DATETIME NOT NULL,
  duration_minutes INT NOT NULL DEFAULT 60,
  agenda TEXT NULL,
  minutes_document_id VARCHAR(36) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE,
  FOREIGN KEY (minutes_document_id) REFERENCES documents(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS meeting_rsvps (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  org_id VARCHAR(36) NOT NULL,
  meeting_id VARCHAR(36) NOT NULL,
  member_id VARCHAR(36) NOT NULL,
  responded_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_meeting_member (meeting_id, member_id),
  FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE,
  FOREIGN KEY (meeting_id) REFERENCES meetings(id) ON DELETE CASCADE,
  FOREIGN KEY (member_id) REFERENCES members(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS board_members (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  org_id VARCHAR(36) NOT NULL,
  member_id VARCHAR(36) NULL,
  name VARCHAR(255) NOT NULL,
  title VARCHAR(255) NULL,
  is_executive TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE,
  FOREIGN KEY (member_id) REFERENCES members(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS committees (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  org_id VARCHAR(36) NOT NULL,
  name VARCHAR(255) NOT NULL,
  description TEXT NULL,
  committee_type ENUM('executive', 'finance', 'committee') NOT NULL DEFAULT 'committee',
  chair_board_member_id VARCHAR(36) NULL,
  next_meeting_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE,
  FOREIGN KEY (chair_board_member_id) REFERENCES board_members(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS committee_memberships (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  org_id VARCHAR(36) NOT NULL,
  committee_id VARCHAR(36) NOT NULL,
  board_member_id VARCHAR(36) NOT NULL,
  UNIQUE KEY uq_committee_board (committee_id, board_member_id),
  FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE,
  FOREIGN KEY (committee_id) REFERENCES committees(id) ON DELETE CASCADE,
  FOREIGN KEY (board_member_id) REFERENCES board_members(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS votes (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  org_id VARCHAR(36) NOT NULL,
  title VARCHAR(255) NOT NULL,
  description TEXT NULL,
  status ENUM('open', 'closed') NOT NULL DEFAULT 'open',
  closes_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS vote_options (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  org_id VARCHAR(36) NOT NULL,
  vote_id VARCHAR(36) NOT NULL,
  label VARCHAR(255) NOT NULL,
  position INT NOT NULL DEFAULT 0,
  FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE,
  FOREIGN KEY (vote_id) REFERENCES votes(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS vote_casts (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  org_id VARCHAR(36) NOT NULL,
  vote_id VARCHAR(36) NOT NULL,
  option_id VARCHAR(36) NOT NULL,
  board_member_id VARCHAR(36) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_vote_board (vote_id, board_member_id),
  FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE,
  FOREIGN KEY (vote_id) REFERENCES votes(id) ON DELETE CASCADE,
  FOREIGN KEY (option_id) REFERENCES vote_options(id) ON DELETE CASCADE,
  FOREIGN KEY (board_member_id) REFERENCES board_members(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 18. Policy & Market Intelligence (Retained Advocacy Module)
CREATE TABLE IF NOT EXISTS advocacy_issues (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  org_id VARCHAR(36) NOT NULL,
  title VARCHAR(255) NOT NULL,
  description TEXT NULL,
  status ENUM('urgent', 'watch', 'monitoring', 'resolved') NOT NULL DEFAULT 'monitoring',
  position VARCHAR(255) NULL,
  cta_headline VARCHAR(255) NULL,
  cta_email_subject VARCHAR(255) NULL,
  cta_email_body TEXT NULL,
  goal_count INT DEFAULT 100,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS advocacy_action_log (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  org_id VARCHAR(36) NOT NULL,
  issue_id VARCHAR(36) NOT NULL,
  member_id VARCHAR(36) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE,
  FOREIGN KEY (issue_id) REFERENCES advocacy_issues(id) ON DELETE CASCADE,
  FOREIGN KEY (member_id) REFERENCES members(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS officials (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  org_id VARCHAR(36) NOT NULL,
  name VARCHAR(255) NOT NULL,
  title VARCHAR(255) NULL,
  level ENUM('federal', 'state', 'local') NOT NULL DEFAULT 'local',
  email VARCHAR(255) NULL,
  phone VARCHAR(100) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 19. Business, GovCon & AI Readiness Assessments
CREATE TABLE IF NOT EXISTS readiness_assessments (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  org_id VARCHAR(36) NOT NULL,
  member_id VARCHAR(36) NOT NULL,
  assessment_type ENUM('business_growth', 'govcon_readiness', 'ai_readiness') NOT NULL,
  responses_json JSON NOT NULL,
  readiness_stage VARCHAR(64) NOT NULL,
  recommendations_json JSON NOT NULL,
  completed_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE,
  FOREIGN KEY (member_id) REFERENCES members(id) ON DELETE CASCADE,
  INDEX idx_readiness_member (member_id, assessment_type)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 20. EVOBRAND ONE Ecosystem Consents, Bolt Concierge & Security Logs
CREATE TABLE IF NOT EXISTS ecosystem_consents (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  org_id VARCHAR(36) NOT NULL,
  member_id VARCHAR(36) NOT NULL,
  target_division ENUM('evogovcon', 'evobrand_ai', 'evocore', 'bolt') NOT NULL,
  scope VARCHAR(120) NOT NULL DEFAULT 'profile_and_capabilities',
  consented TINYINT(1) NOT NULL DEFAULT 0,
  updated_by_user_id VARCHAR(36) NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_member_division_consent (member_id, target_division),
  FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE,
  FOREIGN KEY (member_id) REFERENCES members(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS notification_preferences (
  member_id VARCHAR(36) NOT NULL PRIMARY KEY,
  org_id VARCHAR(36) NOT NULL,
  connection_requests ENUM('instant', 'weekly', 'in_app_only') NOT NULL DEFAULT 'instant',
  opportunity_matches ENUM('instant', 'weekly', 'in_app_only') NOT NULL DEFAULT 'weekly',
  alliance_events ENUM('instant', 'weekly', 'in_app_only') NOT NULL DEFAULT 'weekly',
  ecosystem_insights ENUM('instant', 'weekly', 'in_app_only', 'muted') NOT NULL DEFAULT 'in_app_only',
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (member_id) REFERENCES members(id) ON DELETE CASCADE,
  FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS bolt_conversations (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  org_id VARCHAR(36) NOT NULL,
  member_id VARCHAR(36) NULL,
  user_id VARCHAR(36) NOT NULL,
  title VARCHAR(255) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS bolt_messages (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  conversation_id VARCHAR(36) NOT NULL,
  sender ENUM('member', 'bolt') NOT NULL,
  content TEXT NOT NULL,
  recommendations_json JSON NULL,
  mode ENUM('deterministic', 'llm_grounded') NOT NULL DEFAULT 'deterministic',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (conversation_id) REFERENCES bolt_conversations(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS password_reset_tokens (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  user_id VARCHAR(36) NOT NULL,
  token_hash VARCHAR(128) NOT NULL UNIQUE,
  expires_at DATETIME NOT NULL,
  used_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sandbox_outbox_emails (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  org_id VARCHAR(36) NULL,
  recipient_email VARCHAR(255) NOT NULL,
  subject VARCHAR(255) NOT NULL,
  body_text TEXT NOT NULL,
  category VARCHAR(64) NOT NULL,
  delivery_mode VARCHAR(32) NOT NULL DEFAULT 'sandbox',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS audit_logs (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  org_id VARCHAR(36) NULL,
  actor_user_id VARCHAR(36) NULL,
  actor_member_id VARCHAR(36) NULL,
  action VARCHAR(120) NOT NULL,
  entity_type VARCHAR(80) NOT NULL,
  entity_id VARCHAR(64) NULL,
  metadata_json JSON NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_audit_org_created (org_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS integration_audit_logs (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  org_id VARCHAR(36) NULL,
  source_platform VARCHAR(64) NOT NULL,
  target_platform VARCHAR(64) NOT NULL,
  event_type VARCHAR(120) NOT NULL,
  member_id VARCHAR(36) NULL,
  consent_verified TINYINT(1) NOT NULL DEFAULT 0,
  status_code INT NOT NULL DEFAULT 200,
  correlation_id VARCHAR(64) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_int_audit_created (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 21. Public Organization Profile View
CREATE OR REPLACE VIEW public_org_profile AS
SELECT id, name, slug, logo_url, primary_color, market_region
FROM organizations;

-- 22. Canonical Seed: EVOALLIANCE Primary Network & Configurable Unpriced Tier Templates
INSERT IGNORE INTO organizations (
  id, name, slug, primary_color, market_region, advocacy_enabled, plan_tier, member_limit
) VALUES (
  '00000000-0000-4000-8000-000000000001',
  'EVOALLIANCE',
  'evoalliance',
  '#003258',
  'Dallas-Fort Worth, TX',
  1,
  'enterprise',
  NULL
);

INSERT IGNORE INTO membership_plans (
  id, org_id, slug, name, tier_category, tagline, description,
  monthly_price, annual_price, included_seats, is_founding, is_public, is_active, sort_order, entitlements_json
) VALUES
  (
    '10000000-0000-4000-8000-000000000001',
    '00000000-0000-4000-8000-000000000001',
    'founding-alliance',
    'Founding Membership (Placeholder — Pending Approval)',
    'founding',
    'Charter Dallas-Fort Worth leadership cohort',
    'Configurable founding tier with charter recognition, priority matchmaking introductions, and executive roundtable access. Final pricing configured by Alliance Administrators.',
    NULL, NULL, 3, 1, 1, 1, 1,
    JSON_OBJECT('max_reps', 3, 'post_opportunities', true, 'strategic_intros', true, 'founding_badge', true, 'bolt_concierge', true)
  ),
  (
    '10000000-0000-4000-8000-000000000002',
    '00000000-0000-4000-8000-000000000001',
    'business-membership',
    'Business Membership (Placeholder — Pending Approval)',
    'business',
    'Core strategic networking & opportunity discovery',
    'Designed for growing companies seeking verified capability visibility, strategic matchmaking, and opportunity access.',
    NULL, NULL, 2, 0, 1, 1, 2,
    JSON_OBJECT('max_reps', 2, 'post_opportunities', true, 'strategic_intros', false, 'founding_badge', false, 'bolt_concierge', true)
  ),
  (
    '10000000-0000-4000-8000-000000000003',
    '00000000-0000-4000-8000-000000000001',
    'corporate-enterprise',
    'Corporate & Enterprise Partner (Placeholder — Pending Approval)',
    'enterprise',
    'Multi-seat executive engagement, supplier diversity & ecosystem alignment',
    'Configurable multi-representative enterprise membership with expanded opportunity publishing, executive roundtables, and sponsorship eligibility.',
    NULL, NULL, 10, 0, 1, 1, 3,
    JSON_OBJECT('max_reps', 10, 'post_opportunities', true, 'strategic_intros', true, 'founding_badge', false, 'bolt_concierge', true)
  );

INSERT IGNORE INTO schema_migrations (version) VALUES ('001_evoalliance_initial_bootstrap');
INSERT IGNORE INTO schema_migrations (version) VALUES ('002_evogovcon_opportunity_feed');
-- Apply once to the isolated EVOAlliance database before enabling member billing.
CREATE TABLE IF NOT EXISTS member_billing (
  member_id VARCHAR(36) NOT NULL PRIMARY KEY,
  org_id VARCHAR(36) NOT NULL,
  stripe_customer_id VARCHAR(255) NULL UNIQUE,
  stripe_subscription_id VARCHAR(255) NULL UNIQUE,
  checkout_session_id VARCHAR(255) NULL,
  checkout_attempt VARCHAR(36) NULL,
  stripe_price_id VARCHAR(255) NULL,
  subscription_status VARCHAR(32) NULL,
  current_period_end DATETIME NULL,
  cancel_at_period_end TINYINT(1) NOT NULL DEFAULT 0,
  founding_approved TINYINT(1) NOT NULL DEFAULT 0,
  founding_redeemed TINYINT(1) NOT NULL DEFAULT 0,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (member_id) REFERENCES members(id) ON DELETE CASCADE,
  FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
