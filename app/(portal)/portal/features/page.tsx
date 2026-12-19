import Link from "next/link";
import { requireMember } from "@/lib/auth/session";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";

const FEATURE_GROUPS = [
  {
    group: "Business Intelligence & Networking",
    items: [
      { title: "Business Intelligence Hub", href: "/portal", desc: "Executive command center with completeness meter, matches, and next actions." },
      { title: "Intelligent Business Profile", href: "/portal/profile", desc: "22+ structured capabilities, NAICS, certifications, media, and privacy controls." },
      { title: "Strategic Matchmaking", href: "/portal/connections", desc: "Explainable peer recommendations, connection requests, and saved businesses." },
      { title: "Strategic Referrals", href: "/portal/referrals", desc: "Send, receive, and track warm client and teaming referrals." },
      { title: "Private Business Messaging", href: "/portal/messages", desc: "Direct executive messaging with member privacy opt-in controls." },
      { title: "Public Business Network", href: "/network", desc: "Searchable public directory of verified EVOALLIANCE organizations." },
    ],
  },
  {
    group: "Opportunities, Marketplace & EVOGOVCON",
    items: [
      { title: "Business Opportunity Center", href: "/portal/opportunities", desc: "12 categories of RFPs, RFQs, contracts, joint ventures, and EVOGOVCON feeds." },
      { title: "Member-to-Member Deals & Jobs", href: "/portal/marketplace", desc: "Exclusive member discounts, promo offers, and workforce openings." },
      { title: "Personal Profile Analytics", href: "/portal/analytics", desc: "7/30/90-day anonymized profile views, clicks, and CSV export." },
      { title: "Impact Report", href: "/portal/impact", desc: "Teams, proposals, awards, your share and payments received, reported separately with evidence labels. CSV and PDF export." },
    ],
  },
  {
    group: "AI Executive Sandbox, Readiness & Bolt",
    items: [
      { title: "AI Executive Sandbox", href: "/portal/ai-sandbox", desc: "Role-based practice labs (Owners, Ops, Finance, Marketing) & cohort reservations." },
      { title: "Bolt AI Business Concierge", href: "/portal/bolt", desc: "Consent-gated guidance across EVOALLIANCE, EVOGOVCON, EVOBRAND AI, and EVOCORE." },
      { title: "Business, GovCon & AI Readiness", href: "/portal/readiness", desc: "Structured maturity diagnostics and EVOBRAND ONE data-sharing consents." },
    ],
  },
  {
    group: "Events, Milestones & Community",
    items: [
      { title: "Alliance Events & RSVPs", href: "/portal/events", desc: "Executive roundtables, matchmaking, workshops, and 1-click registration." },
      { title: "Ribbon Cuttings & Milestones", href: "/portal/milestones", desc: "Request ribbon cuttings, grand openings, expansions, and showcases." },
      { title: "Community Stories & Spotlights", href: "/portal/stories", desc: "Submit company milestones and read published Alliance member spotlights." },
    ],
  },
  {
    group: "Membership, Vault & Governance",
    items: [
      { title: "Membership & Billing History", href: "/portal/dues", desc: "View membership tier status, invoices, and payment history." },
      { title: "Document Vault", href: "/portal/documents", desc: "Secure access to Alliance playbooks, policies, and meeting minutes." },
      { title: "Leadership Council Roster", href: "/portal/board", desc: "Directory of Alliance Leadership and executive council members." },
      { title: "Advisory Committees", href: "/portal/committees", desc: "Browse active Alliance committees and leadership chairs." },
      { title: "Meetings & Agendas", href: "/portal/meetings", desc: "Upcoming council/committee meetings, agendas, and RSVPs." },
      { title: "Council Voting & Polls", href: "/portal/voting", desc: "View open resolutions and cast board/council votes." },
      { title: "Policy & Market Watch", href: "/portal/advocacy", desc: "Track priority business policy issues and contact public officials." },
    ],
  },
];

export default async function PortalFeaturesCatalogPage() {
  await requireMember();

  return (
    <div className="flex flex-col gap-8">
      <div>
        <Badge tone="cyan">Complete Platform Explorer</Badge>
        <h1 className="mt-2 font-display text-2xl font-bold text-white sm:text-3xl">
          All EVOALLIANCE Features
        </h1>
        <p className="mt-1 text-sm text-slate-300">
          Every member networking, ChamberCore operations, AI Executive Sandbox, and EVOBRAND ONE capability in one place.
        </p>
      </div>

      {FEATURE_GROUPS.map((section) => (
        <div key={section.group} className="flex flex-col gap-4">
          <h2 className="font-display text-lg font-bold text-[#22C8E5]">
            {section.group}
          </h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {section.items.map((item) => (
              <Link key={item.href} href={item.href} className="group block">
                <Card className="h-full transition-colors group-hover:border-[#22C8E5]/60">
                  <div className="flex items-center justify-between gap-2">
                    <div className="font-display text-base font-bold text-white group-hover:text-[#22C8E5]">
                      {item.title}
                    </div>
                    <span className="text-xs text-[#22C8E5]">→</span>
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-slate-300">
                    {item.desc}
                  </p>
                </Card>
              </Link>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
