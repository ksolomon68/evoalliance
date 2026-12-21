import Link from "next/link";
import { requireMember } from "@/lib/auth/session";
import { safeQuery, safeQueryOne } from "@/lib/db/mysql";
import {
  computeStrategicMatches,
  memberToMatchCandidate,
} from "@/lib/services/matchmaking";
import { evaluateProfileCompleteness } from "@/lib/services/profile-completeness";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { ButtonLink } from "@/components/ui/Button";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { StatusBadge } from "@/components/members/StatusBadge";
import type { BusinessProfileRow } from "@/lib/types/database.types";
import { evogovconUrl } from "@/lib/ecosystem/evogovcon";
import { RecommendedAction } from "@/components/dashboard/RecommendedAction";
import { formatInZone } from "@/lib/time";

const openListings = `FROM opportunities o
  LEFT JOIN opportunity_details d ON d.opportunity_id = o.id
  WHERE o.org_id = ? AND o.status = 'approved'
    AND (o.expires_at IS NULL OR o.expires_at >= NOW())
    AND d.closed_at IS NULL AND (d.deadline_at IS NULL OR d.deadline_at >= NOW())`;

export default async function BusinessIntelligenceHubPage() {
  const member = await requireMember();

  const [
    { row: myListing },
    { row: myProfile },
    { rows: peerMembers },
    { rows: peerProfiles },
    { rows: activeOpps },
    { rows: savedOpps },
    { rows: upcomingEvents },
    { rows: connections },
    { rows: referralsIn },
  ] = await Promise.all([
    safeQueryOne<{ description: string | null; website_url: string | null }>(
      "SELECT description, website_url FROM directory_listings WHERE member_id = ?",
      [member.id]
    ),
    safeQueryOne<BusinessProfileRow>(
      "SELECT * FROM business_profiles WHERE member_id = ?",
      [member.id]
    ),
    safeQuery<{
      id: string;
      business_name: string;
      category: string | null;
      market_region?: string | null;
    }>(
      "SELECT id, business_name, category, market_region FROM members WHERE org_id = ? AND status = 'active'",
      [member.orgId]
    ),
    safeQuery<BusinessProfileRow>(
      "SELECT * FROM business_profiles WHERE org_id = ?",
      [member.orgId]
    ),
    safeQuery<{
      id: string;
      title: string;
      category: string;
      source_type: string;
      location: string | null;
      deadline_at: Date | null;
      deadline_tz: string | null;
    }>(
      `SELECT o.id, o.title, o.category, o.source_type, o.location, d.deadline_at, d.deadline_tz
       ${openListings}
       ORDER BY o.created_at DESC LIMIT 4`,
      [member.orgId]
    ),
    safeQuery<{ id: string }>(
      `SELECT o.id ${openListings}
       AND EXISTS (SELECT 1 FROM saved_opportunities s
         WHERE s.opportunity_id = o.id AND s.member_id = ? AND s.org_id = o.org_id)`,
      [member.orgId, member.id]
    ),
    safeQuery<{ id: string; title: string; starts_at: string | Date; location: string | null }>(
      `SELECT id, title, starts_at, location
       FROM events
       WHERE org_id = ? AND starts_at >= NOW()
       ORDER BY starts_at ASC
       LIMIT 3`,
      [member.orgId]
    ),
    safeQuery<{ requester_member_id: string; recipient_member_id: string; status: string }>(
      `SELECT requester_member_id, recipient_member_id, status FROM business_connections
       WHERE org_id = ? AND (recipient_member_id = ? OR requester_member_id = ?)`,
      [member.orgId, member.id, member.id]
    ),
    safeQuery<{ id: string }>(
      "SELECT id FROM referrals WHERE to_member_id = ? AND org_id = ?",
      [member.id, member.orgId]
    ),
  ]);

  const completeness = evaluateProfileCompleteness({
    businessName: member.businessName,
    contactName: member.contactName,
    email: member.email,
    description: myListing?.description,
    websiteUrl: myListing?.website_url,
    industry: myProfile?.industry ?? member.category,
    businessSize: myProfile?.business_size,
    yearsInBusiness: myProfile?.years_in_business,
    serviceAreas: myProfile?.service_areas_json,
    coreCapabilities: myProfile?.core_capabilities_json,
    productsServices: myProfile?.products_services_json,
    targetCustomers: myProfile?.target_customers_json,
    partnershipInterests: myProfile?.partnership_interests_json,
    naicsCodes: myProfile?.naics_codes_json,
    certifications: myProfile?.certifications_json,
    aiReadinessLevel: myProfile?.ai_readiness_level,
  });

  const profileMap = new Map(peerProfiles.map((p) => [p.member_id, p]));
  const sourceCandidate = memberToMatchCandidate(
    {
      id: member.id,
      business_name: member.businessName,
      category: member.category,
      market_region: member.marketRegion,
    },
    myProfile
  );
  const candidatePool = peerMembers.map((pm) =>
    memberToMatchCandidate(pm, profileMap.get(pm.id))
  );
  const contacted = new Set(connections.flatMap(c => [c.requester_member_id, c.recipient_member_id]));
  const topMatches = computeStrategicMatches(sourceCandidate, candidatePool, contacted).slice(0, 3);
  const pending = connections.filter(c => c.recipient_member_id === member.id && c.status === "pending").length;
  const activity = [
    { label: "Connection requests", value: pending, hint: pending ? "Review requests" : "Find partners",
      href: pending ? "/portal/connections#requests" : "/portal/connections" },
    { label: "Referrals received", value: referralsIn.length, hint: referralsIn.length ? "Review referrals" : "Explore referrals", href: "/portal/referrals" },
    { label: "Open saved listings", value: savedOpps.length, hint: savedOpps.length ? "View saved listings" : "Browse listings",
      href: savedOpps.length ? "/portal/opportunities?saved=1" : "/portal/opportunities" },
    { label: "Profile readiness", value: completeness.score + "%", hint: "Review profile", href: "#profile-readiness" },
  ];

  return (
    <div className="flex flex-col gap-6 [overflow-wrap:anywhere]">
      {/* Executive Welcome & Command Bar */}
      <div className="flex flex-col justify-between gap-4 pb-2 lg:flex-row lg:items-center">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            {member.isFounding && <Badge tone="cyan">Founding Cohort</Badge>}
            <StatusBadge status={member.status} />
            <span className="text-sm text-slate-300">{member.marketRegion}</span>
          </div>
          <h1 className="mt-2 font-display text-2xl font-extrabold text-white sm:text-3xl">
            {member.businessName}
          </h1>
          <p className="mt-1 text-sm text-slate-300">
            Member overview
          </p>
        </div>

        <div className="flex flex-wrap gap-3">
          <ButtonLink href="/portal/profile" variant="outline" size="sm">
            Edit profile
          </ButtonLink>
          <ButtonLink href="/portal/bolt" variant="outline" size="sm">
            Ask Bolt
          </ButtonLink>
        </div>
      </div>

      <RecommendedAction member={member} />

      <nav aria-label="Business activity" className="grid grid-cols-2 gap-px overflow-hidden rounded-panel border border-card-border bg-white/10 xl:grid-cols-4">
        {activity.map(item => (
          <Link key={item.label} href={item.href}
            className="group flex flex-col gap-2 bg-obsidian p-4 transition-colors hover:bg-surface focus-visible:-outline-offset-4 sm:p-5">
            <span className="flex-1 text-sm font-medium text-slate-300">{item.label}</span>
            <strong className="font-display text-3xl tabular-nums">{item.value}</strong>
            <span className="text-label font-semibold text-cyan-bright group-hover:underline">{item.hint} →</span>
          </Link>
        ))}
      </nav>

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1.8fr)_minmax(0,1fr)]">
        <div className="grid min-w-0 gap-6">
          <Card>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-xl font-bold">Suggested partners</h2>
              <Link href="/portal/connections" className="text-sm font-semibold text-cyan-bright hover:underline">All connections →</Link>
            </div>
            <ul className="mt-3 divide-y divide-card-border">
              {topMatches.map(({ candidate, priorityTier, explanations }) => (
                <li key={candidate.memberId} className="flex gap-3 py-4 last:pb-0">
                  <span aria-hidden="true" className="hidden size-11 shrink-0 place-items-center rounded-full bg-cyan/10 font-display font-bold text-cyan-bright sm:grid">
                    {candidate.businessName.trim().split(/\s+/).slice(0, 2).map(word => word[0]).join("").toUpperCase()}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Link href={`/portal/connections#match-${candidate.memberId}`} className="font-semibold hover:text-cyan-bright hover:underline">
                        {candidate.businessName} ↗
                      </Link>
                      <Badge tone="cyan">{priorityTier}</Badge>
                    </div>
                    {candidate.headline && <p className="mt-1 text-sm text-slate-300">{candidate.headline}</p>}
                    {explanations.length > 0 && <p className="mt-2 text-sm text-cyan-bright">{explanations[0].reason}</p>}
                    {explanations.length > 1 && (
                      <details className="mt-2 text-sm text-slate-300">
                        <summary className="cursor-pointer py-1">More reasons for this match</summary>
                        <ul className="list-disc space-y-1 pl-5">{explanations.slice(1).map((ex, i) => <li key={i}>{ex.reason}</li>)}</ul>
                      </details>
                    )}
                  </div>
                </li>
              ))}
            </ul>
            {!topMatches.length && <p className="mt-4 text-sm text-slate-300">No new matches right now. Review your services and partnership goals in your <Link className="text-cyan-bright underline" href="/portal/profile">business profile</Link>.</p>}
          </Card>

          <Card>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-xl font-bold">Latest opportunities</h2>
              <Link className="text-sm font-semibold text-cyan-bright hover:underline" href="/portal/opportunities">Opportunity Center →</Link>
            </div>
            <ul className="mt-3 divide-y divide-card-border">
              {activeOpps.map(opp => (
                <li key={opp.id}>
                  <Link href={`/portal/opportunities#listing-${opp.id}`} className="group block py-4">
                    <span className="text-label font-semibold uppercase tracking-wide text-cyan-bright">{opp.category.replaceAll("_", " ")} · {opp.source_type}</span>
                    <span className="my-1 block font-semibold group-hover:underline">{opp.title} ↗</span>
                    <span className="text-sm text-slate-300">{[opp.location, opp.deadline_at && "Due " + formatInZone(opp.deadline_at, opp.deadline_tz)].filter(Boolean).join(" · ")}</span>
                  </Link>
                </li>
              ))}
            </ul>
            {!activeOpps.length && <p className="mt-4 text-sm text-slate-300">No open listings right now. <Link className="text-cyan-bright underline" href="/portal/opportunities#submit-listing">Post an opportunity</Link> or browse <a className="text-cyan-bright underline" href={evogovconUrl("portal_home")} target="_blank" rel="noopener noreferrer">EVOGOVCON ↗</a>.</p>}
          </Card>
        </div>

        <div className="grid min-w-0 gap-6">
          <Card id="profile-readiness" className="scroll-mt-6 target:border-cyan">
            <h2 className="mb-4 font-display text-lg font-bold">Business profile</h2>
            <ProgressBar label="Business profile completeness" value={completeness.score} max={100} />
            {completeness.missingActions.length ? (
              <ol className="my-4 list-decimal space-y-2 pl-5 text-sm text-slate-200 marker:text-cyan-bright">
                {completeness.missingActions.slice(0, 3).map(act => <li key={act}>{act}</li>)}
              </ol>
            ) : <p className="my-4 text-sm text-emerald-300">Your business profile is complete.</p>}
            <ButtonLink href="/portal/profile" variant="outline" size="sm">Update profile</ButtonLink>
          </Card>
          <Card>
            <h2 className="font-display text-base font-bold text-white">
              Upcoming Alliance Events
            </h2>
            <div className="mt-3 flex flex-col gap-2.5">
              {upcomingEvents.map((ev) => (
                <div key={ev.id} className="text-sm">
                  <div className="font-semibold text-white">{ev.title}</div>
                  <div className="text-slate-400">
                    {new Date(ev.starts_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
                    {ev.location ? ` · ${ev.location}` : ""}
                  </div>
                </div>
              ))}
              {upcomingEvents.length === 0 && (
                <p className="text-sm text-slate-400">
                  No upcoming events scheduled yet.
                </p>
              )}
            </div>
            <Link
              href="/portal/events"
              className="mt-4 inline-block text-sm font-semibold text-cyan-bright hover:underline"
            >
              Browse Events &amp; RSVPs →
            </Link>
          </Card>

          <Card>
            <h2 className="font-display text-base font-bold text-white">
              Business &amp; AI Readiness
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-300">
              Assess your readiness for government contracts, AI adoption and process improvements.
            </p>
            <Link
              href="/portal/readiness"
              className="mt-4 inline-block text-sm font-semibold text-cyan-bright hover:underline"
            >
              Review readiness →
            </Link>
          </Card>

          <Card>
            <h2 className="font-display text-base font-bold text-white">
              Alliance Vault &amp; Councils
            </h2>
            <div className="mt-3 flex flex-wrap gap-2 text-sm">
              <Link
                href="/portal/documents"
                className="rounded-lg border border-white/12 px-3 py-1.5 text-slate-200 hover:border-[#22C8E5]"
              >
                Document Vault
              </Link>
              <Link
                href="/portal/meetings"
                className="rounded-lg border border-white/12 px-3 py-1.5 text-slate-200 hover:border-[#22C8E5]"
              >
                Meetings
              </Link>
              <Link
                href="/portal/committees"
                className="rounded-lg border border-white/12 px-3 py-1.5 text-slate-200 hover:border-[#22C8E5]"
              >
                Committees
              </Link>
              <Link
                href="/portal/marketplace"
                className="rounded-lg border border-white/12 px-3 py-1.5 text-slate-200 hover:border-[#22C8E5]"
              >
                Member Deals &amp; Jobs
              </Link>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
