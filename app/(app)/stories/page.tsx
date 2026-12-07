import { requireOrg } from "@/lib/auth/session";
import { safeQuery } from "@/lib/db/mysql";
import { moderateCommunityStory } from "@/app/actions/parity-features";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";

export default async function StoriesAdminPage() {
  const org = await requireOrg();

  const { rows: stories } = await safeQuery<{
    id: string;
    title: string;
    category: string;
    summary: string;
    status: string;
    business_name: string | null;
    created_at: string | Date;
  }>(
    `SELECT cs.id, cs.title, cs.category, cs.summary, cs.status, cs.created_at, m.business_name
     FROM community_stories cs
     LEFT JOIN members m ON m.id = cs.member_id
     WHERE cs.org_id = ?
     ORDER BY FIELD(cs.status, 'pending', 'published', 'returned', 'archived'), cs.created_at DESC`,
    [org.id]
  );

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-white">
          Community Stories &amp; Spotlight Moderation
        </h1>
        <p className="mt-1 text-sm text-slate-300">
          Review member milestone submissions and publish verified stories to the Alliance feed.
        </p>
      </div>

      <Card>
        <div className="divide-y divide-white/10">
          {stories.map((s) => (
            <div
              key={s.id}
              className="flex flex-col justify-between gap-3 py-4 sm:flex-row sm:items-center"
            >
              <div>
                <div className="flex flex-wrap items-center gap-2">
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
                  <Badge tone="cyan">{s.category.replace(/_/g, " ").toUpperCase()}</Badge>
                  {s.business_name && (
                    <span className="text-xs text-slate-400">{s.business_name}</span>
                  )}
                </div>
                <div className="mt-1.5 font-semibold text-white">{s.title}</div>
                <p className="mt-1 text-xs text-slate-300">{s.summary}</p>
              </div>
              <div className="flex shrink-0 gap-2">
                {s.status !== "published" && (
                  <form action={moderateCommunityStory.bind(null, s.id, "published")}>
                    <Button type="submit" size="sm">
                      Publish
                    </Button>
                  </form>
                )}
                {s.status !== "returned" && (
                  <form action={moderateCommunityStory.bind(null, s.id, "returned")}>
                    <Button type="submit" size="sm" variant="outline">
                      Return to Review
                    </Button>
                  </form>
                )}
                {s.status !== "archived" && (
                  <form action={moderateCommunityStory.bind(null, s.id, "archived")}>
                    <Button type="submit" size="sm" variant="ghost">
                      Archive
                    </Button>
                  </form>
                )}
              </div>
            </div>
          ))}
          {stories.length === 0 && (
            <p className="py-6 text-xs text-slate-400">
              No community stories submitted yet.
            </p>
          )}
        </div>
      </Card>
    </div>
  );
}
