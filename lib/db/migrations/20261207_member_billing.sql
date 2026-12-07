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
