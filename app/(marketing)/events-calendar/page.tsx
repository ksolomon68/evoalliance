import { safeQuery } from "@/lib/db/mysql";
import { DEFAULT_ORG_SLUG } from "@/lib/auth/constants";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { ButtonLink } from "@/components/ui/Button";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Alliance Events",
};

const SUPPORTED_FORMATS = [
  "Executive Roundtables",
  "Strategic Networking Sessions",
  "Business Matchmaking Events",
  "Government Contracting Workshops",
  "AI Implementation Workshops",
  "Procurement Readiness Sessions",
  "Business Showcases",
  "Virtual & Hybrid Briefings",
  "Founding Member Gatherings",
];

export default async function PublicEventsCalendarPage() {
  const { rows: events } = await safeQuery<{
    id: string;
    title: string;
    description: string | null;
    location: string | null;
    starts_at: string | Date;
    price: number | null;
  }>(
    `SELECT e.id, e.title, e.description, e.location, e.starts_at, e.price
     FROM events e
     INNER JOIN organizations o ON o.id = e.org_id
     WHERE o.slug = ? AND e.starts_at >= NOW()
     ORDER BY e.starts_at ASC`,
    [DEFAULT_ORG_SLUG]
  );

  return (
    <div className="mx-auto max-w-7xl px-6 py-20 lg:px-8">
      <div className="max-w-3xl">
        <Badge tone="cyan">Alliance Events &amp; Executive Development</Badge>
        <h1 className="mt-3 font-display text-4xl font-extrabold text-white">
          High-Signal Programming Built for Decision-Makers
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-slate-300">
          EVOALLIANCE convenes curated executive roundtables, structured matchmaking sessions, procurement workshops, and applied AI briefings across Dallas–Fort Worth and virtual cohorts.
        </p>
      </div>

      <div className="mt-8 flex flex-wrap gap-2">
        {SUPPORTED_FORMATS.map((fmt) => (
          <span
            key={fmt}
            className="rounded-full border border-white/12 bg-[#06213B] px-3 py-1 text-xs text-slate-300"
          >
            {fmt}
          </span>
        ))}
      </div>

      <div className="mt-10 grid gap-5 md:grid-cols-2">
        {events.map((ev) => (
          <Card key={ev.id} className="flex flex-col justify-between">
            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-[#22C8E5]">
                {new Date(ev.starts_at).toLocaleString("en-US", {
                  weekday: "short",
                  month: "short",
                  day: "numeric",
                  year: "numeric",
                  hour: "numeric",
                  minute: "2-digit",
                })}
              </div>
              <h2 className="mt-2 font-display text-xl font-bold text-white">
                {ev.title}
              </h2>
              {ev.location && (
                <div className="mt-1 text-xs text-slate-400">{ev.location}</div>
              )}
              {ev.description && (
                <p className="mt-3 text-xs leading-relaxed text-slate-300">
                  {ev.description}
                </p>
              )}
            </div>
            <div className="mt-5 flex items-center justify-between border-t border-white/10 pt-4">
              <span className="font-mono text-xs text-slate-300">
                {ev.price && Number(ev.price) > 0
                  ? `$${Number(ev.price).toFixed(2)}`
                  : "Included with Eligible Membership"}
              </span>
              <ButtonLink href="/portal/events" size="sm" variant="outline">
                Member RSVP →
              </ButtonLink>
            </div>
          </Card>
        ))}

        {events.length === 0 && (
          <Card className="col-span-full border-dashed border-white/20 py-12 text-center">
            <Badge tone="amber">Placeholder — Upcoming Calendar</Badge>
            <p className="mt-3 text-base font-bold text-white">
              Inaugural Dallas–Fort Worth Alliance Events Calendar Pending Publication
            </p>
            <p className="mx-auto mt-1.5 max-w-xl text-xs text-slate-300">
              Upcoming executive roundtables, matchmaking sessions, and workshops published by Alliance Leadership appear here automatically.
            </p>
          </Card>
        )}
      </div>
    </div>
  );
}
