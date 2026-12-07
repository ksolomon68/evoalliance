import Link from "next/link";
import { Badge } from "@/components/ui/Badge";
import { ButtonLink } from "@/components/ui/Button";
import { MEMBERSHIP_LEVELS, FOUNDING_OFFER } from "@/lib/membership-catalog";

export const metadata = { title: "Business Membership" };
const dollars = (value: number) => `$${value.toLocaleString("en-US")}`;

export default function MembershipPage() {
  return (
    <div className="mx-auto max-w-7xl px-6 py-20 lg:px-8">
      <div className="max-w-3xl">
        <Badge tone="cyan">Your next chapter starts here</Badge>
        <h1 className="mt-5 font-display text-4xl font-semibold tracking-tight text-white sm:text-5xl">The right connections.<br />A membership that grows with you.</h1>
        <p className="mt-6 max-w-2xl text-base leading-relaxed text-slate-300">Choose the level of access and personal support that fits your business. Rooted in Dallas–Fort Worth. Built for opportunity nationwide.</p>
        <p className="mt-5 text-sm font-semibold text-[#56DAF0]">Choose annual billing and save the equivalent of two months.</p>
      </div>

      <div className="mt-12 grid gap-6 lg:grid-cols-3">
        {MEMBERSHIP_LEVELS.map((plan) => {
          const recommended = plan.slug === "growth-alliance";
          return (
            <article key={plan.slug} className={`flex flex-col rounded-2xl border p-7 sm:p-8 ${recommended ? "border-[#22C8E5] bg-[#0a2c43] shadow-xl shadow-black/15" : "border-white/15 bg-[#06213B]/60"}`}>
              <div className="min-h-7">{recommended ? <Badge tone="cyan">Recommended</Badge> : <span className="text-xs font-semibold uppercase tracking-widest text-slate-400">{plan.seats} representatives included</span>}</div>
              <h2 className="mt-5 font-display text-2xl font-bold">{plan.name}</h2>
              <p className="mt-3 min-h-16 text-sm leading-relaxed text-slate-300">{plan.description}</p>
              <div className="mt-7"><span className="font-display text-4xl font-semibold tracking-tight">{dollars(plan.annual)}</span><span className="ml-2 text-sm text-slate-300">/ year</span></div>
              <p className="mt-2 text-sm text-slate-300">Or {dollars(plan.monthly)} billed monthly</p>
              <p className="mt-3 text-xs font-semibold text-[#56DAF0]">Save {dollars(plan.monthly * 12 - plan.annual)} annually · Up to {plan.seats} representatives</p>
              <ul className="my-7 flex-1 space-y-4 border-t border-white/10 pt-7">
                {plan.features.map((feature) => <li key={feature} className="flex gap-3 text-sm leading-relaxed text-slate-200"><span aria-hidden="true" className="text-[#56DAF0]">✓</span>{feature}</li>)}
              </ul>
              <ButtonLink href={`/join?plan=${plan.slug}`} variant={recommended ? "filled" : "outline"} className="w-full">Apply for {plan.name} <span aria-hidden="true">↗</span></ButtonLink>
            </article>
          );
        })}
      </div>
      <p className="mt-5 text-xs leading-relaxed text-slate-400">All prices in USD, before any applicable taxes. Annual plans are billed once per year; monthly plans are billed each month. Applying does not charge your card.</p>

      <section aria-labelledby="founding-heading" className="mt-14 grid gap-8 rounded-2xl border border-[#22C8E5]/30 bg-[#003258]/40 p-7 sm:p-10 lg:grid-cols-[1fr_auto] lg:items-center">
        <div>
          <Badge tone="cyan">Dallas–Fort Worth founding cohort</Badge>
          <h2 id="founding-heading" className="mt-4 text-3xl font-semibold">Help shape what comes next.</h2>
          <p className="mt-4 max-w-2xl text-sm leading-relaxed text-slate-300">The first {FOUNDING_OFFER.limit} founding businesses receive Growth Alliance membership, permanent founding recognition, and a personal onboarding session — first-come, first-served.</p>
          <p className="mt-3 text-sm text-slate-300">Founding recognition stays with you. The introductory price applies to your first year only.</p>
        </div>
        <div className="lg:max-w-xs">
          <p><strong className="text-4xl font-semibold">{dollars(FOUNDING_OFFER.firstYear)}</strong><span className="ml-2 text-sm text-slate-300">first year</span></p>
          <p className="mt-2 text-sm text-slate-300">Renews at {dollars(FOUNDING_OFFER.renewal)}/year.</p>
          <ButtonLink href={`/join?plan=${FOUNDING_OFFER.slug}`} className="mt-6 w-full">Apply for Founding Membership</ButtonLink>
          <p className="mt-3 text-xs text-slate-400">Annual billing only. Limited to the first {FOUNDING_OFFER.limit} businesses.</p>
        </div>
      </section>

      <section aria-labelledby="membership-details" className="mt-16 grid gap-10 border-t border-white/10 pt-10 md:grid-cols-2">
        <div><h2 id="membership-details" className="text-xl font-semibold">Built on meaningful connections.</h2><p className="mt-3 text-sm leading-relaxed text-slate-300">Curated introductions depend on suitable matches and mutual interest. Membership does not guarantee leads, contracts, or revenue.</p></div>
        <div><h2 className="text-xl font-semibold">Need something more tailored?</h2><p className="mt-3 text-sm leading-relaxed text-slate-300">Premium events, certification programs, consulting, custom automation, and sponsorships are priced separately.</p><Link href="/contact" className="mt-4 inline-block text-sm font-semibold text-[#56DAF0] hover:underline">Talk with us about partnerships →</Link></div>
      </section>
    </div>
  );
}
