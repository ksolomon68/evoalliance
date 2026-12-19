"use server";

import crypto from "crypto";
import { requireMember, type CurrentMember } from "@/lib/auth/session";
import { execute, queryOne } from "@/lib/db/mysql";
import { logAuditEvent } from "@/lib/security/audit";
import { loadTaxonomy } from "@/lib/teams/data";
import { customCapabilityId, resolveCapability } from "@/lib/services/capabilities";
import { UserError, runAndReturn, str, optStr, optMoney, currencyOf } from "@/lib/teams/action-helpers";

const BACK = "/portal/profile/capabilities";

async function actingMember(): Promise<CurrentMember> {
  const m = await requireMember();
  if (!m.canActForBusiness) throw new UserError("Billing-only representatives cannot edit the business profile.");
  return m;
}

const lines = (s: string | null) =>
  (s ?? "").split(/[\n,]/).map((x) => x.trim()).filter(Boolean).slice(0, 30);

/** Capabilities: taxonomy checkboxes plus free-text entries mapped or stored as custom. */
export async function saveCapabilities(formData: FormData) {
  await runAndReturn(BACK, async () => {
    const m = await actingMember();
    const taxonomy = await loadTaxonomy();
    const chosen = new Set(formData.getAll("capabilityIds").map(String).filter((id) => taxonomy.some((t) => t.id === id && !t.isCustom)));
    const unmatched: string[] = [];
    for (const raw of lines(optStr(formData, "customCapabilities", 2000))) {
      const hit = resolveCapability(raw, taxonomy);
      if (hit) {
        chosen.add(hit.id);
      } else {
        const cid = customCapabilityId(raw);
        await execute(
          `INSERT IGNORE INTO capability_taxonomy (id, label, sector, synonyms_json, is_custom, created_by_member_id)
           VALUES (?, ?, 'other', JSON_ARRAY(), 1, ?)`,
          [cid, raw.slice(0, 160), m.id]
        );
        chosen.add(cid);
        unmatched.push(raw);
      }
    }
    // Keep existing custom capabilities that the member did not remove.
    for (const id of formData.getAll("keepCustom").map(String)) chosen.add(id);
    await execute("DELETE FROM business_capabilities WHERE member_id = ?", [m.id]);
    for (const id of chosen) {
      await execute(
        "INSERT INTO business_capabilities (id, org_id, member_id, capability_id) VALUES (?, ?, ?, ?)",
        [crypto.randomUUID(), m.orgId, m.id, id]
      );
    }
    return unmatched.length
      ? `Saved ${chosen.size} capabilities. Added as custom (not in the standard list, so matched by exact name only): ${unmatched.join(", ")}.`
      : `Saved ${chosen.size} capabilities.`;
  });
}

const KINDS = ["license", "certification", "insurance", "past_project", "capability_statement", "reference"];
const VIS = ["members", "teams_only", "private"];

export async function addCredential(formData: FormData) {
  await runAndReturn(BACK, async () => {
    const m = await actingMember();
    const kind = str(formData, "kind");
    if (!KINDS.includes(kind)) throw new UserError("Choose what kind of evidence this is.");
    const title = str(formData, "title", 255);
    if (title.length < 3) throw new UserError("Give the evidence a title.");
    // Members can say they have documents; only administrators can mark evidence verified.
    const evidence = str(formData, "evidenceStatus") === "documented" ? "documented" : "self_reported";
    const visibility = VIS.includes(str(formData, "visibility")) ? str(formData, "visibility") : "members";
    const expires = optStr(formData, "expiresAt", 10);
    const issued = optStr(formData, "issuedAt", 10);
    for (const d of [expires, issued]) if (d && !/^\d{4}-\d{2}-\d{2}$/.test(d)) throw new UserError("Dates must be YYYY-MM-DD.");
    const taxonomy = await loadTaxonomy();
    const capRaw = optStr(formData, "capabilityId", 80);
    const cap = capRaw && taxonomy.some((t) => t.id === capRaw) ? capRaw : null;
    await execute(
      `INSERT INTO business_credentials (id, org_id, member_id, kind, title, issuer, identifier, capability_id, project_value, currency,
         issued_at, expires_at, evidence_status, visibility)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        crypto.randomUUID(), m.orgId, m.id, kind, title, optStr(formData, "issuer", 255), optStr(formData, "identifier", 120), cap,
        optMoney(formData, "projectValue"), currencyOf(formData), issued, expires, evidence, visibility,
      ]
    );
    return "Evidence added.";
  });
}

export async function updateCredential(formData: FormData) {
  await runAndReturn(BACK, async () => {
    const m = await actingMember();
    const id = str(formData, "credentialId", 36);
    const op = str(formData, "op");
    if (op === "delete") {
      const r = await execute("DELETE FROM business_credentials WHERE id = ? AND member_id = ?", [id, m.id]);
      if (r.affectedRows === 0) throw new UserError("Evidence not found.");
      return "Evidence removed.";
    }
    const visibility = str(formData, "visibility");
    if (!VIS.includes(visibility)) throw new UserError("Choose who can see this.");
    const r = await execute("UPDATE business_credentials SET visibility = ? WHERE id = ? AND member_id = ?", [visibility, id, m.id]);
    if (r.affectedRows === 0) throw new UserError("Evidence not found.");
    return "Visibility updated.";
  });
}

/** Reach, capacity, goals and teaming preferences. */
export async function saveBusinessExtras(formData: FormData) {
  await runAndReturn(BACK, async () => {
    const m = await actingMember();
    const tri = (k: string) => (str(formData, k) === "yes" ? 1 : str(formData, k) === "no" ? 0 : null);
    const availability = ["available_now", "limited", "booked", "unknown"].includes(str(formData, "availability")) ? str(formData, "availability") : "unknown";
    const contact = ["email", "phone", "platform_message"].includes(str(formData, "contactPreference")) ? str(formData, "contactPreference") : "platform_message";
    const minV = optMoney(formData, "minProjectValue");
    const maxV = optMoney(formData, "maxProjectValue");
    if (minV !== null && maxV !== null && minV > maxV) throw new UserError("The minimum project size is larger than the maximum.");
    const ws = str(formData, "workforceSize", 7);
    const workforce = ws ? Math.max(0, Math.min(1_000_000, Math.round(Number(ws)) || 0)) : null;
    const params = [
      contact, tri("remoteAvailable"), JSON.stringify(lines(optStr(formData, "locations"))), workforce,
      JSON.stringify(lines(optStr(formData, "equipment"))), availability, minV, maxV, tri("willingToLead"), tri("willingToJoin"),
      JSON.stringify(lines(optStr(formData, "desiredCustomers"))), JSON.stringify(lines(optStr(formData, "desiredPartnerTypes"))),
      JSON.stringify(lines(optStr(formData, "growthObstacles"))), optStr(formData, "targetProjects", 2000),
    ];
    await execute(
      `INSERT INTO business_profile_extras (member_id, org_id, contact_preference, remote_available, locations_json, workforce_size,
         equipment_json, availability, min_project_value, max_project_value, willing_to_lead, willing_to_join,
         desired_customers_json, desired_partner_types_json, growth_obstacles_json, target_projects)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE contact_preference = VALUES(contact_preference), remote_available = VALUES(remote_available),
         locations_json = VALUES(locations_json), workforce_size = VALUES(workforce_size), equipment_json = VALUES(equipment_json),
         availability = VALUES(availability), min_project_value = VALUES(min_project_value), max_project_value = VALUES(max_project_value),
         willing_to_lead = VALUES(willing_to_lead), willing_to_join = VALUES(willing_to_join),
         desired_customers_json = VALUES(desired_customers_json), desired_partner_types_json = VALUES(desired_partner_types_json),
         growth_obstacles_json = VALUES(growth_obstacles_json), target_projects = VALUES(target_projects)`,
      [m.id, m.orgId, ...params]
    );
    return "Saved.";
  });
}

/** Disclosure controls shared by discovery, matching and teaming. */
export async function saveDisclosure(formData: FormData) {
  await runAndReturn(BACK, async () => {
    const m = await actingMember();
    const vis = ["public", "members_only", "private"].includes(str(formData, "visibilityLevel")) ? str(formData, "visibilityLevel") : "members_only";
    const intro = formData.get("openToIntroductions") === "on" ? 1 : 0;
    const dm = formData.get("allowDirectMessages") === "on" ? 1 : 0;
    const exists = await queryOne("SELECT member_id FROM business_profiles WHERE member_id = ?", [m.id]);
    if (exists) {
      await execute("UPDATE business_profiles SET visibility_level = ?, open_to_introductions = ?, allow_direct_messages = ? WHERE member_id = ?", [vis, intro, dm, m.id]);
    } else {
      await execute("INSERT INTO business_profiles (member_id, org_id, visibility_level, open_to_introductions, allow_direct_messages) VALUES (?, ?, ?, ?, ?)", [m.id, m.orgId, vis, intro, dm]);
    }
    await logAuditEvent({ orgId: m.orgId, actorUserId: m.userId, actorMemberId: m.id, action: "profile.disclosure_changed", entityType: "member", entityId: m.id, metadata: { vis, intro, dm } });
    return vis === "private" ? "Your business is now hidden from discovery, matching and team search." : "Disclosure settings saved.";
  });
}

/** Chapter administrators only: record independent verification of evidence. */
export async function verifyCredential(formData: FormData) {
  const back = "/portal/profile/capabilities";
  await runAndReturn(back, async () => {
    const m = await requireMember();
    if (!m.isOrgAdmin) throw new UserError("Only EVOALLIANCE administrators can verify evidence.");
    const id = str(formData, "credentialId", 36);
    const source = str(formData, "verificationSource", 255);
    if (source.length < 3) throw new UserError("Record how the evidence was verified (for example, the state licence lookup).");
    const r = await execute(
      "UPDATE business_credentials SET evidence_status = 'verified', verification_source = ?, verified_by_user_id = ?, verified_at = NOW() WHERE id = ? AND org_id = ?",
      [source, m.userId, id, m.orgId]
    );
    if (r.affectedRows === 0) throw new UserError("Evidence not found.");
    await logAuditEvent({ orgId: m.orgId, actorUserId: m.userId, action: "credential.verified", entityType: "business_credential", entityId: id, metadata: { source } });
    return "Marked as independently verified.";
  });
}
