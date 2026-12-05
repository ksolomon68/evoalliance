"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/Button";
import { createEvent, type FormState } from "@/app/actions/events";

const EVENT_TYPE_OPTIONS = [
  { value: "executive_roundtable", label: "Executive Roundtable" },
  { value: "strategic_networking", label: "Strategic Networking Session" },
  { value: "business_matchmaking", label: "Business Matchmaking Event" },
  { value: "govcon_workshop", label: "Government Contracting Workshop" },
  { value: "ai_workshop", label: "AI Implementation Workshop" },
  { value: "procurement_readiness", label: "Procurement Readiness Session" },
  { value: "business_showcase", label: "Business Showcase" },
  { value: "partner_hosted", label: "Partner-Hosted Event" },
  { value: "founding_gathering", label: "Founding Member Gathering" },
  { value: "general", label: "General Alliance Briefing" },
];

export function EventForm() {
  const [state, formAction, pending] = useActionState<FormState, FormData>(
    createEvent,
    undefined
  );

  return (
    <form action={formAction} className="flex max-w-xl flex-col gap-4">
      <div>
        <label className="mb-1 block text-xs font-semibold text-slate-300">
          Event Title *
        </label>
        <input
          name="title"
          required
          placeholder="DFW Executive Matchmaking & Procurement Roundtable"
          className="w-full rounded-lg border border-card-border bg-obsidian px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#22C8E5]"
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-300">
            Alliance Event Category
          </label>
          <select
            name="eventType"
            defaultValue="executive_roundtable"
            className="w-full rounded-lg border border-card-border bg-obsidian px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#22C8E5]"
          >
            {EVENT_TYPE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-300">
            Delivery Format
          </label>
          <select
            name="format"
            defaultValue="in_person"
            className="w-full rounded-lg border border-card-border bg-obsidian px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#22C8E5]"
          >
            <option value="in_person">In-Person</option>
            <option value="virtual">Virtual</option>
            <option value="hybrid">Hybrid</option>
          </select>
        </div>
      </div>

      <div>
        <label className="mb-1 block text-xs font-semibold text-slate-300">
          Executive Summary &amp; Objectives
        </label>
        <textarea
          name="description"
          rows={3}
          placeholder="Outline key takeaways, target attendees, and strategic networking focus..."
          className="w-full rounded-lg border border-card-border bg-obsidian px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#22C8E5]"
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-300">
            Venue / City (Dallas–Fort Worth or National)
          </label>
          <input
            name="location"
            placeholder="Las Colinas Executive Center, Irving, TX"
            className="w-full rounded-lg border border-card-border bg-obsidian px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#22C8E5]"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-300">
            Virtual Stream URL (if Virtual/Hybrid)
          </label>
          <input
            name="virtualUrl"
            placeholder="https://..."
            className="w-full rounded-lg border border-card-border bg-obsidian px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#22C8E5]"
          />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-300">
            Start Date &amp; Time *
          </label>
          <input
            type="datetime-local"
            name="startsAt"
            required
            className="w-full rounded-lg border border-card-border bg-obsidian px-3 py-2.5 text-sm text-white outline-none focus:border-[#22C8E5]"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-300">
            Registration Fee ($)
          </label>
          <input
            type="number"
            name="price"
            min="0"
            step="0.01"
            placeholder="0.00"
            className="w-full rounded-lg border border-card-border bg-obsidian px-3 py-2.5 text-sm text-white outline-none focus:border-[#22C8E5]"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-300">
            Seat Capacity
          </label>
          <input
            type="number"
            name="capacity"
            min="1"
            placeholder="40"
            className="w-full rounded-lg border border-card-border bg-obsidian px-3 py-2.5 text-sm text-white outline-none focus:border-[#22C8E5]"
          />
        </div>
      </div>

      <div className="flex flex-wrap gap-6 text-xs text-slate-300">
        <label className="flex items-center gap-2">
          <input type="checkbox" name="isPrivate" className="accent-[#22C8E5]" />
          <span>Private Member / Founding Cohort Only</span>
        </label>
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            name="sponsorshipAvailable"
            className="accent-[#22C8E5]"
          />
          <span>Open for Event Sponsorship</span>
        </label>
      </div>

      {state?.error && <p className="text-sm text-rose-400">{state.error}</p>}

      <Button type="submit" disabled={pending} className="w-fit">
        {pending ? "Publishing..." : "Publish Alliance Event"}
      </Button>
    </form>
  );
}
