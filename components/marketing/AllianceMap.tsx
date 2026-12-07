import Link from "next/link";

/** An explorable ecosystem diagram, rather than simulated member activity. */
export function AllianceMap() {
  return (
    <div className="alliance-map">
      <div className="map-caption"><span className="map-status" /> THE POWER OF A CONNECTED BUSINESS</div>
      <div className="map-canvas">
        <svg className="map-lines" viewBox="0 0 520 440" fill="none" aria-hidden="true">
          <circle cx="260" cy="220" r="155" stroke="currentColor" strokeDasharray="3 8" />
          <circle cx="260" cy="220" r="105" stroke="currentColor" />
          <path d="M260 80V160M105 220H190M330 220H415M260 280V360" stroke="var(--evo-cyan)" strokeOpacity=".6" />
          <circle cx="260" cy="127" r="4" fill="var(--evo-cyan)" />
          <circle cx="370" cy="220" r="4" fill="var(--evo-cyan)" />
          <circle cx="260" cy="320" r="4" fill="var(--evo-cyan)" />
          <circle cx="155" cy="220" r="4" fill="var(--evo-cyan)" />
        </svg>
        <div className="map-center"><span>YOUR NEXT CHAPTER</span><strong>Your business.</strong><span>Connected to possibility.</span></div>
        <Link href="/network" className="map-node map-north"><span>CONNECT ↗</span><strong>Relationships</strong><small>EVOALLIANCE</small></Link>
        <Link href="/ecosystem" className="map-node map-east"><span>COMPETE ↗</span><strong>Opportunities</strong><small>EVOGovCon</small></Link>
        <Link href="/ecosystem#evocore" className="map-node map-south"><span>EXECUTE ↗</span><strong>Transformation</strong><small>EVOCore</small></Link>
        <Link href="/resources" className="map-node map-west"><span>EVOLVE ↗</span><strong>Intelligence</strong><small>EVOBRAND AI</small></Link>
      </div>
      <div className="map-footer"><span>One ecosystem. Built around you.</span><Link href="/ecosystem" aria-label="Explore the EVOBRAND ONE ecosystem">Explore <span aria-hidden="true">↗</span></Link></div>
    </div>
  );
}
