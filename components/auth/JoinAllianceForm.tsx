"use client";

import { useActionState, useState } from "react";
import { joinAlliance, type FormState } from "@/app/actions/auth";
import { Button } from "@/components/ui/Button";
import { MEMBERSHIP_LEVELS, FOUNDING_OFFER } from "@/lib/membership-catalog";

const INDUSTRIES = [
  "Construction, Architecture & Engineering",
  "Technology, Software & Cybersecurity",
  "Professional, Legal & Financial Services",
  "Government Contracting & Defense",
  "Manufacturing, Logistics & Supply Chain",
  "Healthcare & Life Sciences",
  "Real Estate & Facilities Management",
  "Marketing, Media & Executive Advisory",
  "Energy & Infrastructure",
  "Other Commercial Enterprise",
];

export function JoinAllianceForm({ defaultPlan }: { defaultPlan?: string }) {
  const [slug, setSlug] = useState(
    MEMBERSHIP_LEVELS.some(plan => plan.slug === defaultPlan) || defaultPlan === FOUNDING_OFFER.slug
      ? defaultPlan ?? "" : ""
  );
  const selectedPlan = MEMBERSHIP_LEVELS.find((plan) => plan.slug === slug);
  const isFounding = slug === FOUNDING_OFFER.slug;
  const [state, action, pending] = useActionState<FormState, FormData>(
    joinAlliance,
    undefined
  );

  return (
    <form action={action} className="flex flex-col gap-4">
      <fieldset className="mb-3 min-w-0 rounded-panel border border-cyan/30 bg-brand-navy/40 p-4 sm:p-6">
        <legend className="px-2 font-display text-lg font-bold">1. Membership</legend>
        <label htmlFor="planSlug" className="mb-2 block text-sm font-semibold">Choose a plan or decide later</label>
        <select id="planSlug" name="planSlug" value={slug} onChange={event => setSlug(event.target.value)} className="evo-field">
          <option value="">Decide later</option>
          {MEMBERSHIP_LEVELS.map(plan => (
            <option key={plan.slug} value={plan.slug}>{plan.name} · ${plan.monthly}/month or ${plan.annual}/year</option>
          ))}
          <option value={FOUNDING_OFFER.slug}>Founding Membership · ${FOUNDING_OFFER.firstYear} first year</option>
        </select>
        <p aria-live="polite" className="mt-3 text-sm text-slate-200">
          {isFounding ? (
            <>Growth Alliance for the first {FOUNDING_OFFER.limit} businesses. Annual billing only. Pay ${FOUNDING_OFFER.firstYear} for year one, then ${FOUNDING_OFFER.renewal} per year.</>
          ) : selectedPlan ? (
            <>{selectedPlan.description} Up to {selectedPlan.seats} representatives. ${selectedPlan.monthly} monthly or ${selectedPlan.annual} annually.</>
          ) : (
            <>Plans start at ${MEMBERSHIP_LEVELS[0].monthly} per month or ${MEMBERSHIP_LEVELS[0].annual} per year.</>
          )}
        </p>
        <a href="/membership" target="_blank" rel="noopener noreferrer" className="mt-2 inline-block text-sm font-semibold text-cyan-bright underline">Compare benefits in a new tab ↗</a>
        <p className="mt-3 text-sm font-semibold">No charge when you apply. Complete payment to activate member access.</p>
      </fieldset>

      <h2 className="font-display text-xl font-bold">2. Business details</h2>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="businessName" className="mb-1 block text-sm font-semibold text-slate-300">
            Company / Organization Name *
          </label>
          <input
            id="businessName" name="businessName"
            required
            placeholder="Apex Infrastructure Group, LLC"
            className="evo-field"
          />
        </div>
        <div>
          <label htmlFor="contactName" className="mb-1 block text-sm font-semibold text-slate-300">
            Primary Executive / Representative *
          </label>
          <input
            id="contactName" name="contactName"
            required
            placeholder="Jordan Taylor, Managing Principal"
            className="evo-field"
          />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="email" className="mb-1 block text-sm font-semibold text-slate-300">
            Business Email *
          </label>
          <input
            type="email" autoComplete="email"
            id="email" name="email"
            required
            placeholder="executive@company.com"
            className="evo-field"
          />
        </div>
        <div>
          <label htmlFor="phone" className="mb-1 block text-sm font-semibold text-slate-300">
            Business Phone
          </label>
          <input
            type="tel" autoComplete="tel" id="phone" name="phone"
            placeholder="(214) 555-0100"
            className="evo-field"
          />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="industry" className="mb-1 block text-sm font-semibold text-slate-300">
            Primary Industry *
          </label>
          <select
            id="industry" name="industry"
            required
            defaultValue={INDUSTRIES[0]}
            className="evo-field"
          >
            {INDUSTRIES.map((ind) => (
              <option key={ind} value={ind}>
                {ind}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="marketRegion" className="mb-1 block text-sm font-semibold text-slate-300">
            Primary Market / Region *
          </label>
          <input
            id="marketRegion" name="marketRegion"
            required
            defaultValue="Dallas-Fort Worth, TX"
            className="evo-field"
          />
        </div>
      </div>

      <h2 className="mt-3 font-display text-xl font-bold">3. Secure your account</h2>
      <div>
        <label htmlFor="password" className="mb-1 block text-sm font-semibold text-slate-300">
          Create Account Password *
        </label>
        <input
          type="password" autoComplete="new-password"
          id="password" name="password"
          required
          minLength={8}
          placeholder="Minimum 8 characters"
          className="evo-field"
        />
      </div>

      <label className="flex items-start gap-2.5 rounded-xl border border-[#22C8E5]/25 bg-[#003258]/40 p-3.5 text-sm text-slate-200">
        <input
          type="checkbox"
          name="foundingInterest"
          key={String(isFounding)} defaultChecked={isFounding} disabled={isFounding}
          className="mt-0.5 accent-[#22C8E5]"
        />
        <span>
          <strong>Dallas–Fort Worth Founding Membership Interest:</strong> Flag our organization for Founding Cohort consideration and charter member orientation.
        </span>
      </label>

      {state?.error && <p role="alert" className="text-sm text-rose-300">{state.error}</p>}

      <Button type="submit" disabled={pending} size="lg" className="mt-2 w-full">
        {pending ? "Creating your account…" : "Create account and continue"}
      </Button>
    </form>
  );
}
