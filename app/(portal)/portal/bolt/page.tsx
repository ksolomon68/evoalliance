import Link from "next/link";
import { requireMember } from "@/lib/auth/session";
import { safeQuery, safeQueryOne } from "@/lib/db/mysql";
import { BoltHubConsole } from "@/components/portal/BoltHubConsole";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import type { BoltPillarAction } from "@/lib/services/bolt/concierge";

export default async function PortalBoltPage() {
  const member = await requireMember();

  const { row: convo } = await safeQueryOne<{ id: string }>(
    "SELECT id FROM bolt_conversations WHERE member_id = ? AND org_id = ? ORDER BY created_at DESC LIMIT 1",
    [member.id, member.orgId]
  );

  const { rows: history } = convo
    ? await safeQuery<{
        id: string;
        sender: "member" | "bolt";
        content: string;
        recommendations_json: string | BoltPillarAction[] | null;
        created_at: string | Date;
      }>(
        "SELECT id, sender, content, recommendations_json, created_at FROM bolt_messages WHERE conversation_id = ? ORDER BY created_at DESC LIMIT 10",
        [convo.id]
      )
    : { rows: [] };

  return (
    <div className="flex flex-col gap-8">
      <div>
        <div className="flex items-center gap-2">
          <Badge tone="cyan">BOLT · Unified AI Business Concierge</Badge>
          <Badge tone="muted">Guided Deterministic Mode</Badge>
        </div>
        <h1 className="mt-2 font-display text-2xl font-bold text-white">
          Bolt Business Concierge — {member.businessName}
        </h1>
        <p className="mt-1 text-sm text-slate-300">
          Role-scoped, consent-aware guidance connecting EVOAlliance, EVOGovCon, EVOBRAND AI, and EVOCore.
        </p>
      </div>

      <BoltHubConsole />

      <div className="flex flex-col gap-4">
        {history.map((msg) => {
          let recs: BoltPillarAction[] = [];
          if (msg.recommendations_json) {
            try {
              recs =
                typeof msg.recommendations_json === "string"
                  ? JSON.parse(msg.recommendations_json)
                  : msg.recommendations_json;
            } catch {}
          }

          return (
            <Card
              key={msg.id}
              className={
                msg.sender === "bolt"
                  ? "border-[#22C8E5]/25 bg-[#06213B]"
                  : "bg-obsidian"
              }
            >
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold uppercase tracking-wider text-[#22C8E5]">
                  {msg.sender === "bolt" ? "⚡ Bolt Concierge" : member.businessName}
                </span>
                <span className="text-slate-400">
                  {new Date(msg.created_at).toLocaleString()}
                </span>
              </div>
              <p className="mt-2 text-sm text-slate-200">{msg.content}</p>

              {recs.length > 0 && (
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  {recs.map((r, i) => (
                    <div
                      key={i}
                      className="rounded-xl border border-white/10 bg-obsidian/80 p-4"
                    >
                      <div className="text-[10px] font-bold uppercase tracking-wider text-[#22C8E5]">
                        {r.pillar} · {r.division}
                      </div>
                      <div className="mt-1 text-sm font-bold text-white">
                        {r.headline}
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-slate-300">
                        {r.rationale}
                      </p>
                      <div className="mt-3">
                        {r.external ? (
                          <a
                            href={r.actionUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-xs font-semibold text-[#22C8E5] hover:underline"
                          >
                            {r.actionLabel} ↗
                          </a>
                        ) : (
                          <Link
                            href={r.actionUrl}
                            className="text-xs font-semibold text-[#22C8E5] hover:underline"
                          >
                            {r.actionLabel} →
                          </Link>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          );
        })}
      </div>
    </div>
  );
}
