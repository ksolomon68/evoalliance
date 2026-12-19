import Link from "next/link";
import { query } from "@/lib/db/mysql";
import { loadPursuitCoverage, loadTaxonomy, type RequirementRow } from "@/lib/teams/data";
import {
  addRequirement,
  updateRequirement,
  deleteRequirement,
  decideSuggestedRequirement,
  claimCoverage,
  reviewCoverage,
} from "@/app/actions/teams";
import { teamCan } from "@/lib/services/team-permissions";
import { Card } from "@/components/ui/Card";
import { Field, SubmitButton, StatePill, inputClass, EmptyState } from "@/components/teams/ui";
import { formatDate } from "@/lib/time";
import { activeMembers, nameOf, type WorkspaceCtx } from "./types";
import type { TaxonomyEntry } from "@/lib/services/capabilities";
import type { RequirementState } from "@/lib/services/coverage";

const STATE_ORDER: { key: RequirementState; label: string }[] = [
  { key: "missing", label: "Missing" },
  { key: "unknown", label: "Unknown (evidence expired or unclear)" },
  { key: "potential", label: "Potential (awaiting review)" },
  { key: "partial", label: "Partial" },
  { key: "confirmed", label: "Confirmed" },
];

export async function RequirementsTab({ ctx }: { ctx: WorkspaceCtx }) {
  const p = ctx.pursuit;
  const [cov, taxonomy, myCreds] = await Promise.all([
    loadPursuitCoverage(p.id, p.owner_member_id),
    loadTaxonomy(),
    query<{ id: string; title: string; kind: string; expires_at: Date | null; evidence_status: string }>(
      "SELECT id, title, kind, expires_at, evidence_status FROM business_credentials WHERE member_id = ? ORDER BY title",
      [ctx.member.id]
    ),
  ]);
  const canManage = teamCan(ctx.role, "manage_requirements");
  const canClaim = teamCan(ctx.role, "claim_coverage");
  const canConfirm = teamCan(ctx.role, "confirm_coverage");
  const suggested = cov.requirements.filter((r) => r.suggestion_state === "suggested");
  const byId = new Map(cov.requirements.map((r) => [r.id, r]));
  const s = cov.summary;

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-lg font-bold text-white">Coverage: {s.label}</h2>
            <p className="mt-1 max-w-2xl text-xs text-slate-400">
              Confirmed coverage = confirmed weight ÷ total weight of mandatory and preferred requirements. Only accepted team members with reviewed, unexpired evidence count. Each requirement counts once. Optional items are shown but excluded. An invitation never changes this score.
            </p>
          </div>
          <div className="text-right text-xs text-slate-300">
            <div>Confirmed weight {s.confirmedWeight} of {s.totalApplicableWeight}</div>
            <div>Possible with prospects: {s.possibleScore === null ? "—" : `${s.possibleScore}%`}</div>
          </div>
        </div>
        {s.mandatoryGaps.length > 0 && (
          <p role="alert" className="mt-3 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
            Mandatory gaps: {s.mandatoryGaps.map((g) => g.label).join(", ")}
          </p>
        )}
      </Card>

      {suggested.length > 0 && (
        <Card className="border-amber-500/40">
          <h2 className="font-display text-base font-bold text-white">Suggested requirements ({suggested.length})</h2>
          <p className="mt-1 text-xs text-slate-400">Taken from the opportunity listing. They do not count until a person approves them. Edit to correct before approving.</p>
          <ul className="mt-3 flex flex-col gap-2">
            {suggested.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/10 p-3">
                <span className="text-sm text-white">{r.label} <span className="text-[11px] text-slate-400">({r.source_ref})</span></span>
                {canManage && (
                  <form action={decideSuggestedRequirement} className="flex gap-2">
                    <input type="hidden" name="pursuitId" value={p.id} />
                    <input type="hidden" name="requirementId" value={r.id} />
                    <SubmitButton size="sm" name="decision" value="approve">Approve</SubmitButton>
                    <SubmitButton size="sm" variant="outline" name="decision" value="reject">Reject</SubmitButton>
                  </form>
                )}
              </li>
            ))}
          </ul>
        </Card>
      )}

      {cov.scorable.length === 0 ? (
        <EmptyState title="No requirements yet">Add each capability, license or qualification the pursuit needs. Coverage shows “Assessment pending” until you do.</EmptyState>
      ) : (
        STATE_ORDER.map(({ key, label }) => {
          const items = s.byState[key];
          if (items.length === 0) return null;
          return (
            <section key={key} aria-labelledby={`state-${key}`} className="flex flex-col gap-3">
              <h3 id={`state-${key}`} className="flex items-center gap-2 text-sm font-bold text-white">
                <StatePill state={key}>{label}</StatePill> <span className="text-slate-400">({items.length})</span>
              </h3>
              {items.map((rc) => {
                const r = byId.get(rc.requirementId) as RequirementRow;
                const claims = cov.claims.filter((c) => c.requirement_id === r.id);
                const myClaim = claims.find((c) => c.member_id === ctx.member.id);
                return (
                  <Card key={r.id} id={`req-${r.id}`} className={`!p-4 ${ctx.focusRequirement === r.id ? "ring-2 ring-[#22C8E5]" : ""}`}>
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-bold text-white">{r.label}</p>
                        <p className="text-[11px] text-slate-400">
                          {r.importance} · weight {Number(r.weight)} · held by {r.holder_scope === "lead" ? "the lead business" : r.holder_scope === "specific" ? nameOf(ctx, r.responsible_member_id) : "anyone on the team"}
                          {r.capability_id ? ` · capability ${taxonomy.find((t) => t.id === r.capability_id)?.label ?? r.capability_id}` : ""}
                          {r.source_ref ? ` · source: ${r.source_ref}` : ""}
                        </p>
                        {r.description && <p className="mt-1 text-xs text-slate-300">{r.description}</p>}
                        {r.needs_professional_review === 1 && (
                          <p className="mt-1 text-[11px] font-semibold text-amber-300">Needs professional (legal, bonding or licensing) review before relying on it.</p>
                        )}
                        {rc.notes.map((n) => <p key={n} className="mt-1 text-[11px] text-amber-300">{n}</p>)}
                      </div>
                      {rc.state !== "confirmed" && (
                        <Link href={`?tab=partners&requirement=${r.id}`} className="text-xs font-semibold text-[#22C8E5] underline">Find partners</Link>
                      )}
                    </div>

                    {claims.length > 0 && (
                      <table className="mt-3 w-full text-left text-xs">
                        <caption className="sr-only">Evidence for {r.label}</caption>
                        <thead className="text-slate-400"><tr><th scope="col" className="pr-2">Business</th><th scope="col" className="pr-2">Claim</th><th scope="col" className="pr-2">Evidence</th><th scope="col" className="pr-2">Reviewed by</th><th scope="col"><span className="sr-only">Review</span></th></tr></thead>
                        <tbody>
                          {claims.map((c) => {
                            const active = cov.activeMemberIds.includes(c.member_id) || c.member_id === p.owner_member_id;
                            return (
                              <tr key={c.id} className="border-t border-white/10 align-top">
                                <td className="py-1 pr-2 text-white">{c.business_name}{!active && <span className="text-slate-400"> (not an active member: not counted)</span>}</td>
                                <td className="py-1 pr-2"><StatePill state={c.status === "confirmed" ? "confirmed" : c.status === "partial" ? "partial" : c.status === "rejected" ? "missing" : "potential"}>{c.status}</StatePill></td>
                                <td className="py-1 pr-2 text-slate-300">
                                  {c.evidence_note ?? "—"}
                                  {c.evidence_expires_at && <span className={new Date(c.evidence_expires_at) < new Date() ? " text-rose-300" : " text-slate-400"}> · expires {formatDate(c.evidence_expires_at)}</span>}
                                </td>
                                <td className="py-1 pr-2 text-slate-300">{c.reviewed_by_name ? `${c.reviewed_by_name}, ${formatDate(c.reviewed_at)}` : "Not reviewed"}</td>
                                <td className="py-1">
                                  {canConfirm && active && c.status !== "confirmed" && (
                                    <form action={reviewCoverage} className="flex flex-wrap gap-1">
                                      <input type="hidden" name="pursuitId" value={p.id} />
                                      <input type="hidden" name="claimId" value={c.id} />
                                      <SubmitButton size="sm" name="decision" value="confirmed">Confirm</SubmitButton>
                                      <SubmitButton size="sm" variant="outline" name="decision" value="partial">Partial</SubmitButton>
                                      <SubmitButton size="sm" variant="danger" name="decision" value="rejected">Reject</SubmitButton>
                                    </form>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    )}

                    <div className="mt-3 flex flex-wrap gap-3">
                      {canClaim && (
                        <details className="rounded-lg border border-white/10 p-2">
                          <summary className="cursor-pointer text-xs font-semibold text-white">{myClaim ? "Update your claim" : "Claim coverage for your business"}</summary>
                          <form action={claimCoverage} className="mt-2 grid gap-2 sm:grid-cols-2">
                            <input type="hidden" name="pursuitId" value={p.id} />
                            <input type="hidden" name="requirementId" value={r.id} />
                            <Field label="Coverage" htmlFor={`cs-${r.id}`}>
                              <select id={`cs-${r.id}`} name="status" className={inputClass} defaultValue={myClaim?.status === "partial" ? "partial" : "claimed"}>
                                <option value="claimed">We can fully cover this</option>
                                <option value="partial">We can partially cover this</option>
                              </select>
                            </Field>
                            <Field label="Supporting credential" htmlFor={`cc-${r.id}`}>
                              <select id={`cc-${r.id}`} name="credentialId" className={inputClass} defaultValue={myClaim?.credential_id ?? ""}>
                                <option value="">None selected</option>
                                {myCreds.map((c) => <option key={c.id} value={c.id}>{c.title} ({c.evidence_status.replace("_", " ")}{c.expires_at ? `, exp. ${formatDate(c.expires_at)}` : ""})</option>)}
                              </select>
                            </Field>
                            <Field label="Evidence note" htmlFor={`cn-${r.id}`} className="sm:col-span-2">
                              <input id={`cn-${r.id}`} name="evidenceNote" defaultValue={myClaim?.evidence_note ?? ""} className={inputClass} />
                            </Field>
                            <Field label="Evidence expires" htmlFor={`ce-${r.id}`}>
                              <input id={`ce-${r.id}`} type="date" name="evidenceExpiresAt" className={inputClass} />
                            </Field>
                            <div className="flex items-end"><SubmitButton size="sm">Submit for review</SubmitButton></div>
                          </form>
                        </details>
                      )}
                      {canManage && (
                        <details className="rounded-lg border border-white/10 p-2">
                          <summary className="cursor-pointer text-xs font-semibold text-white">Edit requirement</summary>
                          <RequirementForm action={updateRequirement} ctx={ctx} taxonomy={taxonomy} r={r} />
                          <form action={deleteRequirement} className="mt-2">
                            <input type="hidden" name="pursuitId" value={p.id} />
                            <input type="hidden" name="requirementId" value={r.id} />
                            <SubmitButton size="sm" variant="danger" confirmMessage="Remove this requirement and its coverage claims?">Remove</SubmitButton>
                          </form>
                        </details>
                      )}
                    </div>
                  </Card>
                );
              })}
            </section>
          );
        })
      )}

      {canManage && (
        <Card>
          <h2 className="font-display text-base font-bold text-white">Add a requirement</h2>
          <p className="mt-1 text-xs text-slate-400">Do not assume one participant&apos;s credentials satisfy everything: choose who must hold each requirement.</p>
          <RequirementForm action={addRequirement} ctx={ctx} taxonomy={taxonomy} />
        </Card>
      )}
    </div>
  );
}

function RequirementForm({
  action,
  ctx,
  taxonomy,
  r,
}: {
  action: (fd: FormData) => Promise<void>;
  ctx: WorkspaceCtx;
  taxonomy: TaxonomyEntry[];
  r?: RequirementRow;
}) {
  const k = r?.id ?? "new";
  return (
    <form action={action} className="mt-3 grid gap-3 sm:grid-cols-2">
      <input type="hidden" name="pursuitId" value={ctx.pursuit.id} />
      {r && <input type="hidden" name="requirementId" value={r.id} />}
      <Field label="Requirement" htmlFor={`rl-${k}`}>
        <input id={`rl-${k}`} name="label" required defaultValue={r?.label} className={inputClass} placeholder="e.g. Electrical contracting" />
      </Field>
      <Field label="Standard capability" htmlFor={`rc-${k}`} hint="Leave as automatic to match by name or create a custom entry.">
        <select id={`rc-${k}`} name="capabilityId" defaultValue={r?.capability_id ?? ""} className={inputClass}>
          <option value="">Automatic</option>
          {taxonomy.map((t) => <option key={t.id} value={t.id}>{t.label}{t.sector === "other" ? " (custom)" : ""}</option>)}
        </select>
      </Field>
      <Field label="Importance" htmlFor={`ri-${k}`}>
        <select id={`ri-${k}`} name="importance" defaultValue={r?.importance ?? "mandatory"} className={inputClass}>
          <option value="mandatory">Mandatory</option>
          <option value="preferred">Preferred</option>
          <option value="optional">Optional (excluded from score)</option>
        </select>
      </Field>
      <Field label="Weight" htmlFor={`rw-${k}`} hint="Default 1.">
        <input id={`rw-${k}`} name="weight" type="number" min="0.1" max="100" step="0.1" defaultValue={r ? Number(r.weight) : 1} className={inputClass} />
      </Field>
      <Field label="Who must hold it" htmlFor={`rh-${k}`}>
        <select id={`rh-${k}`} name="holderScope" defaultValue={r?.holder_scope ?? "team"} className={inputClass}>
          <option value="team">Anyone on the team</option>
          <option value="lead">The lead business</option>
          <option value="specific">A specific participant</option>
        </select>
      </Field>
      <Field label="Specific participant" htmlFor={`rm-${k}`}>
        <select id={`rm-${k}`} name="responsibleMemberId" defaultValue={r?.responsible_member_id ?? ""} className={inputClass}>
          <option value="">—</option>
          {activeMembers(ctx).map((t) => <option key={t.member_id} value={t.member_id}>{t.business_name}</option>)}
        </select>
      </Field>
      <Field label="Source page or section" htmlFor={`rs-${k}`}>
        <input id={`rs-${k}`} name="sourceRef" defaultValue={r?.source_ref ?? ""} className={inputClass} placeholder="e.g. RFP section 3.2" />
      </Field>
      <Field label="Details" htmlFor={`rd-${k}`}>
        <input id={`rd-${k}`} name="description" defaultValue={r?.description ?? ""} className={inputClass} />
      </Field>
      <label className="flex items-center gap-2 text-xs text-slate-200 sm:col-span-2">
        <input type="checkbox" name="needsProfessionalReview" defaultChecked={r?.needs_professional_review === 1} className="h-4 w-4 accent-[#22C8E5]" />
        Flag for professional review (legal, bonding, licensing)
      </label>
      <div className="sm:col-span-2"><SubmitButton size="sm">{r ? "Save requirement" : "Add requirement"}</SubmitButton></div>
    </form>
  );
}
