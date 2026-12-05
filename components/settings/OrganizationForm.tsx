"use client";

import { useActionState } from "react";
import { updateOrganization, type FormState } from "@/app/actions/organization";
import { Button } from "@/components/ui/Button";

export function OrganizationForm({
  defaultName,
  defaultColor,
  defaultRegion = "Dallas-Fort Worth, TX",
  defaultAdvocacyEnabled = true,
  canEdit,
}: {
  defaultName: string;
  defaultColor: string;
  defaultRegion?: string;
  defaultAdvocacyEnabled?: boolean;
  canEdit: boolean;
}) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(
    updateOrganization,
    undefined
  );

  return (
    <form action={formAction} className="flex max-w-lg flex-col gap-4">
      <div>
        <label className="mb-1 block text-xs font-semibold text-slate-300">
          Alliance / Chapter Name
        </label>
        <input
          name="name"
          required
          disabled={!canEdit}
          defaultValue={defaultName}
          className="w-full rounded-lg border border-card-border bg-obsidian px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#22C8E5] disabled:opacity-50"
        />
      </div>

      <div>
        <label className="mb-1 block text-xs font-semibold text-slate-300">
          Primary Market / Region
        </label>
        <input
          name="marketRegion"
          required
          disabled={!canEdit}
          defaultValue={defaultRegion}
          className="w-full rounded-lg border border-card-border bg-obsidian px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#22C8E5] disabled:opacity-50"
        />
      </div>

      <div>
        <label className="mb-1 block text-xs font-semibold text-slate-300">
          Primary Brand Hex Color
        </label>
        <input
          type="color"
          name="primaryColor"
          disabled={!canEdit}
          defaultValue={defaultColor || "#003258"}
          className="h-10 w-20 rounded-lg border border-card-border bg-obsidian disabled:opacity-50"
        />
      </div>

      <label className="flex items-center gap-2.5 rounded-xl border border-white/10 bg-[#06213B] p-3 text-xs text-slate-200">
        <input
          type="checkbox"
          name="advocacyEnabled"
          disabled={!canEdit}
          defaultChecked={defaultAdvocacyEnabled}
          className="accent-[#22C8E5]"
        />
        <span>Enable Policy &amp; Market Watch module in navigation</span>
      </label>

      {!canEdit && (
        <p className="text-xs text-slate-400">
          Only Alliance Executives and Administrators can modify Alliance settings.
        </p>
      )}
      {state?.error && <p className="text-sm text-rose-400">{state.error}</p>}
      {state?.success && <p className="text-sm text-emerald-300">Settings saved.</p>}

      {canEdit && (
        <Button type="submit" disabled={pending} className="w-fit">
          {pending ? "Saving..." : "Save Alliance Settings"}
        </Button>
      )}
    </form>
  );
}
