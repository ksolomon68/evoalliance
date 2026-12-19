/**
 * Capability taxonomy helpers (pure). The taxonomy rows come from the
 * `capability_taxonomy` table; callers pass them in so this stays testable.
 */

export type TaxonomyEntry = {
  id: string;
  label: string;
  sector: string;
  synonyms: string[];
  /** Free-text entry created by a member (not part of the standard list). */
  isCustom?: boolean;
};

export function normalizeTerm(s: string): string {
  return s
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/**
 * Resolves free text ("Electrician", "electrical contractor") to a stable
 * capability id. Exact id/label/synonym match wins; otherwise a whole-word
 * containment match on synonyms of 4+ characters. Returns null when nothing
 * matches so the caller can create a custom entry instead of guessing.
 */
export function resolveCapability(text: string, taxonomy: TaxonomyEntry[]): TaxonomyEntry | null {
  const t = normalizeTerm(text);
  if (!t) return null;
  for (const e of taxonomy) {
    if (normalizeTerm(e.id.replace(/_/g, " ")) === t || normalizeTerm(e.label) === t) return e;
    if (e.synonyms.some((s) => normalizeTerm(s) === t)) return e;
  }
  const padded = ` ${t} `;
  let best: { e: TaxonomyEntry; len: number } | null = null;
  for (const e of taxonomy) {
    for (const term of [e.label, ...e.synonyms]) {
      const n = normalizeTerm(term);
      if (n.length < 4) continue;
      if (padded.includes(` ${n} `) && (!best || n.length > best.len)) best = { e, len: n.length };
    }
  }
  return best?.e ?? null;
}

/** Resolves a list, returning matched ids and the leftover custom terms. */
export function resolveCapabilities(
  texts: string[],
  taxonomy: TaxonomyEntry[]
): { ids: string[]; unresolved: string[] } {
  const ids: string[] = [];
  const unresolved: string[] = [];
  for (const raw of texts) {
    const hit = resolveCapability(raw, taxonomy);
    if (hit) {
      if (!ids.includes(hit.id)) ids.push(hit.id);
    } else if (raw.trim()) {
      unresolved.push(raw.trim());
    }
  }
  return { ids, unresolved };
}

/** Deterministic id for a custom capability entry. */
export function customCapabilityId(label: string): string {
  const slug = normalizeTerm(label).replace(/ /g, "_").slice(0, 60);
  return `custom_${slug || "capability"}`;
}
