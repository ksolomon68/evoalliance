import Image from "next/image";
import Link from "next/link";

type Size = "sm" | "md" | "lg";

const heightClasses: Record<Size, string> = {
  sm: "h-9",
  md: "h-12",
  lg: "h-16",
};

/**
 * Official EVOALLIANCE artwork (transparent PNG with the "Connects | Empowers | Grows" tagline).
 * The white "EVO" and tagline are designed for dark brand surfaces.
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
      className={`inline-flex max-w-full items-center ${className}`}
    >
      <Image
        src="/evoalliance-logo-2026.png"
        alt="EVOALLIANCE — The Intelligent Business Network"
        width={1000}
        height={197}
        unoptimized
        loading="eager"
        className={`${heightClasses[size]} max-w-full w-auto select-none object-contain`}
      />
    </span>
  );

  if (href) {
    return (
      <Link href={href} aria-label="EVOALLIANCE Home" className="inline-flex items-center">
        {badge}
      </Link>
    );
  }

  return badge;
}
