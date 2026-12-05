import { kpiDefinitions, type KpiCode } from "@/lib/degrees/kpi-model";
import { kpiValueText } from "@/lib/degrees/kpi-presentation";
import type { universityBarGroups } from "./kpi-comparison-data";

type Entry = ReturnType<typeof universityBarGroups>[number]["bars"][number];
const known = (entry: Entry) => entry.value !== null && Number.isFinite(entry.value) && entry.value >= 0 && entry.value <= 100;
const modality = (entry: Entry) => ({ on_site: "Presencial", online: "Online", hybrid: "Híbrida" } as Record<string, string>)[entry.offering.modality ?? ""] ?? entry.offering.modality ?? "Sin indicar";
export function CombinedPercentGauge({ entries, color, code, showLegend = true, showCenter = true, showValues = true, highlightedOfferingId, onOfferingHover }: { entries: Entry[]; color: (degreeId: string) => string; code: KpiCode; showLegend?: boolean; showCenter?: boolean; showValues?: boolean; highlightedOfferingId?: string | null; onOfferingHover?: (id: string | null) => void }) {
  const innerRadius = Math.max(100, entries.length * 44);
  const outerRadius = innerRadius + (entries.length - 1) * 16;
  const center = outerRadius + 14;
  const width = center * 2;
  const highlightedEntry = entries.find((entry) => entry.offering.id === highlightedOfferingId);
  return <div className="relative min-w-0 space-y-3">
    {showLegend && <ul className="flex min-h-16 flex-col gap-2 text-xs text-fg">
      {entries.map((entry) => <li key={entry.offering.id} className="flex items-center gap-2">
        <span aria-hidden="true" className="size-3 shrink-0" style={{ backgroundColor: color(entry.offering.degree.id) }} />
        {entry.offering.degree.name} · {modality(entry)}
      </li>)}
    </ul>}
    <svg viewBox={`0 0 ${width} ${center + 32}`} className="mx-auto w-full max-w-64" role="group" aria-label={`${kpiDefinitions[code].name}: comparación de ofertas seleccionadas`}>
      {entries.map((entry, index) => {
        const radius = outerRadius - index * 16;
        const path = `M ${center - radius} ${center} A ${radius} ${radius} 0 0 1 ${center + radius} ${center}`;
        const available = known(entry);
        const value = available ? kpiValueText(entry.snapshot) : "Sin datos";
        const highlighted = highlightedOfferingId === entry.offering.id;
        const strokeWidth = highlighted ? 14 : 11;
        return <g key={entry.offering.id} tabIndex={0} role={available ? "meter" : "img"}
          aria-label={`${entry.offering.degree.name} · ${modality(entry)}: ${value}`}
          aria-valuemin={available ? 0 : undefined} aria-valuemax={available ? 100 : undefined} aria-valuenow={available ? entry.value! : undefined}
          aria-valuetext={available ? value : undefined}
          style={{ opacity: highlightedOfferingId && !highlighted ? 0.25 : 1 }} className="transition-opacity duration-150"
          onPointerEnter={onOfferingHover ? () => onOfferingHover(entry.offering.id) : undefined}
          onPointerLeave={onOfferingHover ? () => onOfferingHover(null) : undefined}
          onFocus={onOfferingHover ? () => onOfferingHover(entry.offering.id) : undefined}
          onBlur={onOfferingHover ? () => onOfferingHover(null) : undefined}
          onKeyDown={onOfferingHover ? (event) => { if (event.key === "Escape") onOfferingHover(null); } : undefined}>
          <path d={path} fill="none" stroke={highlighted ? color(entry.offering.degree.id) : "currentColor"} strokeOpacity={highlighted ? 0.25 : 0.12} strokeWidth={strokeWidth} pathLength={100} strokeDasharray={available ? undefined : "3 3"} />
          {available && entry.value! > 0 && <path d={path} fill="none" stroke={color(entry.offering.degree.id)} strokeWidth={strokeWidth} pathLength={100} strokeDasharray={`${entry.value} 100`} />}
          <path d={path} fill="none" stroke="transparent" strokeWidth={14} className="cursor-default" />
          {showValues && <>
            <circle cx={center - 64} cy={center - (entries.length - 1 - index) * 34 - 25} r={5} fill={color(entry.offering.degree.id)} aria-hidden="true" />
            <text x={center + 4} y={center - (entries.length - 1 - index) * 34 - 14} textAnchor="middle" fill="var(--color-fg)" fontSize={available ? 34 : 24} fontWeight={700}>{value}</text>
          </>}
        </g>;
      })}
      {!showValues && highlightedEntry && <text x={center} y={center - 24} textAnchor="middle" fill="var(--color-fg)" fontSize={42} fontWeight={700} pointerEvents="none">
        {known(highlightedEntry) ? kpiValueText(highlightedEntry.snapshot) : highlightedEntry.snapshot && !highlightedEntry.comparable ? "No comparable" : "Sin datos"}
      </text>}
      <text x={14} y={center + 24} textAnchor="middle" fill="currentColor" fontSize={11}>0 %</text>
      <text x={width - 14} y={center + 24} textAnchor="middle" fill="currentColor" fontSize={11}>100 %</text>
    </svg>
    {showCenter && entries[0] && <p className="mx-auto max-w-52 text-center text-xs font-semibold">{entries[0].offering.university.name} · {entries[0].offering.center?.name ?? "Centro sin indicar"}</p>}
  </div>;
}
