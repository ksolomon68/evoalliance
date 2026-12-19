-- Rollback for 005_alerts. DESTROYS alert history only. Saved searches and
-- partner needs (migration 004) are untouched.
DROP TABLE IF EXISTS alert_runs, alert_baselines, member_alerts;
