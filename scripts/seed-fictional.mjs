#!/usr/bin/env node
/**
 * Seeds FICTIONAL test businesses for the Build a Team acceptance scenarios.
 *
 * Safety: refuses to run unless the target is a local host AND the database
 * name ends in _dev or _test (override only with EVO_ALLOW_SEED=1, never in
 * production). All emails use the reserved example.test domain, which cannot
 * receive mail. Re-running is safe: rows are keyed by fixed ids and upserted.
 *
 *   node --env-file=.env.local scripts/seed-fictional.mjs
 *
 * Every test account uses the password in SEED_PASSWORD (default below).
 */
import crypto from "node:crypto";
import mysql from "mysql2/promise";

const host = process.env.MYSQL_HOST || "127.0.0.1";
const database = process.env.MYSQL_DATABASE || "";
const local = ["127.0.0.1", "localhost", "::1"].includes(host);
if (!(local && /_(dev|test)$/.test(database)) && process.env.EVO_ALLOW_SEED !== "1") {
  console.error(`Refusing to seed ${host}/${database}: only local *_dev or *_test databases are allowed.`);
  process.exit(1);
}
const PASSWORD = process.env.SEED_PASSWORD || "Fictional-Test-2026!";

function hash(pw) {
  const salt = crypto.randomBytes(16).toString("hex");
  return `${salt}:${crypto.scryptSync(pw, salt, 64).toString("hex")}`;
}
// Deterministic ids so the seed is idempotent and tests can reference rows.
const uid = (name) => {
  const h = crypto.createHash("sha256").update(`evo-seed:${name}`).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
};

const ORG_A = "00000000-0000-4000-8000-000000000001"; // existing chapter
const ORG_B = uid("org:b");

const day = 86_400_000;
const iso = (d) => new Date(d).toISOString().slice(0, 10);
const now = Date.now();

/** Fictional businesses. caps = taxonomy ids. */
const BUSINESSES = [
  // Construction scenario
  { key: "lead_gc", name: "Lone Oak Builders (Fictional)", user: "gc.lead", org: ORG_A, category: "Construction", caps: ["general_contracting", "project_management"], areas: ["Dallas-Fort Worth"], lead: 1,
    creds: [{ kind: "license", title: "Texas General Contractor Registration", cap: "general_contracting", ev: "documented", exp: now + 400 * day }] },
  { key: "electric", name: "Brightline Electric (Fictional)", user: "electric", org: ORG_A, category: "Construction", caps: ["electrical"], areas: ["Dallas-Fort Worth"], availability: "available_now",
    creds: [{ kind: "license", title: "TDLR Master Electrician License", cap: "electrical", ev: "documented", exp: now + 300 * day }, { kind: "insurance", title: "General liability $2M", ev: "self_reported", exp: now + 200 * day }] },
  { key: "electric2", name: "Prairie Electric Services (Fictional)", user: "electric2", org: ORG_A, category: "Construction", caps: ["electrical"], areas: ["Dallas-Fort Worth"], availability: "limited",
    creds: [{ kind: "license", title: "TDLR Master Electrician License", cap: "electrical", ev: "documented", exp: now - 30 * day }] },
  { key: "plumbing", name: "Cedar Plumbing Co (Fictional)", user: "plumbing", org: ORG_A, category: "Construction", caps: ["plumbing"], areas: ["Dallas-Fort Worth"], availability: "available_now",
    creds: [{ kind: "license", title: "Texas Master Plumber License", cap: "plumbing", ev: "documented", exp: now + 500 * day }] },
  { key: "hvac", name: "Northwind HVAC (Fictional)", user: "hvac", org: ORG_A, category: "Construction", caps: ["hvac"], areas: ["Fort Worth"], availability: "available_now",
    creds: [{ kind: "license", title: "TDLR ACR Contractor License", cap: "hvac", ev: "self_reported", exp: now + 250 * day }] },
  // Technology scenario
  { key: "cloud", name: "Skyward Cloud Labs (Fictional)", user: "cloud.lead", org: ORG_A, category: "Technology", caps: ["cloud_infrastructure", "software_development"], areas: ["Dallas-Fort Worth"], remote: 1, lead: 1,
    creds: [{ kind: "certification", title: "AWS Solutions Architect – Professional", cap: "cloud_infrastructure", ev: "documented", exp: now + 600 * day }] },
  { key: "cyber", name: "Bastion Cyber (Fictional)", user: "cyber", org: ORG_A, category: "Technology", caps: ["cybersecurity"], areas: ["Dallas-Fort Worth"], remote: 1, availability: "available_now", creds: [] },
  // Creative scenario (no government contracting)
  { key: "brand", name: "Mosaic Brand Studio (Fictional)", user: "brand.lead", org: ORG_A, category: "Creative", caps: ["branding", "copywriting"], areas: ["Dallas-Fort Worth"], lead: 1, creds: [] },
  { key: "video", name: "Reelhouse Productions (Fictional)", user: "video", org: ORG_A, category: "Creative", caps: ["video_production", "event_production"], areas: ["Dallas-Fort Worth"], availability: "available_now",
    creds: [{ kind: "past_project", title: "Brand film for a regional nonprofit (fictional)", cap: "video_production", ev: "self_reported" }] },
  { key: "web", name: "Pixel & Pine Web (Fictional)", user: "web", org: ORG_A, category: "Creative", caps: ["web_design", "digital_marketing"], areas: ["Dallas-Fort Worth"], remote: 1, availability: "limited", creds: [] },
  // Privacy: private profile must never appear in discovery.
  { key: "private", name: "Quiet Harbor Electric (Fictional, private)", user: "private", org: ORG_A, category: "Construction", caps: ["electrical"], areas: ["Dallas-Fort Worth"], visibility: "private", creds: [] },
  // Empty network: a separate chapter with a single business.
  { key: "solo", name: "Solo Signal Consulting (Fictional)", user: "solo", org: ORG_B, category: "Professional services", caps: ["management_consulting"], areas: ["Austin"], creds: [] },
  // Second business for the multi-business representative (switching test).
  { key: "electric_holdco", name: "Brightline Facilities (Fictional)", user: null, org: ORG_A, category: "Construction", caps: ["janitorial"], areas: ["Dallas-Fort Worth"], creds: [] },
];

const conn = await mysql.createConnection({
  host,
  port: Number(process.env.MYSQL_PORT || 3306),
  user: process.env.MYSQL_USER,
  password: process.env.MYSQL_PASSWORD,
  database,
});
const q = (sql, params = []) => conn.execute(sql, params);

await q(
  `INSERT INTO organizations (id, name, slug) VALUES (?, 'EVOALLIANCE Test Chapter B (Fictional)', 'test-chapter-b')
   ON DUPLICATE KEY UPDATE name = VALUES(name)`,
  [ORG_B]
).catch(async () => {
  // organizations may require more columns in some schemas
  await q("INSERT IGNORE INTO organizations (id, name, slug) VALUES (?, 'EVOALLIANCE Test Chapter B (Fictional)', 'test-chapter-b')", [ORG_B]);
});

const pwHash = hash(PASSWORD);
const accounts = [];
for (const b of BUSINESSES) {
  const memberId = uid(`member:${b.key}`);
  let userId = null;
  if (b.user) {
    userId = uid(`user:${b.user}`);
    const email = `${b.user}@example.test`;
    await q(
      `INSERT INTO users (id, email, password_hash, full_name, role) VALUES (?, ?, ?, ?, 'user')
       ON DUPLICATE KEY UPDATE password_hash = VALUES(password_hash), full_name = VALUES(full_name)`,
      [userId, email, pwHash, `${b.name.replace(/ \(Fictional.*\)/, "")} Rep`]
    );
    accounts.push({ email, business: b.name });
  }
  await q(
    `INSERT INTO members (id, org_id, user_id, business_name, contact_name, email, category, market_region, status, member_since)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'active', ?)
     ON DUPLICATE KEY UPDATE business_name = VALUES(business_name), status = 'active', user_id = VALUES(user_id)`,
    [memberId, b.org, userId, b.name, "Test Contact", b.user ? `${b.user}@example.test` : `${b.key}@example.test`, b.category, b.areas[0], iso(now - 200 * day)]
  );
  await q(
    `INSERT INTO business_profiles (member_id, org_id, headline, industry, service_areas_json, core_capabilities_json, visibility_level, open_to_introductions, govcon_experience)
     VALUES (?, ?, ?, ?, ?, '[]', ?, 1, ?)
     ON DUPLICATE KEY UPDATE service_areas_json = VALUES(service_areas_json), visibility_level = VALUES(visibility_level)`,
    [memberId, b.org, `${b.name} — fictional test business`, b.category, JSON.stringify(b.areas), b.visibility ?? "members_only", b.category === "Creative" ? "none" : "exploring"]
  );
  await q(
    `INSERT INTO business_profile_extras (member_id, org_id, remote_available, locations_json, availability, willing_to_lead, willing_to_join)
     VALUES (?, ?, ?, ?, ?, ?, 1)
     ON DUPLICATE KEY UPDATE availability = VALUES(availability), remote_available = VALUES(remote_available)`,
    [memberId, b.org, b.remote ?? 0, JSON.stringify(b.areas), b.availability ?? "unknown", b.lead ?? 0]
  );
  await q("DELETE FROM business_capabilities WHERE member_id = ?", [memberId]);
  for (const c of b.caps) {
    await q("INSERT INTO business_capabilities (id, org_id, member_id, capability_id) VALUES (?, ?, ?, ?)", [uid(`cap:${b.key}:${c}`), b.org, memberId, c]);
  }
  await q("DELETE FROM business_credentials WHERE member_id = ?", [memberId]);
  for (const [i, c] of b.creds.entries()) {
    await q(
      `INSERT INTO business_credentials (id, org_id, member_id, kind, title, capability_id, expires_at, evidence_status, visibility)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'members')`,
      [uid(`cred:${b.key}:${i}`), b.org, memberId, c.kind, c.title, c.cap ?? null, c.exp ? iso(c.exp) : null, c.ev]
    );
  }
  if (userId) {
    await q(
      `INSERT INTO business_representatives (id, org_id, member_id, user_id, full_name, email, rep_role)
       VALUES (?, ?, ?, ?, 'Test Rep', ?, 'primary') ON DUPLICATE KEY UPDATE user_id = VALUES(user_id)`,
      [uid(`rep:${b.key}`), b.org, memberId, userId, `${b.user}@example.test`]
    );
  }
}

// Multi-business representative: the electrician's user also represents Brightline Facilities.
await q(
  `INSERT INTO business_representatives (id, org_id, member_id, user_id, full_name, email, rep_role)
   VALUES (?, ?, ?, ?, 'Test Rep', 'electric@example.test', 'representative') ON DUPLICATE KEY UPDATE user_id = VALUES(user_id)`,
  [uid("rep:electric_holdco"), ORG_A, uid("member:electric_holdco"), uid("user:electric")]
);

// Chapter administrator (staff) account.
const adminId = uid("user:admin");
await q(
  `INSERT INTO users (id, email, password_hash, full_name, role) VALUES (?, 'admin@example.test', ?, 'Test Chapter Admin', 'user')
   ON DUPLICATE KEY UPDATE password_hash = VALUES(password_hash)`,
  [adminId, pwHash]
);
await q("INSERT IGNORE INTO org_members (id, org_id, user_id, role) VALUES (?, ?, ?, 'admin')", [uid("orgm:admin"), ORG_A, adminId]);
accounts.push({ email: "admin@example.test", business: "(chapter administrator)" });

// Opportunities: an open $2.5M construction bid and a closed one.
const OPPS = [
  { key: "gc", title: "Fictional ISD Gymnasium Renovation — General Contractor", category: "gov_contract", caps: ["General contracting", "Electrical", "Plumbing", "HVAC"],
    value: 2500000, deadline: now + 21 * day, status: "approved", closed: null, summary: "Fictional $2.5M renovation requiring a GC with licensed electrical, plumbing and HVAC partners." },
  { key: "cloud", title: "Fictional County Cloud Migration and Security Assessment", category: "rfp", caps: ["Cloud infrastructure", "Cybersecurity"],
    value: 850000, deadline: now + 30 * day, status: "approved", closed: null, summary: "Fictional cloud migration requiring documented cybersecurity credentials." },
  { key: "closed", title: "Fictional Library HVAC Replacement (closed)", category: "gov_contract", caps: ["HVAC"],
    value: 400000, deadline: now - 3 * day, status: "approved", closed: now - 3 * day, summary: "Closed fictional opportunity: applications must be refused." },
];
for (const o of OPPS) {
  const id = uid(`opp:${o.key}`);
  await q(
    `INSERT INTO opportunities (id, org_id, source_type, category, title, summary, capabilities_needed_json, location, estimated_value_band, status, expires_at)
     VALUES (?, ?, 'alliance', ?, ?, ?, ?, 'Dallas-Fort Worth', ?, ?, ?)
     ON DUPLICATE KEY UPDATE title = VALUES(title), status = VALUES(status), expires_at = VALUES(expires_at)`,
    [id, ORG_A, o.category, o.title, o.summary, JSON.stringify(o.caps), `$${(o.value / 1e6).toFixed(2)}M`, o.status, new Date(o.deadline)]
  );
  await q(
    `INSERT INTO opportunity_details (opportunity_id, org_id, issuer, estimated_value, currency, deadline_at, deadline_tz, teaming_policy, listing_kind, closed_at, closed_reason, source_checked_at)
     VALUES (?, ?, 'Fictional Public Agency', ?, 'USD', ?, 'America/Chicago', 'open', 'open', ?, ?, NOW())
     ON DUPLICATE KEY UPDATE closed_at = VALUES(closed_at), deadline_at = VALUES(deadline_at)`,
    [id, ORG_A, o.value, new Date(o.deadline), o.closed ? new Date(o.closed) : null, o.closed ? "Deadline passed" : null]
  );
}

await conn.end();
console.log(`Seeded ${BUSINESSES.length} fictional businesses in ${database}. Accounts (password from SEED_PASSWORD or the script default):`);
for (const a of accounts) console.log(`  ${a.email.padEnd(28)} ${a.business}`);
