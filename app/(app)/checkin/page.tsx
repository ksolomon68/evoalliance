import { requireOrg } from "@/lib/auth/session";
import { safeQuery } from "@/lib/db/mysql";
import { checkInEventAttendee } from "@/app/actions/parity-features";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";

export default async function EventCheckInPage() {
  const org = await requireOrg();

  const [{ rows: events }, { rows: registrations }] = await Promise.all([
    safeQuery<{ id: string; title: string; starts_at: string | Date; location: string | null }>(
      "SELECT id, title, starts_at, location FROM events WHERE org_id = ? ORDER BY starts_at DESC LIMIT 10",
      [org.id]
    ),
    safeQuery<{
      id: string;
      event_id: string;
      attended_at: string | Date | null;
      business_name: string;
      contact_name: string | null;
      event_title: string;
    }>(
      `SELECT er.id, er.event_id, er.attended_at, m.business_name, m.contact_name, e.title as event_title
       FROM event_registrations er
       INNER JOIN members m ON m.id = er.member_id
       INNER JOIN events e ON e.id = er.event_id
       WHERE er.org_id = ?
       ORDER BY e.starts_at DESC, m.business_name ASC
       LIMIT 100`,
      [org.id]
    ),
  ]);

  const checkedInCount = registrations.filter((r) => Boolean(r.attended_at)).length;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Badge tone="cyan">Event Operations · QR &amp; Roster Check-In</Badge>
          <h1 className="mt-2 font-display text-2xl font-bold text-white">
            Event Attendance &amp; QR Check-In Console
          </h1>
          <p className="mt-1 text-sm text-slate-300">
            Track live check-ins across {events.length} Alliance event(s) —{" "}
            <strong className="text-[#22C8E5]">
              {checkedInCount} / {registrations.length}
            </strong>{" "}
            checked in.
          </p>
        </div>
      </div>

      <Card>
        <div className="divide-y divide-white/10">
          {registrations.map((reg) => {
            const checkedIn = Boolean(reg.attended_at);
            const passCode = `EVO-${reg.id.slice(0, 8).toUpperCase()}`;
            return (
              <div
                key={reg.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3.5 text-sm"
              >
                <div>
                  <div className="font-semibold text-white">
                    {reg.business_name}
                    {reg.contact_name ? ` — ${reg.contact_name}` : ""}
                  </div>
                  <div className="text-xs text-slate-400">
                    {reg.event_title} · Pass:{" "}
                    <span className="font-mono text-[#22C8E5]">{passCode}</span>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <Badge tone={checkedIn ? "green" : "amber"}>
                    {checkedIn ? "CHECKED IN" : "REGISTERED"}
                  </Badge>
                  <form action={checkInEventAttendee.bind(null, reg.id)}>
                    <Button
                      type="submit"
                      size="sm"
                      variant={checkedIn ? "outline" : "filled"}
                    >
                      {checkedIn ? "Undo Check-In" : "Check In"}
                    </Button>
                  </form>
                </div>
              </div>
            );
          })}
          {registrations.length === 0 && (
            <p className="py-6 text-xs text-slate-400">
              No event registrations recorded yet. Create an event under Alliance Events to enable live check-in.
            </p>
          )}
        </div>
      </Card>
    </div>
  );
}
