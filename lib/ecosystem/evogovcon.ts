/**
 * EVOGOVCON hand-off helpers.
 *
 * EVOGOVCON finds the contract; EVOALLIANCE finds the team to win it.
 * Every outbound link to EVOGOVCON goes through these helpers so referral
 * traffic from EVOALLIANCE is attributable (UTM-tagged) and the base URL is
 * configurable via NEXT_PUBLIC_EVOGOVCON_URL.
 */

export const EVOGOVCON_URL = (
  process.env.NEXT_PUBLIC_EVOGOVCON_URL || "https://evogovcon.com/"
).replace(/\/?$/, "/");

const EVOGOVCON_HOST = safeHost(EVOGOVCON_URL) ?? "evogovcon.com";

function safeHost(url: string): string | null {
  try {
    return new URL(url).hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return null;
  }
}

/** True when the URL points at EVOGOVCON (any path, with or without www). */
export function isEvogovconUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  const host = safeHost(url);
  return host === EVOGOVCON_HOST || (host?.endsWith(`.${EVOGOVCON_HOST}`) ?? false);
}

/**
 * Adds EVOALLIANCE referral tracking to an EVOGOVCON URL.
 * Non-EVOGOVCON URLs are returned untouched. Existing utm_* params are kept.
 *
 * @param placement where on EVOALLIANCE the link lives (becomes utm_content)
 */
export function withEvogovconTracking(url: string, placement: string): string {
  if (!isEvogovconUrl(url)) return url;
  try {
    const u = new URL(url);
    const set = (k: string, v: string) => {
      if (!u.searchParams.has(k)) u.searchParams.set(k, v);
    };
    set("utm_source", "evoalliance");
    set("utm_medium", "referral");
    set("utm_campaign", "evoalliance_opportunities");
    set("utm_content", placement);
    return u.toString();
  } catch {
    return url;
  }
}

/** Tracked link to the EVOGOVCON home page (or a path on it). */
export function evogovconUrl(placement: string, path = ""): string {
  return withEvogovconTracking(
    new URL(path.replace(/^\//, ""), EVOGOVCON_URL).toString(),
    placement
  );
}

/**
 * EVOGOVCON search URL pattern, e.g.
 *   https://evogovcon.com/search?naics={naics}&set_aside={certifications}&state={state}
 * Placeholders are replaced with comma-joined, URL-encoded values; query
 * params left empty are dropped. Unset → the EVOGOVCON home page.
 */
function searchTemplate(): string {
  // Read per request (server only) so it can be changed without a rebuild.
  return process.env.EVOGOVCON_SEARCH_URL?.trim() || "";
}

/**
 * Builds a member's personalized EVOGOVCON search link from their profile.
 * Server-side only: the template comes from EVOGOVCON_SEARCH_URL.
 * `personalized` is false when no template is configured or the profile has
 * no NAICS codes or certifications to search with.
 */
export function evogovconSearchUrl(
  profile: { naicsCodes: string[]; certifications: string[]; state?: string | null },
  placement: string
): { href: string; personalized: boolean } {
  const values: Record<string, string> = {
    naics: profile.naicsCodes.map((c) => c.replace(/\D/g, "")).filter(Boolean).join(","),
    certifications: profile.certifications.join(","),
    state: profile.state ?? "",
  };
  const hasCriteria = Boolean(values.naics || values.certifications);

  const template = searchTemplate();
  if (!template || !hasCriteria) {
    return { href: evogovconUrl(placement), personalized: false };
  }

  try {
    const filled = template.replace(/\{(\w+)\}/g, (_, key: string) =>
      encodeURIComponent(values[key] ?? "")
    );
    const u = new URL(filled);
    for (const [k, v] of [...u.searchParams.entries()]) if (!v) u.searchParams.delete(k);
    return { href: withEvogovconTracking(u.toString(), placement), personalized: true };
  } catch {
    return { href: evogovconUrl(placement), personalized: false };
  }
}

/** Opportunity categories: database value → display label. */
export const OPPORTUNITY_CATEGORIES = [
  { value: "strategic_partnership", label: "Strategic Partnerships" },
  { value: "gov_contract", label: "Government Contracts" },
  { value: "commercial_contract", label: "Commercial Contracts" },
  { value: "subcontracting", label: "Subcontracting" },
  { value: "supplier_opportunity", label: "Supplier Opportunities" },
  { value: "rfp", label: "Requests for Proposals (RFP)" },
  { value: "rfq", label: "Requests for Qualifications (RFQ)" },
  { value: "business_referral", label: "Strategic Referrals" },
  { value: "joint_venture", label: "Joint Ventures" },
  { value: "collaboration", label: "Collaboration" },
  { value: "workforce", label: "Workforce Opportunities" },
  { value: "sponsorship", label: "Sponsorships" },
] as const;

export function categoryLabel(value: string): string {
  return (
    OPPORTUNITY_CATEGORIES.find((c) => c.value === value)?.label ??
    value.replace(/_/g, " ")
  );
}

/** Source tabs shown on the opportunity pages. */
export const OPPORTUNITY_SOURCES = [
  { value: "", label: "All Sources" },
  { value: "member", label: "Member Submitted" },
  { value: "evogovcon", label: "EVOGOVCON" },
  { value: "alliance", label: "Alliance Curated" },
  { value: "partner", label: "Partner" },
] as const;

export function normalizeSource(raw: string | undefined): string {
  return OPPORTUNITY_SOURCES.some((s) => s.value === raw) ? (raw as string) : "";
}

export function normalizeCategory(raw: string | undefined): string {
  return OPPORTUNITY_CATEGORIES.some((c) => c.value === raw) ? (raw as string) : "";
}

/** Builds a query string for the opportunity filters, dropping empty values. */
export function opportunityFilterHref(
  basePath: string,
  params: Record<string, string | undefined>
): string {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v) qs.set(k, v);
  const s = qs.toString();
  return s ? `${basePath}?${s}` : basePath;
}
