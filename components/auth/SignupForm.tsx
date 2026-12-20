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
        <label htmlFor="Signup-chamberName" className="mb-1 block text-sm font-semibold text-slate-300">
          Alliance / Chapter Name
        </label>
        <input
          id="Signup-chamberName" autoComplete="organization" name="chamberName"
          required
          defaultValue="EVOALLIANCE"
          className="evo-field"
        />
      </div>

      <div>
        <label htmlFor="Signup-email" className="mb-1 block text-sm font-semibold text-slate-300">
          Administrator Email
        </label>
        <input
          type="email"
          id="Signup-email" autoComplete="email" name="email"
          required
          placeholder="admin@evoalliance.com"
          className="evo-field"
        />
      </div>

      <div>
        <label htmlFor="Signup-password" className="mb-1 block text-sm font-semibold text-slate-300">
          Password
        </label>
        <input
          type="password"
          id="Signup-password" autoComplete="new-password" name="password"
          required
          minLength={8}
          placeholder="At least 8 characters"
          className="evo-field"
        />
      </div>

      {state?.error && <p role="alert" className="text-sm text-rose-300">{state.error}</p>}

      <Button type="submit" disabled={pending} className="mt-2 w-full">
        {pending ? "Initializing Console..." : "Initialize Alliance Console"}
      </Button>
    </form>
  );
}
