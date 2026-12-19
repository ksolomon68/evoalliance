import Link from "next/link";
import { requireMember } from "@/lib/auth/session";
import { safeQuery } from "@/lib/db/mysql";
import { startDraft, reopenDraft } from "@/app/actions/listing-drafts";
import { Card } from "@/components/ui/Card";
import { Badge, type BadgeTone } from "@/components/ui/Badge";
import { Notice, SubmitButton } from "@/components/teams/ui";
import { categoryLabel } from "@/lib/ecosystem/evogovcon";
import { formatInZone } from "@/lib/time";
import { newIdempotencyKey } from "@/lib/teams/action-helpers";
import { canReopenDraft, submissionState, type SubmissionState } from "@/lib/services/listing-draft";

type Row = {
  id: string;
  status: string;
  title: string;
  category: string;
  updated_at: Date;
  submitted_at: Date | null;
  submitted_opportunity_id: string | null;
  opp_status: string | null;
  closed_at: Date | null;
};

const STATE_LABEL: Record<SubmissionState, { text: string; tone: BadgeTone }> = {
  draft: { text: "Draft", tone: "muted" },
  in_review: { text: "In review", tone: "amber" },
  live: { text: "Live", tone: "green" },
  not_approved: { text: "Not approved", tone: "danger" },
  closed: { text: "Closed", tone: "muted" },
  discarded: { text: "Discarded", tone: "muted" },
};

export default async function MyListingsPage({ searchParams }: { searchParams: Promise<{ notice?: string; error?: string }> }) {
  const member = await requireMember();
  const sp = await searchParams;
  const { rows } = await safeQuery<Row>(
    `SELECT d.id, d.status, d.title, d.category, d.updated_at, d.submitted_at, d.submitted_opportunity_id,
            o.status AS opp_status, od.closed_at
       FROM opportunity_drafts d
       LEFT JOIN opportunities o ON o.id = d.submitted_opportunity_id AND o.member_id = d.member_id
       LEFT JOIN opportunity_details od ON od.opportunity_id = o.id
      WHERE d.member_id = ? AND d.status <> 'discarded'
      ORDER BY d.updated_at DESC`,
    [member.id]
  );

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Link href="/portal/opportunities" className="text-xs text-[#22C8E5] hover:underline">← Opportunities</Link>
        <h1 className="mt-2 font-display text-2xl font-bold text-white">My listings and drafts</h1>
        <p className="mt-1 text-sm text-slate-300">
          Drafts are private to {member.businessName}. Submitted listings go to staff for review and appear in the marketplace once approved.
        </p>
      </div>
      <Notice notice={sp.notice} error={sp.error} />

      <form action={startDraft}>
        <input type="hidden" name="draftId" value={newIdempotencyKey()} />
        <SubmitButton size="sm">Start a new draft</SubmitButton>
      </form>

      {rows.length === 0 ? (
        <Card className="border-dashed border-white/20 py-10 text-center text-xs text-slate-300">
          No drafts yet. Start one to share a subcontracting need, teaming request or other opportunity with members.
        </Card>
      ) : (
        <ul className="flex flex-col gap-3" data-testid="draft-list">
          {rows.map((r) => {
            const state = submissionState(r.status, r.opp_status, r.closed_at);
            const label = STATE_LABEL[state];
            return (
              <li key={r.id}>
                <Card className="flex flex-wrap items-center justify-between gap-3" data-draft-id={r.id} data-state={state}>
                  <div>
                    <div className="flex items-center gap-2">
                      <Badge tone={label.tone}>{label.text}</Badge>
                      <span className="text-[11px] text-slate-400">{categoryLabel(r.category)}</span>
                    </div>
                    <p className="mt-1 font-semibold text-white">{r.title || "Untitled draft"}</p>
                    <p className="text-[11px] text-slate-400">
                      {r.submitted_at ? `Submitted ${formatInZone(r.submitted_at)}` : `Last saved ${formatInZone(r.updated_at)}`}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {state === "draft" && (
                      <>
                        <Link className="text-xs font-semibold text-[#22C8E5] hover:underline" href={`/portal/opportunities/drafts/${r.id}`}>Edit</Link>
                        <Link className="text-xs font-semibold text-[#22C8E5] hover:underline" href={`/portal/opportunities/drafts/${r.id}?preview=1`}>Preview</Link>
                      </>
                    )}
                    {state === "live" && (
                      <Link className="text-xs font-semibold text-[#22C8E5] hover:underline" href={`/portal/opportunities?q=${encodeURIComponent(r.title)}`}>View in marketplace</Link>
                    )}
                    {canReopenDraft(state) && (
                      <form action={reopenDraft}>
                        <input type="hidden" name="draftId" value={r.id} />
                        <SubmitButton size="sm" variant="outline">{state === "in_review" ? "Withdraw to edit" : "Revise and resubmit"}</SubmitButton>
                      </form>
                    )}
                  </div>
                </Card>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
