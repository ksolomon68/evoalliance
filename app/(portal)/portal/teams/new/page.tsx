import crypto from "crypto";
import Link from "next/link";
import { requireMember } from "@/lib/auth/session";
import { createPursuit } from "@/app/actions/teams";
import { loadOpenOpportunity, opportunityClosed } from "@/lib/teams/opportunity";
import { Card } from "@/components/ui/Card";
import { Field, Notice, SubmitButton, inputClass } from "@/components/teams/ui";
import { COMMON_TIME_ZONES, utcToZonedLocal } from "@/lib/time";
import { parseStringArrayJson } from "@/lib/services/matchmaking";

export default async function NewPursuitPage({
  searchParams,
}: {
  searchParams: Promise<{ opportunity?: string; kind?: string; error?: string; notice?: string; mode?: string }>;
}) {
  const member = await requireMember();
  const sp = await searchParams;
  const isAlliance = sp.kind === "alliance";
  const opp = sp.opportunity ? await loadOpenOpportunity(sp.opportunity, member.orgId) : null;
  const oppUnavailable = !!sp.opportunity && (!opp || opportunityClosed(opp) || opp.teaming_policy === "no_teaming");
  const tz = opp?.deadline_tz || "America/Chicago";

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <div>
        <Link href="/portal/teams" className="text-xs text-slate-400 hover:text-white">← Build a Team</Link>
        <h1 className="mt-2 font-display text-2xl font-bold text-white">
          {isAlliance ? "Create a strategic alliance" : "Define the pursuit"}
        </h1>
        <p className="mt-1 text-sm text-slate-300">
          {isAlliance
            ? "An alliance is ongoing collaboration without a contract or bid deadline."
            : "Save a draft now; you can come back to it at any time. Workspace materials stay private to the team even if you recruit publicly."}
        </p>
      </div>
      <Notice notice={sp.notice} error={sp.error} />

      {oppUnavailable && (
        <Notice error="That opportunity is closed, not published, or does not allow teaming. You can still enter the project manually below." />
      )}

      {opp && !oppUnavailable && (
        <Card className="border-[#22C8E5]/40 !p-4">
          <p className="text-xs uppercase tracking-wider text-slate-400">Building for</p>
          <p className="text-sm font-bold text-white">{opp.title}</p>
          <p className="mt-1 text-xs text-slate-300">{opp.summary}</p>
          {parseStringArrayJson(opp.capabilities_needed_json).length > 0 && (
            <p className="mt-2 text-xs text-slate-300">
              Capabilities listed: {parseStringArrayJson(opp.capabilities_needed_json).join(", ")}. They will be added as <strong>suggested</strong> requirements for you to approve or correct.
            </p>
          )}
        </Card>
      )}

      <form action={createPursuit} className="flex flex-col gap-4">
        <input type="hidden" name="pursuitId" value={crypto.randomUUID()} />
        <input type="hidden" name="kind" value={isAlliance ? "alliance" : "opportunity"} />
        {opp && !oppUnavailable && <input type="hidden" name="opportunityId" value={opp.id} />}

        <Field label="Title" htmlFor="title">
          <input id="title" name="title" required minLength={3} maxLength={255} defaultValue={opp && !oppUnavailable ? opp.title : ""} className={inputClass} />
        </Field>

        {!isAlliance && !opp && (
          <Field label="Source" htmlFor="source" hint="Where this project came from.">
            <select id="source" name="source" className={inputClass} defaultValue="manual">
              <option value="manual">Manual entry</option>
              <option value="document">From a document I am authorised to use</option>
            </select>
          </Field>
        )}

        <Field label={isAlliance ? "Purpose and scope" : "Scope"} htmlFor="scope">
          <textarea id="scope" name="scope" rows={4} className={inputClass} defaultValue={opp && !oppUnavailable ? opp.summary : ""} />
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Location" htmlFor="location">
            <input id="location" name="location" className={inputClass} defaultValue={opp?.location ?? member.marketRegion} />
          </Field>
          <Field label="Visibility" htmlFor="visibility" hint="Who can discover the pursuit while you recruit. The workspace is always private to the team.">
            <select id="visibility" name="visibility" defaultValue="private" className={inputClass}>
              <option value="private">Private (invited businesses only)</option>
              <option value="members">Visible to EVOALLIANCE members</option>
              <option value="public">Public discovery</option>
            </select>
          </Field>
        </div>

        {!isAlliance && (
          <>
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Estimated value" htmlFor="estimatedValue" hint="Leave blank if unknown.">
                <input id="estimatedValue" name="estimatedValue" inputMode="decimal" className={inputClass} defaultValue={opp?.estimated_value ?? ""} />
              </Field>
              <Field label="Currency" htmlFor="currency">
                <select id="currency" name="currency" defaultValue={opp?.currency ?? "USD"} className={inputClass}>
                  {["USD", "CAD", "EUR", "GBP", "MXN"].map((c) => <option key={c}>{c}</option>)}
                </select>
              </Field>
              <Field label="Time zone" htmlFor="deadlineTz">
                <select id="deadlineTz" name="deadlineTz" defaultValue={tz} className={inputClass}>
                  {COMMON_TIME_ZONES.map((z) => <option key={z}>{z}</option>)}
                </select>
              </Field>
            </div>
            <Field label="Response deadline" htmlFor="deadline" hint="Local time in the selected time zone.">
              <input id="deadline" name="deadline" type="datetime-local" className={inputClass} defaultValue={opp?.deadline_at ? utcToZonedLocal(opp.deadline_at, tz) : ""} />
            </Field>
            <Field label="Deliverables" htmlFor="deliverables">
              <textarea id="deliverables" name="deliverables" rows={3} className={inputClass} />
            </Field>
            <Field label="Qualifications (comma separated)" htmlFor="qualifications" hint="Licenses, certifications or bonding the pursuit requires. Used to check partner credentials.">
              <input id="qualifications" name="qualifications" className={inputClass} />
            </Field>
          </>
        )}

        <label className="flex items-center gap-2 text-sm text-slate-200">
          <input type="checkbox" name="recruitmentOpen" className="h-4 w-4 accent-[#22C8E5]" />
          Let other members find this team and apply (requires member or public visibility)
        </label>

        <p className="text-[11px] text-slate-400">
          Team participation does not create an agreement or establish procurement eligibility.
        </p>
        <div>
          <SubmitButton pendingLabel="Saving draft…">Save draft and map requirements</SubmitButton>
        </div>
      </form>
    </div>
  );
}
