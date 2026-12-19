# EvoAlliance audit (pre-implementation baseline)

**Date** 2026-12-19 · **Branch** `claude/intelligent-dirac-xodm7f` · **Base commit** `3f9b753`
**Scope** the six features in the EvoAlliance agent brief (Build a Team, shared business information, matchmaking, opportunity marketplace, assessment, growth dashboard, impact reporting).

## 1. Scope and stack (verified in repository)

| Item | Evidence |
|---|---|
| Product | `package.json` name `evoalliance`, description "EVOALLIANCE — The Intelligent Business Network"; `app/(marketing)` branding; `.cpanel.yml` deploy path `alliance.evobrand.net`. `README.md` still describes the inherited ChamberCore project (stale). |
| Frontend / backend | Next.js 16.2.10 App Router, React 19, server actions in `app/actions/*`, route handlers in `app/api/*`. Request gate is `proxy.ts` (Next 16 replacement for middleware). |
| Identity | Custom HMAC-SHA256 JWT cookie `cc_session` (`lib/auth/jwt.ts`, `lib/auth/session.ts`), scrypt passwords. |
| Tenancy | `organizations` = the Alliance network/chapter tenant. The **business** is a `members` row; people link to it through `members.user_id` or `business_representatives.user_id`. Staff/admin authority is `org_members.role` (owner/admin/staff). |
| Database | MySQL via `mysql2/promise` (`lib/db/mysql.ts`). Bootstrap DDL `schema_mysql.sql`; incremental files in `migrations/` and `lib/db/migrations/`. `supabase/migrations` is a dead legacy tree (not used by code). |
| File storage | Local disk `uploads/documents/`, streamed by `app/api/documents/[id]/download/route.ts`. |
| Notifications | `lib/services/notifications.ts`: sandbox outbox table (`sandbox_outbox_emails`), cPanel SMTP or Resend. Defaults to sandbox. |
| Billing | Stripe (`lib/stripe/*`), membership gate in `app/(portal)/portal/layout.tsx`. |
| Integrations | EVOGOVCON signed feed (`app/api/v1/ecosystem/evogovcon/opportunities`), outbound search links; Bolt concierge is deterministic (no paid AI). |
| Tests | `node --test tests/*.test.mjs` (3 files). No browser tests existed. |
| Deployment | cPanel; the compiled `.next/` folder is **tracked in git** and is the deploy artifact (`.cpanel.yml` only touches `restart.txt`). |

## 2. Baseline checks (before any change)

Environment: isolated local MariaDB 10.11 database `evoalliance_dev` (fictional data only), Node 22.

| Check | Command | Result |
|---|---|---|
| Unit tests | `npm test` | **Pass** 34/34 |
| Type check | `npx tsc --noEmit` | **Pass** (note `next.config.ts` sets `ignoreBuildErrors: true`, so the build never type-checks) |
| Lint | `npx eslint .` | **Fail** 51 errors, 6 warnings, all pre-existing (47 × `no-explicit-any`, 3 × `no-require-imports` in `server.js`, 1 × `react-hooks/purity`) |
| Build | `npm run build` | **Pass**, but it rewrites ~600 tracked files under `.next/` (deploy artifact). Restored; local builds now use `NEXT_DIST_DIR=.next-local`. |
| Schema bootstrap | `schema_mysql.sql` then `migrations/*.sql` | Schema applies. `migrations/002_evogovcon_opportunity_feed.sql` **fails on a fresh database** (duplicate column) because 002 is already folded into the bootstrap. Expected; documented. |

## 3. Promise and workflow audit

Status key: verified · partial · interface only · backend only · simulated · broken · missing · unverified.

| Promise or workflow | Evidence and reproduction steps | Status | Member impact | Change required | Acceptance test |
|---|---|---|---|---|---|
| **Access: active business / multiple organizations** | `lib/auth/session.ts getCurrentMember()` selects `members WHERE user_id = ?` or the first `business_representatives` row (`LIMIT 1`). No switcher, no cookie. | missing | A person representing two firms can only ever act as one, chosen arbitrarily. | Active-business cookie validated against the person's representations on every request. | User linked to two businesses switches; each protected action runs as the selected business; a forged cookie for an unlinked business is ignored. |
| Access: connection request respects privacy | `app/actions/network.ts requestBusinessConnection` checks only `status='active'`; ignores `visibility_level='private'` and `open_to_introductions=0`. UI hides them, server does not. | partial | A crafted form post can send intro requests to private businesses. | Server-side check. | POST for a private recipient creates no row. |
| Access: document vault | `app/(portal)/portal/documents/page.tsx` and the download route return every org document (including category `financial`) to any member. | partial (by design for chamber docs) | Members see all Alliance-level documents; no per-document permission. | Team files must not reuse this; team workspace gets its own document-level permissions. | Team file marked confidential is downloadable only by the uploading business. |
| Public "verified" claims | `app/(public)/c/[orgSlug]/page.tsx` "verified public organization"; `components/marketing/AllianceHero.tsx` "Verified capability profiles"; home page "verified capability profiles". No verification workflow exists. | misleading | Members and visitors read self-reported data as verified. | Add evidence status (self-reported / documented / independently verified) and change copy to match. | Public page no longer says "verified" for unverified listings; capability badges show the real status. |
| Pricing "money-back guarantee" | `components/marketing/PricingSection.tsx:73`. Not referenced from any current page (`grep PricingSection app` → none). | unverified (dead component) | None while unused. | Record only. | — |
| **Build a Team: entry points** | No route, table or action. Only `?team=<id>` panel on `/portal/opportunities` listing candidate partners with "Request Intro" (`lib/services/teaming.ts`). | missing (interface-only suggestion panel) | A small business cannot pursue work beyond its capacity inside the product. | New pursuit model, routes and actions. | Member creates a pursuit from a listing, manually, or as an ongoing alliance; draft survives refresh. |
| Build a Team: requirements and coverage | None. Opportunities store `capabilities_needed_json` as free text. | missing | No way to see what is missing. | Requirement rows with importance/weight/holder scope; coverage service. | Six-item regression example (33.3% → 33.3% → 66.7% → 66.7%). |
| Build a Team: partner discovery per gap | `findTeamingPartners` ranks by NAICS/capability string overlap; no gap context, no compare/shortlist/dismiss, no unknowns. | partial | Generic list, not per requirement. | Deterministic gap scoring with factor breakdown, evidence completeness, shortlist/dismiss. | Candidate list per gap explains factors; dismissed firm does not reappear. |
| Build a Team: invitations | None. `business_connections` is the closest (pending/accepted/declined only, no role, no expiry). | missing | Cannot recruit to a role. | Invitation lifecycle with idempotency, expiry, external single-use links, clarification thread. | Duplicate send and repeated acceptance produce one membership. |
| Build a Team: workspace | None (no tasks, files, milestones, proposal sections, activity log, roles). | missing | Coordination happens outside the platform. | Workspace tabs and team role matrix. | Contributor can update an assigned task but cannot change status; removed member loses access. |
| Build a Team: pursuit states / outcome | None. | missing | Results unrecorded. | State machine with history; award, shares, receipts. | $500k award / $300k + $200k shares / $40k receipt example. |
| Join an existing team / applications | None. | missing | Members cannot find teams seeking their capabilities. | Recruiting-team discovery and applications. | Applicant applies; lead accepts; applicant becomes a team member. Closed opportunity rejects new applications. |
| Strategic alliance (no bid) | None. | missing | — | Pursuit kind `alliance` without deadline. | Alliance runs with tasks and no bid deadline. |
| **Business profile: identity and reach** | `components/portal/IntelligentProfileEditor.tsx` + `app/actions/business-profile.ts` save industry, size, HQ, service areas, products/services, capabilities, NAICS, certifications, visibility. | partial (verified save path, refresh persists) | Free-text tags only; no remote availability or contact preference. | Extend with structured fields. | Saved values reappear after refresh. |
| Business profile: capability taxonomy | Capabilities are comma-separated strings. | missing | Matching relies on substring overlap; synonyms miss. | Stable capability IDs with synonyms and custom path across construction, technology, creative, professional services. | "Electrical" and "electrical contracting" resolve to the same capability. |
| Business profile: evidence (licenses, expiry, verification source) | Only `certifications_json` strings; no expiry, no evidence status. | missing | Expired credentials still count; nothing distinguishes self-reported from verified. | Credentials table with expiry, evidence status and visibility. | Expired credential stops counting toward confirmed coverage. |
| Business profile: goals (lead/join willingness, project size) | `business_objectives_json`, `partnership_interests_json` exist as tags. | partial | Cannot filter for firms willing to join teams. | Structured goals. | Partner search excludes firms unwilling to join. |
| Disclosure controls | `visibility_level` (public/members_only/private), `open_to_introductions`, `allow_direct_messages`. Enforced in matchmaking and teaming lists; not in connection request (above). | partial | — | Enforce in new search, recommendations, exports and file retrieval. | Private business never appears in partner discovery for another account. |
| **Matchmaking** | `lib/services/matchmaking.ts computeStrategicMatches` — deterministic, explained, no fake percentages, visibility filtered. `/portal/connections`. | verified (logic), partial vs brief | No gap-based scoring, no feedback capture, no dismissals, no empty-network fallback. | Configurable gap scoring (35/15/15/15/10/5/5), feedback, dismissals, saved needs. | Sparse profile does not outrank a documented one; dismissed match stays hidden. |
| **Opportunity marketplace: listing** | Members submit (`submitMemberOpportunity`, status pending); admins approve/archive (`moderateOpportunity`) at `/opportunity-admin`. Value is free text band. No draft/preview/amend/close, no currency, no time zone. | partial | — | Close/amend with change flags; Build a Team and join-team actions per listing. | Closing a listing blocks new applications and flags linked pursuits. |
| Opportunity marketplace: saved/bookmarks | `toggleSaveOpportunity`; filter `?saved=1`. | verified (code path) | — | Keep. | — |
| Opportunity marketplace: saved searches / alerts | None. | missing | — | Saved searches with opt-in alerts (in-app; email respects preferences). | Saved search appears after refresh. |
| EVOGOVCON integration | Signed inbound feed (`docs/EVOGOVCON_FEED.md`, tests pass) plus outbound personalised search link. No live feed credentials here. | backend only (unverified live) | Feed requires `EVOGOVCON_FEED_SECRET` shared with EVOGOVCON. | Keep; contextual link only; record dependency. | — |
| **Personalized assessment** | `/portal/readiness` asks 3 Likert questions per type, stores stage + canned recommendations (`submitReadinessAssessment`). | partial (simulated depth) | No strengths/gaps/partner types/opportunities; no saved progress; no plan. | Five-minute growth assessment with resumable answers and editable 30-day plan. | New member with no network gets a plan and can save a need or request help. |
| **Growth dashboard** | `/portal` shows profile completeness, 3 matches, 4 opportunities, events, counts. No recommended action, no deadlines, no teams, no dismiss/snooze. | partial | — | Lead with one recommended action; team deadlines, invitations, gaps; Build a Team prominent. | Pending invitation becomes the top action; dismissing hides it after refresh. |
| **Impact reporting** | `/portal/impact` counts events, connections, referrals, saved opportunities and stories as "(Verified)", plus a client-side value **estimator** multiplying user-entered numbers. | simulated / misleading | "Saved opportunities" is not impact; estimator figures can be mistaken for results. | Track introductions, meetings, teams, proposals, awards, shares, receipts separately with evidence status; CSV/PDF export. | Regression example totals; firms see only permitted figures. |
| Admin metrics and concierge | `/analytics` (staff) shows member/event counts; Bolt concierge is a chat, not a request queue. | partial | No adoption/time-to-value/team metrics; no assisted-search queue. | Aggregated metrics with definitions; concierge queue. | Admin assigns and resolves a request; non-admin gets 403/redirect. |
| Messaging | `sendDirectMessage` respects `allow_direct_messages`; threads per member pair. | verified (code path) | — | Team discussions live in the workspace instead. | — |
| Email delivery in development | Sandbox outbox by default. | verified | — | New invitations use it; external outreach requires explicit confirmation flag. | Invitation email appears in `sandbox_outbox_emails`, nothing sent. |

## 3a. Additional findings during implementation

- `uploads/` was not in `.gitignore`, so member files uploaded on a developer machine could be committed. Added.
- `app/actions/documents.ts` advertises a 25 MB limit but Next's default Server Action body limit is 1 MB, so uploads over ~1 MB failed. The limit is now 11 MB (`next.config.ts`). Uploads of 11–25 MB still fail and need a route-handler upload; not changed.

## 4. Duplicates, dead ends and hardcoded metrics

- Two matchmaking engines (`matchmaking.ts`, `teaming.ts`) and a third copy of `rowToCandidate` inside `app/(portal)/portal/page.tsx`.
- `README.md` describes ChamberCore; `docs/IMPLEMENTATION_PROGRESS.md` still says "Phase 1, awaiting approval" although later phases shipped.
- `AllianceHero.tsx` displays illustrative weights (89, 92) as if they were scores. Marketing illustration; it should say so.
- Hidden ChamberCore leftovers (`PricingSection`, `supabase/migrations`).

## 5. Priorities

1. Access/data risks: active-business authority, server-side privacy on new flows, confidential team files, financial visibility.
2. Flagship blockers: pursuit, requirements, coverage, invitations, membership, workspace, outcome.
3. Supporting features: profile evidence, gap matching, marketplace actions, assessment and plan, dashboard, reporting, admin.

Areas not verified: live Stripe, live SMTP, live EVOGOVCON feed, production database contents, the deployed site (not accessed: no deploy or live-record changes are authorised).

## 6. Resolution after implementation (2026-12-19)

| Audit finding | Now |
|---|---|
| Active business / multiple organizations: missing | **Fixed.** A header switcher sets the active business. The cookie is re-validated on every request; a tampered id is refused (E2E). |
| Connection request ignores privacy: partial | **Fixed** server-side: the recipient must be non-private and open to introductions. |
| Team files reusing the open document vault | **Avoided.** Team files have their own permissions; confidential pricing is limited to the uploader (E2E). |
| Public "verified" claims: misleading | **Fixed.** Copy now refers to evidence labels; illustrative hero figures are marked "example". Only staff can set evidence to verified. |
| Build a Team (entry, requirements, coverage, discovery, invitations, workspace, states, outcome, alliance): missing | **Built and verified.** External email-invitation acceptance is verified end to end (35 checks); join-application acceptance is not yet. |
| Capability taxonomy, evidence with expiry, goals: missing or partial | **Built and verified** |
| Matchmaking for gaps, feedback, dismissals, empty network | **Built and verified** for team gaps. `/portal/connections` still uses the older engine. |
| Marketplace close/amend, saved searches | **Built and verified**, including alert delivery. |
| Marketplace listing: no draft or preview | **Built and verified.** Members draft, preview the real card and submit for review; withdraw and resubmit are supported. |
| Assessment depth and plan: simulated | **Replaced** by the resumable growth assessment with a 30-day plan (verified) |
| Dashboard recommended action | **Built and verified** |
| Impact reporting: simulated / misleading | **Replaced.** Separate money categories, evidence labels, CSV/PDF export; the $500k regression is verified. |
| Admin metrics and concierge queue | **Built** (`/growth-admin`); page and export verified |

Remaining items are listed in `docs/IMPLEMENTATION-STATUS.md`, with the exact next step.
