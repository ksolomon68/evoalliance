"use server";

import crypto from "crypto";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getCurrentMember, requireRole } from "@/lib/auth/session";
import { revalidatePath } from "next/cache";
import { execute, queryOne, transaction } from "@/lib/db/mysql";
import { getStripeClientOrNull } from "@/lib/stripe/client";
import { memberPrice, validateMemberPrice, foundingCouponId, validateFoundingCoupon } from "@/lib/stripe/member-prices";
import { checkRateLimit } from "@/lib/security/rate-limit";
import type { RowDataPacket } from "mysql2";

export type MemberBillingState = { error: string } | undefined;
type BillingRow = RowDataPacket & { stripe_customer_id: string | null; founding_approved: number; founding_redeemed: number };

async function billingOrigin() {
  // Read via dynamic key lookup so webpack does not inline .env.local's localhost value at build time.
  const envSiteKey = "NEXT_PUBLIC_SITE_URL";
  const configured =
    process.env.SITE_URL ||
    process.env.APP_URL ||
    process.env[envSiteKey] ||
    "";

  if (configured) {
    try {
      const url = new URL(configured);
      if (
        url.protocol === "https:" ||
        (process.env.NODE_ENV !== "production" && url.hostname === "localhost")
      ) {
        return url.origin;
      }
    } catch {
      // Fall through to request host detection.
    }
  }

  try {
    const h = await headers();
    const rawHost = (h.get("x-forwarded-host") || h.get("host") || "")
      .split(",")[0]
      .trim();
    if (rawHost && /^[a-z0-9.-]+(?::\d+)?$/i.test(rawHost)) {
      const isLocal = /^localhost(?::\d+)?$/i.test(rawHost);
      const proto =
        isLocal && process.env.NODE_ENV !== "production" ? "http" : "https";
      if (!isLocal || process.env.NODE_ENV !== "production") {
        return `${proto}://${rawHost}`;
      }
    }
  } catch {
    // headers() unavailable outside request context.
  }

  throw new Error("Billing is not configured. Please contact support.");
}

export async function startMemberCheckout(_previous: MemberBillingState, formData: FormData): Promise<MemberBillingState> {
  const member = await getCurrentMember();
  if (!member || !["primary", "billing"].includes(member.repRole) || member.status === "archived") return { error: "Only an authorized billing representative can purchase membership." };
  if (!checkRateLimit("member-checkout", member.id, 10, 60_000).allowed) return { error: "Please wait a minute before trying again." };
  const stripe = getStripeClientOrNull();
  if (!stripe || !process.env.STRIPE_WEBHOOK_SECRET) return { error: "Online membership payments are not available yet. Please contact us to complete enrollment." };
  let destination: string;
  try {
    const selection = memberPrice(String(formData.get("plan") || ""), String(formData.get("interval") || ""));
    const origin = await billingOrigin();
    const price = await stripe.prices.retrieve(selection.priceId);
    validateMemberPrice(price, selection);
    if (selection.founding) {
      const productId = typeof price.product === "string" ? price.product : price.product.id;
      const coupon = await stripe.coupons.retrieve(foundingCouponId(), { expand: ["applies_to"] });
      validateFoundingCoupon(coupon, productId);
    }
    // Persist the customer before creating checkout, so webhook delivery can always find it.
    await execute("INSERT IGNORE INTO member_billing (member_id, org_id) VALUES (?, ?)", [member.id, member.orgId]);
    const customerId = await transaction(async conn => {
      const [rows] = await conn.query<BillingRow[]>("SELECT * FROM member_billing WHERE member_id = ? FOR UPDATE", [member.id]);
      if (selection.founding && rows[0].founding_redeemed) throw new Error("Founding pricing is available once per business.");
      if (rows[0].stripe_customer_id) return rows[0].stripe_customer_id;
      const customer = await stripe.customers.create({ name: member.businessName, email: member.email || undefined,
        metadata: { member_id: member.id, org_id: member.orgId, billing_kind: "membership" } }, { idempotencyKey: `member-customer:${member.id}` });
      await conn.execute("UPDATE member_billing SET stripe_customer_id = ? WHERE member_id = ?", [customer.id, member.id]);
      return customer.id;
    });
    destination = await transaction(async conn => {
      const [rows] = await conn.query<BillingRow[]>("SELECT * FROM member_billing WHERE member_id = ? FOR UPDATE", [member.id]);
      if (selection.founding) {
        if (rows[0].founding_redeemed) throw new Error("Founding pricing is available once per business.");
        const [counts] = await conn.query<RowDataPacket[]>(
          "SELECT COUNT(*) AS total FROM member_billing WHERE org_id = ? AND founding_redeemed = 1 AND member_id <> ?",
          [member.orgId, member.id]
        );
        if (Number(counts[0]?.total ?? 0) >= 25) {
          throw new Error("All 25 Founding Membership spots have been claimed. Please select a standard membership plan.");
        }
      }
      const subscriptions = await stripe.subscriptions.list({ customer: customerId, status: "all", limit: 100 });
      if (subscriptions.has_more) throw new Error("A subscription already exists. Please contact support to review your billing history.");
      if (selection.founding && subscriptions.data.some(sub => sub.metadata?.founding_offer === "true")) {
        throw new Error("Founding pricing is available once per business. Use Manage billing or contact support for your existing founding subscription.");
      }
      if (subscriptions.data.some(sub => !["canceled", "incomplete_expired"].includes(sub.status))) throw new Error("A subscription already exists. Use Manage billing to update it or resolve an outstanding payment.");
      const sessions = await stripe.checkout.sessions.list({ customer: customerId, status: "open", limit: 100 });
      if (sessions.has_more) throw new Error("Checkout could not be opened. Please contact support to review pending checkouts.");
      for (const session of sessions.data) {
        if (session.metadata?.billing_kind !== "membership") continue;
        if (session.metadata.plan_slug === String(formData.get("plan")) && session.metadata.interval === selection.interval && session.url) {
          await conn.execute("UPDATE member_billing SET checkout_session_id = ?, checkout_attempt = ? WHERE member_id = ?", [session.id, session.metadata.checkout_attempt, member.id]);
          return session.url;
        }
        await stripe.checkout.sessions.expire(session.id);
      }
      const attempt = crypto.randomUUID();
      const metadata = { billing_kind: "membership", member_id: member.id, org_id: member.orgId,
        plan_slug: String(formData.get("plan")), interval: selection.interval, checkout_attempt: attempt,
        founding_offer: selection.founding ? "true" : "false" };
      const session = await stripe.checkout.sessions.create({
        mode: "subscription", customer: customerId, client_reference_id: member.id,
        line_items: [{ price: selection.priceId, quantity: 1 }],
        payment_method_types: ["card"],
        discounts: selection.founding ? [{ coupon: foundingCouponId() }] : undefined,
        metadata, subscription_data: { metadata },
        expires_at: Math.floor(Date.now() / 1000) + 30 * 60,
        success_url: `${origin}/portal/dues?checkout=success`, cancel_url: `${origin}/portal/dues?checkout=cancelled`,
        custom_text: { submit: { message: selection.founding
          ? "Founding membership: $790 for the first year, then $990 per year until canceled."
          : `Membership renews at $${selection.amount / 100} per ${selection.interval === "annual" ? "year" : "month"} until canceled.` } },
      }, { idempotencyKey: `member-checkout:${member.id}:${attempt}` });
      if (!session.url) throw new Error("Checkout could not be opened. Please try again.");
      await conn.execute("UPDATE member_billing SET checkout_session_id = ?, checkout_attempt = ?, stripe_subscription_id = NULL WHERE member_id = ?", [session.id, attempt, member.id]);
      return session.url;
    });
  } catch (error) {
    console.error("Member checkout failed", error instanceof Error ? error.message : "Unknown error");
    // Only expose our controlled validation messages, not SQL or provider internals.
    const message = error instanceof Error ? error.message : "";
    return { error: /^(Select a valid|Founding |All 25 Founding|The Stripe price|The founding offer|A subscription already|Checkout could|Billing is not)/.test(message) ? message : "We couldn’t open membership checkout. Please try again or contact support." };
  }
  redirect(destination);
}

export async function approveFoundingMember(_previous: MemberBillingState, formData: FormData): Promise<MemberBillingState> {
  const org = await requireRole("admin");
  const memberId = String(formData.get("memberId") || "");
  try {
    await transaction(async conn => {
      await conn.query("SELECT id FROM organizations WHERE id = ? FOR UPDATE", [org.id]);
      const [members] = await conn.query<RowDataPacket[]>("SELECT id FROM members WHERE id = ? AND org_id = ? AND is_founding = 1 AND status <> 'archived'", [memberId, org.id]);
      if (!members.length) throw new Error("Select a founding applicant in your organization.");
      const [counts] = await conn.query<RowDataPacket[]>("SELECT COUNT(*) AS total FROM member_billing WHERE org_id = ? AND founding_approved = 1 AND member_id <> ?", [org.id, memberId]);
      if (Number(counts[0].total) >= 25) throw new Error("All 25 founding places have been approved.");
      await conn.execute("INSERT INTO member_billing (member_id, org_id, founding_approved) VALUES (?, ?, 1) ON DUPLICATE KEY UPDATE founding_approved = 1", [memberId, org.id]);
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    return { error: /^(Select a founding|All 25)/.test(message) ? message : "Unable to approve founding membership. Check that the member billing migration has been applied." };
  }
  revalidatePath("/settings/membership");
  revalidatePath("/portal/dues");
  return undefined;
}

export async function openMemberBillingPortal(_previous: MemberBillingState): Promise<MemberBillingState> {
  void _previous;
  const member = await getCurrentMember();
  if (!member || !["primary", "billing"].includes(member.repRole) || member.status === "archived") return { error: "Only an authorized billing representative can manage billing." };
  const stripe = getStripeClientOrNull();
  if (!stripe) return { error: "Online billing is currently unavailable." };
  let destination: string;
  try {
    const billing = await queryOne<{ stripe_customer_id: string | null }>("SELECT stripe_customer_id FROM member_billing WHERE member_id = ? AND org_id = ?", [member.id, member.orgId]);
    if (!billing?.stripe_customer_id) return { error: "No Stripe billing account has been created for this membership yet." };
    const portal = await stripe.billingPortal.sessions.create({ customer: billing.stripe_customer_id, return_url: `${await billingOrigin()}/portal/dues` });
    destination = portal.url;
  } catch { return { error: "We couldn’t open billing management. Please contact support." }; }
  redirect(destination);
}
