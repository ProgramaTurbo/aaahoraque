"use client";
import { useState } from "react";
import type { OfferingComparisonKpis } from "@/lib/degrees/kpi-repository";
import { kpiDefinitions } from "@/lib/degrees/kpi-model";
import { comparableKpis, kpiValueText } from "@/lib/degrees/kpi-presentation";
import { CombinedPercentGauge } from "./combined-percent-gauge";
import { degreeColors, selectedKpiEntries, selectedPercentageKpis, type selectedDegreeOffers } from "./kpi-comparison-data";

export function SelectedPercentageKpis({ data, selected }: { data: OfferingComparisonKpis; selected: ReturnType<typeof selectedDegreeOffers> }) {
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const highlightedId = selected.some((item) => item.offering?.id === hoveredId) ? hoveredId : null;
  const color = (id: string) => degreeColors[Math.max(0, selected.findIndex((s) => s.degree.id === id))];
  const charts = selectedPercentageKpis.map((code) => ({ code, entries: selectedKpiEntries(data, selected, code, comparableKpis) }));
  return <section aria-label="Graduación, rendimiento y empleo de las ofertas seleccionadas" className="space-y-5">
    <h4 className="font-display text-xl">Graduación, rendimiento y empleo</h4>
    <p className="text-xs">{data.source === "synthetic" ? "Datos sintéticos" : "Datos oficiales"} · Cohorte {data.referenceYear} · Solo las ofertas elegidas en los desplegables.</p>
    <ul className="flex flex-wrap gap-x-6 gap-y-2 text-sm" aria-label="Colores de las titulaciones">
      {selected.map(({ degree }) => <li key={degree.id} className="flex items-center gap-2"><span aria-hidden="true" className="inline-block size-3 shrink-0" style={{ backgroundColor: color(degree.id) }} />{degree.name}</li>)}
    </ul>
    <div className="grid items-stretch gap-5 lg:grid-cols-3">
      {charts.map(({ code, entries }) => <figure key={code} className="info-card info-card-degree min-w-0 space-y-4 p-4">
        <figcaption className="min-h-12 text-base font-semibold">{kpiDefinitions[code].name}</figcaption>
        {entries.length ? <CombinedPercentGauge entries={entries} color={color} code={code} showLegend={false} showCenter={false} showValues={false} highlightedOfferingId={highlightedId} onOfferingHover={setHoveredId} /> : <p className="text-sm">Sin ofertas seleccionadas.</p>}
      </figure>)}
    </div>
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-left text-sm">
        <caption className="pb-3 text-left font-semibold">Porcentajes de las ofertas seleccionadas · Cohorte {data.referenceYear}</caption>
        <thead><tr className="border-b border-border"><th scope="col" className="min-w-60 p-3">Titulación y centro</th>{charts.map(({ code }) => <th key={code} scope="col" className="min-w-32 p-3 text-right">{kpiDefinitions[code].name}</th>)}</tr></thead>
        <tbody>{selected.map(({ degree, offering }) => <tr key={degree.id} className="border-b border-border">
          <th scope="row" className="p-3 align-top font-normal"><p className="flex items-start gap-2 font-semibold"><span aria-hidden="true" className="mt-1 inline-block size-3 shrink-0" style={{ backgroundColor: color(degree.id) }} />{degree.name}</p>
            <p className="mt-1 text-xs">{offering ? `${offering.university.name} · ${offering.center?.name ?? "Centro sin indicar"} · ${offering.modality ?? "Modalidad sin indicar"}` : "Sin oferta en esta provincia"}</p>
          </th>
          {charts.map(({ code, entries }) => {
            const entry = entries.find((item) => item.offering.id === offering?.id);
            return <td key={code} className="p-3 text-right align-top tabular-nums">
              <p className="font-semibold">{entry?.value !== null && entry?.value !== undefined ? kpiValueText(entry.snapshot) : !entry?.comparable && entry?.snapshot ? "No comparable" : "Sin datos"}</p>
              {entry?.value === null && entry.comparable && entry.snapshot?.reason && <p className="mt-1 text-xs">{entry.snapshot.reason}</p>}
            </td>;
          })}
        </tr>)}</tbody>
      </table>
    </div>
  </section>;
}
