"use client";

import { useActionState } from "react";
import { submitCommunityStory, type FormState } from "@/app/actions/parity-features";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";

export function StorySubmissionForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(
    submitCommunityStory,
    undefined
  );

  const inputCls =
    "w-full rounded-lg border border-card-border bg-obsidian px-3.5 py-2 text-sm text-white outline-none focus:border-[#22C8E5]";

  return (
    <Card>
      <h2 className="font-display text-lg font-bold text-white">
        Submit a Member Spotlight or Business Story
      </h2>
      <p className="mt-1 text-xs text-slate-400">
        Share contract wins, company expansions, community impact, or strategic partnerships. Submissions are reviewed by Alliance Leadership before publishing.
      </p>

      <form action={action} className="mt-4 flex flex-col gap-3.5">
        <div className="grid gap-3.5 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-300">
              Headline *
            </label>
            <input
              name="title"
              required
              placeholder="Expanding Operations Across Dallas-Fort Worth"
              className={inputCls}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-300">
              Story Category
            </label>
            <select name="category" defaultValue="member_spotlight" className={inputCls}>
              <option value="member_spotlight">Member Spotlight</option>
              <option value="partnership_win">Strategic Partnership Win</option>
              <option value="milestone">Business Milestone</option>
              <option value="innovation">AI &amp; Technology Innovation</option>
              <option value="community_impact">Community Impact</option>
            </select>
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-300">
            Short Summary *
          </label>
          <input
            name="summary"
            required
            placeholder="One-sentence executive summary of the milestone..."
            className={inputCls}
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-300">
            Full Story *
          </label>
          <textarea
            name="body"
            rows={4}
            required
            placeholder="Share key details, collaborators, and impact..."
            className={inputCls}
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-300">
            Featured Image URL (HTTPS, optional)
          </label>
          <input name="imageUrl" placeholder="https://..." className={inputCls} />
        </div>

        {state?.error && <p className="text-xs text-rose-400">{state.error}</p>}
        {state?.success && (
          <p className="text-xs text-emerald-300">
            Story submitted for Alliance Administrator review.
          </p>
        )}

        <Button type="submit" disabled={pending} size="sm" className="w-fit">
          {pending ? "Submitting..." : "Submit Story for Review"}
        </Button>
      </form>
    </Card>
  );
}
