import "server-only";
import { formatMoney, toCsv } from "@/lib/services/impact-report";
import type { PdfLine } from "@/lib/services/simple-pdf";
import type { ImpactDetail } from "@/lib/impact/load";

const EVIDENCE_NOTE =
  "Evidence labels: self_reported = entered by a member; documented = evidence on file, not independently checked; verified = checked by EVOALLIANCE staff.";

function d(x: Date | string) {
  return new Date(x).toISOString().slice(0, 10);
}

export function impactCsv(title: string, rangeLabel: string, detail: ImpactDetail): string {
  const r = detail.report;
  const rows: (string | number | null)[][] = [
    ["Report", title],
    ["Period", rangeLabel],
    ["Generated", new Date().toISOString()],
    [],
    ["Metric", "Value"],
    ["Introductions requested", r.counts.introductionsRequested],
    ["Introductions accepted", r.counts.introductionsAccepted],
    ["Meetings attended", r.counts.meetingsHeld],
    ["Teams", r.counts.teams],
    ["Collaborations (teams with 2+ firms)", r.counts.collaborationsStarted],
    ["Opportunities pursued", r.counts.opportunitiesPursued],
    ["Proposals submitted", r.counts.proposalsSubmitted],
    ["Confirmed awards", r.counts.confirmedAwards],
    [],
    ["Money (kept separate; never summed across categories)", "Currency", "Amount"],
  ];
  const money: [string, Record<string, number>][] = [
    ["Pipeline estimate (open pursuits)", r.pipelineEstimate],
    ["Proposed value (submitted)", r.proposed],
    ["Awarded contract value (each award once)", r.awarded],
    ["Member share of awards", r.memberShares],
    ["Payments received", r.receipts],
  ];
  for (const [label, b] of money) {
    const keys = Object.keys(b);
    if (keys.length === 0) rows.push([label, "", 0]);
    for (const c of keys.sort()) rows.push([label, c, b[c]]);
  }
  rows.push([], ["Awards", "Team", "Awarded on", "Currency", "Amount", "Evidence"]);
  for (const a of detail.awards) rows.push(["award", a.title, d(a.awardedAt), a.currency, a.amount, a.evidence]);
  rows.push([], ["Shares", "Business", "Award team", "Currency", "Amount", "Evidence"]);
  const titleOf = new Map(detail.awards.map((a) => [a.id, a.title]));
  for (const s of detail.shares) rows.push(["share", s.business, titleOf.get(s.awardId) ?? "", s.currency, s.amount, s.evidence]);
  rows.push([], ["Receipts", "Award team", "Received on", "Currency", "Amount", "Evidence"]);
  for (const x of detail.receipts) rows.push(["receipt", x.title, d(x.receivedAt), x.currency, x.amount, x.evidence]);
  rows.push([], [EVIDENCE_NOTE]);
  return toCsv(rows);
}

export function impactPdfLines(title: string, rangeLabel: string, detail: ImpactDetail): PdfLine[] {
  const r = detail.report;
  const titleOf = new Map(detail.awards.map((a) => [a.id, a.title]));
  const lines: PdfLine[] = [
    { text: title, bold: true, size: 16 },
    `Period: ${rangeLabel}   Generated: ${new Date().toISOString().slice(0, 16).replace("T", " ")} UTC`,
    "",
    { text: "Activity", bold: true, size: 12 },
    `Introductions requested: ${r.counts.introductionsRequested}   accepted: ${r.counts.introductionsAccepted}`,
    `Meetings attended: ${r.counts.meetingsHeld}`,
    `Teams: ${r.counts.teams}   collaborations (2+ firms): ${r.counts.collaborationsStarted}`,
    `Opportunities pursued: ${r.counts.opportunitiesPursued}   proposals submitted: ${r.counts.proposalsSubmitted}   confirmed awards: ${r.counts.confirmedAwards}`,
    "",
    { text: "Money (each category is separate and never added together)", bold: true, size: 12 },
    `Pipeline estimate (open pursuits): ${formatMoney(r.pipelineEstimate)}`,
    `Proposed value: ${formatMoney(r.proposed)}`,
    `Awarded contract value: ${formatMoney(r.awarded)}`,
    `Member share of awards: ${formatMoney(r.memberShares)}`,
    `Payments received: ${formatMoney(r.receipts)}`,
    `Award evidence: ${r.evidence.awards.verified} verified, ${r.evidence.awards.documented} documented, ${r.evidence.awards.self_reported} self-reported`,
    "",
    { text: "Awards", bold: true, size: 12 },
    ...(detail.awards.length ? detail.awards.map((a) => `${d(a.awardedAt)}  ${a.title}: ${formatMoney({ [a.currency]: a.amount })} (${a.evidence})`) : ["None recorded."]),
    "",
    { text: "Shares", bold: true, size: 12 },
    ...(detail.shares.length ? detail.shares.map((s) => `${s.business} on ${titleOf.get(s.awardId) ?? ""}: ${formatMoney({ [s.currency]: s.amount })} (${s.evidence})`) : ["None visible."]),
    "",
    { text: "Payments received", bold: true, size: 12 },
    ...(detail.receipts.length ? detail.receipts.map((x) => `${d(x.receivedAt)}  ${x.title}: ${formatMoney({ [x.currency]: x.amount })} (${x.evidence})`) : ["None recorded."]),
    "",
    { text: EVIDENCE_NOTE, size: 8 },
  ];
  return lines;
}
