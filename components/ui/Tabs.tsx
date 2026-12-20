"use client";

import { useId, useState } from "react";
import type { ReactNode } from "react";

export function Tabs({
  tabs,
  label = "Sections",
}: {
  label?: string;
  tabs: { label: string; content: ReactNode }[];
}) {
  const id = useId();
  const [active, setActive] = useState(0);

  return (
    <div>
      <div role="tablist" aria-label={label} className="mb-4 flex gap-1 overflow-x-auto border-b border-card-border p-1.5">
        {tabs.map((tab, i) => (
          <button
            key={tab.label}
            type="button"
            role="tab"
            id={id + "-tab-" + i}
            aria-controls={id + "-panel-" + i}
            aria-selected={active === i}
            tabIndex={active === i ? 0 : -1}
            onKeyDown={event => {
              const next = {
                ArrowLeft: (i + tabs.length - 1) % tabs.length,
                ArrowRight: (i + 1) % tabs.length,
                Home: 0,
                End: tabs.length - 1,
              }[event.key];
              if (next === undefined) return;
              event.preventDefault();
              setActive(next);
              document.getElementById(id + "-tab-" + next)?.focus();
            }}
            onClick={() => setActive(i)}
            className={`shrink-0 min-h-11 px-4 py-2 text-sm font-semibold border-b-2 -mb-px transition-colors ${
              i === active
                ? "border-gold text-off-white"
                : "border-transparent text-text-muted hover:text-off-white"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>
      {tabs.map((tab, i) => (
        <div key={tab.label} role="tabpanel" hidden={i !== active} tabIndex={0}
          id={id + "-panel-" + i} aria-labelledby={id + "-tab-" + i}>
          {i === active && tab.content}
        </div>
      ))}
    </div>
  );
}
