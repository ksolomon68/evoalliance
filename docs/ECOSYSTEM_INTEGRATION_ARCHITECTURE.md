# EVOBRAND ONE Ecosystem & Bolt Integration Architecture

**Parent Ecosystem:** EVOBRAND ONE (*"One Ecosystem. Endless Possibilities."*)  
**Platform Role:** **CONNECT | EVOALLIANCE**  
**Document Status:** Phase 1 — Discovery & Foundation Baseline  
**Deliverable Covered:** #10 (EVOBRAND ONE Integration Strategy & Bolt AI Business Concierge Architecture)

---

## 1. Ecosystem Topology & Interoperability Principles

EVOALLIANCE is architected as **Pillar 1 (CONNECT)** of the four-division **EVOBRAND ONE** enterprise ecosystem, unified by **Bolt**, the AI Business Concierge:

```mermaid
flowchart TB
    Bolt["BOLT — Unified AI Business Concierge\n(Consent-Gated Context, Cross-Pillar Recommendations & Action Plans)"]

    subgraph Ecosystem["EVOBRAND ONE — The Intelligent Business Ecosystem"]
        Connect["CONNECT | EVOALLIANCE\nStrategic Networking, Business Profiles,\nMatchmaking, Referrals & Opportunity Center"]
        Compete["COMPETE | EVOGOVCON\nhttps://evogovcon.com/\nProcurement Intelligence, Solicitation Matching,\nTeaming & Contract Readiness"]
        Evolve["EVOLVE | EVOBRAND AI\nhttps://evobrandai.com/\nExecutive AI Education, Governance,\nWorkforce Readiness & Implementation"]
        Execute["EXECUTE | EVOCORE\nCustom Software, AI Agents,\nIntelligent Automation & System Integrations"]
    end

    Bolt <-->|"REST / Signed Webhooks\nConsent-Scoped"| Connect
    Bolt <-->|"Future Adapter"| Compete
    Bolt <-->|"Future Adapter"| Evolve
    Bolt <-->|"Future Adapter"| Execute

    Connect <-->|"GovCon Teaming &\nProcurement Feed Port"| Compete
    Connect <-->|"Readiness Assessment &\nProgram Pathways Port"| Evolve
    Connect <-->|"Tech Needs &\nAutomation Intake Port"| Execute
```

### Non-Negotiable Architectural Guardrails
1. **100% Standalone Operational Autonomy:** EVOALLIANCE must boot, authenticate users, onboard members, match businesses, manage events/opportunities, and process memberships with **zero runtime database or network dependency** on EVOGOVCON, EVOBRAND AI, or EVOCORE.
2. **Zero Shared Database Coupling:** Cross-platform communication occurs strictly over versioned, authenticated HTTPS APIs (`/api/v1/ecosystem/*`) and signed webhook envelopes — never via cross-database SQL queries.
3. **Explicit Member Consent (`Privacy-by-Design`):** Cross-platform profile sharing, readiness sharing, and Bolt data retrieval require granular, revocable member consent logged in `ecosystem_consents` and audited in `audit_logs`.
4. **Honest Capability Representation:** Where live API endpoints on EVOGOVCON (`https://evogovcon.com/`), EVOBRAND AI (`https://evobrandai.com/`), EVOCORE, or Bolt's LLM gateway are not yet connected, EVOALLIANCE uses documented adapter interfaces (`NullAdapter` / curated deep-link pathways) and **never fabricates live AI responses or claims an unconfigured external sync is live**.

---

## 2. Unified Identity, SSO & Shared Business Identity Preparedness

Without altering local standalone authentication today, EVOALLIANCE's identity layer will be structured so EVOBRAND ONE Single Sign-On (OIDC / OAuth 2.0 / federated JWT) can be activated cleanly when ecosystem-wide IdP governance is approved:

| Capability | Phase 2–3 Standalone Readiness | Future Approved Ecosystem Activation |
|---|---|---|
| **User Identity (`users`)** | Local email + `scrypt` password + `evo_session` JWT; add `ecosystem_user_id VARCHAR(64) NULL UNIQUE` | Link to central EVOBRAND ONE OIDC `sub` claim (`sso.evobrandone.com` or approved IdP) |
| **Shared Business Identity (`business_profiles`)** | Canonical `ecosystem_business_id` UUID + UEI / DUNS / EIN(hashed) / NAICS / verified domain | Allows a DFW company on EVOALLIANCE to link its EVOGOVCON contractor profile without re-entering NAICS, certifications, or capability statements |
| **Cross-Platform Entitlements** | `membership_plans.entitlements_json` includes an `ecosystem_benefits` namespace (e.g., `evogovcon_tier_credit`, `evobrand_ai_seat_discount`, `evocore_consultation_credit`) | Signed `/api/v1/ecosystem/entitlements/verify` endpoint lets sibling platforms verify active EVOALLIANCE membership status with member consent |

---

## 3. Consent Ledger & Centralized Notification Preferences

Two dedicated tables govern cross-platform trust:

1. **`ecosystem_consents`**
   - Tracks `member_id`, `user_id`, `target_platform ENUM('evogovcon','evobrand_ai','evocore','bolt')`, `scope` (`profile_basic`, `capabilities_naics`, `readiness_scores`, `opportunity_intents`), `granted_at`, `revoked_at`, `policy_version`.
   - Default state for all new members: **opted-out (`revoked / ungranted`)** until explicitly enabled during onboarding or in Business Intelligence Hub privacy settings.
2. **`notification_preferences`**
   - Centralizes member preferences across `connection_requests`, `match_digests`, `opportunity_alerts`, `event_invites`, `referral_updates`, and `ecosystem_recommendations` (`in_app`, `email_instant`, `email_weekly_digest`, `muted`).

---

## 4. Documented Cross-Division Integration Interfaces (`lib/ecosystem/ports.ts`)

### 4.1 `COMPETE | EVOGOVCON` (`https://evogovcon.com/`)
- **Boundary:** EVOALLIANCE does **not** duplicate EVOGOVCON's full SAM.gov / state / municipal procurement intelligence engine. Instead, EVOALLIANCE captures GovCon readiness, NAICS codes, certifications (`8(a)`, `HUBZone`, `Texas HUB`, `WOSB`, `SDVOSB`, `MBE/DBE`), capability statements, and **subcontracting / teaming partner discovery**.
- **Prepared Interface (`GovConIntegrationPort`):**
  - *Inbound Webhook (`POST /api/v1/ecosystem/evogovcon/opportunities`):* HMAC-SHA256 signed endpoint allowing EVOGOVCON (or Alliance curators) to publish high-priority GovCon teaming/contract summaries into EVOALLIANCE's `opportunities` table (`source_type = 'evogovcon'`), linking directly to `https://evogovcon.com/` for full solicitation intelligence.
  - *Outbound Handoff:* Deep-link generator passing NAICS & certification filters (with user consent) to EVOGOVCON procurement search and teaming workflows.

### 4.2 `EVOLVE | EVOBRAND AI` (`https://evobrandai.com/`)
- **Boundary:** EVOBRAND AI delivers applied AI executive education, governance frameworks, and workforce implementation cohorts.
- **Prepared Interface (`AiEducationIntegrationPort`):**
  - Curated catalog table (`ecosystem_programs`) synced via signed API or admin curation, matching a member's **AI Readiness Assessment** gaps (e.g., *AI Policy & Governance*, *Executive AI Literacy*, *Prompt & Workflow Operations*) to specific EVOBRAND AI programs at `https://evobrandai.com/`.

### 4.3 `EXECUTE | EVOCORE`
- **Boundary:** EVOCORE delivers custom software, AI agents, intelligent automation, and system integrations.
- **Prepared Interface (`AutomationIntegrationPort`):**
  - Structured **Operational & Technology Needs Intake** inside EVOALLIANCE when a member identifies bottlenecks (e.g., *"manual proposal drafting"*, *"CRM/ERP disconnection"*, *"administrative back-office overload"*). With explicit member action, generates a structured diagnostic brief ready for an EVOCORE solution architect.

---

## 5. Bolt — Unified AI Business Concierge Architecture

Bolt will be engineered as a **modular, RBAC-enforced intelligence layer** (`lib/services/bolt/`), replacing the hardcoded `AssistantWidget.tsx` FAQ popup.

### 5.1 Layered Architecture

```mermaid
flowchart LR
    UI["Bolt Concierge UI\n(Hub Command Card +\nSlide-Over Drawer)"]
    Guard["Auth, RBAC &\nConsent Gate"]
    Router["Intent & Orchestration\nService"]
    DetEngine["Deterministic Intelligence\n(SQL Matchmaking, Profile Gaps,\nOpportunity & Readiness Rules)"]
    LLMAdapter["Pluggable LLM Provider Port\n(Disabled / Offline-Safe until\nApproved API Key Configured)"]
    Audit["Bolt & Ecosystem\nAudit Logger"]

    UI --> Guard --> Router
    Router --> DetEngine
    Router --> LLMAdapter
    DetEngine --> Audit
    LLMAdapter --> Audit
```

### 5.2 How Bolt Handles the Benchmark Scenario
> *Member prompt:* **"I own a construction company and want to pursue government contracts while reducing my administrative workload."**

1. **Authorization & Scope Check:** Verifies authenticated `member_id` and `org_id`, loads only the member's own profile plus `public` / `members_only` Alliance data permitted by privacy settings.
2. **Structured Multi-Pillar Resolution (`BoltRecommendationBundle`):**
   - **CONNECT (EVOALLIANCE):** Queries complementary Alliance members (e.g., bonding/surety specialists, commercial estimators, certified `HUB`/`SDVOSB` construction teaming partners in DFW) with transparent match reasons + relevant construction/subcontracting listings in the Opportunity Center.
   - **COMPETE (EVOGOVCON):** Checks if the member has NAICS `236/237/238`, capability statement, and GovCon certifications populated; surfaces missing readiness steps and links to EVOGOVCON (`https://evogovcon.com/`) for live procurement tracking.
   - **EVOLVE (EVOBRAND AI):** Recommends executive AI readiness & construction operations training modules via `https://evobrandai.com/`.
   - **EXECUTE (EVOCORE):** Identifies administrative automation opportunities (estimating intake, subcontractor compliance tracking, invoice/RFI workflows) and offers a consent-gated consultation request with EVOCORE.
3. **Strict Anti-Fabrication Policy:**
   - In **Deterministic Concierge Mode** (Phase 3/4 default prior to external LLM provisioning), Bolt clearly labels itself as **EVOALLIANCE Guided Concierge (Structured Intelligence Mode)** — executing real database queries for matches, profile gaps, events, and opportunities without pretending to be a freeform generative LLM.
   - Once an approved LLM API credential (`BOLT_LLM_PROVIDER` / `BOLT_API_KEY`) is configured in Phase 4, generative synthesis grounds 100% of citations in verified tool outputs (`tool-grounded RAG`), never inventing members, contracts, or capabilities.

---

## 6. Security, Rate Limiting & Integration Audit Logs

Every `/api/v1/ecosystem/*` and `/api/v1/bolt/*` endpoint enforces:
- **Mutual Authentication:** `X-Evo-Signature` (HMAC-SHA256 over timestamp + raw body with per-division secret) + 5-minute replay window (`X-Evo-Timestamp`) + `Idempotency-Key` header.
- **Rate Limiting:** Per-user and per-service-client sliding window limits.
- **Integration Audit Trail (`integration_audit_logs`):** Records `timestamp`, `source_platform`, `target_platform`, `event_type`, `member_id` (if applicable), `consent_id` verified, HTTP status, and request correlation ID — with zero PII/secret leakage in logs.
