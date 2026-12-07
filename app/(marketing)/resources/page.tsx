import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { ButtonLink } from "@/components/ui/Button";
import { evogovconUrl } from "@/lib/ecosystem/evogovcon";

export const metadata = {
  title: "Alliance Insights & Readiness Resources",
};

export default function ResourcesPage() {
  return (
    <div className="mx-auto max-w-7xl px-6 py-20 lg:px-8">
      <div className="max-w-3xl">
        <Badge tone="cyan">Alliance Insights &amp; Business Readiness</Badge>
        <h1 className="mt-3 font-display text-4xl font-extrabold text-white">
          Capabilities, Governance &amp; Growth Intelligence
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-slate-300">
          Equip your leadership team with structured readiness diagnostics, capability statement frameworks, procurement preparation, and applied AI governance resources.
        </p>
      </div>

      <div className="mt-12 grid gap-6 md:grid-cols-3">
        <Card className="flex flex-col justify-between">
          <div>
            <Badge tone="cyan">CONNECT · EVOALLIANCE</Badge>
            <h2 className="mt-4 font-display text-lg font-bold text-white">
              Business &amp; Partnership Readiness
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-slate-300">
              Assess your capability positioning, NAICS classification, certification alignment, and partnership readiness inside the Business Intelligence Hub.
            </p>
          </div>
          <div className="mt-6 pt-4 border-t border-white/10">
            <ButtonLink href="/portal/readiness" size="sm" variant="outline">
              Launch Readiness Hub →
            </ButtonLink>
          </div>
        </Card>

        <Card className="flex flex-col justify-between">
          <div>
            <Badge tone="cyan">COMPETE · EVOGOVCON</Badge>
            <h2 className="mt-4 font-display text-lg font-bold text-white">
              Procurement &amp; Teaming Intelligence
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-slate-300">
              Explore contract readiness, capability statement standards, and public-sector teaming strategies powered by EVOGOVCON.
            </p>
          </div>
          <div className="mt-6 pt-4 border-t border-white/10">
            <a
              href={evogovconUrl("resources")}
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs font-semibold text-[#22C8E5] hover:underline"
            >
              Visit EVOGOVCON.com ↗
            </a>
          </div>
        </Card>

        <Card className="flex flex-col justify-between">
          <div>
            <Badge tone="cyan">EVOLVE · EVOBRAND AI</Badge>
            <h2 className="mt-4 font-display text-lg font-bold text-white">
              Executive AI Education &amp; Governance
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-slate-300">
              Build responsible AI governance policies, executive fluency, and high-ROI implementation roadmaps for your workforce.
            </p>
          </div>
          <div className="mt-6 pt-4 border-t border-white/10">
            <a
              href="https://evobrandai.com/"
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs font-semibold text-[#22C8E5] hover:underline"
            >
              Visit EVOBRANDAI.com ↗
            </a>
          </div>
        </Card>
      </div>
    </div>
  );
}
