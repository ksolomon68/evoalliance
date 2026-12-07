# Existing Platform Audit — ChamberCore Baseline

**Inspected Workspace:** `c:\Users\KSOLO\OneDrive\Documents\chambercore`  
**Audit Date:** 2026-12-05  
**Audit Phase:** Phase 1 — Discovery & Foundation  
**Deliverables Covered:** #1 (Architecture Summary), #2 (Feature Inventory), #3 (Isolation Assessment), #11 (Security & Deployment Risk Assessment)

---

## 1. Repository Structure & Dual-Codebase Discovery

Inspection of `c:\Users\KSOLO\OneDrive\Documents\chambercore` revealed **two distinct layers** inside the workspace:

### Layer A — Production Full-Stack Application (`chambercore/`)
Located at `c:\Users\KSOLO\OneDrive\Documents\chambercore\chambercore\`, this directory is an independent Git working tree (`HEAD` at `9642271` on `main`, matching `origin/main`) containing the production multi-tenant **Next.js 16 + MySQL + Stripe** application deployed via cPanel Phusion Passenger.

```text
chambercore/
├── .cpanel.yml                     # cPanel rsync deployment script (currently targets /home/chambercore/public_html)
├── .env.local                      # Local DB, Stripe, Resend & legacy Supabase env vars (gitignored)
├── .env.local.example              # Template env file
├── server.js                       # Custom Node HTTP wrapper for cPanel Phusion Passenger
├── proxy.ts                        # Next.js 16 request proxy (JWT cookie guard for protected routes)
├── schema_mysql.sql                # Authoritative 24-table + 1-view MySQL InnoDB schema
├── supabase/migrations/            # Historical PostgreSQL migrations (0000–0015, superseded by MySQL in 1df1a2f)
├── app/
│   ├── (marketing)/                # Public SaaS landing page (/) and /contact
│   ├── (auth)/                     # /login, /signup, /reset-password, /invite/[token]
│   ├── (app)/                      # Staff/Admin workspace (14 module routes + settings)
│   ├── (portal)/portal/            # Authenticated Member Portal (11 member routes)
│   ├── (public)/c/[orgSlug]/       # Public organization directory page
│   ├── onboarding/                 # Fallback org creation screen
│   ├── actions/                    # 15 Server Action modules (mutations, RBAC, Zod validation)
│   └── api/                        # 5 Route Handlers (documents download, invite accept, Stripe checkout/portal/webhook)
├── components/                     # 45 React UI & domain components (Tailwind CSS v4)
└── lib/
    ├── auth/                       # Custom HMAC-SHA256 JWT, scrypt password hashing, session & RBAC helpers
    ├── db/mysql.ts                 # mysql2/promise connection pool & transaction wrapper
    ├── stripe/                     # Stripe SDK v22 client & hardcoded Starter/Professional/Enterprise plans
    └── types/database.types.ts     # TypeScript domain definitions
```

### Layer B — Root Workspace Static Prototypes & Demo Suite (`/`)
The outer workspace (`c:\Users\KSOLO\OneDrive\Documents\chambercore`, locally on commit `4505b1f`, 32 commits behind `origin/main`) holds standalone HTML/JS prototypes and client white-label demos:
- `index.html`: Static GSAP-animated ChamberCore marketing landing page.
- `chambercore-platform.html` & `chambercore-parity-suite.html`: Single-file interactive browser SPA demonstration containing **36 UI screens**, including prototype concepts not yet ported to the Next.js app (AI Executive Sandbox 5-question readiness assessment, Programs & Opportunities checklist, Community Stories moderation, Membership Impact estimator, Profile Media gallery/video embeds, Personal Profile Analytics, Member Connections, Direct Messaging, and Ribbon Cuttings).
- White-label demo artifacts (`dbcc-*`, `gswbcc-*`, `contractor-*`, `.mp4` explainers, `.png` screenshots, Playwright `.cjs` verification scripts).

> **Architectural Conclusion:** **`chambercore/` (the Next.js 16 + MySQL full-stack application)** is the authoritative software foundation to evolve into **EVOALLIANCE**, while select UX concepts from `chambercore-platform.html` (readiness assessments, rich media profiles, profile analytics, connections, and messaging) serve as validated design references to build properly with MySQL persistence and RBAC in Phases 3–4.

---

## 2. Technology Stack Summary (Deliverable #1)

| Layer | Technology | Version / Implementation Details |
|---|---|---|
| **Framework** | Next.js (App Router) | `16.2.10` (`next build --webpack` for cPanel worker compatibility) |
| **UI Library** | React | `19.2.4` (Server Components + Client Components using `useActionState`) |
| **Language & Validation** | TypeScript + Zod | TypeScript `^5`, Zod `^4.4.3` on server actions |
| **Styling** | Tailwind CSS | `^4` (`@tailwindcss/postcss`, CSS custom properties in `app/globals.css`) |
| **Database** | MySQL (`InnoDB`, `utf8mb4`) | Accessed via `mysql2/promise` (`^3.24.4`), 10-connection pool in `lib/db/mysql.ts` |
| **Authentication** | Custom JWT + `crypto.scrypt` | `httpOnly` cookie `cc_session` (30-day expiry), `scrypt` 64-byte hash with 16-byte random salt & `timingSafeEqual` |
| **Payments** | Stripe | `stripe` `^22.3.1` (`apiVersion: "2026-08-26.dahlia"`), Checkout, Customer Portal, Webhook sync |
| **File Storage** | Local Server Filesystem | `uploads/documents/<org_id>/` streamed via authenticated `/api/documents/[id]/download` |
| **Email / Comms** | Unwired (`RESEND_API_KEY` in env) | No active outbound email/SMS SDK in `package.json`; invites/resets currently write DB tokens without sending mail |
| **Background Jobs** | None | No cron runner, queue worker, or scheduled task framework configured |
| **Runtime / Hosting** | Node.js `>=20.0.0` | Custom `server.js` HTTP entry point for cPanel Phusion Passenger |

---

## 3. Database Schema & Relationships Audit

`chambercore/schema_mysql.sql` defines **24 tables and 1 view**, all using `VARCHAR(36)` UUID primary keys and `org_id` foreign keys (`ON DELETE CASCADE`) referencing `organizations(id)`:

| Domain | Tables | Key Columns & Relationships |
|---|---|---|
| **Identity & Tenancy** | `users`, `organizations`, `org_members`, `org_invites`, `public_org_profile` (view) | `users` stores global credentials (`email`, `password_hash`, `role`). `organizations` represents tenants (`slug`, `primary_color`, `plan_tier`, `member_limit`, `stripe_customer_id`). `org_members` maps staff users to orgs (`owner`, `admin`, `staff`). `org_invites` manages 7-day hex tokens for `admin`, `staff`, or `member`. |
| **Member Roster & Directory** | `members`, `directory_listings` | `members` links optionally to `users.id` (`1:1` per member login) and stores `business_name`, `contact_name`, `email`, `phone`, `category`, `tier` (`ENUM('bronze','silver','gold')`), `status` (`ENUM('active','pending','lapsed','archived')`), `member_since`. `directory_listings` (`1:1` on `member_id`) holds `is_public`, `featured`, `description`, `website_url`, `address`, `logo_url`. |
| **SaaS & Dues Billing** | `subscriptions`, `dues_tier_pricing`, `dues_invoices` | `subscriptions` tracks org-level Stripe SaaS plans. `dues_tier_pricing` stores annual price per `('bronze','silver','gold')`. `dues_invoices` tracks manual/recorded member invoices (`pending`, `paid`, `void`; `cash`, `check`, `card`, `ach`, `other`). *Note: Members cannot yet pay dues online via Stripe.* |
| **Events** | `events`, `event_registrations` | `events` (`title`, `description`, `location`, `starts_at`, `price`, `capacity`). `event_registrations` (`UNIQUE(event_id, member_id)`). |
| **M2M Marketplace** | `marketplace_listings` | Supports `kind ENUM('deal','job')`, moderation `status ENUM('pending','approved','archived')`, promo codes, employment type, pay range, expiration. |
| **Documents** | `documents` | Metadata (`title`, `category`, `file_path`, `file_name`, `file_size`, `content_type`, `uploaded_by`) backing disk files in `uploads/documents/`. |
| **Governance** | `board_members`, `committees`, `committee_memberships`, `meetings`, `meeting_rsvps`, `votes`, `vote_options`, `vote_casts` | Full board roster, committees with chairs, meeting agendas linked to `documents` minutes, RSVPs, and board-only polls/resolutions (`vote_casts` restricted to `board_members`). |
| **Advocacy** | `advocacy_issues`, `advocacy_action_log`, `officials` | Tracks policy issues (`urgent`, `watch`, `monitoring`, `resolved`), federal/state/local officials, email CTA templates, and member action logs. |

---

## 4. Current Feature Inventory (Deliverable #2)

### 4.1 Implemented in Production Next.js App (`chambercore/`)
1. **Authentication & Onboarding:** Email/password signup, login, logout, session cookie verification (`proxy.ts`), token-based team & member portal invitation acceptance (`/invite/[token]`). *(Password reset UI exists at `/reset-password`, but `requestPasswordReset` in `app/actions/auth.ts` is currently a no-op stub.)*
2. **Admin Dashboard (`/dashboard`):** Active, pending, and lapsed member stat cards + plan capacity progress bar.
3. **Member Roster Management (`/members`):** Create/edit/archive/delete member records, tier & status badges, plan member-limit enforcement, and 1-click "Invite to Portal" token generation.
4. **Business Directory (`/directory`, `/c/[orgSlug]`):** Staff toggle for `is_public` and `featured`, inline listing editor, and public SSR directory page at `/c/[orgSlug]`.
5. **Dues & Invoicing (`/dues`, `/portal/dues`):** Admin invoice creation, mark-paid with payment method, voiding, tier annual price form, and member read-only invoice history.
6. **Events Management (`/events`, `/portal/events`):** Admin event creation/deletion; member 1-click registration and cancellation.
7. **M2M Marketplace (`/marketplace`, `/portal/marketplace`):** Member submission (`pending` moderation queue), staff creation (`approved`), staff approval/archiving for Deals and Jobs.
8. **Document Vault (`/documents`, `/portal/documents`):** Authenticated file upload to local disk, category filtering, org-scoped streaming download, admin delete.
9. **Governance Suite (`/board`, `/committees`, `/meetings`, `/voting` + `/portal/*` equivalents):** Board member roster, committee assignment, meeting scheduling (`in_person`, `virtual`, `hybrid`) with agenda & linked minutes document, member meeting RSVPs, and board resolution voting.
10. **Legislative Action Center (`/advocacy`, `/portal/advocacy`):** Issue tracking with goal progress bars, `mailto:` CTA generation, member action logging, and public officials directory.
11. **Executive Analytics (`/analytics`):** Retention rate, YTD new members, YTD collected dues, average engagement per member, monthly growth bars, category engagement bars, and 90+/180+ day inactive "At-Risk Members" table.
12. **Organization, Team & SaaS Billing Settings (`/settings/*`):** Org name & hex color customization, staff/admin invite management, Stripe Checkout & Customer Portal integration.
13. **Support Chatbot Widget (`components/ui/AssistantWidget.tsx`):** Global floating FAQ widget with 4 static ChamberCore Q&As and WhatsApp escalation link.
14. **Coming-Soon Placeholders in `nav-config.ts`:** `Ribbon Cuttings`, `QR Check-In`, `Communications Hub`, and `Sponsorship Management` appear in the sidebar with `comingSoon: true` (`href: "#"`).

---

## 5. Application & Database Isolation Assessment (Deliverable #3)

> [!CAUTION]
> **CRITICAL ISOLATION FINDINGS:** The cloned workspace is **NOT YET ISOLATED** from ChamberCore's repository, deployment path, or local database configuration. No destructive or remote actions were taken during Phase 1. The items below MUST be isolated before Phase 2 code execution begins.

| Isolation Dimension | Current State Found in Workspace | Risk Level | Required Remediation |
|---|---|---|---|
| **Git Remote (`origin`)** | Both root `.git` and `chambercore/.git` point to `https://github.com/ksolomon68/chambercore.git` | **CRITICAL** | Extract/clone `chambercore/` into a dedicated standalone `evoalliance` directory and repository (`evoalliance.git`) or remove/re-point `origin` immediately so `git push` can never touch `chambercore`. |
| **cPanel Deployment (`.cpanel.yml`)** | `DEPLOYPATH=/home/chambercore/public_html` (`rsync --delete`) | **CRITICAL** | Update `.cpanel.yml` to EVOALLIANCE's dedicated hosting path (or disable until EVOALLIANCE staging/production hosting is provisioned). Running cPanel deploy right now would overwrite ChamberCore! |
| **MySQL Database (`MYSQL_DATABASE`)** | `.env.local` sets `MYSQL_DATABASE=chambercore_evobrand` on `localhost:3306` | **CRITICAL** | Create a brand-new, empty MySQL database `evoalliance_dev` (local) and `evoalliance_prod` (staging/prod) with dedicated DB credentials (`MYSQL_USER=evoalliance_app`). Zero ChamberCore customer/member rows will be migrated. |
| **Stripe Integration (`STRIPE_*`)** | `.env.local` contains a `sk_test_*` key, webhook secret, and ChamberCore Starter/Professional price IDs | **HIGH** | Clear ChamberCore price IDs and introduce `BILLING_SANDBOX_MODE=true` feature flag until dedicated EVOALLIANCE Stripe account/products are configured. |
| **Email Integration (`RESEND_API_KEY`)** | `.env.local` contains a populated `RESEND_API_KEY` inherited from ChamberCore | **HIGH** | Remove/blank `RESEND_API_KEY` and route all dev notifications through a sandboxed console/database mail sink (`EMAIL_DELIVERY_MODE=sandbox`) until EVOALLIANCE domain (`evoalliance.com`) sender credentials are approved. |
| **Legacy Supabase Keys (`SUPABASE_*`)** | `.env.local` still contains `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` | **CRITICAL** | Purge all three legacy Supabase variables from `.env.local` and code (`lib/auth/jwt.ts` currently falls back to `NEXT_PUBLIC_SUPABASE_ANON_KEY`!). |
| **WhatsApp Escalation (`AssistantWidget.tsx`)** | Hardcoded `WHATSAPP_NUMBER = "12145314427"` with ChamberCore support prefill | **MEDIUM** | Disable/remove ChamberCore WhatsApp handoff and replace `AssistantWidget` with the modular Bolt Concierge preview interface. |
| **Document Storage (`uploads/documents`)** | Stored relative to `process.cwd()/uploads/documents` | **LOW** | Ensure independent `EVOALLIANCE_STORAGE_ROOT` outside ChamberCore's deployment directory. |

---

## 6. Security, Code Quality & Deployment Risk Assessment (Deliverable #11)

During static code inspection of `chambercore/`, **7 concrete security and stability defects** were identified and logged for remediation in Phase 2:

1. **CRITICAL — JWT Signing Key Fallback to Public Variable (`chambercore/lib/auth/jwt.ts:3`):**
   - *Finding:* `const JWT_SECRET = process.env.JWT_SECRET || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "chambercore_secure_session_secret_change_me_in_production";`
   - *Impact:* Because `JWT_SECRET` is omitted in `.env.local`, the app signs `cc_session` JWTs using `NEXT_PUBLIC_SUPABASE_ANON_KEY` (a `NEXT_PUBLIC_*` browser-exposed key) or a known hardcoded string. Any party with the public anon key can forge valid `owner`/`admin` session cookies.
   - *Remediation:* Require a dedicated 256-bit `JWT_SECRET` (fail startup in production if missing), verify `header.alg === "HS256"`, and remove all `SUPABASE` fallbacks.
2. **HIGH — Cross-Tenant Verification Gaps in Member Portal Actions:**
   - *Finding:* `registerForEvent` (`app/actions/events.ts:81`), `rsvpToMeeting` (`app/actions/meetings.ts:102`), `logAction` (`app/actions/advocacy.ts:153`), and `castVote` (`app/actions/voting.ts:97`) insert rows using `member.orgId` and caller-supplied `eventId` / `meetingId` / `issueId` / `voteId` without first verifying `WHERE id = ? AND org_id = ?` (or checking event capacity / open vote status).
   - *Remediation:* Enforce explicit tenant ownership, status, and capacity checks inside transactions on every member action.
3. **HIGH — Broken SQL Column in Tier Pricing Action (`chambercore/app/actions/dues.ts:135`):**
   - *Finding:* `updateTierPricing` runs `INSERT INTO dues_tier_pricing (id, org_id, tier, annual_price)` — but `schema_mysql.sql:141` defines `dues_tier_pricing` with primary key `(org_id, tier)` and **no `id` column**, causing runtime SQL errors when admins update tier pricing.
   - *Remediation:* Fix immediately when replacing hardcoded `bronze/silver/gold` pricing with the configurable EVOALLIANCE `membership_plans` schema.
4. **MEDIUM — Unrestricted File Upload Size & MIME Types (`chambercore/app/actions/documents.ts:28`):**
   - *Finding:* `uploadDocument` accepts any file size and any MIME type without allowlist validation, and `download/route.ts` reads the entire file into memory via `fs.readFile`.
   - *Remediation:* Enforce max upload size (e.g., 25 MB), strict MIME + extension allowlist (`.pdf`, `.docx`, `.xlsx`, `.pptx`, `.png`, `.jpg`, `.webp`), path-traversal normalization (`path.resolve` prefix check), and streaming responses.
5. **MEDIUM — No Rate Limiting or Audit Logging on Auth & Sensitive Mutations:**
   - *Finding:* `/login`, `/signup`, `/reset-password`, and `/api/invites/[token]/accept` have no brute-force rate limiting, and administrative actions produce no audit trail.
   - *Remediation:* Add token-bucket rate limiting keyed by IP + email hash and introduce an immutable `audit_logs` table for auth, role, membership, moderation, and ecosystem events.
6. **MEDIUM — Password Reset Flow Is Incomplete (`chambercore/app/actions/auth.ts:224`):**
   - *Finding:* `requestPasswordReset` validates email format and returns `{ error: undefined }` without generating a token or resetting passwords.
   - *Remediation:* Implement hashed single-use `password_reset_tokens` with 1-hour expiry wired to the sandboxed/configured email adapter.
7. **MEDIUM — Destructive `DROP TABLE` Statements in `schema_mysql.sql:8-31`:**
   - *Finding:* Running `schema_mysql.sql` drops all 24 tables (`DROP TABLE IF EXISTS ...`).
   - *Remediation:* Separate clean bootstrap DDL (`db/bootstrap.sql`) from numbered, forward-only, non-destructive migration scripts (`db/migrations/001_*.sql` + `schema_migrations` tracking table).

---

## 7. Inventory of Reusable UI Components

`chambercore/components/ui/` provides clean, lightweight primitives (`Badge.tsx`, `Button.tsx`, `Card.tsx`, `Modal.tsx`, `ProgressBar.tsx`, `StatCard.tsx`, `Tabs.tsx`) alongside layout shells (`Sidebar.tsx`, `TopBar.tsx`, `UserMenu.tsx`) that are well-structured in React 19 + Tailwind v4 and can be **retained and restyled** via EVOALLIANCE design tokens without introducing bloated component libraries.
