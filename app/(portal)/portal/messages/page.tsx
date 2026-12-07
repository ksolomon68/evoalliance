import { requireMember } from "@/lib/auth/session";
import { safeQuery } from "@/lib/db/mysql";
import { DirectMessageComposer } from "@/components/portal/DirectMessageComposer";
import { Card } from "@/components/ui/Card";

export default async function PortalMessagesPage() {
  const member = await requireMember();

  const [{ rows: peers }, { rows: messages }] = await Promise.all([
    safeQuery<{ id: string; business_name: string }>(
      "SELECT id, business_name FROM members WHERE org_id = ? AND status = 'active' AND id != ? ORDER BY business_name ASC",
      [member.orgId, member.id]
    ),
    safeQuery<{
      id: string;
      body: string;
      created_at: string | Date;
      subject: string | null;
      sender_name: string;
    }>(
      `SELECT msg.id, msg.body, msg.created_at, mt.subject, m.business_name as sender_name
       FROM messages msg
       INNER JOIN message_threads mt ON mt.id = msg.thread_id
       INNER JOIN members m ON m.id = msg.sender_member_id
       WHERE msg.org_id = ? AND (mt.member_a_id = ? OR mt.member_b_id = ?)
       ORDER BY msg.created_at DESC
       LIMIT 30`,
      [member.orgId, member.id, member.id]
    ),
  ]);

  return (
    <div className="flex flex-col gap-8">
      <div>
        <h1 className="font-display text-2xl font-bold text-white">
          Private Business Messaging
        </h1>
        <p className="mt-1 text-sm text-slate-300">
          Direct executive correspondence with fellow EVOALLIANCE member organizations.
        </p>
      </div>

      <DirectMessageComposer peers={peers} />

      <Card>
        <h2 className="font-display text-lg font-bold text-white">
          Recent Conversation Activity ({messages.length})
        </h2>
        <div className="mt-4 flex flex-col gap-3">
          {messages.map((m) => (
            <div
              key={m.id}
              className="rounded-xl border border-white/10 bg-obsidian p-4"
            >
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[#22C8E5]">
                  {m.sender_name}
                  {m.subject ? ` · ${m.subject}` : ""}
                </span>
                <span className="text-slate-400">
                  {new Date(m.created_at).toLocaleString()}
                </span>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-slate-200">{m.body}</p>
            </div>
          ))}
          {messages.length === 0 && (
            <p className="text-xs text-slate-400">No direct messages yet.</p>
          )}
        </div>
      </Card>
    </div>
  );
}
