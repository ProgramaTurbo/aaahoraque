import type { ReactNode } from "react";
import { creditsFormat } from "@/lib/subjects/decision";

const digits = creditsFormat.format;

export function IndicatorCard({ title, source, children }: { title: string; source: string; children: ReactNode }) {
  return <section className="min-w-0 rounded-xl border border-border bg-bg-card p-4 sm:p-5">
    <header className="mb-4 flex flex-wrap items-baseline justify-between gap-2 border-b border-border pb-3">
      <h3 className="font-heading text-lg font-semibold">{title}</h3>
      <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${source === "Simulado" ? "bg-warning-bg text-warning-fg" : "bg-subjects-surface text-subjects"}`}>{source}</span>
    </header>
    {children}
  </section>;
}

export function StackedDistribution({ total, entries }: { total: number; entries: { label: string; count: number; color: string }[] }) {
  if (total <= 0) return null;
  return <div className="mt-2 space-y-2">
    <div aria-hidden="true" className="flex h-3 overflow-hidden rounded-full bg-bg-darker">
      {entries.map((entry) => <div key={entry.label} className={entry.color} style={{ width: `${entry.count * 100 / total}%` }} />)}
    </div>
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
      {entries.map((entry) => <li key={entry.label} className="flex items-center gap-1.5">
        <span aria-hidden="true" className={`size-2 rounded-full ${entry.color}`} />{entry.label} <strong>{digits(entry.count)}</strong>
      </li>)}
    </ul>
  </div>;
}
