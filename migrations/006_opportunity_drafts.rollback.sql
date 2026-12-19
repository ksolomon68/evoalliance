-- Rollback for 006. Deletes unsubmitted drafts only; submitted listings remain in `opportunities`.
DROP TABLE IF EXISTS opportunity_drafts;
