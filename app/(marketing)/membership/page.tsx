import { safeQuery } from "@/lib/db/mysql";
import { DEFAULT_ORG_SLUG } from "@/lib/auth/constants";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { ButtonLink } from "@/components/ui/Button";
import type { MembershipPlanRow } from "@/lib/types/database.types";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Business Membership",
};

const FALLBACK_CONFIGURABLE_TIERS = [
  {
    slug: "founding-alliance",
    name: "Founding Membership",
    category: "Charter Cohort · Dallas-Fort Worth",
    isFounding: true,
    seats: 3,
    summary:
      "Charter recognition, priority strategic matchmaking introductions, executive roundtable invitations, and multi-representative Business Intelligence Hub access.",
  },
  {
    slug: "business-membership",
    name: "Business Membership",
    category: "Growth & Small-to-Midsize Enterprises",
    isFounding: false,
    seats: 2,
    summary:
      "Structured Intelligent Business Profile, capability search visibility, Opportunity Center publishing, Alliance Events access, and Bolt Concierge guidance.",
  },
  {
    slug: "corporate-enterprise",
    name: "Corporate & Enterprise Partner",
    category: "Multi-Seat Corporate & Strategic Partners",
    isFounding: false,
    seats: 10,
    summary:
      "Expanded authorized representative seats, supplier & subcontracting opportunity broadcasting, sponsorship options, and cross-ecosystem alignment.",
  },
];

export default async function MembershipPage() {
  const { rows: dbPlans } = await safeQuery<MembershipPlanRow>(
    `SELECT mp.*
     FROM membership_plans mp
     INNER JOIN organizations o ON o.id = mp.org_id
     WHERE o.slug = ? AND mp.is_public = 1 AND mp.is_active = 1
     ORDER BY mp.sort_order ASC, mp.name ASC`,
    [DEFAULT_ORG_SLUG]
  );

  return (
    <div className="mx-auto max-w-7xl px-6 py-20 lg:px-8">
      <div className="max-w-3xl">
        <Badge tone="cyan">Business Membership Architecture</Badge>
        <h1 className="mt-4 font-display text-4xl font-extrabold text-white sm:text-5xl">
          Membership Designed Around Strategic Return
        </h1>
        <p className="mt-4 text-sm leading-relaxed text-slate-300 sm:text-base">
          EVOALLIANCE supports Founding, Individual, Business, Corporate, Enterprise, Strategic Partner, and Sponsorship tiers — managed dynamically by Alliance Administrators with monthly and annual billing options.
        </p>
      </div>

      <div className="mt-12 grid gap-6 lg:grid-cols-3">
        {dbPlans.length > 0
          ? dbPlans.map((plan) => (
              <Card
                key={plan.id}
                className={`flex flex-col justify-between ${
                  plan.is_founding ? "border-[#22C8E5]/50 bg-[#06213B]" : ""
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <Badge tone={plan.is_founding ? "cyan" : "muted"}>
                      {plan.tier_category.replace("_", " ").toUpperCase()}
                    </Badge>
                    <span className="text-xs text-slate-400">
                      Up to {plan.included_seats} rep{plan.included_seats === 1 ? "" : "s"}
                    </span>
                  </div>
                  <h2 className="mt-4 font-display text-xl font-bold text-white">
                    {plan.name}
                  </h2>
                  <div className="mt-3 font-mono text-lg font-bold text-[#22C8E5]">
                    {plan.annual_price != null
                      ? `$${Number(plan.annual_price).toLocaleString()}/yr`
                      : plan.monthly_price != null
                        ? `$${Number(plan.monthly_price).toLocaleString()}/mo`
                        : "[Pricing Configured Upon Final Approval]"}
                  </div>
                  {plan.description && (
                    <p className="mt-3 text-xs leading-relaxed text-slate-300">
                      {plan.description}
                    </p>
                  )}
                </div>
                <div className="mt-6 pt-4 border-t border-white/10">
                  <ButtonLink
                    href={`/join?plan=${encodeURIComponent(plan.slug)}`}
                    className="w-full"
                    variant={plan.is_founding ? "filled" : "outline"}
                  >
                    Apply for {plan.is_founding ? "Founding Cohort" : "Membership"}
                  </ButtonLink>
                </div>
              </Card>
            ))
          : FALLBACK_CONFIGURABLE_TIERS.map((tier) => (
              <Card
                key={tier.slug}
                className={`flex flex-col justify-between ${
                  tier.isFounding ? "border-[#22C8E5]/50 bg-[#06213B]" : ""
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <Badge tone={tier.isFounding ? "cyan" : "muted"}>
                      {tier.category}
                    </Badge>
                    <span className="text-xs text-slate-400">
                      {tier.seats} Authorized Seats
                    </span>
                  </div>
                  <h2 className="mt-4 font-display text-xl font-bold text-white">
                    {tier.name}
                  </h2>
                  <div className="mt-3">
                    <Badge tone="amber">
                      Placeholder — Tier Pricing Pending Executive Approval
                    </Badge>
                  </div>
                  <p className="mt-4 text-xs leading-relaxed text-slate-300">
                    {tier.summary}
                  </p>
                </div>
                <div className="mt-6 pt-4 border-t border-white/10">
                  <ButtonLink
                    href={`/join?plan=${tier.slug}`}
                    className="w-full"
                    variant={tier.isFounding ? "filled" : "outline"}
                  >
                    Express Membership Interest
                  </ButtonLink>
                </div>
              </Card>
            ))}
      </div>
    </div>
  );
}
