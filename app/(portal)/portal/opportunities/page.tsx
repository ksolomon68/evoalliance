import Link from "next/link";
import { requireMember } from "@/lib/auth/session";
import { safeQuery } from "@/lib/db/mysql";
import { toggleSaveOpportunity } from "@/app/actions/opportunities";
import { requestBusinessConnection } from "@/app/actions/network";
import { MemberOpportunityForm } from "@/components/opportunities/MemberOpportunityForm";
import { OpportunityFilters } from "@/components/opportunities/OpportunityFilters";
import { OpportunityHandoffLinks } from "@/components/opportunities/OpportunityHandoffLinks";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import {
  categoryLabel,
  evogovconSearchUrl,
  evogovconUrl,
  normalizeCategory,
  normalizeSource,
  opportunityFilterHref,
} from "@/lib/ecosystem/evogovcon";
import {
  memberToMatchCandidate,
  parseStringArrayJson,
} from "@/lib/services/matchmaking";
import { findTeamingPartners } from "@/lib/services/teaming";
import type { BusinessProfileRow } from "@/lib/types/database.types";

type OpportunityRow = {
  id: string;
  member_id: string | null;
  title: string;
  category: string;
  source_type: string;
  summary: string;
  location: string | null;
  expires_at: string | Date | null;
  external_url: string | null;
  naics_codes_json: unknown;
  capabilities_needed_json: unknown;
  business_name: string | null;
};

export default async function PortalOpportunitiesPage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string; source?: string; saved?: string; team?: string }>;
}) {
  const member = await requireMember();
  const sp = await searchParams;
  const source = normalizeSource(sp.source);
  const category = normalizeCategory(sp.category);
  const savedOnly = sp.saved === "1";

  const [{ rows: opps }, { rows: savedRows }, { rows: myProfileRows }] = await Promise.all([
    safeQuery<OpportunityRow>(
      `SELECT opp.id, opp.member_id, opp.title, opp.category, opp.source_type, opp.summary,
              opp.location, opp.expires_at, opp.external_url,
              opp.naics_codes_json, opp.capabilities_needed_json, m.business_name
       FROM opportunities opp
       LEFT JOIN members m ON m.id = opp.member_id
       WHERE opp.org_id = ? AND opp.status = 'approved'
         AND (opp.expires_at IS NULL OR opp.expires_at >= NOW())
       ORDER BY opp.created_at DESC`,
      [member.orgId]
    ),
    safeQuery<{ opportunity_id: string }>(
      "SELECT opportunity_id FROM saved_opportunities WHERE member_id = ? AND org_id = ?",
      [member.id, member.orgId]
    ),
    safeQuery<{ naics_codes_json: unknown; certifications_json: unknown }>(
      "SELECT naics_codes_json, certifications_json FROM business_profiles WHERE member_id = ?",
      [member.id]
    ),
  ]);

  const myNaics = parseStringArrayJson(myProfileRows[0]?.naics_codes_json);
  const mySearch = evogovconSearchUrl(
    {
      naicsCodes: myNaics,
      certifications: parseStringArrayJson(myProfileRows[0]?.certifications_json),
      state: member.marketRegion.match(/,\s*([A-Z]{2})\b/)?.[1] ?? null,
    },
    "portal_opportunities_personal_search"
  );

  const savedSet = new Set(savedRows.map((s) => s.opportunity_id));
  const filtered = opps.filter((o) => {
    if (source && o.source_type !== source) return false;
    if (category && o.category !== category) return false;
    if (savedOnly && !savedSet.has(o.id)) return false;
    return true;
  });

  // Teaming-partner panel for one opportunity (?team=<id>)
  const teamOpp = sp.team ? opps.find((o) => o.id === sp.team) ?? null : null;
  let teamingMatches: ReturnType<typeof findTeamingPartners> = [];
  if (teamOpp) {
    const [{ rows: members }, { rows: profiles }] = await Promise.all([
      safeQuery<{
        id: string;
        business_name: string;
        category: string | null;
        market_region?: string | null;
      }>(
        "SELECT id, business_name, category, market_region FROM members WHERE org_id = ? AND status = 'active'",
        [member.orgId]
      ),
      safeQuery<BusinessProfileRow>("SELECT * FROM business_profiles WHERE org_id = ?", [
        member.orgId,
      ]),
    ]);
    const bpMap = new Map(profiles.map((p) => [p.member_id, p]));
    teamingMatches = findTeamingPartners(
      {
        naicsCodes: parseStringArrayJson(teamOpp.naics_codes_json),
        capabilitiesNeeded: parseStringArrayJson(teamOpp.capabilities_needed_json),
      },
      members.map((m) => memberToMatchCandidate(m, bpMap.get(m.id))),
      { excludeMemberIds: [member.id] }
    );
  }

  const filterParams = { saved: savedOnly ? "1" : undefined };
  const closeTeamHref = opportunityFilterHref("/portal/opportunities", {
    source,
    category,
    ...filterParams,
  });

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-display text-2xl font-bold text-white">
            Business Opportunity Center
          </h1>
          <p className="mt-1 text-sm text-slate-300">
            Track solicitations on EVOGOVCON. Build your team here. Every opportunity links to the Alliance members best placed to win it with you.
          </p>
        </div>
        <div className="flex flex-col items-start gap-1 sm:items-end">
          <a
            href={mySearch.href}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center rounded-lg border border-[#22C8E5]/50 px-4 py-2 text-xs font-semibold text-white hover:border-[#22C8E5]"
          >
            {mySearch.personalized
              ? "Search EVOGOVCON for Your NAICS Codes ↗"
              : "Search Solicitations on EVOGOVCON ↗"}
          </a>
          {mySearch.personalized && myNaics.length > 0 && (
            <span className="text-[11px] text-slate-400">
              Using {myNaics.slice(0, 4).join(", ")}
              {myNaics.length > 4 ? ` +${myNaics.length - 4} more` : ""}
            </span>
          )}
          {myNaics.length === 0 && (
            <Link
              href="/portal/profile"
              className="text-[11px] text-slate-400 hover:text-[#22C8E5]"
            >
              Add NAICS codes to your profile to personalize this search
            </Link>
          )}
        </div>
      </div>

      {/* Teaming partners for a selected opportunity */}
      {sp.team && (
        <Card id="teaming" className="scroll-mt-6 border-[#22C8E5]/40">
          {teamOpp ? (
            <>
              <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                <div>
                  <Badge tone="teal">Teaming Partners</Badge>
                  <h2 className="mt-2 font-display text-lg font-bold text-white">
                    {teamOpp.title}
                  </h2>
                  <p className="mt-1 text-xs text-slate-400">
                    Alliance members matched on NAICS codes, required capabilities, government contracting experience, and certifications. Only members open to introductions are shown.
                  </p>
                </div>
                <Link
                  href={closeTeamHref}
                  className="shrink-0 text-xs font-semibold text-slate-400 hover:text-white"
                >
                  Close ✕
                </Link>
              </div>

              <div className="mt-5 flex flex-col gap-3">
                {teamingMatches.map(({ candidate: c, reasons }) => (
                  <div
                    key={c.memberId}
                    className="flex flex-col gap-3 rounded-xl border border-white/10 bg-[#06213B]/60 p-4 lg:flex-row lg:items-center lg:justify-between"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-white">{c.businessName}</p>
                      {c.headline && (
                        <p className="mt-0.5 text-xs text-slate-400">{c.headline}</p>
                      )}
                      <ul className="mt-2 flex flex-col gap-1">
                        {reasons.map((r) => (
                          <li key={r} className="text-[11px] text-slate-300">
                            • {r}
                          </li>
                        ))}
                      </ul>
                    </div>
                    <form
                      action={requestBusinessConnection}
                      className="flex w-full gap-2 lg:w-auto lg:min-w-[22rem]"
                    >
                      <input type="hidden" name="recipientMemberId" value={c.memberId} />
                      <input type="hidden" name="connectionType" value="partnership" />
                      <input
                        type="hidden"
                        name="matchReasons"
                        value={JSON.stringify([`Teaming on: ${teamOpp.title}`, ...reasons])}
                      />
                      <input
                        name="introMessage"
                        defaultValue={`I'd like to explore teaming on "${teamOpp.title}".`}
                        className="min-w-0 flex-1 rounded-lg border border-card-border bg-obsidian px-3 py-1.5 text-xs text-white outline-none focus:border-[#22C8E5]"
                      />
                      <Button type="submit" size="sm">
                        Request Intro
                      </Button>
                    </form>
                  </div>
                ))}

                {teamingMatches.length === 0 && (
                  <p className="rounded-xl border border-dashed border-white/20 p-6 text-center text-xs text-slate-300">
                    No members match this opportunity&apos;s NAICS codes or capabilities yet. Browse{" "}
                    <Link href="/portal/connections" className="font-semibold text-[#22C8E5] hover:underline">
                      Strategic Matchmaking
                    </Link>{" "}
                    for partners aligned with your own profile.
                  </p>
                )}
              </div>
            </>
          ) : (
            <p className="text-xs text-slate-300">
              That opportunity isn&apos;t available here right now. It may have closed, or it may still be awaiting Alliance review.{" "}
              <Link href={closeTeamHref} className="font-semibold text-[#22C8E5] hover:underline">
                Back to all opportunities
              </Link>
            </p>
          )}
        </Card>
      )}

      <div className="flex flex-col gap-3">
        <OpportunityFilters
          basePath="/portal/opportunities"
          source={source}
          category={category}
          extraParams={filterParams}
        />
        <Link
          href={opportunityFilterHref("/portal/opportunities", {
            source,
            category,
            saved: savedOnly ? undefined : "1",
          })}
          className="self-start text-xs font-semibold text-slate-400 hover:text-white"
        >
          {savedOnly ? "★ Showing saved only · Show all" : "☆ Show saved only"}
        </Link>
      </div>

      {/* Active Opportunities */}
      <div className="grid gap-5 md:grid-cols-2">
        {filtered.map((opp) => {
          const isSaved = savedSet.has(opp.id);
          return (
            <Card key={opp.id} className="flex flex-col justify-between">
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Badge tone="cyan">{categoryLabel(opp.category).toUpperCase()}</Badge>
                  {opp.source_type === "evogovcon" ? (
                    <Badge tone="teal">via EVOGOVCON</Badge>
                  ) : (
                    <Badge tone="muted">
                      {opp.source_type === "member"
                        ? "Member Submitted"
                        : `Source: ${opp.source_type.toUpperCase()}`}
                    </Badge>
                  )}
                </div>
                <h2 className="mt-3 font-display text-lg font-bold text-white">
                  {opp.title}
                </h2>
                <p className="mt-2 text-xs leading-relaxed text-slate-300">
                  {opp.summary}
                </p>
              </div>

              <div className="mt-4 flex flex-col gap-3 border-t border-white/10 pt-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
                  <div>
                    {opp.business_name ??
                      (opp.source_type === "evogovcon" ? "Sourced from EVOGOVCON" : "EVOALLIANCE Curated")}
                    {opp.expires_at
                      ? ` · Closes ${new Date(opp.expires_at).toLocaleDateString()}`
                      : ""}
                  </div>
                  <form action={toggleSaveOpportunity.bind(null, opp.id)}>
                    <Button type="submit" size="sm" variant="ghost">
                      {isSaved ? "★ Saved" : "☆ Save"}
                    </Button>
                  </form>
                </div>
                <OpportunityHandoffLinks
                  opportunityId={opp.id}
                  sourceType={opp.source_type}
                  externalUrl={opp.external_url}
                  placement="portal_opportunities_card"
                />
              </div>
            </Card>
          );
        })}

        {filtered.length === 0 && (
          <Card className="col-span-full border-dashed border-white/20 py-10 text-center text-xs text-slate-300">
            No approved opportunities match the current filter. Submit an opportunity below to engage fellow Alliance members, or{" "}
            <a
              href={evogovconUrl("portal_opportunities_empty")}
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-[#22C8E5] hover:underline"
            >
              search live solicitations on EVOGOVCON ↗
            </a>
            .
          </Card>
        )}
      </div>

      <MemberOpportunityForm />
    </div>
  );
}
