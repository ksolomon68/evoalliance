import { test } from "node:test";
import assert from "node:assert/strict";
import {
  matchesSearch, parseSearchQuery, shouldEmail, alertDigest, isPartnerNeedMatch, describeSearch,
} from "../lib/services/opportunity-search.ts";

const now = new Date("2026-12-19T12:00:00Z");
const day = 86_400_000;
const listing = (over = {}) => ({
  id: "o1", title: "Gymnasium Renovation", summary: "GC with electrical partners", issuer: "Fictional ISD",
  sourceType: "alliance", category: "gov_contract", location: "Dallas, TX", estimatedValue: 2_500_000,
  deadline: new Date(now.getTime() + 10 * day), capabilityIds: ["general_contracting", "electrical"], ...over,
});
const ctx = (over = {}) => ({ myCapabilityIds: ["electrical"], savedIds: new Set(), now, ...over });

test("keyword, capability, location and category filters", () => {
  assert.ok(matchesSearch(listing(), { q: "gymnasium" }, ctx()));
  assert.ok(matchesSearch(listing(), { q: "fictional isd" }, ctx()), "issuer is searchable");
  assert.ok(!matchesSearch(listing(), { q: "cloud" }, ctx()));
  assert.ok(matchesSearch(listing(), { capability: "electrical" }, ctx()));
  assert.ok(!matchesSearch(listing(), { capability: "hvac" }, ctx()));
  assert.ok(matchesSearch(listing(), { location: "dallas" }, ctx()));
  assert.ok(!matchesSearch(listing(), { category: "rfp" }, ctx()));
});

test("minimum value treats unknown value as not matching", () => {
  assert.ok(matchesSearch(listing(), { minValue: "1000000" }, ctx()));
  assert.ok(!matchesSearch(listing(), { minValue: "3000000" }, ctx()));
  assert.ok(!matchesSearch(listing({ estimatedValue: null }), { minValue: "1" }, ctx()));
});

test("due-within excludes past and undated deadlines", () => {
  assert.ok(matchesSearch(listing(), { dueWithin: "14" }, ctx()));
  assert.ok(!matchesSearch(listing(), { dueWithin: "7" }, ctx()));
  assert.ok(!matchesSearch(listing({ deadline: null }), { dueWithin: "30" }, ctx()));
  assert.ok(!matchesSearch(listing({ deadline: new Date(now.getTime() - day) }), { dueWithin: "30" }, ctx()));
});

test("fit and saved-only depend on the searching business", () => {
  assert.ok(matchesSearch(listing(), { fit: "1" }, ctx()));
  assert.ok(!matchesSearch(listing(), { fit: "1" }, ctx({ myCapabilityIds: ["branding"] })));
  assert.ok(!matchesSearch(listing(), { saved: "1" }, ctx()));
  assert.ok(matchesSearch(listing(), { saved: "1" }, ctx({ savedIds: new Set(["o1"]) })));
});

test("parseSearchQuery keeps only known keys from JSON or objects", () => {
  assert.deepEqual(parseSearchQuery('{"q":"gym","evil":"x","minValue":5}'), { q: "gym" });
  assert.deepEqual(parseSearchQuery("not json"), {});
  assert.deepEqual(parseSearchQuery({ capability: "hvac" }), { capability: "hvac" });
  assert.equal(describeSearch({}), "all open opportunities");
});

test("email frequency honours instant, weekly and in-app-only", () => {
  assert.equal(shouldEmail("instant", 2, new Date(now.getTime() - day), now), true);
  assert.equal(shouldEmail("weekly", 2, new Date(now.getTime() - 3 * day), now), false);
  assert.equal(shouldEmail("weekly", 2, new Date(now.getTime() - 7 * day), now), true);
  assert.equal(shouldEmail("weekly", 2, null, now), true);
  assert.equal(shouldEmail("in_app_only", 5, null, now), false);
  assert.equal(shouldEmail("instant", 0, null, now), false);
});

test("digest lists each match and a settings link", () => {
  const d = alertDigest("Cedar Plumbing", [{ title: "A", detail: "why", url: "https://x/a" }, { title: "B", detail: null, url: "https://x/b" }], "https://x/settings");
  assert.match(d.subject, /2 new matches for Cedar Plumbing/);
  assert.ok(d.text.includes("- A") && d.text.includes("https://x/b") && d.text.includes("https://x/settings"));
});

test("partner-need matches respect privacy and willingness", () => {
  const c = { memberId: "m2", capabilityIds: ["hvac"], visibilityLevel: "members_only", openToIntroductions: true, willingToJoin: null };
  const need = { ownerMemberId: "m1", capabilityId: "hvac" };
  assert.ok(isPartnerNeedMatch(c, need));
  assert.ok(!isPartnerNeedMatch({ ...c, visibilityLevel: "private" }, need));
  assert.ok(!isPartnerNeedMatch({ ...c, openToIntroductions: false }, need));
  assert.ok(!isPartnerNeedMatch({ ...c, willingToJoin: false }, need));
  assert.ok(!isPartnerNeedMatch({ ...c, memberId: "m1" }, need), "never matches the owner");
  assert.ok(!isPartnerNeedMatch(c, { ...need, capabilityId: null }), "free-text needs never auto-match");
  assert.ok(!isPartnerNeedMatch(c, { ...need, capabilityId: "plumbing" }));
});

test("dashboard: opted-in alerts outrank generic opportunity suggestions but not mandatory gaps", async () => {
  const { rankActions } = await import("../lib/services/next-action.ts");
  const ranked = rankActions([
    { key: "opportunity:x", kind: "opportunity", title: "o", rationale: "", href: "/", dueAt: new Date(Date.now() + 86_400_000) },
    { key: "alert:search-1", kind: "alert", title: "a", rationale: "", href: "/" },
    { key: "mandatory_gap:y", kind: "mandatory_gap", title: "g", rationale: "", href: "/" },
  ], [], new Date());
  assert.deepEqual(ranked.map((r) => r.kind), ["mandatory_gap", "alert", "opportunity"]);
});
