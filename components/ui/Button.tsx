import Link from "next/link";
import type { ButtonHTMLAttributes, ReactNode } from "react";

type Variant = "filled" | "outline" | "ghost" | "navy";
type Size = "sm" | "md" | "lg";

const variantClasses: Record<Variant, string> = {
  filled:
    "bg-[#22C8E5] text-[#031120] hover:bg-[#56DAF0] shadow-sm",
  navy:
    "bg-[#003258] text-white border border-white/15 hover:border-[#22C8E5]/60 hover:bg-[#063E6E]",
  outline:
    "bg-transparent border border-white/20 text-white hover:border-[#22C8E5] hover:text-[#22C8E5]",
  ghost:
    "bg-transparent text-text-muted hover:text-white hover:bg-white/5",
};

const sizeClasses: Record<Size, string> = {
  sm: "text-xs px-3.5 py-1.5 rounded-lg",
  md: "text-sm px-5 py-2.5 rounded-lg",
  lg: "text-base px-7 py-3.5 rounded-xl",
};

const base =
  "inline-flex items-center justify-center gap-2 font-semibold tracking-tight transition-colors duration-150 disabled:opacity-50 disabled:cursor-not-allowed";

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
