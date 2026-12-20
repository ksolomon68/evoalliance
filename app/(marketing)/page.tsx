import { MatchPreview } from "@/components/marketing/MatchPreview";
import { MEMBERSHIP_LEVELS, FOUNDING_OFFER } from "@/lib/membership-catalog";
import Link from "next/link";
import { AllianceHero } from "@/components/marketing/AllianceHero";
import { safeQuery } from "@/lib/db/mysql";
import { DEFAULT_ORG_SLUG } from "@/lib/auth/constants";
import { ButtonLink } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { evogovconUrl } from "@/lib/ecosystem/evogovcon";

export const dynamic = "force-dynamic";

const ECOSYSTEM_PILLARS = [
  {
    pillar: "CONNECT",
    name: "EVOALLIANCE",
    description:
      "Business relationships, strategic networking, verified capability profiles, collaboration, and Strategic Referrals.",
    href: "/about",
    external: false,
  },
  {
    pillar: "COMPETE",
    name: "EVOGOVCON",
    description:
      "Government contracting, procurement intelligence, workforce connections, teaming opportunities, and contract readiness.",
    href: evogovconUrl("home"),
    external: true,
  },
  {
    pillar: "EVOLVE",
    name: "EVOBRAND AI",
    description:
      "Applied AI education, executive training, business readiness, AI governance, and workforce implementation programs.",
    href: "https://evobrandai.com/",
    external: true,
  },
  {
    pillar: "EXECUTE",
    name: "EVOCORE",
    description:
      "Custom software development, AI agents, intelligent automation, business process optimization, and digital transformation.",
    href: "https://evobrand.net/evocore/",
    external: true,
  },
];

export default async function HomePage() {
  const { rows: featuredMembers } = await safeQuery<{
    id: string;
    business_name: string;
    category: string | null;
    description: string | null;
    website_url: string | null;
  }>(
    `SELECT m.id, m.business_name, m.category, dl.description, dl.website_url
     FROM directory_listings dl
     INNER JOIN members m ON m.id = dl.member_id
     INNER JOIN organizations o ON o.id = dl.org_id
     WHERE o.slug = ? AND dl.is_public = 1 AND dl.featured = 1 AND m.status = 'active'
     ORDER BY m.business_name ASC
     LIMIT 3`,
    [DEFAULT_ORG_SLUG]
  );

  const { rows: upcomingEvents } = await safeQuery<{
    id: string;
    title: string;
    event_type?: string;
    format?: string;
    location: string | null;
    starts_at: string | Date;
  }>(
    `SELECT e.id, e.title, e.location, e.starts_at
     FROM events e
     INNER JOIN organizations o ON o.id = e.org_id
     WHERE o.slug = ? AND e.starts_at >= NOW()
     ORDER BY e.starts_at ASC
     LIMIT 3`,
    [DEFAULT_ORG_SLUG]
  );

  return (
    <div className="alliance-home">
      <MatchPreview />

      <section id="member-advantages" className="journey">
        <div className="mx-auto max-w-7xl">
          <h2 className="font-display text-title font-semibold">How EVOALLIANCE works</h2>
          <ol className="mt-10 grid gap-8 md:grid-cols-3">
            {[
              ["Describe your business", "Add your services, certifications and service area. Choose what other businesses can see.", "/membership", "Compare memberships"],
              ["Find a partner", "See where your capabilities overlap or complement another company’s. Ask for an introduction when the fit looks right.", "/network", "Browse businesses"],
              ["Pursue an opportunity", "Review opportunities, find the skills your team needs and invite partners to work on a bid.", "/opportunities", "View opportunities"],
            ].map(([title, detail, href, label], i) => (
              <li key={title} className="flex flex-col border-t border-slate-400 pt-5">
                <span className="font-mono text-sm" aria-hidden="true">0{i+1}</span>
                <h3 className="my-3 font-display text-xl font-bold">{title}</h3>
                <p className="mb-5 flex-1 leading-relaxed">{detail}</p>
                <Link className="font-semibold hover:underline" href={href}>{label} →</Link>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-6 py-20 lg:px-8">
        <div className="grid gap-12 lg:grid-cols-2">
          {/* Featured Members */}
          <div>
            <div className="flex items-center justify-between">
              <div>
                <div className="text-xs font-bold uppercase tracking-widest text-[#22C8E5]">
                  Business Network
                </div>
                <h2 className="mt-1 font-display text-2xl font-bold text-white">
                  Featured Alliance Members
                </h2>
              </div>
              <Link href="/network" className="text-xs font-semibold text-[#22C8E5] hover:underline">
                Explore Network →
              </Link>
            </div>

            <div className="mt-6 flex flex-col gap-4">
              {featuredMembers.length > 0 ? (
                featuredMembers.map((m) => (
                  <Card key={m.id} className="!p-5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="font-display text-base font-bold text-white">
                        {m.business_name}
                      </div>
                      {m.category && <Badge tone="cyan">{m.category}</Badge>}
                    </div>
                    {m.description && (
                      <p className="mt-2 text-xs text-slate-300">{m.description}</p>
                    )}
                  </Card>
                ))
              ) : (
                <Card className="border-dashed border-white/20 !p-6">
                  <Badge tone="amber">Founding member invitations</Badge>
                  <p className="mt-3 text-sm font-semibold text-white">
                    Become a founding member in Dallas–Fort Worth
                  </p>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
                    Help shape the network from the beginning. Build your public business profile and connect with the inaugural Dallas–Fort Worth member community.
                  </p>
                  <div className="mt-4">
                    <ButtonLink href={`/join?plan=${FOUNDING_OFFER.slug}`} size="sm" variant="outline">
                      Apply as a Founding Member
                    </ButtonLink>
                  </div>
                </Card>
              )}
            </div>
          </div>

          {/* Upcoming Events */}
          <div>
            <div className="flex items-center justify-between">
              <div>
                <div className="text-xs font-bold uppercase tracking-widest text-[#22C8E5]">
                  Community
                </div>
                <h2 className="mt-1 font-display text-2xl font-bold text-white">
                  Upcoming Alliance Events
                </h2>
              </div>
              <Link
                href="/events-calendar"
                className="text-xs font-semibold text-[#22C8E5] hover:underline"
              >
                Full Calendar →
              </Link>
            </div>

            <div className="mt-6 flex flex-col gap-4">
              {upcomingEvents.length > 0 ? (
                upcomingEvents.map((ev) => (
                  <Card key={ev.id} className="!p-5">
                    <div className="font-display text-base font-bold text-white">
                      {ev.title}
                    </div>
                    <div className="mt-1 text-xs text-slate-300">
                      {new Date(ev.starts_at).toLocaleDateString("en-US", {
                        month: "short",
                        day: "numeric",
                        year: "numeric",
                      })}
                      {ev.location ? ` · ${ev.location}` : ""}
                    </div>
                  </Card>
                ))
              ) : (
                <Card className="border-dashed border-white/20 !p-6">
                  <Badge tone="amber">Programming in development</Badge>
                  <p className="mt-3 text-sm font-semibold text-white">
                    Executive Roundtables, Matchmaking &amp; Readiness Workshops
                  </p>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
                    Connect in person, build your capabilities, and find your next collaborator. Explore the calendar for published dates as the Dallas–Fort Worth program takes shape.
                  </p>
                </Card>
              )}
            </div>
          </div>
        </div>
      </section>

      <AllianceHero />

      <section className="mx-auto max-w-7xl px-6 lg:px-8">
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {ECOSYSTEM_PILLARS.map((item) => (
            <Card key={item.pillar} className="flex flex-col justify-between">
              <div>
                <div className="font-mono text-xs font-bold uppercase tracking-widest text-[#22C8E5]">
                  {item.pillar}
                </div>
                <h3 className="mt-2 font-display text-lg font-bold text-white">
                  {item.name}
                </h3>
                <p className="mt-2 text-xs leading-relaxed text-slate-300">
                  {item.description}
                </p>
              </div>
              <div className="mt-5 pt-3 border-t border-white/10">
                {item.external ? (
                  <a
                    href={item.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs font-semibold text-[#22C8E5] hover:underline"
                  >
                    Open Platform ↗
                  </a>
                ) : (
                  <Link
                    href={item.href}
                    className="text-xs font-semibold text-[#22C8E5] hover:underline"
                  >
                    Learn More →
                  </Link>
                )}
              </div>
            </Card>
          ))}
        </div>

        {/* 12. Meet Bolt */}
        <Card className="mt-10 border-[#22C8E5]/30 bg-gradient-to-r from-[#003258] to-[#06213B] p-8">
          <div className="grid gap-8 lg:grid-cols-12 lg:items-center">
            <div className="lg:col-span-8">
              <Badge tone="cyan">Meet Bolt · Unified AI Business Concierge</Badge>
              <h3 className="mt-3 font-display text-2xl font-bold text-white">
                Ask Bolt where to start
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-200">
                Get help completing your profile, understanding a suggested match or finding relevant opportunities.
              </p>
            </div>
            <div className="flex lg:col-span-4 lg:justify-end">
              <ButtonLink href="/ecosystem#bolt" variant="outline" size="md">
                How Bolt Works →
              </ButtonLink>
            </div>
          </div>
        </Card>
      </section>

      <section id="get-started" className="border-t border-white/10 bg-gradient-to-b from-[#04182C] to-[#020B15] px-6 py-24 text-center lg:px-8">
        <div className="mx-auto max-w-3xl">
          <Badge tone="cyan">Dallas–Fort Worth Charter Cohort</Badge>
          <h2 className="mt-4 font-display text-3xl font-extrabold text-white sm:text-4xl">
            Your next opportunity starts with a connection.
          </h2>
          <p className="mt-4 text-sm leading-relaxed text-slate-300 sm:text-base">
            Membership starts at ${MEMBERSHIP_LEVELS[0].monthly} per month or ${MEMBERSHIP_LEVELS[0].annual} per year. Compare plans to see what fits your business.
          </p>
          <div className="mt-8 flex flex-col items-center justify-center gap-4 sm:flex-row">
            <ButtonLink href="/join" size="lg">
              Join the Alliance
            </ButtonLink>
            <ButtonLink href="/membership" variant="outline" size="lg">
              Explore Membership
            </ButtonLink>
          </div>
        </div>
      </section>
    </div>
  );
}
