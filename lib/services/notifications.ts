import "server-only";
import crypto from "crypto";
import { execute } from "@/lib/db/mysql";

export type TransactionalEmailInput = {
  orgId?: string | null;
  to: string;
  subject: string;
  textBody: string;
  category:
    | "auth_reset"
    | "invite"
    | "welcome"
    | "connection_request"
    | "referral"
    | "opportunity_alert"
    | "event_confirmation"
    | "system";
};

export function isEmailSandboxed(): boolean {
  const mode = (process.env.EMAIL_DELIVERY_MODE || "sandbox").toLowerCase();
  return mode !== "live" || !process.env.RESEND_API_KEY;
}

/**
 * Sandboxed-by-default notification adapter.
 * Inherited ChamberCore credentials are never used; outbound messages are captured in
 * `sandbox_outbox_emails` until EVOAlliance domain delivery is explicitly enabled.
 */
export async function sendPlatformEmail(
  input: TransactionalEmailInput
): Promise<{ delivered: boolean; sandboxed: boolean; messageId: string }> {
  const messageId = crypto.randomUUID();

  if (isEmailSandboxed()) {
    try {
      await execute(
        `INSERT INTO sandbox_outbox_emails (
          id, org_id, recipient_email, subject, body_text, category, delivery_mode
        ) VALUES (?, ?, ?, ?, ?, ?, 'sandbox')`,
        [
          messageId,
          input.orgId ?? null,
          input.to.toLowerCase(),
          input.subject,
          input.textBody,
          input.category,
        ]
      );
    } catch {
      // Safe fallback if table not yet migrated
    }
    return { delivered: false, sandboxed: true, messageId };
  }

  // Live Resend HTTPS adapter (only active when EMAIL_DELIVERY_MODE=live AND RESEND_API_KEY configured for EVOAlliance)
  const fromAddress =
    process.env.EMAIL_FROM || "EVOAlliance <noreply@evoalliance.com>";
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: fromAddress,
      to: [input.to],
      subject: input.subject,
      text: input.textBody,
    }),
  });

  return {
    delivered: res.ok,
    sandboxed: false,
    messageId,
  };
}
