"use client";

import { useState } from "react";
import { ButtonLink } from "@/components/ui/Button";

const examples = [
  { sector: "Construction", need: "Electrical work for a school renovation", partner: "Commercial electrician", city: "Fort Worth, TX", reason: "This crew installs lighting in occupied schools and serves your project area." },
  { sector: "Technology", need: "Security testing for a software launch", partner: "Cybersecurity consultant", city: "Plano, TX", reason: "This team tests cloud applications and can work with developers during release planning." },
  { sector: "Logistics", need: "Cold storage near DFW Airport", partner: "Refrigerated warehouse", city: "Irving, TX", reason: "This facility stores perishable goods and offers airport pickup for incoming shipments." },
];

export function MatchPreview() {
  const [index, setIndex] = useState(0);
  const example = examples[index];
  return (
    <section className="match-lead">
      <div className="mx-auto grid max-w-7xl items-center gap-12 lg:grid-cols-2">
        <div>
          <p className="evo-kicker">Business network · Dallas–Fort Worth</p>
          <h1>Find the right partners. <span>Build bigger opportunities.</span></h1>
          <p className="max-w-xl text-lg leading-relaxed text-slate-300">EVOALLIANCE helps businesses find partners for a project, exchange referrals and team up on contracts in North Texas and nationwide.</p>
          <div className="mt-8 flex flex-wrap items-center gap-6">
            <ButtonLink href="/membership" size="lg">Explore membership <span aria-hidden="true">→</span></ButtonLink>
            <a className="py-3 font-semibold hover:text-cyan" href="#member-advantages">See how it works ↓</a>
          </div>
        </div>
        <div className="match-preview">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-xl font-bold">Partner matching</h2>
            <span className="text-sm text-slate-300">Interactive example</span>
          </div>
          <div role="group" aria-label="Try a different industry" className="mt-6 flex flex-wrap gap-1">
            {examples.map(({ sector }, i) => (
              <button key={sector} type="button" aria-pressed={index === i} onClick={() => setIndex(i)}>{sector}</button>
            ))}
          </div>
          <div aria-live="polite" aria-atomic="true">
            <div className="match-request">
              <p className="evo-kicker">Your project needs</p>
              <p className="mt-1 text-lg font-semibold">{example.need}</p>
            </div>
            <div className="match-result">
              <p className="evo-kicker">Suggested partner</p>
              <h3 className="mt-2 font-display text-2xl font-bold">{example.partner}</h3>
              <p className="mt-1 text-sm">{example.city}</p>
              <p className="mt-5 border-t border-slate-300 pt-4"><strong>Why you match</strong><br />{example.reason}</p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
