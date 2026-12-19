import Link from "next/link";
import { requireMember } from "@/lib/auth/session";
import { query } from "@/lib/db/mysql";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Notice, EmptyState, inputClass, Field, Money } from "@/components/teams/ui";
import { PURSUIT_STATUS_LABELS, effectiveInvitationStatus, type PursuitStatus, type InvitationStatus } from "@/lib/services/team-permissions";
import { loadTaxonomy, loadPartnerCandidates } from "@/lib/teams/data";
import { formatInZone, daysUntil } from "@/lib/time";

type Sp = { view?: string; notice?: string; error?: string; capability?: string; location?: string; q?: string; opportunity?: string };

export default async function TeamsHubPage({ searchParams }: { searchParams: Promise<Sp> }) {
  const member = await requireMember();
  const sp = await searchParams;
  const view = sp.view === "join" ? "join" : "mine";

  const [mine, invites] = await Promise.all([
    query<{
      id: string; title: string; kind: string; status: PursuitStatus; role: string; deadline_at: Date | null; deadline_tz: string | null;
      owner_name: string; estimated_value: string | null; currency: string | null;
    }>(
      `SELECT p.id, p.title, p.kind, p.status, tm.role, p.deadline_at, p.deadline_tz, o.business_name AS owner_name,
              p.estimated_value, p.currency
       FROM team_members tm INNER JOIN team_pursuits p ON p.id = tm.pursuit_id
       INNER JOIN members o ON o.id = p.owner_member_id
       WHERE tm.member_id = ? AND tm.status = 'active' AND p.org_id = ?
       ORDER BY p.status = 'archived', p.deadline_at IS NULL, p.deadline_at, p.updated_at DESC`,
      [member.id, member.orgId]
    ),
    query<{ id: string; status: InvitationStatus; expires_at: Date | null; title: string; owner_name: string; team_role_label: string | null }>(
      `SELECT i.id, i.status, i.expires_at, p.title, o.business_name AS owner_name, i.team_role_label
       FROM team_invitations i INNER JOIN team_pursuits p ON p.id = i.pursuit_id INNER JOIN members o ON o.id = p.owner_member_id
       WHERE i.invited_member_id = ? AND i.status IN ('pending', 'viewed') AND p.org_id = ?
       ORDER BY i.created_at DESC`,
      [member.id, member.orgId]
    ),
  ]);
  const openInvites = invites.filter((i) => effectiveInvitationStatus(i.status, i.expires_at) !== "expired");

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <Badge tone="teal">Build What&apos;s Next</Badge>
          <h1 className="mt-2 font-display text-2xl font-bold text-white">Build a Team</h1>
          <p className="mt-1 max-w-2xl text-sm text-slate-300">
            Pursue work you could not take on alone. Define the pursuit, see what is missing, recruit complementary businesses and run the pursuit together.
          </p>
        </div>
      </div>

      <Notice notice={sp.notice} error={sp.error} />

      <div className="grid gap-4 md:grid-cols-3">
        <EntryCard href="/portal/opportunities" title="Build for an opportunity" body="Start from a published listing or a saved project, then map its requirements." cta="Choose an opportunity" />
        <EntryCard href="/portal/teams/new?mode=manual" title="Build from your own project" body="Enter a private project or solicitation manually and keep it private while you recruit." cta="Start manually" />
        <EntryCard href="/portal/teams/new?kind=alliance" title="Create a strategic alliance" body="Ongoing collaboration with no bid deadline or contract." cta="Start an alliance" />
      </div>

      <nav aria-label="Team views" className="flex gap-2 border-b border-white/10">
        <TabLink href="/portal/teams" active={view === "mine"}>My teams ({mine.length})</TabLink>
        <TabLink href="/portal/teams?view=join" active={view === "join"}>Find a team to join</TabLink>
      </nav>

      {view === "mine" ? (
        <>
          {openInvites.length > 0 && (
            <Card className="border-[#22C8E5]/40">
              <h2 className="font-display text-base font-bold text-white">Invitations waiting for you</h2>
              <ul className="mt-3 flex flex-col gap-2">
                {openInvites.map((i) => (
                  <li key={i.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/10 p-3">
                    <span className="text-sm text-white">
                      <strong>{i.owner_name}</strong> invited you to <strong>{i.title}</strong>
                      {i.team_role_label ? ` as ${i.team_role_label}` : ""}
                    </span>
                    <Link href={`/portal/teams/invitations/${i.id}`} className="rounded-lg bg-[#22C8E5] px-3 py-1.5 text-xs font-bold text-[#031120] focus:outline-none focus:ring-2 focus:ring-white">
                      Review invitation
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
          )}

          {mine.length === 0 ? (
            <EmptyState title="You are not on any teams yet">
              Start with one of the options above, or <Link className="text-[#22C8E5] underline" href="/portal/teams?view=join">find a team that needs your capabilities</Link>.
            </EmptyState>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-white/10">
              <table className="w-full text-left text-sm">
                <caption className="sr-only">Teams your business belongs to</caption>
                <thead className="bg-white/5 text-xs uppercase tracking-wider text-slate-400">
                  <tr>
                    <th scope="col" className="px-4 py-3">Pursuit</th>
                    <th scope="col" className="px-4 py-3">Lead</th>
                    <th scope="col" className="px-4 py-3">Your role</th>
                    <th scope="col" className="px-4 py-3">Status</th>
                    <th scope="col" className="px-4 py-3">Deadline</th>
                  </tr>
                </thead>
                <tbody>
                  {mine.map((t) => {
                    const d = daysUntil(t.deadline_at);
                    return (
                      <tr key={t.id} className="border-t border-white/10">
                        <td className="px-4 py-3">
                          <Link href={`/portal/teams/${t.id}`} className="font-semibold text-white underline-offset-2 hover:text-[#22C8E5] hover:underline">
                            {t.title}
                          </Link>
                          <div className="text-[11px] text-slate-400">
                            {t.kind === "alliance" ? "Strategic alliance" : <Money amount={t.estimated_value} currency={t.currency} />}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-slate-300">{t.owner_name}</td>
                        <td className="px-4 py-3 text-slate-300">{t.role.replace("_", " ")}</td>
                        <td className="px-4 py-3"><Badge tone="muted">{PURSUIT_STATUS_LABELS[t.status]}</Badge></td>
                        <td className="px-4 py-3 text-slate-300">
                          {t.deadline_at ? formatInZone(t.deadline_at, t.deadline_tz) : "—"}
                          {d !== null && d >= 0 && d <= 7 && <span className="ml-2 text-amber-300">({d}d left)</span>}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </>
      ) : (
        <JoinDiscovery memberId={member.id} orgId={member.orgId} sp={sp} />
      )}
    </div>
  );
}

function EntryCard({ href, title, body, cta }: { href: string; title: string; body: string; cta: string }) {
  return (
    <Card className="flex flex-col justify-between gap-3">
      <div>
        <h2 className="font-display text-base font-bold text-white">{title}</h2>
        <p className="mt-1 text-xs text-slate-300">{body}</p>
      </div>
      <Link href={href} className="self-start rounded-lg border border-[#22C8E5]/60 px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#22C8E5]/15 focus:outline-none focus:ring-2 focus:ring-[#22C8E5]">
        {cta} →
      </Link>
    </Card>
  );
}

function TabLink({ href, active, children }: { href: string; active: boolean; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={`-mb-px border-b-2 px-3 py-2 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-[#22C8E5] ${active ? "border-[#22C8E5] text-white" : "border-transparent text-slate-400 hover:text-white"}`}
    >
      {children}
    </Link>
  );
}

async function JoinDiscovery({ memberId, orgId, sp }: { memberId: string; orgId: string; sp: Sp }) {
  const taxonomy = await loadTaxonomy();
  const candidates = await loadPartnerCandidates(orgId, taxonomy);
  const myCaps = candidates.find((c) => c.memberId === memberId)?.capabilityIds ?? [];
  const capFilter = sp.capability && taxonomy.some((t) => t.id === sp.capability) ? sp.capability : "";
  const loc = (sp.location ?? "").trim().toLowerCase();
  const q = (sp.q ?? "").trim().toLowerCase();

  const rows = await query<{
    id: string; title: string; scope: string | null; location: string | null; deadline_at: Date | null; deadline_tz: string | null;
    status: PursuitStatus; owner_name: string; opp_closed: number; opportunity_id: string | null;
  }>(
    `SELECT p.id, p.opportunity_id, p.title, p.scope, p.location, p.deadline_at, p.deadline_tz, p.status, o.business_name AS owner_name,
            (d.closed_at IS NOT NULL OR (op.expires_at IS NOT NULL AND op.expires_at < NOW())) AS opp_closed
     FROM team_pursuits p INNER JOIN members o ON o.id = p.owner_member_id
     LEFT JOIN opportunities op ON op.id = p.opportunity_id
     LEFT JOIN opportunity_details d ON d.opportunity_id = p.opportunity_id
     WHERE p.org_id = ? AND p.recruitment_open = 1 AND p.visibility IN ('members', 'public')
       AND p.status IN ('draft','recruiting','qualification_review','active_pursuit','proposal_development')
       AND NOT EXISTS (SELECT 1 FROM team_members tm WHERE tm.pursuit_id = p.id AND tm.member_id = ? AND tm.status = 'active')
     ORDER BY p.deadline_at IS NULL, p.deadline_at`,
    [orgId, memberId]
  );
  const ids = rows.map((r) => r.id);
  const reqs = ids.length
    ? await query<{ pursuit_id: string; label: string; capability_id: string | null; importance: string }>(
        `SELECT r.pursuit_id, r.label, r.capability_id, r.importance FROM team_requirements r
         WHERE r.pursuit_id IN (${ids.map(() => "?").join(",")}) AND r.suggestion_state IN ('manual','approved')
           AND NOT EXISTS (SELECT 1 FROM team_requirement_coverage c INNER JOIN team_members tm
             ON tm.pursuit_id = c.pursuit_id AND tm.member_id = c.member_id AND tm.status = 'active'
             WHERE c.requirement_id = r.id AND c.status = 'confirmed')`,
        ids
      )
    : [];

  const listed = rows
    .filter((r) => !Number(r.opp_closed))
    .map((r) => {
      const open = reqs.filter((x) => x.pursuit_id === r.id);
      const fits = open.filter((x) => x.capability_id && myCaps.includes(x.capability_id));
      return { ...r, open, fits };
    })
    .filter((r) => (capFilter ? r.open.some((x) => x.capability_id === capFilter) : true))
    .filter((r) => (loc ? (r.location ?? "").toLowerCase().includes(loc) : true))
    .filter((r) => (sp.opportunity ? r.opportunity_id === sp.opportunity : true))
    .filter((r) => (q ? `${r.title} ${r.scope ?? ""}`.toLowerCase().includes(q) : true))
    .sort((a, b) => b.fits.length - a.fits.length);

  return (
    <div className="flex flex-col gap-5">
      <form className="grid gap-3 rounded-xl border border-white/10 p-4 sm:grid-cols-4" method="get">
        <input type="hidden" name="view" value="join" />
        {sp.opportunity && <input type="hidden" name="opportunity" value={sp.opportunity} />}
        <Field label="Capability needed" htmlFor="f-cap">
          <select id="f-cap" name="capability" defaultValue={capFilter} className={inputClass}>
            <option value="">Any capability</option>
            {taxonomy.map((t) => (
              <option key={t.id} value={t.id}>{t.label}</option>
            ))}
          </select>
        </Field>
        <Field label="Location contains" htmlFor="f-loc">
          <input id="f-loc" name="location" defaultValue={sp.location ?? ""} className={inputClass} />
        </Field>
        <Field label="Keyword" htmlFor="f-q">
          <input id="f-q" name="q" defaultValue={sp.q ?? ""} className={inputClass} />
        </Field>
        <div className="flex items-end">
          <button type="submit" className="rounded-lg bg-[#22C8E5] px-4 py-2 text-sm font-bold text-[#031120] focus:outline-none focus:ring-2 focus:ring-white">Filter</button>
        </div>
      </form>

      {listed.length === 0 ? (
        <EmptyState title="No teams are recruiting for this search">
          Save a partner need on your <Link className="text-[#22C8E5] underline" href="/portal/growth#need">Growth Plan</Link> to be alerted, or start your own team.
        </EmptyState>
      ) : (
        <ul className="flex flex-col gap-3">
          {listed.map((r) => (
            <li key={r.id}>
              <Card className="flex flex-col gap-3 !p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-white">{r.title}</h3>
                  <p className="text-xs text-slate-400">
                    Led by {r.owner_name} · {r.location ?? "Location not set"} · Deadline {r.deadline_at ? formatInZone(r.deadline_at, r.deadline_tz) : "none"}
                  </p>
                  <p className="mt-1 text-xs text-slate-300">
                    Open roles: {r.open.length ? r.open.map((x) => x.label).join(", ") : "not listed"}
                  </p>
                  {r.fits.length > 0 && (
                    <p className="mt-1 text-xs font-semibold text-emerald-300">Seeks your capabilities: {r.fits.map((x) => x.label).join(", ")}</p>
                  )}
                </div>
                <Link href={`/portal/teams/${r.id}/join`} className="shrink-0 rounded-lg border border-[#22C8E5]/60 px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#22C8E5]/15 focus:outline-none focus:ring-2 focus:ring-[#22C8E5]">
                  View and apply
                </Link>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
