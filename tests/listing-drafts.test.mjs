import { test } from "node:test";
import assert from "node:assert/strict";
import {
  draftSubmitErrors,
  splitList,
  submissionState,
  canReopenDraft,
  isHttpUrl,
} from "../lib/services/listing-draft.ts";

const now = new Date("2026-06-01T12:00:00Z");
const good = {
  category: "subcontracting",
  title: "HVAC sub for clinic retrofit",
  summary: "Need a licensed HVAC firm for a 3-site retrofit.",
  estimatedValue: 250000,
  deadlineLocal: "2026-07-01T17:00",
  deadlineUtc: new Date("2026-07-01T22:00:00Z"),
  teamingPolicy: "open",
  externalUrl: "https://example.org/rfp",
};

test("a complete draft has no submit errors", () => {
  assert.deepEqual(draftSubmitErrors(good, now), []);
});

test("an empty draft lists every blocker in form order", () => {
  const errs = draftSubmitErrors({ ...good, title: " ", summary: null, category: "nope" }, now);
  assert.deepEqual(errs, [
    "Choose a category.",
    "Add a title of at least 3 characters.",
    "Add a summary of at least 15 characters.",
  ]);
});

test("deadline must parse and be in the future; it is optional", () => {
  assert.deepEqual(draftSubmitErrors({ ...good, deadlineLocal: null, deadlineUtc: null }, now), []);
  assert.deepEqual(draftSubmitErrors({ ...good, deadlineUtc: null }, now), ["Enter the deadline as a valid date and time."]);
  assert.deepEqual(draftSubmitErrors({ ...good, deadlineUtc: new Date("2026-05-01T00:00:00Z") }, now), ["The deadline must be in the future."]);
});

test("value, teaming and link are checked", () => {
  assert.deepEqual(draftSubmitErrors({ ...good, estimatedValue: -1 }, now), ["Estimated value must be zero or more."]);
  assert.deepEqual(draftSubmitErrors({ ...good, estimatedValue: 0 }, now), []);
  assert.deepEqual(draftSubmitErrors({ ...good, teamingPolicy: "x" }, now), ["Choose a teaming policy."]);
  assert.deepEqual(draftSubmitErrors({ ...good, externalUrl: "javascript:alert(1)" }, now), ["The link must start with http:// or https://."]);
  assert.equal(isHttpUrl("ftp://x.org"), false);
});

test("splitList trims, drops blanks and de-duplicates case-insensitively", () => {
  assert.deepEqual(splitList(" HVAC, electrical,, hvac ,Plumbing"), ["HVAC", "electrical", "Plumbing"]);
  assert.deepEqual(splitList(null), []);
  assert.equal(splitList("a,b,c,d", 2).length, 2);
});

test("submission state combines the draft and moderation status", () => {
  assert.equal(submissionState("draft", null, null), "draft");
  assert.equal(submissionState("submitted", "pending", null), "in_review");
  assert.equal(submissionState("submitted", "approved", null), "live");
  assert.equal(submissionState("submitted", "approved", new Date()), "closed");
  assert.equal(submissionState("submitted", "archived", null), "not_approved");
  assert.equal(submissionState("discarded", null, null), "discarded");
  assert.equal(canReopenDraft("in_review"), true);
  assert.equal(canReopenDraft("not_approved"), true);
  assert.equal(canReopenDraft("live"), false);
});
