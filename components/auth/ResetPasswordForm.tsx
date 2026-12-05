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
          <label className="mb-1 block text-xs font-semibold text-slate-300">
            New Password
          </label>
          <input
            type="password"
            name="password"
            minLength={8}
            required
            placeholder="Minimum 8 characters"
            className="w-full rounded-lg border border-card-border bg-obsidian px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#22C8E5]"
          />
        </div>
        {confState?.error && (
          <p className="text-sm text-rose-400">{confState.error}</p>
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
        <label className="mb-1 block text-xs font-semibold text-slate-300">
          Business Email
        </label>
        <input
          type="email"
          name="email"
          required
          placeholder="you@company.com"
          className="w-full rounded-lg border border-card-border bg-obsidian px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#22C8E5]"
        />
      </div>

      {reqState?.success && (
        <p className="text-xs leading-relaxed text-emerald-300">
          If that email is registered with EVOAlliance, a single-use reset link has been queued.
        </p>
      )}
      {reqState?.error && (
        <p className="text-sm text-rose-400">{reqState.error}</p>
      )}

      <Button type="submit" disabled={reqPending} className="mt-2 w-full">
        {reqPending ? "Sending..." : "Send Reset Link"}
      </Button>
    </form>
  );
}
