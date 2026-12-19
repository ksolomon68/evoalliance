import Link from "next/link";
import { notFound } from "next/navigation";
import { requireMember } from "@/lib/auth/session";
import { queryOne } from "@/lib/db/mysql";
import { saveDraft, submitDraft, discardDraft, reopenDraft } from "@/app/actions/listing-drafts";
import { Card } from "@/components/ui/Card";
import { Field, Notice, SubmitButton, inputClass } from "@/components/teams/ui";
import { ListingCardBody } from "@/components/opportunities/ListingCardBody";
import { OPPORTUNITY_CATEGORIES } from "@/lib/ecosystem/evogovcon";
import { COMMON_TIME_ZONES, nowMs, zonedLocalToUtc } from "@/lib/time";
import { resolveCapabilities } from "@/lib/services/capabilities";
import { loadTaxonomy } from "@/lib/teams/data";
import { draftSubmitErrors, splitList, submissionState } from "@/lib/services/listing-draft";

type Draft = {
  id: string;
  status: string;
  category: string;
  title: string;
  summary: string | null;
  requirements: string | null;
  capabilities_csv: string | null;
  naics_csv: string | null;
  location: string | null;
  issuer: string | null;
  estimated_value: string | null;
  currency: string;
  deadline_local: string | null;
  deadline_tz: string;
  teaming_policy: string;
  external_url: string | null;
  opp_status: string | null;
  closed_at: Date | null;
};

type SP = { preview?: string; notice?: string; error?: string };

export default async function DraftPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<SP> }) {
  const member = await requireMember();
  const { id } = await params;
  const sp = await searchParams;
  // Scoped to the active business: another business's draft id is a 404, not a permission message.
  const d = await queryOne<Draft>(
    `SELECT d.*, o.status AS opp_status, od.closed_at
       FROM opportunity_drafts d
       LEFT JOIN opportunities o ON o.id = d.submitted_opportunity_id AND o.member_id = d.member_id
       LEFT JOIN opportunity_details od ON od.opportunity_id = o.id
      WHERE d.id = ? AND d.member_id = ? AND d.status <> 'discarded'`,
    [id, member.id]
  );
  if (!d) notFound();

  const state = submissionState(d.status, d.opp_status, d.closed_at);
  const editable = state === "draft";
  const preview = sp.preview === "1" || !editable;
  const deadlineUtc = d.deadline_local ? zonedLocalToUtc(d.deadline_local, d.deadline_tz) : null;
  const value = d.estimated_value === null ? null : Number(d.estimated_value);
  const errors = editable
    ? draftSubmitErrors(
        { category: d.category, title: d.title, summary: d.summary, estimatedValue: value, deadlineLocal: d.deadline_local,
          deadlineUtc, teamingPolicy: d.teaming_policy, externalUrl: d.external_url },
        new Date(nowMs())
      )
    : [];
  const taxonomy = preview ? await loadTaxonomy() : [];
  const caps = resolveCapabilities(splitList(d.capabilities_csv), taxonomy);
  const labelOf = (cid: string) => taxonomy.find((t) => t.id === cid)?.label ?? cid;
  const base = `/portal/opportunities/drafts/${d.id}`;

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Link href="/portal/opportunities/drafts" className="text-xs text-[#22C8E5] hover:underline">← My listings and drafts</Link>
        <h1 className="mt-2 font-display text-2xl font-bold text-white">{preview ? "Preview listing" : "Edit draft"}</h1>
        <p className="mt-1 text-sm text-slate-300">
          {editable
            ? "Only your business can see this draft. Nothing is shared until you submit it for review."
            : state === "in_review"
              ? "Submitted and waiting for staff review. Withdraw it to make changes."
              : "This listing has left draft. It is shown as members see it."}
        </p>
      </div>
      <Notice notice={sp.notice} error={sp.error} />

      {editable && (
        <nav className="flex gap-4 text-sm" aria-label="Draft steps">
          <Link href={base} aria-current={!preview ? "page" : undefined} className={!preview ? "font-semibold text-white" : "text-[#22C8E5] hover:underline"}>1. Edit</Link>
          <Link href={`${base}?preview=1`} aria-current={preview ? "page" : undefined} className={preview ? "font-semibold text-white" : "text-[#22C8E5] hover:underline"}>2. Preview and submit</Link>
        </nav>
      )}

      {preview ? (
        <>
          <section aria-label="Listing preview" className="max-w-xl">
            <p className="mb-2 text-[11px] uppercase tracking-wide text-slate-500">As it will appear in the marketplace</p>
            <Card data-testid="listing-preview">
              <ListingCardBody l={{
                category: d.category, sourceType: "member", title: d.title || "Untitled draft",
                summary: d.summary ?? "", estimatedValue: d.estimated_value, currency: value === null ? null : d.currency,
                deadlineAt: deadlineUtc, deadlineTz: d.deadline_tz, expiresAt: null, location: d.location,
                teamingPolicy: d.teaming_policy,
              }} />
              <div className="mt-3 border-t border-white/10 pt-3 text-[11px] text-slate-300">
                <p>
                  <span className="text-slate-500">Capabilities needed: </span>
                  {caps.ids.length ? caps.ids.map(labelOf).join(", ") : "None stated"}
                </p>
                {caps.unresolved.length > 0 && (
                  <p className="mt-1 text-amber-300">
                    Not in the capability list, so not used for matching: {caps.unresolved.join(", ")}
                  </p>
                )}
                <p className="mt-1 text-slate-400">{member.businessName}</p>
              </div>
            </Card>
            <p className="mt-2 text-[11px] text-slate-400">
              Members also see their own fit, a Build a Team button and team links on this card.
            </p>
          </section>

          {editable && (
            <Card className="max-w-xl">
              {errors.length > 0 ? (
                <div role="alert" data-testid="submit-blockers">
                  <p className="text-sm font-semibold text-amber-200">Finish these before submitting:</p>
                  <ul className="mt-2 list-disc pl-5 text-xs text-amber-100">{errors.map((e) => <li key={e}>{e}</li>)}</ul>
                  <Link href={base} className="mt-3 inline-block text-xs font-semibold text-[#22C8E5] hover:underline">Back to edit</Link>
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-3">
                  <form action={submitDraft}>
                    <input type="hidden" name="draftId" value={d.id} />
                    <SubmitButton pendingLabel="Submitting…">Submit for review</SubmitButton>
                  </form>
                  <Link href={base} className="text-xs font-semibold text-[#22C8E5] hover:underline">Keep editing</Link>
                  <p className="w-full text-[11px] text-slate-400">Staff approve listings before members can see them. You can withdraw it while it is in review.</p>
                </div>
              )}
            </Card>
          )}
          {state === "in_review" && (
            <form action={reopenDraft}>
              <input type="hidden" name="draftId" value={d.id} />
              <SubmitButton variant="outline" size="sm">Withdraw to edit</SubmitButton>
            </form>
          )}
        </>
      ) : (
        <Card className="max-w-3xl">
          <form action={saveDraft} className="grid gap-4 md:grid-cols-2">
            <input type="hidden" name="draftId" value={d.id} />
            <Field label="Category" htmlFor="dr-category">
              <select id="dr-category" name="category" defaultValue={d.category} className={inputClass}>
                {OPPORTUNITY_CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
              </select>
            </Field>
            <Field label="Teaming" htmlFor="dr-teaming">
              <select id="dr-teaming" name="teamingPolicy" defaultValue={d.teaming_policy} className={inputClass}>
                <option value="open">Open: any member can form a team</option>
                <option value="invite_only">Invitation only</option>
                <option value="no_teaming">No teaming</option>
              </select>
            </Field>
            <Field label="Title" htmlFor="dr-title" className="md:col-span-2">
              <input id="dr-title" name="title" defaultValue={d.title} maxLength={255} className={inputClass} />
            </Field>
            <Field label="Summary" htmlFor="dr-summary" hint="What the work is and who should respond. At least 15 characters." className="md:col-span-2">
              <textarea id="dr-summary" name="summary" defaultValue={d.summary ?? ""} rows={4} className={inputClass} />
            </Field>
            <Field label="Requirements (optional)" htmlFor="dr-req" className="md:col-span-2">
              <textarea id="dr-req" name="requirements" defaultValue={d.requirements ?? ""} rows={3} className={inputClass} />
            </Field>
            <Field label="Capabilities needed" htmlFor="dr-caps" hint="Comma separated, e.g. HVAC, electrical. Used for matching.">
              <input id="dr-caps" name="capabilities" defaultValue={d.capabilities_csv ?? ""} className={inputClass} />
            </Field>
            <Field label="NAICS codes (optional)" htmlFor="dr-naics" hint="Comma separated digits.">
              <input id="dr-naics" name="naics" defaultValue={d.naics_csv ?? ""} className={inputClass} />
            </Field>
            <Field label="Estimated value (optional)" htmlFor="dr-value">
              <input id="dr-value" name="estimatedValue" inputMode="decimal" defaultValue={d.estimated_value ?? ""} className={inputClass} />
            </Field>
            <Field label="Currency" htmlFor="dr-currency">
              <input id="dr-currency" name="currency" defaultValue={d.currency} maxLength={3} className={inputClass} />
            </Field>
            <Field label="Response deadline (optional)" htmlFor="dr-deadline">
              <input id="dr-deadline" name="deadlineLocal" type="datetime-local" defaultValue={d.deadline_local ?? ""} className={inputClass} />
            </Field>
            <Field label="Time zone" htmlFor="dr-tz">
              <select id="dr-tz" name="deadlineTz" defaultValue={d.deadline_tz} className={inputClass}>
                {COMMON_TIME_ZONES.map((z) => <option key={z} value={z}>{z}</option>)}
              </select>
            </Field>
            <Field label="Location" htmlFor="dr-location">
              <input id="dr-location" name="location" defaultValue={d.location ?? ""} className={inputClass} />
            </Field>
            <Field label="Issuer (optional)" htmlFor="dr-issuer">
              <input id="dr-issuer" name="issuer" defaultValue={d.issuer ?? ""} className={inputClass} />
            </Field>
            <Field label="Link (optional)" htmlFor="dr-url" className="md:col-span-2">
              <input id="dr-url" name="externalUrl" type="url" defaultValue={d.external_url ?? ""} placeholder="https://" className={inputClass} />
            </Field>
            <div className="flex flex-wrap items-center gap-3 md:col-span-2">
              <SubmitButton variant="outline">Save draft</SubmitButton>
              <SubmitButton name="next" value="preview">Save and preview</SubmitButton>
            </div>
          </form>
          <form action={discardDraft} className="mt-4 border-t border-white/10 pt-3">
            <input type="hidden" name="draftId" value={d.id} />
            <SubmitButton variant="danger" size="sm" pendingLabel="Discarding…">Discard draft</SubmitButton>
          </form>
        </Card>
      )}
    </div>
  );
}
