"use client";

import { useActionState } from "react";
import { sendDirectMessage, type FormState } from "@/app/actions/network";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";

export function DirectMessageComposer({
  peers,
}: {
  peers: { id: string; business_name: string }[];
}) {
  const [state, action, pending] = useActionState<FormState, FormData>(
    sendDirectMessage,
    undefined
  );

  const inputCls =
    "w-full rounded-lg border border-card-border bg-obsidian px-3.5 py-2 text-sm text-white outline-none focus:border-[#22C8E5]";

  return (
    <Card>
      <h2 className="font-display text-lg font-bold text-white">
        New Private Business Message
      </h2>
      <p className="mt-1 text-xs text-slate-400">
        Direct messages respect member privacy preferences and are visible only to the participating organizations.
      </p>

      <form action={action} className="mt-4 flex flex-col gap-3.5">
        <div className="grid gap-3.5 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-300">
              Recipient Organization *
            </label>
            <select name="recipientMemberId" required className={inputCls}>
              <option value="">Choose member...</option>
              {peers.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.business_name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-300">
              Subject *
            </label>
            <input
              name="subject"
              required
              placeholder="Teaming discussion for DFW municipal RFP"
              className={inputCls}
            />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-300">
            Message *
          </label>
          <textarea
            name="body"
            rows={3}
            required
            placeholder="Write a concise executive introduction or collaboration proposal..."
            className={inputCls}
          />
        </div>

        {state?.error && <p className="text-xs text-rose-400">{state.error}</p>}
        {state?.success && (
          <p className="text-xs text-emerald-300">Message delivered.</p>
        )}

        <Button type="submit" disabled={pending} size="sm" className="w-fit">
          {pending ? "Sending..." : "Send Message"}
        </Button>
      </form>
    </Card>
  );
}
