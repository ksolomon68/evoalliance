import { requireMember } from "@/lib/auth/session";
import { safeQuery } from "@/lib/db/mysql";
import { MilestoneRequestForm } from "@/components/portal/MilestoneRequestForm";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";

export default async function PortalMilestonesPage() {
  const member = await requireMember();

  const { rows: requests } = await safeQuery<{
    id: string;
    milestone_type: string;
    title: string;
    preferred_date: string | Date;
    location: string;
    expected_guests: number | null;
    status: string;
  }>(
    "SELECT id, milestone_type, title, preferred_date, location, expected_guests, status FROM milestone_requests WHERE member_id = ? AND org_id = ? ORDER BY created_at DESC",
    [member.id, member.orgId]
  );

  return (
    <div className="flex flex-col gap-8">
      <div>
        <h1 className="font-display text-2xl font-bold text-white">
          Ribbon Cuttings &amp; Business Milestones
        </h1>
        <p className="mt-1 text-sm text-slate-300">
          Schedule official ribbon cuttings, grand openings, and executive showcases with EVOALLIANCE.
        </p>
      </div>

      <MilestoneRequestForm />

      <Card>
        <h2 className="font-display text-lg font-bold text-white">
          Your Milestone Requests ({requests.length})
        </h2>
        <div className="mt-4 divide-y divide-white/10">
          {requests.map((r) => (
            <div
              key={r.id}
              className="flex flex-wrap items-center justify-between gap-2 py-3 text-xs"
            >
              <div>
                <div className="font-semibold text-white">{r.title}</div>
                <div className="text-slate-400">
                  {r.milestone_type.replace(/_/g, " ")} ·{" "}
                  {new Date(r.preferred_date).toLocaleDateString()} · {r.location}
                </div>
              </div>
              <Badge
                tone={
                  r.status === "scheduled" || r.status === "completed"
                    ? "green"
                    : r.status === "pending"
                      ? "amber"
                      : "cyan"
                }
              >
                {r.status.toUpperCase()}
              </Badge>
            </div>
          ))}
          {requests.length === 0 && (
            <p className="py-4 text-xs text-slate-400">
              No milestone requests submitted yet.
            </p>
          )}
        </div>
      </Card>
    </div>
  );
}
