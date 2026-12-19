/**
 * Business impact report aggregation (pure).
 *
 * Amounts are kept in separate buckets and never inferred from one another:
 * pipeline estimates, proposed amounts, awarded amounts, member allocations
 * (shares) and actual receipts. Totals are per currency. Awards are
 * de-duplicated by award id, so an award shared by several firms is counted
 * once. Each viewer only receives the share and receipt rows they may see;
 * filtering happens before calling this function (see visibleFinancials()).
 */

export type Evidence = "self_reported" | "documented" | "verified";

export type ReportInput = {
  introductionsRequested: number;
  introductionsAccepted: number;
  meetingsHeld: number;
  collaborationsStarted: number;
  teams: number;
  pursuits: { id: string; status: string; estimatedValue: number | null; currency: string | null; proposedAmount: number | null; proposedCurrency: string | null; submittedAt: string | Date | null }[];
  awards: { id: string; pursuitId: string; amount: number; currency: string; evidence: Evidence; awardedAt: string | Date }[];
  shares: { awardId: string; memberId: string; amount: number; currency: string; evidence: Evidence }[];
  receipts: { id: string; awardId: string; memberId: string; amount: number; currency: string; evidence: Evidence; receivedAt: string | Date }[];
};

export type MoneyByCurrency = Record<string, number>;

export type ImpactReport = {
  counts: {
    introductionsRequested: number;
    introductionsAccepted: number;
    meetingsHeld: number;
    collaborationsStarted: number;
    teams: number;
    opportunitiesPursued: number;
    proposalsSubmitted: number;
    confirmedAwards: number;
  };
  pipelineEstimate: MoneyByCurrency;
  proposed: MoneyByCurrency;
  awarded: MoneyByCurrency;
  memberShares: MoneyByCurrency;
  receipts: MoneyByCurrency;
  evidence: { awards: Record<Evidence, number>; receipts: Record<Evidence, number> };
};

function add(bucket: MoneyByCurrency, currency: string | null | undefined, amount: number | null | undefined) {
  if (amount === null || amount === undefined || !Number.isFinite(Number(amount))) return;
  const c = (currency || "USD").toUpperCase();
  bucket[c] = Math.round(((bucket[c] ?? 0) + Number(amount)) * 100) / 100;
}

const PURSUED = new Set([
  "active_pursuit", "proposal_development", "submitted", "under_review", "awarded", "not_awarded", "completed",
]);

export function inRange(d: string | Date | null | undefined, from?: Date | null, to?: Date | null): boolean {
  if (!d) return false;
  const t = (d instanceof Date ? d : new Date(d)).getTime();
  if (from && t < from.getTime()) return false;
  if (to && t > to.getTime()) return false;
  return true;
}

export function buildImpactReport(input: ReportInput): ImpactReport {
  const pipelineEstimate: MoneyByCurrency = {};
  const proposed: MoneyByCurrency = {};
  const awarded: MoneyByCurrency = {};
  const memberShares: MoneyByCurrency = {};
  const receipts: MoneyByCurrency = {};
  const evAwards: Record<Evidence, number> = { self_reported: 0, documented: 0, verified: 0 };
  const evReceipts: Record<Evidence, number> = { self_reported: 0, documented: 0, verified: 0 };

  const awardedPursuits = new Set(input.awards.map((a) => a.pursuitId));
  for (const p of input.pursuits) {
    // Pipeline = estimates for pursuits still open (not awarded/lost/withdrawn).
    if (!["awarded", "not_awarded", "withdrawn", "archived", "completed"].includes(p.status) && !awardedPursuits.has(p.id)) {
      add(pipelineEstimate, p.currency, p.estimatedValue);
    }
    if (p.submittedAt) add(proposed, p.proposedCurrency, p.proposedAmount);
  }
  const seenAwards = new Set<string>();
  for (const a of input.awards) {
    if (seenAwards.has(a.id)) continue;
    seenAwards.add(a.id);
    add(awarded, a.currency, a.amount);
    evAwards[a.evidence]++;
  }
  const seenShares = new Set<string>();
  for (const s of input.shares) {
    const k = `${s.awardId}:${s.memberId}`;
    if (seenShares.has(k)) continue;
    seenShares.add(k);
    add(memberShares, s.currency, s.amount);
  }
  const seenReceipts = new Set<string>();
  for (const r of input.receipts) {
    if (seenReceipts.has(r.id)) continue;
    seenReceipts.add(r.id);
    add(receipts, r.currency, r.amount);
    evReceipts[r.evidence]++;
  }

  return {
    counts: {
      introductionsRequested: input.introductionsRequested,
      introductionsAccepted: input.introductionsAccepted,
      meetingsHeld: input.meetingsHeld,
      collaborationsStarted: input.collaborationsStarted,
      teams: input.teams,
      opportunitiesPursued: input.pursuits.filter((p) => PURSUED.has(p.status)).length,
      proposalsSubmitted: input.pursuits.filter((p) => !!p.submittedAt).length,
      confirmedAwards: seenAwards.size,
    },
    pipelineEstimate,
    proposed,
    awarded,
    memberShares,
    receipts,
    evidence: { awards: evAwards, receipts: evReceipts },
  };
}

/**
 * Financial visibility rule:
 * - award total: every active team member.
 * - shares: a firm sees its own share; team owner/administrators see all shares.
 * - receipts: only the firm that received the money.
 */
export function visibleFinancials<S extends { memberId: string }, R extends { memberId: string }>(
  viewerMemberId: string,
  isTeamManager: boolean,
  shares: S[],
  receiptsList: R[]
): { shares: S[]; receipts: R[] } {
  return {
    shares: isTeamManager ? shares : shares.filter((s) => s.memberId === viewerMemberId),
    receipts: receiptsList.filter((r) => r.memberId === viewerMemberId),
  };
}

export function formatMoney(b: MoneyByCurrency): string {
  const keys = Object.keys(b);
  if (keys.length === 0) return "—";
  return keys
    .sort()
    .map((c) => {
      try {
        return new Intl.NumberFormat("en-US", { style: "currency", currency: c, maximumFractionDigits: 0 }).format(b[c]);
      } catch {
        return `${c} ${b[c].toLocaleString("en-US")}`;
      }
    })
    .join(" + ");
}

export function toCsv(rows: (string | number | null | undefined)[][]): string {
  return rows
    .map((r) =>
      r
        .map((v) => {
          const s = v === null || v === undefined ? "" : String(v);
          // Neutralise spreadsheet formula injection (numbers are left as-is).
          const safe = typeof v !== "number" && /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
          return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
        })
        .join(",")
    )
    .join("\n");
}
