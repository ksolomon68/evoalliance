import Link from "next/link";
import { query } from "@/lib/db/mysql";
import { loadPursuitCoverage, loadTaxonomy, loadPartnerCandidates, toGapRequirements } from "@/lib/teams/data";
import { rankPartners, isEligibleCandidate, DEFAULT_FACTOR_WEIGHTS, type PartnerScore } from "@/lib/services/team-matching";
import { setShortlist, requestIntroduction } from "@/app/actions/teams";
import { teamCan } from "@/lib/services/team-permissions";
import { Card } from "@/components/ui/Card";
import { Field, SubmitButton, inputClass, EmptyState, StatePill } from "@/components/teams/ui";
import type { WorkspaceCtx } from "./types";

export async function PartnersTab({ ctx }: { ctx: WorkspaceCtx }) {
  const p = ctx.pursuit;
  const canFind = teamCan(ctx.role, "find_partners");
  if (!canFind) {
    return <EmptyState title="Partner discovery is limited to team leads">Owners, administrators and proposal managers can search for partners.</EmptyState>;
  }
  const taxonomy = await loadTaxonomy();
  const [cov, candidates, shortlist, dismissedFeedback] = await Promise.all([
    loadPursuitCoverage(p.id, p.owner_member_id),
    loadPartnerCandidates(ctx.member.orgId, taxonomy),
    query<{ member_id: string; state: string; manual_reason: string | null; business_name: string }>(
      "SELECT s.member_id, s.state, s.manual_reason, mb.business_name FROM team_shortlist s INNER JOIN members mb ON mb.id = s.member_id WHERE s.pursuit_id = ?",
      [p.id]
    ),
    query<{ candidate_member_id: string }>(
      "SELECT candidate_member_id FROM match_feedback WHERE member_id = ? AND feedback IN ('dismissed','unsuitable') AND (context_type = 'strategic' OR context_id = ?)",
      [ctx.member.id, p.id]
    ),
  ]);
  const gaps = toGapRequirements(cov);
  const requirementId = ctx.focusRequirement && gaps.some((g) => g.id === ctx.focusRequirement) ? ctx.focusRequirement : undefined;
  const target = gaps.find((g) => g.id === requirementId);
  const dismissed = [...new Set([...shortlist.filter((s) => s.state === "dismissed").map((s) => s.member_id), ...dismissedFeedback.map((d) => d.candidate_member_id)])];
  const pctx = {
    ownerMemberId: p.owner_member_id,
    viewerMemberId: ctx.member.id,
    location: p.location,
    remoteOk: false,
    qualifications: (p.qualifications ?? "").split(",").map((x) => x.trim()).filter(Boolean),
    requirements: gaps,
    teamMemberIds: cov.activeMemberIds,
    dismissedMemberIds: dismissed,
  };
  const ranked = rankPartners(candidates, pctx, { requirementId });
  const shortlistMap = new Map(shortlist.map((s) => [s.member_id, s]));
  const eligibleForManual = candidates.filter((c) => isEligibleCandidate(c, { ...pctx, dismissedMemberIds: [] }));
  const openGaps = gaps.filter((g) => !g.confirmed && g.importance !== "optional");

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <h2 className="font-display text-lg font-bold text-white">Find partners {target ? `for ${target.label}` : "for open gaps"}</h2>
        <p className="mt-1 text-xs text-slate-400">
          Only businesses that allow member visibility and introductions are shown; private credentials are never used. Fit uses
          {" "}{Object.entries(DEFAULT_FACTOR_WEIGHTS).map(([k, v]) => `${k} ${v}%`).join(", ")}. Factors that do not apply are left out; unknown data scores zero so sparse profiles are not rewarded.
        </p>
        <form method="get" className="mt-3 flex flex-wrap items-end gap-2">
          <input type="hidden" name="tab" value="partners" />
          <Field label="Gap" htmlFor="gap-select">
            <select id="gap-select" name="requirement" defaultValue={requirementId ?? ""} className={inputClass}>
              <option value="">All open gaps</option>
              {openGaps.map((g) => <option key={g.id} value={g.id}>{g.label}{g.capabilityId ? "" : " (no standard capability)"}</option>)}
            </select>
          </Field>
          <button type="submit" className="rounded-lg border border-white/25 px-3 py-2 text-xs font-semibold text-white focus:outline-none focus:ring-2 focus:ring-[#22C8E5]">Show</button>
        </form>
        {target && !target.capabilityId && (
          <p className="mt-2 text-xs text-amber-300">This requirement is not linked to a standard capability, so it cannot be matched automatically. Use manual selection below.</p>
        )}
      </Card>

      {ranked.length === 0 ? (
        <EmptyState title="No eligible businesses list this capability yet">
          <p>We do not invent matches. Options:</p>
          <ul className="mt-2 flex flex-col gap-1">
            <li><Link className="text-[#22C8E5] underline" href={`?tab=invitations`}>Invite a business outside EVOALLIANCE by email</Link></li>
            <li><Link className="text-[#22C8E5] underline" href="/portal/growth#need">Save this as a partner need with opt-in alerts</Link></li>
            <li><Link className="text-[#22C8E5] underline" href={`/portal/growth?assist=${p.id}#assist`}>Ask an EVOALLIANCE administrator for an assisted search</Link></li>
          </ul>
        </EmptyState>
      ) : (
        <ol className="flex flex-col gap-4">
          {ranked.map((r, i) => (
            <li key={r.candidate.memberId}>
              <CandidateCard ctx={ctx} r={r} rank={i + 1} state={shortlistMap.get(r.candidate.memberId)?.state} requirementId={requirementId} />
            </li>
          ))}
        </ol>
      )}

      {ranked.length > 1 && <CompareTable ranked={ranked.slice(0, 4)} />}

      <Card>
        <h2 className="font-display text-base font-bold text-white">Shortlist</h2>
        {shortlist.filter((s) => s.state !== "dismissed").length === 0 ? (
          <p className="mt-2 text-xs text-slate-400">Nobody shortlisted yet. Shortlisting shows possible coverage separately; it never changes confirmed coverage.</p>
        ) : (
          <ul className="mt-2 flex flex-col gap-1 text-xs">
            {shortlist.filter((s) => s.state !== "dismissed").map((s) => (
              <li key={s.member_id} className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-white">{s.business_name}</span>
                <StatePill state="potential">{s.state.replace("_", " ")}</StatePill>
                {s.manual_reason && <span className="text-slate-400">Manual selection: {s.manual_reason}</span>}
                <Link href={`?tab=invitations&invite=${s.member_id}`} className="text-[#22C8E5] underline">Invite</Link>
              </li>
            ))}
          </ul>
        )}
        {dismissed.length > 0 && <p className="mt-2 text-[11px] text-slate-400">{dismissed.length} dismissed business(es) are hidden from results.</p>}

        <details className="mt-4 rounded-lg border border-white/10 p-3">
          <summary className="cursor-pointer text-xs font-semibold text-white">Select a business manually</summary>
          <p className="mt-2 text-[11px] text-slate-400">Use this when you know a business that the ranking does not show. An explanation is required and unresolved mandatory gaps stay visible.</p>
          <form action={setShortlist} className="mt-2 grid gap-2 sm:grid-cols-2">
            <input type="hidden" name="pursuitId" value={p.id} />
            <input type="hidden" name="state" value="shortlisted" />
            {requirementId && <input type="hidden" name="requirementId" value={requirementId} />}
            <Field label="Business" htmlFor="manual-member">
              <select id="manual-member" name="memberId" required className={inputClass}>
                {eligibleForManual.map((c) => <option key={c.memberId} value={c.memberId}>{c.businessName}</option>)}
              </select>
            </Field>
            <Field label="Why this business" htmlFor="manual-reason">
              <input id="manual-reason" name="manualReason" required minLength={5} className={inputClass} />
            </Field>
            <div><SubmitButton size="sm">Add to shortlist</SubmitButton></div>
          </form>
        </details>
      </Card>
    </div>
  );
}

function CandidateCard({ ctx, r, rank, state, requirementId }: { ctx: WorkspaceCtx; r: PartnerScore; rank: number; state?: string; requirementId?: string }) {
  const p = ctx.pursuit;
  const c = r.candidate;
  const ret = `/portal/teams/${p.id}?tab=partners${requirementId ? `&requirement=${requirementId}` : ""}`;
  return (
    <Card className="!p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-[11px] text-slate-400">#{rank}</p>
          <h3 className="text-base font-bold text-white">{c.businessName}</h3>
          <p className="text-xs text-slate-300">
            Fit {r.fit} / 100 · Evidence completeness {r.evidenceCompleteness}% · Would add {r.incrementalCoverage} weight of coverage
          </p>
          {state && <p className="mt-1"><StatePill state="potential">{state.replace("_", " ")}</StatePill></p>}
        </div>
      </div>
      <details className="mt-2">
        <summary className="cursor-pointer text-xs font-semibold text-[#22C8E5]">Why this match (profile facts)</summary>
        <table className="mt-2 w-full text-left text-xs">
          <caption className="sr-only">Factor breakdown for {c.businessName}</caption>
          <thead className="text-slate-400"><tr><th scope="col">Factor</th><th scope="col">Weight</th><th scope="col">Score</th><th scope="col">Explanation</th></tr></thead>
          <tbody>
            {r.factors.map((f) => (
              <tr key={f.key} className="border-t border-white/10">
                <th scope="row" className="py-1 pr-2 font-normal text-slate-200">{f.label}</th>
                <td className="py-1 pr-2 text-slate-400">{f.value === "n/a" ? "—" : `${f.weight}%`}</td>
                <td className="py-1 pr-2 text-white">{typeof f.value === "number" ? `${Math.round(f.value * 100)}%` : f.value}</td>
                <td className="py-1 text-slate-300">{f.explanation}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-2 text-[11px] text-slate-400">Service areas: {[...c.serviceAreas, ...c.locations].join(", ") || "not listed"} · Availability: {c.availability.replace("_", " ")}</p>
      </details>
      {r.disqualifiers.length > 0 && (
        <ul className="mt-2 text-xs text-rose-200">{r.disqualifiers.map((d) => <li key={d}>⚠ Unresolved: {d}</li>)}</ul>
      )}
      {r.openQuestions.length > 0 && (
        <ul className="mt-2 text-xs text-amber-200">{r.openQuestions.map((q) => <li key={q}>? {q}</li>)}</ul>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        <form action={setShortlist}>
          <input type="hidden" name="pursuitId" value={p.id} />
          <input type="hidden" name="memberId" value={c.memberId} />
          <input type="hidden" name="state" value="shortlisted" />
          <input type="hidden" name="returnTo" value={ret} />
          {requirementId && <input type="hidden" name="requirementId" value={requirementId} />}
          <SubmitButton size="sm" variant="outline">Shortlist</SubmitButton>
        </form>
        <Link href={`?tab=invitations&invite=${c.memberId}${r.coversRequirementIds.map((id) => `&req=${id}`).join("")}`} className="inline-flex items-center rounded-lg bg-[#22C8E5] px-3 py-1.5 text-xs font-semibold text-[#031120] focus:outline-none focus:ring-2 focus:ring-white">
          Invite to team
        </Link>
        <form action={requestIntroduction}>
          <input type="hidden" name="pursuitId" value={p.id} />
          <input type="hidden" name="memberId" value={c.memberId} />
          <input type="hidden" name="returnTo" value={ret} />
          <SubmitButton size="sm" variant="outline">Request introduction</SubmitButton>
        </form>
        <details>
          <summary className="cursor-pointer rounded-lg border border-white/25 px-3 py-1.5 text-xs font-semibold text-white">Request information</summary>
          <form action={setShortlist} className="mt-2 flex gap-2">
            <input type="hidden" name="pursuitId" value={p.id} />
            <input type="hidden" name="memberId" value={c.memberId} />
            <input type="hidden" name="state" value="info_requested" />
            <input type="hidden" name="returnTo" value={ret} />
            <label className="sr-only" htmlFor={`q-${c.memberId}`}>Question</label>
            <input id={`q-${c.memberId}`} name="question" required defaultValue={r.openQuestions[0] ?? ""} className={inputClass} />
            <SubmitButton size="sm">Send</SubmitButton>
          </form>
        </details>
        <form action={setShortlist}>
          <input type="hidden" name="pursuitId" value={p.id} />
          <input type="hidden" name="memberId" value={c.memberId} />
          <input type="hidden" name="state" value="dismissed" />
          <input type="hidden" name="returnTo" value={ret} />
          <SubmitButton size="sm" variant="danger">Dismiss</SubmitButton>
        </form>
      </div>
    </Card>
  );
}

function CompareTable({ ranked }: { ranked: PartnerScore[] }) {
  return (
    <Card>
      <h2 className="font-display text-base font-bold text-white">Compare top candidates</h2>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full text-left text-xs">
          <caption className="sr-only">Side-by-side comparison of the top candidates</caption>
          <thead>
            <tr><th scope="col" className="py-1 pr-3 text-slate-400">Factor</th>{ranked.map((r) => <th key={r.candidate.memberId} scope="col" className="py-1 pr-3 text-white">{r.candidate.businessName}</th>)}</tr>
          </thead>
          <tbody>
            <tr className="border-t border-white/10"><th scope="row" className="py-1 pr-3 font-normal text-slate-300">Fit</th>{ranked.map((r) => <td key={r.candidate.memberId} className="py-1 pr-3 text-white">{r.fit}</td>)}</tr>
            <tr className="border-t border-white/10"><th scope="row" className="py-1 pr-3 font-normal text-slate-300">Evidence completeness</th>{ranked.map((r) => <td key={r.candidate.memberId} className="py-1 pr-3 text-white">{r.evidenceCompleteness}%</td>)}</tr>
            {ranked[0].factors.map((f, i) => (
              <tr key={f.key} className="border-t border-white/10">
                <th scope="row" className="py-1 pr-3 font-normal text-slate-300">{f.label}</th>
                {ranked.map((r) => {
                  const v = r.factors[i].value;
                  return <td key={r.candidate.memberId} className="py-1 pr-3 text-slate-200">{typeof v === "number" ? `${Math.round(v * 100)}%` : v}</td>;
                })}
              </tr>
            ))}
            <tr className="border-t border-white/10"><th scope="row" className="py-1 pr-3 font-normal text-slate-300">Unresolved issues</th>{ranked.map((r) => <td key={r.candidate.memberId} className="py-1 pr-3 text-rose-200">{r.disqualifiers.length || "none"}</td>)}</tr>
          </tbody>
        </table>
      </div>
    </Card>
  );
}
