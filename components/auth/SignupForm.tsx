"use client";

import { useActionState } from "react";
import { signup, type FormState } from "@/app/actions/auth";
import { Button } from "@/components/ui/Button";

export function SignupForm({
  planTier = "enterprise",
}: {
  planTier?: "starter" | "professional" | "enterprise";
}) {
  const [state, action, pending] = useActionState<FormState, FormData>(
    signup,
    undefined
  );

  return (
    <form action={action} className="flex flex-col gap-4">
      <input type="hidden" name="planTier" value={planTier} />

      <div>
        <label className="mb-1 block text-xs font-semibold text-slate-300">
          Alliance / Chapter Name
        </label>
        <input
          name="chamberName"
          required
          defaultValue="EVOALLIANCE"
          className="w-full rounded-lg border border-card-border bg-obsidian px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#22C8E5]"
        />
      </div>

      <div>
        <label className="mb-1 block text-xs font-semibold text-slate-300">
          Administrator Email
        </label>
        <input
          type="email"
          name="email"
          required
          placeholder="admin@evoalliance.com"
          className="w-full rounded-lg border border-card-border bg-obsidian px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#22C8E5]"
        />
      </div>

      <div>
        <label className="mb-1 block text-xs font-semibold text-slate-300">
          Password
        </label>
        <input
          type="password"
          name="password"
          required
          minLength={8}
          placeholder="At least 8 characters"
          className="w-full rounded-lg border border-card-border bg-obsidian px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#22C8E5]"
        />
      </div>

      {state?.error && <p className="text-sm text-rose-400">{state.error}</p>}

      <Button type="submit" disabled={pending} className="mt-2 w-full">
        {pending ? "Initializing Console..." : "Initialize Alliance Console"}
      </Button>
    </form>
  );
}
