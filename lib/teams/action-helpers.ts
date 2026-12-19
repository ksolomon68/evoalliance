import "server-only";
import crypto from "crypto";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { execute } from "@/lib/db/mysql";
import { TeamAccessError } from "@/lib/teams/access";

/** An error whose message is safe to show the member. */
export class UserError extends Error {}

export function isDupError(e: unknown): boolean {
  return !!e && typeof e === "object" && (e as { code?: string }).code === "ER_DUP_ENTRY";
}

/** Only same-app portal paths are allowed as return targets. */
export function safeReturn(raw: FormDataEntryValue | null, fallback: string): string {
  const s = typeof raw === "string" ? raw : "";
  return s.startsWith("/portal/") && !s.startsWith("//") && !s.includes("\\") ? s : fallback;
}

function withParams(path: string, params: Record<string, string>): string {
  const [base, hash] = path.split("#");
  const url = new URL(base, "http://x");
  url.searchParams.delete("notice");
  url.searchParams.delete("error");
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  return `${url.pathname}${url.search}${hash ? `#${hash}` : ""}`;
}

/**
 * Runs an action body, then redirects back with ?notice= or ?error=.
 * Known errors (permission, validation) become messages; anything else is
 * rethrown so it is logged. redirect() runs outside the try block on purpose.
 */
export async function runAndReturn(
  returnTo: string,
  body: () => Promise<string | { notice?: string; redirectTo?: string } | void>
): Promise<never> {
  let notice: string | undefined;
  let error: string | undefined;
  let target = returnTo;
  try {
    const out = await body();
    if (typeof out === "string") notice = out;
    else if (out) {
      notice = out.notice;
      if (out.redirectTo) target = out.redirectTo;
    }
  } catch (e) {
    if (e instanceof UserError || e instanceof TeamAccessError) error = e.message;
    else throw e;
  }
  revalidatePath("/portal", "layout");
  redirect(withParams(target, error ? { error } : notice ? { notice } : {}));
}

export async function logTeamActivity(
  pursuitId: string,
  actor: { userId?: string | null; memberId?: string | null },
  action: string,
  summary: string
): Promise<void> {
  await execute(
    "INSERT INTO team_activity (id, pursuit_id, actor_user_id, actor_member_id, action, summary) VALUES (?, ?, ?, ?, ?, ?)",
    [crypto.randomUUID(), pursuitId, actor.userId ?? null, actor.memberId ?? null, action, summary.slice(0, 500)]
  );
}

export function str(fd: FormData, key: string, max = 5000): string {
  return String(fd.get(key) ?? "").trim().slice(0, max);
}

export function optStr(fd: FormData, key: string, max = 5000): string | null {
  const s = str(fd, key, max);
  return s ? s : null;
}

export function optMoney(fd: FormData, key: string): number | null {
  const raw = str(fd, key, 40).replace(/[$,\s]/g, "");
  if (!raw) return null;
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0) throw new UserError(`Enter a valid non-negative amount for ${key}.`);
  return Math.round(n * 100) / 100;
}

export function currencyOf(fd: FormData, key = "currency"): string {
  const c = str(fd, key, 3).toUpperCase();
  return /^[A-Z]{3}$/.test(c) ? c : "USD";
}

export function newIdempotencyKey(): string {
  return crypto.randomUUID();
}

export function hashToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}
