import Image from "next/image";
import Link from "next/link";

type Size = "sm" | "md" | "lg";

const heightClasses: Record<Size, string> = {
  sm: "h-6",
  md: "h-8",
  lg: "h-10",
};

/**
 * Renders the untouched official EVOAlliance logo (`/evoalliance-logo.png`, 807x120)
 * with exact aspect-ratio preservation (`w-auto`) and `unoptimized` pixel fidelity.
 */
export function EvoBrandLogo({
  size = "md",
  href,
  className = "",
}: {
  size?: Size;
  href?: string;
  className?: string;
}) {
  const badge = (
    <span
      className={`inline-flex items-center rounded-lg border border-white/10 bg-black px-3 py-1.5 shadow-sm ${className}`}
    >
      <Image
        src="/evoalliance-logo.png"
        alt="EVOAlliance — The Intelligent Business Network"
        width={807}
        height={120}
        unoptimized
        priority
        className={`${heightClasses[size]} w-auto select-none object-contain`}
      />
    </span>
  );

  if (href) {
    return (
      <Link href={href} aria-label="EVOAlliance Home" className="inline-flex items-center">
        {badge}
      </Link>
    );
  }

  return badge;
}
