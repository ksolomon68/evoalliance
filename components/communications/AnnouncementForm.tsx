"use client";

import { useActionState } from "react";
import { publishAnnouncement, type FormState } from "@/app/actions/parity-features";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";

export function AnnouncementForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(
    publishAnnouncement,
    undefined
  );

  const inputCls =
    "w-full rounded-lg border border-card-border bg-obsidian px-3.5 py-2 text-sm text-white outline-none focus:border-[#22C8E5]";

  return (
    <Card>
      <h2 className="font-display text-lg font-bold text-white">
        Compose Alliance Broadcast
      </h2>
      <p className="mt-1 text-xs text-slate-400">
        Publish in-app updates or send targeted email digests via your configured EVOALLIANCE mailbox (`alliance@evobrand.net`).
      </p>

      <form action={action} className="mt-4 flex flex-col gap-3.5">
        <div className="grid gap-3.5 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-300">
              Subject / Headline *
            </label>
            <input
              name="subject"
              required
              placeholder="DFW Executive Matchmaking & Procurement Briefing"
              className={inputCls}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-300">
              Target Audience Segment
            </label>
            <select name="audience" defaultValue="all_active" className={inputCls}>
              <option value="all_active">All Active Alliance Members</option>
              <option value="founding_cohort">Founding Cohort Members</option>
              <option value="pending_members">Pending Applications</option>
              <option value="board_leadership">Leadership Council / Board</option>
            </select>
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-300">
            Message Body *
          </label>
          <textarea
            name="body"
            rows={4}
            required
            placeholder="Share executive updates, upcoming roundtable reminders, or curated opportunities..."
            className={inputCls}
          />
        </div>

        <label className="flex items-center gap-2 text-xs text-slate-200">
          <input type="checkbox" name="sendEmail" className="accent-[#22C8E5]" />
          <span>Also deliver via live SMTP email (`alliance@evobrand.net`) to matched segment</span>
        </label>

        {state?.error && <p className="text-xs text-rose-400">{state.error}</p>}
        {state?.success && (
          <p className="text-xs text-emerald-300">
            {state.message || "Broadcast published."}
          </p>
        )}

        <Button type="submit" disabled={pending} size="sm" className="w-fit">
          {pending ? "Publishing..." : "Publish Broadcast"}
        </Button>
      </form>
    </Card>
  );
}
