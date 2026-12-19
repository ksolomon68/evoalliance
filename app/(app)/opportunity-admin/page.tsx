import { requireOrg } from "@/lib/auth/session";
import { safeQuery } from "@/lib/db/mysql";
import { moderateOpportunity } from "@/app/actions/opportunities";
import { AdminOpportunityForm } from "@/components/opportunities/AdminOpportunityForm";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { amendOpportunity, closeOpportunity, reopenOpportunity, resolveOpportunityReport } from "@/app/actions/opportunity-marketplace";
import { Field, Notice, SubmitButton, inputClass } from "@/components/teams/ui";
import { COMMON_TIME_ZONES, formatInZone, utcToZonedLocal } from "@/lib/time";
import { isFeedAutoPublish, isFeedConfigured } from "@/lib/ecosystem/evogovcon-feed-config";

const FEED_PATH = "/api/v1/ecosystem/evogovcon/opportunities";

export default async function OpportunityAdminPage({ searchParams }: { searchParams: Promise<{ notice?: string; error?: string }> }) {
  const org = await requireOrg();
  const sp = await searchParams;

  const [{ rows: items }, { rows: feedStats }, { rows: reports }] = await Promise.all([
    safeQuery<{
    id: string;
    title: string;
    category: string;
    source_type: string;
    status: string;
    summary: string;
    business_name: string | null;
    created_at: string | Date;
    external_source_id: string | null;
    issuer: string | null; estimated_value: string | null; currency: string | null; deadline_at: Date | null; deadline_tz: string | null;
    teaming_policy: string | null; listing_kind: string | null; application_instructions: string | null; closed_at: Date | null;
    closed_reason: string | null; amended_at: Date | null; linked_teams: number;
  }>(
    `SELECT opp.id, opp.title, opp.category, opp.source_type, opp.status, opp.summary,
            opp.created_at, opp.external_source_id, m.business_name,
            d.issuer, d.estimated_value, d.currency, d.deadline_at, d.deadline_tz, d.teaming_policy, d.listing_kind,
            d.application_instructions, d.closed_at, d.closed_reason, d.amended_at,
            (SELECT COUNT(*) FROM team_pursuits tp WHERE tp.opportunity_id = opp.id) AS linked_teams
     FROM opportunities opp
     LEFT JOIN members m ON m.id = opp.member_id
     LEFT JOIN opportunity_details d ON d.opportunity_id = opp.id
     WHERE opp.org_id = ?
     ORDER BY FIELD(opp.status, 'pending', 'approved', 'expired', 'archived'), opp.created_at DESC`,
    [org.id]
    ),
    safeQuery<{ status: string; total: number; last_received: string | Date | null }>(
      `SELECT status, COUNT(*) AS total, MAX(updated_at) AS last_received
       FROM opportunities
       WHERE org_id = ? AND source_type = 'evogovcon' AND external_source_id IS NOT NULL
       GROUP BY status`,
      [org.id]
    ),
    safeQuery<{ id: string; reason: string; note: string | null; created_at: Date; title: string; reporter: string }>(
      `SELECT r.id, r.reason, r.note, r.created_at, o.title, m.business_name AS reporter
       FROM opportunity_reports r INNER JOIN opportunities o ON o.id = r.opportunity_id
       INNER JOIN members m ON m.id = r.reporter_member_id
       WHERE r.org_id = ? AND r.status = 'open' ORDER BY r.created_at`,
      [org.id]
    ),
  ]);

  const feedConfigured = isFeedConfigured();
  const autoPublish = isFeedAutoPublish();
  const feedCount = (status: string) =>
    Number(feedStats.find((r) => r.status === status)?.total ?? 0);
  const lastReceived = feedStats
    .map((r) => (r.last_received ? new Date(r.last_received).getTime() : 0))
    .reduce((a, b) => Math.max(a, b), 0);
  const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || "").replace(/\/$/, "");

  return (
    <div className="flex flex-col gap-8">
      <div>
        <h1 className="font-display text-2xl font-bold text-white">
          Opportunity Center Moderation &amp; Publishing
        </h1>
        <p className="mt-1 text-sm text-slate-300">
          Review member-submitted opportunities and publish curated EVOALLIANCE or EVOGOVCON opportunities.
        </p>
      </div>
      <Notice notice={sp.notice} error={sp.error} />

      <Card id="reports">
        <h2 className="font-display text-lg font-bold text-white">Member reports ({reports.length} open)</h2>
        {reports.length === 0 ? (
          <p className="mt-2 text-xs text-slate-400">No open reports.</p>
        ) : (
          <ul className="mt-3 divide-y divide-white/10">
            {reports.map((r) => (
              <li key={r.id} className="flex flex-col justify-between gap-2 py-3 sm:flex-row sm:items-center">
                <div className="text-xs">
                  <div className="font-semibold text-white">{r.title}</div>
                  <div className="text-slate-300">{r.reason}{r.note ? `: ${r.note}` : ""} · reported by {r.reporter} · {formatInZone(r.created_at, "America/Chicago")}</div>
                </div>
                <div className="flex gap-2">
                  <form action={resolveOpportunityReport}><input type="hidden" name="reportId" value={r.id} /><input type="hidden" name="status" value="resolved" /><SubmitButton size="sm">Resolved</SubmitButton></form>
                  <form action={resolveOpportunityReport}><input type="hidden" name="reportId" value={r.id} /><input type="hidden" name="status" value="dismissed" /><SubmitButton size="sm" variant="outline">Dismiss</SubmitButton></form>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card>
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
          <div>
            <h2 className="font-display text-lg font-bold text-white">EVOGOVCON Opportunity Feed</h2>
            <p className="mt-1 text-xs text-slate-400">
              EVOGOVCON pushes curated solicitations here automatically. Re-sent items update in place, withdrawn items are hidden, and listings disappear after their response deadline.
            </p>
          </div>
          <Badge tone={feedConfigured ? "green" : "amber"}>
            {feedConfigured ? "Feed Enabled" : "Feed Not Configured"}
          </Badge>
        </div>
        <dl className="mt-4 grid gap-3 text-xs sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-lg border border-white/10 p-3">
            <dt className="text-slate-400">Publishing</dt>
            <dd className="mt-1 font-semibold text-white">
              {autoPublish ? "Automatic" : "Admin approval required"}
            </dd>
          </div>
          <div className="rounded-lg border border-white/10 p-3">
            <dt className="text-slate-400">Awaiting approval</dt>
            <dd className="mt-1 font-semibold text-white">{feedCount("pending")}</dd>
          </div>
          <div className="rounded-lg border border-white/10 p-3">
            <dt className="text-slate-400">Live from feed</dt>
            <dd className="mt-1 font-semibold text-white">{feedCount("approved")}</dd>
          </div>
          <div className="rounded-lg border border-white/10 p-3">
            <dt className="text-slate-400">Last update received</dt>
            <dd className="mt-1 font-semibold text-white">
              {lastReceived ? new Date(lastReceived).toLocaleString() : "Never"}
            </dd>
          </div>
        </dl>
        <p className="mt-4 break-all text-[11px] text-slate-400">
          Endpoint: <code className="text-slate-200">POST {siteUrl}{FEED_PATH}</code>
          {!feedConfigured &&
            " · Set EVOGOVCON_FEED_SECRET (32+ characters) on the server to enable it."}
        </p>
      </Card>

      <AdminOpportunityForm />

      <Card>
        <h2 className="font-display text-lg font-bold text-white">
          All Opportunity Submissions ({items.length})
        </h2>
        <div className="mt-4 divide-y divide-white/10">
          {items.map((item) => (
            <div
              key={item.id}
              className="flex flex-col justify-between gap-3 py-4 sm:flex-row sm:items-center"
            >
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge
                    tone={
                      item.status === "approved"
                        ? "green"
                        : item.status === "pending"
                          ? "amber"
                          : "muted"
                    }
                  >
                    {item.source_type === "evogovcon" && item.status === "expired"
                      ? "WITHDRAWN"
                      : item.status.toUpperCase()}
                  </Badge>
                  {item.external_source_id && <Badge tone="teal">EVOGOVCON Feed</Badge>}
                  <Badge tone="cyan">
                    {item.category.replace(/_/g, " ").toUpperCase()}
                  </Badge>
                  <span className="text-xs text-slate-400">
                    Source: {item.source_type.toUpperCase()}
                    {item.business_name ? ` (${item.business_name})` : ""}
                  </span>
                </div>
                <div className="mt-1.5 font-semibold text-white">{item.title}</div>
                <p className="mt-1 text-xs text-slate-300">{item.summary}</p>
                <p className="mt-1 text-[11px] text-slate-400">
                  {item.closed_at ? <span className="font-semibold text-amber-300">Closed {formatInZone(item.closed_at, item.deadline_tz)}{item.closed_reason ? ` (${item.closed_reason})` : ""} · </span> : null}
                  {item.deadline_at ? `Deadline ${formatInZone(item.deadline_at, item.deadline_tz)} · ` : ""}
                  {item.amended_at ? `Amended ${formatInZone(item.amended_at, item.deadline_tz)} · ` : ""}
                  {Number(item.linked_teams)} linked team(s)
                </p>
                <details className="mt-2">
                  <summary className="cursor-pointer text-xs font-semibold text-[#22C8E5]">Edit details, amend or close</summary>
                  <form action={amendOpportunity} className="mt-2 grid gap-2 sm:grid-cols-3">
                    <input type="hidden" name="opportunityId" value={item.id} />
                    <Field label="Issuer" htmlFor={`is-${item.id}`}><input id={`is-${item.id}`} name="issuer" defaultValue={item.issuer ?? ""} className={inputClass} /></Field>
                    <Field label="Estimated value" htmlFor={`ev-${item.id}`}><input id={`ev-${item.id}`} name="estimatedValue" inputMode="decimal" defaultValue={item.estimated_value ?? ""} className={inputClass} /></Field>
                    <Field label="Currency" htmlFor={`cu-${item.id}`}><input id={`cu-${item.id}`} name="currency" maxLength={3} defaultValue={item.currency ?? "USD"} className={inputClass} /></Field>
                    <Field label="Deadline (local time)" htmlFor={`dl-${item.id}`}><input id={`dl-${item.id}`} type="datetime-local" name="deadline" defaultValue={item.deadline_at ? utcToZonedLocal(item.deadline_at, item.deadline_tz ?? "America/Chicago") : ""} className={inputClass} /></Field>
                    <Field label="Time zone" htmlFor={`tz-${item.id}`}>
                      <select id={`tz-${item.id}`} name="deadlineTz" defaultValue={item.deadline_tz ?? "America/Chicago"} className={inputClass}>
                        {COMMON_TIME_ZONES.map((z) => <option key={z} value={z}>{z}</option>)}
                      </select>
                    </Field>
                    <Field label="Teaming" htmlFor={`tp-${item.id}`}>
                      <select id={`tp-${item.id}`} name="teamingPolicy" defaultValue={item.teaming_policy ?? "open"} className={inputClass}>
                        <option value="open">Open</option><option value="invite_only">Invitation only</option><option value="no_teaming">No teaming</option>
                      </select>
                    </Field>
                    <Field label="Listing kind" htmlFor={`lk-${item.id}`}>
                      <select id={`lk-${item.id}`} name="listingKind" defaultValue={item.listing_kind ?? "open"} className={inputClass}>
                        <option value="open">Open solicitation</option><option value="forecast">Forecast</option><option value="historical_award">Historical award</option>
                      </select>
                    </Field>
                    <Field label="Application instructions" htmlFor={`ai-${item.id}`} className="sm:col-span-2"><input id={`ai-${item.id}`} name="applicationInstructions" defaultValue={item.application_instructions ?? ""} className={inputClass} /></Field>
                    <Field label="Amendment note (notifies linked teams)" htmlFor={`an-${item.id}`} className="sm:col-span-3"><input id={`an-${item.id}`} name="amendmentNote" className={inputClass} /></Field>
                    <div><SubmitButton size="sm">Save details</SubmitButton></div>
                  </form>
                  {item.closed_at ? (
                    <form action={reopenOpportunity} className="mt-2"><input type="hidden" name="opportunityId" value={item.id} /><SubmitButton size="sm" variant="outline">Reopen</SubmitButton></form>
                  ) : (
                    <form action={closeOpportunity} className="mt-2 flex flex-wrap items-end gap-2">
                      <input type="hidden" name="opportunityId" value={item.id} />
                      <Field label="Close reason" htmlFor={`cr-${item.id}`}><input id={`cr-${item.id}`} name="reason" className={inputClass} /></Field>
                      <SubmitButton size="sm" variant="outline">Close listing</SubmitButton>
                    </form>
                  )}
                </details>
              </div>
              <div className="flex shrink-0 gap-2">
                {item.status !== "approved" && (
                  <form action={moderateOpportunity.bind(null, item.id, "approved")}>
                    <Button type="submit" size="sm">
                      Approve
                    </Button>
                  </form>
                )}
                {item.status !== "archived" && (
                  <form action={moderateOpportunity.bind(null, item.id, "archived")}>
                    <Button type="submit" size="sm" variant="outline">
                      Archive
                    </Button>
                  </form>
                )}
              </div>
            </div>
          ))}
          {items.length === 0 && (
            <p className="py-6 text-xs text-slate-400">
              No opportunities submitted yet.
            </p>
          )}
        </div>
      </Card>
    </div>
  );
}
