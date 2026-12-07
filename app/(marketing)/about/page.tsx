import { ButtonLink } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";

export const metadata = {
  title: "About EVOALLIANCE",
};

export default function AboutPage() {
  return (
    <div className="mx-auto max-w-6xl px-6 py-20 lg:px-8">
      <div className="max-w-3xl">
        <Badge tone="cyan">About EVOALLIANCE · CONNECT Pillar</Badge>
        <h1 className="mt-4 font-display text-4xl font-extrabold text-white sm:text-5xl">
          The Strategic Relationship &amp; Collaboration Engine of EVOBRAND ONE
        </h1>
        <p className="mt-5 text-base leading-relaxed text-slate-300">
          Developed by EVOBRAND CONCEPTS, LLC, EVOALLIANCE transforms traditional business membership into an intelligent, outcome-oriented network. Launching in Dallas–Fort Worth, Texas with national expansion architecture, EVOALLIANCE connects organizations around verified capabilities, complementary strengths, and concrete growth opportunities.
        </p>
      </div>

      <div className="mt-14 grid gap-6 md:grid-cols-3">
        <Card>
          <div className="text-xs font-bold uppercase tracking-wider text-[#22C8E5]">
            Purposeful Discovery
          </div>
          <h2 className="mt-2 font-display text-lg font-bold text-white">
            Structured Business Intelligence
          </h2>
          <p className="mt-2 text-xs leading-relaxed text-slate-300">
            Profiles capture NAICS codes, certifications, core capabilities, target customers, and partnership goals so members find relevant counterparts rapidly.
          </p>
        </Card>
        <Card>
          <div className="text-xs font-bold uppercase tracking-wider text-[#22C8E5]">
            Commercial Velocity
          </div>
          <h2 className="mt-2 font-display text-lg font-bold text-white">
            Opportunities &amp; Strategic Referrals
          </h2>
          <p className="mt-2 text-xs leading-relaxed text-slate-300">
            From subcontracting and joint ventures to commercial RFPs and tracked referrals, every workflow focuses on measurable business value.
          </p>
        </Card>
        <Card>
          <div className="text-xs font-bold uppercase tracking-wider text-[#22C8E5]">
            Ecosystem Advantage
          </div>
          <h2 className="mt-2 font-display text-lg font-bold text-white">
            Connected to EVOBRAND ONE
          </h2>
          <p className="mt-2 text-xs leading-relaxed text-slate-300">
            Interoperable by design with EVOGOVCON, EVOBRAND AI, EVOCORE, and the Bolt AI Business Concierge.
          </p>
        </Card>
      </div>

      <Card className="mt-12 border-[#22C8E5]/25 bg-[#003258]/45 p-8">
        <div className="flex flex-col items-start justify-between gap-6 md:flex-row md:items-center">
          <div>
            <h2 className="font-display text-2xl font-bold text-white">
              Ready to Connect With Purpose?
            </h2>
            <p className="mt-1 text-sm text-slate-300">
              Strategic Relationships. Shared Success.
            </p>
          </div>
          <ButtonLink href="/join" size="md">
            Join the Alliance
          </ButtonLink>
        </div>
      </Card>
    </div>
  );
}
