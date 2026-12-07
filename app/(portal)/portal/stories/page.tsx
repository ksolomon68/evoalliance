import { requireMember } from "@/lib/auth/session";
import { safeQuery } from "@/lib/db/mysql";
import { StorySubmissionForm } from "@/components/portal/StorySubmissionForm";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";

export default async function PortalStoriesPage() {
  const member = await requireMember();

  const [{ rows: published }, { rows: mine }] = await Promise.all([
    safeQuery<{
      id: string;
      title: string;
      category: string;
      summary: string;
      body: string;
      published_at: string | Date | null;
      business_name: string | null;
    }>(
      `SELECT cs.id, cs.title, cs.category, cs.summary, cs.body, cs.published_at, m.business_name
       FROM community_stories cs
       LEFT JOIN members m ON m.id = cs.member_id
       WHERE cs.org_id = ? AND cs.status = 'published'
       ORDER BY cs.published_at DESC, cs.created_at DESC
       LIMIT 20`,
      [member.orgId]
    ),
    safeQuery<{ id: string; title: string; status: string; created_at: string | Date }>(
      "SELECT id, title, status, created_at FROM community_stories WHERE member_id = ? AND org_id = ? ORDER BY created_at DESC",
      [member.id, member.orgId]
    ),
  ]);

  return (
    <div className="flex flex-col gap-8">
      <div>
        <h1 className="font-display text-2xl font-bold text-white">
          Alliance Insights &amp; Community Stories
        </h1>
        <p className="mt-1 text-sm text-slate-300">
          Celebrate verified member milestones, strategic partnership wins, and innovation across the network.
        </p>
      </div>

      <StorySubmissionForm />

      {mine.length > 0 && (
        <Card>
          <h2 className="font-display text-base font-bold text-white">
            Your Submissions ({mine.length})
          </h2>
          <div className="mt-3 divide-y divide-white/10">
            {mine.map((s) => (
              <div key={s.id} className="flex items-center justify-between py-2.5 text-xs">
                <span className="font-semibold text-white">{s.title}</span>
                <Badge
                  tone={
                    s.status === "published"
                      ? "green"
                      : s.status === "pending"
                        ? "amber"
                        : "muted"
                  }
                >
                  {s.status.toUpperCase()}
                </Badge>
              </div>
            ))}
          </div>
        </Card>
      )}

      <div className="grid gap-5 md:grid-cols-2">
        {published.map((s) => (
          <Card key={s.id}>
            <div className="flex items-center justify-between gap-2">
              <Badge tone="cyan">{s.category.replace(/_/g, " ").toUpperCase()}</Badge>
              {s.published_at && (
                <span className="text-[11px] text-slate-400">
                  {new Date(s.published_at).toLocaleDateString()}
                </span>
              )}
            </div>
            <h3 className="mt-3 font-display text-lg font-bold text-white">
              {s.title}
            </h3>
            {s.business_name && (
              <div className="mt-1 text-xs font-semibold text-[#22C8E5]">
                {s.business_name}
              </div>
            )}
            <p className="mt-2 text-xs leading-relaxed text-slate-300">{s.body}</p>
          </Card>
        ))}
        {published.length === 0 && (
          <Card className="col-span-full border-dashed border-white/20 py-10 text-center text-xs text-slate-400">
            No published stories yet. Be the first member organization to share a milestone above!
          </Card>
        )}
      </div>
    </div>
  );
}
