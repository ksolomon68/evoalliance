import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { ButtonLink } from "@/components/ui/Button";
import { evogovconUrl } from "@/lib/ecosystem/evogovcon";

export const metadata = {
  title: "EVOBRAND ONE Ecosystem",
};

export default function EcosystemPage() {
  return (
    <div className="mx-auto max-w-7xl px-6 py-20 lg:px-8">
      <div className="max-w-3xl">
        <Badge tone="cyan">EVOBRAND ONE · The Intelligent Business Ecosystem</Badge>
        <h1 className="mt-3 font-display text-4xl font-extrabold text-white sm:text-5xl">
          One Ecosystem. Endless Possibilities.
        </h1>
        <p className="mt-4 text-base leading-relaxed text-slate-300">
          Operated by EVOBRAND CONCEPTS, LLC, EVOBRAND ONE unites four specialized divisions — connected by Bolt, our unified AI Business Concierge — so organizations can connect with strategic partners, compete for contracts, evolve capabilities, and execute digital transformation.
        </p>
      </div>

      <div className="mt-14 grid gap-6 md:grid-cols-2">
        <Card className="border-[#22C8E5]/40 bg-[#06213B]">
          <div className="font-mono text-xs font-bold uppercase tracking-widest text-[#22C8E5]">
            Pillar 01 · CONNECT
          </div>
          <h2 className="mt-2 font-display text-2xl font-bold text-white">
            EVOALLIANCE
          </h2>
          <p className="mt-2 text-sm text-slate-300">
            Business relationships, strategic networking, verified business intelligence profiles, purposeful matchmaking, Opportunity Center, and Strategic Referrals.
          </p>
          <div className="mt-5">
            <ButtonLink href="/join" size="sm">
              Join EVOALLIANCE
            </ButtonLink>
          </div>
        </Card>

        <Card id="evogovcon">
          <div className="font-mono text-xs font-bold uppercase tracking-widest text-[#22C8E5]">
            Pillar 02 · COMPETE
          </div>
          <h2 className="mt-2 font-display text-2xl font-bold text-white">
            EVOGOVCON
          </h2>
          <p className="mt-2 text-sm text-slate-300">
            Government contracting, procurement intelligence, workforce connections, prime/subcontractor teaming opportunities, and contract readiness.
          </p>
          <div className="mt-5">
            <a
              href={evogovconUrl("ecosystem")}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center rounded-lg border border-white/20 px-4 py-2 text-xs font-semibold text-white hover:border-[#22C8E5]"
            >
              Launch EVOGOVCON.com ↗
            </a>
          </div>
        </Card>

        <Card id="evobrandai">
          <div className="font-mono text-xs font-bold uppercase tracking-widest text-[#22C8E5]">
            Pillar 03 · EVOLVE
          </div>
          <h2 className="mt-2 font-display text-2xl font-bold text-white">
            EVOBRAND AI
          </h2>
          <p className="mt-2 text-sm text-slate-300">
            Applied AI education, executive training, business readiness assessments, AI governance frameworks, and structured implementation programs.
          </p>
          <div className="mt-5">
            <a
              href="https://evobrandai.com/"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center rounded-lg border border-white/20 px-4 py-2 text-xs font-semibold text-white hover:border-[#22C8E5]"
            >
              Launch EVOBRANDAI.com ↗
            </a>
          </div>
        </Card>

        <Card id="evocore">
          <div className="font-mono text-xs font-bold uppercase tracking-widest text-[#22C8E5]">
            Pillar 04 · EXECUTE
          </div>
          <h2 className="mt-2 font-display text-2xl font-bold text-white">
            EVOCORE
          </h2>
          <p className="mt-2 text-sm text-slate-300">
            Custom software development, enterprise AI agents, intelligent workflow automation, business process optimization, system integrations, and digital transformation.
          </p>
          <div className="mt-5 flex flex-wrap gap-3">
            <a
              href="https://evobrand.net/evocore/"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center rounded-lg border border-white/20 px-4 py-2 text-xs font-semibold text-white hover:border-[#22C8E5]"
            >
              Launch EVOCORE ↗
            </a>
            <ButtonLink href="/contact?topic=evocore" size="sm" variant="outline">
              Inquire About EVOCORE →
            </ButtonLink>
          </div>
        </Card>
      </div>

      {/* Bolt Section */}
      <Card id="bolt" className="mt-10 border-[#22C8E5]/35 bg-[#003258]/50 p-8">
        <Badge tone="cyan">BOLT · Unified AI Business Concierge</Badge>
        <h2 className="mt-3 font-display text-2xl font-bold text-white">
          Consent-Gated Intelligence Connecting All Four Divisions
        </h2>
        <p className="mt-3 max-w-3xl text-sm leading-relaxed text-slate-200">
          Bolt is engineered as a modular intelligence layer with strict role-based access control and member-controlled data sharing. Whether you need DFW subcontracting partners via EVOALLIANCE, procurement readiness via EVOGOVCON, executive AI training via EVOBRAND AI, or operational automation via EVOCORE, Bolt synthesizes actionable next steps grounded in verified platform records.
        </p>
      </Card>
    </div>
  );
}
