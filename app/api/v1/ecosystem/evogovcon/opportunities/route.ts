import { NextResponse, type NextRequest } from "next/server";
import { revalidatePath } from "next/cache";
import crypto from "crypto";
import { execute, queryOne } from "@/lib/db/mysql";
import { DEFAULT_ORG_SLUG } from "@/lib/auth/constants";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { logAuditEvent } from "@/lib/security/audit";
import {
  FEED_MAX_BODY_BYTES,
  FEED_SIGNATURE_HEADER,
  FEED_TIMESTAMP_HEADER,
  parseFeedBody,
  verifyFeedSignature,
  type NormalizedFeedItem,
} from "@/lib/ecosystem/evogovcon-feed";
import { getFeedSecret, isFeedAutoPublish } from "@/lib/ecosystem/evogovcon-feed-config";

/**
 * EVOGOVCON → EVOALLIANCE opportunity feed (push).
 *
 *   POST /api/v1/ecosystem/evogovcon/opportunities
 *
 * HMAC-signed; see docs/EVOGOVCON_FEED.md for the wire format.
 * Items are upserted into `opportunities` keyed by EVOGOVCON's own id
 * (`external_source_id`), so re-sending an item updates it instead of
 * duplicating it.
 */

type Outcome = "created" | "updated" | "withdrawn" | "unchanged" | "stale" | "not_found";

const json = (body: unknown, status = 200) => NextResponse.json(body, { status });

export async function POST(request: NextRequest) {
  const secret = getFeedSecret();
  if (!secret || secret.length < 32) {
    return json({ error: "EVOGOVCON feed is not configured on this server." }, 503);
  }

  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    "unknown";
  const limit = checkRateLimit("evogovcon_feed", ip, 60, 60_000);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Too many requests." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } }
    );
  }

  const declaredLength = Number(request.headers.get("content-length") || 0);
  if (declaredLength > FEED_MAX_BODY_BYTES) {
    return json({ error: "Payload too large." }, 413);
  }
  const rawBody = await request.text();
  if (Buffer.byteLength(rawBody) > FEED_MAX_BODY_BYTES) {
    return json({ error: "Payload too large." }, 413);
  }

  const sig = verifyFeedSignature(
    secret,
    request.headers.get(FEED_TIMESTAMP_HEADER),
    request.headers.get(FEED_SIGNATURE_HEADER),
    rawBody
  );
  if (!sig.ok) return json({ error: sig.error }, sig.status);

  let body: unknown;
  try {
    body = JSON.parse(rawBody);
  } catch {
    return json({ error: "Body is not valid JSON." }, 400);
  }

  const parsed = parseFeedBody(body);
  if (!parsed.ok) return json({ error: parsed.error }, 400);

  const org = await queryOne<{ id: string }>(
    "SELECT id FROM organizations WHERE slug = ?",
    [DEFAULT_ORG_SLUG]
  );
  if (!org) return json({ error: "Alliance organization not found." }, 500);

  const results: Array<
    | { id: string; outcome: Outcome; opportunity_id?: string }
    | { index: number; id: string | null; error: string }
  > = [];
  const counts: Record<Outcome | "rejected", number> = {
    created: 0,
    updated: 0,
    withdrawn: 0,
    unchanged: 0,
    stale: 0,
    not_found: 0,
    rejected: 0,
  };

  for (const r of parsed.results) {
    if (!r.ok) {
      counts.rejected++;
      results.push({ index: r.index, id: r.id, error: r.error });
      continue;
    }
    try {
      const { outcome, opportunityId } = await applyItem(org.id, r.item);
      counts[outcome]++;
      results.push({ id: r.item.externalId, outcome, opportunity_id: opportunityId });
    } catch (err) {
      counts.rejected++;
      console.error("EVOGOVCON feed item failed:", r.item.externalId, err);
      results.push({ index: -1, id: r.item.externalId, error: "Could not be saved." });
    }
  }

  await logAuditEvent({
    orgId: org.id,
    action: "ecosystem.evogovcon_feed_received",
    entityType: "opportunity_feed",
    metadata: { ...counts, ip, items: parsed.results.length },
  });

  if (counts.created || counts.updated || counts.withdrawn) {
    revalidatePath("/opportunities");
    revalidatePath("/portal/opportunities");
    revalidatePath("/opportunity-admin");
  }

  return json({
    received: parsed.results.length,
    ...counts,
    auto_publish: isFeedAutoPublish(),
    results,
  });
}

async function applyItem(
  orgId: string,
  item: NormalizedFeedItem
): Promise<{ outcome: Outcome; opportunityId?: string }> {
  const existing = await queryOne<{
    id: string;
    status: string;
    external_updated_at: Date | string | null;
  }>(
    `SELECT id, status, external_updated_at FROM opportunities
     WHERE org_id = ? AND source_type = 'evogovcon' AND external_source_id = ?`,
    [orgId, item.externalId]
  );

  if (item.action === "withdraw") {
    if (!existing) return { outcome: "not_found" };
    if (existing.status === "expired" || existing.status === "archived") {
      return { outcome: "unchanged", opportunityId: existing.id };
    }
    // 'expired' marks a feed withdrawal; 'archived' is reserved for admin decisions.
    await execute("UPDATE opportunities SET status = 'expired' WHERE id = ?", [existing.id]);
    return { outcome: "withdrawn", opportunityId: existing.id };
  }

  if (
    existing?.external_updated_at &&
    item.externalUpdatedAt &&
    item.externalUpdatedAt.getTime() < new Date(existing.external_updated_at).getTime()
  ) {
    return { outcome: "stale", opportunityId: existing.id };
  }

  const initialStatus = isFeedAutoPublish() ? "approved" : "pending";
  const fields = [
    item.category,
    item.title,
    item.summary,
    item.requirements,
    JSON.stringify(item.naicsCodes),
    JSON.stringify(item.capabilitiesNeeded),
    item.location,
    item.estimatedValueBand,
    item.externalUrl,
    item.expiresAt,
    item.externalUpdatedAt,
  ];

  if (existing) {
    // Admin decisions stick: an archived item stays archived. A previously
    // withdrawn ('expired') item that EVOGOVCON re-publishes comes back.
    const status = existing.status === "expired" ? initialStatus : existing.status;
    await execute(
      `UPDATE opportunities SET
         category = ?, title = ?, summary = ?, requirements = ?,
         naics_codes_json = ?, capabilities_needed_json = ?, location = ?,
         estimated_value_band = ?, external_url = ?, expires_at = ?,
         external_updated_at = ?, status = ?
       WHERE id = ?`,
      [...fields, status, existing.id]
    );
    return { outcome: "updated", opportunityId: existing.id };
  }

  const id = crypto.randomUUID();
  try {
    await execute(
      `INSERT INTO opportunities (
         id, org_id, member_id, source_type, external_source_id,
         category, title, summary, requirements, naics_codes_json, capabilities_needed_json,
         location, estimated_value_band, external_url, expires_at, external_updated_at, status
       ) VALUES (?, ?, NULL, 'evogovcon', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, orgId, item.externalId, ...fields, initialStatus]
    );
  } catch (err) {
    // Two deliveries of a new item raced; the other one won. Apply as an update.
    if ((err as { code?: string }).code === "ER_DUP_ENTRY") return applyItem(orgId, item);
    throw err;
  }
  return { outcome: "created", opportunityId: id };
}
