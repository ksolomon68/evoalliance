import { requireOrg } from "@/lib/auth/session";
import { safeQuery } from "@/lib/db/mysql";
import { updateMilestoneStatus } from "@/app/actions/parity-features";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";

export default async function MilestonesAdminPage() {
  const org = await requireOrg();

  const { rows: items } = await safeQuery<{
    id: string;
    milestone_type: string;
    title: string;
    preferred_date: string | Date;
    location: string;
    expected_guests: number | null;
    notes: string | null;
    status: string;
    business_name: string;
  }>(
    `SELECT mr.id, mr.milestone_type, mr.title, mr.preferred_date, mr.location,
            mr.expected_guests, mr.notes, mr.status, m.business_name
     FROM milestone_requests mr
     INNER JOIN members m ON m.id = mr.member_id
     WHERE mr.org_id = ?
     ORDER BY FIELD(mr.status, 'pending', 'approved', 'scheduled', 'completed', 'declined'), mr.preferred_date ASC`,
    [org.id]
  );

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-white">
          Ribbon Cuttings &amp; Milestone Requests
        </h1>
        <p className="mt-1 text-sm text-slate-300">
          Review, approve, and schedule member ribbon cuttings, grand openings, and executive showcases.
        </p>
      </div>

      <Card>
        <div className="divide-y divide-white/10">
          {items.map((item) => (
            <div
              key={item.id}
              className="flex flex-col justify-between gap-3 py-4 sm:flex-row sm:items-center"
            >
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="cyan">
                    {item.milestone_type.replace(/_/g, " ").toUpperCase()}
                  </Badge>
                  <Badge
                    tone={
                      item.status === "scheduled" || item.status === "completed"
                        ? "green"
                        : item.status === "pending"
                          ? "amber"
                          : "muted"
                    }
                  >
                    {item.status.toUpperCase()}
                  </Badge>
                </div>
                <div className="mt-1.5 font-semibold text-white">
                  {item.title} — <span className="text-[#22C8E5]">{item.business_name}</span>
                </div>
                <div className="text-xs text-slate-400">
                  {new Date(item.preferred_date).toLocaleDateString()} · {item.location} · Est.{" "}
                  {item.expected_guests ?? 25} guests
                </div>
                {item.notes && (
                  <p className="mt-1 text-xs text-slate-300">{item.notes}</p>
                )}
              </div>

              <div className="flex flex-wrap gap-2">
                {item.status === "pending" && (
                  <form action={updateMilestoneStatus.bind(null, item.id, "approved")}>
                    <Button type="submit" size="sm">
                      Approve
                    </Button>
                  </form>
                )}
                {item.status !== "scheduled" && item.status !== "completed" && (
                  <form action={updateMilestoneStatus.bind(null, item.id, "scheduled")}>
                    <Button type="submit" size="sm" variant="outline">
                      Mark Scheduled
                    </Button>
                  </form>
                )}
                {item.status !== "completed" && (
                  <form action={updateMilestoneStatus.bind(null, item.id, "completed")}>
                    <Button type="submit" size="sm" variant="ghost">
                      Complete
                    </Button>
                  </form>
                )}
              </div>
            </div>
          ))}
          {items.length === 0 && (
            <p className="py-6 text-xs text-slate-400">
              No ribbon cutting or milestone requests submitted yet.
            </p>
          )}
        </div>
      </Card>
    </div>
  );
}
