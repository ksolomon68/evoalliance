# EVOAlliance — Stripe membership setup

## Create three products and six recurring prices

In Stripe Dashboard → Product catalog, create these products. Use USD, flat-rate recurring billing, quantity 1 per business (the included representatives are not separately billed). Create a monthly and yearly price under each product. Do not create a $790 recurring price.

| Product name | Description to paste | Monthly price | Yearly price | Product metadata: membership_slug |
| --- | --- | ---: | ---: | --- |
| EVOAlliance Business | Business membership for up to 2 representatives. Includes business profile, member directory access, opportunity publishing, community networking, and member event pricing. | $49 | $490 | business-membership |
| EVOAlliance Growth Alliance | Membership for up to 3 representatives. Includes Business benefits, a quarterly strategy session, curated introduction support, and executive roundtables. | $99 | $990 | growth-alliance |
| EVOAlliance Corporate Partner | Membership for up to 10 representatives. Includes Growth Alliance benefits, supplier and teaming outreach, quarterly partnership planning, and corporate recognition. | $249 | $2,490 | corporate-enterprise |

Optional Price lookup keys (these are names you enter, not the generated price_ IDs):

| Product | Monthly lookup key | Yearly lookup key | API amounts in cents |
| --- | --- | --- | --- |
| Business | evo_business_monthly | evo_business_annual | 4900 / 49000 |
| Growth Alliance | evo_growth_monthly | evo_growth_annual | 9900 / 99000 |
| Corporate Partner | evo_corporate_monthly | evo_corporate_annual | 24900 / 249000 |

Use per-business pricing and no setup fee or free trial. Public prices are before applicable taxes; select tax settings appropriate to your business before publishing checkout.

## Founding offer: $790 first year, then $990/year

Create a coupon named **EVOAlliance Founding — $200 off first year**:

- Fixed discount: **$200 USD** (API amount_off: 20000).
- Duration: **Once**.
- Applies to: **EVOAlliance Growth Alliance** product only.
- Maximum redemptions: **25** total.
- Apply only to an approved founding member's **$990 annual** subscription.
- No discount on the monthly subscription. Stripe's product restriction alone cannot distinguish the monthly and annual prices of the same product; the checkout integration must enforce the annual Price ID.
- Do not expose a general public promotion code. Apply the coupon server-side after founding approval. The 25-redemption cap must be shared across all founding checkouts.
- First invoice: $990 − $200 = **$790**, before any applicable taxes. Subsequent annual invoices: **$990**.
- Founding recognition is permanent; the discount is not.

Checkout disclosure: “Growth Alliance Founding Membership: $790 for the first year, then renews automatically at $990 per year until canceled. Up to 3 representatives. Subject to founding cohort approval and availability.”

## Live IDs received and wired

| Item | Live Stripe ID |
| --- | --- |
| Business monthly | price_1UkAG6GaH1OVpslCWhGF5elg |
| Business annual | price_1UkAG6GaH1OVpslCwD3cLEcu |
| Growth Alliance monthly | price_1UkAHFGaH1OVpslCEyJq9Waj |
| Growth Alliance annual | price_1UkAI5GaH1OVpslCB41dsIul |
| Corporate Partner monthly | price_1UkAJuGaH1OVpslCx0K7dIVn |
| Corporate Partner annual | price_1UkAJuGaH1OVpslCHsoymR3v |
| Founding coupon | Iyi8sIRR |

The server maps these IDs in `lib/stripe/member-prices.ts`. Product IDs are retrieved from Stripe rather than requiring manual configuration. Checkout validates the selected Price's amount, currency, active status, recurrence, and quantity model before opening a payment page. The coupon must be $200 USD off once, capped at 25, and explicitly restricted to the Growth Alliance product. It is applied only to the annual price and only after administrator approval.

These IDs have been supplied by the owner as LIVE. No live API verification or charge has been performed in this checkout, which has no Stripe secret key or webhook signing secret configured.

## Deployment steps

1. Apply `lib/db/migrations/20261207_member_billing.sql` to the isolated EVOAlliance MySQL database. This additive migration creates a separate member billing table without modifying administrator subscription records. The portal shows payments as unavailable until the table exists.
2. Deploy the source and production build together.
3. In the live cPanel Node.js environment, configure the following server-side values. Enter secrets directly in cPanel, not in chat or Git:

```dotenv
STRIPE_SECRET_KEY=<your live secret key>
STRIPE_WEBHOOK_SECRET=<signing secret for the webhook destination below>
NEXT_PUBLIC_SITE_URL=https://alliance.evobrand.net
BILLING_SANDBOX_MODE=false
```

4. In Stripe Workbench, add or update the webhook destination:

   **https://alliance.evobrand.net/api/stripe/webhook**

   Subscribe to:
   - checkout.session.completed
   - checkout.session.async_payment_succeeded
   - checkout.session.async_payment_failed
   - customer.subscription.created
   - customer.subscription.updated
   - customer.subscription.deleted
   - invoice.paid
   - invoice.payment_failed
   - invoice.payment_action_required
   - invoice.voided
   - invoice.marked_uncollectible

   The endpoint verifies Stripe signatures. Failed synchronization returns HTTP 500 so Stripe can retry. Member events are routed separately from legacy organization subscriptions.

5. Enable the Stripe Customer Portal for invoice history, payment method updates, and cancellation at the end of the billing period. Leave subscription plan switching disabled for this launch; upgrades and changes can be handled with support until their proration policy is finalized. If the account serves multiple applications, review its default portal configuration before changing it.
6. Restart the cPanel Node.js application after setting environment variables.
7. Confirm that the three products have the expected six prices and that coupon Iyi8sIRR is explicitly restricted to the Growth Alliance product. Missing restrictions prevent founding checkout; no full-price fallback is silently applied.
8. Test the flow with separate Stripe sandbox credentials, prices, coupon, and webhook secret before enabling live billing. See overrides below. Never use a live card to simulate a test.

## Member and administrator flow

- Applications selected from the membership page now land on **/portal/dues**.
- Primary and billing representatives can choose a level and monthly or annual billing, then continue to Stripe Checkout.
- Repeated requests reuse a matching open checkout. Existing nonterminal subscriptions block another purchase. Choosing a different level expires the previous open checkout before creating a replacement.
- Returning from Checkout does not activate membership. A signed webhook retrieves the latest subscription and invoice state; active subscriptions with a paid latest invoice activate membership. Failed payments lapse membership; incomplete subscriptions remain pending. Cancellation at period end preserves paid status until the subscription ends.
- **Manage billing & receipts** opens the member's own Stripe Customer Portal.
- In **Settings → Membership → Founding membership approvals**, an owner or administrator can approve up to 25 applicants in their organization. Self-declared founding interest is not approval. An approved business may redeem the coupon once. Stripe independently enforces the shared 25-redemption cap.
- Member billing updates are transactional and converge on Stripe's current state. Duplicate or out-of-order events do not create duplicate purchases or replay charges; events for an earlier replaced checkout cannot overwrite the current subscription.
- Archived members are not reactivated by payment events.

## Sandbox overrides

These optional server environment variables replace the supplied live IDs. For a Stripe sandbox test, use a test secret key, test webhook secret, and all six test prices plus a matching test coupon. Set BILLING_SANDBOX_MODE=false in the isolated test environment to permit calls to Stripe's sandbox; the secret key determines the Stripe mode. The application's default true flag disables all outbound billing calls.

```dotenv
STRIPE_MEMBER_BUSINESS_MONTHLY_PRICE_ID=price_<test>
STRIPE_MEMBER_BUSINESS_ANNUAL_PRICE_ID=price_<test>
STRIPE_MEMBER_GROWTH_MONTHLY_PRICE_ID=price_<test>
STRIPE_MEMBER_GROWTH_ANNUAL_PRICE_ID=price_<test>
STRIPE_MEMBER_CORPORATE_MONTHLY_PRICE_ID=price_<test>
STRIPE_MEMBER_CORPORATE_ANNUAL_PRICE_ID=price_<test>
STRIPE_MEMBER_FOUNDING_COUPON_ID=<test coupon>
```

Do not put membership IDs into STRIPE_PRICE_STARTER or STRIPE_PRICE_PROFESSIONAL; those belong to legacy organization billing.

## Catalog ownership

The public launch catalog lives in `lib/membership-catalog.ts`; the member checkout price mapping lives in `lib/stripe/member-prices.ts`. The admin membership editor does not override advertised launch prices or Stripe Checkout amounts. Keep the catalog, plan records, and Stripe prices aligned when changing prices. Webhooks populate the selected member plan's Stripe IDs and current catalog prices in the database.

## Validation

Automated checks cover all six exact IDs, price validation, authorization, server-selected amounts, coupon eligibility and restrictions, checkout resumption, duplicate subscription prevention, paid versus unpaid activation, renewal failures, cancellations, stale events, customer ownership, and isolation from organization subscriptions. These mocked tests do not replace verification of the live Stripe account, the deployed webhook, or a real MySQL migration.

## Stripe references

- Products and recurring prices: https://docs.stripe.com/products-prices/manage-prices
- Coupons: https://docs.stripe.com/billing/subscriptions/coupons
- Subscription lifecycle webhooks: https://docs.stripe.com/billing/subscriptions/webhooks
- Checkout Sessions: https://docs.stripe.com/api/checkout/sessions/create
