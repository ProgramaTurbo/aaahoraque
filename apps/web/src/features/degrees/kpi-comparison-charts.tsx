"use client";
import { useId, useState } from "react";
import type { DegreeSummary } from "./types";
import { kpiDefinitions, type KpiCode } from "@/lib/degrees/kpi-model";
import type { OfferingComparisonKpis } from "@/lib/degrees/kpi-repository";
import { comparableKpis, kpiValueText } from "@/lib/degrees/kpi-presentation";
import { degreeColors, universityBarGroups } from "./kpi-comparison-data";
import { ComparisonPercentGauge } from "./comparison-percent-gauge";
import { CombinedPercentGauge } from "./combined-percent-gauge";

const modalityLabel = (offering: DegreeSummary) => ({ on_site: "Presencial", online: "Online", hybrid: "Híbrida" }[offering.modality ?? ""] ?? offering.modality ?? "Sin indicar");
export function KpiComparisonCharts({ data, offerings, degrees, code }: {
  data: OfferingComparisonKpis; offerings: DegreeSummary[]; degrees: DegreeSummary["degree"][]; code: KpiCode;
}) {
  const [page, setPage] = useState(1);
  const tooltipId = useId();
  const [hovered, setHovered] = useState<{ id: string; x: number; y: number } | null>(null);
  const groups = universityBarGroups(offerings, data.snapshots, code, comparableKpis);
  const pageSize = 12;
  const safePage = Math.min(page, Math.max(1, Math.ceil(groups.length / pageSize)));
  const shown = groups.slice((safePage - 1) * pageSize, safePage * pageSize);
  const color = (degreeId: string) => degreeColors[Math.max(0, degrees.findIndex((d) => d.id === degreeId)) % degreeColors.length];
  const percent = kpiDefinitions[code].unit === "percent";
  const maximum = percent ? 100 : Math.ceil(Math.max(1, ...groups.flatMap((g) => g.bars.map((b) => b.value ?? 0))));
  const ticks = percent ? [0, 25, 50, 75, 100] : Array.from({ length: maximum + 1 }, (_, year) => year);
  const visibleGroups = shown.map((group) => ({ ...group, visible: group.bars.filter((bar) => bar.value !== null) }));
  const heightOf = (group: typeof visibleGroups[number]) => Math.max(1, group.visible.length) * 16 + 28;
  const layout = visibleGroups.map((group, index) => ({ ...group, y: 16 + visibleGroups.slice(0, index).reduce((sum, previous) => sum + heightOf(previous), 0) }));
  const nextY = 16 + visibleGroups.reduce((sum, group) => sum + heightOf(group), 0);
  const hoveredBar = layout.flatMap((group) => group.visible).find((bar) => bar.offering.id === hovered?.id);
  return <section aria-label={kpiDefinitions[code].name} className="space-y-4">
    <h4 className="font-display text-xl">{kpiDefinitions[code].name}</h4>
    <ul className="flex flex-wrap gap-x-6 gap-y-2 text-sm" aria-label="Colores de las titulaciones">
      {degrees.map((degree) => <li key={degree.id} className="flex items-center gap-2"><span aria-hidden="true" className="inline-block size-3 shrink-0" style={{ backgroundColor: color(degree.id) }} />{degree.name}</li>)}
    </ul>
    <div>
      <figure className="info-card info-card-degree min-w-0 space-y-3 p-4">
        <figcaption className="font-semibold">Comparación de titulaciones por universidad y centro</figcaption>
        <p className="text-xs">Solo las ofertas elegidas en los desplegables · cohorte {data.referenceYear}. Cada {percent ? "medidor" : "barra"} corresponde a una oferta y centro concretos; sin promediar centros. Solo se dibujan valores con fuente, ventana y fórmula comparables.</p>
        {code === "dropout" && <p className="text-xs font-semibold">Menor es mejor</p>}
        {percent ? <div className="grid items-start gap-6 sm:grid-cols-2 xl:grid-cols-3">{shown.map((group) => <section key={group.id} aria-label={group.name} className="min-w-0 space-y-3 py-3">
          {new Set(group.bars.map(({ offering }) => offering.degree.id)).size > 1
            ? <CombinedPercentGauge entries={group.bars} color={color} code={code} />
            : <div className="grid gap-4">
            {group.bars.map((entry) => <ComparisonPercentGauge key={entry.offering.id} entry={entry} color={color(entry.offering.degree.id)} code={code} />)}
          </div>}
        </section>)}</div> : layout.some((g) => g.visible.length) ? <div className="relative" onPointerLeave={() => setHovered(null)}>
        <svg viewBox={`0 0 640 ${nextY + 36}`} className="w-full" role="group" aria-label={`Comparación por universidad y centro: ${kpiDefinitions[code].name}`}>
          {ticks.map((tick) => <g key={tick}>
            <line x1={190 + tick / maximum * 420} x2={190 + tick / maximum * 420} y1={0} y2={nextY} stroke="currentColor" strokeOpacity={0.15} strokeDasharray="3 3" />
            <text x={190 + tick / maximum * 420} y={nextY + 20} textAnchor="middle" fontSize={12} fill="currentColor">{tick}{percent ? "%" : tick === 1 ? " año" : " años"}</text>
          </g>)}
          {layout.map((group) => <g key={group.id}>
            <text x={180} y={group.y + Math.max(1, group.visible.length) * 8 - 3} textAnchor="end" fontSize={11} fill="currentColor">
              <title>{group.name}</title>
              <tspan x={180}>{group.universityName.length > 29 ? group.universityName.slice(0, 27) + "…" : group.universityName}</tspan>
              <tspan x={180} dy={14} fontSize={10}>{group.centerName.length > 32 ? group.centerName.slice(0, 30) + "…" : group.centerName}</tspan>
            </text>
            {group.visible.map((bar, index) => <g key={bar.offering.id} tabIndex={0} role="img"
              aria-label={`${bar.offering.degree.name} · ${group.name} · ${modalityLabel(bar.offering)}: ${kpiValueText(bar.snapshot)}`}
              aria-describedby={hovered?.id === bar.offering.id ? tooltipId : undefined}
              onPointerMove={(event) => {
                const bounds = event.currentTarget.ownerSVGElement!.getBoundingClientRect();
                setHovered({ id: bar.offering.id, x: Math.max(0, Math.min(event.clientX - bounds.left + 12, bounds.width - 280)), y: event.clientY - bounds.top + 16 });
              }}
              onPointerLeave={() => setHovered(null)}
              onFocus={(event) => {
                const bounds = event.currentTarget.ownerSVGElement!.getBoundingClientRect();
                const barBounds = event.currentTarget.getBoundingClientRect();
                setHovered({ id: bar.offering.id, x: Math.max(0, Math.min(barBounds.left - bounds.left, bounds.width - 280)), y: barBounds.bottom - bounds.top + 8 });
              }}
              onBlur={() => setHovered(null)} onKeyDown={(event) => { if (event.key === "Escape") setHovered(null); }}>
              <rect x={190} y={group.y + index * 16} width={bar.value! / maximum * 420} height={16} fill={color(bar.offering.degree.id)} />
              {bar.value === 0 && <circle cx={190} cy={group.y + index * 16 + 8} r={2} fill={color(bar.offering.degree.id)} />}
              <rect x={190} y={group.y + index * 16} width={Math.max(8, bar.value! / maximum * 420)} height={16} fill="transparent" className="cursor-default" />
            </g>)}
          </g>)}
        </svg>
        {hovered && hoveredBar && <div id={tooltipId} role="tooltip" className="pointer-events-none absolute z-20 w-70 max-w-full space-y-1 border border-[var(--color-border)] bg-[var(--color-bg-card)] p-3 text-xs shadow-lg" style={{ left: hovered.x, top: hovered.y }}>
          <p className="font-semibold" style={{ color: color(hoveredBar.offering.degree.id) }}>{hoveredBar.offering.degree.name}</p>
          <p>{hoveredBar.offering.university.name}</p>
          {hoveredBar.offering.center && <p>{hoveredBar.offering.center.name}</p>}
          <p>Modalidad: {modalityLabel(hoveredBar.offering)}</p>
          <p className="font-semibold">{kpiDefinitions[code].name}: {kpiValueText(hoveredBar.snapshot)}</p>
          <p>Cohorte de ingreso: {data.referenceYear}</p>
        </div>}
        </div> : <p>Sin datos comparables para este indicador.</p>}

        {groups.length > pageSize && <nav aria-label={`Universidades y centros de ${kpiDefinitions[code].name}`} className="flex gap-4 text-sm">
          <button type="button" className="underline disabled:opacity-40" disabled={safePage === 1} onClick={() => setPage(safePage - 1)}>Anterior</button>
          <span>Página {safePage} de {Math.ceil(groups.length / pageSize)}</span>
          <button type="button" className="underline disabled:opacity-40" disabled={safePage * pageSize >= groups.length} onClick={() => setPage(safePage + 1)}>Siguiente</button>
        </nav>}
      </figure>

    </div>
  </section>;
}
