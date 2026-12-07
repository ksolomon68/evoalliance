# Feature Transformation Matrix, Database & Architecture Plan

**Document Status:** Phase 1 — Discovery & Foundation Baseline  
**Deliverables Covered:** #4 (Feature Transformation Matrix), #5 (Recommended Database Changes), #6 (Recommended Application Architecture Changes)

---

## 1. ChamberCore-to-EVOALLIANCE Feature Transformation Matrix (Deliverable #4)

Every existing module across `chambercore/` (Next.js production codebase) and `chambercore-platform.html` (validated prototype concepts), plus required EVOALLIANCE capabilities, is classified using the 7-tier transformation taxonomy:

1. **Retain as-is** — Keep underlying logic and structure unchanged.
2. **Rebrand** — Apply EVOALLIANCE visual system, logo, and terminology.
3. **Enhance** — Preserve core module and extend schema, UI, and workflows.
4. **Refactor** — Restructure internal architecture, security, or tenancy flow while keeping domain capability.
5. **Replace** — Supersede ChamberCore-specific implementation with an EVOALLIANCE-native module.
6. **Remove** — Purge legacy/inherited ChamberCore artifacts or credentials that pose risk or conflict.
7. **Develop as a new module** — Net-new strategic capability required for EVOALLIANCE.

| # | Module / Capability | Current Location | Classification | Transformation Specification |
|---|---|---|---|---|
| 1 | **MySQL Connection Pool & Transactions** | `lib/db/mysql.ts` | **1. Retain as-is** | Keep `mysql2/promise` pool, parameterized queries, and `transaction()` helper; point env default to `evoalliance`. |
| 2 | **Password Hashing (`scrypt`)** | `lib/auth/password.ts` | **1. Retain as-is** | Retain Node native `crypto.scrypt` + 16-byte random salt + `timingSafeEqual`. |
| 3 | **Core UI Primitives** | `components/ui/{Badge,Button,Card,Modal,ProgressBar,StatCard,Tabs}.tsx` | **2. Rebrand** | Preserve clean React 19 primitives; swap `--color-gold`/`#0a1628` tokens to Midnight Navy `#003258`, Electric Cyan `#22C8E5`, and WCAG AA neutral slates. |
| 4 | **Document Vault & Streaming Download** | `app/(app)/documents`, `app/(portal)/portal/documents`, `app/api/documents/[id]/download` | **3. Enhance** | Rebrand to EVOALLIANCE; add MIME/size validation (25 MB cap), path-traversal guard, capability-statement & readiness-playbook categories, and visibility scoping. |
| 5 | **Board, Committees, Meetings & Voting** | `app/(app)/{board,committees,meetings,voting}`, `app/(portal)/portal/*` | **2. Rebrand** *(+ security fix)* | Retain all governance workflows; rebrand as **Alliance Leadership**, **Advisory Councils & Committees**, and **Council Polls**; add cross-tenant `org_id` checks on RSVPs/votes. |
| 6 | **Legislative Action / Advocacy** | `app/(app)/advocacy`, `app/(portal)/portal/advocacy` | **2. Rebrand** | Retain working module (never delete working features); reframe as **Policy & Market Intelligence** with admin toggle to show/hide in member nav. |
| 7 | **JWT Session, Auth & Onboarding Flow** | `lib/auth/jwt.ts`, `lib/auth/session.ts`, `proxy.ts`, `app/actions/auth.ts`, `app/(auth)/*` | **4. Refactor** | Fix critical `JWT_SECRET` fallback bug; rename cookie `cc_session` → `evo_session`; complete password reset token flow; add rate limiting; refactor `/signup` → `/join` so applicants join **EVOALLIANCE** as Business Members rather than spinning up separate chamber SaaS tenants. |
| 8 | **Role-Based Access Control & Team Invites** | `lib/auth/permissions.ts`, `app/actions/team.ts`, `app/api/invites/[token]/accept` | **3. Enhance** | Preserve `owner`, `admin` (*Alliance Administrator*), `staff` roles; add multi-representative business account roles (`primary_rep`, `authorized_rep`) so one company can have multiple logins. |
| 9 | **Public Marketing Website** | `app/(marketing)/*`, `components/marketing/*` | **5. Replace** | Replace the B2B SaaS chamber software pitch (*"$299/mo Chamber Management"*) with the 10-route **EVOALLIANCE** business network website (*"Where Connections Become Opportunities."*), DFW launch positioning, and EVOBRAND ONE showcase. |
| 10 | **Member Portal Home (`/portal`)** | `app/(portal)/portal/page.tsx` | **5. Replace** | Replace the static 11-card shortcut grid with the personalized **Business Intelligence Hub** (completeness meter, top explainable matches, matched opportunities, readiness insights, upcoming events, and Bolt drawer). |
| 11 | **Member Roster & Profiles** | `app/(app)/members/*`, `app/(portal)/portal/profile`, `components/portal/ProfileForm.tsx` | **3. Enhance** | Expand basic 6-field profile into **Intelligent Business Profiles** (20+ structured attributes: NAICS, capabilities, certifications, business size, service areas, partnership interests, AI/GovCon readiness, capability statement upload, and field-level `public`/`members_only`/`private` privacy controls). |
| 12 | **Business Directory** | `app/(app)/directory`, `app/(public)/c/[orgSlug]` | **3. Enhance** | Transform into **EVOALLIANCE Business Network** (`/network` public + `/portal/network` authenticated) with multi-faceted search/filtering by industry, NAICS, certification, capability, DFW/region, and partnership intent. |
| 13 | **M2M Marketplace (`Deal` / `Job`)** | `app/(app)/marketplace`, `app/(portal)/portal/marketplace` | **3. Enhance** | Evolve into the **Business Opportunity Center** (`/opportunities`, `/portal/opportunities`) supporting 12 structured categories (RFPs, RFQs, GovCon, commercial contracts, subcontracting, supplier needs, JVs, strategic partnerships, referrals, workforce, sponsorships, deals), saved opportunities, source badges (`Member` vs. `Alliance` vs. `EVOGovCon`), expiration filters, and moderation. |
| 14 | **Membership Tiers, Dues & Stripe Billing** | `lib/stripe/plans.ts`, `app/(app)/dues`, `app/api/stripe/*`, `app/(app)/settings/billing` | **4. Refactor** | Remove hardcoded SaaS chamber pricing (`$299`/`$499`) and hardcoded `ENUM('bronze','silver','gold')` lock-in; build database-driven **Admin Membership Configuration** supporting Founding, Individual, Business, Corporate, Enterprise, Strategic Partner, and Sponsorship tiers, monthly/annual cadences, promo pricing, representative seats, entitlements, and sandboxed Stripe member checkout. |
| 15 | **Events & Registration** | `app/(app)/events`, `app/(portal)/portal/events` | **3. Enhance** | Expand to support 12 EVOALLIANCE event formats (Executive Roundtables, Matchmaking Sessions, GovCon Workshops, AI Implementation Workshops, Virtual/Hybrid, Private Founding Gatherings), capacity enforcement, attendance check-in tracking, `.ics` calendar export, sponsorship linking, and profile-based event recommendations. |
| 16 | **Admin Dashboard & Analytics** | `app/(app)/dashboard`, `app/(app)/analytics` | **3. Enhance** | Expand into **Executive Intelligence Console** tracking growth, retention, renewals, revenue, directory/connection/referral/opportunity velocity, readiness trends, DFW/geographic distribution, moderation queues, and ecosystem referral telemetry (strictly separating verified DB counts from estimates). |
| 17 | **ChamberCore FAQ Chatbot Widget** | `components/ui/AssistantWidget.tsx`, `chambercore-assistant-embed.html` | **5. Replace** | Remove hardcoded ChamberCore Q&A and WhatsApp number; replace with the modular **Bolt AI Business Concierge** UI shell and RBAC-scoped context/recommendation service. |
| 18 | **Strategic Business Matchmaking & Connections** | *(Prototype concept in `chambercore-platform.html`; absent in Next.js)* | **7. Develop as a new module** | Build transparent, rules-based compatibility engine (capabilities, NAICS, geography, partnership objectives, certifications, challenges) with human-readable match reasons, connection requests, leadership introductions, and saved profiles. |
| 19 | **Strategic Referrals & Direct Messaging** | *(Prototype concept in `chambercore-platform.html`; absent in Next.js)* | **7. Develop as a new module** | Build structured member-to-member **Strategic Referral Tracking** (`sent` → `accepted` → `in_progress` → `completed`) and authenticated **Private Business Messaging** with member visibility/opt-in controls. |
| 20 | **Business & AI Readiness Assessments** | *(Prototype concept in `chambercore-platform.html`; absent in Next.js)* | **7. Develop as a new module** | Build structured GovCon, Operational, and AI Readiness self-assessments stored in MySQL that power personalized Hub action plans and EVOBRAND AI / EVOGovCon / EVOCore recommendations. |
| 21 | **EVOBRAND ONE Interoperability Layer** | *(None)* | **7. Develop as a new module** | Build `/api/v1/ecosystem/*` service interfaces, consent ledger, SSO/federated identity hooks, cross-platform entitlement mapping, and integration audit logs. |
| 22 | **Legacy Supabase Keys & ChamberCore Deploy Targets** | `.env.local` (`SUPABASE_*`, `RESEND_API_KEY`), `.cpanel.yml` (`/home/chambercore`) | **6. Remove** | Remove legacy Supabase env references and isolate deployment/DB configs so ChamberCore is 100% protected. |

---

## 2. Recommended Database Changes (Deliverable #5)

### 2.1 Core Principles
- **Zero Destructive Drops or Table Renames:** Preserve all 24 existing tables (`organizations`, `members`, `events`, `documents`, etc.) so existing queries, foreign keys, and governance modules remain rock-solid.
- **Forward-Only Numbered Migrations:** Introduce `db/migrations/` with a `schema_migrations` ledger table instead of re-running `DROP TABLE` scripts.
- **Independent EVOALLIANCE Database:** Initialize a clean `evoalliance` MySQL 8.0+ (`utf8mb4_unicode_ci`) schema containing zero ChamberCore customer data, seeded only with the primary `EVOALLIANCE` organization record (`slug = 'evoalliance'`, `primary_color = '#003258'`) and configurable placeholder tiers.

### 2.2 Planned Additive Tables & Non-Destructive Column Extensions

```mermaid
erDiagram
    organizations ||--o{ membership_plans : configures
    organizations ||--o{ members : contains
    membership_plans ||--o{ members : assigns_plan
    members ||--o| business_profiles : has_intelligence_profile
    members ||--o{ business_representatives : authorizes_users
    members ||--o{ business_connections : connects_with
    members ||--o{ referrals : exchanges
    members ||--o{ opportunities : publishes
    members ||--o{ saved_opportunities : bookmarks
    members ||--o{ readiness_assessments : completes
    members ||--o{ ecosystem_consents : grants

    membership_plans {
        varchar id PK
        varchar org_id FK
        varchar slug
        varchar name
        enum category "founding|individual|business|corporate|enterprise|strategic_partner|sponsorship"
        decimal monthly_price "NULL until approved"
        decimal annual_price "NULL until approved"
        int included_seats
        json entitlements_json
        tinyint is_public
        tinyint is_active
    }

    business_profiles {
        varchar member_id PK_FK
        varchar org_id FK
        varchar industry
        varchar business_size
        int years_in_business
        json service_areas_json "DFW cities, states, national"
        json core_capabilities_json
        json products_services_json
        json target_customers_json
        json business_objectives_json
        json partnership_interests_json
        json business_challenges_json
        json naics_codes_json
        varchar govcon_experience_level
        json certifications_json "8a, HUB, WOSB, SDVOSB, MBE, etc."
        varchar capability_statement_doc_id FK
        json social_links_json
        varchar ai_readiness_stage
        json technology_needs_json
        json collaboration_prefs_json
        json privacy_settings_json "per-section public|members_only|private"
        int completeness_pct
    }

    business_connections {
        varchar id PK
        varchar org_id FK
        varchar requester_member_id FK
        varchar recipient_member_id FK
        enum kind "connection|partnership|leadership_intro"
        enum status "pending|accepted|declined|archived"
        text intro_note
        json match_reasons_json
    }

    opportunities {
        varchar id PK
        varchar org_id FK
        varchar posted_by_member_id FK "NULL if Alliance/Ecosystem sourced"
        enum source_type "member|alliance|evogovcon|partner"
        enum category "strategic_partnership|gov_contract|commercial_contract|subcontracting|supplier|rfp|rfq|referral|joint_venture|collaboration|workforce|sponsorship|member_deal"
        varchar title
        text summary
        json naics_codes_json
        json required_capabilities_json
        varchar location_scope
        datetime expires_at
        varchar external_url
        enum moderation_status "draft|pending|approved|rejected|expired|archived"
    }

    referrals {
        varchar id PK
        varchar org_id FK
        varchar from_member_id FK
        varchar to_member_id FK
        varchar prospect_company
        text opportunity_summary
        enum status "sent|accepted|in_discussion|closed_won|closed_no_fit"
        decimal reported_value "Self-reported, labeled distinct from verified"
    }
```

### 2.3 Summary of Additive Schema Modules (`db/migrations/`)
1. **`001_schema_migrations_and_audit_logs.sql`**: `schema_migrations`, `audit_logs` (actor, org, action, entity_type, entity_id, metadata_json, ip_hash, created_at), and `password_reset_tokens` + `auth_rate_limits`.
2. **`002_configurable_membership_plans.sql`**: `membership_plans`, `promotional_codes`, and nullable `plan_id VARCHAR(36)`, `billing_interval ENUM('monthly','annual','custom')`, `is_founding TINYINT(1)` columns on `members` + Stripe checkout link columns on `dues_invoices` (preserving legacy `members.tier` column for backward compatibility).
3. **`003_intelligent_business_profiles.sql`**: `business_profiles` (20+ structured intelligence & privacy attributes), `business_representatives` (supporting multiple authorized user logins per business account with `primary` / `representative` roles), and `saved_businesses`.
4. **`004_matchmaking_referrals_messaging.sql`**: `business_connections`, `match_dismissals`, `referrals`, `message_threads`, and `messages` (member-to-member private messaging gated by active connection or collaboration opt-in).
5. **`005_opportunity_center_and_events_expansion.sql`**: `opportunities` (or clean migration view unifying `marketplace_listings` + 12 opportunity categories), `saved_opportunities`, `sponsorship_packages`, and additive columns on `events` (`event_format`, `virtual_url`, `is_private`, `target_audiences_json`, `sponsor_package_id`) and `event_registrations` (`checked_in_at`).
6. **`006_readiness_bolt_and_ecosystem.sql`**: `readiness_assessments` (GovCon, AI, Operational readiness responses & deterministic recommendations), `ecosystem_consents`, `ecosystem_identity_links`, `ecosystem_outbox_events`, and `bolt_conversations` / `bolt_messages`.

---

## 3. Recommended Application Architecture Changes (Deliverable #6)

### 3.1 Single-Network + Regional Chapter Tenancy Model
- **How ChamberCore Works Today:** Public visitors click "Start Free Trial" (`/signup`), which creates a brand-new tenant in `organizations` and makes the visitor `owner` of their own mini-chamber.
- **How EVOALLIANCE Should Operate:**
  - Preserve the `org_id` multi-tenant column across all tables (zero breaking query changes, and supports future regional chapters or enterprise sub-networks if ever desired!).
  - Configure a primary canonical organization (`EVOALLIANCE`, configurable via `DEFAULT_ORG_SLUG=evoalliance`) with a `market_region` attribute on members/events/opportunities (`DFW` initially → `Houston`, `Austin`, `San Antonio`, `National`).
  - Refactor public `/join` ("Join the Alliance") so prospective businesses apply/register as **Alliance Members** under EVOALLIANCE (creating a `users` account + `members` + `business_profiles` record in `pending` or `active` state based on admin approval/payment settings), while `/signup` for creating new organizations is disabled on the public internet and restricted to super-administrators.

### 3.2 Domain Service Layer (`lib/services/`)
Extract business rules out of UI components and thin server actions into testable, RBAC-aware domain services:
- `lib/services/matchmaking.ts` — Deterministic rules-based compatibility engine producing explainable `MatchReason[]` objects (never opaque/fake percentages), designed with a clean `MatchProvider` interface so vector/LLM re-ranking can plug in during Phase 4.
- `lib/services/entitlements.ts` — Evaluates `membership_plans.entitlements_json` (e.g., max representatives, opportunity posting quota, matchmaking introductions, founding badge, private event access) without hardcoded tier checks.
- `lib/services/notifications.ts` — Pluggable notification port (`SandboxNotificationAdapter` writing to DB/logs in dev/staging until `ResendNotificationAdapter` is explicitly enabled for EVOALLIANCE).
- `lib/services/billing.ts` — Sandboxed billing adapter (`BILLING_SANDBOX_MODE=true` by default) separating EVOALLIANCE member dues subscriptions from ChamberCore's legacy SaaS billing.
- `lib/services/bolt/` — Modular AI Business Concierge context assembler, tool registry, and consent-checked recommendation engine.
