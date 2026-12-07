import Link from "next/link";
import { AllianceMap } from "@/components/marketing/AllianceMap";
import { safeQuery } from "@/lib/db/mysql";
import { DEFAULT_ORG_SLUG } from "@/lib/auth/constants";
import { ButtonLink } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { evogovconUrl } from "@/lib/ecosystem/evogovcon";

export const dynamic = "force-dynamic";

const MEMBER_QUESTIONS = [
  "Who should I connect with?",
  "What business opportunities are available to me?",
  "Who can help my business grow?",
  "What organizations need my capabilities?",
  "What strategic partnerships should I pursue?",
  "What resources can improve my business readiness?",
  "How can I leverage AI and technology to operate more effectively?",
];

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
      <section className="alliance-hero">
        <div className="hero-layout">
          <div className="hero-copy">
            <div className="hero-eyebrow"><span /> THE INTELLIGENT BUSINESS NETWORK</div>
            <h1>Where connections become <em>opportunities.</em></h1>
            <p>EVOALLIANCE connects entrepreneurs, executives, and strategic partners to the relationships, resources, and opportunities that move business forward.</p>
            <div className="hero-actions">
              <ButtonLink href="/join" size="lg">Join the Alliance <span aria-hidden="true">↗</span></ButtonLink>
              <Link href="/about" className="hero-secondary">Discover the difference <span aria-hidden="true">→</span></Link>
            </div>
            <div className="hero-location"><span className="location-symbol" aria-hidden="true">◎</span><div><strong>Rooted in Dallas–Fort Worth.</strong><span>Built for connections nationwide.</span></div></div>
          </div>
          <AllianceMap />
        </div>
        <div className="hero-foundation"><span>STRATEGIC RELATIONSHIPS. SHARED SUCCESS.</span><a href="#member-advantages">See what moves you forward <span aria-hidden="true">↓</span></a></div>
      </section>

      <nav className="ecosystem-strip" aria-label="Explore our ecosystem">
        <div className="ecosystem-strip-inner">
          <span className="ecosystem-label">PART OF<br /><strong>EVOBRAND ONE</strong></span>
          {ECOSYSTEM_PILLARS.map((item) => (
            <Link key={item.pillar} href={item.href} target={item.external ? "_blank" : undefined} rel={item.external ? "noopener noreferrer" : undefined}>
              <span>{item.pillar}</span><strong>{item.name}</strong><span aria-hidden="true">↗</span>
            </Link>
          ))}
        </div>
      </nav>

      {/* 2. Introduction to EVOALLIANCE & 3. Why EVOALLIANCE Is Different */}
      <section className="network-intro px-6 py-20 lg:px-8">
        <div className="mx-auto grid max-w-7xl gap-12 lg:grid-cols-12 lg:items-center">
          <div className="lg:col-span-6">
            <div className="text-xs font-bold uppercase tracking-widest text-[#22C8E5]">
              The Intelligent Business Network
            </div>
            <h2 className="mt-3 font-display text-3xl font-bold text-white sm:text-4xl">
              A network that works as hard as you do.
            </h2>
            <p className="mt-4 text-sm leading-relaxed text-slate-300">
              Traditional business organizations rely on static directories and casual mixers. EVOALLIANCE replaces passive networking with structured business intelligence, capability-driven introductions, curated opportunities, and direct pathways into government contracting, applied AI education, and operational automation.
            </p>
            <div className="mt-8 grid gap-4 sm:grid-cols-2">
              <Card className="!p-5">
                <div className="text-sm font-bold text-white">Purposeful Matchmaking</div>
                <p className="mt-1.5 text-xs text-slate-300">
                  Transparent, capability-based alignment across NAICS codes, industries, certifications, and partnership goals.
                </p>
              </Card>
              <Card className="!p-5">
                <div className="text-sm font-bold text-white">Actionable Command Center</div>
                <p className="mt-1.5 text-xs text-slate-300">
                  Every member receives a personalized Business Intelligence Hub focused on real introductions, opportunities, and readiness.
                </p>
              </Card>
            </div>
          </div>

          <div className="lg:col-span-6">
            <Card className="member-questions border-[#22C8E5]/25 bg-[#06213B]">
              <div className="text-xs font-bold uppercase tracking-wider text-[#22C8E5]">
                Questions EVOALLIANCE Helps Every Member Answer
              </div>
              <ul className="mt-5 flex flex-col gap-3">
                {MEMBER_QUESTIONS.map((q) => (
                  <li
                    key={q}
                    className="flex items-start gap-3 rounded-xl border border-white/10 bg-[#031120]/60 px-4 py-3 text-sm text-white"
                  >
                    <span className="font-mono text-xs font-bold text-[#22C8E5]">
                      ↗
                    </span>
                    <span>{q}</span>
                  </li>
                ))}
              </ul>
            </Card>
          </div>
        </div>
      </section>

      {/* 4. Member Advantages & 5. Intelligent Business Matchmaking & 6. Strategic Partnerships */}
      <section id="member-advantages" className="advantages-section border-y border-white/10 bg-[#04182C] px-6 py-20 lg:px-8">
        <div className="mx-auto max-w-7xl">
          <div className="max-w-3xl">
            <div className="text-xs font-bold uppercase tracking-widest text-[#22C8E5]">
              Member Advantages
            </div>
            <h2 className="mt-2 font-display text-3xl font-bold text-white">
              The right connection changes everything.
            </h2>
          </div>

          <div className="mt-10 grid gap-6 md:grid-cols-3">
            <Card>
              <Badge tone="cyan">Matchmaking</Badge>
              <h3 className="mt-4 font-display text-lg font-bold text-white">
                Explainable Business Matchmaking
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-slate-300">
                Understand exactly why every connection is recommended — complementary capabilities, shared industries, DFW or regional alignment, supplier needs, and certification synergy. Never arbitrary scores.
              </p>
            </Card>

            <Card>
              <Badge tone="cyan">Partnerships</Badge>
              <h3 className="mt-4 font-display text-lg font-bold text-white">
                Strategic Teaming &amp; Joint Ventures
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-slate-300">
                Form prime-subcontractor relationships, supplier agreements, co-delivery alliances, and tracked Strategic Referrals with verified decision-makers.
              </p>
            </Card>

            <Card>
              <Badge tone="cyan">Opportunities</Badge>
              <h3 className="mt-4 font-display text-lg font-bold text-white">
                Centralized Opportunity Center
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-slate-300">
                Discover and publish RFPs, RFQs, commercial contracts, subcontracting needs, workforce openings, and curated procurement pathways in a moderated environment.
              </p>
            </Card>
          </div>
        </div>
      </section>

      {/* 7. Featured Business Members & 8. Upcoming Alliance Events */}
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
                    Dallas–Fort Worth Founding Business Cohort Onboarding
                  </p>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
                    Help shape the network from the beginning. Build your public business profile and connect with the inaugural Dallas–Fort Worth member community.
                  </p>
                  <div className="mt-4">
                    <ButtonLink href="/join" size="sm" variant="outline">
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
                  Executive Programming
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

      {/* 9. GovCon Opportunities & 10. AI Education & Transformation */}
      <section className="border-y border-white/10 bg-[#003258]/40 px-6 py-20 lg:px-8">
        <div className="mx-auto grid max-w-7xl gap-8 lg:grid-cols-2">
          <Card className="border-[#22C8E5]/25">
            <Badge tone="cyan">COMPETE · EVOGOVCON</Badge>
            <h3 className="mt-4 font-display text-2xl font-bold text-white">
              Government Contracting &amp; Teaming Readiness
            </h3>
            <p className="mt-3 text-sm leading-relaxed text-slate-300">
              Position your business for municipal, state, and federal procurement. Build NAICS-aligned teaming partnerships inside EVOALLIANCE and connect seamlessly with EVOGOVCON for deep procurement intelligence and contract readiness.
            </p>
            <div className="mt-6">
              <a
                href={evogovconUrl("home")}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 text-sm font-semibold text-[#22C8E5] hover:underline"
              >
                Visit EVOGOVCON.com ↗
              </a>
            </div>
          </Card>

          <Card className="border-[#22C8E5]/25">
            <Badge tone="cyan">EVOLVE · EVOBRAND AI &amp; EXECUTE · EVOCORE</Badge>
            <h3 className="mt-4 font-display text-2xl font-bold text-white">
              AI Education, Governance &amp; Intelligent Execution
            </h3>
            <p className="mt-3 text-sm leading-relaxed text-slate-300">
              Move from AI curiosity to disciplined execution. Benchmark your organization&apos;s AI readiness, train leadership through EVOBRAND AI, and deploy custom AI agents and workflow automation with EVOCORE.
            </p>
            <div className="mt-6 flex flex-wrap gap-6">
              <a
                href="https://evobrandai.com/"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 text-sm font-semibold text-[#22C8E5] hover:underline"
              >
                Visit EVOBRANDAI.com ↗
              </a>
              <a
                href="https://evobrand.net/evocore/"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 text-sm font-semibold text-white hover:text-[#22C8E5]"
              >
                Explore EVOCORE ↗
              </a>
            </div>
          </Card>
        </div>
      </section>

      {/* 11. The EVOBRAND ONE Ecosystem & 12. Meet Bolt */}
      <section className="mx-auto max-w-7xl px-6 py-20 lg:px-8">
        <div className="text-center">
          <div className="text-xs font-bold uppercase tracking-widest text-[#22C8E5]">
            EVOBRAND ONE · The Intelligent Business Ecosystem
          </div>
          <h2 className="mt-2 font-display text-3xl font-bold text-white sm:text-4xl">
            One Ecosystem. Endless Possibilities.
          </h2>
          <p className="mx-auto mt-3 max-w-2xl text-sm text-slate-300">
            EVOALLIANCE operates as the relationship and collaboration engine connecting all four divisions of EVOBRAND ONE.
          </p>
        </div>

        <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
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
                Personalized Guidance Across Relationships, Procurement, AI &amp; Automation
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-200">
                Bolt is architected as EVOBRAND ONE&apos;s modular intelligence layer — assisting members with profile completion, explainable connection recommendations, opportunity discovery, readiness assessments, and cross-ecosystem growth roadmaps under strict member privacy and consent controls.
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

      {/* 13. Founding Membership Opportunities & Closing CTA */}
      <section className="border-t border-white/10 bg-gradient-to-b from-[#04182C] to-[#020B15] px-6 py-24 text-center lg:px-8">
        <div className="mx-auto max-w-3xl">
          <Badge tone="cyan">Dallas–Fort Worth Charter Cohort</Badge>
          <h2 className="mt-4 font-display text-3xl font-extrabold text-white sm:text-4xl">
            Your next opportunity starts with a connection.
          </h2>
          <p className="mt-4 text-sm leading-relaxed text-slate-300 sm:text-base">
            Join executives, growth-stage founders, government contractors, and enterprise leaders shaping the inaugural Dallas–Fort Worth cohort of EVOALLIANCE.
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
