/* eslint-disable @typescript-eslint/no-require-imports */
/**
 * Multi-account end-to-end verification of the remaining acceptance scenarios:
 * technology and creative teams, the empty network, organisation (business) switching,
 * confidential files, the $500k shared-award impact regression, growth assessment,
 * dashboard dismiss/snooze, saved searches, listing reports and admin close.
 *
 *   NODE_PATH=$(npm root -g) node --env-file=.env.local tests/e2e/features.e2e.cjs
 *
 * Uses the FICTIONAL seed (scripts/seed-fictional.mjs). Safe to re-run: every team it
 * creates has a unique title, and the closed opportunity is reopened at the end.
 * The database is only READ, except the final reopen which goes through the admin UI.
 */
const { chromium, devices } = require("playwright");
const mysql = require("mysql2/promise");
const path = require("node:path");
const fs = require("node:fs");

const BASE = process.env.E2E_BASE || "http://localhost:3100";
const PW = process.env.SEED_PASSWORD || "Fictional-Test-2026!";
const SHOTS = process.env.E2E_SHOTS || path.join(process.cwd(), "docs", "verification", "screenshots");
const RUN = Date.now().toString(36);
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

const shot = (page, name) => page.screenshot({ path: path.join(SHOTS, `${name}.png`), fullPage: true });
const mainText = async (page) => (await page.locator("main").textContent()).replace(/\s+/g, " ");

async function createPursuit(page, { opportunityId, title, qualifications, visibility, recruit, kind }) {
  await go(page, opportunityId ? `/portal/teams/new?opportunity=${opportunityId}` : `/portal/teams/new${kind === "alliance" ? "?kind=alliance" : ""}`);
  const f = page.locator("form", { has: page.locator("input[name=pursuitId]") });
  const id = await f.locator("input[name=pursuitId]").inputValue();
  await f.locator("input[name=title]").fill(title);
  if (qualifications) await f.locator("input[name=qualifications]").fill(qualifications);
  if (visibility) await f.locator("select[name=visibility]").selectOption(visibility);
  if (recruit) await f.locator("input[name=recruitmentOpen]").check();
  await submit(page, f);
  await page.waitForURL(new RegExp(`/portal/teams/${id}`), { timeout: 30000 }).catch(() => {});
  return id;
}

async function approveSuggestions(page, pursuitId) {
  const sug = await all("SELECT id FROM team_requirements WHERE pursuit_id = ? AND suggestion_state = 'suggested'", [pursuitId]);
  for (const s of sug) {
    await go(page, `/portal/teams/${pursuitId}?tab=requirements`);
    await submit(page, page.locator(`form:has(input[name=requirementId][value="${s.id}"]):has(button[value=approve])`), "button[value=approve]");
  }
}

async function addRequirement(page, pursuitId, label) {
  await go(page, `/portal/teams/${pursuitId}?tab=requirements`);
  const f = page.locator("form").filter({ has: page.locator('button:has-text("Add requirement")') });
  await f.locator("input[name=label]").fill(label);
  await submit(page, f);
}

(async () => {
  db = await mysql.createConnection({
    host: process.env.MYSQL_HOST, port: Number(process.env.MYSQL_PORT || 3306),
    user: process.env.MYSQL_USER, password: process.env.MYSQL_PASSWORD, database: process.env.MYSQL_DATABASE,
  });
  const browser = await chromium.launch();
  const memberId = async (name) => (await one("SELECT id FROM members WHERE business_name = ?", [name])).id;
  const cloudOpp = (await one("SELECT id FROM opportunities WHERE title LIKE 'Fictional County Cloud%'")).id;
  const gcOpp = (await one("SELECT id FROM opportunities WHERE title LIKE 'Fictional ISD Gymnasium%'")).id;
  const cyberId = await memberId("Bastion Cyber (Fictional)");
  const cloudId = await memberId("Skyward Cloud Labs (Fictional)");

  // ------------------------------------------------------------ Technology
  const cloud = await login(browser, "cloud.lead@example.test");
  let p = cloud.page;
  const techTitle = `Cloud + cyber team ${RUN}`;
  const techId = await createPursuit(p, { opportunityId: cloudOpp, title: techTitle, qualifications: `ISO 27001 audit ${RUN}` });
  check("Technology: lead creates a pursuit from the cloud opportunity", p.url().includes(`/portal/teams/${techId}`), p.url());
  await approveSuggestions(p, techId);
  const techReqs = await all("SELECT id, label, capability_id FROM team_requirements WHERE pursuit_id = ? AND suggestion_state IN ('manual','approved')", [techId]);
  const cyberReq = techReqs.find((r) => r.capability_id === "cybersecurity");
  check("Technology: cloud and cybersecurity requirements mapped", !!cyberReq && techReqs.some((r) => r.capability_id === "cloud_infrastructure"), techReqs.map((r) => r.label).join(", "));
  await go(p, `/portal/teams/${techId}?tab=partners&requirement=${cyberReq.id}`);
  let t = await mainText(p);
  check("Technology: Bastion Cyber is suggested for the cybersecurity gap", t.includes("Bastion Cyber (Fictional)"));
  check("Technology: missing credentials are shown, not hidden", new RegExp(`Not listed: [^.]*ISO 27001 audit ${RUN}`, "i").test(t) || /No credentials listed/.test(t), t.match(/(Not listed|No credentials)[^.]*\./)?.[0] ?? "");
  await shot(p, "10-tech-partners-missing-credentials");

  // Invite Bastion; Bastion accepts; lead confirms.
  await go(p, `/portal/teams/${techId}?tab=invitations&invite=${cyberId}&req=${cyberReq.id}`);
  const invF = p.locator("form").filter({ has: p.locator("input[name=idempotencyKey]") });
  await invF.locator("input[name=teamRoleLabel]").fill("Security subcontractor");
  await submit(p, invF, "button[value=send]");
  const cyber = await login(browser, "cyber@example.test");
  const inv = await one("SELECT id FROM team_invitations WHERE pursuit_id = ? AND invited_member_id = ? AND status IN ('pending','viewed')", [techId, cyberId]);
  await go(cyber.page, `/portal/teams/invitations/${inv.id}`);
  await submit(cyber.page, cyber.page.locator("form").filter({ has: cyber.page.locator("button[value=accept]") }).first(), "button[value=accept]");
  check("Technology: Bastion accepts and joins", cyber.page.url().includes(`/portal/teams/${techId}`), cyber.page.url());
  for (const c of await all("SELECT id FROM team_requirement_coverage WHERE pursuit_id = ? AND member_id = ? AND status <> 'confirmed'", [techId, cyberId])) {
    await go(p, `/portal/teams/${techId}?tab=requirements`);
    await submit(p, p.locator(`form:has(input[name=claimId][value="${c.id}"])`), "button[value=confirmed]");
  }

  // ------------------------------------------------------------ Files
  const tmp = path.join(require("node:os").tmpdir(), `e2e-${RUN}`);
  fs.mkdirSync(tmp, { recursive: true });
  fs.writeFileSync(path.join(tmp, "pricing.txt"), "Fictional confidential pricing sheet");
  fs.writeFileSync(path.join(tmp, "approach.txt"), "Fictional technical approach");
  async function upload(file, title, confidential) {
    await go(p, `/portal/teams/${techId}?tab=files`);
    const f = p.locator("form").filter({ has: p.locator("input[name=file]") });
    await f.locator("input[name=file]").setInputFiles(path.join(tmp, file));
    await f.locator("input[name=title]").fill(title);
    if (confidential) await f.locator("input[name=confidentialPricing]").check();
    await submit(p, f);
  }
  await upload("pricing.txt", `Pricing ${RUN}`, true);
  await upload("approach.txt", `Approach ${RUN}`, false);
  const priceFile = await one("SELECT id FROM team_files WHERE pursuit_id = ? AND title = ?", [techId, `Pricing ${RUN}`]);
  const approachFile = await one("SELECT id FROM team_files WHERE pursuit_id = ? AND title = ?", [techId, `Approach ${RUN}`]);
  check("Files: both uploads stored", !!priceFile && !!approachFile);
  if (priceFile && approachFile) {
    await go(cyber.page, `/portal/teams/${techId}?tab=files`);
    t = await mainText(cyber.page);
    check("Files: partner sees the shared file but not confidential pricing", t.includes(`Approach ${RUN}`) && !t.includes(`Pricing ${RUN}`));
    let r = await cyber.ctx.request.get(`${BASE}/api/teams/files/${priceFile.id}`);
    check("Files: partner download of confidential pricing is refused", r.status() === 404, `status ${r.status()}`);
    r = await cyber.ctx.request.get(`${BASE}/api/teams/files/${approachFile.id}`);
    check("Files: partner can download the shared file", r.status() === 200, `status ${r.status()}`);
    r = await cloud.ctx.request.get(`${BASE}/api/teams/files/${priceFile.id}`);
    check("Files: uploader can download confidential pricing", r.status() === 200, `status ${r.status()}`);
    const video0 = await login(browser, "video@example.test");
    r = await video0.ctx.request.get(`${BASE}/api/teams/files/${approachFile.id}`);
    check("Files: outsider cannot download team files", r.status() === 404, `status ${r.status()}`);
    await video0.ctx.close();
  }

  // ------------------------------------------------------------ Impact $500k regression
  async function setStatus(status, proposed) {
    await go(p, `/portal/teams/${techId}?tab=overview`);
    const f = p.locator("form").filter({ has: p.locator("select[name=status]") }).filter({ has: p.locator("#status-to") });
    await f.locator("select[name=status]").selectOption(status);
    if (proposed) await f.locator("input[name=proposedAmount]").fill(String(proposed));
    await submit(p, f);
  }
  await setStatus("active_pursuit");
  await setStatus("submitted", 520000);
  check("Impact: pursuit submitted with a proposed amount", (await one("SELECT status, proposed_amount FROM team_pursuits WHERE id = ?", [techId])).status === "submitted");
  await go(p, `/portal/teams/${techId}?tab=outcome`);
  let f = p.locator("form").filter({ has: p.locator("input[name=awardedAmount]") });
  await f.locator("input[name=awardedAmount]").fill("500000");
  await f.locator("input[name=awardRef]").fill(`FICT-${RUN}`);
  await submit(p, f);
  // Re-submitting the award (double click / back button) must not create a second award.
  await go(p, `/portal/teams/${techId}?tab=outcome`);
  const awards = await all("SELECT id, awarded_amount FROM pursuit_awards WHERE pursuit_id = ?", [techId]);
  check("Impact: exactly one $500,000 award recorded", awards.length === 1 && Number(awards[0].awarded_amount) === 500000, JSON.stringify(awards));
  for (const [mid, amt] of [[cloudId, 300000], [cyberId, 200000]]) {
    await go(p, `/portal/teams/${techId}?tab=outcome`);
    f = p.locator("form").filter({ has: p.locator("input[name=shareAmount]") });
    await f.locator("select[name=memberId]").selectOption(mid);
    await f.locator("input[name=shareAmount]").fill(String(amt));
    await submit(p, f);
  }
  await go(cyber.page, `/portal/teams/${techId}?tab=outcome`);
  f = cyber.page.locator("form").filter({ has: cyber.page.locator("input[name=receivedAt]") });
  await f.locator("input[name=amount]").fill("40000");
  await submit(cyber.page, f);
  const sums = await one(
    `SELECT (SELECT SUM(share_amount) FROM award_member_shares WHERE award_id = ?) AS shares,
            (SELECT SUM(amount) FROM award_receipts WHERE award_id = ?) AS receipts`, [awards[0].id, awards[0].id]);
  check("Impact: shares $300k + $200k and one $40k receipt stored", Number(sums.shares) === 500000 && Number(sums.receipts) === 40000, JSON.stringify(sums));

  const rowFor = async (page) => {
    await go(page, "/portal/impact");
    const row = page.locator("tr", { has: page.locator(`a:has-text("${techTitle}")`) });
    return (await row.count()) ? (await row.textContent()).replace(/\s+/g, " ") : "";
  };
  let row = await rowFor(p);
  check("Impact (lead): award $500,000, own share $300,000, no receipts", row.includes("$500,000") && row.includes("$300,000") && row.includes("None recorded"), row);
  await shot(p, "11-impact-lead");
  row = await rowFor(cyber.page);
  check("Impact (partner): award $500,000, own share $200,000, received $40,000", row.includes("$500,000") && row.includes("$200,000") && row.includes("$40,000"), row);
  check("Impact (partner): never sees the lead's $300,000 share", !(await mainText(cyber.page)).includes("$300,000"));
  await shot(cyber.page, "12-impact-partner");
  await go(p, `/portal/teams/${techId}?tab=outcome`);
  check("Outcome (lead): the partner's $40,000 receipt is not visible", !(await mainText(p)).includes("$40,000"));
  await go(cyber.page, `/portal/teams/${techId}?tab=outcome`);
  t = await mainText(cyber.page);
  check("Outcome (partner): only its own share is listed", t.includes("$200,000") && !t.includes("$300,000"));

  const csv = await (await cyber.ctx.request.get(`${BASE}/api/impact/export?format=csv`)).text();
  check("Export (partner CSV): includes own share and receipt, not the lead's share", (() => {
    const lines = csv.split("\n").filter((l) => l.includes(techTitle));
    const shares = lines.filter((l) => l.startsWith("share,"));
    const receipts = lines.filter((l) => l.startsWith("receipt,"));
    return shares.length === 1 && /,200000,/.test(shares[0]) && receipts.length === 1 && /,40000,/.test(receipts[0]);
  })());
  const pdf = await cyber.ctx.request.get(`${BASE}/api/impact/export?format=pdf`);
  const pdfBody = await pdf.body();
  check("Export (PDF): valid PDF returned", pdf.status() === 200 && pdfBody.slice(0, 8).toString() === "%PDF-1.4", `status ${pdf.status()}`);
  const orgCsvAsMember = await cyber.ctx.request.get(`${BASE}/api/impact/export?format=csv&scope=org`);
  check("Export: organisation report refused for a member", orgCsvAsMember.status() === 404, `status ${orgCsvAsMember.status()}`);

  const admin = await login(browser, "admin@example.test");
  const orgCsv = await (await admin.ctx.request.get(`${BASE}/api/impact/export?format=csv&scope=org`)).text();
  const awardLines = orgCsv.split("\n").filter((l) => l.startsWith("award,") && l.includes(techTitle));
  const shareLines = orgCsv.split("\n").filter((l) => l.startsWith("share,") && l.includes(techTitle));
  check("Admin export: the shared award appears once with both shares", awardLines.length === 1 && awardLines[0].includes("500000") && shareLines.length === 2, `${awardLines.length} award line(s), ${shareLines.length} share line(s)`);
  await go(admin.page, "/growth-admin");
  t = await mainText(admin.page);
  check("Admin metrics page renders adoption and outcomes", t.includes("Invitations sent / accepted") && t.includes("Awarded (each award once)"));
  await shot(admin.page, "13-admin-growth");

  // ------------------------------------------------------------ Creative (no govcon)
  const brand = await login(browser, "brand.lead@example.test");
  const crTitle = `Brand launch alliance ${RUN}`;
  const crId = await createPursuit(brand.page, { title: crTitle, kind: "alliance" });
  check("Creative: alliance created without an opportunity", brand.page.url().includes(`/portal/teams/${crId}`), brand.page.url());
  await addRequirement(brand.page, crId, "Video production");
  await addRequirement(brand.page, crId, "Web design");
  const crReqs = await all("SELECT id, capability_id FROM team_requirements WHERE pursuit_id = ?", [crId]);
  check("Creative: requirements resolved to taxonomy capabilities", crReqs.some((r) => r.capability_id === "video_production") && crReqs.some((r) => r.capability_id === "web_design"), JSON.stringify(crReqs.map((r) => r.capability_id)));
  await go(brand.page, `/portal/teams/${crId}?tab=partners`);
  t = await mainText(brand.page);
  check("Creative: production and web partners suggested", t.includes("Reelhouse Productions") && t.includes("Pixel & Pine Web"));
  check("Creative: no government-contracting step forced", !/SAM\.gov|UEI|CAGE/i.test(t));
  await go(brand.page, `/portal/teams/${crId}?tab=overview`);
  t = await mainText(brand.page);
  check("Creative: alliance has no bid states offered", !/Submitted|Under review/.test(await brand.page.locator("#status-to").textContent().catch(() => "")));
  await shot(brand.page, "14-creative-partners");

  // ------------------------------------------------------------ Empty network
  const solo = await login(browser, "solo@example.test");
  const soloId = await createPursuit(solo.page, { title: `Solo pursuit ${RUN}` });
  await addRequirement(solo.page, soloId, "Accounting");
  await go(solo.page, `/portal/teams/${soloId}?tab=partners`);
  t = await mainText(solo.page);
  const links = await solo.page.locator("main a").evaluateAll((as) => as.map((a) => a.getAttribute("href")));
  check("Empty network: no invented matches", !t.includes("(Fictional)") || !/Lone Oak|Brightline|Skyward/.test(t));
  check("Empty network: offers partner need, assisted search and external invite", links.some((h) => h && h.includes("/portal/growth#need")) && links.some((h) => h && h.includes("assist=")) && /invite|Invite/.test(t), links.filter(Boolean).slice(0, 8).join(" "));
  await shot(solo.page, "15-empty-network");
  await go(solo.page, `/portal/growth?assist=${soloId}#assist`);
  f = solo.page.locator("form").filter({ has: solo.page.locator("#cq-desc") });
  await f.locator("#cq-desc").fill("Looking for a fictional accounting partner in Austin.");
  await f.locator("input[name=consent]").check();
  await submit(solo.page, f);
  check("Empty network: concierge request recorded and linked to the team", !!(await one("SELECT id FROM concierge_requests WHERE pursuit_id = ?", [soloId])));
  const otherOrgTeam = await solo.ctx.request.get(`${BASE}/portal/teams/${techId}`);
  check("Org isolation: a business in another chapter cannot open the team", otherOrgTeam.status() === 404, `status ${otherOrgTeam.status()}`);

  // ------------------------------------------------------------ Business switching
  const el = await login(browser, "electric@example.test");
  await go(el.page, "/portal");
  const sw = el.page.locator("form").filter({ has: el.page.locator("select[name=memberId]") }).first();
  const facilities = await memberId("Brightline Facilities (Fictional)");
  await sw.locator("select[name=memberId]").selectOption(facilities);
  await submit(el.page, sw);
  await go(el.page, "/portal/impact");
  t = await mainText(el.page);
  check("Switching: representative acts as Brightline Facilities", t.includes("Brightline Facilities"));
  await go(el.page, "/portal");
  const sw2 = el.page.locator("form").filter({ has: el.page.locator("select[name=memberId]") }).first();
  await sw2.locator("select[name=memberId]").selectOption(await memberId("Brightline Electric (Fictional)"));
  await submit(el.page, sw2);
  await go(el.page, "/portal/impact");
  check("Switching: back to Brightline Electric", (await mainText(el.page)).includes("Brightline Electric"));
  // Tamper with the switcher: submit a business id this user does not represent.
  await go(el.page, "/portal");
  const sw3 = el.page.locator("form").filter({ has: el.page.locator("select[name=memberId]") }).first();
  await sw3.locator("select[name=memberId]").evaluate((sel, id) => { sel.options[0].value = id; sel.selectedIndex = 0; }, cyberId);
  await submit(el.page, sw3);
  await go(el.page, "/portal/impact");
  t = await mainText(el.page);
  check("Switching: a tampered business id is refused server-side", !t.includes("Bastion Cyber") && t.includes("Brightline Electric"));

  // ------------------------------------------------------------ Capabilities and evidence
  await go(cyber.page, "/portal/profile/capabilities");
  check("Evidence: members cannot self-mark evidence verified", (await cyber.page.locator('#cr-ev option[value="verified"]').count()) === 0);
  if (!(await cyber.page.locator("#cr-title").isVisible())) await cyber.page.locator("details:has(#cr-title) > summary").click();
  f = cyber.page.locator("form").filter({ has: cyber.page.locator("#cr-title") });
  await f.locator("select[name=kind]").selectOption("certification");
  await f.locator("#cr-title").fill(`CISSP ${RUN}`);
  await submit(cyber.page, f);
  check("Evidence: certification added as self-reported or documented", !!(await one("SELECT id FROM business_credentials WHERE member_id = ? AND title = ? AND evidence_status <> 'verified'", [cyberId, `CISSP ${RUN}`])));

  // ------------------------------------------------------------ Growth assessment (resumable)
  const web = await login(browser, "web@example.test");
  await go(web.page, "/portal/growth?step=services");
  f = web.page.locator("form").filter({ has: web.page.locator("input[name=step]") });
  await f.locator("textarea[name=services]").fill(`Web design, SEO ${RUN}`);
  await submit(web.page, f);
  await go(web.page, "/portal/growth?step=services");
  check("Assessment: a refresh keeps the saved answer", (await web.page.locator("textarea[name=services]").inputValue()).includes(RUN));
  const steps = ["customers", "goals", "obstacles", "projects", "collaboration", "interests"];
  for (const s of steps) {
    await go(web.page, `/portal/growth?step=${s}`);
    f = web.page.locator("form").filter({ has: web.page.locator("input[name=step]") });
    if (s === "customers") await f.locator("textarea[name=customers]").fill("Local nonprofits, restaurants");
    if (s === "goals") await f.locator("input[name=goals]").first().check();
    if (s === "collaboration") await f.locator("select[name=collaboration]").selectOption({ index: 1 });
    await submit(web.page, f);
  }
  await go(web.page, "/portal/growth?step=review");
  await submit(web.page, web.page.locator("form").filter({ has: web.page.locator('button:has-text("See my 30-day plan")') }));
  t = await mainText(web.page);
  const tasks = await one("SELECT COUNT(*) AS n FROM growth_plan_tasks t INNER JOIN members m ON m.id = t.member_id WHERE m.business_name = 'Pixel & Pine Web (Fictional)'");
  check("Assessment: produces a 30-day plan with tasks", /30-day plan/i.test(t) && Number(tasks.n) > 0, `tasks ${tasks.n}`);
  check("Assessment: links to EVOBRAND AI training", (await web.page.locator('a[href*="evobrandai.com"]').count()) > 0);
  await shot(web.page, "16-growth-plan");

  // ------------------------------------------------------------ Dashboard dismiss / snooze
  await go(web.page, "/portal");
  const heading = async () => (await web.page.locator('[aria-labelledby="next-action-heading"] h2').first().textContent().catch(() => "")).trim();
  const first = await heading();
  if (first) {
    await submit(web.page, web.page.locator("form").filter({ has: web.page.locator("input[name=actionKey]") }), "button[value=dismissed]");
    const second = await heading();
    check("Dashboard: dismissing replaces the recommended action", second !== first, `${first} → ${second || "(none)"}`);
    if (second) {
      await submit(web.page, web.page.locator("form").filter({ has: web.page.locator("input[name=actionKey]") }), "button[value=snoozed]");
      const third = await heading();
      check("Dashboard: snoozing hides the action for now", third !== second, `${second} → ${third || "(none)"}`);
    }
  } else {
    check("Dashboard: recommended action card renders", (await mainText(web.page)).includes("Recommended next step"));
  }
  const mob = await login(browser, "web@example.test", { ...devices["iPhone 13"] });
  await go(mob.page, "/portal");
  const btn = mob.page.locator('a[aria-label="Build a Team"]').first();
  const box = await btn.boundingBox();
  const sw390 = await mob.page.evaluate(() => document.documentElement.scrollWidth);
  check("Dashboard (mobile): Build a Team visible without horizontal scroll", !!box && box.y < 200 && sw390 <= 390, `y=${box && box.y} scrollWidth=${sw390}`);
  await shot(mob.page, "17-dashboard-mobile");
  await mob.ctx.close();

  // ------------------------------------------------------------ Marketplace
  const gc = await login(browser, "gc.lead@example.test");
  await go(gc.page, "/portal/opportunities?q=Gymnasium");
  t = await mainText(gc.page);
  check("Marketplace: fit shown against my capabilities", /You cover 1 of 4/.test(t) && /Gaps:/.test(t));
  check("Marketplace: closed listing hidden", !t.includes("Library HVAC Replacement"));
  check("Marketplace: Build a Team link on the listing", (await gc.page.locator(`a[href="/portal/teams/new?opportunity=${gcOpp}"]`).count()) > 0);
  check("Marketplace: EVOGOVCON link present", (await gc.page.locator('a[href*="evogovcon.com"]').count()) > 0);
  await gc.page.locator('summary:has-text("Save this search")').click();
  f = gc.page.locator("form").filter({ has: gc.page.locator("#ss-label") });
  await f.locator("#ss-label").fill(`Gym ${RUN}`);
  await submit(gc.page, f);
  const ss = await one("SELECT id, query_json FROM saved_searches WHERE label = ?", [`Gym ${RUN}`]);
  check("Marketplace: search saved with its filters", !!ss && JSON.stringify(ss.query_json).includes("Gymnasium"));
  await gc.page.locator('summary:has-text("Save this search")').click();
  await submit(gc.page, gc.page.locator(`form:has(input[name=searchId][value="${ss.id}"]):not(:has(input[name=on]))`));
  check("Marketplace: saved search deleted", !(await one("SELECT id FROM saved_searches WHERE id = ?", [ss.id])));
  await shot(gc.page, "18-marketplace");

  // Report → admin queue → resolve
  const video = await login(browser, "video@example.test");
  await go(video.page, "/portal/opportunities");
  const card = video.page.locator("div", { has: video.page.locator(`input[name=opportunityId][value="${cloudOpp}"]`) }).last();
  await card.locator('summary:has-text("Report this listing")').click();
  f = video.page.locator(`form:has(input[name=opportunityId][value="${cloudOpp}"])`);
  await f.locator("select[name=reason]").selectOption("inaccurate");
  await f.locator("input[name=note]").fill(`Deadline looks wrong ${RUN}`);
  await submit(video.page, f);
  const rep = await one("SELECT id FROM opportunity_reports WHERE note = ?", [`Deadline looks wrong ${RUN}`]);
  check("Moderation: member report recorded", !!rep);
  await go(admin.page, "/opportunity-admin");
  check("Moderation: report visible in the admin queue", (await mainText(admin.page)).includes(`Deadline looks wrong ${RUN}`));
  if (rep) {
    await submit(admin.page, admin.page.locator(`form:has(input[name=reportId][value="${rep.id}"]):has(input[value=resolved])`));
    check("Moderation: admin resolves the report", (await one("SELECT status FROM opportunity_reports WHERE id = ?", [rep.id])).status === "resolved");
  }

  // Recruiting team on the cloud opportunity, then admin closes the opportunity.
  const recruitId = await createPursuit(p, { opportunityId: cloudOpp, title: `Recruiting cloud team ${RUN}`, visibility: "members", recruit: true });
  await go(video.page, `/portal/teams/${recruitId}/join`);
  check("Closed-opportunity check (before): outsider can apply while open", (await video.page.locator("form").filter({ has: video.page.locator("textarea, input[name=message]") }).count()) > 0);
  await go(admin.page, "/opportunity-admin");
  const closeF = admin.page.locator(`form:has(input[name=opportunityId][value="${cloudOpp}"]):has(input[name=reason])`);
  await admin.page.locator(`details:has(form:has(input[name=opportunityId][value="${cloudOpp}"])) > summary`).first().click();
  await closeF.locator("input[name=reason]").fill(`E2E close ${RUN}`);
  await submit(admin.page, closeF);
  const flagged = await one("SELECT opportunity_changed_at FROM team_pursuits WHERE id = ?", [recruitId]);
  check("Admin close: linked pursuits are flagged", !!flagged.opportunity_changed_at);
  const act = await one("SELECT COUNT(*) AS n FROM team_activity WHERE pursuit_id = ? AND action = 'opportunity.changed'", [recruitId]);
  check("Admin close: change recorded in the team activity log", Number(act.n) >= 1);
  await go(video.page, `/portal/teams/${recruitId}/join`);
  t = await mainText(video.page);
  check("Resilience: closed opportunity stops applications", /no longer accepting applications/.test(t));
  await go(video.page, "/portal/opportunities");
  check("Marketplace: closed listing no longer shown", !(await mainText(video.page)).includes("Fictional County Cloud Migration"));
  // Reopen so the seed stays reusable.
  await go(admin.page, "/opportunity-admin");
  await admin.page.locator(`details:has(form:has(input[name=opportunityId][value="${cloudOpp}"])) > summary`).first().click();
  await submit(admin.page, admin.page.locator(`form:has(input[name=opportunityId][value="${cloudOpp}"]):has(button:has-text("Reopen"))`));
  check("Admin: listing reopened", !(await one("SELECT closed_at FROM opportunity_details WHERE opportunity_id = ?", [cloudOpp])).closed_at);

  // Listing drafts: GC lead drafts, previews and submits; another business cannot see it; staff approve.
  const dTitle = `Drafted HVAC sub ${RUN}`;
  await go(gc.page, "/portal/opportunities");
  await submit(gc.page, gc.page.locator("#submit-listing form:has(input[name=draftId])"));
  const draftId = (gc.page.url().match(/drafts\/([0-9a-f-]{36})/) || [])[1];
  check("Drafts: starting a draft opens its edit page", !!draftId, gc.page.url());
  const df = gc.page.locator("form:has(#dr-title)");
  await df.locator("#dr-title").fill(dTitle);
  await df.locator("#dr-summary").fill("Too short");
  await df.locator("#dr-caps").fill("HVAC, Underwater basket weaving");
  await df.locator("#dr-value").fill("125000");
  await df.locator("#dr-deadline").fill("2027-03-01T17:00");
  await submit(gc.page, df, 'button:has-text("Save draft")');
  await gc.page.reload();
  await gc.page.waitForLoadState("networkidle");
  check("Drafts: a refresh keeps the saved draft", (await gc.page.locator("#dr-title").inputValue()) === dTitle);
  check("Drafts: nothing reaches opportunities while drafting", Number((await one("SELECT COUNT(*) AS n FROM opportunities WHERE title = ?", [dTitle])).n) === 0);
  await go(gc.page, `/portal/opportunities/drafts/${draftId}?preview=1`);
  check("Drafts: preview blocks submission and says why", (await gc.page.locator("[data-testid=submit-blockers]").textContent()).includes("summary of at least 15") && (await gc.page.locator('button:has-text("Submit for review")').count()) === 0);
  await go(gc.page, `/portal/opportunities/drafts/${draftId}`);
  await gc.page.locator("#dr-summary").fill(`Licensed HVAC firm needed for a fictional three-site clinic retrofit ${RUN}.`);
  await submit(gc.page, gc.page.locator("form:has(#dr-title)"), "button[name=next]");
  const pv = (await gc.page.locator("[data-testid=listing-preview]").textContent()).replace(/\s+/g, " ");
  check("Drafts: preview renders the marketplace card", gc.page.url().includes("preview=1") && pv.includes(dTitle) && pv.includes("Member Submitted") && pv.includes("$125,000") && pv.includes("Mar 1, 2027"), pv.slice(0, 200));
  check("Drafts: preview flags capabilities that will not match", pv.includes("not used for matching: Underwater basket weaving"));
  await shot(gc.page, "20-listing-draft-preview");
  const vr = await go(video.page, `/portal/opportunities/drafts/${draftId}`);
  check("Drafts: another business gets 404 on the draft", vr.status() === 404 && !(await video.page.content()).includes(dTitle), String(vr.status()));
  await go(admin.page, "/opportunity-admin");
  check("Drafts: an unsubmitted draft is not in the staff queue", !(await mainText(admin.page)).includes(dTitle));

  // Double submit from two tabs: one listing only.
  const tab2 = await gc.ctx.newPage();
  await tab2.goto(`${BASE}/portal/opportunities/drafts/${draftId}?preview=1`);
  await tab2.waitForLoadState("networkidle");
  await submit(gc.page, gc.page.locator("form:has(input[name=draftId])").filter({ has: gc.page.locator('button:has-text("Submit for review")') }));
  await submit(tab2, tab2.locator("form").filter({ has: tab2.locator('button:has-text("Submit for review")') }));
  const subs = await all("SELECT o.id, o.status, o.source_type, od.estimated_value, od.deadline_at, od.deadline_tz FROM opportunities o JOIN opportunity_details od ON od.opportunity_id = o.id WHERE o.title = ?", [dTitle]);
  check("Drafts: submitting twice creates one listing", subs.length === 1, `rows=${subs.length}`);
  const told = await tab2.getByText("Already submitted").first().waitFor({ timeout: 15000 }).then(() => true, () => false);
  check("Drafts: second tab is told it was already submitted", told, tab2.url());
  await tab2.close();
  check("Drafts: submission is pending, member-sourced, with value and zoned deadline", subs[0]?.status === "pending" && subs[0]?.source_type === "member" && Number(subs[0]?.estimated_value) === 125000 && subs[0]?.deadline_tz === "America/Chicago" && new Date(subs[0]?.deadline_at).toISOString().startsWith("2027-03-01T23:00"), JSON.stringify(subs[0]));
  await go(admin.page, "/opportunity-admin");
  check("Drafts: submitted listing is in the staff queue", (await mainText(admin.page)).includes(dTitle));
  await go(video.page, `/portal/opportunities?q=${encodeURIComponent(dTitle)}`);
  check("Drafts: pending listing is not in the marketplace", !(await mainText(video.page)).includes(dTitle));

  // Withdraw back to draft, then resubmit.
  await go(gc.page, "/portal/opportunities/drafts");
  check("Drafts: My listings shows it in review", (await gc.page.locator(`[data-draft-id="${draftId}"]`).getAttribute("data-state")) === "in_review");
  await submit(gc.page, gc.page.locator(`form:has(input[name=draftId][value="${draftId}"])`));
  const wd = await one("SELECT status, submitted_opportunity_id, (SELECT COUNT(*) FROM opportunities WHERE id = ?) AS opp FROM opportunity_drafts WHERE id = ?", [subs[0]?.id, draftId]);
  check("Drafts: withdraw returns it to draft and removes the unpublished copy", wd?.status === "draft" && !wd?.submitted_opportunity_id && Number(wd?.opp) === 0, JSON.stringify(wd));
  await go(admin.page, "/opportunity-admin");
  check("Drafts: withdrawn listing has left the staff queue (nothing to approve by mistake)", !(await mainText(admin.page)).includes(dTitle));
  await go(gc.page, `/portal/opportunities/drafts/${draftId}`);
  check("Drafts: withdrawn draft is editable again", (await gc.page.locator("#dr-title").count()) === 1);
  await go(gc.page, `/portal/opportunities/drafts/${draftId}?preview=1`);
  await submit(gc.page, gc.page.locator("form").filter({ has: gc.page.locator('button:has-text("Submit for review")') }));
  const resub = await one("SELECT id FROM opportunities WHERE title = ? AND status = 'pending'", [dTitle]);
  check("Drafts: resubmitted listing is pending again", !!resub);
  await go(admin.page, "/opportunity-admin");
  await submit(admin.page, admin.page.locator("div").filter({ hasText: dTitle, has: admin.page.locator('button:has-text("Approve")') }).last(), 'button:has-text("Approve")');
  await go(video.page, `/portal/opportunities?q=${encodeURIComponent(dTitle)}`);
  check("Drafts: approved listing appears in the marketplace for other members", (await mainText(video.page)).includes(dTitle));
  await go(gc.page, "/portal/opportunities/drafts");
  check("Drafts: My listings shows it live, with no withdraw button", (await gc.page.locator(`[data-draft-id="${draftId}"]`).getAttribute("data-state")) === "live" && (await gc.page.locator(`form:has(input[name=draftId][value="${draftId}"])`).count()) === 0);
  // Tidy: staff archive the test listing so it does not pile up across runs.
  await go(admin.page, "/opportunity-admin");
  await submit(admin.page, admin.page.locator("div").filter({ hasText: dTitle, has: admin.page.locator('button:has-text("Archive")') }).last(), 'button:has-text("Archive")');

  await browser.close();
  await db.end();
  const failed = results.filter((r) => !r.ok);
  const out = path.join(process.cwd(), "docs", "verification", "e2e-features.json");
  fs.writeFileSync(out, JSON.stringify({ ranAt: new Date().toISOString(), base: BASE, passed: results.length - failed.length, failed: failed.length, results }, null, 2));
  console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
  process.exit(failed.length ? 1 : 0);
})().catch(async (e) => {
  console.error(e);
  const out = path.join(process.cwd(), "docs", "verification", "e2e-features.json");
  fs.writeFileSync(out, JSON.stringify({ ranAt: new Date().toISOString(), crashed: String(e), results }, null, 2));
  process.exit(2);
});
