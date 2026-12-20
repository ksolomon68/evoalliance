"use client";

import { useActionState } from "react";
import {
  requestPasswordReset,
  confirmPasswordReset,
  type FormState,
} from "@/app/actions/auth";
import { Button } from "@/components/ui/Button";

export function ResetPasswordForm({ token }: { token?: string }) {
  const [reqState, reqAction, reqPending] = useActionState<FormState, FormData>(
    requestPasswordReset,
    undefined
  );
  const [confState, confAction, confPending] = useActionState<
    FormState,
    FormData
  >(confirmPasswordReset, undefined);

  if (token) {
    return (
      <form action={confAction} className="flex flex-col gap-4">
        <input type="hidden" name="token" value={token} />
        <div>
          <label htmlFor="ResetPassword-password" className="mb-1 block text-sm font-semibold text-slate-300">
            New Password
          </label>
          <input
            type="password"
            id="ResetPassword-password" autoComplete="new-password" name="password"
            minLength={8}
            required
            placeholder="Minimum 8 characters"
            className="evo-field"
          />
        </div>
        {confState?.error && (
          <p role="alert" className="text-sm text-rose-300">{confState.error}</p>
        )}
        <Button type="submit" disabled={confPending} className="mt-2 w-full">
          {confPending ? "Updating..." : "Update Password"}
        </Button>
      </form>
    );
  }

  return (
    <form action={reqAction} className="flex flex-col gap-4">
      <div>
        <label htmlFor="ResetPassword-email" className="mb-1 block text-sm font-semibold text-slate-300">
          Business Email
        </label>
        <input
          type="email"
          id="ResetPassword-email" autoComplete="email" name="email"
          required
          placeholder="you@company.com"
          className="evo-field"
        />
      </div>

      {reqState?.success && (
        <p role="status" className="text-sm leading-relaxed text-emerald-300">
          If that email is registered with EVOALLIANCE, a single-use reset link has been queued.
        </p>
      )}
      {reqState?.error && (
        <p role="alert" className="text-sm text-rose-300">{reqState.error}</p>
      )}

      <Button type="submit" disabled={reqPending} className="mt-2 w-full">
        {reqPending ? "Sending..." : "Send Reset Link"}
      </Button>
    </form>
  );
}
