import Link from "next/link";
import { requireMember } from "@/lib/auth/session";
import { query, queryOne } from "@/lib/db/mysql";
import { loadTaxonomy } from "@/lib/teams/data";
import { parseStringArrayJson } from "@/lib/services/matchmaking";
import { saveCapabilities, addCredential, updateCredential, saveBusinessExtras, saveDisclosure, verifyCredential } from "@/app/actions/business-info";
import { formatDate, nowMs } from "@/lib/time";
import { Card } from "@/components/ui/Card";
import { Field, Notice, SubmitButton, inputClass, StatePill, EmptyState } from "@/components/teams/ui";

const SECTOR_LABEL: Record<string, string> = {
  construction: "Construction and trades",
  technology: "Technology",
  creative: "Creative and marketing",
  professional_services: "Professional services",
  other: "Other",
};
const KIND_LABEL: Record<string, string> = {
  license: "Licence",
  certification: "Certification",
  insurance: "Insurance",
  past_project: "Past project",
  capability_statement: "Capability statement",
  reference: "Reference",
};
const EVIDENCE_LABEL: Record<string, string> = {
  self_reported: "Self-reported",
  documented: "Documented (not independently checked)",
  verified: "Independently verified",
};
const VIS_LABEL: Record<string, string> = {
  members: "EVOALLIANCE members",
  teams_only: "Only teams I join or lead",
  private: "Only my business",
};

type Cred = {
  id: string; kind: string; title: string; issuer: string | null; capability_id: string | null; expires_at: Date | null;
  evidence_status: string; visibility: string; verification_source: string | null; project_value: string | null; currency: string | null;
};

export default async function CapabilitiesPage({ searchParams }: { searchParams: Promise<{ notice?: string; error?: string }> }) {
  const sp = await searchParams;
  const member = await requireMember();
  const taxonomy = await loadTaxonomy();
  const [caps, creds, extras, profile] = await Promise.all([
    query<{ capability_id: string }>("SELECT capability_id FROM business_capabilities WHERE member_id = ?", [member.id]),
    query<Cred>("SELECT * FROM business_credentials WHERE member_id = ? ORDER BY kind, title", [member.id]),
    queryOne<Record<string, unknown>>("SELECT * FROM business_profile_extras WHERE member_id = ?", [member.id]),
    queryOne<{ visibility_level: string; open_to_introductions: number; allow_direct_messages: number }>(
      "SELECT visibility_level, open_to_introductions, allow_direct_messages FROM business_profiles WHERE member_id = ?",
      [member.id]
    ),
  ]);
  const mine = new Set(caps.map((c) => c.capability_id));
  const standard = taxonomy.filter((t) => !t.isCustom);
  const myCustom = taxonomy.filter((t) => t.isCustom && mine.has(t.id));
  const sectors = [...new Set(standard.map((t) => t.sector))];
  const labelOf = (id: string | null) => taxonomy.find((t) => t.id === id)?.label ?? id ?? "";
  const now = nowMs();
  const tri = (v: unknown) => (v === null || v === undefined ? "" : Number(v) === 1 ? "yes" : "no");
  const list = (v: unknown) => parseStringArrayJson(v).join("\n");

  // Evidence gaps: capabilities without any current licence/certification/project.
  const gaps = [...mine].filter((id) => !creds.some((c) => c.capability_id === id && (!c.expires_at || new Date(c.expires_at).getTime() > now)));
  const expired = creds.filter((c) => c.expires_at && new Date(c.expires_at).getTime() < now);
  const expiringSoon = creds.filter((c) => c.expires_at && new Date(c.expires_at).getTime() >= now && new Date(c.expires_at).getTime() < now + 60 * 86_400_000);

  const pendingVerification = member.isOrgAdmin
    ? await query<Cred & { business_name: string }>(
        `SELECT c.*, mb.business_name FROM business_credentials c INNER JOIN members mb ON mb.id = c.member_id
         WHERE c.org_id = ? AND c.evidence_status = 'documented' AND c.visibility <> 'private' ORDER BY c.updated_at DESC LIMIT 50`,
        [member.orgId]
      )
    : [];

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-6">
      <div>
        <Link href="/portal/profile" className="text-xs text-slate-400 hover:text-white">← Business Profile</Link>
        <h1 className="mt-2 font-display text-2xl font-bold text-white">Capabilities & Evidence</h1>
        <p className="mt-1 text-sm text-slate-300">
          Enter this once. Matching, Build a Team, opportunity fit and your growth plan all use it. Evidence is labelled honestly:
          self-reported, documented, or independently verified by an EVOALLIANCE administrator.
        </p>
      </div>
      <Notice notice={sp.notice} error={sp.error} />

      {(gaps.length > 0 || expired.length > 0 || expiringSoon.length > 0) && (
        <Card className="border-amber-500/40">
          <h2 className="font-display text-base font-bold text-white">Evidence to update</h2>
          <ul className="mt-2 flex flex-col gap-1 text-xs text-amber-200">
            {expired.map((c) => <li key={c.id}>Expired {formatDate(c.expires_at)}: {c.title}. Teams will see this as unresolved.</li>)}
            {expiringSoon.map((c) => <li key={c.id}>Expires {formatDate(c.expires_at)}: {c.title}.</li>)}
            {gaps.map((id) => <li key={id}>No current licence, certification or project listed for {labelOf(id)}.</li>)}
          </ul>
        </Card>
      )}

      <Card>
        <h2 className="font-display text-lg font-bold text-white">What your business does</h2>
        <form action={saveCapabilities} className="mt-3 flex flex-col gap-4">
          {sectors.map((s) => (
            <fieldset key={s}>
              <legend className="text-xs font-bold uppercase tracking-wider text-slate-400">{SECTOR_LABEL[s] ?? s}</legend>
              <div className="mt-2 grid gap-1 sm:grid-cols-3">
                {standard.filter((t) => t.sector === s).map((t) => (
                  <label key={t.id} className="flex items-center gap-2 text-sm text-slate-200">
                    <input type="checkbox" name="capabilityIds" value={t.id} defaultChecked={mine.has(t.id)} className="h-4 w-4 accent-[#22C8E5]" />
                    {t.label}
                  </label>
                ))}
              </div>
            </fieldset>
          ))}
          {myCustom.length > 0 && (
            <fieldset>
              <legend className="text-xs font-bold uppercase tracking-wider text-slate-400">Your custom capabilities</legend>
              <div className="mt-2 grid gap-1 sm:grid-cols-3">
                {myCustom.map((t) => (
                  <label key={t.id} className="flex items-center gap-2 text-sm text-slate-200">
                    <input type="checkbox" name="keepCustom" value={t.id} defaultChecked className="h-4 w-4 accent-[#22C8E5]" /> {t.label}
                  </label>
                ))}
              </div>
            </fieldset>
          )}
          <Field label="Something not listed? (one per line)" htmlFor="custom-caps" hint="Common names such as “sparky” or “IT security” are mapped to the standard list automatically.">
            <textarea id="custom-caps" name="customCapabilities" rows={2} className={inputClass} />
          </Field>
          <div><SubmitButton>Save capabilities</SubmitButton></div>
        </form>
      </Card>

      <Card>
        <h2 className="font-display text-lg font-bold text-white">Evidence: licences, certifications, insurance, projects</h2>
        {creds.length === 0 ? (
          <div className="mt-3"><EmptyState title="No evidence yet">Add licences, certifications and past projects so teams can confirm your coverage.</EmptyState></div>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <caption className="sr-only">Your evidence</caption>
              <thead className="text-slate-400"><tr><th scope="col" className="py-1 pr-2">Evidence</th><th scope="col" className="py-1 pr-2">Status</th><th scope="col" className="py-1 pr-2">Expires</th><th scope="col" className="py-1 pr-2">Who can see it</th><th scope="col" className="py-1"><span className="sr-only">Actions</span></th></tr></thead>
              <tbody>
                {creds.map((c) => {
                  const isExpired = !!c.expires_at && new Date(c.expires_at).getTime() < now;
                  return (
                    <tr key={c.id} className="border-t border-white/10 align-top">
                      <td className="py-2 pr-2 text-white">
                        {c.title}
                        <span className="block text-[11px] text-slate-400">{KIND_LABEL[c.kind]}{c.capability_id ? ` · ${labelOf(c.capability_id)}` : ""}{c.issuer ? ` · ${c.issuer}` : ""}</span>
                      </td>
                      <td className="py-2 pr-2">
                        <StatePill state={c.evidence_status === "verified" ? "confirmed" : c.evidence_status === "documented" ? "partial" : "unknown"}>{EVIDENCE_LABEL[c.evidence_status]}</StatePill>
                        {c.verification_source && <span className="block text-[11px] text-slate-400">Source: {c.verification_source}</span>}
                      </td>
                      <td className={`py-2 pr-2 ${isExpired ? "text-rose-300" : "text-slate-300"}`}>{c.expires_at ? `${formatDate(c.expires_at)}${isExpired ? " (expired)" : ""}` : "—"}</td>
                      <td className="py-2 pr-2">
                        <form action={updateCredential} className="flex items-center gap-1">
                          <input type="hidden" name="credentialId" value={c.id} />
                          <label className="sr-only" htmlFor={`vis-${c.id}`}>Who can see {c.title}</label>
                          <select id={`vis-${c.id}`} name="visibility" defaultValue={c.visibility} className={inputClass}>
                            {Object.entries(VIS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                          </select>
                          <SubmitButton size="sm" variant="outline" name="op" value="visibility">Save</SubmitButton>
                        </form>
                      </td>
                      <td className="py-2">
                        <form action={updateCredential}>
                          <input type="hidden" name="credentialId" value={c.id} />
                          <SubmitButton size="sm" variant="danger" name="op" value="delete" confirmMessage={`Remove ${c.title}?`}>Remove</SubmitButton>
                        </form>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <details className="mt-4 rounded-lg border border-white/10 p-3" open={creds.length === 0}>
          <summary className="cursor-pointer text-sm font-semibold text-white">Add evidence</summary>
          <form action={addCredential} className="mt-3 grid gap-3 sm:grid-cols-2">
            <Field label="Kind" htmlFor="cr-kind">
              <select id="cr-kind" name="kind" className={inputClass}>{Object.entries(KIND_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
            </Field>
            <Field label="Title" htmlFor="cr-title" hint="e.g. TDLR Master Electrician License"><input id="cr-title" name="title" required minLength={3} maxLength={255} className={inputClass} /></Field>
            <Field label="Supports which capability" htmlFor="cr-cap">
              <select id="cr-cap" name="capabilityId" className={inputClass}>
                <option value="">General</option>
                {taxonomy.filter((t) => mine.has(t.id) || !t.isCustom).map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
              </select>
            </Field>
            <Field label="Issuer or client" htmlFor="cr-issuer"><input id="cr-issuer" name="issuer" maxLength={255} className={inputClass} /></Field>
            <Field label="Licence or certificate number" htmlFor="cr-id"><input id="cr-id" name="identifier" maxLength={120} className={inputClass} /></Field>
            <Field label="Project value (past projects)" htmlFor="cr-val"><input id="cr-val" name="projectValue" inputMode="decimal" className={inputClass} /></Field>
            <Field label="Issued" htmlFor="cr-iss"><input id="cr-iss" name="issuedAt" type="date" className={inputClass} /></Field>
            <Field label="Expires" htmlFor="cr-exp"><input id="cr-exp" name="expiresAt" type="date" className={inputClass} /></Field>
            <Field label="Evidence" htmlFor="cr-ev" hint="Only an administrator can mark evidence independently verified.">
              <select id="cr-ev" name="evidenceStatus" className={inputClass}>
                <option value="self_reported">Self-reported</option>
                <option value="documented">Documented (I have the document)</option>
              </select>
            </Field>
            <Field label="Who can see it" htmlFor="cr-vis">
              <select id="cr-vis" name="visibility" className={inputClass}>{Object.entries(VIS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
            </Field>
            <div className="sm:col-span-2"><SubmitButton>Add evidence</SubmitButton></div>
          </form>
        </details>
      </Card>

      <Card>
        <h2 className="font-display text-lg font-bold text-white">Reach, capacity and goals</h2>
        <form action={saveBusinessExtras} className="mt-3 grid gap-3 sm:grid-cols-2">
          <Field label="Availability for new work" htmlFor="x-av">
            <select id="x-av" name="availability" defaultValue={String(extras?.availability ?? "unknown")} className={inputClass}>
              <option value="available_now">Available now</option><option value="limited">Limited capacity</option><option value="booked">Fully booked</option><option value="unknown">Prefer not to say</option>
            </select>
          </Field>
          <Field label="Remote or virtual work" htmlFor="x-remote">
            <select id="x-remote" name="remoteAvailable" defaultValue={tri(extras?.remote_available)} className={inputClass}><option value="">Not stated</option><option value="yes">Yes</option><option value="no">No</option></select>
          </Field>
          <Field label="Willing to lead teams" htmlFor="x-lead">
            <select id="x-lead" name="willingToLead" defaultValue={tri(extras?.willing_to_lead)} className={inputClass}><option value="">Not stated</option><option value="yes">Yes</option><option value="no">No</option></select>
          </Field>
          <Field label="Willing to join teams" htmlFor="x-join">
            <select id="x-join" name="willingToJoin" defaultValue={tri(extras?.willing_to_join)} className={inputClass}><option value="">Not stated</option><option value="yes">Yes</option><option value="no">No</option></select>
          </Field>
          <Field label="Locations you serve (one per line)" htmlFor="x-loc"><textarea id="x-loc" name="locations" rows={2} defaultValue={list(extras?.locations_json)} className={inputClass} /></Field>
          <Field label="Equipment or facilities (one per line)" htmlFor="x-eq"><textarea id="x-eq" name="equipment" rows={2} defaultValue={list(extras?.equipment_json)} className={inputClass} /></Field>
          <Field label="Workforce size" htmlFor="x-ws"><input id="x-ws" name="workforceSize" inputMode="numeric" defaultValue={extras?.workforce_size ? String(extras.workforce_size) : ""} className={inputClass} /></Field>
          <Field label="Preferred contact" htmlFor="x-cp">
            <select id="x-cp" name="contactPreference" defaultValue={String(extras?.contact_preference ?? "platform_message")} className={inputClass}>
              <option value="platform_message">EVOALLIANCE message</option><option value="email">Email</option><option value="phone">Phone</option>
            </select>
          </Field>
          <Field label="Smallest project you take (USD)" htmlFor="x-min"><input id="x-min" name="minProjectValue" inputMode="decimal" defaultValue={extras?.min_project_value ? String(Number(extras.min_project_value)) : ""} className={inputClass} /></Field>
          <Field label="Largest project you can handle (USD)" htmlFor="x-max"><input id="x-max" name="maxProjectValue" inputMode="decimal" defaultValue={extras?.max_project_value ? String(Number(extras.max_project_value)) : ""} className={inputClass} /></Field>
          <Field label="Customers you want (one per line)" htmlFor="x-cust"><textarea id="x-cust" name="desiredCustomers" rows={2} defaultValue={list(extras?.desired_customers_json)} className={inputClass} /></Field>
          <Field label="Partner types you want (one per line)" htmlFor="x-pt"><textarea id="x-pt" name="desiredPartnerTypes" rows={2} defaultValue={list(extras?.desired_partner_types_json)} className={inputClass} /></Field>
          <Field label="What holds your growth back (one per line)" htmlFor="x-ob"><textarea id="x-ob" name="growthObstacles" rows={2} defaultValue={list(extras?.growth_obstacles_json)} className={inputClass} /></Field>
          <Field label="Projects you want to pursue" htmlFor="x-tp"><textarea id="x-tp" name="targetProjects" rows={2} defaultValue={String(extras?.target_projects ?? "")} className={inputClass} /></Field>
          <div className="sm:col-span-2"><SubmitButton>Save</SubmitButton></div>
        </form>
      </Card>

      <Card id="disclosure">
        <h2 className="font-display text-lg font-bold text-white">Who can find you</h2>
        <form action={saveDisclosure} className="mt-3 flex flex-col gap-3">
          <Field label="Profile visibility" htmlFor="d-vis">
            <select id="d-vis" name="visibilityLevel" defaultValue={profile?.visibility_level ?? "members_only"} className={inputClass}>
              <option value="public">Public network listing and members</option>
              <option value="members_only">EVOALLIANCE members only</option>
              <option value="private">Private: hidden from discovery, matching and team search</option>
            </select>
          </Field>
          <label className="flex items-center gap-2 text-sm text-slate-200"><input type="checkbox" name="openToIntroductions" defaultChecked={(profile?.open_to_introductions ?? 1) === 1} className="h-4 w-4 accent-[#22C8E5]" /> Open to introductions and team invitations</label>
          <label className="flex items-center gap-2 text-sm text-slate-200"><input type="checkbox" name="allowDirectMessages" defaultChecked={(profile?.allow_direct_messages ?? 1) === 1} className="h-4 w-4 accent-[#22C8E5]" /> Allow direct messages</label>
          <p className="text-[11px] text-slate-400">These settings are enforced on the server for discovery, matching, connection requests and invitations, not only hidden in the page.</p>
          <div><SubmitButton>Save disclosure settings</SubmitButton></div>
        </form>
      </Card>

      {member.isOrgAdmin && (
        <Card>
          <h2 className="font-display text-lg font-bold text-white">Administrator: evidence awaiting verification</h2>
          {pendingVerification.length === 0 ? <p className="mt-2 text-xs text-slate-400">Nothing documented is waiting.</p> : (
            <ul className="mt-3 flex flex-col gap-2">
              {pendingVerification.map((c) => (
                <li key={c.id} className="rounded-lg border border-white/10 p-3 text-xs">
                  <p className="font-semibold text-white">{c.business_name}: {c.title}</p>
                  <form action={verifyCredential} className="mt-2 flex flex-wrap items-end gap-2">
                    <input type="hidden" name="credentialId" value={c.id} />
                    <Field label="How it was verified" htmlFor={`vs-${c.id}`}><input id={`vs-${c.id}`} name="verificationSource" required minLength={3} className={inputClass} /></Field>
                    <SubmitButton size="sm">Mark verified</SubmitButton>
                  </form>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}
    </div>
  );
}
