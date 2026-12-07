"use client";

import { useActionState } from "react";
import { askBoltConcierge, type FormState } from "@/app/actions/readiness-and-ecosystem";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";

const SAMPLE_PROMPTS = [
  "I own a construction company and want to pursue government contracts while reducing my administrative workload.",
  "How should we position our profile to attract strategic subcontracting and referral partners in DFW?",
  "We want to prepare our leadership team for AI adoption and automate manual client intake.",
];

export function BoltHubConsole() {
  const [state, action, pending] = useActionState<FormState, FormData>(
    askBoltConcierge,
    undefined
  );

  return (
    <Card className="border-[#22C8E5]/35">
      <h2 className="font-display text-lg font-bold text-white">
        Describe Your Strategic Objective
      </h2>
      <p className="mt-1 text-xs text-slate-400">
        Bolt evaluates your authorized EVOALLIANCE Business Profile, live peer matches, and Opportunity Center records using transparent deterministic routing. External LLM synthesis remains disabled until explicitly configured.
      </p>

      <form action={action} className="mt-4 flex flex-col gap-3">
        <textarea
          name="prompt"
          rows={3}
          required
          placeholder={SAMPLE_PROMPTS[0]}
          className="w-full rounded-xl border border-card-border bg-obsidian px-4 py-3 text-sm text-white outline-none focus:border-[#22C8E5]"
        />
        {state?.error && <p className="text-xs text-rose-400">{state.error}</p>}
        <Button type="submit" disabled={pending} size="sm" className="w-fit">
          {pending ? "Analyzing Profile & Ecosystem..." : "⚡ Generate Action Plan"}
        </Button>
      </form>
    </Card>
  );
}
