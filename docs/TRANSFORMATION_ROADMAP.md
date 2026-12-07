# EVOALLIANCE — Prioritized Transformation Roadmap & Approval Gates

**Document Status:** Phase 1 Complete — Awaiting Executive Approval for Phase 2 Execution  
**Deliverables Covered:** #12 (Prioritized Implementation Roadmap), #13 (Dependencies & Decisions Requiring Approval)

---

## 1. Environment Isolation & Version Control Protocol (Mandatory Pre-Phase 2 Gate)

Before modifying a single line of application code, we will enforce strict physical and logical separation so **ChamberCore** remains 100% untouched:

1. **Standalone Repository Initialization:**
   - Copy/clone `chambercore/` into an independent EVOALLIANCE repository (or initialize a dedicated `evoalliance` Git remote, detaching `https://github.com/ksolomon68/chambercore.git` from `push` URLs immediately via `git remote set-url --push origin DISABLED` until the new `evoalliance` GitHub repository URL is provided).
   - Tag the unmodified ChamberCore baseline commit (`chambercore-baseline-9642271`) so instant rollback to exact ChamberCore parity is guaranteed at every phase.
2. **Independent Database Provisioning:**
   - Provision a dedicated empty MySQL database (`evoalliance_dev` locally; `evoalliance_prod` on dedicated hosting) with dedicated MySQL user credentials.
   - **Zero ChamberCore production or customer/member rows will be migrated.**
3. **Third-Party Integration Sandboxing:**
   - Purge `NEXT_PUBLIC_SUPABASE_*`, `SUPABASE_SERVICE_ROLE_KEY`, and ChamberCore's `RESEND_API_KEY` from EVOALLIANCE `.env.local`.
   - Generate a cryptographically random 64-byte hex `JWT_SECRET`.
   - Set `BILLING_SANDBOX_MODE=true` and `EMAIL_DELIVERY_MODE=sandbox` until EVOALLIANCE-specific Stripe and email credentials are explicitly approved.
   - Disable/re-point `.cpanel.yml` away from `/home/chambercore/public_html`.

---

## 2. Phased Implementation Roadmap (Deliverable #12)

### Phase 1: Discovery and Foundation *(COMPLETE)*
- [x] Full architectural, database, route, server action, and UI component audit of `chambercore/` and root static prototypes.
- [x] Application, Git remote, `.cpanel.yml`, `.env.local`, and third-party integration isolation assessment.
- [x] Security & defect audit (discovered 7 concrete issues including `JWT_SECRET` public-key fallback and `dues_tier_pricing` SQL bug).
- [x] Author all 6 foundational architecture & governance documents in `docs/`.
- [ ] **Gate 1:** Executive review & approval of Phase 1 deliverables and Section 3 decisions below.

### Phase 2: Brand Transformation, Isolation & Security Hardening
*Objective: Establish complete technical isolation, remediate inherited security defects, implement the EVOALLIANCE visual identity, and launch the conversion-ready public website structure.*
1. **Step 2.1 — Isolation & Security Foundation:**
   - Execute Git remote protection, `.cpanel.yml` neutralization, `.env.local` isolation (`evoalliance_dev`), `JWT_SECRET` enforcement (`evo_session`), tenant-ownership checks on member actions, upload MIME/size validation, rate limiting, and numbered migration runner (`001_schema_migrations_and_audit_logs.sql`).
2. **Step 2.2 — Design System & Official Brand Assets:**
   - Integrate official supplied **EVOALLIANCE** logo and favicon without modification.
   - Update `app/globals.css` and UI primitives (`Button`, `Badge`, `Card`, `StatCard`, `Tabs`, `Modal`, `Sidebar`, `TopBar`) to Midnight Navy (`#003258`), Electric Cyan (`#22C8E5`), White (`#FFFFFF`), executive typography, and WCAG 2.2 AA contrast tokens.
3. **Step 2.3 — Platform-Wide Terminology & Auth Rebrand:**
   - Apply the 14-item EVOALLIANCE Terminology Dictionary across admin screens, portal screens, onboarding, metadata, and sandboxed notification templates.
   - Rebrand `/login`, `/join` (refactored member application flow), `/reset-password` (completed token flow), and `/invite/[token]`.
4. **Step 2.4 — Public Website Transformation:**
   - Build the 10-route EVOALLIANCE public website (`/`, `/about`, `/network`, `/membership`, `/opportunities`, `/events-calendar`, `/resources`, `/ecosystem`, `/join`, `/contact`) with all 13 homepage sections, DFW positioning, EVOBRAND ONE showcase, and clearly labeled placeholders (zero fabricated stats).
   - **Checkpoint Verification:** Build (`npm run build`), lint, WCAG contrast check, mobile/desktop responsive test, and auth flow test.

### Phase 3: Business Network & Core Platform Enhancement
*Objective: Deliver measurable commercial value — structured intelligence profiles, explainable matchmaking, Opportunity Center, Strategic Referrals, and configurable memberships.*
1. **Step 3.1 — Admin-Configurable Membership Architecture (`002_configurable_membership_plans.sql`):**
   - Build `/settings/membership` admin UI for creating/editing tiers (Founding, Individual, Business, Corporate, Enterprise, Strategic Partner, Sponsorship), monthly/annual billing cadences, seat limits, promotional codes, and feature entitlements — zero hardcoded pricing.
2. **Step 3.2 — Intelligent Business Profiles & Multi-Rep Accounts (`003_intelligent_business_profiles.sql`):**
   - Expand `/portal/profile` and `/members/[memberId]` to 20+ structured intelligence attributes (NAICS, core capabilities, certifications, capability statement upload, AI/GovCon readiness, partnership interests) with `public` / `members_only` / `private` visibility controls and multiple authorized representatives.
3. **Step 3.3 — Business Network Directory & Explainable Matchmaking (`004_matchmaking_referrals_messaging.sql`):**
   - Upgrade `/network` and `/portal/network` with capability, NAICS, certification, industry, and DFW/geography filtering.
   - Build `lib/services/matchmaking.ts` deterministic compatibility engine with transparent *"Why You Matched"* explanations, connection/partnership requests, saved profiles, Strategic Referral tracking (`/portal/referrals`), and opt-in Private Business Messaging (`/portal/messages`).
4. **Step 3.4 — Business Opportunity Center & Enhanced Events (`005_opportunity_center_and_events_expansion.sql`):**
   - Transform `/marketplace` into the 12-category **Business Opportunity Center** with source badges (`Member`, `Alliance`, `EVOGovCon`), expiration, saved opportunities, and admin moderation.
   - Enhance `/events` with 12 executive/workshop event formats, virtual/hybrid support, capacity enforcement, attendance tracking, `.ics` export, and sponsorship linking.
5. **Step 3.5 — Business Intelligence Hub & Executive Analytics:**
   - Launch the redesigned `/portal` **Business Intelligence Hub** and upgraded `/dashboard` + `/analytics` **Executive Intelligence Console** (strictly distinguishing verified metrics from self-reported outcomes).

### Phase 4: Intelligence & EVOBRAND ONE Ecosystem Integration
*Objective: Activate readiness assessments, modular Bolt AI Business Concierge, and secure EVOBRAND ONE interoperability interfaces.*
1. **Step 4.1 — Business, GovCon & AI Readiness Assessments (`006_readiness_bolt_and_ecosystem.sql`):**
   - Build structured readiness diagnostics generating personalized Next Best Actions across EVOALLIANCE, EVOGovCon (`https://evogovcon.com/`), EVOBRAND AI (`https://evobrandai.com/`), and EVOCore.
2. **Step 4.2 — Bolt Modular Intelligence Layer:**
   - Replace `AssistantWidget` with the RBAC-enforced, consent-aware **Bolt Concierge** slide-over drawer and Hub card (operating transparently in Guided Structured Intelligence Mode out-of-the-box, with pluggable LLM provider adapter ready for approved credentials).
3. **Step 4.3 — EVOBRAND ONE Integration Interfaces:**
   - Implement `/api/v1/ecosystem/*` signed webhook/REST contracts, `ecosystem_consents` UI controls, OIDC/SSO identity linking hooks, cross-platform entitlement verification, and `integration_audit_logs`.

### Phase 5: Launch Readiness & Dallas–Fort Worth Founding Rollout
*Objective: Comprehensive QA, security/accessibility verification, production credential cutover, and Founding Member onboarding.*
1. Automated unit, integration, and Playwright end-to-end verification across Desktop & Mobile viewports.
2. Security audit (OWASP Top 10, tenant isolation, RBAC privilege escalation, file upload, rate limits, webhook signatures).
3. WCAG 2.2 AA accessibility & keyboard navigation audit.
4. Production Stripe, transactional email, domain, SSL, backup/recovery, and deployment runbook verification (executed only upon explicit approval).
5. Dallas–Fort Worth Founding Member cohort onboarding readiness.

---

## 3. Rollback & Recovery Strategy

- **Git Tag & Branch Discipline:** Maintain `chambercore-baseline` tag on `9642271`; execute all EVOALLIANCE work on a dedicated `evoalliance/main` branch (or standalone repo) with atomic per-subphase commits (`phase-2.1`, `phase-2.2`, etc.).
- **Database Migration Safety:** Every `db/migrations/NNN_*.sql` file is paired with a tested `db/migrations/NNN_*.down.sql` rollback script and pre-migration `mysqldump` snapshot instructions. Because zero existing tables/columns are dropped in Phases 2–4, rolling back application code never corrupts underlying tables.

---

## 4. Dependencies & Decisions Requiring Executive Approval (Deliverable #13)

Before we begin **Phase 2** implementation, please review and confirm the following decisions and asset dependencies:

| # | Decision / Dependency | Context & Finding | Recommended Option |
|---|---|---|---|
| **D1** | **Official EVOALLIANCE Logo & Favicon Files** | Workspace currently contains only ChamberCore's gold logo (`logo.png`). Prompt mandates using the uploaded EVOALLIANCE logo without recreating or modifying it. | Please drop the official **EVOALLIANCE logo** (SVG or high-res transparent PNG for dark `#003258` and light `#FFFFFF` backgrounds + globe icon mark for favicon) into the workspace (e.g., `assets/brand/`). |
| **D2** | **Repository & Workspace Directory Strategy** | Both `.` and `./chambercore` currently have `origin` pointing to `https://github.com/ksolomon68/chambercore.git`, and the Next.js app lives nested inside `./chambercore`. | **Option A (Recommended):** Keep `./chambercore` untouched or detach `origin` push immediately, and either work in a dedicated sibling/standalone `evoalliance` repo OR convert `./chambercore` on a new branch `evoalliance-main` with `origin` push disabled until you provide a new `github.com/ksolomon68/evoalliance` remote URL. |
| **D3** | **Local MySQL Database Target** | `.env.local` currently points to `MYSQL_DATABASE=chambercore_evobrand`. | Confirm we should configure `.env.local` to use a fresh, isolated database `MYSQL_DATABASE=evoalliance_dev` (zero ChamberCore data migrated). |
| **D4** | **Tenancy Mode for Public "Join the Alliance"** | ChamberCore's `/signup` creates a new SaaS chamber tenant per user. EVOALLIANCE is a unified business network launching in DFW and scaling nationally. | **Approve Recommended Architecture:** Keep multi-tenant `org_id` intact under the hood, seed `EVOALLIANCE` as the primary organization with regional markets (`DFW` → `National`), and have `/join` onboard **Business Members** into EVOALLIANCE (restricting new `organizations` creation to super-admins). |
| **D5** | **Typography Pairing** | ChamberCore uses `Playfair Display` (traditional chamber serif) + `DM Sans`. | **Approve Recommended Pairing:** `Plus Jakarta Sans` (executive display/headings) + `Inter` (clean enterprise UI/body) + `JetBrains Mono` (NAICS/metrics). |
| **D6** | **Advocacy / Legislative Module Visibility** | `advocacy` is fully functional in ChamberCore. | Retain module in codebase & database, rebrand as **Policy & Market Intelligence**, and make its navigation visibility admin-toggleable (hidden by default until needed, or visible — please confirm preference). |
| **D7** | **Payment & Email Sandbox Posture** | `.env.local` has ChamberCore's `RESEND_API_KEY` and Stripe `sk_test_*` price IDs. | Confirm we should disable/sandbox both (`BILLING_SANDBOX_MODE=true`, `EMAIL_DELIVERY_MODE=sandbox`) during Phases 2–4 until EVOALLIANCE Stripe & domain email credentials are ready in Phase 5. |
