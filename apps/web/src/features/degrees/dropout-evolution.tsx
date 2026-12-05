"use client";
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { OfferingComparisonKpis } from "@/lib/degrees/kpi-repository";
import { degreeColors, type selectedDegreeOffers } from "./kpi-comparison-data";
import { dropoutHistoryData } from "./dropout-history-data";

const number = new Intl.NumberFormat("es-ES", { maximumFractionDigits: 2 });
export function DropoutEvolution({ data, selected }: { data: OfferingComparisonKpis; selected: ReturnType<typeof selectedDegreeOffers> }) {
  const { history, series, points, unequalFollowup } = dropoutHistoryData(data, selected);
  const hasData = points.some((point) => series.some((s) => point[s.key] !== null));
  const multiple = series.some((s) => points.filter((p) => p[s.key] !== null).length > 1);
  const maximum = Math.min(100, Math.max(5, Math.ceil(Math.max(0, ...points.flatMap((p) => series.map((s) => p[s.key] ?? 0))) / 5) * 5));
  return <section aria-label="Abandono del estudio" className="space-y-4">
    <h4 className="font-display text-xl">Abandono del estudio</h4>
    <figure className="info-card info-card-degree min-w-0 space-y-4 p-4">
      <figcaption className="font-semibold">Evolución del abandono por cohorte</figcaption>
      <p className="text-xs">{data.source === "synthetic" ? "Datos sintéticos" : "Datos oficiales"} · Ofertas seleccionadas en los tres desplegables de centro · Menor es mejor.</p>
      {hasData ? <div className="h-96"><ResponsiveContainer width="100%" height="100%">
        <LineChart data={points} margin={{ left: 8, right: 20, top: 12, bottom: 8 }}>
          <CartesianGrid stroke="currentColor" strokeOpacity={0.15} strokeDasharray="3 3" />
          <XAxis dataKey="year" type="category" allowDecimals={false} />
          <YAxis domain={[0, maximum]} tickFormatter={(value: number) => `${number.format(value)} %`} />
          <Tooltip content={({ active, label }) => {
            if (!active) return null;
            const point = points.find((p) => p.year === Number(label));
            if (!point) return null;
            return <div className="max-w-xs space-y-3 border border-[var(--color-border)] bg-[var(--color-bg-card)] p-3 text-xs shadow-lg">
              <p className="font-semibold">Cohorte de ingreso: {label}</p>
              {series.map((item, index) => {
                const snapshot = history.find((s) => s.offeringId === item.offering?.id && s.referenceYear === Number(label));
                return <div key={item.degree.id} className="space-y-1">
                  <p className="font-semibold" style={{ color: degreeColors[index] }}>{item.degree.name}: {point[item.key] === null ? "Sin datos evaluables" : `${number.format(point[item.key]!)} %`}</p>
                  {item.offering && <p>{item.offering.university.name} · {item.offering.center?.name ?? "Centro sin indicar"} · {item.offering.modality ?? "Modalidad sin indicar"}</p>}
                  {snapshot && <p>Seguimiento: {snapshot.observationEndYear - snapshot.referenceYear + 1} cursos · hasta {snapshot.observationEndYear + 1}</p>}
                </div>;
              })}
            </div>;
          }} />
          <Legend wrapperStyle={{ fontSize: 12 }} />
          {series.map((item, index) => <Line key={item.degree.id} dataKey={item.key} name={item.degree.name} stroke={degreeColors[index]} strokeWidth={2} dot={{ r: 4 }} activeDot={{ r: 6 }} connectNulls={false} isAnimationActive={false} />)}
        </LineChart>
      </ResponsiveContainer></div> : <p>No hay cohortes con datos suficientes para representar el abandono de estas ofertas.</p>}
      {hasData && !multiple && <p className="text-xs">Solo hay un dato evaluable por oferta; se muestran puntos hasta disponer de más cohortes.</p>}
      {unequalFollowup && <p className="text-xs">Las cohortes tienen distintos tiempos de seguimiento. Se muestran las tasas publicadas, sin ajustarlas: la evolución no permite concluir por sí sola que el abandono mejore o empeore. Consulta el seguimiento de cada punto en el bocadillo.</p>}
      {data.historyTruncated && <p className="text-xs">El histórico consultado es parcial.</p>}
    </figure>
  </section>;
}
