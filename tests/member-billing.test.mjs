import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import ts from 'typescript';
const require = createRequire(import.meta.url);
const root = path.resolve(import.meta.dirname, '..');
function load(file, mocks = {}, env = {}) {
  const filename = path.resolve(root, file);
  const context = { exports: {}, process: { env }, URL, console: { error() {} },
    require(id) {
      if (id in mocks) return mocks[id];
      if (id === 'server-only') return {};
      if (id.startsWith('@/')) return load(`${id.slice(2)}.ts`, mocks, env);
      if (id.startsWith('.')) return load(path.relative(root, path.resolve(path.dirname(filename), id + '.ts')), mocks, env);
      return require(id);
    } };
  const code = ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, esModuleInterop: true } }).outputText;
  vm.runInNewContext(code, context);
  return context.exports;
}
const prices = load('lib/stripe/member-prices.ts');
const goodPrice = selection => ({ id: selection.priceId, active: true, currency: 'usd', unit_amount: selection.amount,
  billing_scheme: 'per_unit', recurring: { interval: selection.interval === 'annual' ? 'year' : 'month', interval_count: 1, usage_type: 'licensed' }, product: 'prod_growth' });
const coupon = { valid: true, amount_off: 20000, currency: 'usd', duration: 'once', max_redemptions: 25, times_redeemed: 0, applies_to: { products: ['prod_growth'] } };

test('all six supplied live IDs resolve to their approved amounts and intervals', () => {
  const expected = [
    ['business-membership', 'monthly', 'price_1UkAG6GaH1OVpslCWhGF5elg', 4900],
    ['business-membership', 'annual', 'price_1UkAG6GaH1OVpslCwD3cLEcu', 49000],
    ['growth-alliance', 'monthly', 'price_1UkAHFGaH1OVpslCEyJq9Waj', 9900],
    ['growth-alliance', 'annual', 'price_1UkAI5GaH1OVpslCB41dsIul', 99000],
    ['corporate-enterprise', 'monthly', 'price_1UkAJuGaH1OVpslCx0K7dIVn', 24900],
    ['corporate-enterprise', 'annual', 'price_1UkAJuGaH1OVpslCHsoymR3v', 249000],
  ];
  for (const [slug, interval, id, amount] of expected) {
    const choice = prices.memberPrice(slug, interval);
    assert.equal(choice.priceId, id); assert.equal(choice.amount, amount);
    assert.equal(prices.memberPlanByPrice(id).interval, interval);
    prices.validateMemberPrice(goodPrice(choice), choice);
  }
  assert.equal(prices.foundingCouponId(), 'Iyi8sIRR');
});
test('rejects unknown plans and monthly founding billing', () => {
  assert.throws(() => prices.memberPrice('hacked', 'annual'), /valid membership/);
  assert.throws(() => prices.memberPrice('founding-alliance', 'monthly'), /annual billing/);
});
test('rejects mismatched Stripe amounts and recurring intervals', () => {
  const selection = prices.memberPrice('growth-alliance', 'annual');
  assert.throws(() => prices.validateMemberPrice({ ...goodPrice(selection), unit_amount: 9900 }, selection), /does not match/);
  assert.throws(() => prices.validateMemberPrice({ ...goodPrice(selection), recurring: { interval: 'month', interval_count: 1 } }, selection), /does not match/);
});
test('founding coupon requires once-only duration, product restriction and 25-use limit', () => {
  prices.validateFoundingCoupon(coupon, 'prod_growth');
  for (const overrides of [{ duration: 'forever' }, { max_redemptions: null }, { times_redeemed: 25 }, { applies_to: undefined }, { amount_off: 10000 }]) {
    assert.throws(() => prices.validateFoundingCoupon({ ...coupon, ...overrides }, 'prod_growth'), /unavailable/);
  }
});
test('active status alone cannot activate an unpaid membership', () => {
  assert.equal(prices.paidMemberStatus({ status: 'active', latest_invoice: { status: 'open' } }), 'lapsed');
  assert.equal(prices.paidMemberStatus({ status: 'active', latest_invoice: { status: 'paid' } }), 'active');
  assert.equal(prices.paidMemberStatus({ status: 'incomplete', latest_invoice: null }), 'pending');
  assert.equal(prices.paidMemberStatus({ status: 'canceled', latest_invoice: { status: 'paid' } }), 'lapsed');
});

function checkoutHarness(options = {}) {
  const writes = [], created = [];
  const member = options.noMember ? null : { id: 'member-1', orgId: 'org-1', email: 'owner@example.com', businessName: 'Test Business', repRole: options.role || 'primary', status: 'pending' };
  const billing = { stripe_customer_id: 'cus_member', founding_approved: options.approved ? 1 : 0, founding_redeemed: options.redeemed ? 1 : 0 };
  const stripe = {
    prices: { retrieve: async id => goodPrice(prices.memberPlanByPrice(id)) },
    coupons: { retrieve: async () => coupon },
    subscriptions: { list: async () => ({ data: options.priorFounding ? [{ status: 'canceled', metadata: { founding_offer: 'true' } }] : options.existing ? [{ status: 'active' }] : [] }) },
    checkout: { sessions: { list: async () => ({ data: options.open ? [options.open] : [] }),
      expire: async () => {}, create: async params => { created.push(params); return { id: 'cs_new', url: 'https://checkout.stripe.com/new' }; } } },
  };
  const conn = {
    query: async (sql) => {
      if (sql.includes('COUNT(*)')) return [[{ total: options.foundingCount ?? 0 }]];
      return [[billing]];
    },
    execute: async (sql, params) => { writes.push({ sql, params }); },
  };
  const actions = load('app/actions/member-billing.ts', {
    '@/lib/auth/session': { getCurrentMember: async () => member },
    '@/lib/db/mysql': { execute: async () => {}, transaction: async fn => fn(conn) },
    '@/lib/stripe/client': { getStripeClientOrNull: () => stripe },
    '@/lib/security/rate-limit': { checkRateLimit: () => ({ allowed: true }) },
    'next/navigation': { redirect: url => { throw new Error(`REDIRECT:${url}`); } }, 'next/cache': {},
  }, { NEXT_PUBLIC_SITE_URL: 'https://alliance.evobrand.net', STRIPE_WEBHOOK_SECRET: 'test-only' });
  return { created, writes, run: async (slug = 'business-membership', interval = 'annual') => {
    const form = new FormData(); form.set('plan', slug); form.set('interval', interval); form.set('amount', '1'); form.set('memberId', 'someone-else');
    return actions.startMemberCheckout(undefined, form);
  } };
}
for (const options of [{ noMember: true }, { role: 'representative' }]) {
  test(`checkout denies unauthorized request ${JSON.stringify(options)}`, async () => {
    const h = checkoutHarness(options); assert.match((await h.run()).error, /authorized/); assert.equal(h.created.length, 0);
  });
}
test('checkout binds the authenticated member and ignores submitted amount or member ID', async () => {
  const h = checkoutHarness(); await assert.rejects(h.run(), /REDIRECT:/);
  assert.equal(h.created[0].customer, 'cus_member');
  assert.equal(h.created[0].metadata.member_id, 'member-1');
  assert.equal(h.created[0].line_items[0].price, 'price_1UkAG6GaH1OVpslCwD3cLEcu');
  assert.equal(h.created[0].discounts, undefined);
});
test('existing subscriptions block duplicate purchases', async () => {
  const h = checkoutHarness({ existing: true }); assert.match((await h.run()).error, /already exists/); assert.equal(h.created.length, 0);
});
test('repeated requests resume the matching open checkout', async () => {
  const h = checkoutHarness({ open: { id: 'cs_open', url: 'https://checkout.stripe.com/existing', metadata: { billing_kind: 'membership', plan_slug: 'business-membership', interval: 'annual', checkout_attempt: 'attempt-1' } } });
  await assert.rejects(h.run(), /REDIRECT:.*existing/); assert.equal(h.created.length, 0);
});
test('founding annual checkout is self-serve and applies the supplied coupon to Growth annual', async () => {
  const h = checkoutHarness(); await assert.rejects(h.run('founding-alliance'), /REDIRECT:/);
  assert.equal(h.created[0].discounts[0].coupon, 'Iyi8sIRR');
  assert.equal(h.created[0].line_items[0].price, 'price_1UkAI5GaH1OVpslCB41dsIul');
});
test('founding checkout closes automatically once 25 spots have been redeemed', async () => {
  const h = checkoutHarness({ foundingCount: 25 });
  assert.match((await h.run('founding-alliance')).error, /All 25 Founding/);
  assert.equal(h.created.length, 0);
});
test('a redeemed founding offer cannot be used again', async () => {
  const h = checkoutHarness({ approved: true, redeemed: true }); assert.ok((await h.run('founding-alliance')).error); assert.equal(h.created.length, 0);
});
test('canceled founding history blocks reuse even before its webhook arrives', async () => {
  const h = checkoutHarness({ approved: true, priorFounding: true });
  assert.match((await h.run('founding-alliance')).error, /once per business/);
  assert.equal(h.created.length, 0);
});

function webhookHarness(options = {}) {
  const writes = [];
  const sub = { id: 'sub_member', customer: 'cus_member', status: options.status || 'active', cancel_at_period_end: !!options.cancelAtEnd,
    metadata: { billing_kind: options.legacy ? 'organization' : 'membership', member_id: 'member-1', org_id: 'org-1', checkout_attempt: options.oldAttempt ? 'old' : 'attempt-1', founding_offer: 'false' },
    latest_invoice: { status: options.invoiceStatus || 'paid' },
    items: { data: [{ price: { id: 'price_1UkAG6GaH1OVpslCwD3cLEcu' }, quantity: 1, current_period_end: 1900000000 }] } };
  const billing = { member_id: 'member-1', org_id: 'org-1', stripe_customer_id: options.wrongCustomer ? 'cus_other' : 'cus_member', stripe_subscription_id: null, checkout_attempt: 'attempt-1' };
  const conn = {
    query: async (sql) => {
      if (sql.includes('COUNT(*)')) return [[{ total: options.foundingCount ?? 0 }]];
      return [[billing]];
    },
    execute: async (sql, params) => { writes.push({ sql, params }); },
  };
  const handler = load('lib/stripe/member-webhook.ts', { '@/lib/db/mysql': { transaction: async fn => fn(conn) } });
  const stripe = { subscriptions: { retrieve: async () => sub } };
  const event = { type: 'customer.subscription.updated', data: { object: sub } };
  return { writes, run: () => handler.handleMemberBillingEvent(stripe, event) };
}
test('paid subscription activates membership, with idempotent repeated updates', async () => {
  const h = webhookHarness(); assert.equal(await h.run(), true); await h.run();
  const updates = h.writes.filter(w => w.sql.includes('UPDATE members m'));
  assert.equal(updates.length, 2); assert.deepEqual(updates[0].params, updates[1].params); assert.equal(updates[0].params[2], 'active');
});
test('unpaid renewals and cancellations lapse membership', async () => {
  for (const options of [{ invoiceStatus: 'open', status: 'past_due' }, { status: 'canceled' }]) {
    const h = webhookHarness(options); await h.run(); assert.equal(h.writes.find(w => w.sql.includes('UPDATE members m')).params[2], 'lapsed');
  }
});
test('cancel-at-period-end preserves paid access until the subscription ends', async () => {
  const h = webhookHarness({ cancelAtEnd: true }); await h.run();
  const update = h.writes.find(w => w.sql.includes('UPDATE members m')); assert.equal(update.params[2], 'active'); assert.equal(update.params[3], 0);
});
test('stale checkout events do not overwrite the current membership', async () => {
  const h = webhookHarness({ oldAttempt: true }); await h.run(); assert.equal(h.writes.length, 0);
});
test('member/customer ownership mismatch fails without writes', async () => {
  const h = webhookHarness({ wrongCustomer: true }); await assert.rejects(h.run(), /ownership mismatch/); assert.equal(h.writes.length, 0);
});
test('legacy organization subscriptions bypass the member handler', async () => {
  const h = webhookHarness({ legacy: true }); assert.equal(await h.run(), false); assert.equal(h.writes.length, 0);
});

