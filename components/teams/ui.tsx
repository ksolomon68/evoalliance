import type { ReactNode } from "react";
import { SubmitButton } from "@/components/teams/SubmitButton";

export { SubmitButton };

export const inputClass =
  "w-full rounded-lg border border-white/20 bg-[#031120] px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-[#22C8E5] focus:outline-none focus:ring-2 focus:ring-[#22C8E5]/40";

export function Field({
  label,
  htmlFor,
  hint,
  children,
  className = "",
}: {
  label: string;
  htmlFor: string;
  hint?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={`flex flex-col gap-1 ${className}`}>
      <label htmlFor={htmlFor} className="text-xs font-semibold text-slate-200">
        {label}
      </label>
      {children}
      {hint && <p className="text-[11px] text-slate-400">{hint}</p>}
    </div>
  );
}

/** Shows ?notice= / ?error= from the redirect-after-post pattern. */
export function Notice({ notice, error }: { notice?: string; error?: string }) {
  if (!notice && !error) return null;
  return (
    <div
      role={error ? "alert" : "status"}
      className={`rounded-lg border px-4 py-3 text-sm ${
        error ? "border-rose-500/40 bg-rose-500/10 text-rose-200" : "border-emerald-500/40 bg-emerald-500/10 text-emerald-200"
      }`}
    >
      {error ?? notice}
    </div>
  );
}

export function SectionTitle({ children, id }: { children: ReactNode; id?: string }) {
  return (
    <h2 id={id} className="font-display text-lg font-bold text-white">
      {children}
    </h2>
  );
}

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed border-white/20 p-6 text-center">
      <p className="text-sm font-semibold text-white">{title}</p>
      {children && <div className="mt-2 text-xs text-slate-300">{children}</div>}
    </div>
  );
}

const STATE_TONE: Record<string, string> = {
  confirmed: "border-emerald-500/40 bg-emerald-500/15 text-emerald-200",
  partial: "border-amber-500/40 bg-amber-500/15 text-amber-200",
  potential: "border-sky-500/40 bg-sky-500/15 text-sky-200",
  unknown: "border-violet-500/40 bg-violet-500/15 text-violet-200",
  missing: "border-rose-500/40 bg-rose-500/15 text-rose-200",
};

export function StatePill({ state, children }: { state: string; children?: ReactNode }) {
  return (
    <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold ${STATE_TONE[state] ?? STATE_TONE.unknown}`}>
      {children ?? state}
    </span>
  );
}

export function Money({ amount, currency }: { amount: number | string | null | undefined; currency?: string | null }) {
  if (amount === null || amount === undefined || amount === "") return <span className="text-slate-400">Not disclosed</span>;
  const n = Number(amount);
  let text: string;
  try {
    text = new Intl.NumberFormat("en-US", { style: "currency", currency: currency || "USD", maximumFractionDigits: 0 }).format(n);
  } catch {
    text = `${currency ?? ""} ${n.toLocaleString("en-US")}`;
  }
  return <>{text}</>;
}
