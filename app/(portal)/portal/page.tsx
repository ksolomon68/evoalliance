import Link from "next/link";
import { requireMember } from "@/lib/auth/session";
import { safeQuery, safeQueryOne } from "@/lib/db/mysql";
import {
  computeStrategicMatches,
  parseStringArrayJson,
  type MatchCandidateInput,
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

function rowToCandidate(
  m: {
    id: string;
    business_name: string;
    category: string | null;
    market_region?: string | null;
  },
  bp?: BusinessProfileRow | null
): MatchCandidateInput {
  return {
    memberId: m.id,
    businessName: m.business_name,
    industry: bp?.industry ?? m.category ?? null,
    marketRegion: m.market_region ?? "Dallas-Fort Worth, TX",
    headline: bp?.headline ?? null,
    coreCapabilities: parseStringArrayJson(bp?.core_capabilities_json),
    productsServices: parseStringArrayJson(bp?.products_services_json),
    partnershipInterests: parseStringArrayJson(bp?.partnership_interests_json),
    businessChallenges: parseStringArrayJson(bp?.business_challenges_json),
    technologyNeeds: parseStringArrayJson(bp?.technology_needs_json),
    naicsCodes: parseStringArrayJson(bp?.naics_codes_json),
    certifications: parseStringArrayJson(bp?.certifications_json),
    govconExperience: bp?.govcon_experience ?? "none",
    serviceAreas: parseStringArrayJson(bp?.service_areas_json),
    openToIntroductions:
      bp?.open_to_introductions === undefined ? true : Boolean(bp.open_to_introductions),
    visibilityLevel: bp?.visibility_level ?? "members_only",
  };
}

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
    { rows: pendingRequests },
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
    }>(
      `SELECT id, title, category, source_type, location
       FROM opportunities
       WHERE org_id = ? AND status = 'approved'
         AND (expires_at IS NULL OR expires_at >= NOW())
       ORDER BY created_at DESC
       LIMIT 4`,
      [member.orgId]
    ),
    safeQuery<{ id: string }>(
      "SELECT id FROM saved_opportunities WHERE member_id = ? AND org_id = ?",
      [member.id, member.orgId]
    ),
    safeQuery<{ id: string; title: string; starts_at: string | Date; location: string | null }>(
      `SELECT id, title, starts_at, location
       FROM events
       WHERE org_id = ? AND starts_at >= NOW()
       ORDER BY starts_at ASC
       LIMIT 3`,
      [member.orgId]
    ),
    safeQuery<{ id: string }>(
      "SELECT id FROM business_connections WHERE recipient_member_id = ? AND org_id = ? AND status = 'pending'",
      [member.id, member.orgId]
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
  const sourceCandidate = rowToCandidate(
    {
      id: member.id,
      business_name: member.businessName,
      category: member.category,
      market_region: member.marketRegion,
    },
    myProfile
  );
  const candidatePool = peerMembers.map((pm) =>
    rowToCandidate(pm, profileMap.get(pm.id))
  );
  const topMatches = computeStrategicMatches(sourceCandidate, candidatePool).slice(0, 3);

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
            Your business network, opportunities and profile
          </p>
        </div>

        <div className="flex flex-wrap gap-3">
          <ButtonLink href="/portal/profile" variant="outline" size="sm">
            Edit profile
          </ButtonLink>
          <ButtonLink href="/portal/bolt" size="sm">
            Ask Bolt
          </ButtonLink>
        </div>
      </div>

      <RecommendedAction member={member} />

      {/* Actionable Profile Completeness & Next Actions */}
      <div className="grid gap-6 xl:grid-cols-12">
        <Card className="xl:col-span-5">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-bold text-white">
              Profile readiness
            </h2>
            <span className="font-mono text-sm font-bold text-cyan-bright">
              {completeness.score}%
            </span>
          </div>
          <div className="mt-3">
            <ProgressBar label="Business profile completeness" value={completeness.score} max={100} />
          </div>
          {completeness.missingActions.length > 0 ? (
            <div className="mt-4">
              <div className="text-label font-bold uppercase tracking-wider text-slate-400">
                Improve your matches
              </div>
              <ul className="mt-2 flex flex-col gap-1.5 text-sm text-slate-200">
                {completeness.missingActions.slice(0, 3).map((act) => (
                  <li key={act} className="flex items-start gap-2">
                    <span className="text-cyan-bright">→</span>
                    <span>{act}</span>
                  </li>
                ))}
              </ul>
              <Link
                href="/portal/profile"
                className="mt-3 inline-block text-sm font-semibold text-cyan-bright hover:underline"
              >
                Update profile →
              </Link>
            </div>
          ) : (
            <p className="mt-3 text-sm text-emerald-300">
              Your Business Intelligence Profile is fully populated for matchmaking and opportunity routing.
            </p>
          )}
        </Card>

        {/* Live Telemetry Summary */}
        <div className="grid gap-4 sm:grid-cols-3 xl:col-span-7">
          <Card className="flex flex-col justify-between !p-5">
            <div>
              <div className="text-label font-bold uppercase tracking-wider text-slate-400">
                Connection Requests
              </div>
              <div className="mt-2 font-display text-3xl font-bold text-white">
                {pendingRequests.length}
              </div>
              <div className="mt-1 text-sm text-slate-400">{pendingRequests.length ? "Awaiting your response" : "All caught up"}</div>
            </div>
            <Link
              href="/portal/connections"
              className="mt-4 text-sm font-semibold text-cyan-bright hover:underline"
            >
              View connections →
            </Link>
          </Card>

          <Card className="flex flex-col justify-between !p-5">
            <div>
              <div className="text-label font-bold uppercase tracking-wider text-slate-400">
                Strategic Referrals
              </div>
              <div className="mt-2 font-display text-3xl font-bold text-white">
                {referralsIn.length}
              </div>
              <div className="mt-1 text-sm text-slate-400">{referralsIn.length ? "Referrals received" : "No referrals received yet"}</div>
            </div>
            <Link
              href="/portal/referrals"
              className="mt-4 text-sm font-semibold text-cyan-bright hover:underline"
            >
              View referrals →
            </Link>
          </Card>

          <Card className="flex flex-col justify-between !p-5">
            <div>
              <div className="text-label font-bold uppercase tracking-wider text-slate-400">
                Saved Opportunities
              </div>
              <div className="mt-2 font-display text-3xl font-bold text-white">
                {savedOpps.length}
              </div>
              <div className="mt-1 text-sm text-slate-400">{savedOpps.length ? "Bookmarked for action" : "Save listings to revisit them here"}</div>
            </div>
            <Link
              href="/portal/opportunities"
              className="mt-4 text-sm font-semibold text-cyan-bright hover:underline"
            >
              Find opportunities →
            </Link>
          </Card>
        </div>
      </div>

      {/* Primary Two-Column Grid: Recommended Business Connections + Opportunities */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Matchmaking */}
        <Card>
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-lg font-bold text-white">
                Recommended Business Connections
              </h2>
              <p className="text-sm text-slate-400">
                Explainable compatibility based on capabilities, NAICS, and partnership goals.
              </p>
            </div>
            <Link
              href="/portal/connections"
              className="text-sm font-semibold text-cyan-bright hover:underline"
            >
              View All →
            </Link>
          </div>

          <div className="mt-5 flex flex-col gap-3.5">
            {topMatches.map((m) => (
              <div
                key={m.candidate.memberId}
                className="rounded-xl border border-white/10 bg-obsidian/70 p-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="font-semibold text-white">
                    {m.candidate.businessName}
                  </div>
                  <Badge tone="cyan">{m.priorityTier}</Badge>
                </div>
                {m.candidate.headline && (
                  <p className="mt-1 text-sm text-slate-300">{m.candidate.headline}</p>
                )}
                <ul className="mt-2.5 flex flex-col gap-1 text-label text-[#56DAF0]">
                  {m.explanations.map((ex, idx) => (
                    <li key={idx}>✓ {ex.reason}</li>
                  ))}
                </ul>
              </div>
            ))}
            {topMatches.length === 0 && (
              <div className="rounded-xl border border-dashed border-white/15 p-5 text-sm text-slate-300">
                Add Core Capabilities, NAICS codes, and Partnership Interests in your{" "}
                <Link href="/portal/profile" className="font-semibold text-cyan-bright underline">
                  Intelligent Business Profile
                </Link>{" "}
                to surface explainable peer matches as Alliance members onboard.
              </div>
            )}
          </div>
        </Card>

        {/* Opportunities */}
        <Card>
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-lg font-bold text-white">
                Relevant Business &amp; GovCon Opportunities
              </h2>
              <p className="text-sm text-slate-400">
                Active RFPs, subcontracting, partnerships, and curated EVOGOVCON alerts.
              </p>
            </div>
            <Link
              href="/portal/opportunities"
              className="text-sm font-semibold text-cyan-bright hover:underline"
            >
              Opportunity Center →
            </Link>
          </div>

          <div className="mt-5 flex flex-col gap-3.5">
            {activeOpps.map((opp) => (
              <div
                key={opp.id}
                className="rounded-xl border border-white/10 bg-obsidian/70 p-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <Badge tone="cyan">
                    {opp.category.replace(/_/g, " ").toUpperCase()}
                  </Badge>
                  <span className="text-label text-slate-400">
                    Source: {opp.source_type.toUpperCase()}
                  </span>
                </div>
                <div className="mt-2 text-sm font-semibold text-white">{opp.title}</div>
                {opp.location && (
                  <div className="mt-1 text-sm text-slate-400">{opp.location}</div>
                )}
              </div>
            ))}
            {activeOpps.length === 0 && (
              <div className="rounded-xl border border-dashed border-white/15 p-5 text-sm text-slate-300">
                No active opportunities published yet. Post a partnership, RFP, or subcontracting opportunity in the{" "}
                <Link
                  href="/portal/opportunities"
                  className="font-semibold text-cyan-bright underline"
                >
                  Opportunity Center
                </Link>{" "}
                or explore federal/state solicitations on{" "}
                <a
                  href={evogovconUrl("portal_home")}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-cyan-bright underline"
                >
                  EVOGOVCON
                </a>
                .
              </div>
            )}
          </div>
        </Card>
      </div>

      {/* Bottom Strip: Events + Readiness + Retained Governance/Vault Links */}
      <div className="grid gap-6 lg:grid-cols-3">
        <Card>
          <h3 className="font-display text-base font-bold text-white">
            Upcoming Alliance Events
          </h3>
          <div className="mt-3 flex flex-col gap-2.5">
            {upcomingEvents.map((ev) => (
              <div key={ev.id} className="text-sm">
                <div className="font-semibold text-white">{ev.title}</div>
                <div className="text-slate-400">
                  {new Date(ev.starts_at).toLocaleDateString()}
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
          <h3 className="font-display text-base font-bold text-white">
            Business &amp; AI Readiness
          </h3>
          <p className="mt-2 text-sm leading-relaxed text-slate-300">
            Benchmark your GovCon readiness, AI governance maturity, and operational bottlenecks — with connected pathways to EVOBRAND AI and EVOCORE.
          </p>
          <Link
            href="/portal/readiness"
            className="mt-4 inline-block text-sm font-semibold text-cyan-bright hover:underline"
          >
            Take Readiness Diagnostics →
          </Link>
        </Card>

        <Card>
          <h3 className="font-display text-base font-bold text-white">
            Alliance Vault &amp; Councils
          </h3>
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
  );
}
