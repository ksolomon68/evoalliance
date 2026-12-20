"use client";

import { useActionState } from "react";
import { login, type FormState } from "@/app/actions/auth";
import { Button } from "@/components/ui/Button";

export function LoginForm({ next }: { next?: string } = {}) {
  const [state, action, pending] = useActionState<FormState, FormData>(
    login,
    undefined,
  );

  return (
    <form action={action} className="flex flex-col gap-4">
      {next && <input type="hidden" name="next" value={next} />}
      <div>
        <label htmlFor="Login-email" className="mb-1 block text-sm font-semibold text-text-muted">
          Email
        </label>
        <input
          type="email"
          id="Login-email" autoComplete="username" name="email"
          required
          className="evo-field"
        />
      </div>

      <div>
        <label htmlFor="Login-password" className="mb-1 block text-sm font-semibold text-text-muted">
          Password
        </label>
        <input
          type="password"
          id="Login-password" autoComplete="current-password" name="password"
          required
          className="evo-field"
        />
      </div>

      {state?.error && <p role="alert" className="text-sm text-rose-300">{state.error}</p>}

      <Button type="submit" disabled={pending} className="mt-2 w-full">
        {pending ? "Signing in..." : "Log In"}
      </Button>
    </form>
  );
}
