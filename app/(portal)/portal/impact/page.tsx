import Link from "next/link";
import { requireMember } from "@/lib/auth/session";
import { loadImpact, parseRange } from "@/lib/impact/load";
import { formatMoney } from "@/lib/services/impact-report";
import { Card } from "@/components/ui/Card";
import { Field, inputClass } from "@/components/teams/ui";

const EVIDENCE: Record<string, string> = {
  self_reported: "Self-reported",
  documented: "Documented",
  verified: "Verified by EVOALLIANCE",
};

export default async function PortalImpactPage({ searchParams }: { searchParams: Promise<{ from?: string; to?: string }> }) {
  const member = await requireMember();
  const sp = await searchParams;
  const { from, to } = parseRange(sp.from, sp.to);
  const detail = await loadImpact({ orgId: member.orgId, memberId: member.id, from, to });
  const r = detail.report;
  const qs = new URLSearchParams({ ...(sp.from && from ? { from: sp.from } : {}), ...(sp.to && to ? { to: sp.to } : {}) }).toString();

  const money: { label: string; value: Record<string, number>; help: string }[] = [
    { label: "Pipeline estimate", value: r.pipelineEstimate, help: "Estimated value of your teams' open pursuits. Not money won." },
    { label: "Proposed", value: r.proposed, help: "Value of proposals your teams submitted." },
    { label: "Awarded contract value", value: r.awarded, help: "Total awards won by your teams. A shared award is counted once." },
    { label: "Your share of awards", value: r.memberShares, help: "The portion of those awards assigned to your business." },
    { label: "Payments you received", value: r.receipts, help: "Money your business recorded as actually received." },
  ];

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-white">Impact report</h1>
        <p className="mt-1 text-sm text-slate-300">
          {`What ${member.businessName} has done`} through the Alliance. Pipeline, proposals, awards, your share and payments
          are reported separately and are never added together. Other firms&apos; shares and payments are not shown.
        </p>
      </div>

      <form method="get" className="flex flex-wrap items-end gap-3" aria-label="Report period">
        <Field label="From" htmlFor="im-from"><input id="im-from" type="date" name="from" defaultValue={sp.from ?? ""} className={inputClass} /></Field>
        <Field label="To" htmlFor="im-to"><input id="im-to" type="date" name="to" defaultValue={sp.to ?? ""} className={inputClass} /></Field>
        <button type="submit" className="rounded-lg bg-[#22C8E5] px-4 py-2 text-sm font-bold text-[#031120]">Apply</button>
        <a href={`/api/impact/export?format=csv${qs ? `&${qs}` : ""}`} className="rounded-lg border border-white/25 px-4 py-2 text-sm font-semibold text-white">Download CSV</a>
        <a href={`/api/impact/export?format=pdf${qs ? `&${qs}` : ""}`} className="rounded-lg border border-white/25 px-4 py-2 text-sm font-semibold text-white">Download PDF</a>
      </form>

      <section aria-labelledby="money-h">
        <h2 id="money-h" className="font-display text-lg font-bold text-white">Money</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {money.map((m) => (
            <Card key={m.label}>
              <div className="text-xs text-slate-400">{m.label}</div>
              <div className="mt-1 font-display text-xl font-bold text-white" data-metric={m.label}>{formatMoney(m.value)}</div>
              <p className="mt-1 text-[11px] text-slate-400">{m.help}</p>
            </Card>
          ))}
        </div>
      </section>

      <section aria-labelledby="act-h">
        <h2 id="act-h" className="font-display text-lg font-bold text-white">Activity</h2>
        <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-4">
          {[
            ["Introductions requested", r.counts.introductionsRequested],
            ["Introductions accepted", r.counts.introductionsAccepted],
            ["Meetings attended", r.counts.meetingsHeld],
            ["Teams", r.counts.teams],
            ["Teams with 2+ firms", r.counts.collaborationsStarted],
            ["Opportunities pursued", r.counts.opportunitiesPursued],
            ["Proposals submitted", r.counts.proposalsSubmitted],
            ["Awards", r.counts.confirmedAwards],
          ].map(([k, v]) => (
            <div key={k} className="rounded-lg border border-white/10 p-3">
              <dt className="text-xs text-slate-400">{k}</dt>
              <dd className="mt-1 font-semibold text-white">{v}</dd>
            </div>
          ))}
        </dl>
      </section>

      <Card>
        <h2 className="font-display text-lg font-bold text-white">Awards and payments</h2>
        {detail.awards.length === 0 ? (
          <p className="mt-2 text-xs text-slate-300">
            No awards recorded yet. When a team wins, its lead records the award in the team&apos;s Outcome tab.{" "}
            <Link href="/portal/teams" className="text-[#22C8E5] underline">Go to your teams</Link>
          </p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <caption className="sr-only">Awards for teams you belong to</caption>
              <thead className="text-slate-400"><tr><th className="py-2 pr-3">Team</th><th className="pr-3">Awarded</th><th className="pr-3">Award total</th><th className="pr-3">Your share</th><th className="pr-3">You received</th><th>Evidence</th></tr></thead>
              <tbody className="divide-y divide-white/10 text-slate-200">
                {detail.awards.map((a) => {
                  const share = detail.shares.find((s) => s.awardId === a.id);
                  const got = detail.receipts.filter((x) => x.awardId === a.id);
                  const recv: Record<string, number> = {};
                  for (const x of got) recv[x.currency] = (recv[x.currency] ?? 0) + x.amount;
                  return (
                    <tr key={a.id}>
                      <td className="py-2 pr-3"><Link href={`/portal/teams/${a.pursuitId}?tab=outcome`} className="text-[#22C8E5] underline">{a.title}</Link></td>
                      <td className="pr-3">{a.awardedAt.toISOString().slice(0, 10)}</td>
                      <td className="pr-3">{formatMoney({ [a.currency]: a.amount })}</td>
                      <td className="pr-3">{share ? formatMoney({ [share.currency]: share.amount }) : "Not set"}</td>
                      <td className="pr-3">{got.length ? formatMoney(recv) : "None recorded"}</td>
                      <td>{EVIDENCE[a.evidence]}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <p className="mt-3 text-[11px] text-slate-400">
          Self-reported figures were entered by a member. Documented figures have evidence on file that has not been independently checked.
          Only figures marked verified were checked by EVOALLIANCE staff.
        </p>
      </Card>
    </div>
  );
}
