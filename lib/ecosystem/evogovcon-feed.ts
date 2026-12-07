/**
 * EVOGOVCON → EVOALLIANCE opportunity feed: signature verification and
 * payload parsing. Pure (no DB, no path aliases) so it can be unit-tested
 * directly with `node --test`.
 *
 * Wire format and signing scheme are documented in docs/EVOGOVCON_FEED.md.
 */
import crypto from "node:crypto";
import { z } from "zod";

export const FEED_SIGNATURE_HEADER = "x-evogovcon-signature";
export const FEED_TIMESTAMP_HEADER = "x-evogovcon-timestamp";

/** Requests signed more than this far from server time are rejected (replay protection). */
export const FEED_MAX_SKEW_SECONDS = 300;

/** Maximum opportunities accepted in one request. */
export const FEED_MAX_BATCH = 100;

/** Maximum raw body size accepted (bytes). */
export const FEED_MAX_BODY_BYTES = 512 * 1024;

export function signFeedPayload(secret: string, timestamp: string, rawBody: string): string {
  const hex = crypto
    .createHmac("sha256", secret)
    .update(`${timestamp}.${rawBody}`)
    .digest("hex");
  return `sha256=${hex}`;
}

export type SignatureCheck =
  | { ok: true }
  | { ok: false; status: 401; error: string };

/**
 * Verifies `X-EVOGOVCON-Signature: sha256=<hex>` over `${timestamp}.${rawBody}`
 * with HMAC-SHA256, plus a timestamp freshness window.
 */
export function verifyFeedSignature(
  secret: string,
  timestamp: string | null,
  signature: string | null,
  rawBody: string,
  nowSeconds: number = Math.floor(Date.now() / 1000)
): SignatureCheck {
  if (!timestamp || !signature) {
    return { ok: false, status: 401, error: "Missing signature or timestamp header." };
  }
  if (!/^\d{9,11}$/.test(timestamp)) {
    return { ok: false, status: 401, error: "Invalid timestamp." };
  }
  if (Math.abs(nowSeconds - Number(timestamp)) > FEED_MAX_SKEW_SECONDS) {
    return { ok: false, status: 401, error: "Timestamp outside the allowed window." };
  }

  const expected = Buffer.from(signFeedPayload(secret, timestamp, rawBody));
  const given = Buffer.from(signature.trim());
  if (expected.length !== given.length || !crypto.timingSafeEqual(expected, given)) {
    return { ok: false, status: 401, error: "Signature mismatch." };
  }
  return { ok: true };
}

export const FEED_CATEGORIES = [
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

const stringList = z
  .array(z.string().trim().min(1).max(120))
  .max(50)
  .optional()
  .default([]);

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((v) => (v ? v : null));

const FeedItemSchema = z.object({
  id: z
    .string()
    .trim()
    .min(1, "id is required")
    .max(191)
    .regex(/^[A-Za-z0-9._:\-\/]+$/, "id may only contain letters, digits and . _ : - /"),
  action: z.enum(["upsert", "withdraw"]).optional().default("upsert"),
  title: z.string().trim().min(3).max(255).optional(),
  summary: z.string().trim().min(15).max(5000).optional(),
  category: z.enum(FEED_CATEGORIES).optional().default("gov_contract"),
  url: z.url({ protocol: /^https$/ }).max(2048).optional(),
  naics_codes: stringList,
  capabilities_needed: stringList,
  set_asides: stringList,
  agency: optionalText(255),
  solicitation_number: optionalText(120),
  requirements: optionalText(5000),
  location: optionalText(255),
  estimated_value_band: optionalText(100),
  response_deadline: z.iso
    .datetime({ offset: true })
    .or(z.iso.date())
    .optional(),
  updated_at: z.iso.datetime({ offset: true }).optional(),
});

export type FeedItem = z.infer<typeof FeedItemSchema>;

/** A validated item ready to write to the `opportunities` table. */
export type NormalizedFeedItem =
  | { action: "withdraw"; externalId: string }
  | {
      action: "upsert";
      externalId: string;
      title: string;
      summary: string;
      category: (typeof FEED_CATEGORIES)[number];
      externalUrl: string | null;
      naicsCodes: string[];
      capabilitiesNeeded: string[];
      requirements: string | null;
      location: string | null;
      estimatedValueBand: string | null;
      expiresAt: Date | null;
      externalUpdatedAt: Date | null;
    };

export type FeedItemResult =
  | { ok: true; item: NormalizedFeedItem }
  | { ok: false; index: number; id: string | null; error: string };

function buildRequirements(item: FeedItem): string | null {
  const lines: string[] = [];
  if (item.agency) lines.push(`Agency: ${item.agency}`);
  if (item.solicitation_number) lines.push(`Solicitation #: ${item.solicitation_number}`);
  if (item.set_asides.length) lines.push(`Set-asides: ${item.set_asides.join(", ")}`);
  if (item.requirements) lines.push(item.requirements);
  return lines.length ? lines.join("\n") : null;
}

function parseDeadline(raw: string | undefined): Date | null {
  if (!raw) return null;
  // A bare date means "open through the end of that day" (UTC).
  const d = /^\d{4}-\d{2}-\d{2}$/.test(raw) ? new Date(`${raw}T23:59:59Z`) : new Date(raw);
  return Number.isNaN(d.getTime()) ? null : d;
}

/**
 * Parses a request body: either `{ "opportunities": [...] }` or a single
 * opportunity object. Each item is validated independently so one bad item
 * does not reject the batch.
 */
export function parseFeedBody(
  body: unknown
): { ok: true; results: FeedItemResult[] } | { ok: false; error: string } {
  const items: unknown[] | null =
    body && typeof body === "object" && Array.isArray((body as { opportunities?: unknown }).opportunities)
      ? (body as { opportunities: unknown[] }).opportunities
      : body && typeof body === "object" && !Array.isArray(body)
        ? [body]
        : null;

  if (!items) return { ok: false, error: "Body must be an object or { opportunities: [...] }." };
  if (items.length === 0) return { ok: false, error: "No opportunities in request." };
  if (items.length > FEED_MAX_BATCH) {
    return { ok: false, error: `At most ${FEED_MAX_BATCH} opportunities per request.` };
  }

  const results: FeedItemResult[] = items.map((raw, index) => {
    const parsed = FeedItemSchema.safeParse(raw);
    const rawId =
      raw && typeof raw === "object" && typeof (raw as { id?: unknown }).id === "string"
        ? ((raw as { id: string }).id)
        : null;
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      const path = issue?.path.join(".") || "item";
      return { ok: false, index, id: rawId, error: `${path}: ${issue?.message ?? "invalid"}` };
    }
    const item = parsed.data;
    if (item.action === "withdraw") {
      return { ok: true, item: { action: "withdraw", externalId: item.id } };
    }
    if (!item.title || !item.summary) {
      return {
        ok: false,
        index,
        id: item.id,
        error: "title and summary are required unless action is \"withdraw\".",
      };
    }
    return {
      ok: true,
      item: {
        action: "upsert",
        externalId: item.id,
        title: item.title,
        summary: item.summary,
        category: item.category,
        externalUrl: item.url ?? null,
        naicsCodes: item.naics_codes,
        capabilitiesNeeded: item.capabilities_needed,
        requirements: buildRequirements(item),
        location: item.location,
        estimatedValueBand: item.estimated_value_band,
        expiresAt: parseDeadline(item.response_deadline),
        externalUpdatedAt: item.updated_at ? new Date(item.updated_at) : null,
      },
    };
  });

  return { ok: true, results };
}
