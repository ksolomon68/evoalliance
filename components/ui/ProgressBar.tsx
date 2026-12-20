export function ProgressBar({
  label = "Progress",
  value,
  max,
  tone = "gold",
}: {
  label?: string;
  value: number;
  max: number | null;
  tone?: "gold" | "teal" | "danger";
}) {
  const pct = max ? Math.max(0, Math.min(100, Math.round((value / max) * 100))) : 0;
  const fillClass =
    tone === "danger" ? "bg-red-500" : tone === "teal" ? "bg-teal" : "bg-gold";

  return (
    <div className="w-full">
      <div role={max ? "progressbar" : undefined} aria-label={max ? label : undefined}
        aria-valuenow={max ? pct : undefined} aria-valuetext={max ? value + " of " + max : undefined}
        className="h-2 w-full rounded-full bg-white/15 overflow-hidden">
        {max ? (
          <div
            className={`h-full rounded-full ${fillClass}`}
            style={{ width: `${pct}%` }}
          />
        ) : (
          <div className={`h-full rounded-full ${fillClass} w-full opacity-40`} />
        )}
      </div>
      <div className="mt-1 text-label text-text-dim">
        {value} {max ? `/ ${max}` : "/ Unlimited"}
      </div>
    </div>
  );
}
