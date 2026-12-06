import "server-only";
import crypto from "crypto";
import tls from "tls";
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

function getDeliveryMode(): "smtp" | "resend" | "sandbox" {
  const mode = (process.env.EMAIL_DELIVERY_MODE || "sandbox").toLowerCase();
  if (
    (mode === "smtp" || mode === "live") &&
    process.env.SMTP_HOST &&
    process.env.SMTP_USER &&
    process.env.SMTP_PASS
  ) {
    return "smtp";
  }
  if (mode === "live" && process.env.RESEND_API_KEY) {
    return "resend";
  }
  return "sandbox";
}

export function isEmailSandboxed(): boolean {
  return getDeliveryMode() === "sandbox";
}

/**
 * Minimal zero-dependency SMTP over TLS (port 465) with AUTH LOGIN for cPanel Exim.
 */
async function sendViaSmtpTls(params: {
  host: string;
  port: number;
  user: string;
  pass: string;
  fromHeader: string;
  fromAddr: string;
  to: string;
  subject: string;
  textBody: string;
}): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = tls.connect(
      {
        host: params.host,
        port: params.port,
        rejectUnauthorized: process.env.SMTP_REJECT_UNAUTHORIZED !== "false",
      },
      () => {
        // Connected; wait for 220 greeting
      }
    );

    socket.setTimeout(15_000);
    let buffer = "";
    let step = 0;

    const safeSubject = params.subject.replace(/[\r\n]+/g, " ");
    const safeBody = params.textBody.replace(/^\./gm, "..").replace(/\r?\n/g, "\r\n");

    const commands = [
      `EHLO ${params.host}`,
      "AUTH LOGIN",
      Buffer.from(params.user).toString("base64"),
      Buffer.from(params.pass).toString("base64"),
      `MAIL FROM:<${params.fromAddr}>`,
      `RCPT TO:<${params.to}>`,
      "DATA",
      [
        `From: ${params.fromHeader}`,
        `To: <${params.to}>`,
        `Subject: ${safeSubject}`,
        `Date: ${new Date().toUTCString()}`,
        "MIME-Version: 1.0",
        'Content-Type: text/plain; charset="UTF-8"',
        "",
        safeBody,
        ".",
      ].join("\r\n"),
      "QUIT",
    ];

    const finish = (ok: boolean) => {
      try {
        socket.destroy();
      } catch {}
      resolve(ok);
    };

    socket.on("timeout", () => finish(false));
    socket.on("error", (err) => {
      console.error("SMTP delivery error:", err.message);
      finish(false);
    });

    socket.on("data", (chunk) => {
      buffer += chunk.toString("utf8");
      const lines = buffer.split("\r\n");
      buffer = lines.pop() ?? "";

      for (const line of lines) {
        if (!line || line[3] === "-") continue; // Multi-line SMTP response
        const code = parseInt(line.slice(0, 3), 10);
        if (code >= 400) {
          console.error("SMTP rejected command at step", step, ":", line);
          finish(false);
          return;
        }
        if (step < commands.length) {
          socket.write(`${commands[step]}\r\n`);
          step++;
        } else {
          finish(true);
          return;
        }
      }
    });
  });
}

/**
 * EVOAlliance notification adapter supporting:
 * - cPanel SMTP over TLS (`EMAIL_DELIVERY_MODE=smtp` + `SMTP_HOST/USER/PASS`)
 * - Resend HTTPS API (`EMAIL_DELIVERY_MODE=live` + `RESEND_API_KEY`)
 * - Sandboxed DB outbox (`EMAIL_DELIVERY_MODE=sandbox`)
 */
export async function sendPlatformEmail(
  input: TransactionalEmailInput
): Promise<{ delivered: boolean; sandboxed: boolean; messageId: string }> {
  const messageId = crypto.randomUUID();
  const mode = getDeliveryMode();

  if (mode === "sandbox") {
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

  if (mode === "smtp") {
    const user = process.env.SMTP_USER!;
    const fromHeader = process.env.EMAIL_FROM || `EVOAlliance <${user}>`;
    const ok = await sendViaSmtpTls({
      host: process.env.SMTP_HOST!,
      port: parseInt(process.env.SMTP_PORT || "465", 10),
      user,
      pass: process.env.SMTP_PASS!,
      fromHeader,
      fromAddr: user,
      to: input.to.toLowerCase(),
      subject: input.subject,
      textBody: input.textBody,
    });
    return { delivered: ok, sandboxed: false, messageId };
  }

  const fromAddress =
    process.env.EMAIL_FROM || "EVOAlliance <alliance@evobrand.net>";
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
