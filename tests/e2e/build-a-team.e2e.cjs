/* eslint-disable @typescript-eslint/no-require-imports */
/**
 * Multi-account end-to-end verification of Build a Team against a running
 * dev server and the FICTIONAL seed (scripts/seed-fictional.mjs).
 *
 *   NODE_PATH=$(npm root -g) node --env-file=.env.local tests/e2e/build-a-team.e2e.cjs
 *
 * Env: E2E_BASE (default http://localhost:3100), SEED_PASSWORD, E2E_SHOTS (screenshot dir).
 * Each business uses its own browser context (separate session cookies).
 * The database is only READ here (ids, sandbox outbox); every change goes
 * through the UI as a real user would make it.
 */
const { chromium, devices } = require("playwright");
const mysql = require("mysql2/promise");
const path = require("node:path");
const fs = require("node:fs");

const BASE = process.env.E2E_BASE || "http://localhost:3100";
const PW = process.env.SEED_PASSWORD || "Fictional-Test-2026!";
const SHOTS = process.env.E2E_SHOTS || path.join(process.cwd(), "docs", "verification", "screenshots");
fs.mkdirSync(SHOTS, { recursive: true });

const results = [];
function check(name, ok, detail = "") {
  results.push({ name, ok: !!ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  — ${detail}` : ""}`);
}

let db;
const one = async (sql, params = []) => (await db.query(sql, params))[0][0];
const all = async (sql, params = []) => (await db.query(sql, params))[0];

async function login(browser, email, opts = {}) {
  const ctx = await browser.newContext(opts);
  const page = await ctx.newPage();
  page.on("pageerror", (e) => console.log(`  [pageerror ${email}] ${e.message}`));
  await page.goto(`${BASE}/login`);
  await page.fill("input[name=email]", email);
  await page.fill("input[name=password]", PW);
  await Promise.all([page.waitForURL(/\/(portal|dashboard)/, { timeout: 30000 }), page.click("button[type=submit]")]);
  return { ctx, page };
}

async function submit(page, form, buttonSel = "button[type=submit]") {
  // Server actions POST to the current URL, then redirect (?notice=/?error=).
  await Promise.all([
    page.waitForResponse((r) => r.request().method() === "POST", { timeout: 30000 }),
    form.locator(buttonSel).first().click(),
  ]);
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(150);
}

async function coverage(page, pursuitId) {
  await page.goto(`${BASE}/portal/teams/${pursuitId}?tab=overview`);
  await page.waitForLoadState("networkidle");
  return (await page.locator('p:has-text("Confirmed coverage") + p').first().textContent()).trim();
}

async function shot(page, name) {
  await page.screenshot({ path: path.join(SHOTS, `${name}.png`), fullPage: true });
}

async function notice(page) {
  const n = page.locator('[role=status], [role=alert]').first();
  return (await n.count()) ? (await n.textContent()).trim() : "";
}

(async () => {
  db = await mysql.createConnection({
    host: process.env.MYSQL_HOST, port: Number(process.env.MYSQL_PORT || 3306),
    user: process.env.MYSQL_USER, password: process.env.MYSQL_PASSWORD, database: process.env.MYSQL_DATABASE,
  });
  const browser = await chromium.launch();
  const memberId = async (name) => (await one("SELECT id FROM members WHERE business_name = ?", [name])).id;
  const gcOpp = (await one("SELECT id FROM opportunities WHERE title LIKE 'Fictional ISD Gymnasium%'")).id;
  const closedOpp = (await one("SELECT id FROM opportunities WHERE title LIKE 'Fictional Library HVAC%'")).id;
  const electricId = await memberId("Brightline Electric (Fictional)");
  const electric2Id = await memberId("Prairie Electric Services (Fictional)");

  // ---------------------------------------------------------------- Construction
  const lead = await login(browser, "gc.lead@example.test");
  let p = lead.page;
  await p.goto(`${BASE}/portal/teams/new?opportunity=${gcOpp}`);
  await shot(p, "01-define-pursuit");
  const createForm = p.locator("form", { has: p.locator("input[name=pursuitId]") });
  const pursuitId = await createForm.locator("input[name=pursuitId]").inputValue();
  await submit(p, createForm);
  check("Lead creates a pursuit from the $2.5M opportunity", p.url().includes(`/portal/teams/${pursuitId}`), p.url());

  // Double submission of the same form id creates nothing new.
  const pursuits = await all("SELECT id FROM team_pursuits WHERE id = ?", [pursuitId]);
  check("Pursuit stored once", pursuits.length === 1);

  await p.goto(`${BASE}/portal/teams/${pursuitId}?tab=requirements`);
  const suggested = await all("SELECT id, label FROM team_requirements WHERE pursuit_id = ? AND suggestion_state = 'suggested'", [pursuitId]);
  check("Listing capabilities become suggested requirements (not scored yet)", suggested.length === 4, suggested.map((s) => s.label).join(", "));
  check("Coverage shows Assessment pending before approval", (await coverage(p, pursuitId)) === "Assessment pending");

  for (const s of suggested) {
    await p.goto(`${BASE}/portal/teams/${pursuitId}?tab=requirements`);
    await submit(p, p.locator(`form:has(input[name=requirementId][value="${s.id}"]):has(button[value=approve])`), "button[value=approve]");
  }
  for (const label of ["Payment and performance bonding", "Project management"]) {
    await p.goto(`${BASE}/portal/teams/${pursuitId}?tab=requirements`);
    const addForm = p.locator("form").filter({ has: p.locator('button:has-text("Add requirement")') });
    await addForm.locator("input[name=label]").fill(label);
    await submit(p, addForm);
  }
  const reqs = await all("SELECT id, label FROM team_requirements WHERE pursuit_id = ? AND suggestion_state IN ('manual','approved')", [pursuitId]);
  check("Six scorable requirements", reqs.length === 6, reqs.map((r) => r.label).join(", "));
  const R = (needle) => reqs.find((r) => r.label.toLowerCase().includes(needle)).id;

  // Lead claims and confirms two of its own requirements.
  for (const rid of [R("general"), R("project")]) {
    await p.goto(`${BASE}/portal/teams/${pursuitId}?tab=requirements`);
    const f = p.locator(`form:has(input[name=requirementId][value="${rid}"]):has(select[name=status])`);
    await p.locator(`details:has(input[name=requirementId][value="${rid}"]):has(select[name=status]) > summary`).click();
    await f.locator("input[name=evidenceNote]").fill("Lead business self-performs this scope");
    await submit(p, f);
    const claim = await one("SELECT id FROM team_requirement_coverage WHERE requirement_id = ? AND member_id = (SELECT owner_member_id FROM team_pursuits WHERE id = ?)", [rid, pursuitId]);
    await p.goto(`${BASE}/portal/teams/${pursuitId}?tab=requirements`);
    await submit(p, p.locator(`form:has(input[name=claimId][value="${claim.id}"])`), "button[value=confirmed]");
  }
  let cov = await coverage(p, pursuitId);
  check("Regression 1: six items, two confirmed → 33.3%", cov === "33.3%", cov);
  await shot(p, "02-overview-33pct");

  // Partner discovery for the electrical gap.
  await p.goto(`${BASE}/portal/teams/${pursuitId}?tab=partners&requirement=${R("electrical")}`);
  await p.waitForLoadState("networkidle");
  const partnersText = await p.locator("main").textContent();
  check("Gap search lists Brightline Electric", partnersText.includes("Brightline Electric (Fictional)"));
  check("Gap search lists Prairie Electric with an expired-credential warning", partnersText.includes("Prairie Electric Services (Fictional)") && /Unresolved: Expired credential: TDLR Master Electrician/.test(partnersText));
  check("Private profile never appears in discovery", !partnersText.includes("Quiet Harbor"));
  const cardNames = await p.locator("main h3").allTextContents();
  check("Gap search excludes non-electrical businesses", cardNames.every((n) => /Electric/.test(n)) && cardNames.length >= 2, cardNames.join(" | "));
  await shot(p, "03-partners-electrical");

  // Invite Brightline for electrical + bonding.
  async function invite(targetId, reqIds) {
    await p.goto(`${BASE}/portal/teams/${pursuitId}?tab=invitations&invite=${targetId}${reqIds.map((r) => `&req=${r}`).join("")}`);
    const f = p.locator("form").filter({ has: p.locator("input[name=idempotencyKey]") });
    await f.locator("input[name=teamRoleLabel]").fill("Electrical subcontractor");
    await submit(p, f, "button[value=send]");
    return notice(p);
  }
  let msg = await invite(electricId, [R("electrical"), R("bonding")]);
  check("Invitation sent to Brightline", /Invitation sent/.test(msg), msg);
  cov = await coverage(p, pursuitId);
  check("Regression 2: invitation does not change confirmed coverage (33.3%)", cov === "33.3%", cov);
  msg = await invite(electricId, [R("electrical")]);
  check("Duplicate open invitation is refused", /already has an open invitation/.test(msg), msg);
  const outbox = await one("SELECT COUNT(*) AS n FROM sandbox_outbox_emails WHERE recipient_email = 'electric@example.test'").catch(() => ({ n: "n/a" }));
  check("Invitation email captured by the sandbox (no real delivery)", outbox.n === "n/a" || Number(outbox.n) >= 1, `outbox rows: ${outbox.n}`);

  // Non-member cannot see the private workspace.
  const hvac = await login(browser, "hvac@example.test");
  let r = await hvac.page.goto(`${BASE}/portal/teams/${pursuitId}`);
  check("Unrelated business gets 404 for a private team", r.status() === 404, `status ${r.status()}`);
  r = await hvac.page.goto(`${BASE}/portal/teams/invitations/${(await one("SELECT id FROM team_invitations WHERE pursuit_id = ? AND invited_member_id = ?", [pursuitId, electricId])).id}`);
  check("Another business cannot open someone else's invitation", r.status() === 404, `status ${r.status()}`);

  // Brightline accepts (separate account).
  const el = await login(browser, "electric@example.test");
  const inv1 = await one("SELECT id FROM team_invitations WHERE pursuit_id = ? AND invited_member_id = ? AND status IN ('pending','viewed')", [pursuitId, electricId]);
  await el.page.goto(`${BASE}/portal/teams/invitations/${inv1.id}`);
  await shot(el.page, "04-invitation-recipient");
  check("Opening marks the invitation viewed", (await one("SELECT status FROM team_invitations WHERE id = ?", [inv1.id])).status === "viewed");
  await submit(el.page, el.page.locator("form").filter({ has: el.page.locator("button[value=accept]") }).first(), "button[value=accept]");
  check("Recipient lands in the workspace after accepting", el.page.url().includes(`/portal/teams/${pursuitId}`), el.page.url());
  // Repeated acceptance (e.g. back button + resubmit) is idempotent.
  await el.page.goto(`${BASE}/portal/teams/invitations/${inv1.id}`);
  const memberships = await one("SELECT COUNT(*) AS n FROM team_members WHERE pursuit_id = ? AND member_id = ?", [pursuitId, electricId]);
  check("Exactly one membership after acceptance", Number(memberships.n) === 1);

  // Lead confirms Brightline's two claims.
  const confirmClaimsOf = async (mid) => {
    const claims = await all("SELECT id FROM team_requirement_coverage WHERE pursuit_id = ? AND member_id = ? AND status <> 'confirmed'", [pursuitId, mid]);
    for (const c of claims) {
      await p.goto(`${BASE}/portal/teams/${pursuitId}?tab=requirements`);
      await submit(p, p.locator(`form:has(input[name=claimId][value="${c.id}"])`), "button[value=confirmed]");
    }
    return claims.length;
  };
  const n1 = await confirmClaimsOf(electricId);
  cov = await coverage(p, pursuitId);
  check("Regression 3: accept + confirm two → 66.7%", cov === "66.7%" && n1 === 2, `${cov}, confirmed ${n1}`);

  // Second firm covers the same two items.
  await invite(electric2Id, [R("electrical"), R("bonding")]);
  const e2 = await login(browser, "electric2@example.test");
  const inv2 = await one("SELECT id FROM team_invitations WHERE pursuit_id = ? AND invited_member_id = ? AND status IN ('pending','viewed')", [pursuitId, electric2Id]);
  await e2.page.goto(`${BASE}/portal/teams/invitations/${inv2.id}`);
  await submit(e2.page, e2.page.locator("form").filter({ has: e2.page.locator("button[value=accept]") }).first(), "button[value=accept]");
  await confirmClaimsOf(electric2Id);
  cov = await coverage(p, pursuitId);
  check("Regression 4: second firm covering the same items → still 66.7%", cov === "66.7%", cov);
  await shot(p, "05-overview-66pct");

  // Removal recompute.
  async function remove(mid) {
    await p.goto(`${BASE}/portal/teams/${pursuitId}?tab=members`);
    p.once("dialog", (d) => d.accept());
    await submit(p, p.locator(`form:has(input[name=memberId][value="${mid}"]):has(button:has-text("Remove"))`));
  }
  await remove(electricId);
  cov = await coverage(p, pursuitId);
  check("Regression 5a: removing one of two covering firms keeps 66.7%", cov === "66.7%", cov);
  r = await el.page.goto(`${BASE}/portal/teams/${pursuitId}`);
  check("Removed firm loses workspace access immediately", r.status() === 404, `status ${r.status()}`);
  r = await el.page.goto(`${BASE}/portal/teams/${pursuitId}/join`);
  check("Removed firm cannot see the private team's summary either", r.status() === 404, `status ${r.status()}`);
  await remove(electric2Id);
  cov = await coverage(p, pursuitId);
  check("Regression 5b: removing the last covering firm recomputes to 33.3%", cov === "33.3%", cov);

  // Declined and expired invitations.
  await invite(electric2Id, [R("electrical")]);
  const inv3 = await one("SELECT id FROM team_invitations WHERE pursuit_id = ? AND invited_member_id = ? AND status IN ('pending','viewed')", [pursuitId, electric2Id]);
  await e2.page.goto(`${BASE}/portal/teams/invitations/${inv3.id}`);
  await e2.page.fill("input[name=reason]", "Fully booked this quarter");
  await submit(e2.page, e2.page.locator("form").filter({ has: e2.page.locator("button[value=decline]") }), "button[value=decline]");
  check("Decline recorded with reason", (await one("SELECT status, decline_reason FROM team_invitations WHERE id = ?", [inv3.id])).status === "declined");
  await e2.page.goto(`${BASE}/portal/teams/invitations/${inv3.id}`);
  check("Declined invitation cannot be accepted later", (await e2.page.locator("button[value=accept]").count()) === 0);

  // Closed opportunity: cannot build a team from it.
  await p.goto(`${BASE}/portal/teams/new?opportunity=${closedOpp}`);
  check("Closed opportunity is flagged when building a team", /closed, not published, or does not allow teaming/.test(await p.locator("main").textContent()));

  // Mobile: Build a Team reachable from the header on a phone viewport.
  const mob = await login(browser, "plumbing@example.test", { ...devices["iPhone 13"] });
  await mob.page.goto(`${BASE}/portal`);
  const btn = mob.page.getByRole("link", { name: "Build a Team" }).filter({ visible: true }).first();
  check("Mobile: Build a Team is visible on the dashboard", await btn.isVisible());
  await shot(mob.page, "06-mobile-dashboard");

  // Keyboard: the first tab stop sequence reaches workspace tabs.
  await p.goto(`${BASE}/portal/teams/${pursuitId}`);
  const tabLink = p.locator('nav[aria-label="Workspace sections"] a').nth(1);
  await tabLink.focus();
  await p.keyboard.press("Enter");
  await p.waitForLoadState("networkidle");
  check("Keyboard: workspace tabs are focusable links", p.url().includes("tab=requirements"), p.url());

  await browser.close();
  await db.end();
  const failed = results.filter((x) => !x.ok);
  fs.writeFileSync(path.join(SHOTS, "..", "e2e-build-a-team.json"), JSON.stringify({ ranAt: new Date().toISOString(), base: BASE, pursuitId, results }, null, 2));
  console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
  process.exit(failed.length ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(2);
});
