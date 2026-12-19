"use server";

import { redirect } from "next/navigation";
import { headers, cookies } from "next/headers";
import { z } from "zod";
import crypto from "crypto";
import { queryOne, execute, transaction } from "@/lib/db/mysql";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { signJwt } from "@/lib/auth/jwt";
import {
  CURRENT_ORG_COOKIE,
  AUTH_COOKIE_NAME,
  DEFAULT_ORG_SLUG,
  DEFAULT_MARKET_REGION,
} from "@/lib/auth/constants";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { logAuditEvent } from "@/lib/security/audit";
import { sendPlatformEmail } from "@/lib/services/notifications";
import type { PlanTier } from "@/lib/types/database.types";
import { MEMBERSHIP_LEVELS, FOUNDING_OFFER } from "@/lib/membership-catalog";

export type FormState = { error?: string; success?: boolean; message?: string } | undefined;

async function getClientKey(email?: string): Promise<string> {
  const h = await headers();
  const ip =
    h.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    h.get("x-real-ip") ||
    "local";
  return `${ip}:${(email || "").toLowerCase()}`;
}

async function ensureCanonicalAllianceOrg(conn: any): Promise<{
  id: string;
  slug: string;
}> {
  const [rows] = await conn.query(
    "SELECT id, slug FROM organizations WHERE slug = ? LIMIT 1",
    [DEFAULT_ORG_SLUG]
  );
  if (Array.isArray(rows) && rows.length > 0) {
    return rows[0] as { id: string; slug: string };
  }
  const canonicalId = "00000000-0000-4000-8000-000000000001";
  await conn.execute(
    `INSERT IGNORE INTO organizations (id, name, slug, primary_color, plan_tier, member_limit)
     VALUES (?, 'EVOALLIANCE', ?, '#003258', 'enterprise', NULL)`,
    [canonicalId, DEFAULT_ORG_SLUG]
  );
  return { id: canonicalId, slug: DEFAULT_ORG_SLUG };
}

const JoinAllianceSchema = z.object({
  businessName: z.string().min(2, "Company name must be at least 2 characters."),
  contactName: z.string().min(2, "Primary executive or contact name is required."),
  email: z.string().email("Enter a valid business email address."),
  phone: z.string().optional(),
  industry: z.string().min(2, "Select or enter your primary industry."),
  marketRegion: z.string().min(2).default(DEFAULT_MARKET_REGION),
  planSlug: z.string().optional(),
  foundingInterest: z.string().optional(),
  password: z.string().min(8, "Password must be at least 8 characters."),
});

/**
 * Primary EVOALLIANCE public onboarding action (`/join` — "Join the Alliance").
 * Enrolls a business account into the canonical EVOALLIANCE network with a structured
 * Business Intelligence Profile, Directory Listing, and Primary Authorized Representative.
 */
export async function joinAlliance(
  _prevState: FormState,
  formData: FormData
): Promise<FormState> {
  const rawEmail = String(formData.get("email") || "");
  const rl = checkRateLimit("auth:join", await getClientKey(rawEmail), 8, 60_000);
  if (!rl.allowed) {
    return {
      error: `Too many registration attempts. Please wait ${rl.retryAfterSeconds}s and try again.`,
    };
  }

  const parsed = JoinAllianceSchema.safeParse({
    businessName: formData.get("businessName"),
    contactName: formData.get("contactName"),
    email: rawEmail,
    phone: formData.get("phone") || undefined,
    industry: formData.get("industry"),
    marketRegion: formData.get("marketRegion") || DEFAULT_MARKET_REGION,
    planSlug: formData.get("planSlug") || undefined,
    foundingInterest: formData.get("foundingInterest") || undefined,
    password: formData.get("password"),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid application details." };
  }

  const d = parsed.data;
  const emailLower = d.email.toLowerCase();

  let existingUser: { id: string } | null = null;
  try {
    existingUser = await queryOne<{ id: string }>(
      "SELECT id FROM users WHERE email = ?",
      [emailLower]
    );
  } catch (err: any) {
    console.error("Join DB lookup failed:", err);
    return {
      error:
        "Cannot connect to the EVOALLIANCE MySQL database. Verify MYSQL_HOST, MYSQL_DATABASE, MYSQL_USER, and MYSQL_PASSWORD in .env.local (and that schema_mysql.sql is imported).",
    };
  }
  if (existingUser) {
    return { error: "An account with this email address already exists. Please sign in." };
  }

  const userId = crypto.randomUUID();
  const memberId = crypto.randomUUID();
  const listingId = crypto.randomUUID();
  const repId = crypto.randomUUID();
  const passwordHash = await hashPassword(d.password);
  const memberSince = new Date().toISOString().split("T")[0];
  const isFounding =
    d.foundingInterest === "on" || d.planSlug === "founding-alliance" ? 1 : 0;

  try {
    await transaction(async (conn) => {
      const allianceOrg = await ensureCanonicalAllianceOrg(conn);

      let selectedPlanId: string | null = null;
      if (d.planSlug) {
        const catalogPlan = MEMBERSHIP_LEVELS.find((plan) => plan.slug === d.planSlug);
        const foundingPlan = d.planSlug === FOUNDING_OFFER.slug;
        if (catalogPlan || foundingPlan) {
          const plan = catalogPlan ?? MEMBERSHIP_LEVELS[1];
          await conn.execute(
            `INSERT INTO membership_plans
              (id, org_id, slug, name, tier_category, description, monthly_price, annual_price,
               promotional_price, promotional_label, included_seats, is_founding, is_public, is_active)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 1)
             ON DUPLICATE KEY UPDATE id = id`,
            [crypto.randomUUID(), allianceOrg.id, d.planSlug,
              foundingPlan ? "Founding Membership" : plan.name,
              foundingPlan ? "founding" : plan.slug === "corporate-enterprise" ? "corporate" : "business",
              plan.description, foundingPlan ? null : plan.monthly, plan.annual,
              foundingPlan ? FOUNDING_OFFER.firstYear : null,
              foundingPlan ? "First year only; renews at $990/year" : null,
              plan.seats, foundingPlan ? 1 : 0]
          );
        }
        try {
          const [planRows] = await conn.query(
            "SELECT id FROM membership_plans WHERE org_id = ? AND slug = ? LIMIT 1",
            [allianceOrg.id, d.planSlug]
          );
          if (Array.isArray(planRows) && planRows.length > 0) {
            selectedPlanId = (planRows[0] as { id: string }).id;
          }
        } catch {
          selectedPlanId = null;
        }
        if ((catalogPlan || foundingPlan) && !selectedPlanId) {
          throw new Error("Selected membership plan could not be saved.");
        }
      }

      await conn.execute(
        "INSERT INTO users (id, email, password_hash, full_name, role) VALUES (?, ?, ?, ?, 'member')",
        [userId, emailLower, passwordHash, d.contactName]
      );

      await conn.execute(
        `INSERT INTO members (
          id, org_id, user_id, plan_id, business_name, contact_name, email, phone,
          category, market_region, is_founding, tier, status, member_since
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)`,
        [
          memberId,
          allianceOrg.id,
          userId,
          selectedPlanId,
          d.businessName,
          d.contactName,
          emailLower,
          d.phone ?? null,
          d.industry,
          d.marketRegion,
          isFounding,
          isFounding ? "gold" : "silver",
          memberSince,
        ]
      );

      await conn.execute(
        `INSERT INTO directory_listings (id, org_id, member_id, is_public)
         VALUES (?, ?, ?, 0)`,
        [listingId, allianceOrg.id, memberId]
      );

      await conn.execute(
        `INSERT INTO business_profiles (
          member_id, org_id, industry, headquarters_city, service_areas_json,
          visibility_level, completeness_score
        ) VALUES (?, ?, ?, ?, ?, 'members_only', 30)`,
        [
          memberId,
          allianceOrg.id,
          d.industry,
          d.marketRegion,
          JSON.stringify([d.marketRegion]),
        ]
      );

      await conn.execute(
        `INSERT INTO business_representatives (
          id, org_id, member_id, user_id, full_name, email, phone, rep_role
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 'primary')`,
        [
          repId,
          allianceOrg.id,
          memberId,
          userId,
          d.contactName,
          emailLower,
          d.phone ?? null,
        ]
      );
    });
  } catch (err) {
    console.error("EVOALLIANCE onboarding transaction failed:", err);
    return {
      error:
        "Unable to complete membership registration right now. Verify database connectivity and try again.",
    };
  }

  await logAuditEvent({
    actorUserId: userId,
    actorMemberId: memberId,
    action: "member.joined_alliance",
    entityType: "member",
    entityId: memberId,
    metadata: { marketRegion: d.marketRegion, foundingInterest: Boolean(isFounding) },
  });

  await sendPlatformEmail({
    to: emailLower,
    subject: "Welcome to EVOALLIANCE — Your Business Intelligence Hub Is Ready",
    textBody: `Welcome to EVOALLIANCE, ${d.contactName} (${d.businessName}). Complete your Intelligent Business Profile in the Business Intelligence Hub to unlock strategic matchmaking and opportunities.`,
    category: "welcome",
  });

  const token = signJwt({
    sub: userId,
    email: emailLower,
    role: "member",
  });

  const cookieStore = await cookies();
  cookieStore.set(AUTH_COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 14,
  });

  redirect("/portal/dues?welcome=1");
}

/**
 * Administrative Alliance Chapter / Network Initialization (`signup` retained for admin org setup).
 */
const AdminOrgSetupSchema = z.object({
  chamberName: z.string().min(2, "Alliance or chapter name must be at least 2 characters."),
  email: z.string().email("Enter a valid email address."),
  password: z.string().min(8, "Password must be at least 8 characters."),
  planTier: z.enum(["starter", "professional", "enterprise"]).default("enterprise"),
});

function slugify(input: string) {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

const PLAN_MEMBER_LIMITS: Record<PlanTier, number | null> = {
  starter: 200,
  professional: 500,
  enterprise: null,
};

export async function signup(
  _prevState: FormState,
  formData: FormData
): Promise<FormState> {
  const rawEmail = String(formData.get("email") || "");
  const rl = checkRateLimit("auth:admin-setup", await getClientKey(rawEmail), 5, 60_000);
  if (!rl.allowed) {
    return { error: `Too many requests. Try again in ${rl.retryAfterSeconds}s.` };
  }

  const parsed = AdminOrgSetupSchema.safeParse({
    chamberName: formData.get("chamberName") || "EVOALLIANCE",
    email: rawEmail,
    password: formData.get("password"),
    planTier: formData.get("planTier") || "enterprise",
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid input." };
  }

  const { chamberName, email, password, planTier } = parsed.data;
  const emailLower = email.toLowerCase();

  let existingUser: { id: string } | null = null;
  try {
    existingUser = await queryOne<{ id: string }>(
      "SELECT id FROM users WHERE email = ?",
      [emailLower]
    );
  } catch (err: any) {
    console.error("Admin setup DB lookup failed:", err);
    return {
      error:
        "Cannot connect to the EVOALLIANCE MySQL database. Verify MYSQL_HOST, MYSQL_DATABASE, MYSQL_USER, and MYSQL_PASSWORD in .env.local (and that schema_mysql.sql is imported).",
    };
  }

  if (existingUser) {
    return { error: "An account with this email address already exists." };
  }

  const userId = crypto.randomUUID();
  let orgId: string = crypto.randomUUID();
  const orgMemberId = crypto.randomUUID();
  const passwordHash = await hashPassword(password);

  const baseSlug = slugify(chamberName) || DEFAULT_ORG_SLUG;

  try {
    await transaction(async (conn) => {
      await conn.execute(
        "INSERT INTO users (id, email, password_hash, role) VALUES (?, ?, ?, 'owner')",
        [userId, emailLower, passwordHash]
      );

      // If setting up EVOALLIANCE for the first time and canonical seed org exists with 0 owners, claim it
      const [existingCanonical] = await conn.query(
        "SELECT id FROM organizations WHERE slug = ? LIMIT 1",
        [baseSlug]
      );
      if (Array.isArray(existingCanonical) && existingCanonical.length > 0) {
        const candidateId = (existingCanonical[0] as { id: string }).id;
        const [owners] = await conn.query(
          "SELECT id FROM org_members WHERE org_id = ? LIMIT 1",
          [candidateId]
        );
        if (Array.isArray(owners) && owners.length === 0) {
          orgId = candidateId;
        } else {
          const uniqueSlug = `${baseSlug}-${crypto.randomBytes(2).toString("hex")}`;
          await conn.execute(
            "INSERT INTO organizations (id, name, slug, primary_color, plan_tier, member_limit) VALUES (?, ?, ?, '#003258', ?, ?)",
            [orgId, chamberName, uniqueSlug, planTier, PLAN_MEMBER_LIMITS[planTier]]
          );
        }
      } else {
        await conn.execute(
          "INSERT INTO organizations (id, name, slug, primary_color, plan_tier, member_limit) VALUES (?, ?, ?, '#003258', ?, ?)",
          [orgId, chamberName, baseSlug, planTier, PLAN_MEMBER_LIMITS[planTier]]
        );
      }

      await conn.execute(
        "INSERT INTO org_members (id, org_id, user_id, role) VALUES (?, ?, ?, 'owner')",
        [orgMemberId, orgId, userId]
      );
    });
  } catch (error) {
    console.error("Admin setup transaction failed:", error);
    return { error: "Could not initialize Alliance administrator workspace." };
  }

  await logAuditEvent({
    orgId,
    actorUserId: userId,
    action: "admin.workspace_initialized",
    entityType: "organization",
    entityId: orgId,
  });

  const token = signJwt({
    sub: userId,
    email: emailLower,
    role: "owner",
  });

  const cookieStore = await cookies();
  cookieStore.set(AUTH_COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 14,
  });

  cookieStore.set(CURRENT_ORG_COOKIE, orgId, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
  });

  redirect("/dashboard");
}

const LoginSchema = z.object({
  email: z.string().email("Enter a valid email address."),
  password: z.string().min(1, "Password is required."),
});

export async function login(
  _prevState: FormState,
  formData: FormData
): Promise<FormState> {
  const rawEmail = String(formData.get("email") || "");
  const rl = checkRateLimit("auth:login", await getClientKey(rawEmail), 10, 60_000);
  if (!rl.allowed) {
    return {
      error: `Too many sign-in attempts. Please wait ${rl.retryAfterSeconds}s before retrying.`,
    };
  }

  const parsed = LoginSchema.safeParse({
    email: rawEmail,
    password: formData.get("password"),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid input." };
  }

  const emailLower = parsed.data.email.toLowerCase();

  let user: {
    id: string;
    email: string;
    password_hash: string;
    role: string;
  } | null = null;

  try {
    user = await queryOne(
      "SELECT id, email, password_hash, role FROM users WHERE email = ?",
      [emailLower]
    );
  } catch {
    return {
      error:
        "Database connection unavailable. Confirm your isolated EVOALLIANCE MySQL service is running.",
    };
  }

  if (!user) {
    return { error: "Invalid email or password." };
  }

  const isValidPassword = await verifyPassword(parsed.data.password, user.password_hash);
  if (!isValidPassword) {
    await logAuditEvent({
      actorUserId: user.id,
      action: "auth.login_failed",
      entityType: "user",
      entityId: user.id,
    });
    return { error: "Invalid email or password." };
  }

  const token = signJwt({
    sub: user.id,
    email: user.email,
    role: user.role,
  });

  const cookieStore = await cookies();
  cookieStore.set(AUTH_COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 14,
  });

  const staffMembership = await queryOne<{ org_id: string }>(
    "SELECT org_id FROM org_members WHERE user_id = ? LIMIT 1",
    [user.id]
  );

  if (staffMembership) {
    cookieStore.set(CURRENT_ORG_COOKIE, staffMembership.org_id, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
    });
    await logAuditEvent({
      orgId: staffMembership.org_id,
      actorUserId: user.id,
      action: "auth.admin_login",
      entityType: "user",
      entityId: user.id,
    });
    redirect("/dashboard");
  }

  const memberRecord = await queryOne<{ id: string; org_id: string; status: string }>(
    "SELECT id, org_id, status FROM members WHERE user_id = ? LIMIT 1",
    [user.id]
  );

  const isGlobalAdmin = ["admin", "owner", "superadmin"].includes(
    (user.role || "").toLowerCase()
  );

  // Optional return path (e.g. a team invitation link). Only same-site
  // portal paths are honoured, never absolute or protocol-relative URLs.
  const rawNext = String(formData.get("next") || "");
  const portalHome =
    /^\/portal(\/[A-Za-z0-9/_\-]*)?$/.test(rawNext) && !rawNext.startsWith("//") ? rawNext : "/portal";

  if (memberRecord) {
    await logAuditEvent({
      orgId: memberRecord.org_id,
      actorUserId: user.id,
      actorMemberId: memberRecord.id,
      action: "auth.member_login",
      entityType: "member",
      entityId: memberRecord.id,
    });
    redirect(
      isGlobalAdmin || memberRecord.status === "active"
        ? portalHome
        : "/portal/dues?required=1"
    );
  }

  try {
    const repRecord = await queryOne<{
      member_id: string;
      org_id: string;
      status: string;
    }>(
      `SELECT br.member_id, br.org_id, m.status
       FROM business_representatives br
       INNER JOIN members m ON m.id = br.member_id
       WHERE br.user_id = ? LIMIT 1`,
      [user.id]
    );
    if (repRecord) {
      redirect(
        isGlobalAdmin || repRecord.status === "active"
          ? portalHome
          : "/portal/dues?required=1"
      );
    }
  } catch {
    // Optional table fallback
  }

  return {
    error: "No active EVOALLIANCE organization or member profile is linked to this account.",
  };
}

export async function logout() {
  const cookieStore = await cookies();
  cookieStore.delete(AUTH_COOKIE_NAME);
  cookieStore.delete(CURRENT_ORG_COOKIE);
  redirect("/login");
}

const ResetRequestSchema = z.object({
  email: z.string().email("Enter a valid email address."),
});

export async function requestPasswordReset(
  _prevState: FormState,
  formData: FormData
): Promise<FormState> {
  const rawEmail = String(formData.get("email") || "");
  const rl = checkRateLimit("auth:reset", await getClientKey(rawEmail), 5, 60_000);
  if (!rl.allowed) {
    return { error: `Please wait ${rl.retryAfterSeconds}s before requesting another link.` };
  }

  const parsed = ResetRequestSchema.safeParse({
    email: rawEmail,
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid input." };
  }

  const emailLower = parsed.data.email.toLowerCase();

  try {
    const user = await queryOne<{ id: string }>(
      "SELECT id FROM users WHERE email = ?",
      [emailLower]
    );

    if (user) {
      const rawToken = crypto.randomBytes(32).toString("hex");
      const tokenHash = crypto
        .createHash("sha256")
        .update(rawToken)
        .digest("hex");
      const resetId = crypto.randomUUID();
      const expiresAt = new Date(Date.now() + 60 * 60 * 1000); // 1 hour

      await execute(
        `INSERT INTO password_reset_tokens (id, user_id, token_hash, expires_at)
         VALUES (?, ?, ?, ?)`,
        [resetId, user.id, tokenHash, expiresAt]
      );

      const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
      const resetUrl = `${siteUrl}/reset-password?token=${rawToken}`;

      await sendPlatformEmail({
        to: emailLower,
        subject: "EVOALLIANCE Password Reset Request",
        textBody: `Use the single-use link below within 60 minutes to reset your EVOALLIANCE password:\n\n${resetUrl}`,
        category: "auth_reset",
      });

      await logAuditEvent({
        actorUserId: user.id,
        action: "auth.password_reset_requested",
        entityType: "user",
        entityId: user.id,
      });
    }
  } catch {
    // Do not leak user existence or DB state
  }

  return { success: true };
}

const ConfirmResetSchema = z.object({
  token: z.string().min(32, "Invalid or expired reset token."),
  password: z.string().min(8, "New password must be at least 8 characters."),
});

export async function confirmPasswordReset(
  _prevState: FormState,
  formData: FormData
): Promise<FormState> {
  const parsed = ConfirmResetSchema.safeParse({
    token: formData.get("token"),
    password: formData.get("password"),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid reset request." };
  }

  const tokenHash = crypto
    .createHash("sha256")
    .update(parsed.data.token)
    .digest("hex");

  const record = await queryOne<{
    id: string;
    user_id: string;
    expires_at: string | Date;
    used_at: string | Date | null;
  }>(
    "SELECT id, user_id, expires_at, used_at FROM password_reset_tokens WHERE token_hash = ?",
    [tokenHash]
  );

  if (!record || record.used_at || new Date(record.expires_at) < new Date()) {
    return { error: "This reset link is invalid or has expired." };
  }

  const newHash = await hashPassword(parsed.data.password);

  await transaction(async (conn) => {
    await conn.execute("UPDATE users SET password_hash = ? WHERE id = ?", [
      newHash,
      record.user_id,
    ]);
    await conn.execute(
      "UPDATE password_reset_tokens SET used_at = NOW() WHERE id = ?",
      [record.id]
    );
  });

  await logAuditEvent({
    actorUserId: record.user_id,
    action: "auth.password_reset_completed",
    entityType: "user",
    entityId: record.user_id,
  });

  redirect("/login?reset=success");
}
