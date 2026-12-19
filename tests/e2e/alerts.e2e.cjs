/* eslint-disable @typescript-eslint/no-require-imports */
/**
 * End-to-end verification of alert delivery (saved searches and partner needs).
 *
 *   NODE_PATH=$(npm root -g) node --env-file=.env.local tests/e2e/alerts.e2e.cjs
 *
 * Separate browser contexts per business. Emails are checked in the sandbox outbox
 * (EMAIL_DELIVERY_MODE must be sandbox; the suite refuses to run otherwise).
 * Safe to re-run: names carry a run id and the capability added for the test is removed.
 */
const { chromium } = require("playwright");
const mysql = require("mysql2/promise");
const path = require("node:path");
const fs = require("node:fs");

const BASE = process.env.E2E_BASE || "http://localhost:3100";
const PW = process.env.SEED_PASSWORD || "Fictional-Test-2026!";
const SHOTS = process.env.E2E_SHOTS || path.join(process.cwd(), "docs", "verification", "screenshots");
const RUN = Date.now().toString(36);
const KEY = `alertcheck${RUN}`;
fs.mkdirSync(SHOTS, { recursive: true });

if ((process.env.EMAIL_DELIVERY_MODE || "sandbox").toLowerCase() !== "sandbox") {
  console.error("Refusing to run: EMAIL_DELIVERY_MODE must be sandbox so no real email is sent.");
  process.exit(2);
}

const results = [];
function check(name, ok, detail = "") {
  results.push({ name, ok: !!ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  — ${detail}` : ""}`);
}
let db;
const one = async (sql, params = []) => (await db.query(sql, params))[0][0];

async function login(browser, email) {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  page.on("pageerror", (e) => console.log(`  [pageerror ${email}] ${e.message}`));
  await page.goto(`${BASE}/login`);
  await page.fill("input[name=email]", email);
  await page.fill("input[name=password]", PW);
  await Promise.all([page.waitForURL(/\/(portal|dashboard)/, { timeout: 60000 }), page.click("button[type=submit]")]);
  return { ctx, page };
}
async function submit(page, form, buttonSel = "button[type=submit]") {
  await Promise.all([
    page.waitForResponse((r) => r.request().method() === "POST", { timeout: 60000 }),
    form.locator(buttonSel).first().click(),
  ]);
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(150);
}
async function go(page, p) {
  const r = await page.goto(`${BASE}${p}`, { timeout: 120000 });
  await page.waitForLoadState("networkidle");
  return r;
}
const text = async (page) => (await page.locator("main").textContent()).replace(/\s+/g, " ");
const outbox = async (email) => Number((await one("SELECT COUNT(*) AS n FROM sandbox_outbox_emails WHERE recipient_email = ? AND category = 'opportunity_alert'", [email])).n);

(async () => {
  db = await mysql.createConnection({
    host: process.env.MYSQL_HOST, port: Number(process.env.MYSQL_PORT || 3306),
    user: process.env.MYSQL_USER, password: process.env.MYSQL_PASSWORD, database: process.env.MYSQL_DATABASE,
  });
  const browser = await chromium.launch();
  const mid = async (name) => (await one("SELECT id FROM members WHERE business_name = ?", [name])).id;
  const plumbingId = await mid("Cedar Plumbing Co (Fictional)");
  const brandId = await mid("Mosaic Brand Studio (Fictional)");
  const cyberId = await mid("Bastion Cyber (Fictional)");

  // ---------------------------------------------------------------- Saved search
  const pl = await login(browser, "plumbing@example.test");
  await go(pl.page, "/portal/opportunities");
  let f = pl.page.locator("form").filter({ has: pl.page.locator("#alert-pref") });
  await f.locator("#alert-pref").selectOption("instant");
  await submit(pl.page, f);
  check("Preference: business chooses instant alert emails", (await one("SELECT opportunity_matches AS p FROM notification_preferences WHERE member_id = ?", [plumbingId]))?.p === "instant");

  async function saveSearch(q, label) {
    await go(pl.page, `/portal/opportunities?q=${encodeURIComponent(q)}`);
    await pl.page.locator('summary:has-text("Save this search")').click();
    const sf = pl.page.locator("form").filter({ has: pl.page.locator("#ss-label") });
    await sf.locator("#ss-label").fill(label);
    await sf.locator("input[name=alerts]").check();
    await submit(pl.page, sf);
    return one("SELECT id FROM saved_searches WHERE member_id = ? AND label = ?", [plumbingId, label]);
  }
  const sNew = await saveSearch(KEY, `New ${RUN}`);
  const sOld = await saveSearch("Gymnasium", `Existing ${RUN}`);
  const baselineGym = await one("SELECT is_baseline FROM member_alerts WHERE source_id = ?", [sOld.id]);
  check("Baseline: a listing that already matched when the search was saved is recorded silently", baselineGym && Number(baselineGym.is_baseline) === 1);

  // Admin publishes a new listing that matches the first search.
  const admin = await login(browser, "admin@example.test");
  await go(admin.page, "/opportunity-admin");
  const af = admin.page.locator("form").filter({ has: admin.page.locator("input[name=title]") }).filter({ has: admin.page.locator("textarea[name=summary], input[name=summary]") }).first();
  await af.locator("input[name=title]").fill(`Fictional plumbing retrofit ${KEY}`);
  await af.locator("[name=summary]").fill(`Fictional listing created by the alert test ${KEY}. Plumbing retrofit for a fictional school.`);
  await submit(admin.page, af);
  const opp = await one("SELECT id, status FROM opportunities WHERE title = ?", [`Fictional plumbing retrofit ${KEY}`]);
  check("Admin publishes a new matching listing", opp && opp.status === "approved", opp ? opp.status : "not created");

  const before = await outbox("plumbing@example.test");
  await go(admin.page, "/growth-admin#alerts");
  await submit(admin.page, admin.page.locator("form").filter({ has: admin.page.locator('button:has-text("Run alerts now")') }));
  const msg = (await admin.page.locator("[role=status], [role=alert]").first().textContent().catch(() => "")).trim();
  check("Admin run reports its result (sandbox)", /Alert run complete/.test(msg) && /sandbox/.test(msg), msg);
  const alertRow = await one("SELECT id, is_baseline, emailed_at FROM member_alerts WHERE source_id = ? AND subject_id = ?", [sNew.id, opp.id]);
  check("Alert created for the new listing", alertRow && Number(alertRow.is_baseline) === 0);
  check("Instant preference: digest emailed (sandbox outbox) and marked", (await outbox("plumbing@example.test")) === before + 1 && alertRow && !!alertRow.emailed_at);
  const mail = await one("SELECT subject, body_text FROM sandbox_outbox_emails WHERE recipient_email = 'plumbing@example.test' AND category = 'opportunity_alert' ORDER BY created_at DESC LIMIT 1");
  check("Digest names the listing and links to settings", mail && mail.body_text.includes(KEY) && mail.body_text.includes("/portal/opportunities#alerts"), mail ? mail.subject : "");
  check("No alert for a listing that was already there", !(await one("SELECT id FROM member_alerts WHERE source_id = ? AND is_baseline = 0", [sOld.id])));

  await submit(admin.page, admin.page.locator("form").filter({ has: admin.page.locator('button:has-text("Run alerts now")') }));
  const dup = await one("SELECT COUNT(*) AS n FROM member_alerts WHERE source_id = ? AND subject_id = ?", [sNew.id, opp.id]);
  check("Re-running creates no duplicate alert or email", Number(dup.n) === 1 && (await outbox("plumbing@example.test")) === before + 1);

  await go(pl.page, "/portal");
  check("Dashboard surfaces the new match", /new listing\(s\) match your saved searches/.test(await text(pl.page)) || (await text(pl.page)).includes("match your saved searches"));
  await go(pl.page, "/portal/opportunities#alerts");
  let t = await text(pl.page);
  check("In-app alert shown on the Opportunity Center", t.includes(`Fictional plumbing retrofit ${KEY}`));
  await pl.page.screenshot({ path: path.join(SHOTS, "19-alerts-panel.png"), fullPage: false });
  await submit(pl.page, pl.page.locator("form").filter({ has: pl.page.locator('button:has-text("Mark all read")') }));
  check("Mark all read clears the alert", !(await pl.page.locator('[data-testid="alert-list"]').count()) && !!(await one("SELECT read_at FROM member_alerts WHERE id = ?", [alertRow.id])).read_at);

  // Turning alerts off stops future alerts for that search.
  await go(pl.page, "/portal/opportunities");
  await pl.page.locator('summary:has-text("Save this search")').click();
  await submit(pl.page, pl.page.locator(`form:has(input[name=searchId][value="${sNew.id}"]):has(input[name=on])`));
  check("Alerts can be turned off per search", Number((await one("SELECT alerts_opt_in FROM saved_searches WHERE id = ?", [sNew.id])).alerts_opt_in) === 0);

  // ---------------------------------------------------------------- Partner need
  const br = await login(browser, "brand.lead@example.test");
  await go(br.page, "/portal/opportunities");
  f = br.page.locator("form").filter({ has: br.page.locator("#alert-pref") });
  await f.locator("#alert-pref").selectOption("in_app_only");
  await submit(br.page, f);
  await go(br.page, "/portal/growth#need");
  f = br.page.locator("form").filter({ has: br.page.locator("#pn-cap") });
  await f.locator("#pn-cap").selectOption("hvac");
  await f.locator("#pn-desc").fill(`Need an HVAC partner ${RUN}`);
  await submit(br.page, f);
  const need = await one("SELECT id FROM partner_needs WHERE member_id = ? AND description = ?", [brandId, `Need an HVAC partner ${RUN}`]);
  check("Partner need saved with alerts (capability only is accepted)", !!need);
  const base = await one("SELECT COUNT(*) AS n FROM member_alerts WHERE source_id = ? AND is_baseline = 1", [need.id]);
  check("Existing HVAC businesses recorded as baseline, not alerted", Number(base.n) >= 1, `baseline ${base.n}`);

  // A visible business and a private business both add HVAC.
  async function addHvac(email, on) {
    const s = await login(browser, email);
    await go(s.page, "/portal/profile/capabilities");
    const cf = s.page.locator("form").filter({ has: s.page.locator('button:has-text("Save capabilities")') });
    const box = cf.locator('input[name=capabilityIds][value="hvac"]');
    if (on) await box.check(); else await box.uncheck();
    await submit(s.page, cf);
    await s.ctx.close();
  }
  await addHvac("cyber@example.test", true);
  await addHvac("private@example.test", true);
  const brBefore = Number((await one("SELECT COUNT(*) AS n FROM sandbox_outbox_emails WHERE recipient_email = 'brand.lead@example.test' AND category = 'opportunity_alert'")).n);
  await go(admin.page, "/growth-admin#alerts");
  await submit(admin.page, admin.page.locator("form").filter({ has: admin.page.locator('button:has-text("Run alerts now")') }));
  check("Need alert: business that newly lists HVAC is surfaced", !!(await one("SELECT id FROM member_alerts WHERE source_id = ? AND subject_id = ? AND is_baseline = 0", [need.id, cyberId])));
  const privId = await mid("Quiet Harbor Electric (Fictional, private)");
  check("Need alert: private business is never surfaced", !(await one("SELECT id FROM member_alerts WHERE source_id = ? AND subject_id = ?", [need.id, privId])));
  const brAfter = Number((await one("SELECT COUNT(*) AS n FROM sandbox_outbox_emails WHERE recipient_email = 'brand.lead@example.test' AND category = 'opportunity_alert'")).n);
  check("In-app-only preference: no email sent", brAfter === brBefore);
  await go(br.page, "/portal/growth#alerts");
  check("Need alert visible in-app on the Growth Plan", (await text(br.page)).includes("Bastion Cyber (Fictional) lists"));

  // ---------------------------------------------------------------- Cron endpoint
  const cron = await br.ctx.request.post(`${BASE}/api/cron/alerts`);
  check("Cron endpoint is closed without a configured secret / valid token", [401, 404].includes(cron.status()), `status ${cron.status()}`);
  if (process.env.E2E_CRON_SECRET) {
    const wrong = await br.ctx.request.post(`${BASE}/api/cron/alerts`, { headers: { Authorization: "Bearer not-the-secret" } });
    check("Cron endpoint rejects a wrong token", wrong.status() === 401, `status ${wrong.status()}`);
    const ok = await br.ctx.request.post(`${BASE}/api/cron/alerts`, { headers: { Authorization: `Bearer ${process.env.E2E_CRON_SECRET}` } });
    const body = await ok.json().catch(() => ({}));
    const run = body.runId ? await one("SELECT trigger_kind, finished_at, error FROM alert_runs WHERE id = ?", [body.runId]) : null;
    check("Cron endpoint runs every chapter with the right token", ok.status() === 200 && run && run.trigger_kind === "cron" && !!run.finished_at && !run.error, `status ${ok.status()}, orgs ${body.orgs}, sandboxed ${body.sandboxed}`);
  }

  // Clean up test-only capability changes.
  await addHvac("cyber@example.test", false);
  await addHvac("private@example.test", false);

  await browser.close();
  await db.end();
  const failed = results.filter((r) => !r.ok);
  fs.writeFileSync(path.join(process.cwd(), "docs", "verification", "e2e-alerts.json"),
    JSON.stringify({ ranAt: new Date().toISOString(), base: BASE, passed: results.length - failed.length, failed: failed.length, results }, null, 2));
  console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
  process.exit(failed.length ? 1 : 0);
})().catch((e) => {
  console.error(e);
  fs.writeFileSync(path.join(process.cwd(), "docs", "verification", "e2e-alerts.json"), JSON.stringify({ crashed: String(e), results }, null, 2));
  process.exit(2);
});
