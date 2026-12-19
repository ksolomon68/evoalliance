import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { query, queryOne } from "@/lib/db/mysql";
import { verifyJwt } from "@/lib/auth/jwt";
import type {
  MemberStatus,
  MemberTier,
  OrgRole,
  PlanTier,
} from "@/lib/types/database.types";
import {
  CURRENT_ORG_COOKIE,
  AUTH_COOKIE_NAME,
  DEFAULT_ORG_SLUG,
  ACTIVE_MEMBER_COOKIE,
} from "@/lib/auth/constants";

export { CURRENT_ORG_COOKIE, AUTH_COOKIE_NAME, DEFAULT_ORG_SLUG, ACTIVE_MEMBER_COOKIE };

export type AuthUser = {
  id: string;
  email: string;
  fullName?: string | null;
  role?: string;
};

export async function getCurrentUser(): Promise<AuthUser | null> {
  const cookieStore = await cookies();
  const sessionToken = cookieStore.get(AUTH_COOKIE_NAME)?.value;
  if (!sessionToken) return null;

  const payload = verifyJwt<{
    sub: string;
    email: string;
    fullName?: string;
    role?: string;
  }>(sessionToken);
  if (!payload || !payload.sub) return null;

  const user = await queryOne<{
    id: string;
    email: string;
    full_name: string | null;
    role: string;
  }>("SELECT id, email, full_name, role FROM users WHERE id = ?", [
    payload.sub,
  ]);

  if (!user) return null;

  return {
    id: user.id,
    email: user.email,
    fullName: user.full_name,
    role: user.role,
  };
}

export type CurrentOrg = {
  id: string;
  name: string;
  slug: string;
  planTier: PlanTier;
  memberLimit: number | null;
  marketRegion: string;
  advocacyEnabled: boolean;
  role: OrgRole;
};

export async function getCurrentOrg(): Promise<CurrentOrg | null> {
  const user = await getCurrentUser();
  if (!user) return null;

  const cookieStore = await cookies();
  const preferredOrgId = cookieStore.get(CURRENT_ORG_COOKIE)?.value;

  const memberships = await query<{ org_id: string; role: string }>(
    "SELECT org_id, role FROM org_members WHERE user_id = ?",
    [user.id]
  );

  if (!memberships || memberships.length === 0) return null;

  const match =
    memberships.find((m) => m.org_id === preferredOrgId) ?? memberships[0];

  let org: {
    id: string;
    name: string;
    slug: string;
    plan_tier: string;
    member_limit: number | null;
    market_region?: string;
    advocacy_enabled?: number | boolean;
  } | null = null;

  try {
    org = await queryOne(
      "SELECT id, name, slug, plan_tier, member_limit, market_region, advocacy_enabled FROM organizations WHERE id = ?",
      [match.org_id]
    );
  } catch {
    org = await queryOne(
      "SELECT id, name, slug, plan_tier, member_limit FROM organizations WHERE id = ?",
      [match.org_id]
    );
  }

  if (!org) return null;

  return {
    id: org.id,
    name: org.name,
    slug: org.slug,
    planTier: org.plan_tier as PlanTier,
    memberLimit: org.member_limit,
    marketRegion: org.market_region ?? "Dallas-Fort Worth, TX",
    advocacyEnabled: org.advocacy_enabled === undefined ? true : Boolean(org.advocacy_enabled),
    role: match.role as OrgRole,
  };
}

export async function requireUser() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

export async function requireOrg() {
  const org = await getCurrentOrg();
  if (!org) redirect("/onboarding");
  return org;
}

export async function requireRole(minimum: OrgRole) {
  const { hasRole } = await import("@/lib/auth/permissions");
  const org = await requireOrg();
  if (!hasRole(org.role, minimum)) {
    redirect("/dashboard?error=forbidden");
  }
  return org;
}

export type CurrentMember = {
  id: string;
  orgId: string;
  planId: string | null;
  businessName: string;
  contactName: string | null;
  email: string | null;
  phone: string | null;
  category: string | null;
  marketRegion: string;
  isFounding: boolean;
  tier: MemberTier;
  status: MemberStatus;
  memberSince: string;
  orgName: string;
  orgSlug: string;
  primaryColor: string;
  repRole: "primary" | "representative" | "billing";
  isOrgAdmin: boolean;
  userId: string;
  userName: string;
  /** Billing-only representatives cannot act for the business in teams. */
  canActForBusiness: boolean;
  linkedBusinesses: LinkedBusiness[];
};

export type LinkedBusiness = {
  memberId: string;
  businessName: string;
  repRole: "primary" | "representative" | "billing";
};

/**
 * Every business this person may act for: the business whose account they
 * own (members.user_id) plus businesses where they are a linked
 * representative (business_representatives.user_id).
 */
export async function listLinkedBusinesses(userId: string): Promise<LinkedBusiness[]> {
  const out: LinkedBusiness[] = [];
  try {
    const owned = await query<{ id: string; business_name: string }>(
      "SELECT id, business_name FROM members WHERE user_id = ? ORDER BY created_at ASC",
      [userId]
    );
    for (const m of owned) out.push({ memberId: m.id, businessName: m.business_name, repRole: "primary" });
  } catch {
    // members table unavailable
  }
  try {
    const reps = await query<{ member_id: string; rep_role: LinkedBusiness["repRole"]; business_name: string }>(
      `SELECT br.member_id, br.rep_role, m.business_name
       FROM business_representatives br
       INNER JOIN members m ON m.id = br.member_id
       WHERE br.user_id = ?
       ORDER BY br.created_at ASC`,
      [userId]
    );
    for (const r of reps) {
      if (!out.some((o) => o.memberId === r.member_id)) {
        out.push({ memberId: r.member_id, businessName: r.business_name, repRole: r.rep_role });
      }
    }
  } catch {
    // business_representatives optional
  }
  return out;
}

export async function getCurrentMember(): Promise<CurrentMember | null> {
  const user = await getCurrentUser();
  if (!user) return null;

  const linked = await listLinkedBusinesses(user.id);
  if (linked.length === 0) return null;

  // The active-business cookie is only a preference: it is honoured solely
  // when it names a business this user is linked to, so a forged value
  // cannot grant access to another business.
  const cookieStore = await cookies();
  const preferred = cookieStore.get(ACTIVE_MEMBER_COOKIE)?.value;
  const active = linked.find((b) => b.memberId === preferred) ?? linked[0];
  const repRole = active.repRole;

  let member: {
    id: string;
    org_id: string;
    plan_id?: string | null;
    business_name: string;
    contact_name: string | null;
    email: string | null;
    phone: string | null;
    category?: string | null;
    market_region?: string | null;
    is_founding?: number | boolean;
    tier: string;
    status: string;
    member_since: string | Date;
  } | null = null;

  try {
    member = await queryOne(
      `SELECT id, org_id, plan_id, business_name, contact_name, email, phone, category,
              market_region, is_founding, tier, status, member_since
       FROM members WHERE id = ?`,
      [active.memberId]
    );
  } catch {
    member = await queryOne(
      "SELECT id, org_id, business_name, contact_name, email, phone, category, tier, status, member_since FROM members WHERE id = ?",
      [active.memberId]
    );
  }

  if (!member) return null;

  const org = await queryOne<{
    name: string;
    slug: string;
    primary_color: string;
  }>("SELECT name, slug, primary_color FROM organizations WHERE id = ?", [
    member.org_id,
  ]);

  if (!org) return null;

  const memberSinceStr =
    member.member_since instanceof Date
      ? member.member_since.toISOString().split("T")[0]
      : String(member.member_since);

  let isOrgAdmin = ["admin", "owner", "superadmin"].includes(
    (user.role || "").toLowerCase()
  );
  if (!isOrgAdmin) {
    try {
      const orgMember = await queryOne<{ role: string }>(
        "SELECT role FROM org_members WHERE user_id = ? AND org_id = ? LIMIT 1",
        [user.id, member.org_id]
      );
      if (
        orgMember &&
        ["owner", "admin", "staff"].includes(orgMember.role.toLowerCase())
      ) {
        isOrgAdmin = true;
      }
    } catch {
      // org_members optional fallback
    }
  }

  return {
    id: member.id,
    orgId: member.org_id,
    planId: member.plan_id ?? null,
    businessName: member.business_name,
    contactName: member.contact_name,
    email: member.email,
    phone: member.phone,
    category: member.category ?? null,
    marketRegion: member.market_region ?? "Dallas-Fort Worth, TX",
    isFounding: Boolean(member.is_founding),
    tier: member.tier as MemberTier,
    status: member.status as MemberStatus,
    memberSince: memberSinceStr,
    orgName: org.name,
    orgSlug: org.slug,
    primaryColor: org.primary_color,
    repRole,
    isOrgAdmin,
    userId: user.id,
    userName: user.fullName ?? user.email,
    canActForBusiness: repRole !== "billing",
    linkedBusinesses: linked,
  };
}

export async function requireMember(options?: { allowUnpaid?: boolean }) {
  const member = await getCurrentMember();
  if (!member) redirect("/login");
  if (!options?.allowUnpaid && !member.isOrgAdmin && member.status !== "active") {
    redirect("/portal/dues?required=1");
  }
  return member;
}
