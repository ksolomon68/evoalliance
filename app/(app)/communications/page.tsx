import { requireOrg } from "@/lib/auth/session";
import { safeQuery } from "@/lib/db/mysql";
import { AnnouncementForm } from "@/components/communications/AnnouncementForm";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";

export default async function CommunicationsHubPage() {
  const org = await requireOrg();

  const { rows: history } = await safeQuery<{
    id: string;
    subject: string;
    audience: string;
    body: string;
    send_email: number | boolean;
    recipients_count: number;
    created_at: string | Date;
  }>(
    "SELECT id, subject, audience, body, send_email, recipients_count, created_at FROM alliance_announcements WHERE org_id = ? ORDER BY created_at DESC LIMIT 30",
    [org.id]
  );

  return (
    <div className="flex flex-col gap-8">
      <div>
        <h1 className="font-display text-2xl font-bold text-white">
          Communications Hub
        </h1>
        <p className="mt-1 text-sm text-slate-300">
          Send segmented Alliance announcements, founding cohort updates, and executive digests.
        </p>
      </div>

      <AnnouncementForm />

      <Card>
        <h2 className="font-display text-lg font-bold text-white">
          Broadcast History ({history.length})
        </h2>
        <div className="mt-4 divide-y divide-white/10">
          {history.map((h) => (
            <div key={h.id} className="py-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-semibold text-white">{h.subject}</div>
                <div className="flex items-center gap-2">
                  <Badge tone="cyan">{h.audience.replace(/_/g, " ").toUpperCase()}</Badge>
                  <Badge tone={h.send_email ? "green" : "muted"}>
                    {h.send_email ? `EMAILED (${h.recipients_count})` : `IN-APP (${h.recipients_count})`}
                  </Badge>
                </div>
              </div>
              <p className="mt-1.5 text-xs text-slate-300">{h.body}</p>
              <div className="mt-1 text-[11px] text-slate-400">
                {new Date(h.created_at).toLocaleString()}
              </div>
            </div>
          ))}
          {history.length === 0 && (
            <p className="py-4 text-xs text-slate-400">No broadcasts sent yet.</p>
          )}
        </div>
      </Card>
    </div>
  );
}
