# EVOAlliance — Master Platform Brief

**Parent Company:** EVOBRAND CONCEPTS, LLC  
**Parent Ecosystem:** EVOBRAND ONE (*The Intelligent Business Ecosystem — "One Ecosystem. Endless Possibilities."*)  
**Platform Name:** EVOAlliance  
**Ecosystem Pillar:** CONNECT  
**Category:** The Intelligent Business Network  
**Tagline:** *Where Connections Become Opportunities.*  
**Supporting Message:** *Strategic Relationships. Shared Success.*  
**Initial Market:** Dallas–Fort Worth, Texas  
**Long-Term Market:** National (Multi-Market / Regional Chapter Architecture)  
**Document Status:** Phase 1 — Discovery & Foundation Baseline

---

## 1. Strategic Vision & Positioning

EVOAlliance is the strategic relationship, membership, and business collaboration engine of the **EVOBRAND ONE** ecosystem. While built upon the proven multi-tenant operational foundation of EVOBRAND's **ChamberCore** platform, EVOAlliance is **not** a traditional chamber of commerce and must never operate as a passive directory or civic club.

EVOAlliance is engineered around measurable commercial outcomes. Every screen, data model, workflow, and intelligence surface must help member organizations answer seven core business questions:

| # | Core Member Question | EVOAlliance Platform Capability |
|---|---|---|
| 1 | **Who should I connect with?** | Structured Business Intelligence Profiles + Transparent Strategic Matchmaking with human-readable match explanations |
| 2 | **What business opportunities are available to me?** | Centralized Business Opportunity Center (RFPs, RFQs, subcontracting, joint ventures, commercial & government contracts, referrals) |
| 3 | **Who can help my business grow?** | Verified capability search, advisory/mentor discovery, and curated introductions across DFW and national cohorts |
| 4 | **What organizations need my capabilities?** | Demand-to-capability matching (NAICS codes, certifications, core capabilities, supplier/vendor requirements) |
| 5 | **What strategic partnerships should I pursue?** | Teaming & Joint Venture listings, complementary capability pairing, and referral tracking |
| 6 | **What resources can improve my business readiness?** | Business & AI Readiness Insights, Document Vault playbooks, workshops, and **EVOLVE (EVOBRAND AI)** / **COMPETE (EVOGovCon)** pathways |
| 7 | **How can I leverage AI and technology to operate more effectively?** | **Bolt AI Business Concierge** modular interface, AI readiness assessments, and **EXECUTE (EVOCore)** automation pathways |

---

## 2. Brand Identity & Design System Specification

### 2.1 Official Brand Asset Governance
- **Logo Policy:** Only the official uploaded **EVOAlliance** logo may be used across navigation headers, authentication screens, emails, favicons, and public/member surfaces. Its proportions, typography, globe icon, and visual identity must never be recreated, distorted, or reinterpreted.
- **Phase 1 Asset Finding:** The workspace currently contains ChamberCore's gold emblem (`logo.png`, `chambercore/public/logo.png`, `favicon.png`) and an EVOBRAND cover graphic (`evobrand-profile-cover.png`), **not** the standalone EVOAlliance logo file. Supplying the official EVOAlliance primary logo (SVG/PNG for dark and light surfaces + favicon mark) is a mandatory gate prior to Phase 2 visual implementation.

### 2.2 Color Architecture (WCAG 2.2 AA Compliant)

ChamberCore's legacy palette (`--color-navy: #0a1628`, `--color-gold: #c8942a`, `--color-off-white: #f5f0e8`) will be systematically replaced via semantic design tokens in `app/globals.css`:

| Token Role | Token Name | Hex / Value | Usage & Accessibility Notes |
|---|---|---|---|
| **Brand Primary** | `--evo-navy` | `#003258` | Primary Midnight Navy — executive headers, primary brand surfaces, high-contrast buttons on light cards |
| **Brand Accent** | `--evo-cyan` | `#22C8E5` | Electric Cyan — primary interactive accents, active indicators, data highlights, primary CTAs on dark surfaces (paired with `#041628` text for >8.5:1 contrast) |
| **Brand Cyan Hover** | `--evo-cyan-bright` | `#4AD6EE` | Hover/focus state for Electric Cyan interactive controls |
| **Brand Cyan Deep** | `--evo-cyan-deep` | `#0E8CA3` | Accessible cyan accent for text/links on light (`#FFFFFF` / `#F8FAFC`) surfaces (>4.5:1 AA contrast) |
| **Pure White** | `--evo-white` | `#FFFFFF` | Primary text on dark surfaces; clean card surfaces in light/executive split layouts |
| **Canvas Deep** | `--evo-obsidian` | `#041424` | Deep executive dark canvas background supporting `#003258` elevated panels |
| **Surface Elevated** | `--evo-surface` | `#07223B` | Elevated dashboard cards, modals, and sidebar containers |
| **Neutral Light** | `--evo-slate-50` | `#F8FAFC` | Crisp light section alternating backgrounds on marketing & profile print views |
| **Neutral Text Muted** | `--evo-slate-300` | `#CBD5E1` | Secondary body copy on dark surfaces (>7:1 contrast on `#041424`) |
| **Neutral Text Dim** | `--evo-slate-400` | `#94A3B8` | Metadata, timestamps, table headers (>4.6:1 contrast on `#041424`, replacing ChamberCore's low-contrast `0.38` alpha) |
| **Border Subtle** | `--evo-border` | `rgba(255, 255, 255, 0.10)` | Clean 1px structural hairline borders (no heavy neon glows or excessive glassmorphism) |
| **Semantic Success** | `--evo-emerald` | `#10B981` | Active status, verified readiness, paid invoices |
| **Semantic Warning** | `--evo-amber` | `#F59E0B` | Pending review, expiring opportunities, upcoming renewals |
| **Semantic Danger** | `--evo-rose` | `#EF4444` | Lapsed status, overdue items, destructive actions |

### 2.3 Typography & Visual Character
- **Replace Chamber Editorial Serif:** ChamberCore uses `Playfair Display` (a traditional editorial/civic serif) paired with `DM Sans`. For EVOAlliance's executive technology aesthetic, replace `Playfair Display` with a clean geometric/grotesque executive sans-serif such as **`Plus Jakarta Sans`** or **`Inter`** for headings and **`Inter`** / **`DM Sans`** for UI and data density, plus **`JetBrains Mono`** for NAICS codes, solicitation IDs, and financial metrics.
- **Visual Guardrails:** Generous whitespace, sharp hierarchy, restrained 150–200ms transitions respecting `prefers-reduced-motion`, accessible data visualizations, mobile-first layouts, and zero fabricated metrics, stock clichés, or excessive neon/glassmorphism.

---

## 3. Terminology Transformation Dictionary

All user-facing copy, navigation labels, page metadata, notifications, emails, and reports will transition to EVOAlliance terminology, while internal database table/column identifiers remain stable where renaming would introduce unnecessary migration risk:

| Legacy ChamberCore Term | Official EVOAlliance Term | Scope |
|---|---|---|
| Chamber | **Alliance** | Global UI, copy, onboarding, settings |
| Chamber Member | **Alliance Member** | Admin roster, badges, directory, invites |
| Chamber Membership | **Business Membership** | Tiers, billing, public membership page |
| Chamber Directory | **Business Network** | Public & authenticated member discovery |
| Chamber Events | **Alliance Events** | Event calendar, registrations, roundtables |
| Chamber News | **Alliance Insights** | Announcements, market intelligence, stories |
| Chamber Benefits | **Member Advantages** | Tier entitlements, marketing comparison |
| Chamber Administrator | **Alliance Administrator** | RBAC role labels, team settings |
| Chamber President | **Alliance Leadership** | Executive governance & advisory councils |
| Member Referrals | **Strategic Referrals** | Referral creation, tracking, attribution |
| Member Engagement | **Business Engagement** | Executive analytics & readiness telemetry |
| Member Portal | **Business Intelligence Hub** | Authenticated member workspace (`/portal`) |
| M2M Marketplace (`Deal`/`Job`) | **Business Opportunity Center** | Expanded RFPs, partnerships, contracts, referrals |
| Legislative Action / Advocacy | **Policy & Market Intelligence** *(retained module, optional nav)* | Regulatory/procurement policy updates |

---

## 4. Proposed Public Website Sitemap (Deliverable #7)

The current marketing site (`app/(marketing)/page.tsx`) is a B2B SaaS sales page pitching software to chambers of commerce (*"Stop Running Your Chamber on Spreadsheets — $299/mo"*). It will be replaced with EVOAlliance's public business network website while preserving clean modular route groups under `app/(marketing)/`:

```mermaid
flowchart TD
    Root["/ (Homepage)"]
    About["/about (About EVOAlliance)"]
    Network["/network (Business Network Directory)"]
    Membership["/membership (Business Membership & Founding Tiers)"]
    Opportunities["/opportunities (Public Opportunity Preview)"]
    Events["/events-calendar (Alliance Events)"]
    Resources["/resources (Alliance Insights & Readiness Guides)"]
    Ecosystem["/ecosystem (EVOBRAND ONE)"]
    Login["/login (Member Login)"]
    Join["/join (Join the Alliance — Application / Onboarding)"]
    Contact["/contact (Executive Inquiries & Partnerships)"]

    Root --> About
    Root --> Network
    Root --> Membership
    Root --> Opportunities
    Root --> Events
    Root --> Resources
    Root --> Ecosystem
    Root --> Login
    Root --> Join
    Root --> Contact
```

### 4.1 Primary Navigation Bar
- **Left:** Official EVOAlliance Logo
- **Center Links:** `Home` · `About EVOAlliance` · `Business Network` · `Membership` · `Opportunities` · `Events` · `Resources` · `EVOBRAND ONE`
- **Right Actions:** `Member Login` (secondary link) · `Join the Alliance` (primary Electric Cyan CTA)

### 4.2 Homepage Section Blueprint (`/`)
1. **Hero Section:**
   - **Headline:** *Where Connections Become Opportunities.*
   - **Supporting Copy:** *EVOAlliance is an intelligent business network connecting entrepreneurs, executives, organizations and strategic partners to the relationships, resources and opportunities that drive meaningful business growth.*
   - **Primary CTA:** `Join the Alliance` (`/join`) | **Secondary CTA:** `Explore the Ecosystem` (`/ecosystem`)
   - **Market Indicator:** *Launching in Dallas–Fort Worth · Built for National Scale*
2. **Introduction to EVOAlliance:** Positioning as an outcome-driven business network vs. passive civic membership.
3. **Why EVOAlliance Is Different:** Structured business intelligence, purposeful matchmaking, verified capability profiles, and ecosystem interoperability.
4. **Member Advantages:** Strategic introductions, opportunity access, executive roundtables, capability visibility, and readiness growth (driven by admin-configurable copy, no hardcoded unapproved pricing).
5. **Intelligent Business Matchmaking:** Transparent explanation of how capability, NAICS, industry, and partnership matching works.
6. **Strategic Partnership Opportunities:** Teaming, subcontracting, joint ventures, and supplier/vendor alignment.
7. **Featured Business Members:** Live query from `directory_listings` (`featured = 1 AND is_public = 1`); displays clearly labeled `[Placeholder — Founding Member Spotlight]` cards only when zero live featured records exist, never fabricated companies presented as real members.
8. **Upcoming Alliance Events:** Live feed of public upcoming events (executive roundtables, matchmaking sessions, GovCon & AI workshops) or clearly labeled schedule placeholder.
9. **Government Contracting Opportunities (`COMPETE | EVOGovCon`):** Bridge section highlighting procurement readiness and direct pathway to `https://evogovcon.com/`.
10. **AI Education & Business Transformation (`EVOLVE | EVOBRAND AI` & `EXECUTE | EVOCore`):** Executive AI governance, workforce readiness (`https://evobrandai.com/`), and operational automation.
11. **The EVOBRAND ONE Ecosystem:** Interactive four-pillar architecture (`CONNECT`, `COMPETE`, `EVOLVE`, `EXECUTE`).
12. **Meet Bolt — Unified AI Business Concierge:** Architectural preview of Bolt's role across EVOBRAND ONE (transparently labeled as upcoming/beta concierge capability where live LLM endpoints are not yet connected).
13. **Founding Membership Opportunities & Closing CTA:** Dallas–Fort Worth Founding Member cohort callout + `Join the Alliance` CTA.

> **Strict Integrity Rule:** Zero fabricated member counts, fake testimonials, invented revenue statistics, or unverified partnership claims will appear anywhere on the public site. Any unprovided copy blocks will use explicit `[Placeholder: ...]` badges manageable via admin configuration.

---

## 5. Proposed Member Dashboard Architecture: Business Intelligence Hub (Deliverable #8)

Replaces the static 11-tile link grid in `app/(portal)/portal/page.tsx` with an actionable, uncluttered **Business Intelligence Hub**:

```mermaid
flowchart TB
    subgraph Header["Executive Command Bar"]
        Welcome["Personalized Welcome + Company & Tier Status"]
        Completeness["Intelligence Profile Completeness Meter + Next Best Action"]
        BoltTrigger["Ask Bolt Concierge Drawer Trigger"]
    end

    subgraph PrimaryGrid["Primary Actionable Intelligence (2-Column Asymmetric)"]
        Matches["Recommended Business Connections (Top 3 with 'Why You Matched' tags)"]
        Opps["Relevant Opportunities & GovCon Alerts (Filtered by NAICS / Capabilities)"]
    end

    subgraph SecondaryGrid["Engagement & Readiness Strip (3-Column)"]
        EventsWidget["Upcoming Alliance Events & My RSVPs"]
        ReferralsWidget["Strategic Referrals & Connection Requests"]
        ReadinessWidget["Business & AI Readiness Insights + EVOBRAND AI / EVOGovCon Pathways"]
    end

    subgraph SubNav["Persistent Hub Sidebar Navigation"]
        NavItems["Overview • My Business Profile • Business Network • Matchmaking & Connections • Opportunity Center • Strategic Referrals • Messages • Alliance Events • Document Vault • Membership & Billing • Governance (if Council/Board)"]
    end

    Header --> PrimaryGrid --> SecondaryGrid
```

### Key UX Principles for the Business Intelligence Hub
- **Action-First Prioritization:** If a member's business profile is `< 70%` complete, the top priority card guides them to add Core Capabilities, NAICS codes, or Partnership Objectives so matchmaking activates immediately.
- **Explainable Recommendations:** Every recommended connection displays deterministic reasons (e.g., *"Complementary capability: Commercial Electrical ↔ General Contracting in DFW"*, *"Shared target market: Municipal Procurement"*). Never display arbitrary percentages like `"94% AI Match"`.
- **Saved & Tracked Pipeline:** Members can save opportunities, bookmark businesses, track sent/received referrals, and manage connection requests in one view.

---

## 6. Proposed Administrative & Executive Intelligence Architecture (Deliverable #9)

Enhances `app/(app)/dashboard/page.tsx` and `app/(app)/analytics/page.tsx` into an **Alliance Executive Intelligence Console**:

### 6.1 Navigation & Operational Workspaces (`app/(app)/`)
1. **Executive Overview (`/dashboard`):** Live KPI summary (Active Alliance Members, Founding Cohort Progress, Pending Applications, Open Moderation Queue, 30-Day Network Connections, Dues Revenue Collected YTD).
2. **Member & Account Operations (`/members`, `/directory`):** Business accounts, multiple authorized representatives, founding member designations, capability/certification verification, directory visibility controls.
3. **Network & Matchmaking Oversight (`/connections` — New, `/referrals` — New):** Connection velocity, strategic introductions brokered by Alliance leadership, referral activity & closed-loop outcomes.
4. **Opportunity Center Moderation (`/opportunities` — Enhanced from `/marketplace`):** Approve/archive member-submitted opportunities, publish Alliance/EVOGovCon curated opportunities, monitor expiration and engagement.
5. **Membership & Tier Configuration (`/settings/membership` — New, `/dues`):** Admin-configurable membership tiers, Founding Member flags, billing cadences (monthly/annual), promotional codes, representative seat limits, and feature entitlements — **zero hardcoded tier names or prices**.
6. **Alliance Events & Sponsorships (`/events`, `/sponsorships`):** Event formats (Executive Roundtable, Matchmaking, GovCon Workshop, AI Workshop, Hybrid/Virtual), attendance tracking, sponsor package allocation.
7. **Executive Analytics (`/analytics`):**
   - **Membership Health:** Growth curve, cohort retention rate, renewal pipeline, at-risk inactive accounts (90+ days).
   - **Network Value Telemetry:** Profile completeness distribution, directory searches/views, connection acceptance rate, referral volume, opportunity saves/clicks.
   - **Readiness & Geography:** Geographic distribution (DFW cities/counties → national states), NAICS/industry breakdown, AI & GovCon readiness distribution, cross-ecosystem referral clicks (`EVOGovCon`, `EVOBRAND AI`, `EVOCore`).
   - **Strict Metric Labeling:** Every metric badge explicitly distinguishes **Verified Platform Data** (computed from MySQL records) from **Member Self-Reported Outcomes**.
8. **Governance & Advisory Councils (`/board`, `/committees`, `/meetings`, `/voting`, `/documents`, `/advocacy`):** Retained from ChamberCore and rebranded as Alliance Leadership / Advisory Councils so zero existing capability is lost.
