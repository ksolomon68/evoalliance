import { test } from "node:test";
import assert from "node:assert/strict";
import {
  signFeedPayload,
  verifyFeedSignature,
  parseFeedBody,
  FEED_MAX_BATCH,
} from "../lib/ecosystem/evogovcon-feed.ts";

const SECRET = "test-secret-that-is-at-least-32-characters-long";
const NOW = 1_800_000_000;
const ts = String(NOW);
const body = JSON.stringify({ opportunities: [{ id: "abc" }] });

test("accepts a correctly signed, fresh request", () => {
  const sig = signFeedPayload(SECRET, ts, body);
  assert.deepEqual(verifyFeedSignature(SECRET, ts, sig, body, NOW), { ok: true });
});

test("rejects a tampered body", () => {
  const sig = signFeedPayload(SECRET, ts, body);
  const r = verifyFeedSignature(SECRET, ts, sig, body.replace("abc", "abd"), NOW);
  assert.equal(r.ok, false);
});

test("rejects the wrong secret", () => {
  const sig = signFeedPayload("another-secret-another-secret-another", ts, body);
  assert.equal(verifyFeedSignature(SECRET, ts, sig, body, NOW).ok, false);
});

test("rejects stale and future timestamps (replay protection)", () => {
  for (const t of [NOW - 301, NOW + 301]) {
    const sig = signFeedPayload(SECRET, String(t), body);
    assert.equal(verifyFeedSignature(SECRET, String(t), sig, body, NOW).ok, false);
  }
});

test("rejects missing headers and malformed signatures", () => {
  assert.equal(verifyFeedSignature(SECRET, null, "sha256=x", body, NOW).ok, false);
  assert.equal(verifyFeedSignature(SECRET, ts, null, body, NOW).ok, false);
  assert.equal(verifyFeedSignature(SECRET, ts, "sha256=short", body, NOW).ok, false);
  assert.equal(verifyFeedSignature(SECRET, "abc", "sha256=x", body, NOW).ok, false);
});

test("parses a full upsert item", () => {
  const r = parseFeedBody({
    opportunities: [
      {
        id: "EVG-2026-0042",
        title: "Cybersecurity Assessment Services",
        summary: "Agency seeks a small business for annual cybersecurity assessments.",
        category: "subcontracting",
        url: "https://evogovcon.com/opportunities/EVG-2026-0042",
        naics_codes: ["541512", "541519"],
        capabilities_needed: ["Cybersecurity"],
        set_asides: ["8(a)", "HUBZone"],
        agency: "City of Dallas",
        solicitation_number: "BVZ-26-001",
        response_deadline: "2026-12-31",
        updated_at: "2026-12-01T10:00:00Z",
      },
    ],
  });
  assert.equal(r.ok, true);
  const [item] = r.results;
  assert.equal(item.ok, true);
  assert.equal(item.item.action, "upsert");
  assert.equal(item.item.externalId, "EVG-2026-0042");
  assert.equal(item.item.category, "subcontracting");
  assert.deepEqual(item.item.naicsCodes, ["541512", "541519"]);
  assert.match(item.item.requirements, /Agency: City of Dallas/);
  assert.match(item.item.requirements, /Set-asides: 8\(a\), HUBZone/);
  assert.equal(item.item.expiresAt.toISOString(), "2026-12-31T23:59:59.000Z");
});

test("accepts a single object body and defaults category to gov_contract", () => {
  const r = parseFeedBody({
    id: "one",
    title: "Janitorial Services",
    summary: "Seeking janitorial subcontractor for county facilities.",
  });
  assert.equal(r.ok, true);
  assert.equal(r.results[0].item.category, "gov_contract");
});

test("withdraw only needs an id", () => {
  const r = parseFeedBody({ opportunities: [{ id: "gone", action: "withdraw" }] });
  assert.deepEqual(r.results[0], { ok: true, item: { action: "withdraw", externalId: "gone" } });
});

test("bad items are rejected individually, good items still pass", () => {
  const r = parseFeedBody({
    opportunities: [
      { id: "ok-1", title: "Valid Title", summary: "A valid summary that is long enough." },
      { id: "no-title", summary: "A valid summary that is long enough." },
      { id: "bad url", title: "Title", summary: "A valid summary that is long enough." },
      { id: "http", title: "Title", summary: "A valid summary that is long enough.", url: "http://evogovcon.com/x" },
      { id: "bad-cat", title: "Title", summary: "A valid summary that is long enough.", category: "nope" },
    ],
  });
  assert.equal(r.ok, true);
  assert.deepEqual(
    r.results.map((x) => x.ok),
    [true, false, false, false, false]
  );
});

test("rejects empty, oversized, and non-object bodies", () => {
  assert.equal(parseFeedBody({ opportunities: [] }).ok, false);
  assert.equal(parseFeedBody([]).ok, false);
  assert.equal(parseFeedBody("x").ok, false);
  const many = Array.from({ length: FEED_MAX_BATCH + 1 }, (_, i) => ({ id: `i${i}` }));
  assert.equal(parseFeedBody({ opportunities: many }).ok, false);
});
