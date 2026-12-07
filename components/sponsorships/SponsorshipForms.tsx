"use client";

import { useActionState } from "react";
import {
  createSponsorshipPackage,
  recordSponsorCommitment,
  type FormState,
} from "@/app/actions/parity-features";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";

export function SponsorshipForms({
  packages,
}: {
  packages: { id: string; name: string }[];
}) {
  const [pkgState, pkgAction, pkgPending] = useActionState<FormState, FormData>(
    createSponsorshipPackage,
    undefined
  );
  const [comState, comAction, comPending] = useActionState<FormState, FormData>(
    recordSponsorCommitment,
    undefined
  );

  const inputCls =
    "w-full rounded-lg border border-card-border bg-obsidian px-3 py-2 text-sm text-white outline-none focus:border-[#22C8E5]";

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card>
        <h2 className="font-display text-lg font-bold text-white">
          Create Sponsorship Package
        </h2>
        <form action={pkgAction} className="mt-4 flex flex-col gap-3">
          <input
            name="name"
            required
            placeholder="Executive Roundtable Title Sponsor"
            className={inputCls}
          />
          <div className="grid grid-cols-3 gap-3">
            <select name="tierLevel" defaultValue="event" className={inputCls}>
              <option value="title">Title</option>
              <option value="platinum">Platinum</option>
              <option value="gold">Gold</option>
              <option value="event">Event</option>
              <option value="community">Community</option>
            </select>
            <input
              type="number"
              name="price"
              min="0"
              step="50"
              placeholder="Price ($ TBD)"
              className={inputCls}
            />
            <input
              type="number"
              name="slotsTotal"
              min="1"
              defaultValue="4"
              placeholder="Slots"
              className={inputCls}
            />
          </div>
          <textarea
            name="deliverables"
            rows={2}
            placeholder="Keynote intro, logo placement, 4 VIP seats, attendee list..."
            className={inputCls}
          />
          {pkgState?.error && <p className="text-xs text-rose-400">{pkgState.error}</p>}
          {pkgState?.success && (
            <p className="text-xs text-emerald-300">Sponsorship package created.</p>
          )}
          <Button type="submit" disabled={pkgPending} size="sm" className="w-fit">
            {pkgPending ? "Saving..." : "Create Package"}
          </Button>
        </form>
      </Card>

      <Card>
        <h2 className="font-display text-lg font-bold text-white">
          Record Sponsor Commitment
        </h2>
        <form action={comAction} className="mt-4 flex flex-col gap-3">
          <select name="packageId" required className={inputCls}>
            <option value="">Choose sponsorship package...</option>
            {packages.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <input
            name="sponsorName"
            required
            placeholder="Sponsor Organization Name"
            className={inputCls}
          />
          <div className="grid grid-cols-2 gap-3">
            <input
              type="number"
              name="amount"
              min="0"
              step="50"
              placeholder="Committed Amount ($)"
              className={inputCls}
            />
            <select name="status" defaultValue="committed" className={inputCls}>
              <option value="inquiry">Inquiry</option>
              <option value="committed">Committed</option>
              <option value="paid">Paid</option>
              <option value="completed">Completed</option>
            </select>
          </div>
          {comState?.error && <p className="text-xs text-rose-400">{comState.error}</p>}
          {comState?.success && (
            <p className="text-xs text-emerald-300">Sponsor commitment logged.</p>
          )}
          <Button
            type="submit"
            disabled={comPending}
            size="sm"
            variant="outline"
            className="w-fit"
          >
            {comPending ? "Saving..." : "Log Sponsor"}
          </Button>
        </form>
      </Card>
    </div>
  );
}
