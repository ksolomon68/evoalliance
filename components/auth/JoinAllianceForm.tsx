"use client";

import { useActionState } from "react";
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
  const selectedPlan = MEMBERSHIP_LEVELS.find((plan) => plan.slug === defaultPlan);
  const isFounding = defaultPlan === FOUNDING_OFFER.slug;
  const [state, action, pending] = useActionState<FormState, FormData>(
    joinAlliance,
    undefined
  );

  return (
    <form action={action} className="flex flex-col gap-4">
      {(selectedPlan || isFounding) && (
        <div className="rounded-xl border border-[#22C8E5]/30 bg-[#003258]/40 p-4 text-sm">
          <p className="font-semibold text-white">{isFounding ? "Founding Membership · Growth Alliance" : selectedPlan?.name}</p>
          <p className="mt-1 text-slate-300">{isFounding
            ? "$790 for your first year; renews at $990/year. First-come, first-served for the first 25 businesses."
            : `$${selectedPlan!.annual.toLocaleString("en-US")}/year or $${selectedPlan!.monthly}/month.`}</p>
          <p className="mt-2 text-xs text-slate-400">This application does not charge your card.</p>
        </div>
      )}
      {defaultPlan && (
        <input type="hidden" name="planSlug" value={defaultPlan} />
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-300">
            Company / Organization Name *
          </label>
          <input
            name="businessName"
            required
            placeholder="Apex Infrastructure Group, LLC"
            className="w-full rounded-lg border border-card-border bg-obsidian px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#22C8E5]"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-300">
            Primary Executive / Representative *
          </label>
          <input
            name="contactName"
            required
            placeholder="Jordan Taylor, Managing Principal"
            className="w-full rounded-lg border border-card-border bg-obsidian px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#22C8E5]"
          />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-300">
            Business Email *
          </label>
          <input
            type="email"
            name="email"
            required
            placeholder="executive@company.com"
            className="w-full rounded-lg border border-card-border bg-obsidian px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#22C8E5]"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-300">
            Business Phone
          </label>
          <input
            name="phone"
            placeholder="(214) 555-0100"
            className="w-full rounded-lg border border-card-border bg-obsidian px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#22C8E5]"
          />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-300">
            Primary Industry *
          </label>
          <select
            name="industry"
            required
            defaultValue={INDUSTRIES[0]}
            className="w-full rounded-lg border border-card-border bg-obsidian px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#22C8E5]"
          >
            {INDUSTRIES.map((ind) => (
              <option key={ind} value={ind}>
                {ind}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-300">
            Primary Market / Region *
          </label>
          <input
            name="marketRegion"
            required
            defaultValue="Dallas-Fort Worth, TX"
            className="w-full rounded-lg border border-card-border bg-obsidian px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#22C8E5]"
          />
        </div>
      </div>

      <div>
        <label className="mb-1 block text-xs font-semibold text-slate-300">
          Create Account Password *
        </label>
        <input
          type="password"
          name="password"
          required
          minLength={8}
          placeholder="Minimum 8 characters"
          className="w-full rounded-lg border border-card-border bg-obsidian px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#22C8E5]"
        />
      </div>

      <label className="flex items-start gap-2.5 rounded-xl border border-[#22C8E5]/25 bg-[#003258]/40 p-3.5 text-xs text-slate-200">
        <input
          type="checkbox"
          name="foundingInterest"
          defaultChecked={defaultPlan === "founding-alliance"}
          className="mt-0.5 accent-[#22C8E5]"
        />
        <span>
          <strong>Dallas–Fort Worth Founding Membership Interest:</strong> Flag our organization for Founding Cohort consideration and charter member orientation.
        </span>
      </label>

      {state?.error && <p className="text-sm text-rose-400">{state.error}</p>}

      <Button type="submit" disabled={pending} size="lg" className="mt-2 w-full">
        {pending ? "Creating Your Business Intelligence Hub..." : "Join the Alliance"}
      </Button>
    </form>
  );
}
