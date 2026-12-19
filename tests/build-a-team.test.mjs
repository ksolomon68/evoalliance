import { test } from "node:test";
import assert from "node:assert/strict";
import { computeCoverage } from "../lib/services/coverage.ts";
import { rankPartners, scorePartner, DEFAULT_FACTOR_WEIGHTS } from "../lib/services/team-matching.ts";
import { resolveCapability, resolveCapabilities } from "../lib/services/capabilities.ts";
import {
  teamCan,
  canTransition,
  effectiveInvitationStatus,
  isRecruitable,
} from "../lib/services/team-permissions.ts";
import { buildImpactReport, visibleFinancials, toCsv, formatMoney } from "../lib/services/impact-report.ts";
import { computeAssessment } from "../lib/services/growth-assessment.ts";
import { rankActions } from "../lib/services/next-action.ts";

const LEAD = "lead";
const reqs = ["r1", "r2", "r3", "r4", "r5", "r6"].map((id) => ({
  id,
  label: id,
  importance: "mandatory",
}));

// ---------- Coverage regression example from the brief ----------

test("coverage: two of six confirmed = 33.3%", () => {
  const claims = [
    { requirementId: "r1", memberId: LEAD, status: "confirmed" },
    { requirementId: "r2", memberId: LEAD, status: "confirmed" },
  ];
  const s = computeCoverage(reqs, claims, { ownerMemberId: LEAD, activeMemberIds: [] });
  assert.equal(s.confirmedScore, 33.3);
  assert.equal(s.mandatoryGaps.length, 4);
});

test("coverage: inviting a firm that could cover two more leaves 33.3%", () => {
  const claims = [
    { requirementId: "r1", memberId: LEAD, status: "confirmed" },
    { requirementId: "r2", memberId: LEAD, status: "confirmed" },
  ];
  const s = computeCoverage(reqs, claims, {
    ownerMemberId: LEAD,
    activeMemberIds: [],
    prospectMemberIds: ["firmA"],
    prospectCoverage: { r3: ["firmA"], r4: ["firmA"] },
  });
  assert.equal(s.confirmedScore, 33.3);
  assert.equal(s.possibleScore, 66.7);
});

test("coverage: invited firm with confirmed claims but not accepted does not count", () => {
  const claims = [
    { requirementId: "r1", memberId: LEAD, status: "confirmed" },
    { requirementId: "r2", memberId: LEAD, status: "confirmed" },
    { requirementId: "r3", memberId: "firmA", status: "confirmed" },
  ];
  const s = computeCoverage(reqs, claims, { ownerMemberId: LEAD, activeMemberIds: [], prospectMemberIds: ["firmA"] });
  assert.equal(s.confirmedScore, 33.3);
});

test("coverage: acceptance plus confirmation of both raises to 66.7%", () => {
  const claims = [
    { requirementId: "r1", memberId: LEAD, status: "confirmed" },
    { requirementId: "r2", memberId: LEAD, status: "confirmed" },
    { requirementId: "r3", memberId: "firmA", status: "confirmed" },
    { requirementId: "r4", memberId: "firmA", status: "confirmed" },
  ];
  const s = computeCoverage(reqs, claims, { ownerMemberId: LEAD, activeMemberIds: ["firmA"] });
  assert.equal(s.confirmedScore, 66.7);
});

test("coverage: accepted but unconfirmed claim stays potential", () => {
  const claims = [{ requirementId: "r3", memberId: "firmA", status: "claimed" }];
  const s = computeCoverage(reqs, claims, { ownerMemberId: LEAD, activeMemberIds: ["firmA"] });
  assert.equal(s.confirmedScore, 0);
  assert.equal(s.byState.potential.length, 1);
});

test("coverage: second firm confirming the same items leaves 66.7% (counted once)", () => {
  const claims = [
    { requirementId: "r1", memberId: LEAD, status: "confirmed" },
    { requirementId: "r2", memberId: LEAD, status: "confirmed" },
    { requirementId: "r3", memberId: "firmA", status: "confirmed" },
    { requirementId: "r4", memberId: "firmA", status: "confirmed" },
    { requirementId: "r3", memberId: "firmB", status: "confirmed" },
    { requirementId: "r4", memberId: "firmB", status: "confirmed" },
  ];
  const s = computeCoverage(reqs, claims, { ownerMemberId: LEAD, activeMemberIds: ["firmA", "firmB"] });
  assert.equal(s.confirmedScore, 66.7);
  assert.deepEqual(s.requirements.find((r) => r.requirementId === "r3").confirmedBy, ["firmA", "firmB"]);
});

test("coverage: recomputes when a participant leaves", () => {
  const claims = [
    { requirementId: "r1", memberId: LEAD, status: "confirmed" },
    { requirementId: "r2", memberId: LEAD, status: "confirmed" },
    { requirementId: "r3", memberId: "firmA", status: "confirmed" },
    { requirementId: "r4", memberId: "firmA", status: "confirmed" },
  ];
  const s = computeCoverage(reqs, claims, { ownerMemberId: LEAD, activeMemberIds: [] });
  assert.equal(s.confirmedScore, 33.3);
});

test("coverage: expired evidence stops counting", () => {
  const claims = [
    { requirementId: "r1", memberId: LEAD, status: "confirmed", evidenceExpiresAt: "2026-01-01" },
    { requirementId: "r2", memberId: LEAD, status: "confirmed", evidenceExpiresAt: "2027-01-01" },
  ];
  const s = computeCoverage(reqs, claims, { ownerMemberId: LEAD, activeMemberIds: [], now: new Date("2026-06-01") });
  assert.equal(s.confirmedScore, 16.7);
  assert.equal(s.byState.unknown.length, 1);
});

test("coverage: optional excluded from score; no scorable items = Assessment pending", () => {
  const s = computeCoverage([{ id: "o", label: "o", importance: "optional" }], [{ requirementId: "o", memberId: LEAD, status: "confirmed" }], { ownerMemberId: LEAD, activeMemberIds: [] });
  assert.equal(s.confirmedScore, null);
  assert.equal(s.label, "Assessment pending");
  assert.deepEqual(s.optional, { total: 1, confirmed: 1 });
});

test("coverage: weights apply and lead-only requirement cannot be covered by a partner", () => {
  const r = [
    { id: "a", label: "Bonding", importance: "mandatory", weight: 3, holderScope: "lead" },
    { id: "b", label: "HVAC", importance: "preferred", weight: 1 },
  ];
  const claims = [
    { requirementId: "a", memberId: "firmA", status: "confirmed" },
    { requirementId: "b", memberId: "firmA", status: "confirmed" },
  ];
  const s = computeCoverage(r, claims, { ownerMemberId: LEAD, activeMemberIds: ["firmA"] });
  assert.equal(s.confirmedScore, 25);
  assert.equal(s.mandatoryGaps[0].requirementId, "a");
});

// ---------- Matching ----------

const ctx = {
  ownerMemberId: LEAD,
  viewerMemberId: LEAD,
  location: "Dallas",
  qualifications: ["TECL electrical license"],
  requirements: [
    { id: "e", label: "Electrical", capabilityId: "electrical", importance: "mandatory", weight: 1, holderScope: "team", confirmed: false },
    { id: "p", label: "Plumbing", capabilityId: "plumbing", importance: "mandatory", weight: 1, holderScope: "team", confirmed: false },
  ],
  teamMemberIds: [],
  dismissedMemberIds: [],
};
const base = {
  serviceAreas: [],
  locations: [],
  remoteAvailable: null,
  availability: "unknown",
  willingToJoin: null,
  partnershipInterests: [],
  credentials: [],
  visibilityLevel: "members_only",
  openToIntroductions: true,
};

test("matching: weights sum to 100", () => {
  assert.equal(Object.values(DEFAULT_FACTOR_WEIGHTS).reduce((a, b) => a + b, 0), 100);
});

test("matching: sparse profile does not outrank a documented one", () => {
  const sparse = { ...base, memberId: "s", businessName: "Sparse Electric", capabilityIds: ["electrical"] };
  const documented = {
    ...base,
    memberId: "d",
    businessName: "Documented Electric",
    capabilityIds: ["electrical"],
    serviceAreas: ["Dallas-Fort Worth"],
    availability: "available_now",
    willingToJoin: true,
    credentials: [
      { title: "TECL electrical license", kind: "license", capabilityId: "electrical", evidenceStatus: "verified", expiresAt: "2030-01-01" },
      { title: "School wiring", kind: "past_project", capabilityId: "electrical", evidenceStatus: "documented" },
    ],
  };
  const ranked = rankPartners([sparse, documented], ctx, { now: new Date("2026-12-01") });
  assert.equal(ranked[0].candidate.memberId, "d");
  assert.ok(ranked[1].evidenceCompleteness < ranked[0].evidenceCompleteness);
  assert.ok(ranked[1].fit < 50, `sparse fit ${ranked[1].fit}`);
});

test("matching: private, closed, dismissed and team members are filtered before ranking", () => {
  const mk = (id, extra) => ({ ...base, memberId: id, businessName: id, capabilityIds: ["electrical"], ...extra });
  const ranked = rankPartners(
    [mk("priv", { visibilityLevel: "private" }), mk("closed", { openToIntroductions: false }), mk("dis"), mk("team"), mk("ok")],
    { ...ctx, dismissedMemberIds: ["dis"], teamMemberIds: ["team"] }
  );
  assert.deepEqual(ranked.map((r) => r.candidate.memberId), ["ok"]);
});

test("matching: candidates covering nothing are not invented", () => {
  const ranked = rankPartners([{ ...base, memberId: "x", businessName: "X", capabilityIds: ["branding"] }], ctx);
  assert.equal(ranked.length, 0);
});

test("matching: expired credential is an unresolved disqualifier and missing credential stays visible", () => {
  const c = {
    ...base,
    memberId: "c",
    businessName: "C",
    capabilityIds: ["electrical"],
    credentials: [{ title: "TECL electrical license", kind: "license", evidenceStatus: "documented", expiresAt: "2025-01-01" }],
  };
  const s = scorePartner(c, ctx, DEFAULT_FACTOR_WEIGHTS, new Date("2026-12-01"));
  assert.ok(s.disqualifiers.some((d) => d.includes("Expired")));
  const cert = s.factors.find((f) => f.key === "certifications");
  assert.equal(cert.value, 0);
});

test("matching: inapplicable factors are renormalised out", () => {
  const c = { ...base, memberId: "c", businessName: "C", capabilityIds: ["electrical", "plumbing"], availability: "available_now", willingToJoin: true, credentials: [{ title: "x", kind: "past_project", capabilityId: "electrical", evidenceStatus: "verified" }, { title: "y", kind: "past_project", capabilityId: "plumbing", evidenceStatus: "verified" }] };
  const s = scorePartner(c, { ...ctx, location: null, qualifications: [] });
  assert.equal(s.factors.find((f) => f.key === "geography").value, "n/a");
  assert.equal(s.fit, 100);
  assert.equal(s.evidenceCompleteness, 100);
});

test("capabilities: synonyms resolve to stable ids; unknown stays custom", () => {
  const tax = [
    { id: "electrical", label: "Electrical contracting", sector: "construction", synonyms: ["electrician", "electrical contractor"] },
    { id: "hvac", label: "HVAC / mechanical", sector: "construction", synonyms: ["hvac", "heating"] },
  ];
  assert.equal(resolveCapability("Electrician", tax).id, "electrical");
  assert.equal(resolveCapability("commercial electrical contractor services", tax).id, "electrical");
  assert.deepEqual(resolveCapabilities(["HVAC", "Underwater welding"], tax), { ids: ["hvac"], unresolved: ["Underwater welding"] });
});

// ---------- Permissions and states ----------

test("permissions: role matrix", () => {
  assert.ok(teamCan("owner", "record_outcome"));
  assert.ok(teamCan("administrator", "invite"));
  assert.ok(!teamCan("proposal_manager", "invite"));
  assert.ok(teamCan("proposal_manager", "manage_tasks"));
  assert.ok(teamCan("contributor", "update_assigned_task"));
  assert.ok(!teamCan("contributor", "change_status"));
  assert.ok(teamCan("reviewer", "review"));
  assert.ok(!teamCan("observer", "comment"));
  assert.ok(!teamCan(null, "view"));
});

test("states: alliance cannot submit bids; transitions validated", () => {
  assert.ok(canTransition("draft", "recruiting", "opportunity"));
  assert.ok(!canTransition("draft", "awarded", "opportunity"));
  assert.ok(canTransition("under_review", "awarded", "opportunity"));
  assert.ok(!canTransition("active_pursuit", "submitted", "alliance"));
  assert.ok(canTransition("active_pursuit", "completed", "alliance"));
  assert.ok(!isRecruitable("submitted"));
});

test("invitations: open invitation past expiry is expired", () => {
  assert.equal(effectiveInvitationStatus("pending", "2026-01-01", new Date("2026-02-01")), "expired");
  assert.equal(effectiveInvitationStatus("accepted", "2026-01-01", new Date("2026-02-01")), "accepted");
});

// ---------- Impact regression example ----------

test("impact: $500k award shared $300k/$200k, $40k received", () => {
  const input = {
    introductionsRequested: 2, introductionsAccepted: 1, meetingsHeld: 1, collaborationsStarted: 1, teams: 1,
    pursuits: [{ id: "p", status: "awarded", estimatedValue: 450000, currency: "USD", proposedAmount: 500000, proposedCurrency: "USD", submittedAt: "2026-05-01" }],
    awards: [
      { id: "aw", pursuitId: "p", amount: 500000, currency: "USD", evidence: "documented", awardedAt: "2026-06-01" },
      { id: "aw", pursuitId: "p", amount: 500000, currency: "USD", evidence: "documented", awardedAt: "2026-06-01" },
    ],
    shares: [
      { awardId: "aw", memberId: "A", amount: 300000, currency: "USD", evidence: "self_reported" },
      { awardId: "aw", memberId: "B", amount: 200000, currency: "USD", evidence: "self_reported" },
    ],
    receipts: [{ id: "r1", awardId: "aw", memberId: "A", amount: 40000, currency: "USD", evidence: "documented", receivedAt: "2026-07-01" }],
  };
  const r = buildImpactReport(input);
  assert.deepEqual(r.awarded, { USD: 500000 });
  assert.deepEqual(r.receipts, { USD: 40000 });
  assert.deepEqual(r.pipelineEstimate, {}); // never inferred from an award
  assert.equal(r.counts.confirmedAwards, 1);
  assert.equal(r.counts.proposalsSubmitted, 1);

  const forB = visibleFinancials("B", false, input.shares, input.receipts);
  assert.deepEqual(forB.shares.map((s) => s.amount), [200000]);
  assert.equal(forB.receipts.length, 0);
  const forA = visibleFinancials("A", false, input.shares, input.receipts);
  assert.deepEqual(forA.receipts.map((s) => s.amount), [40000]);
  assert.equal(formatMoney(r.awarded), "$500,000");
});

test("csv: neutralises formula injection and quotes", () => {
  assert.equal(toCsv([["=SUM(A1)", 'a,"b"', -5]]), `'=SUM(A1),"a,""b""",-5`);
});

// ---------- Assessment and next action ----------

test("assessment: empty network gets a plan and a save-need action, no fabricated matches", () => {
  const r = computeAssessment(
    { services: "Bookkeeping", customers: "Restaurants", goals: ["partners"], collaboration: "both", missingCapabilities: "payroll" },
    { businessName: "New Co", capabilityCount: 1, credentialCount: 0, documentedOrVerifiedCount: 0, expiredCredentialCount: 0, pastProjectCount: 0, serviceAreaCount: 0, hasDescription: false, matchingOpportunityCount: 0, candidatePartnerCount: 0, activeTeamCount: 0 }
  );
  assert.equal(r.immediateAction.href, "/portal/growth#need");
  assert.ok(r.plan.length >= 4);
  assert.match(r.opportunitiesSummary, /No open opportunities/);
});

test("next action: invitation outranks growth task; dismissed and snoozed hidden", () => {
  const now = new Date("2026-12-01");
  const acts = [
    { key: "g", kind: "growth_task", title: "g", rationale: "", href: "/" },
    { key: "i", kind: "invitation", title: "i", rationale: "", href: "/" },
    { key: "o", kind: "opportunity", title: "o", rationale: "", href: "/" },
    { key: "s", kind: "deadline", title: "s", rationale: "", href: "/", dueAt: "2026-12-03" },
  ];
  const r = rankActions(acts, [{ key: "o", state: "dismissed" }, { key: "s", state: "snoozed", snoozedUntil: "2026-12-05" }], now);
  assert.deepEqual(r.map((a) => a.key), ["i", "g"]);
});

test("formatInZone renders a zoned timestamp without throwing", async () => {
  const { formatInZone } = await import("../lib/time.ts");
  const out = formatInZone(new Date("2027-01-15T18:00:00Z"), "America/Chicago");
  assert.match(out, /Jan 15, 2027/);
  assert.match(out, /12:00/);
  assert.match(out, /CST/);
  assert.equal(formatInZone(null, "UTC"), "—");
});

test("expired license for the gap capability is flagged even without named qualifications", () => {
  const now = new Date("2026-12-19T00:00:00Z");
  const ctx = {
    ownerMemberId: "lead", viewerMemberId: "lead", location: "Dallas-Fort Worth", qualifications: [],
    requirements: [{ id: "r1", label: "Electrical", capabilityId: "electrical", importance: "mandatory", weight: 1, holderScope: "team", confirmed: false }],
    teamMemberIds: [], dismissedMemberIds: [],
  };
  const base = { capabilityIds: ["electrical"], serviceAreas: ["Dallas-Fort Worth"], locations: [], remoteAvailable: null, availability: "available_now",
    willingToJoin: true, partnershipInterests: [], visibilityLevel: "members_only", openToIntroductions: true };
  const valid = scorePartner({ ...base, memberId: "a", businessName: "A", credentials: [{ title: "Master Electrician", kind: "license", capabilityId: "electrical", expiresAt: "2027-06-01", evidenceStatus: "documented" }] }, ctx, undefined, now);
  const lapsed = scorePartner({ ...base, memberId: "b", businessName: "B", credentials: [{ title: "Master Electrician", kind: "license", capabilityId: "electrical", expiresAt: "2026-11-01", evidenceStatus: "documented" }] }, ctx, undefined, now);
  assert.equal(valid.disqualifiers.length, 0);
  assert.match(lapsed.disqualifiers.join(" "), /Expired credential: Master Electrician/);
  assert.ok(lapsed.fit < valid.fit, `${lapsed.fit} < ${valid.fit}`);
});

test("simple PDF writer produces a valid PDF skeleton with escaped text", async () => {
  const { textPdf } = await import("../lib/services/simple-pdf.ts");
  const bytes = textPdf([{ text: "Report (draft)", bold: true }, "Line with \\ backslash", ...Array.from({ length: 80 }, (_, i) => `row ${i}`)]);
  const s = Buffer.from(bytes).toString("latin1");
  assert.ok(s.startsWith("%PDF-1.4"));
  assert.ok(s.trimEnd().endsWith("%%EOF"));
  assert.ok(s.includes("Report \\(draft\\)"));
  assert.match(s, /\/Count 2 /);
  const xref = Number(s.match(/startxref\n(\d+)/)[1]);
  assert.equal(s.slice(xref, xref + 4), "xref");
});
