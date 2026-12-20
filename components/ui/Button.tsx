import Link from "next/link";
import type { ButtonHTMLAttributes, ReactNode } from "react";

type Variant = "filled" | "outline" | "ghost" | "navy";
type Size = "sm" | "md" | "lg";

const variantClasses: Record<Variant, string> = {
  filled:
    "bg-cyan text-obsidian hover:bg-cyan-bright shadow-sm",
  navy:
    "bg-brand-navy text-white border border-white/15 hover:border-cyan/60 hover:bg-[#063E6E]",
  outline:
    "bg-transparent border border-white/20 text-white hover:border-cyan hover:text-cyan",
  ghost:
    "bg-transparent text-text-muted hover:text-white hover:bg-white/5",
};

const sizeClasses: Record<Size, string> = {
  sm: "min-h-9 text-label px-3.5 py-1.5 rounded-control",
  md: "min-h-11 text-sm px-5 py-2.5 rounded-control",
  lg: "text-base px-7 py-3.5 rounded-control",
};

const base =
  "evo-control inline-flex text-center items-center justify-center gap-2 font-semibold tracking-tight transition-colors duration-150 disabled:opacity-50 disabled:cursor-not-allowed";

type CommonProps = {
  variant?: Variant;
  size?: Size;
  children: ReactNode;
  className?: string;
};

export function Button({
  variant = "filled",
  size = "md",
  className = "",
  ...props
}: CommonProps & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      className={`${base} ${variantClasses[variant]} ${sizeClasses[size]} ${className}`}
      {...props}
    />
  );
}

export function ButtonLink({
  href,
  variant = "filled",
  size = "md",
  className = "",
  children,
  target,
  rel,
}: CommonProps & { href: string; target?: string; rel?: string }) {
  return (
    <Link
      href={href}
      target={target}
      rel={rel}
      className={`${base} ${variantClasses[variant]} ${sizeClasses[size]} ${className}`}
    >
      {children}
    </Link>
  );
}
