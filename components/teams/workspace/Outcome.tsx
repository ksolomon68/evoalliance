import crypto from "node:crypto";
import { query, queryOne } from "@/lib/db/mysql";
import { recordAward, recordShare, recordReceipt } from "@/app/actions/team-workspace";
import { canTransition } from "@/lib/services/team-permissions";
import { visibleFinancials } from "@/lib/services/impact-report";
import { formatDate } from "@/lib/time";
import { Card } from "@/components/ui/Card";
import { Field, SubmitButton, inputClass, Money, StatePill } from "@/components/teams/ui";
import { activeMembers, nameOf, type WorkspaceCtx } from "./types";

const EVIDENCE_LABEL = {
  self_reported: "Self-reported",
  documented: "Documented (evidence on file, not independently checked)",
  verified: "Independently verified by EVOALLIANCE",
} as const;

export async function OutcomeTab({ ctx }: { ctx: WorkspaceCtx }) {
  const p = ctx.pursuit;
  const isManager = ctx.role === "owner" || ctx.role === "administrator";
  const award = await queryOne<{
    id: string; award_ref: string | null; awarded_amount: string; currency: string; awarded_at: Date;
    evidence_status: keyof typeof EVIDENCE_LABEL; evidence_note: string | null;
  }>("SELECT * FROM pursuit_awards WHERE pursuit_id = ?", [p.id]);

  if (p.kind === "alliance") {
    return (
      <Card>
        <h2 className="font-display text-lg font-bold text-white">Outcome</h2>
        <p className="mt-2 text-sm text-slate-300">Ongoing strategic alliances do not record contract awards. Record outcomes on the specific opportunity pursuits the alliance forms.</p>
      </Card>
    );
  }

  const shares = award
    ? (await query<{ member_id: string; share_amount: string; currency: string }>(
        "SELECT member_id, share_amount, currency FROM award_member_shares WHERE award_id = ?",
        [award.id]
      )).map((s) => ({ ...s, memberId: s.member_id }))
    : [];
  // Receipts are queried for the viewer's business only.
  const receipts = award
    ? (await query<{ id: string; member_id: string; amount: string; currency: string; received_at: Date; evidence_status: string; note: string | null }>(
        "SELECT id, member_id, amount, currency, received_at, evidence_status, note FROM award_receipts WHERE award_id = ? AND member_id = ? ORDER BY received_at",
        [award.id, ctx.member.id]
      )).map((r) => ({ ...r, memberId: r.member_id }))
    : [];
  const vis = visibleFinancials(ctx.member.id, isManager, shares, receipts);
  const receivedTotal = vis.receipts.reduce((s, r) => s + Number(r.amount), 0);
  const canRecordAward = isManager && !award && (canTransition(p.status, "awarded", p.kind) || p.status === "awarded");
  const onTeam = activeMembers(ctx).length > 0 && ctx.role !== null;
  const receiptKey = crypto.randomUUID();
  const today = new Date().toISOString().slice(0, 10);

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <h2 className="font-display text-lg font-bold text-white">Outcome</h2>
        <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-3">
          <div><dt className="text-xs text-slate-400">Proposed (submitted)</dt><dd className="text-white">{p.proposed_amount ? <Money amount={p.proposed_amount} currency={p.proposed_currency} /> : "Not recorded"}</dd></div>
          <div><dt className="text-xs text-slate-400">Awarded</dt><dd className="text-white">{award ? <Money amount={award.awarded_amount} currency={award.currency} /> : "No award recorded"}</dd></div>
          <div><dt className="text-xs text-slate-400">Your business received</dt><dd className="text-white">{award ? <Money amount={receivedTotal} currency={award.currency} /> : "—"}</dd></div>
        </dl>
        <p className="mt-3 text-[11px] text-slate-400">
          Pipeline, proposed value, awards, shares and payments received are reported separately and never added together.
          Recording an award does not make it verified.
        </p>
        {award && (
          <p className="mt-2 text-xs text-slate-300">
            Awarded {formatDate(award.awarded_at)}{award.award_ref ? ` · Ref ${award.award_ref}` : ""} · <StatePill state={award.evidence_status === "verified" ? "confirmed" : award.evidence_status === "documented" ? "partial" : "unknown"}>{EVIDENCE_LABEL[award.evidence_status]}</StatePill>
          </p>
        )}
      </Card>

      {canRecordAward && (
        <Card>
          <h2 className="font-display text-base font-bold text-white">Record the award</h2>
          <form action={recordAward} className="mt-3 grid gap-3 sm:grid-cols-2">
            <input type="hidden" name="pursuitId" value={p.id} />
            <Field label="Awarded amount" htmlFor="aw-amt"><input id="aw-amt" name="awardedAmount" inputMode="decimal" required className={inputClass} /></Field>
            <Field label="Currency" htmlFor="aw-cur"><input id="aw-cur" name="currency" defaultValue={p.currency ?? "USD"} maxLength={3} className={inputClass} /></Field>
            <Field label="Award date" htmlFor="aw-date"><input id="aw-date" name="awardedAt" type="date" required defaultValue={today} className={inputClass} /></Field>
            <Field label="Contract or award reference" htmlFor="aw-ref" hint="Prevents the same award being recorded twice."><input id="aw-ref" name="awardRef" maxLength={120} className={inputClass} /></Field>
            <Field label="Evidence" htmlFor="aw-ev">
              <select id="aw-ev" name="evidenceStatus" className={inputClass}>
                <option value="self_reported">Self-reported</option><option value="documented">Documented (I have the award notice)</option>
              </select>
            </Field>
            <Field label="Evidence note" htmlFor="aw-note"><input id="aw-note" name="evidenceNote" maxLength={500} className={inputClass} /></Field>
            <div className="sm:col-span-2"><SubmitButton>Record award</SubmitButton></div>
          </form>
        </Card>
      )}
      {!award && !canRecordAward && (
        <p className="text-xs text-slate-400">{isManager ? "Move the pursuit to Submitted or Under review (Overview) before recording an award." : "The team lead records the award once it is announced."}</p>
      )}

      {award && (
        <Card>
          <h2 className="font-display text-base font-bold text-white">Shares of the award</h2>
          <p className="text-[11px] text-slate-400">{isManager ? "As a team lead you can see every share." : "You can see only your own business's share."}</p>
          {vis.shares.length === 0 ? (
            <p className="mt-2 text-xs text-slate-400">No shares recorded.</p>
          ) : (
            <ul className="mt-2 flex flex-col gap-1 text-xs">
              {vis.shares.map((s) => <li key={s.member_id} className="text-slate-200">{nameOf(ctx, s.member_id)}: <Money amount={s.share_amount} currency={s.currency} /></li>)}
            </ul>
          )}
          {onTeam && (
            <form action={recordShare} className="mt-3 grid gap-2 sm:grid-cols-4">
              <input type="hidden" name="pursuitId" value={p.id} />
              <input type="hidden" name="currency" value={award.currency} />
              {isManager ? (
                <Field label="Business" htmlFor="sh-member">
                  <select id="sh-member" name="memberId" className={inputClass}>
                    {ctx.teamMembers.map((t) => <option key={t.member_id} value={t.member_id}>{t.business_name}</option>)}
                  </select>
                </Field>
              ) : (
                <input type="hidden" name="memberId" value={ctx.member.id} />
              )}
              <Field label={`Share amount (${award.currency})`} htmlFor="sh-amt"><input id="sh-amt" name="shareAmount" inputMode="decimal" required className={inputClass} /></Field>
              <div className="flex items-end"><SubmitButton size="sm">Save share</SubmitButton></div>
            </form>
          )}
        </Card>
      )}

      {award && (
        <Card>
          <h2 className="font-display text-base font-bold text-white">Payments your business received</h2>
          <p className="text-[11px] text-slate-400">Visible only to your business. Other firms cannot see these amounts.</p>
          {vis.receipts.length === 0 ? (
            <p className="mt-2 text-xs text-slate-400">No payments recorded.</p>
          ) : (
            <ul className="mt-2 flex flex-col gap-1 text-xs">
              {vis.receipts.map((r) => (
                <li key={r.id} className="text-slate-200">{formatDate(r.received_at)}: <Money amount={r.amount} currency={r.currency} /> · {r.evidence_status.replace("_", " ")}{r.note ? ` · ${r.note}` : ""}</li>
              ))}
            </ul>
          )}
          <form action={recordReceipt} className="mt-3 grid gap-2 sm:grid-cols-4">
            <input type="hidden" name="pursuitId" value={p.id} />
            <input type="hidden" name="idempotencyKey" value={receiptKey} />
            <Field label="Amount received" htmlFor="rc-amt"><input id="rc-amt" name="amount" inputMode="decimal" required className={inputClass} /></Field>
            <Field label="Currency" htmlFor="rc-cur"><input id="rc-cur" name="currency" defaultValue={award.currency} maxLength={3} className={inputClass} /></Field>
            <Field label="Date received" htmlFor="rc-date"><input id="rc-date" name="receivedAt" type="date" required defaultValue={today} className={inputClass} /></Field>
            <Field label="Evidence" htmlFor="rc-ev">
              <select id="rc-ev" name="evidenceStatus" className={inputClass}><option value="self_reported">Self-reported</option><option value="documented">Documented</option></select>
            </Field>
            <Field label="Note" htmlFor="rc-note" className="sm:col-span-3"><input id="rc-note" name="note" maxLength={500} className={inputClass} /></Field>
            <div className="flex items-end"><SubmitButton size="sm">Record payment</SubmitButton></div>
          </form>
        </Card>
      )}
    </div>
  );
}
