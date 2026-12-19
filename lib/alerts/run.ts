import "server-only";
import crypto from "crypto";
import { execute, query, queryOne } from "@/lib/db/mysql";
import { sendPlatformEmail } from "@/lib/services/notifications";
import { parseStringArrayJson } from "@/lib/services/matchmaking";
import { resolveCapabilities, type TaxonomyEntry } from "@/lib/services/capabilities";
import { loadPartnerCandidates, loadTaxonomy } from "@/lib/teams/data";
import {
  alertDigest, describeSearch, isPartnerNeedMatch, matchesSearch, parseSearchQuery, shouldEmail,
  type EmailPreference, type SearchableListing,
} from "@/lib/services/opportunity-search";

/**
 * Alert delivery for saved searches and partner needs.
 *
 * 1. Matching: every opted-in saved search is checked against currently open,
 *    approved listings; every opted-in open partner need against visible businesses.
 * 2. Matches that already existed when the source was created are recorded as
 *    baseline and never shown, so members are only told about what is new.
 * 3. Each (source, subject) pair is stored once (unique key), so re-runs and
 *    overlapping runs never duplicate an alert or an email.
 * 4. Emails are one digest per business per run, honouring the business's
 *    opportunity-match email preference (instant / weekly / in-app only), and go
 *    through sendPlatformEmail, which writes to the sandbox outbox unless live
 *    delivery is explicitly configured.
 */

type OpenListingRow = {
  id: string; org_id: string; title: string; summary: string; issuer: string | null; source_type: string; category: string;
  location: string | null; estimated_value: string | null; deadline_at: Date | null; expires_at: Date | null; capabilities_needed_json: unknown;
};

async function openListings(orgId: string, taxonomy: TaxonomyEntry[]): Promise<SearchableListing[]> {
  const rows = await query<OpenListingRow>(
    `SELECT o.id, o.org_id, o.title, o.summary, d.issuer, o.source_type, o.category, o.location, d.estimated_value,
            d.deadline_at, o.expires_at, o.capabilities_needed_json
     FROM opportunities o LEFT JOIN opportunity_details d ON d.opportunity_id = o.id
     WHERE o.org_id = ? AND o.status = 'approved' AND (o.expires_at IS NULL OR o.expires_at >= NOW())
       AND d.closed_at IS NULL AND (d.deadline_at IS NULL OR d.deadline_at >= NOW())`,
    [orgId]
  );
  return rows.map((o) => ({
    id: o.id, title: o.title, summary: o.summary, issuer: o.issuer, sourceType: o.source_type, category: o.category, location: o.location,
    estimatedValue: o.estimated_value === null ? null : Number(o.estimated_value),
    deadline: o.deadline_at ? new Date(o.deadline_at) : o.expires_at ? new Date(o.expires_at) : null,
    capabilityIds: resolveCapabilities(parseStringArrayJson(o.capabilities_needed_json), taxonomy).ids,
  }));
}

type Match = { subjectKind: "opportunity" | "member"; subjectId: string; title: string; detail: string | null; href: string };

async function savedSearchMatches(
  search: { id: string; org_id: string; member_id: string; query_json: unknown; label: string },
  listings: SearchableListing[],
  taxonomy: TaxonomyEntry[],
  now: Date
): Promise<Match[]> {
  const [caps, saved] = await Promise.all([
    query<{ capability_id: string }>("SELECT capability_id FROM business_capabilities WHERE member_id = ?", [search.member_id]),
    query<{ opportunity_id: string }>("SELECT opportunity_id FROM saved_opportunities WHERE member_id = ?", [search.member_id]),
  ]);
  const q = parseSearchQuery(search.query_json);
  const ctx = { myCapabilityIds: caps.map((c) => c.capability_id), savedIds: new Set(saved.map((s) => s.opportunity_id)), now };
  const labelOf = (id: string) => taxonomy.find((t) => t.id === id)?.label ?? id;
  return listings
    .filter((l) => matchesSearch(l, q, ctx))
    .map((l) => ({
      subjectKind: "opportunity" as const,
      subjectId: l.id,
      title: l.title,
      detail: `Matches your saved search "${search.label}" (${describeSearch(q, labelOf)}).`.slice(0, 500),
      href: `/portal/opportunities?q=${encodeURIComponent(l.title.slice(0, 60))}`,
    }));
}

async function partnerNeedMatches(
  need: { id: string; member_id: string; capability_id: string | null },
  candidates: Awaited<ReturnType<typeof loadPartnerCandidates>>,
  taxonomy: TaxonomyEntry[]
): Promise<Match[]> {
  const cap = taxonomy.find((t) => t.id === need.capability_id)?.label ?? need.capability_id ?? "";
  return candidates
    .filter((c) => isPartnerNeedMatch(c, { ownerMemberId: need.member_id, capabilityId: need.capability_id }))
    .map((c) => ({
      subjectKind: "member" as const,
      subjectId: c.memberId,
      title: `${c.businessName} lists ${cap}`,
      detail: `Matches your partner need. Find ${c.businessName} under Matchmaking to request an introduction.`.slice(0, 500),
      href: "/portal/connections",
    }));
}

async function isBaselined(sourceId: string) {
  return !!(await queryOne("SELECT source_id FROM alert_baselines WHERE source_id = ?", [sourceId]));
}

async function record(
  orgId: string, memberId: string, kind: "saved_search" | "partner_need", sourceId: string, matches: Match[], baseline: boolean
): Promise<number> {
  let created = 0;
  for (const m of matches) {
    const r = await execute(
      `INSERT IGNORE INTO member_alerts (id, org_id, member_id, source_kind, source_id, subject_kind, subject_id, title, detail, href, is_baseline)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [crypto.randomUUID(), orgId, memberId, kind, sourceId, m.subjectKind, m.subjectId, m.title.slice(0, 255), m.detail, m.href, baseline ? 1 : 0]
    );
    created += r.affectedRows;
  }
  if (baseline) await execute("INSERT IGNORE INTO alert_baselines (source_id, source_kind) VALUES (?, ?)", [sourceId, kind]);
  return baseline ? 0 : created;
}

/** Records what already matches a new saved search or partner need, so only later matches alert. */
export async function baselineSource(kind: "saved_search" | "partner_need", sourceId: string): Promise<void> {
  const taxonomy = await loadTaxonomy();
  if (kind === "saved_search") {
    const s = await queryOne<{ id: string; org_id: string; member_id: string; query_json: unknown; label: string }>(
      "SELECT id, org_id, member_id, query_json, label FROM saved_searches WHERE id = ?", [sourceId]);
    if (!s) return;
    await record(s.org_id, s.member_id, kind, s.id, await savedSearchMatches(s, await openListings(s.org_id, taxonomy), taxonomy, new Date()), true);
  } else {
    const n = await queryOne<{ id: string; org_id: string; member_id: string; capability_id: string | null }>(
      "SELECT id, org_id, member_id, capability_id FROM partner_needs WHERE id = ?", [sourceId]);
    if (!n) return;
    await record(n.org_id, n.member_id, kind, n.id, await partnerNeedMatches(n, await loadPartnerCandidates(n.org_id, taxonomy), taxonomy), true);
  }
}

export type AlertRunResult = { runId: string; alertsCreated: number; emailsSent: number; sandboxed: boolean; orgs: number };

export async function runAlerts(opts: { orgId?: string; trigger: "cron" | "manual"; baseUrl: string; now?: Date }): Promise<AlertRunResult> {
  const now = opts.now ?? new Date();
  const runId = crypto.randomUUID();
  await execute("INSERT INTO alert_runs (id, org_id, trigger_kind) VALUES (?, ?, ?)", [runId, opts.orgId ?? null, opts.trigger]);
  let alertsCreated = 0;
  let emailsSent = 0;
  let sandboxed = true;
  try {
    const taxonomy = await loadTaxonomy();
    const orgs = opts.orgId
      ? [opts.orgId]
      : (await query<{ org_id: string }>(
          `SELECT org_id FROM saved_searches WHERE alerts_opt_in = 1
           UNION SELECT org_id FROM partner_needs WHERE alerts_opt_in = 1 AND status = 'open'`
        )).map((r) => r.org_id);

    for (const orgId of orgs) {
      const searches = await query<{ id: string; org_id: string; member_id: string; query_json: unknown; label: string }>(
        `SELECT s.id, s.org_id, s.member_id, s.query_json, s.label FROM saved_searches s
         INNER JOIN members m ON m.id = s.member_id AND m.status = 'active'
         WHERE s.org_id = ? AND s.alerts_opt_in = 1`,
        [orgId]
      );
      if (searches.length) {
        const listings = await openListings(orgId, taxonomy);
        for (const s of searches) {
          const baseline = !(await isBaselined(s.id));
          alertsCreated += await record(orgId, s.member_id, "saved_search", s.id, await savedSearchMatches(s, listings, taxonomy, now), baseline);
        }
      }
      const needs = await query<{ id: string; member_id: string; capability_id: string | null }>(
        `SELECT n.id, n.member_id, n.capability_id FROM partner_needs n
         INNER JOIN members m ON m.id = n.member_id AND m.status = 'active'
         WHERE n.org_id = ? AND n.alerts_opt_in = 1 AND n.status = 'open' AND n.capability_id IS NOT NULL`,
        [orgId]
      );
      if (needs.length) {
        const candidates = await loadPartnerCandidates(orgId, taxonomy);
        for (const n of needs) {
          const baseline = !(await isBaselined(n.id));
          alertsCreated += await record(orgId, n.member_id, "partner_need", n.id, await partnerNeedMatches(n, candidates, taxonomy), baseline);
        }
      }

      // Email digests, one per business.
      const pending = await query<{ member_id: string; business_name: string; email: string | null; pref: EmailPreference | null; n: number; last_emailed: Date | null }>(
        `SELECT a.member_id, m.business_name, m.email, np.opportunity_matches AS pref, COUNT(*) AS n,
                (SELECT MAX(x.emailed_at) FROM member_alerts x WHERE x.member_id = a.member_id) AS last_emailed
         FROM member_alerts a INNER JOIN members m ON m.id = a.member_id
         LEFT JOIN notification_preferences np ON np.member_id = a.member_id
         WHERE a.org_id = ? AND a.is_baseline = 0 AND a.emailed_at IS NULL AND a.read_at IS NULL
         GROUP BY a.member_id, m.business_name, m.email, np.opportunity_matches`,
        [orgId]
      );
      for (const p of pending) {
        if (!p.email || !shouldEmail(p.pref ?? "weekly", Number(p.n), p.last_emailed ? new Date(p.last_emailed) : null, now)) continue;
        const items = await query<{ id: string; title: string; detail: string | null; href: string }>(
          `SELECT id, title, detail, href FROM member_alerts
           WHERE member_id = ? AND is_baseline = 0 AND emailed_at IS NULL AND read_at IS NULL ORDER BY created_at LIMIT 50`,
          [p.member_id]
        );
        // Claim the rows first so an overlapping run cannot email the same alerts.
        const ids = items.map((i) => i.id);
        const claimed = await execute(
          `UPDATE member_alerts SET emailed_at = ? WHERE id IN (${ids.map(() => "?").join(",")}) AND emailed_at IS NULL`,
          [now, ...ids]
        );
        if (claimed.affectedRows !== ids.length) continue;
        const { subject, text } = alertDigest(
          p.business_name,
          items.map((i) => ({ title: i.title, detail: i.detail, url: `${opts.baseUrl}${i.href}` })),
          `${opts.baseUrl}/portal/opportunities#alerts`
        );
        let ok = false;
        try {
          const r = await sendPlatformEmail({ orgId, to: p.email, subject, textBody: text, category: "opportunity_alert" });
          sandboxed = r.sandboxed;
          ok = r.sandboxed || r.delivered;
        } catch {
          ok = false;
        }
        if (ok) emailsSent++;
        // On failure release the claim so the next run retries; the in-app alerts stay visible either way.
        else await execute(`UPDATE member_alerts SET emailed_at = NULL WHERE id IN (${ids.map(() => "?").join(",")})`, ids);
      }
    }
    await execute("UPDATE alert_runs SET finished_at = NOW(), alerts_created = ?, emails_sent = ? WHERE id = ?", [alertsCreated, emailsSent, runId]);
    return { runId, alertsCreated, emailsSent, sandboxed, orgs: orgs.length };
  } catch (e) {
    await execute("UPDATE alert_runs SET finished_at = NOW(), alerts_created = ?, emails_sent = ?, error = ? WHERE id = ?", [
      alertsCreated, emailsSent, String(e instanceof Error ? e.message : e).slice(0, 2000), runId,
    ]);
    throw e;
  }
}
