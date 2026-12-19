/* eslint-disable */
/**
 * External (email) team invitations, end to end.
 *
 * A team lead invites people by email address. The recipient gets the
 * single-use link only from the email, so the suite reads it from the sandbox
 * outbox exactly as a recipient would. Each fictional account uses its own
 * browser context. The database is only read (ids, outbox, stored state).
 *
 * Run: NODE_PATH=$(npm root -g) node --env-file=.env.local tests/e2e/invitations.e2e.cjs
 * EMAIL_DELIVERY_MODE must be sandbox; the suite refuses to run otherwise.
 */
const { chromium } = require("playwright");
const mysql = require("mysql2/promise");
const crypto = require("node:crypto");
const path = require("node:path");
const fs = require("node:fs");

if ((process.env.EMAIL_DELIVERY_MODE || "sandbox").toLowerCase() !== "sandbox") {
  console.error("Refusing to run: EMAIL_DELIVERY_MODE must be sandbox so no real email is sent.");
  process.exit(3);
}

const BASE = process.env.E2E_BASE || "http://localhost:3100";
const PW = process.env.SEED_PASSWORD || "Fictional-Test-2026!";
const SHOTS = process.env.E2E_SHOTS || path.join(process.cwd(), "docs", "verification", "screenshots");
const OUT = path.join(process.cwd(), "docs", "verification", "e2e-invitations.json");
const RUN = Date.now().toString(36);

let db;
const results = [];
function check(name, ok, detail = "") {
  results.push({ name, ok: !!ok, detail: String(detail).slice(0, 300) });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${!ok && detail ? `  (${String(detail).slice(0, 200)})` : ""}`);
}
const one = async (sql, params = []) => (await db.query(sql, params))[0][0];
const all = async (sql, params = []) => (await db.query(sql, params))[0];
const sha = (s) => crypto.createHash("sha256").update(s).digest("hex");

async function login(browser, email) {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  page.on("pageerror", (e) => console.log(`  [pageerror ${email}] ${e.message}`));
  page.on("dialog", (d) => d.accept());
  await page.goto(`${BASE}/login`);
  await page.fill("input[name=email]", email);
  await page.fill("input[name=password]", PW);
  await Promise.all([page.waitForURL(/\/(portal|dashboard)/, { timeout: 60000 }), page.click("button[type=submit]")]);
  return { ctx, page };
}
async function go(page, p) {
  const r = await page.goto(`${BASE}${p}`, { timeout: 120000 });
  await page.waitForLoadState("networkidle");
  return r;
}
async function submit(page, form, buttonSel = "button[type=submit]") {
  await Promise.all([
    page.waitForResponse((r) => r.request().method() === "POST", { timeout: 60000 }),
    form.locator(buttonSel).first().click(),
  ]);
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(150);
}
const text = async (page) => (await page.locator("main").textContent()).replace(/\s+/g, " ");
const shot = (page, name) => page.screenshot({ path: path.join(SHOTS, `${name}.png`), fullPage: true });
/** Waits for a redirect notice or error to render, then returns the page text. */
async function textAfter(page, needle) {
  await page.getByText(needle).first().waitFor({ timeout: 15000 }).catch(() => {});
  return text(page);
}

(async () => {
  db = await mysql.createConnection({
    host: process.env.MYSQL_HOST, port: Number(process.env.MYSQL_PORT || 3306),
    user: process.env.MYSQL_USER, password: process.env.MYSQL_PASSWORD, database: process.env.MYSQL_DATABASE,
  });
  const browser = await chromium.launch();
  const memberId = async (name) => (await one("SELECT id FROM members WHERE business_name = ?", [name])).id;

  // Lead creates a team.
  const lead = await login(browser, "gc.lead@example.test");
  const title = `Email invite team ${RUN}`;
  await go(lead.page, "/portal/teams/new");
  const nf = lead.page.locator("form", { has: lead.page.locator("input[name=pursuitId]") });
  const pursuitId = await nf.locator("input[name=pursuitId]").inputValue();
  await nf.locator("input[name=title]").fill(title);
  await submit(lead.page, nf);
  await lead.page.waitForURL(new RegExp(`/portal/teams/${pursuitId}`), { timeout: 30000 }).catch(() => {});
  check("Setup: lead created a team", !!(await one("SELECT id FROM team_pursuits WHERE id = ?", [pursuitId])));

  /** Fills and submits the invite form; returns the page text after the redirect. */
  async function invite(email, { label, confirm = true, intent = "send", respondBy } = {}) {
    await go(lead.page, `/portal/teams/${pursuitId}?tab=invitations`);
    const f = lead.page.locator("form:has(input[name=idempotencyKey])");
    await f.locator("#inv-email").fill(email);
    await f.locator("#inv-bname").fill(`${email.split("@")[0]} business`);
    if (label) await f.locator("#inv-label").fill(label);
    if (respondBy) await f.locator("#inv-by").fill(respondBy);
    if (confirm) await f.locator("input[name=confirmExternal]").check();
    await submit(lead.page, f, `button[value=${intent}]`);
    return textAfter(lead.page, intent === "draft" ? "Draft invitation" : "Invitation sent");
  }
  const invRow = (email) => one("SELECT * FROM team_invitations WHERE pursuit_id = ? AND invited_email = ? ORDER BY created_at DESC LIMIT 1", [pursuitId, email]);
  /** The link a recipient receives: read from the sandbox outbox, never from the database's token column. */
  async function linkFor(email) {
    const rows = await all(
      "SELECT body_text FROM sandbox_outbox_emails WHERE recipient_email = ? AND category = 'invite' AND body_text LIKE ? ORDER BY created_at DESC",
      [email, `%${title}%`]
    );
    const m = rows[0]?.body_text?.match(/\/portal\/teams\/invite\/([A-Za-z0-9_-]{20,})/);
    return { count: rows.length, token: m ? m[1] : null };
  }

  // 1. Consent before external email.
  let t = await invite("plumbing@example.test", { label: `Plumbing subcontractor ${RUN}`, confirm: false });
  check("Consent: email invitation without the confirmation box is refused", /Tick the confirmation box/.test(t) && !(await invRow("plumbing@example.test")), t.match(/Tick[^.]*\./)?.[0] ?? "");
  check("Consent: nothing was emailed", (await linkFor("plumbing@example.test")).count === 0);

  // 2. Send with consent.
  t = await invite("plumbing@example.test", { label: `Plumbing subcontractor ${RUN}` });
  const plumbInv = await invRow("plumbing@example.test");
  check("Send: invitation recorded as pending, external, not yet tied to a business", plumbInv?.status === "pending" && !plumbInv.invited_member_id && !!plumbInv.token_hash && Number(plumbInv.external_send_confirmed) === 1, JSON.stringify({ s: plumbInv?.status }));
  check("Send: lead is told delivery is sandboxed", /sandboxed/.test(t));
  const plumbLink = await linkFor("plumbing@example.test");
  check("Email: exactly one invitation email, carrying a single-use link", plumbLink.count === 1 && !!plumbLink.token, `emails=${plumbLink.count}`);
  check("Email: only a hash of the token is stored", !!plumbLink.token && plumbInv.token_hash === sha(plumbLink.token) && !JSON.stringify(plumbInv).includes(plumbLink.token));

  // 3. Wrong person, tampered link.
  const hvac = await login(browser, "hvac@example.test");
  await go(hvac.page, `/portal/teams/invite/${plumbLink.token}`);
  t = await text(hvac.page);
  check("Wrong recipient: someone else's link shows 'Invitation unavailable' and reveals nothing", t.includes("Invitation unavailable") && !t.includes(title) && !t.includes(RUN));
  check("Wrong recipient: no accept button", (await hvac.page.locator("button[value=accept]").count()) === 0);
  const plumb = await login(browser, "plumbing@example.test");
  const tampered = plumbLink.token.slice(0, -2) + (plumbLink.token.endsWith("AA") ? "BB" : "AA");
  await go(plumb.page, `/portal/teams/invite/${tampered}`);
  check("Tampered link: unavailable for the right recipient too", (await text(plumb.page)).includes("Invitation unavailable"));

  // 4. Right person accepts. A second tab holds the same form for a replay.
  const stale = await plumb.ctx.newPage();
  await stale.goto(`${BASE}/portal/teams/invite/${plumbLink.token}`);
  await stale.waitForLoadState("networkidle");
  await go(plumb.page, `/portal/teams/invite/${plumbLink.token}`);
  t = await text(plumb.page);
  check("Recipient: sees the team, role and who they will join as", t.includes(title) && t.includes(`Plumbing subcontractor ${RUN}`) && t.includes("You will join as Cedar Plumbing Co (Fictional)"));
  await shot(plumb.page, "21-external-invitation");
  await submit(plumb.page, plumb.page.locator("form:has(input[name=token])"), "button[value=accept]");
  await plumb.page.waitForURL(new RegExp(`/portal/teams/${pursuitId}`), { timeout: 30000 }).catch(() => {});
  check("Accept: lands in the team workspace", plumb.page.url().includes(`/portal/teams/${pursuitId}`), plumb.page.url());
  const plumbId = await memberId("Cedar Plumbing Co (Fictional)");
  const after = await invRow("plumbing@example.test");
  check("Accept: invitation accepted, tied to the business, link marked used", after.status === "accepted" && after.invited_member_id === plumbId && !!after.token_used_at);
  const tm = await all("SELECT role, team_role_label, status FROM team_members WHERE pursuit_id = ? AND member_id = ?", [pursuitId, plumbId]);
  check("Accept: one active membership with the invited role", tm.length === 1 && tm[0].status === "active" && tm[0].role === "contributor" && tm[0].team_role_label === `Plumbing subcontractor ${RUN}`, JSON.stringify(tm));
  check("Accept: recorded in the team activity log", Number((await one("SELECT COUNT(*) AS n FROM team_activity WHERE pursuit_id = ? AND action = 'member.joined' AND actor_member_id = ?", [pursuitId, plumbId])).n) === 1);

  // 5. Single use.
  await submit(stale, stale.locator("form:has(input[name=token])"), "button[value=accept]");
  t = await textAfter(stale, "already been used");
  check("Single use: replaying the form from a second tab is refused", t.includes("already been used"), stale.url());
  check("Single use: still one membership", Number((await one("SELECT COUNT(*) AS n FROM team_members WHERE pursuit_id = ? AND member_id = ?", [pursuitId, plumbId])).n) === 1);
  await go(plumb.page, `/portal/teams/invite/${plumbLink.token}`);
  t = await text(plumb.page);
  check("Single use: reopening the link shows it accepted, with no buttons", /This invitation is accepted/.test(t) && (await plumb.page.locator("button[value=accept], button[value=decline]").count()) === 0);
  await go(lead.page, `/portal/teams/${pursuitId}?tab=invitations`);
  const leadRow = (await lead.page.locator("tr", { hasText: `Plumbing subcontractor ${RUN}` }).first().textContent()) ?? "";
  check("Lead: invitation list shows the joined business as accepted", leadRow.includes("Cedar Plumbing Co (Fictional)") && leadRow.includes("accepted"), leadRow);

  // 6. A person representing two businesses joins as the active one.
  await invite("electric@example.test", { label: `Electrical ${RUN}` });
  const elLink = await linkFor("electric@example.test");
  const el = await login(browser, "electric@example.test");
  await go(el.page, `/portal/teams/invite/${elLink.token}`);
  const joinAs = ((await text(el.page)).match(/You will join as (.+? \(Fictional\))/) || [])[1];
  check("Two businesses: the page names the active business", !!joinAs, joinAs ?? "");
  await submit(el.page, el.page.locator("form:has(input[name=token])"), "button[value=accept]");
  const elMembers = await all("SELECT mb.business_name FROM team_members tm JOIN members mb ON mb.id = tm.member_id WHERE tm.pursuit_id = ? AND mb.business_name LIKE 'Brightline%'", [pursuitId]);
  check("Two businesses: exactly the named business joined", elMembers.length === 1 && elMembers[0].business_name === joinAs, JSON.stringify(elMembers));

  // 7. Decline, then a stale accept.
  await invite("web@example.test", { label: `Web ${RUN}` });
  const webLink = await linkFor("web@example.test");
  const web = await login(browser, "web@example.test");
  const webStale = await web.ctx.newPage();
  await webStale.goto(`${BASE}/portal/teams/invite/${webLink.token}`);
  await webStale.waitForLoadState("networkidle");
  await go(web.page, `/portal/teams/invite/${webLink.token}`);
  await submit(web.page, web.page.locator("form:has(input[name=token])"), "button[value=decline]");
  check("Decline: recorded as declined", (await invRow("web@example.test")).status === "declined");
  await submit(webStale, webStale.locator("form:has(input[name=token])"), "button[value=accept]");
  const webId = await memberId("Pixel & Pine Web (Fictional)");
  check("Decline: a later accept from a stale tab does not add the business", Number((await one("SELECT COUNT(*) AS n FROM team_members WHERE pursuit_id = ? AND member_id = ?", [pursuitId, webId])).n) === 0);
  await go(web.page, `/portal/teams/invite/${webLink.token}`);
  check("Decline: reopening the link offers no buttons", /This invitation is declined/.test(await text(web.page)) && (await web.page.locator("button[value=accept]").count()) === 0);

  // 8. Expired (respond-by date already passed).
  await invite("video@example.test", { label: `Video ${RUN}`, respondBy: "2020-01-06T09:00" });
  const vidLink = await linkFor("video@example.test");
  const video = await login(browser, "video@example.test");
  await go(video.page, `/portal/teams/invite/${vidLink.token}`);
  check("Expired: shown as expired with no accept button", /This invitation is expired/.test(await text(video.page)) && (await video.page.locator("button[value=accept]").count()) === 0);
  check("Expired: no membership", Number((await one("SELECT COUNT(*) AS n FROM team_members WHERE pursuit_id = ? AND member_id = ?", [pursuitId, await memberId("Reelhouse Productions (Fictional)")])).n) === 0);

  // 9. Right address, wrong chapter: the link does not work outside the team's chapter.
  await invite("solo@example.test", { label: `Solo ${RUN}` });
  const soloLink = await linkFor("solo@example.test");
  const solo = await login(browser, "solo@example.test");
  await go(solo.page, `/portal/teams/invite/${soloLink.token}`);
  t = await text(solo.page);
  check("Other chapter: addressed correctly but in another chapter, the link is unavailable", t.includes("Invitation unavailable") && !t.includes(title) && (await solo.page.locator("button[value=accept]").count()) === 0);

  // 10. Withdrawn by the lead while the recipient has the page open.
  await invite("cloud.lead@example.test", { label: `Cloud ${RUN}` });
  const cloudLink = await linkFor("cloud.lead@example.test");
  const cloud = await login(browser, "cloud.lead@example.test");
  await go(cloud.page, `/portal/teams/invite/${cloudLink.token}`);
  const cloudInv = await invRow("cloud.lead@example.test");
  await go(lead.page, `/portal/teams/${pursuitId}?tab=invitations`);
  await submit(lead.page, lead.page.locator(`form:has(input[name=invitationId][value="${cloudInv.id}"]):has(button:has-text("Withdraw"))`));
  check("Withdrawn: lead withdrew the invitation", (await invRow("cloud.lead@example.test")).status === "withdrawn");
  await submit(cloud.page, cloud.page.locator("form:has(input[name=token])"), "button[value=accept]");
  t = await textAfter(cloud.page, "withdrawn");
  check("Withdrawn: the recipient's open page can no longer accept", /withdrawn and can no longer be answered/.test(t), t.slice(0, 160));
  check("Withdrawn: no membership", Number((await one("SELECT COUNT(*) AS n FROM team_members WHERE pursuit_id = ? AND member_id = ?", [pursuitId, await memberId("Skyward Cloud Labs (Fictional)")])).n) === 0);

  // 11. Draft first: no email until sent, then the link works.
  t = await invite("cyber@example.test", { label: `Cyber ${RUN}`, confirm: false, intent: "draft" });
  const cyberDraft = await invRow("cyber@example.test");
  check("Draft: saved without consent and without emailing", cyberDraft?.status === "draft" && !cyberDraft.token_hash && (await linkFor("cyber@example.test")).count === 0);
  await go(lead.page, `/portal/teams/${pursuitId}?tab=invitations`);
  const sendF = lead.page.locator(`form:has(input[name=invitationId][value="${cyberDraft.id}"]):has(input[name=confirmExternal])`);
  await sendF.locator("input[name=confirmExternal]").check();
  await submit(lead.page, sendF);
  const cyberLink = await linkFor("cyber@example.test");
  check("Draft: sending it emails one link", cyberLink.count === 1 && !!cyberLink.token);
  const cyber = await login(browser, "cyber@example.test");
  await go(cyber.page, `/portal/teams/invite/${cyberLink.token}`);
  await submit(cyber.page, cyber.page.locator("form:has(input[name=token])"), "button[value=accept]");
  check("Draft: recipient accepted and joined", Number((await one("SELECT COUNT(*) AS n FROM team_members WHERE pursuit_id = ? AND member_id = ? AND status = 'active'", [pursuitId, await memberId("Bastion Cyber (Fictional)")])).n) === 1);

  // 12. A member who joined by link sees the workspace; one who declined gets 404.
  const r1 = await go(plumb.page, `/portal/teams/${pursuitId}`);
  check("Access: joined business can open the workspace", r1.status() === 200 && (await text(plumb.page)).includes(title));
  const r2 = await go(web.page, `/portal/teams/${pursuitId}`);
  check("Access: declined business still cannot open the workspace", r2.status() === 404, String(r2.status()));

  await browser.close();
  await db.end();
  const failed = results.filter((r) => !r.ok);
  fs.writeFileSync(OUT, JSON.stringify({ ranAt: new Date().toISOString(), base: BASE, passed: results.length - failed.length, failed: failed.length, results }, null, 2));
  console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
  process.exit(failed.length ? 1 : 0);
})().catch((e) => {
  console.error(e);
  fs.writeFileSync(OUT, JSON.stringify({ ranAt: new Date().toISOString(), crashed: String(e), results }, null, 2));
  process.exit(2);
});
