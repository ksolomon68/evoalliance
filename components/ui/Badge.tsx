import type { ReactNode } from "react";

export type BadgeTone = "cyan" | "navy" | "gold" | "teal" | "green" | "muted" | "danger" | "amber";

const toneClasses: Record<BadgeTone, string> = {
  cyan: "bg-[#22C8E5]/15 text-[#56DAF0] border-[#22C8E5]/35",
  navy: "bg-[#003258] text-white border-white/20",
  gold: "bg-[#22C8E5]/15 text-[#56DAF0] border-[#22C8E5]/35",
  teal: "bg-[#22C8E5]/12 text-[#22C8E5] border-[#22C8E5]/30",
  green: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
  amber: "bg-amber-500/15 text-amber-300 border-amber-500/30",
  muted: "bg-white/5 text-slate-300 border-white/15",
  danger: "bg-rose-500/15 text-rose-300 border-rose-500/30",
};

export function Badge({
  tone = "muted",
  children,
}: {
  tone?: BadgeTone;
  children: ReactNode;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${toneClasses[tone]}`}
    >
      {children}
    </span>
  );
}
