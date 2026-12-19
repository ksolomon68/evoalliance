import Link from "next/link";
import { requireMember } from "@/lib/auth/session";
import { safeQuery } from "@/lib/db/mysql";
import { toggleSaveOpportunity } from "@/app/actions/opportunities";
import { saveSearch, deleteSavedSearch, reportOpportunity } from "@/app/actions/opportunity-marketplace";
import { toggleSearchAlerts } from "@/app/actions/alerts";
import { AlertsPanel } from "@/components/alerts/AlertsPanel";
import { MemberOpportunityForm } from "@/components/opportunities/MemberOpportunityForm";
import { OpportunityFilters } from "@/components/opportunities/OpportunityFilters";
import { OpportunityHandoffLinks } from "@/components/opportunities/OpportunityHandoffLinks";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Field, Notice, SubmitButton, inputClass, Money } from "@/components/teams/ui";
import {
  categoryLabel,
  evogovconSearchUrl,
  evogovconUrl,
  normalizeCategory,
  normalizeSource,
} from "@/lib/ecosystem/evogovcon";
import { parseStringArrayJson } from "@/lib/services/matchmaking";
import { resolveCapabilities } from "@/lib/services/capabilities";
import { loadTaxonomy } from "@/lib/teams/data";
import { formatInZone, daysUntil, nowMs } from "@/lib/time";
import { matchesSearch, parseSearchQuery, SEARCH_KEYS } from "@/lib/services/opportunity-search";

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
  estimated_value: string | null;
  currency: string | null;
  deadline_at: Date | null;
  deadline_tz: string | null;
  teaming_policy: "open" | "invite_only" | "no_teaming" | null;
  listing_kind: string | null;
  closed_at: Date | null;
  amended_at: Date | null;
  amendment_note: string | null;
  issuer: string | null;
};

type SP = {
  category?: string; source?: string; saved?: string; team?: string; q?: string; capability?: string;
  location?: string; minValue?: string; dueWithin?: string; fit?: string; notice?: string; error?: string;
};

export default async function PortalOpportunitiesPage({ searchParams }: { searchParams: Promise<SP> }) {
  const member = await requireMember();
  const sp = await searchParams;
  const source = normalizeSource(sp.source);
  const category = normalizeCategory(sp.category);
  const savedOnly = sp.saved === "1";
  const taxonomy = await loadTaxonomy();

  const [{ rows: opps }, { rows: savedRows }, { rows: myProfileRows }, { rows: myCaps }, { rows: savedSearches }, { rows: recruiting }] = await Promise.all([
    safeQuery<OpportunityRow>(
      `SELECT opp.id, opp.member_id, opp.title, opp.category, opp.source_type, opp.summary,
              opp.location, opp.expires_at, opp.external_url, opp.naics_codes_json, opp.capabilities_needed_json, m.business_name,
              d.estimated_value, d.currency, d.deadline_at, d.deadline_tz, d.teaming_policy, d.listing_kind, d.closed_at,
              d.amended_at, d.amendment_note, d.issuer
       FROM opportunities opp
       LEFT JOIN members m ON m.id = opp.member_id
       LEFT JOIN opportunity_details d ON d.opportunity_id = opp.id
       WHERE opp.org_id = ? AND opp.status = 'approved'
         AND (opp.expires_at IS NULL OR opp.expires_at >= NOW())
         AND d.closed_at IS NULL AND (d.deadline_at IS NULL OR d.deadline_at >= NOW())
       ORDER BY COALESCE(d.deadline_at, opp.expires_at) IS NULL, COALESCE(d.deadline_at, opp.expires_at), opp.created_at DESC`,
      [member.orgId]
    ),
    safeQuery<{ opportunity_id: string }>("SELECT opportunity_id FROM saved_opportunities WHERE member_id = ? AND org_id = ?", [member.id, member.orgId]),
    safeQuery<{ naics_codes_json: unknown; certifications_json: unknown }>("SELECT naics_codes_json, certifications_json FROM business_profiles WHERE member_id = ?", [member.id]),
    safeQuery<{ capability_id: string }>("SELECT capability_id FROM business_capabilities WHERE member_id = ?", [member.id]),
    safeQuery<{ id: string; label: string; query_json: unknown; alerts_opt_in: number }>("SELECT id, label, query_json, alerts_opt_in FROM saved_searches WHERE member_id = ? ORDER BY created_at DESC", [member.id]),
    safeQuery<{ opportunity_id: string; n: number }>(
      `SELECT opportunity_id, COUNT(*) AS n FROM team_pursuits
       WHERE org_id = ? AND opportunity_id IS NOT NULL AND recruitment_open = 1 AND visibility <> 'private'
         AND status IN ('draft','recruiting','qualification_review','active_pursuit','proposal_development')
       GROUP BY opportunity_id`,
      [member.orgId]
    ),
  ]);

  const myNaics = parseStringArrayJson(myProfileRows[0]?.naics_codes_json);
  const mySearch = evogovconSearchUrl(
    { naicsCodes: myNaics, certifications: parseStringArrayJson(myProfileRows[0]?.certifications_json), state: member.marketRegion.match(/,\s*([A-Z]{2})\b/)?.[1] ?? null },
    "portal_opportunities_personal_search"
  );
  const mine = new Set(myCaps.map((c) => c.capability_id));
  const recruitingMap = new Map(recruiting.map((r) => [r.opportunity_id, Number(r.n)]));
  const labelOf = (id: string) => taxonomy.find((t) => t.id === id)?.label ?? id;

  const savedSet = new Set(savedRows.map((s) => s.opportunity_id));
  const enriched = opps.map((o) => {
    const needed = resolveCapabilities(parseStringArrayJson(o.capabilities_needed_json), taxonomy).ids;
    const have = needed.filter((id) => mine.has(id));
    return { o, needed, have, missing: needed.filter((id) => !mine.has(id)) };
  });
  const searchQuery = parseSearchQuery({ ...sp, source: source ?? undefined, category: category ?? undefined, saved: savedOnly ? "1" : undefined });
  const searchCtx = { myCapabilityIds: [...mine], savedIds: savedSet, now: new Date(nowMs()) };
  const filtered = enriched.filter(({ o, needed }) =>
    matchesSearch(
      {
        id: o.id, title: o.title, summary: o.summary, issuer: o.issuer, sourceType: o.source_type, category: o.category,
        location: o.location, estimatedValue: o.estimated_value === null ? null : Number(o.estimated_value),
        deadline: o.deadline_at ? new Date(o.deadline_at) : o.expires_at ? new Date(o.expires_at) : null, capabilityIds: needed,
      },
      searchQuery,
      searchCtx
    )
  );

  const teamFocus = sp.team ? enriched.find((e) => e.o.id === sp.team) ?? null : null;
  const currentQuery: Record<string, string> = {};
  for (const k of SEARCH_KEYS) {
    const v = sp[k];
    if (v) currentQuery[k] = v;
  }

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-display text-2xl font-bold text-white">Business Opportunity Center</h1>
          <p className="mt-1 text-sm text-slate-300">
            See how each opportunity fits your capabilities, then build a team for it or join one that is recruiting.
          </p>
        </div>
        <div className="flex flex-col items-start gap-1 sm:items-end">
          <a href={mySearch.href} target="_blank" rel="noopener noreferrer" className="inline-flex items-center rounded-lg border border-[#22C8E5]/50 px-4 py-2 text-xs font-semibold text-white hover:border-[#22C8E5]">
            {mySearch.personalized ? "Search EVOGOVCON for Your NAICS Codes ↗" : "Search Solicitations on EVOGOVCON ↗"}
          </a>
          {myNaics.length === 0 && <Link href="/portal/profile" className="text-[11px] text-slate-400 hover:text-[#22C8E5]">Add NAICS codes to your profile to personalize this search</Link>}
        </div>
      </div>
      <Notice notice={sp.notice} error={sp.error} />
      <AlertsPanel memberId={member.id} returnTo="/portal/opportunities#alerts" />

      {teamFocus && (
        <Card id="teaming" className="border-[#22C8E5]/40">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <Badge tone="teal">Your fit</Badge>
              <h2 className="mt-2 font-display text-lg font-bold text-white">{teamFocus.o.title}</h2>
            </div>
            <Link href="/portal/opportunities" className="text-xs font-semibold text-slate-400 hover:text-white">Close ✕</Link>
          </div>
          <FitLine needed={teamFocus.needed} have={teamFocus.have} missing={teamFocus.missing} labelOf={labelOf} />
          <TeamButtons o={teamFocus.o} recruitingCount={recruitingMap.get(teamFocus.o.id) ?? 0} />
        </Card>
      )}

      <Card>
        <form method="get" className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6" aria-label="Filter opportunities">
          <Field label="Keyword" htmlFor="f-q" className="lg:col-span-2"><input id="f-q" name="q" defaultValue={sp.q ?? ""} className={inputClass} /></Field>
          <Field label="Capability needed" htmlFor="f-cap">
            <select id="f-cap" name="capability" defaultValue={sp.capability ?? ""} className={inputClass}>
              <option value="">Any</option>
              {taxonomy.filter((t) => !t.isCustom).map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
            </select>
          </Field>
          <Field label="Location" htmlFor="f-loc"><input id="f-loc" name="location" defaultValue={sp.location ?? ""} className={inputClass} /></Field>
          <Field label="Minimum value (USD)" htmlFor="f-min"><input id="f-min" name="minValue" inputMode="numeric" defaultValue={sp.minValue ?? ""} className={inputClass} /></Field>
          <Field label="Due within" htmlFor="f-due">
            <select id="f-due" name="dueWithin" defaultValue={sp.dueWithin ?? ""} className={inputClass}>
              <option value="">Any time</option><option value="7">7 days</option><option value="14">14 days</option><option value="30">30 days</option><option value="90">90 days</option>
            </select>
          </Field>
          {category && <input type="hidden" name="category" value={category} />}
          {source && <input type="hidden" name="source" value={source} />}
          <label className="flex items-center gap-2 text-xs text-slate-200"><input type="checkbox" name="fit" value="1" defaultChecked={sp.fit === "1"} className="h-4 w-4 accent-[#22C8E5]" /> Only ones I partly cover</label>
          <label className="flex items-center gap-2 text-xs text-slate-200"><input type="checkbox" name="saved" value="1" defaultChecked={savedOnly} className="h-4 w-4 accent-[#22C8E5]" /> Saved only</label>
          <div className="flex items-end gap-2"><button type="submit" className="rounded-lg bg-[#22C8E5] px-4 py-2 text-sm font-bold text-[#031120]">Apply</button><Link href="/portal/opportunities" className="px-2 py-2 text-xs text-slate-400 hover:text-white">Reset</Link></div>
        </form>
        <div className="mt-3"><OpportunityFilters basePath="/portal/opportunities" source={source} category={category} extraParams={{ saved: savedOnly ? "1" : undefined }} /></div>
        <details className="mt-3">
          <summary className="cursor-pointer text-xs font-semibold text-[#22C8E5]">Save this search{savedSearches.length ? ` · ${savedSearches.length} saved` : ""}</summary>
          <form action={saveSearch} className="mt-2 flex flex-wrap items-end gap-2">
            {Object.entries(currentQuery).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
            <Field label="Name" htmlFor="ss-label"><input id="ss-label" name="label" maxLength={160} className={inputClass} /></Field>
            <label className="flex items-center gap-2 text-xs text-slate-200"><input type="checkbox" name="alerts" className="h-4 w-4 accent-[#22C8E5]" /> Alert me about new matches</label>
            <SubmitButton size="sm">Save search</SubmitButton>
          </form>
          {savedSearches.length > 0 && (
            <ul className="mt-2 flex flex-col gap-1 text-xs">
              {savedSearches.map((s) => {
                let qs = "";
                try { qs = new URLSearchParams(typeof s.query_json === "string" ? JSON.parse(s.query_json) : (s.query_json as Record<string, string>)).toString(); } catch { qs = ""; }
                return (
                  <li key={s.id} className="flex items-center gap-2">
                    <Link className="text-[#22C8E5] underline" href={`/portal/opportunities?${qs}`}>{s.label}</Link>
                    <form action={toggleSearchAlerts}>
                      <input type="hidden" name="searchId" value={s.id} />
                      <input type="hidden" name="on" value={s.alerts_opt_in ? "0" : "1"} />
                      <SubmitButton size="sm" variant="outline">{s.alerts_opt_in ? "Alerts on · turn off" : "Turn on alerts"}</SubmitButton>
                    </form>
                    <form action={deleteSavedSearch}><input type="hidden" name="searchId" value={s.id} /><SubmitButton size="sm" variant="outline">Remove</SubmitButton></form>
                  </li>
                );
              })}
            </ul>
          )}
        </details>
      </Card>

      <p className="text-xs text-slate-400" role="status">{filtered.length} open opportunit{filtered.length === 1 ? "y" : "ies"}. Closed and past-deadline listings are hidden.</p>

      <div className="grid gap-5 md:grid-cols-2">
        {filtered.map(({ o: opp, needed, have, missing }) => {
          const isSaved = savedSet.has(opp.id);
          const d = daysUntil(opp.deadline_at ?? opp.expires_at);
          return (
            <Card key={opp.id} className="flex flex-col justify-between">
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Badge tone="cyan">{categoryLabel(opp.category).toUpperCase()}</Badge>
                  {opp.source_type === "evogovcon" ? <Badge tone="teal">via EVOGOVCON</Badge> : <Badge tone="muted">{opp.source_type === "member" ? "Member Submitted" : `Source: ${opp.source_type.toUpperCase()}`}</Badge>}
                </div>
                <h2 className="mt-3 font-display text-lg font-bold text-white">{opp.title}</h2>
                {opp.amended_at && <p className="mt-1 text-[11px] font-semibold text-amber-300">Amended {formatInZone(opp.amended_at, opp.deadline_tz)}{opp.amendment_note ? `: ${opp.amendment_note}` : ""}</p>}
                <p className="mt-2 text-xs leading-relaxed text-slate-300">{opp.summary}</p>
                <dl className="mt-3 grid grid-cols-2 gap-2 text-[11px]">
                  <div><dt className="text-slate-500">Estimated value</dt><dd className="text-slate-200"><Money amount={opp.estimated_value} currency={opp.currency} /></dd></div>
                  <div><dt className="text-slate-500">Deadline</dt><dd className={d !== null && d <= 7 ? "text-amber-300" : "text-slate-200"}>{opp.deadline_at ? formatInZone(opp.deadline_at, opp.deadline_tz) : opp.expires_at ? formatInZone(opp.expires_at, "America/Chicago") : "Not stated"}{d !== null ? ` (${d} day${d === 1 ? "" : "s"})` : ""}</dd></div>
                  {opp.location && <div><dt className="text-slate-500">Location</dt><dd className="text-slate-200">{opp.location}</dd></div>}
                  <div><dt className="text-slate-500">Teaming</dt><dd className="text-slate-200">{opp.teaming_policy === "no_teaming" ? "Not allowed" : opp.teaming_policy === "invite_only" ? "Invitation only" : "Open"}</dd></div>
                </dl>
                <FitLine needed={needed} have={have} missing={missing} labelOf={labelOf} />
              </div>
              <div className="mt-4 flex flex-col gap-3 border-t border-white/10 pt-3">
                <TeamButtons o={opp} recruitingCount={recruitingMap.get(opp.id) ?? 0} />
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
                  <div>{opp.business_name ?? (opp.source_type === "evogovcon" ? "Sourced from EVOGOVCON" : "EVOALLIANCE Curated")}</div>
                  <form action={toggleSaveOpportunity.bind(null, opp.id)}><Button type="submit" size="sm" variant="ghost">{isSaved ? "★ Saved" : "☆ Save"}</Button></form>
                </div>
                <OpportunityHandoffLinks opportunityId={opp.id} sourceType={opp.source_type} externalUrl={opp.external_url} placement="portal_opportunities_card" />
                <details>
                  <summary className="cursor-pointer text-[11px] text-slate-500 hover:text-slate-300">Report this listing</summary>
                  <form action={reportOpportunity} className="mt-2 flex flex-wrap items-end gap-2">
                    <input type="hidden" name="opportunityId" value={opp.id} />
                    <Field label="Reason" htmlFor={`rep-${opp.id}`}>
                      <select id={`rep-${opp.id}`} name="reason" className={inputClass}>
                        <option value="expired">Expired or closed</option><option value="duplicate">Duplicate</option><option value="inaccurate">Inaccurate</option><option value="inappropriate">Inappropriate</option><option value="other">Other</option>
                      </select>
                    </Field>
                    <Field label="Note" htmlFor={`repn-${opp.id}`}><input id={`repn-${opp.id}`} name="note" className={inputClass} /></Field>
                    <SubmitButton size="sm" variant="outline">Send</SubmitButton>
                  </form>
                </details>
              </div>
            </Card>
          );
        })}
        {filtered.length === 0 && (
          <Card className="col-span-full border-dashed border-white/20 py-10 text-center text-xs text-slate-300">
            No open opportunities match these filters. Adjust the filters, submit an opportunity below, or{" "}
            <a href={evogovconUrl("portal_opportunities_empty")} target="_blank" rel="noopener noreferrer" className="font-semibold text-[#22C8E5] hover:underline">search live solicitations on EVOGOVCON ↗</a>.
          </Card>
        )}
      </div>

      <MemberOpportunityForm />
    </div>
  );
}

function FitLine({ needed, have, missing, labelOf }: { needed: string[]; have: string[]; missing: string[]; labelOf: (id: string) => string }) {
  if (needed.length === 0) return <p className="mt-3 text-[11px] text-slate-500">No capabilities listed, so fit cannot be assessed.</p>;
  return (
    <div className="mt-3 text-[11px]">
      <p className={have.length ? "text-emerald-300" : "text-slate-400"}>You cover {have.length} of {needed.length}{have.length ? `: ${have.map(labelOf).join(", ")}` : ""}</p>
      {missing.length > 0 && <p className="text-amber-300">Gaps: {missing.map(labelOf).join(", ")}</p>}
    </div>
  );
}

function TeamButtons({ o, recruitingCount }: { o: OpportunityRow; recruitingCount: number }) {
  if (o.teaming_policy === "no_teaming") return <p className="text-[11px] text-slate-400">This buyer does not allow teaming.</p>;
  return (
    <div className="flex flex-wrap gap-2">
      <Link href={`/portal/teams/new?opportunity=${o.id}`} className="rounded-lg bg-[#22C8E5] px-3 py-1.5 text-xs font-bold text-[#031120] focus:outline-none focus:ring-2 focus:ring-white">Build a Team for this</Link>
      {recruitingCount > 0 && (
        <Link href={`/portal/teams?view=join&opportunity=${o.id}`} className="rounded-lg border border-white/25 px-3 py-1.5 text-xs font-semibold text-white">{recruitingCount} team(s) recruiting</Link>
      )}
    </div>
  );
}
