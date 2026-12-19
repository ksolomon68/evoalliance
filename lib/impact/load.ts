import "server-only";
import { query, queryOne } from "@/lib/db/mysql";
import { buildImpactReport, inRange, type Evidence, type ImpactReport, type ReportInput } from "@/lib/services/impact-report";

export type ImpactScope = { orgId: string; memberId: string | null; from: Date | null; to: Date | null };

export type ImpactDetail = {
  report: ImpactReport;
  awards: { id: string; pursuitId: string; title: string; amount: number; currency: string; evidence: Evidence; awardedAt: Date }[];
  shares: { awardId: string; memberId: string; business: string; amount: number; currency: string; evidence: Evidence }[];
  receipts: { id: string; awardId: string; memberId: string; amount: number; currency: string; evidence: Evidence; receivedAt: Date; title: string }[];
};

/** Parses YYYY-MM-DD bounds; `to` is inclusive of the whole day (UTC). */
export function parseRange(from?: string, to?: string): { from: Date | null; to: Date | null } {
  const ok = (s?: string) => (s && /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null);
  const f = ok(from);
  const t = ok(to);
  return { from: f ? new Date(`${f}T00:00:00Z`) : null, to: t ? new Date(`${t}T23:59:59Z`) : null };
}

/**
 * Builds an impact report.
 * - memberId set: one firm's view. Teams it actively belongs to; award totals of those teams (counted once);
 *   only its own share and its own receipts (the visibility rule in visibleFinancials).
 * - memberId null: organization-wide administrator view of every team, award, share and receipt.
 */
export async function loadImpact(scope: ImpactScope): Promise<ImpactDetail> {
  const { orgId, memberId, from, to } = scope;
  const teamFilter = memberId
    ? `AND EXISTS (SELECT 1 FROM team_members tm WHERE tm.pursuit_id = p.id AND tm.member_id = ? AND tm.status = 'active')`
    : "";
  const params = memberId ? [orgId, memberId] : [orgId];

  const pursuits = await query<{
    id: string; title: string; status: string; estimated_value: string | null; currency: string | null;
    proposed_amount: string | null; proposed_currency: string | null; submitted_at: Date | null; created_at: Date; members: number;
  }>(
    `SELECT p.id, p.title, p.status, p.estimated_value, p.currency, p.proposed_amount, p.proposed_currency, p.submitted_at, p.created_at,
            (SELECT COUNT(*) FROM team_members x WHERE x.pursuit_id = p.id AND x.status = 'active') AS members
     FROM team_pursuits p WHERE p.org_id = ? ${teamFilter}`,
    params
  );
  const ids = pursuits.map((p) => p.id);
  const ph = ids.map(() => "?").join(",");
  const titleOf = new Map(pursuits.map((p) => [p.id, p.title]));

  const awardRows = ids.length
    ? await query<{ id: string; pursuit_id: string; awarded_amount: string; currency: string; evidence_status: Evidence; awarded_at: Date }>(
        `SELECT id, pursuit_id, awarded_amount, currency, evidence_status, awarded_at FROM pursuit_awards WHERE pursuit_id IN (${ph})`,
        ids
      )
    : [];
  const awards = awardRows
    .filter((a) => !(from || to) || inRange(a.awarded_at, from, to))
    .map((a) => ({ id: a.id, pursuitId: a.pursuit_id, title: titleOf.get(a.pursuit_id) ?? "", amount: Number(a.awarded_amount), currency: a.currency, evidence: a.evidence_status, awardedAt: a.awarded_at }));
  const awardIds = awards.map((a) => a.id);
  const aph = awardIds.map(() => "?").join(",");
  const awardTitle = new Map(awards.map((a) => [a.id, a.title]));

  const shareRows = awardIds.length
    ? await query<{ award_id: string; member_id: string; business_name: string; share_amount: string; currency: string; evidence_status: Evidence }>(
        `SELECT s.award_id, s.member_id, m.business_name, s.share_amount, s.currency, s.evidence_status
         FROM award_member_shares s INNER JOIN members m ON m.id = s.member_id
         WHERE s.award_id IN (${aph}) ${memberId ? "AND s.member_id = ?" : ""}`,
        memberId ? [...awardIds, memberId] : awardIds
      )
    : [];
  const receiptRows = awardIds.length
    ? await query<{ id: string; award_id: string; member_id: string; amount: string; currency: string; evidence_status: Evidence; received_at: Date }>(
        `SELECT id, award_id, member_id, amount, currency, evidence_status, received_at FROM award_receipts
         WHERE award_id IN (${aph}) ${memberId ? "AND member_id = ?" : ""}`,
        memberId ? [...awardIds, memberId] : awardIds
      )
    : [];

  const connFilter = memberId ? "AND (requester_member_id = ? OR recipient_member_id = ?)" : "";
  const connParams = memberId ? [orgId, memberId, memberId] : [orgId];
  const dateSql = (col: string) => `${from ? ` AND ${col} >= ?` : ""}${to ? ` AND ${col} <= ?` : ""}`;
  const dateParams = [...(from ? [from] : []), ...(to ? [to] : [])];
  const [introReq, introAcc, meetings] = await Promise.all([
    queryOne<{ n: number }>(
      `SELECT COUNT(*) AS n FROM business_connections WHERE org_id = ? ${memberId ? "AND requester_member_id = ?" : ""}${dateSql("created_at")}`,
      [...(memberId ? [orgId, memberId] : [orgId]), ...dateParams]
    ),
    queryOne<{ n: number }>(
      `SELECT COUNT(*) AS n FROM business_connections WHERE org_id = ? AND status = 'accepted' ${connFilter}${dateSql("COALESCE(responded_at, created_at)")}`,
      [...connParams, ...dateParams]
    ),
    queryOne<{ n: number }>(
      `SELECT COUNT(*) AS n FROM meeting_rsvps r INNER JOIN meetings mt ON mt.id = r.meeting_id
       WHERE r.org_id = ? ${memberId ? "AND r.member_id = ?" : ""} AND mt.starts_at < NOW()${dateSql("mt.starts_at")}`,
      [...(memberId ? [orgId, memberId] : [orgId]), ...dateParams]
    ),
  ]);

  const scopedPursuits = pursuits.filter((p) => !(from || to) || inRange(p.created_at, from, to) || inRange(p.submitted_at, from, to));
  const input: ReportInput = {
    introductionsRequested: Number(introReq?.n ?? 0),
    introductionsAccepted: Number(introAcc?.n ?? 0),
    meetingsHeld: Number(meetings?.n ?? 0),
    collaborationsStarted: scopedPursuits.filter((p) => Number(p.members) >= 2).length,
    teams: scopedPursuits.length,
    pursuits: scopedPursuits.map((p) => ({
      id: p.id, status: p.status, estimatedValue: p.estimated_value === null ? null : Number(p.estimated_value), currency: p.currency,
      proposedAmount: p.proposed_amount === null ? null : Number(p.proposed_amount), proposedCurrency: p.proposed_currency, submittedAt: p.submitted_at,
    })),
    awards: awards.map((a) => ({ id: a.id, pursuitId: a.pursuitId, amount: a.amount, currency: a.currency, evidence: a.evidence, awardedAt: a.awardedAt })),
    shares: shareRows.map((s) => ({ awardId: s.award_id, memberId: s.member_id, amount: Number(s.share_amount), currency: s.currency, evidence: s.evidence_status })),
    receipts: receiptRows
      .filter((r) => !(from || to) || inRange(r.received_at, from, to))
      .map((r) => ({ id: r.id, awardId: r.award_id, memberId: r.member_id, amount: Number(r.amount), currency: r.currency, evidence: r.evidence_status, receivedAt: r.received_at })),
  };

  return {
    report: buildImpactReport(input),
    awards,
    shares: shareRows.map((s) => ({ awardId: s.award_id, memberId: s.member_id, business: s.business_name, amount: Number(s.share_amount), currency: s.currency, evidence: s.evidence_status })),
    receipts: input.receipts.map((r) => ({ ...r, receivedAt: new Date(r.receivedAt), title: awardTitle.get(r.awardId) ?? "" })),
  };
}
