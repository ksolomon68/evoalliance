/**
 * Member listing drafts: pure rules (no DB, no framework imports) so they can be
 * unit-tested with `node --test`.
 *
 * A draft may be saved in any state. These rules run only when the member
 * submits it for moderation.
 */

export const LISTING_CATEGORIES = [
  "strategic_partnership",
  "gov_contract",
  "commercial_contract",
  "subcontracting",
  "supplier_opportunity",
  "rfp",
  "rfq",
  "business_referral",
  "joint_venture",
  "collaboration",
  "workforce",
  "sponsorship",
] as const;

export const TEAMING_POLICIES = ["open", "invite_only", "no_teaming"] as const;

export type ListingDraft = {
  category: string;
  title: string;
  summary: string | null;
  estimatedValue: number | null;
  /** Wall-clock deadline in deadlineTz, "YYYY-MM-DDTHH:mm". */
  deadlineLocal: string | null;
  /** UTC instant of the deadline, already converted by the caller. Null if not parseable. */
  deadlineUtc: Date | null;
  teamingPolicy: string;
  externalUrl: string | null;
};

/** Every problem that blocks submission, in form order. Empty means the draft can be submitted. */
export function draftSubmitErrors(d: ListingDraft, now: Date): string[] {
  const errors: string[] = [];
  if (!(LISTING_CATEGORIES as readonly string[]).includes(d.category)) errors.push("Choose a category.");
  if (d.title.trim().length < 3) errors.push("Add a title of at least 3 characters.");
  if ((d.summary ?? "").trim().length < 15) errors.push("Add a summary of at least 15 characters.");
  if (d.estimatedValue !== null && (!Number.isFinite(d.estimatedValue) || d.estimatedValue < 0)) {
    errors.push("Estimated value must be zero or more.");
  }
  if (d.deadlineLocal) {
    if (!d.deadlineUtc) errors.push("Enter the deadline as a valid date and time.");
    else if (d.deadlineUtc.getTime() <= now.getTime()) errors.push("The deadline must be in the future.");
  }
  if (!(TEAMING_POLICIES as readonly string[]).includes(d.teamingPolicy)) errors.push("Choose a teaming policy.");
  if (d.externalUrl && !isHttpUrl(d.externalUrl)) errors.push("The link must start with http:// or https://.");
  return errors;
}

export function isHttpUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    return u.protocol === "http:" || u.protocol === "https:";
  } catch {
    return false;
  }
}

/** "a, b ,, c" → ["a", "b", "c"], de-duplicated case-insensitively, at most `max` items. */
export function splitList(raw: string | null | undefined, max = 25): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const part of (raw ?? "").split(",")) {
    const s = part.trim();
    const k = s.toLowerCase();
    if (!s || seen.has(k)) continue;
    seen.add(k);
    out.push(s);
    if (out.length >= max) break;
  }
  return out;
}

export type SubmissionState = "draft" | "in_review" | "live" | "not_approved" | "closed" | "discarded";

/**
 * What the member sees for one draft row, combining the draft's own status and
 * the moderation status of the opportunity it produced.
 */
export function submissionState(
  draftStatus: string,
  opportunityStatus: string | null,
  closedAt: Date | string | null
): SubmissionState {
  if (draftStatus === "discarded") return "discarded";
  if (draftStatus === "draft" || !opportunityStatus) return "draft";
  if (opportunityStatus === "pending") return "in_review";
  if (opportunityStatus === "approved") return closedAt ? "closed" : "live";
  if (opportunityStatus === "expired") return "closed";
  return "not_approved";
}

/** Whether "Withdraw / revise" is offered: only before approval or after a rejection. */
export function canReopenDraft(state: SubmissionState): boolean {
  return state === "in_review" || state === "not_approved";
}
