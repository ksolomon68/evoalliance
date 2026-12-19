/**
 * The single definition of "does this listing match this search" (pure).
 * Used by the marketplace page and by saved-search alerts so both always agree.
 */

export const SEARCH_KEYS = ["q", "category", "source", "capability", "location", "minValue", "dueWithin", "saved", "fit"] as const;
export type SearchKey = (typeof SEARCH_KEYS)[number];
export type SearchQuery = Partial<Record<SearchKey, string>>;

export type SearchableListing = {
  id: string;
  title: string;
  summary: string;
  issuer: string | null;
  sourceType: string;
  category: string;
  location: string | null;
  estimatedValue: number | null;
  deadline: Date | null;
  /** Resolved taxonomy ids of the capabilities the listing asks for. */
  capabilityIds: string[];
};

export type SearchContext = {
  /** The searching business's capability ids (for fit=1). */
  myCapabilityIds: string[];
  /** Ids the business has bookmarked (for saved=1). */
  savedIds: Set<string>;
  now: Date;
};

export function parseSearchQuery(raw: unknown): SearchQuery {
  let obj: unknown = raw;
  if (typeof raw === "string") {
    try {
      obj = JSON.parse(raw);
    } catch {
      return {};
    }
  }
  if (!obj || typeof obj !== "object") return {};
  const out: SearchQuery = {};
  for (const k of SEARCH_KEYS) {
    const v = (obj as Record<string, unknown>)[k];
    if (typeof v === "string" && v.trim()) out[k] = v.trim().slice(0, 200);
  }
  return out;
}

function daysBetween(from: Date, to: Date): number {
  return Math.ceil((to.getTime() - from.getTime()) / 86_400_000);
}

export function matchesSearch(listing: SearchableListing, q: SearchQuery, ctx: SearchContext): boolean {
  if (q.source && listing.sourceType !== q.source) return false;
  if (q.category && listing.category !== q.category) return false;
  if (q.saved === "1" && !ctx.savedIds.has(listing.id)) return false;
  const kw = (q.q ?? "").trim().toLowerCase();
  if (kw && !`${listing.title} ${listing.summary} ${listing.issuer ?? ""}`.toLowerCase().includes(kw)) return false;
  if (q.capability && !listing.capabilityIds.includes(q.capability)) return false;
  if (q.location && !(listing.location ?? "").toLowerCase().includes(q.location.toLowerCase())) return false;
  const minValue = Number(q.minValue) || 0;
  if (minValue && !(listing.estimatedValue !== null && listing.estimatedValue >= minValue)) return false;
  const dueWithin = Number(q.dueWithin) || 0;
  if (dueWithin) {
    if (!listing.deadline) return false;
    const d = daysBetween(ctx.now, listing.deadline);
    if (d < 0 || d > dueWithin) return false;
  }
  if (q.fit === "1" && !listing.capabilityIds.some((id) => ctx.myCapabilityIds.includes(id))) return false;
  return true;
}

/** Human summary of a saved query, e.g. for alert emails. */
export function describeSearch(q: SearchQuery, labelOf: (capabilityId: string) => string = (x) => x): string {
  const parts: string[] = [];
  if (q.q) parts.push(`"${q.q}"`);
  if (q.capability) parts.push(`needs ${labelOf(q.capability)}`);
  if (q.location) parts.push(`in ${q.location}`);
  if (q.minValue) parts.push(`at least $${Number(q.minValue).toLocaleString("en-US")}`);
  if (q.dueWithin) parts.push(`due within ${q.dueWithin} days`);
  if (q.category) parts.push(q.category.replace(/_/g, " "));
  if (q.source) parts.push(`source ${q.source}`);
  if (q.fit === "1") parts.push("partly covered by you");
  if (q.saved === "1") parts.push("saved only");
  return parts.length ? parts.join(", ") : "all open opportunities";
}

export type EmailPreference = "instant" | "weekly" | "in_app_only";

/**
 * Whether a member's pending alerts should be emailed in this run.
 * instant: whenever there is something new. weekly: at most once every 7 days.
 * in_app_only: never.
 */
export function shouldEmail(pref: EmailPreference, pendingCount: number, lastEmailedAt: Date | null, now: Date): boolean {
  if (pendingCount === 0 || pref === "in_app_only") return false;
  if (pref === "instant") return true;
  return !lastEmailedAt || now.getTime() - lastEmailedAt.getTime() >= 7 * 86_400_000;
}

/** Plain-text digest body. Keeps listing details to what the member can already see. */
export function alertDigest(
  businessName: string,
  items: { title: string; detail: string | null; url: string }[],
  settingsUrl: string
): { subject: string; text: string } {
  const n = items.length;
  const subject = `${n} new match${n === 1 ? "" : "es"} for ${businessName} on EVOALLIANCE`;
  const lines = [
    `Hello ${businessName},`,
    "",
    `There ${n === 1 ? "is 1 new match" : `are ${n} new matches`} for the alerts you turned on:`,
    "",
    ...items.flatMap((i) => [`- ${i.title}`, ...(i.detail ? [`  ${i.detail}`] : []), `  ${i.url}`]),
    "",
    `Change how often you receive these emails, or turn alerts off: ${settingsUrl}`,
  ];
  return { subject, text: lines.join("\n") };
}

/**
 * Whether a business should be alerted to a partner need. Uses the same privacy
 * rules as partner discovery: private profiles, businesses closed to introductions
 * and businesses that said they will not join teams are never surfaced.
 */
export function isPartnerNeedMatch(
  candidate: { memberId: string; capabilityIds: string[]; visibilityLevel: string; openToIntroductions: boolean; willingToJoin: boolean | null },
  need: { ownerMemberId: string; capabilityId: string | null }
): boolean {
  if (!need.capabilityId) return false;
  if (candidate.memberId === need.ownerMemberId) return false;
  if (candidate.visibilityLevel === "private" || !candidate.openToIntroductions) return false;
  if (candidate.willingToJoin === false) return false;
  return candidate.capabilityIds.includes(need.capabilityId);
}
