"use client";

import { useFormStatus } from "react-dom";
import type { ReactNode } from "react";

const variants = {
  filled: "bg-[#22C8E5] text-[#031120] hover:bg-[#56DAF0]",
  outline: "border border-white/25 text-white hover:border-[#22C8E5] hover:text-[#22C8E5]",
  danger: "border border-rose-500/50 text-rose-200 hover:bg-rose-500/15",
};

export function SubmitButton({
  children,
  pendingLabel = "Saving…",
  variant = "filled",
  size = "md",
  name,
  value,
  className = "",
  confirmMessage,
}: {
  children: ReactNode;
  pendingLabel?: string;
  variant?: keyof typeof variants;
  size?: "sm" | "md";
  name?: string;
  value?: string;
  className?: string;
  confirmMessage?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      name={name}
      value={value}
      disabled={pending}
      aria-busy={pending}
      onClick={(e) => {
        if (confirmMessage && !window.confirm(confirmMessage)) e.preventDefault();
      }}
      className={`inline-flex items-center justify-center rounded-lg font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-white/70 disabled:cursor-wait disabled:opacity-60 ${
        size === "sm" ? "px-3 py-1.5 text-xs" : "px-4 py-2 text-sm"
      } ${variants[variant]} ${className}`}
    >
      {pending ? pendingLabel : children}
    </button>
  );
}
