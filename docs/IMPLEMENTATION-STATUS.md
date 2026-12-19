# Implementation status

Branch: `claude/intelligent-dirac-xodm7f`. Baseline audit: `docs/audit/EVOALLIANCE-AUDIT.md`.

| Document | Purpose |
|---|---|
| `docs/MATCHING-AND-COVERAGE.md` | Coverage formula, partner-ranking factors, assessment and dashboard rules |
| `docs/ROLE-MATRIX.md` | Who can do and see what |
| `docs/MIGRATIONS.md` | Apply, verify, roll back, seed |
| `docs/ADMIN-GUIDE.md` | Staff tasks |
| `docs/verification/TEST-RESULTS.md` | Checks, E2E results, known gaps |

Status key: **done**, meaning built and exercised end to end with separate fictional accounts; **built** (code complete and type-checked, not driven end to end); **partial**; **not started**.

## 1. Build a Team (flagship)

| Area | Status | Notes |
|---|---|---|
| A. Define the pursuit (from listing, manual, alliance; draft survives refresh) | done | `/portal/teams/new`. A listing's capabilities become *suggested* requirements. Closed or no-teaming listings are refused. |
| B. Map requirements (importance, weight, holder scope, professional-review flag, source ref) | done | Requirements tab |
| C. Explain coverage (formula, per-item state, mandatory gaps, "Assessment pending") | done | Regression verified |
| D. Find and compare partners (per gap, factor table, compare, shortlist, dismiss, empty-network fallbacks) | done | |
| E. Invitations (idempotent send, roles, viewed/accepted/declined/expired/withdrawn, clarification thread, external token links with explicit confirmation) | done, except external token acceptance, which is built | |
| E. Join a team / applications | partial | Discovery, apply and closure refusal verified. Lead acceptance not driven end to end. |
| F. Workspace (overview, members and roles, tasks and milestones, discussion, files with versions/approval/confidential pricing, proposal package export, activity, settings, status machine, outcome) | done | |

## 2. Shared business information

**Done.** Capabilities page `/portal/profile/capabilities`:

- taxonomy with synonyms, plus custom capabilities
- evidence with expiry, evidence labels and per-item visibility
- an "evidence to update" panel
- goals and availability fields
- disclosure controls

Disclosure controls are enforced server-side, including introduction requests. Staff verification is built.

## 3. Intelligent matchmaking

**Done** for team gaps: weights 35/15/15/15/10/5/5, deterministic, explained, with dismissals and feedback, and no invented matches.

The older general matchmaking page (`/portal/connections`) still uses the earlier engine. The old `?team=` teaming panel on opportunities was replaced with fit, gaps and Build a Team links.

## 4. Opportunity marketplace

**Mostly done:**

- open-only listings, showing value, deadline with time zone and teaming policy
- fit and gaps against the member's capabilities
- filters (keyword, capability, location, minimum value, due within, partly covered, saved)
- saved searches
- member reports feeding an admin moderation queue
- admin amend, close and reopen, with linked teams flagged
- Build a Team and recruiting-team links
- EVOGOVCON links

**Partial:**

- Alert delivery for saved searches is not implemented; only the opt-in is stored.
- Members still submit listings straight to moderation. There is no member draft or preview step.

## 5. Personalized assessment

**Done:**

- seven short steps, saved after each and resumable
- results: do-this-first, strengths, evidence gaps, partner types, matching opportunities with the EVOGOVCON link, readiness bars
- an editable 30-day plan grouped by week
- partner needs and concierge request
- the EVOBRAND AI training link

The legacy `/portal/readiness` page remains.

## 6. Growth dashboard

**Done:**

- one recommended action, ranked from invitations, deadlines, overdue tasks, applications, mandatory gaps, opportunities, plan tasks and setup
- Go, snooze, dismiss and done
- a "Your teams" card
- a Build a Team button in the header on every portal page, including mobile

## 7. Impact reporting

**Done:**

- `/portal/impact` keeps pipeline, proposed, awarded, own share and receipts separate, by currency, with evidence labels and a date filter
- CSV and PDF exports (`/api/impact/export`)
- the staff page `/growth-admin`: adoption metrics, organisation outcomes and export, concierge queue, optional 50-business pilot with consent

The misleading "(Verified)" counts and the value estimator were removed from the portal impact page. Misleading "verified" marketing copy was corrected.

## Final summary

**Working journey across all six features (verified with separate accounts):**

1. A member sets capabilities and evidence.
2. They take the assessment and get a 30-day plan.
3. The dashboard recommends the next step.
4. In the marketplace they see fit and gaps, then build a team.
5. They map requirements, rank partners per gap and invite.
6. The partner accepts, and coverage is recomputed.
7. The team shares files (confidential pricing protected), submits, records a $500k award, shares and receipts.
8. Each firm sees only its own figures. Staff see one award in the organisation report, and staff can moderate and close listings.

**Pilot readiness:** ready for a **staging** pilot with fictional data now. Before real members:

1. Apply migration 004 to staging after verifying the target (`docs/MIGRATIONS.md`).
2. Configure real email delivery and test it with staff addresses only.
3. Run both E2E suites against staging.
4. Do an accessibility pass.
5. Get explicit authorisation before enrolling or contacting any member.

The pilot tooling (consent, cohort cap of 50, reviews, tagged concierge requests) is in place.

**External dependencies and decisions needed:**

- SMTP/email provider credentials for production. Development uses the sandbox outbox.
- `EVOGOVCON_FEED_SECRET`, shared with EVOGOVCON, for the live opportunity feed.
- A scheduler (cron) for saved-search and partner-need alerts, which are not built yet.
- Persistent storage and backups for `uploads/` on the host.
- Hosting: `.next/` is tracked in git as the cPanel deploy artifact and was not rebuilt or committed. Deployment needs explicit authorisation.
- No paid AI service is required by any of these features.

## Exact next step (for whoever resumes)

1. Start the local stack: MariaDB with `evoalliance_dev`, then `node --env-file=.env.local scripts/seed-fictional.mjs`, then `NEXT_DIST_DIR=.next-local PORT=3100 npx next dev -p 3100`. Restore `tsconfig.json` with `git checkout HEAD -- tsconfig.json` before committing, because the dev server rewrites it.
2. **Next task:** implement alert delivery for saved searches and partner needs.
   - Add `scripts/send-alerts.mjs`. For each `saved_searches` row with `alerts_opt_in = 1`, find approved, open listings created since `last_alerted_at`, matching the stored `query_json` filters.
   - For each `partner_needs` row with alerts on, find businesses newly listing the needed capability.
   - Insert an in-app notification and send email only through the existing sandbox-aware email helper.
   - Add an E2E check that a new listing produces exactly one outbox row.
   - `saved_searches` needs a `last_alerted_at` column. Add it in a new migration `005`; do not edit 004.
3. Then add E2E coverage for the gaps listed in `docs/verification/TEST-RESULTS.md`:
   - external token invitation acceptance
   - lead accepting a join application
   - staff evidence verification (give the fictional admin a linked business in the seed)
