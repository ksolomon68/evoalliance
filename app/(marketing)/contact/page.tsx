import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { ButtonLink } from "@/components/ui/Button";
import { evogovconUrl } from "@/lib/ecosystem/evogovcon";

export const metadata = {
  title: "Strategic Partnerships & Executive Inquiries",
};

export default async function ContactPage({
  searchParams,
}: {
  searchParams: Promise<{ topic?: string }>;
}) {
  const sp = await searchParams;

  return (
    <div className="mx-auto max-w-4xl px-6 py-20 lg:px-8">
      <Badge tone="cyan">EVOBRAND CONCEPTS, LLC · Dallas–Fort Worth, TX</Badge>
      <h1 className="mt-3 font-display text-3xl font-extrabold text-white sm:text-4xl">
        Executive, Partnership &amp; Founding Cohort Inquiries
      </h1>
      <p className="mt-3 text-sm leading-relaxed text-slate-300">
        Connect with EVOALLIANCE leadership regarding corporate partnerships, sponsorships, Dallas–Fort Worth Founding Memberships, or cross-ecosystem initiatives across EVOGOVCON, EVOBRAND AI, and EVOCORE.
      </p>

      <div className="mt-10 grid gap-6 md:grid-cols-2">
        <Card>
          <div className="text-xs font-bold uppercase tracking-wider text-[#22C8E5]">
            Membership &amp; Founding Cohort
          </div>
          <h2 className="mt-2 font-display text-lg font-bold text-white">
            Enroll Your Organization
          </h2>
          <p className="mt-2 text-xs leading-relaxed text-slate-300">
            Create your company account online to begin building your Intelligent Business Profile and exploring strategic matches.
          </p>
          <div className="mt-5">
            <ButtonLink href="/join" size="sm">
              Join the Alliance
            </ButtonLink>
          </div>
        </Card>

        <Card>
          <div className="text-xs font-bold uppercase tracking-wider text-[#22C8E5]">
            {sp.topic === "evocore"
              ? "EXECUTE · EVOCORE Inquiry"
              : "Enterprise & Ecosystem Alignment"}
          </div>
          <h2 className="mt-2 font-display text-lg font-bold text-white">
            EVOBRAND ONE Concierge Desk
          </h2>
          <p className="mt-2 text-xs leading-relaxed text-slate-300">
            Initial Market: Dallas–Fort Worth, Texas · National Expansion. Direct email routing is sandboxed until final EVOALLIANCE domain inbox configuration is approved.
          </p>
          <div className="mt-5 flex flex-wrap gap-3 text-xs">
            <a
              href={evogovconUrl("contact")}
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-[#22C8E5] hover:underline"
            >
              EVOGOVCON.com ↗
            </a>
            <a
              href="https://evobrandai.com/"
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-[#22C8E5] hover:underline"
            >
              EVOBRANDAI.com ↗
            </a>
          </div>
        </Card>
      </div>
    </div>
  );
}
