import Link from "next/link";
import { EvoBrandLogo } from "@/components/ui/EvoBrandLogo";
import { evogovconUrl } from "@/lib/ecosystem/evogovcon";

export function Footer() {
  return (
    <footer className="border-t border-white/10 bg-[#020B15] text-slate-300">
      <div className="mx-auto max-w-7xl px-6 py-16 lg:px-8">
        <div className="grid gap-10 md:grid-cols-2 lg:grid-cols-4">
          <div>
            <EvoBrandLogo size="sm" href="/" />
            <p className="mt-4 text-sm font-semibold text-white">
              Where Connections Become Opportunities.
            </p>
            <p className="mt-2 text-xs leading-relaxed text-slate-400">
              Strategic Relationships. Shared Success. Launching in Dallas-Fort Worth, Texas and architected for national business collaboration.
            </p>
          </div>

          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-[#22C8E5]">
              EVOALLIANCE Platform
            </div>
            <ul className="mt-4 flex flex-col gap-2.5 text-xs">
              <li><Link href="/about" className="hover:text-white">About EVOALLIANCE</Link></li>
              <li><Link href="/network" className="hover:text-white">Business Network</Link></li>
              <li><Link href="/membership" className="hover:text-white">Business Membership</Link></li>
              <li><Link href="/opportunities" className="hover:text-white">Opportunity Center</Link></li>
              <li><Link href="/events-calendar" className="hover:text-white">Alliance Events</Link></li>
              <li><Link href="/resources" className="hover:text-white">Alliance Insights</Link></li>
            </ul>
          </div>

          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-[#22C8E5]">
              EVOBRAND ONE Ecosystem
            </div>
            <ul className="mt-4 flex flex-col gap-2.5 text-xs">
              <li>
                <Link href="/ecosystem" className="hover:text-white">
                  CONNECT · EVOALLIANCE
                </Link>
              </li>
              <li>
                <a
                  href={evogovconUrl("footer")}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-white"
                >
                  COMPETE · EVOGOVCON ↗
                </a>
              </li>
              <li>
                <a
                  href="https://evobrandai.com/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-white"
                >
                  EVOLVE · EVOBRAND AI ↗
                </a>
              </li>
              <li>
                <a
                  href="https://evobrand.net/evocore/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-white"
                >
                  EXECUTE · EVOCORE ↗
                </a>
              </li>
              <li>
                <Link href="/ecosystem#bolt" className="hover:text-white">
                  BOLT · AI Business Concierge
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-[#22C8E5]">
              Member &amp; Executive Access
            </div>
            <ul className="mt-4 flex flex-col gap-2.5 text-xs">
              <li><Link href="/join" className="font-semibold text-[#22C8E5] hover:underline">Join the Alliance</Link></li>
              <li><Link href="/login" className="hover:text-white">Business Intelligence Hub Login</Link></li>
              <li><Link href="/contact" className="hover:text-white">Strategic Partnerships &amp; Inquiries</Link></li>
            </ul>
          </div>
        </div>

        <div className="mt-12 flex flex-col items-start justify-between gap-4 border-t border-white/10 pt-8 text-xs text-slate-400 sm:flex-row sm:items-center">
          <div>
            © {new Date().getFullYear()} EVOBRAND CONCEPTS, LLC. An EVOBRAND ONE Platform. All rights reserved.
          </div>
          <div className="font-semibold tracking-wide text-slate-300">
            Connect. Compete. Evolve. Execute.
          </div>
        </div>
      </div>
    </footer>
  );
}
