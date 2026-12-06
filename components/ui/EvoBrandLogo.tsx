import Image from "next/image";
import Link from "next/link";

type Size = "sm" | "md" | "lg";

const heightClasses: Record<Size, string> = {
  sm: "h-6",
  md: "h-8",
  lg: "h-10",
};

/**
 * Preserves the official artwork and blends its black matte into dark brand surfaces.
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
      className={`inline-flex max-w-full items-center mix-blend-screen ${className}`}
    >
      <Image
        src="/evoalliance-logo.png"
        alt="EVOAlliance — The Intelligent Business Network"
        width={807}
        height={120}
        unoptimized
        loading="eager"
        className={`${heightClasses[size]} max-w-full w-auto select-none object-contain`}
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
