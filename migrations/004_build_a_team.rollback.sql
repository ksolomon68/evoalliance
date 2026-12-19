-- Rollback for 004_build_a_team. DESTROYS the data in these tables only.
-- Take a backup first: mysqldump <db> <tables below> > backup_004.sql
-- No pre-existing table is altered by 004, so nothing else needs reverting.
SET FOREIGN_KEY_CHECKS = 0;
DROP TABLE IF EXISTS pilot_enrollments, concierge_requests, partner_needs, dashboard_action_state,
  growth_plan_tasks, growth_assessments, match_feedback, award_receipts, award_member_shares,
  pursuit_awards, team_activity, team_files, team_comments, team_tasks, team_applications,
  team_invitation_messages, team_invitations, team_shortlist, team_requirement_coverage,
  team_requirements, team_members, team_status_history, team_pursuits, opportunity_reports,
  saved_searches, opportunity_details, business_credentials, business_capabilities,
  business_profile_extras, capability_taxonomy;
SET FOREIGN_KEY_CHECKS = 1;
DELETE FROM schema_migrations WHERE version = '004_build_a_team';
