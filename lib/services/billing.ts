import "server-only";
import Stripe from "stripe";

export function isBillingSandboxed(): boolean {
  const flag = (process.env.BILLING_SANDBOX_MODE ?? "true").toLowerCase();
  if (flag === "true" || flag === "1") return true;
  return !process.env.STRIPE_SECRET_KEY;
}

export function getStripeClientOrNull(): Stripe | null {
  if (isBillingSandboxed() || !process.env.STRIPE_SECRET_KEY) {
    return null;
  }
  return new Stripe(process.env.STRIPE_SECRET_KEY, {
    apiVersion: "2026-08-26.dahlia" as any,
  });
}
