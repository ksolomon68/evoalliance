import crypto from "crypto";
import { NextResponse } from "next/server";
import { runAlerts } from "@/lib/alerts/run";

/**
 * Scheduled alert delivery for every chapter.
 *
 *   curl -X POST -H "Authorization: Bearer $CRON_SECRET" https://<site>/api/cron/alerts
 *
 * Disabled (404) unless CRON_SECRET is set to at least 32 characters. Emails go to the
 * sandbox outbox unless live delivery is explicitly configured (EMAIL_DELIVERY_MODE).
 */
export async function POST(req: Request) {
  const secret = process.env.CRON_SECRET ?? "";
  if (secret.length < 32) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const given = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  const a = crypto.createHash("sha256").update(given).digest();
  const b = crypto.createHash("sha256").update(secret).digest();
  if (!given || !crypto.timingSafeEqual(a, b)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const baseUrl = (process.env.NEXT_PUBLIC_SITE_URL || new URL(req.url).origin).replace(/\/$/, "");
  try {
    const result = await runAlerts({ trigger: "cron", baseUrl });
    return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "Alert run failed; see alert_runs for details." }, { status: 500 });
  }
}
