import { safeQuery } from "@/lib/db/mysql";
import { DEFAULT_ORG_SLUG } from "@/lib/auth/constants";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { ButtonLink } from "@/components/ui/Button";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Business Network",
};

export default async function PublicNetworkPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; industry?: string }>;
}) {
  const sp = await searchParams;
  const q = (sp.q || "").trim().toLowerCase();
  const industryFilter = (sp.industry || "").trim().toLowerCase();

  const { rows: listings } = await safeQuery<{
    id: string;
    business_name: string;
    category: string | null;
    market_region?: string | null;
    is_founding?: number | boolean;
    description: string | null;
    website_url: string | null;
    featured: number | boolean;
    headline?: string | null;
    certifications_json?: string | string[] | null;
  }>(
    `SELECT dl.id, m.business_name, m.category, dl.description, dl.website_url, dl.featured
     FROM directory_listings dl
     INNER JOIN members m ON m.id = dl.member_id
     INNER JOIN organizations o ON o.id = dl.org_id
     WHERE o.slug = ? AND dl.is_public = 1 AND m.status = 'active'
     ORDER BY dl.featured DESC, m.business_name ASC`,
    [DEFAULT_ORG_SLUG]
  );

  const filtered = listings.filter((item) => {
    const matchesQ =
      !q ||
      item.business_name.toLowerCase().includes(q) ||
      (item.description || "").toLowerCase().includes(q) ||
      (item.category || "").toLowerCase().includes(q);
    const matchesInd =
      !industryFilter || (item.category || "").toLowerCase() === industryFilter;
    return matchesQ && matchesInd;
  });

  return (
    <div className="mx-auto max-w-7xl px-6 py-16 lg:px-8">
      <div className="flex flex-col justify-between gap-6 md:flex-row md:items-end">
        <div>
          <Badge tone="cyan">EVOAlliance Business Network</Badge>
          <h1 className="mt-3 font-display text-3xl font-extrabold text-white sm:text-4xl">
            Verified Alliance Member Organizations
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-slate-300">
            Explore public Business Network profiles across Dallas–Fort Worth and national markets. Sign in to your Business Intelligence Hub to view member-only capabilities, NAICS codes, and direct introduction options.
          </p>
        </div>
        <ButtonLink href="/join" size="sm">
          List Your Organization
        </ButtonLink>
      </div>

      {/* Filter Bar */}
      <form method="get" className="mt-8 flex flex-col gap-3 sm:flex-row">
        <input
          name="q"
          defaultValue={sp.q ?? ""}
          placeholder="Search by company name, industry, or capability..."
          className="flex-1 rounded-xl border border-card-border bg-[#06213B] px-4 py-2.5 text-sm text-white outline-none focus:border-[#22C8E5]"
        />
        <button
          type="submit"
          className="rounded-xl bg-[#22C8E5] px-5 py-2.5 text-sm font-semibold text-[#031120] hover:bg-[#56DAF0]"
        >
          Filter Network
        </button>
      </form>

      <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {filtered.map((l) => (
          <Card key={l.id} className="flex flex-col justify-between">
            <div>
              <div className="flex items-start justify-between gap-2">
                <h2 className="font-display text-lg font-bold text-white">
                  {l.business_name}
                </h2>
                {Boolean(l.featured) && <Badge tone="cyan">Featured</Badge>}
              </div>
              {l.category && (
                <div className="mt-1 text-xs font-medium text-[#22C8E5]">
                  {l.category}
                </div>
              )}
              {l.description && (
                <p className="mt-3 text-xs leading-relaxed text-slate-300">
                  {l.description}
                </p>
              )}
            </div>
            {l.website_url && (
              <div className="mt-4 border-t border-white/10 pt-3">
                <a
                  href={l.website_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs font-semibold text-[#22C8E5] hover:underline"
                >
                  Visit Website ↗
                </a>
              </div>
            )}
          </Card>
        ))}

        {filtered.length === 0 && (
          <Card className="col-span-full border-dashed border-white/20 py-12 text-center">
            <Badge tone="amber">Public Directory Status</Badge>
            <p className="mt-3 text-base font-bold text-white">
              No public Business Network listings match your current view.
            </p>
            <p className="mx-auto mt-1.5 max-w-xl text-xs text-slate-300">
              Member organizations control whether their Business Intelligence Profile is Public, Alliance Members-Only, or Private. Join the Alliance to unlock full network discovery and matchmaking.
            </p>
            <div className="mt-5">
              <ButtonLink href="/join" size="sm">
                Join the Alliance
              </ButtonLink>
            </div>
          </Card>
        )}
      </div>
    </div>
  );
}
