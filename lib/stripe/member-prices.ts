import { MEMBERSHIP_LEVELS } from "../membership-catalog";
import type Stripe from "stripe";

export type BillingInterval = "monthly" | "annual";
const LIVE_PRICES: Record<string, Record<BillingInterval, string>> = {
  "business-membership": { monthly: "price_1UkAG6GaH1OVpslCWhGF5elg", annual: "price_1UkAG6GaH1OVpslCwD3cLEcu" },
  "growth-alliance": { monthly: "price_1UkAHFGaH1OVpslCEyJq9Waj", annual: "price_1UkAI5GaH1OVpslCB41dsIul" },
  "corporate-enterprise": { monthly: "price_1UkAJuGaH1OVpslCx0K7dIVn", annual: "price_1UkAJuGaH1OVpslCHsoymR3v" },
};
const ENV_PREFIX: Record<string, string> = { "business-membership": "BUSINESS", "growth-alliance": "GROWTH", "corporate-enterprise": "CORPORATE" };
export function memberPrice(slug: string, interval: string) {
  const founding = slug === "founding-alliance";
  if (founding && interval !== "annual") throw new Error("Founding membership requires annual billing.");
  const plan = MEMBERSHIP_LEVELS.find(p => p.slug === (founding ? "growth-alliance" : slug));
  if (!plan || (interval !== "monthly" && interval !== "annual")) throw new Error("Select a valid membership and billing interval.");
  const priceId = process.env[`STRIPE_MEMBER_${ENV_PREFIX[plan.slug]}_${interval.toUpperCase()}_PRICE_ID`] || LIVE_PRICES[plan.slug][interval];
  return { plan, interval, founding, priceId, amount: plan[interval === "annual" ? "annual" : "monthly"] * 100 };
}
export function memberPlanByPrice(id: string) {
  for (const plan of MEMBERSHIP_LEVELS) for (const interval of ["monthly", "annual"] as const) {
    const selection = memberPrice(plan.slug, interval);
    if (selection.priceId === id) return selection;
  }
  return null;
}
export function validateMemberPrice(price: Stripe.Price, selection: ReturnType<typeof memberPrice>) {
  if (!price.active || price.currency !== "usd" || price.unit_amount !== selection.amount ||
      price.recurring?.interval !== (selection.interval === "annual" ? "year" : "month") ||
      price.recurring?.interval_count !== 1 || price.recurring?.usage_type !== "licensed" || price.billing_scheme !== "per_unit") {
    throw new Error("The Stripe price does not match the published membership. Please contact support.");
  }
}
export const foundingCouponId = () => process.env.STRIPE_MEMBER_FOUNDING_COUPON_ID || "Iyi8sIRR";
export function validateFoundingCoupon(coupon: Stripe.Coupon, productId: string) {
  if (!coupon.valid || coupon.amount_off !== 20000 || coupon.currency !== "usd" || coupon.duration !== "once" ||
      coupon.max_redemptions !== 25 || coupon.times_redeemed >= 25 || !coupon.applies_to?.products.includes(productId)) {
    throw new Error("The founding offer is unavailable or its Stripe restrictions need updating. Please contact support.");
  }
}
export function paidMemberStatus(subscription: Stripe.Subscription): "active" | "pending" | "lapsed" {
  const invoice = subscription.latest_invoice;
  if (subscription.status === "active" && invoice && typeof invoice !== "string" && invoice.status === "paid") return "active";
  return ["incomplete", "trialing"].includes(subscription.status) ? "pending" : "lapsed";
}
