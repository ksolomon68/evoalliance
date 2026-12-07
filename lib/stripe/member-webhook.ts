import "server-only";
import crypto from "crypto";
import type Stripe from "stripe";
import type { RowDataPacket } from "mysql2";
import { transaction } from "@/lib/db/mysql";
import { memberPlanByPrice, memberPrice, paidMemberStatus } from "@/lib/stripe/member-prices";

type LockedBilling = RowDataPacket & {
  member_id: string; org_id: string; stripe_customer_id: string;
  stripe_subscription_id: string | null; checkout_attempt: string | null;
};
const idOf = (value: string | { id: string } | null | undefined) => typeof value === "string" ? value : value?.id;

/** Returns true for member billing events so they never enter organization billing. */
export async function handleMemberBillingEvent(stripe: Stripe, event: Stripe.Event): Promise<boolean> {
  let subscriptionId: string | undefined;
  let memberEvent = false;
  if (event.type.startsWith("checkout.session.")) {
    const session = event.data.object as Stripe.Checkout.Session;
    memberEvent = session.metadata?.billing_kind === "membership";
    if (!memberEvent) return false;
    subscriptionId = idOf(session.subscription);
  } else if (event.type.startsWith("customer.subscription.")) {
    const subscription = event.data.object as Stripe.Subscription;
    memberEvent = subscription.metadata.billing_kind === "membership";
    if (!memberEvent) return false;
    subscriptionId = subscription.id;
  } else if (["invoice.paid", "invoice.payment_succeeded", "invoice.payment_failed", "invoice.payment_action_required", "invoice.voided", "invoice.marked_uncollectible"].includes(event.type)) {
    const invoice = event.data.object as Stripe.Invoice;
    subscriptionId = idOf(invoice.parent?.subscription_details?.subscription);
  } else return false;
  if (!subscriptionId) return memberEvent;
  const snapshot = await stripe.subscriptions.retrieve(subscriptionId);
  if (snapshot.metadata.billing_kind !== "membership") return memberEvent;
  const memberId = snapshot.metadata.member_id;
  if (!memberId) throw new Error("Member subscription is missing member_id metadata.");

  await transaction(async conn => {
    const [rows] = await conn.query<LockedBilling[]>("SELECT * FROM member_billing WHERE member_id = ? FOR UPDATE", [memberId]);
    const billing = rows[0];
    if (!billing) throw new Error("Member billing record is not available yet.");
    // Retrieve after acquiring the lock: delayed and duplicate events converge on Stripe's current state.
    const subscription = await stripe.subscriptions.retrieve(subscriptionId!, { expand: ["latest_invoice"] });
    if (idOf(subscription.customer) !== billing.stripe_customer_id || subscription.metadata.org_id !== billing.org_id) throw new Error("Member billing ownership mismatch.");
    if (!billing.checkout_attempt) throw new Error("Member checkout has not been recorded yet.");
    if (subscription.metadata.checkout_attempt !== billing.checkout_attempt) return; // An earlier, replaced checkout.
    if (billing.stripe_subscription_id && billing.stripe_subscription_id !== subscription.id) return;
    const item = subscription.items.data[0];
    const selection = item && memberPlanByPrice(item.price.id);
    if (!selection || subscription.items.data.length !== 1 || item.quantity !== 1) throw new Error("Unknown membership subscription price or quantity.");
    const status = paidMemberStatus(subscription);
    const founding = subscription.metadata.founding_offer === "true";
    const invoice = subscription.latest_invoice;
    const foundingPaid = founding && !!invoice && typeof invoice !== "string" && invoice.status === "paid";
    const planSlug = founding && selection.plan.slug === "growth-alliance" ? "founding-alliance" : selection.plan.slug;
    const monthly = memberPrice(selection.plan.slug, "monthly");
    const annual = memberPrice(selection.plan.slug, "annual");
    await conn.execute(
      `INSERT INTO membership_plans
       (id, org_id, slug, name, tier_category, monthly_price, annual_price, included_seats,
        stripe_monthly_price_id, stripe_annual_price_id, is_founding, is_active, is_public)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 1)
       ON DUPLICATE KEY UPDATE monthly_price = VALUES(monthly_price), annual_price = VALUES(annual_price),
       stripe_monthly_price_id = VALUES(stripe_monthly_price_id), stripe_annual_price_id = VALUES(stripe_annual_price_id),
       included_seats = VALUES(included_seats)`,
      [crypto.randomUUID(), billing.org_id, planSlug, planSlug === "founding-alliance" ? "Founding Membership" : selection.plan.name,
        planSlug === "founding-alliance" ? "founding" : selection.plan.slug === "corporate-enterprise" ? "corporate" : "business",
        planSlug === "founding-alliance" ? null : selection.plan.monthly, selection.plan.annual, selection.plan.seats,
        planSlug === "founding-alliance" ? null : monthly.priceId, annual.priceId, planSlug === "founding-alliance" ? 1 : 0]
    );
    await conn.execute(
      `UPDATE members m INNER JOIN membership_plans p ON p.org_id = m.org_id AND p.slug = ?
       SET m.plan_id = p.id, m.billing_interval = ?, m.status = ?, m.auto_renew = ?,
           m.tier = ?, m.is_founding = CASE WHEN ? = 1 THEN 1 ELSE m.is_founding END
       WHERE m.id = ? AND m.org_id = ? AND m.status <> 'archived'`,
      [planSlug, selection.interval, status, subscription.cancel_at_period_end ? 0 : 1,
        selection.plan.slug === "business-membership" ? "silver" : "gold", foundingPaid ? 1 : 0, memberId, billing.org_id]
    );
    await conn.execute(
      `UPDATE member_billing SET stripe_subscription_id = ?, stripe_price_id = ?, subscription_status = ?,
       current_period_end = ?, cancel_at_period_end = ?,
       founding_redeemed = CASE WHEN ? = 1 THEN 1 ELSE founding_redeemed END WHERE member_id = ?`,
      [subscription.id, item.price.id, subscription.status, item.current_period_end ? new Date(item.current_period_end * 1000) : null,
        subscription.cancel_at_period_end ? 1 : 0, foundingPaid ? 1 : 0, memberId]
    );
  });
  return true;
}
