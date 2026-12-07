import { requireOrg } from "@/lib/auth/session";
import { safeQuery } from "@/lib/db/mysql";
import { SponsorshipForms } from "@/components/sponsorships/SponsorshipForms";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";

export default async function SponsorshipsAdminPage() {
  const org = await requireOrg();

  const [{ rows: packages }, { rows: commitments }] = await Promise.all([
    safeQuery<{
      id: string;
      name: string;
      tier_level: string;
      price: number | null;
      slots_total: number;
      deliverables: string | null;
    }>(
      "SELECT id, name, tier_level, price, slots_total, deliverables FROM sponsorship_packages WHERE org_id = ? ORDER BY created_at DESC",
      [org.id]
    ),
    safeQuery<{
      id: string;
      sponsor_name: string;
      amount: number | null;
      status: string;
      package_name: string;
    }>(
      `SELECT sc.id, sc.sponsor_name, sc.amount, sc.status, sp.name as package_name
       FROM sponsorship_commitments sc
       INNER JOIN sponsorship_packages sp ON sp.id = sc.package_id
       WHERE sc.org_id = ?
       ORDER BY sc.created_at DESC`,
      [org.id]
    ),
  ]);

  return (
    <div className="flex flex-col gap-8">
      <div>
        <h1 className="font-display text-2xl font-bold text-white">
          Sponsorship Management
        </h1>
        <p className="mt-1 text-sm text-slate-300">
          Configure Alliance event and program sponsorship packages and track partner commitments.
        </p>
      </div>

      <SponsorshipForms packages={packages.map((p) => ({ id: p.id, name: p.name }))} />

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <h2 className="font-display text-lg font-bold text-white">
            Active Packages ({packages.length})
          </h2>
          <div className="mt-4 divide-y divide-white/10">
            {packages.map((p) => (
              <div key={p.id} className="py-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-white">{p.name}</span>
                  <Badge tone="cyan">{p.tier_level.toUpperCase()}</Badge>
                </div>
                <div className="mt-1 text-slate-400">
                  {p.price != null ? `$${Number(p.price).toLocaleString()}` : "Pricing TBD"} ·{" "}
                  {p.slots_total} slots
                </div>
                {p.deliverables && (
                  <p className="mt-1 text-slate-300">{p.deliverables}</p>
                )}
              </div>
            ))}
            {packages.length === 0 && (
              <p className="py-4 text-xs text-slate-400">No sponsorship packages yet.</p>
            )}
          </div>
        </Card>

        <Card>
          <h2 className="font-display text-lg font-bold text-white">
            Sponsor Commitments ({commitments.length})
          </h2>
          <div className="mt-4 divide-y divide-white/10">
            {commitments.map((c) => (
              <div
                key={c.id}
                className="flex items-center justify-between py-3 text-xs"
              >
                <div>
                  <div className="font-semibold text-white">{c.sponsor_name}</div>
                  <div className="text-slate-400">
                    {c.package_name}
                    {c.amount != null ? ` · $${Number(c.amount).toLocaleString()}` : ""}
                  </div>
                </div>
                <Badge tone={c.status === "paid" ? "green" : "amber"}>
                  {c.status.toUpperCase()}
                </Badge>
              </div>
            ))}
            {commitments.length === 0 && (
              <p className="py-4 text-xs text-slate-400">No commitments logged yet.</p>
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}
