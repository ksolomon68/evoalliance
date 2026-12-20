import type { HTMLAttributes } from "react";

export function Card({
  className = "",
  ...props
}: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={`bg-card-bg border border-card-border rounded-panel p-6 ${className}`}
      {...props}
    />
  );
}
