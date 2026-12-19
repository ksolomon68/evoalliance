"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { ButtonLink } from "@/components/ui/Button";
import { HeroCanvas } from "@/components/marketing/HeroCanvas";

type DivisionId = "connect" | "compete" | "evolve" | "execute";
type StageMode = "topology" | "trace";

interface Division {
  id: DivisionId;
  keyHint: string;
  pillar: string;
  name: string;
  subtitle: string;
  signal: string;
  description: string;
  href: string;
  external?: boolean;
  positionClass: string;
  /** SVG anchor point on the 540x420 viewBox */
  anchor: { x: number; y: number };
  /** Control point for the curved conduit from center (270, 210) */
  control: { x: number; y: number };
  satellites: string[];
}

interface SatelliteNode {
  id: string;
  label: string;
  x: number;
  y: number;
  divisions: DivisionId[];
}

interface TraceScenario {
  id: string;
  label: string;
  query: string;
  route: string;
  divisionId: DivisionId;
  factors: {
    label: string;
    detail: string;
    weight: number;
  }[];
  outcome: string;
  href: string;
}

const DIVISIONS: Division[] = [
  {
    id: "connect",
    keyHint: "1",
    pillar: "CONNECT",
    name: "EVOALLIANCE",
    subtitle: "Relationships",
    signal: "Capability profiles with evidence labels & tracked Strategic Referrals",
    description:
      "Match with complementary DFW and nationwide partners using transparent NAICS, industry, and certification alignment.",
    href: "/network",
    positionClass: "stage-node-north",
    anchor: { x: 270, y: 74 },
    control: { x: 270, y: 140 },
    satellites: ["naics", "referrals", "dfw"],
  },
  {
    id: "compete",
    keyHint: "2",
    pillar: "COMPETE",
    name: "EVOGOVCON",
    subtitle: "Opportunities",
    signal: "Procurement intelligence & prime-sub teaming pathways",
    description:
      "Surface municipal, state, and federal RFPs and assemble teaming alliances with partners whose evidence you can review.",
    href: "/ecosystem",
    positionClass: "stage-node-east",
    anchor: { x: 432, y: 210 },
    control: { x: 356, y: 210 },
    satellites: ["naics", "teaming", "rfps"],
  },
  {
    id: "execute",
    keyHint: "3",
    pillar: "EXECUTE",
    name: "EVOCORE",
    subtitle: "Transformation",
    signal: "Custom software, AI agents & operational automation",
    description:
      "Deploy production software systems, custom AI workflows, and process automation tailored to scaling teams.",
    href: "/ecosystem#evocore",
    positionClass: "stage-node-south",
    anchor: { x: 270, y: 346 },
    control: { x: 270, y: 280 },
    satellites: ["agents", "teaming", "readiness"],
  },
  {
    id: "evolve",
    keyHint: "4",
    pillar: "EVOLVE",
    name: "EVOBRAND AI",
    subtitle: "Intelligence",
    signal: "Applied AI education, executive training & governance",
    description:
      "Benchmark organizational AI readiness and equip leadership with practical governance and implementation playbooks.",
    href: "/resources",
    positionClass: "stage-node-west",
    anchor: { x: 108, y: 210 },
    control: { x: 184, y: 210 },
    satellites: ["readiness", "agents", "dfw"],
  },
];

const SATELLITES: SatelliteNode[] = [
  { id: "naics", label: "NAICS", x: 382, y: 100, divisions: ["connect", "compete"] },
  { id: "referrals", label: "Referrals", x: 158, y: 100, divisions: ["connect"] },
  { id: "rfps", label: "RFPs", x: 428, y: 312, divisions: ["compete"] },
  { id: "teaming", label: "Teaming", x: 374, y: 328, divisions: ["compete", "execute"] },
  { id: "agents", label: "AI Agents", x: 162, y: 324, divisions: ["execute", "evolve"] },
  { id: "readiness", label: "Readiness", x: 112, y: 120, divisions: ["evolve", "execute"] },
  { id: "dfw", label: "DFW Core", x: 114, y: 300, divisions: ["connect", "evolve"] },
];

const TRACE_SCENARIOS: TraceScenario[] = [
  {
    id: "govcon",
    label: "GovCon Teaming",
    query: "NAICS 541512 · Cloud Modernization · DFW Prime seeking certified sub",
    route: "EVOALLIANCE → EVOGOVCON",
    divisionId: "compete",
    factors: [
      { label: "Capability & NAICS Fit", detail: "541512 + FedRAMP delivery overlap", weight: 94 },
      { label: "Certification Synergy", detail: "Prime + HUB / WOSB teaming match", weight: 89 },
      { label: "Regional Corridor", detail: "Dallas–Fort Worth metro alignment", weight: 96 },
    ],
    outcome: "Explainable teaming dossier ready for warm introduction",
    href: "/opportunities",
  },
  {
    id: "referral",
    label: "Strategic Referral",
    query: "Growth-stage logistics firm · Needs enterprise cybersecurity audit",
    route: "EVOALLIANCE · CONNECT",
    divisionId: "connect",
    factors: [
      { label: "Documented Capability", detail: "SOC 2 & zero-trust advisory profile (illustrative)", weight: 92 },
      { label: "Decision-Maker Access", detail: "Direct executive sponsor in network", weight: 95 },
      { label: "Referral Trackability", detail: "Closed-loop outcome attribution", weight: 88 },
    ],
    outcome: "Direct executive intro queued with transparent match rationale",
    href: "/network",
  },
  {
    id: "ai-ops",
    label: "AI Transformation",
    query: "Regional services group · Executive AI governance + workflow agents",
    route: "EVOBRAND AI → EVOCORE",
    divisionId: "execute",
    factors: [
      { label: "Readiness Benchmark", detail: "Leadership governance baseline set", weight: 91 },
      { label: "Automation Leverage", detail: "Intake & proposal triage workflows", weight: 97 },
      { label: "Production Delivery", detail: "Custom agent architecture via EVOCORE", weight: 93 },
    ],
    outcome: "Phased AI readiness roadmap handed off to engineering execution",
    href: "/ecosystem",
  },
];

export function AllianceHero() {
  const heroRef = useRef<HTMLElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);

  const [activeId, setActiveId] = useState<DivisionId>("connect");
  const [mode, setMode] = useState<StageMode>("topology");
  const [autoCycle, setAutoCycle] = useState(true);
  const [scenarioIdx, setScenarioIdx] = useState(0);

  const activeDivision =
    DIVISIONS.find((d) => d.id === activeId) ?? DIVISIONS[0];
  const activeScenario = TRACE_SCENARIOS[scenarioIdx] ?? TRACE_SCENARIOS[0];

  // Auto-cycle through ecosystem divisions while idle in topology mode
  useEffect(() => {
    if (!autoCycle || mode !== "topology") return;
    if (
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }

    const timer = window.setInterval(() => {
      setActiveId((prev) => {
        const idx = DIVISIONS.findIndex((d) => d.id === prev);
        return DIVISIONS[(idx + 1) % DIVISIONS.length].id;
      });
    }, 4600);

    return () => window.clearInterval(timer);
  }, [autoCycle, mode]);

  // Keyboard shortcuts 1-4 to inspect divisions directly
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable)
      ) {
        return;
      }
      const match = DIVISIONS.find((d) => d.keyHint === e.key);
      if (match) {
        setAutoCycle(false);
        setMode("topology");
        setActiveId(match.id);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  // Zero-rerender pointer spotlight & subtle 3D stage tilt
  const handleHeroPointerMove = useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      const el = heroRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const x = ((e.clientX - rect.left) / rect.width) * 100;
      const y = ((e.clientY - rect.top) / rect.height) * 100;
      el.style.setProperty("--mx", `${x.toFixed(2)}%`);
      el.style.setProperty("--my", `${y.toFixed(2)}%`);
    },
    []
  );

  const handleStagePointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      const el = stageRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const nx = (e.clientX - rect.left) / rect.width - 0.5;
      const ny = (e.clientY - rect.top) / rect.height - 0.5;
      el.style.setProperty("--rx", `${(-ny * 5.5).toFixed(2)}deg`);
      el.style.setProperty("--ry", `${(nx * 6.5).toFixed(2)}deg`);
      el.style.setProperty("--sx", `${((nx + 0.5) * 100).toFixed(1)}%`);
      el.style.setProperty("--sy", `${((ny + 0.5) * 100).toFixed(1)}%`);
    },
    []
  );

  const handleStagePointerLeave = useCallback(() => {
    const el = stageRef.current;
    if (!el) return;
    el.style.setProperty("--rx", "0deg");
    el.style.setProperty("--ry", "0deg");
  }, []);

  const selectDivision = (id: DivisionId) => {
    setAutoCycle(false);
    setActiveId(id);
  };

  return (
    <section
      ref={heroRef}
      className="alliance-hero"
      onPointerMove={handleHeroPointerMove}
    >
      <HeroCanvas />
      <div className="hero-spotlight" aria-hidden="true" />
      <div className="hero-vignette" aria-hidden="true" />

      <div className="hero-layout">
        {/* Left Column: Editorial + Architectural Proof */}
        <div className="hero-copy">
          <div className="hero-eyebrow">
            <span className="eyebrow-pulse" aria-hidden="true" />
            <span>THE INTELLIGENT BUSINESS NETWORK</span>
            <span className="eyebrow-divider" aria-hidden="true">/</span>
            <span className="eyebrow-tag">EVOBRAND ONE</span>
          </div>

          <h1>
            Where connections become{" "}
            <em className="hero-accent">
              opportunities.
              <svg
                className="hero-underline"
                viewBox="0 0 320 14"
                fill="none"
                aria-hidden="true"
              >
                <path
                  d="M2 10.5C78 3.2 214 1.8 318 9.2"
                  stroke="url(#hero-underline-grad)"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                />
                <defs>
                  <linearGradient
                    id="hero-underline-grad"
                    x1="2"
                    y1="10"
                    x2="318"
                    y2="10"
                    gradientUnits="userSpaceOnUse"
                  >
                    <stop stopColor="#22C8E5" stopOpacity="0.15" />
                    <stop offset="0.45" stopColor="#75DFEA" />
                    <stop offset="1" stopColor="#22C8E5" stopOpacity="0.2" />
                  </linearGradient>
                </defs>
              </svg>
            </em>
          </h1>

          <p>
            EVOALLIANCE connects entrepreneurs, executives, and strategic
            partners through explainable capability matching — uniting
            relationships, government contracting, applied AI, and custom
            execution in one intelligent ecosystem.
          </p>

          <div className="hero-actions">
            <ButtonLink href="/join" size="lg" className="hero-cta-primary">
              <span>Join the Alliance</span>
              <span className="hero-cta-arrow" aria-hidden="true">↗</span>
            </ButtonLink>
            <Link href="/about" className="hero-secondary">
              <span>Discover the difference</span>
              <span aria-hidden="true">→</span>
            </Link>
          </div>

          <div className="hero-specs" role="list" aria-label="Network highlights">
            <div className="hero-spec" role="listitem">
              <span className="hero-spec-label">FOOTPRINT</span>
              <strong>Dallas–Fort Worth</strong>
              <small>Built for nationwide reach</small>
            </div>
            <div className="hero-spec" role="listitem">
              <span className="hero-spec-label">MATCH ENGINE</span>
              <strong>Explainable Graph</strong>
              <small>NAICS · Certs · Capabilities</small>
            </div>
            <div className="hero-spec" role="listitem">
              <span className="hero-spec-label">ARCHITECTURE</span>
              <strong>4 Divisions</strong>
              <small>Connect · Compete · Evolve · Execute</small>
            </div>
          </div>
        </div>

        {/* Right Column: Interactive Ecosystem Intelligence Stage */}
        <div
          ref={stageRef}
          className="intelligence-stage"
          onPointerMove={handleStagePointerMove}
          onPointerLeave={handleStagePointerLeave}
          onMouseEnter={() => setAutoCycle(false)}
        >
          <div className="stage-glare" aria-hidden="true" />

          {/* Stage Chrome Header */}
          <div className="stage-header">
            <div className="stage-title">
              <span className="map-status" aria-hidden="true" />
              <span>ECOSYSTEM INTELLIGENCE</span>
            </div>

            <div className="stage-controls">
              <div className="stage-mode-switch" role="tablist" aria-label="Stage view">
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === "topology"}
                  className={mode === "topology" ? "is-active" : ""}
                  onClick={() => setMode("topology")}
                >
                  Topology
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === "trace"}
                  className={mode === "trace" ? "is-active" : ""}
                  onClick={() => {
                    setAutoCycle(false);
                    setMode("trace");
                    setActiveId(activeScenario.divisionId);
                  }}
                >
                  Match Trace
                </button>
              </div>

              {mode === "topology" && (
                <button
                  type="button"
                  className="stage-cycle-btn"
                  onClick={() => setAutoCycle((prev) => !prev)}
                  aria-pressed={autoCycle}
                  title={autoCycle ? "Pause auto-cycle" : "Resume auto-cycle"}
                >
                  {autoCycle ? "II" : "▶"}
                </button>
              )}
            </div>
          </div>

          {/* Stage Body */}
          {mode === "topology" ? (
            <div className="stage-topology">
              <svg
                className="stage-svg"
                viewBox="0 0 540 420"
                fill="none"
                aria-hidden="true"
              >
                <defs>
                  <radialGradient id="core-glow" cx="50%" cy="50%" r="50%">
                    <stop offset="0%" stopColor="#22C8E5" stopOpacity="0.32" />
                    <stop offset="65%" stopColor="#22C8E5" stopOpacity="0.06" />
                    <stop offset="100%" stopColor="#22C8E5" stopOpacity="0" />
                  </radialGradient>
                  <linearGradient id="conduit-active" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#22C8E5" stopOpacity="0.3" />
                    <stop offset="50%" stopColor="#75DFEA" stopOpacity="1" />
                    <stop offset="100%" stopColor="#22C8E5" stopOpacity="0.55" />
                  </linearGradient>
                </defs>

                {/* Ambient Core Halo */}
                <circle cx="270" cy="210" r="138" fill="url(#core-glow)" />

                {/* Architectural Concentric Rings */}
                <circle
                  cx="270"
                  cy="210"
                  r="168"
                  stroke="rgba(135, 183, 211, 0.16)"
                  strokeDasharray="3 9"
                  className="stage-orbit-slow"
                />
                <circle
                  cx="270"
                  cy="210"
                  r="118"
                  stroke="rgba(86, 218, 240, 0.14)"
                />
                <circle
                  cx="270"
                  cy="210"
                  r="72"
                  stroke="rgba(34, 200, 229, 0.22)"
                  strokeDasharray="2 5"
                  className="stage-orbit-reverse"
                />

                {/* Secondary Satellite Arcs for Active Division */}
                {SATELLITES.map((sat) => {
                  const isLinked = sat.divisions.includes(activeId);
                  return (
                    <g key={sat.id}>
                      <line
                        x1={activeDivision.anchor.x}
                        y1={activeDivision.anchor.y}
                        x2={sat.x}
                        y2={sat.y}
                        stroke={isLinked ? "#56DAF0" : "rgba(135, 183, 211, 0.12)"}
                        strokeOpacity={isLinked ? 0.55 : 0.25}
                        strokeWidth={isLinked ? 1.2 : 0.75}
                        strokeDasharray={isLinked ? "3 4" : undefined}
                        className={isLinked ? "stage-link-flow" : undefined}
                      />
                      <circle
                        cx={sat.x}
                        cy={sat.y}
                        r={isLinked ? 4.2 : 2.6}
                        fill={isLinked ? "#75DFEA" : "rgba(148, 163, 184, 0.45)"}
                      />
                      <text
                        x={sat.x}
                        y={sat.y - 9}
                        textAnchor="middle"
                        className={`stage-sat-label ${isLinked ? "is-active" : ""}`}
                      >
                        {sat.label}
                      </text>
                    </g>
                  );
                })}

                {/* Primary Conduits from Core to Divisions */}
                {DIVISIONS.map((div) => {
                  const isActive = div.id === activeId;
                  const pathD = `M 270 210 Q ${div.control.x} ${div.control.y} ${div.anchor.x} ${div.anchor.y}`;
                  return (
                    <g key={div.id}>
                      <path
                        d={pathD}
                        stroke={isActive ? "#22C8E5" : "rgba(135, 183, 211, 0.22)"}
                        strokeWidth={isActive ? 2 : 1.1}
                        strokeOpacity={isActive ? 0.85 : 0.5}
                      />
                      {isActive && (
                        <>
                          <path
                            d={pathD}
                            stroke="#75DFEA"
                            strokeWidth="2.4"
                            strokeDasharray="8 12"
                            className="stage-conduit-stream"
                          />
                          <circle r="4" fill="#75DFEA">
                            <animateMotion
                              dur="1.8s"
                              repeatCount="indefinite"
                              path={pathD}
                            />
                          </circle>
                          <circle r="2.5" fill="#FFFFFF">
                            <animateMotion
                              dur="1.8s"
                              begin="0.9s"
                              repeatCount="indefinite"
                              path={pathD}
                            />
                          </circle>
                        </>
                      )}
                    </g>
                  );
                })}
              </svg>

              {/* Central Core Node */}
              <div className="stage-core">
                <span className="stage-core-kicker">CORE NODE</span>
                <strong>Your Business</strong>
                <span className="stage-core-sub">
                  Active: {activeDivision.pillar}
                </span>
              </div>

              {/* Interactive Division Nodes */}
              {DIVISIONS.map((div) => {
                const isActive = div.id === activeId;
                return (
                  <button
                    key={div.id}
                    type="button"
                    onMouseEnter={() => selectDivision(div.id)}
                    onFocus={() => selectDivision(div.id)}
                    onClick={() => selectDivision(div.id)}
                    aria-pressed={isActive}
                    className={`stage-node ${div.positionClass} ${
                      isActive ? "is-active" : ""
                    }`}
                  >
                    <div className="stage-node-top">
                      <span>{div.pillar}</span>
                      <kbd>{div.keyHint}</kbd>
                    </div>
                    <strong>{div.subtitle}</strong>
                    <small>{div.name}</small>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="stage-trace">
              <div className="trace-scenarios" role="tablist" aria-label="Matchmaking scenarios">
                {TRACE_SCENARIOS.map((sc, i) => (
                  <button
                    key={sc.id}
                    type="button"
                    role="tab"
                    aria-selected={scenarioIdx === i}
                    className={`trace-pill ${scenarioIdx === i ? "is-active" : ""}`}
                    onClick={() => {
                      setScenarioIdx(i);
                      setActiveId(sc.divisionId);
                    }}
                  >
                    {sc.label}
                  </button>
                ))}
              </div>

              <div className="trace-query-box">
                <div className="trace-meta">
                  <span>01 · SIGNAL INPUT</span>
                  <span className="trace-route">{activeScenario.route}</span>
                </div>
                <code>{activeScenario.query}</code>
              </div>

              <div className="trace-factors">
                <div className="trace-meta">
                  <span>02 · EXPLAINABLE WEIGHTS</span>
                  <span>DETERMINISTIC</span>
                </div>
                {activeScenario.factors.map((f) => (
                  <div key={f.label} className="trace-factor-row">
                    <div className="trace-factor-head">
                      <strong>{f.label}</strong>
                      <span title="Illustrative example, not a real score">{f.weight}% (example)</span>
                    </div>
                    <div className="trace-bar-track" aria-hidden="true">
                      <div
                        className="trace-bar-fill"
                        style={{ width: `${f.weight}%` }}
                      />
                    </div>
                    <small>{f.detail}</small>
                  </div>
                ))}
              </div>

              <div className="trace-outcome">
                <div>
                  <span className="trace-outcome-label">03 · RESOLUTION</span>
                  <p>{activeScenario.outcome}</p>
                </div>
                <Link href={activeScenario.href} className="trace-outcome-link">
                  Inspect <span aria-hidden="true">↗</span>
                </Link>
              </div>
            </div>
          )}

          {/* Inspector Footer */}
          <div className="stage-inspector">
            <div className="stage-inspector-copy">
              <span className="stage-inspector-tag">
                {activeDivision.pillar} · {activeDivision.name}
              </span>
              <p>{activeDivision.signal}</p>
            </div>
            <Link
              href={activeDivision.href}
              className="stage-inspector-link"
              aria-label={`Explore ${activeDivision.name}`}
            >
              Explore <span aria-hidden="true">↗</span>
            </Link>
          </div>
        </div>
      </div>

      <div className="hero-foundation">
        <div className="hero-foundation-left">
          <span>STRATEGIC RELATIONSHIPS. SHARED SUCCESS.</span>
          <span className="hero-kbd-hint" aria-hidden="true">
            TIP: PRESS <kbd>1</kbd>–<kbd>4</kbd> TO INSPECT DIVISIONS
          </span>
        </div>
        <a href="#member-advantages">
          See what moves you forward <span aria-hidden="true">↓</span>
        </a>
      </div>
    </section>
  );
}
