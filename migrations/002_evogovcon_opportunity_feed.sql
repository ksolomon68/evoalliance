-- =====================================================================
-- EVOALLIANCE migration 002 — EVOGOVCON opportunity feed
-- Run ONCE on an existing database (phpMyAdmin → SQL tab → Go).
-- Fresh installs from schema_mysql.sql already include these columns.
-- =====================================================================

ALTER TABLE opportunities
  ADD COLUMN external_source_id VARCHAR(191) NULL AFTER source_type,
  ADD COLUMN external_updated_at DATETIME NULL AFTER external_url,
  ADD UNIQUE KEY uq_opp_external_source (org_id, source_type, external_source_id);

INSERT IGNORE INTO schema_migrations (version) VALUES ('002_evogovcon_opportunity_feed');
