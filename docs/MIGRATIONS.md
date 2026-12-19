# Migration and rollback instructions

## What changes

`migrations/004_build_a_team.sql` contains only `CREATE TABLE IF NOT EXISTS` statements (31 tables) and an `INSERT IGNORE` of the platform capability taxonomy. It does **not** alter or drop any existing table, and it can safely be re-run.

New tables include:

- **Capabilities and profiles:** capability taxonomy, business profile extras, capabilities, credentials.
- **Opportunities:** opportunity details, saved searches, opportunity reports.
- **Teams:** team pursuits, requirements, coverage, invitations, applications, members, tasks, files and activity.
- **Awards:** awards, shares, receipts.
- **Growth and support:** match feedback, growth assessments and plan tasks, dashboard action state, partner needs, concierge requests, pilot enrollments.

No application code reads these tables before the migration is applied, so deploying the code first would break the new pages. **Apply the migration before deploying the code.**

## Before you apply: verify the target

1. Confirm which database you are connected to, and that it is the one you intend to change:
   ```bash
   mysql -h "$MYSQL_HOST" -u "$MYSQL_USER" -p -e "SELECT @@hostname, DATABASE();" "$MYSQL_DATABASE"
   ```
2. Take a backup:
   ```bash
   mysqldump -h "$MYSQL_HOST" -u "$MYSQL_USER" -p --single-transaction "$MYSQL_DATABASE" > backup_before_004.sql
   ```
3. Check that the prerequisite tables exist: `organizations`, `members`, `users`, `business_profiles` and `opportunities`. All of them come from `schema_mysql.sql`.

## Apply

```bash
mysql -h "$MYSQL_HOST" -u "$MYSQL_USER" -p "$MYSQL_DATABASE" < migrations/004_build_a_team.sql
```

Then check the result:

```bash
mysql -h "$MYSQL_HOST" -u "$MYSQL_USER" -p -e "SELECT COUNT(*) FROM capability_taxonomy; SHOW TABLES LIKE 'team_%';" "$MYSQL_DATABASE"
```

## Migration 005: alerts

`migrations/005_alerts.sql` adds three tables: `member_alerts`, `alert_baselines` and `alert_runs`. Like 004 it uses only `CREATE TABLE IF NOT EXISTS` and can be re-run. Apply it after 004, using the same verify-and-backup steps:

```bash
mysql -h "$MYSQL_HOST" -u "$MYSQL_USER" -p "$MYSQL_DATABASE" < migrations/005_alerts.sql
```

Rollback (deletes alert history only; saved searches and partner needs are untouched):

```bash
mysql -h "$MYSQL_HOST" -u "$MYSQL_USER" -p "$MYSQL_DATABASE" < migrations/005_alerts.rollback.sql
```

## Migration 006: listing drafts

`migrations/006_opportunity_drafts.sql` adds one table, `opportunity_drafts`. It uses only `CREATE TABLE IF NOT EXISTS`, can be re-run, and leaves `opportunities` (including its status values) unchanged. Apply it after 005, using the same verify-and-backup steps:

```bash
mysql -h "$MYSQL_HOST" -u "$MYSQL_USER" -p "$MYSQL_DATABASE" < migrations/006_opportunity_drafts.sql
```

Rollback (deletes unsubmitted drafts; listings already submitted stay in `opportunities`). Roll the code back first, or "Submit an opportunity" will error:

```bash
mysql -h "$MYSQL_HOST" -u "$MYSQL_USER" -p "$MYSQL_DATABASE" < migrations/006_opportunity_drafts.rollback.sql
```

## Fresh databases

Apply `schema_mysql.sql`, then 003, then 004, then 005, then 006.

**Skip `002_evogovcon_opportunity_feed.sql` on a fresh database.** Its columns are already in `schema_mysql.sql`, so it fails with a duplicate-column error. That failure is expected. Migration 002 is only for databases created before the feed existed.

## Rollback

```bash
mysql -h "$MYSQL_HOST" -u "$MYSQL_USER" -p "$MYSQL_DATABASE" < migrations/004_build_a_team.rollback.sql
```

The rollback drops **only** the tables created by 004, which deletes all teams, evidence, plans, awards and reports stored in them. Back these tables up first if the data matters. Before rolling back the database, roll the code back to the commit before `53553c5`; otherwise the new pages will error.

## Development and test data

`scripts/seed-fictional.mjs` loads fictional businesses, accounts and opportunities. Every email address ends in `example.test`. The script **refuses to run** unless the host is local and the database name ends in `_dev` or `_test`.

```bash
node --env-file=.env.local scripts/seed-fictional.mjs
```

It can be re-run. Set `SEED_PASSWORD` to choose the shared test password. Never run it against production.

## Configuration

Optional: `CRON_SECRET` (at least 32 random characters) turns on the scheduled alert endpoint `POST /api/cron/alerts`. Without it the endpoint returns 404 and alerts run only when staff press "Run alerts now". Set `NEXT_PUBLIC_SITE_URL` so links in alert emails point at the public site.

Keep `EMAIL_DELIVERY_MODE=sandbox` in development; invitation emails then go to the `sandbox_outbox_emails` table and are not sent.

`next.config.ts` reads `NEXT_DIST_DIR`. Use it for local builds so the tracked `.next/` deploy folder is left untouched:

```bash
NEXT_DIST_DIR=.next-local npm run build
```

The server-action body limit is now 11 MB, to allow team file uploads up to 10 MB.

Uploaded team files are stored under `uploads/` on the server, which is gitignored. Include it in server backups.
