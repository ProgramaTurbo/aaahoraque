import { criterionChartValue } from "./chart-data";
import { degreeColors } from "./kpi-comparison-data";
import { OfferingRadar } from "./offering-radar";
import type { DegreeSummary } from "./types";

export function OrientationFitExplanation({ offerings, activeCriteria }: {
  offerings: DegreeSummary[];
  activeCriteria?: string[];
}) {
  return <section className="info-card info-card-degree space-y-5 p-6" aria-labelledby="orientation-fit-heading">
    <div>
      <h3 id="orientation-fit-heading" className="font-display text-2xl">Por qué encajan contigo</h3>
      <p className="mt-2 text-sm text-[var(--color-fg-dim)]">Estos son los motivos que ha valorado el motor para cada titulación. La ubicación y la modalidad corresponden a su mejor oferta evaluada; pueden variar entre universidades.</p>
    </div>
    <div className="grid md:grid-cols-3">
      {offerings.map((offering, index) => {
        const interests = criterionChartValue(offering, "interests", activeCriteria);
        const reasons = [...new Set(offering.evaluation?.reasons ?? [])];
        return <article key={offering.id} className="min-w-0 space-y-3 border-t border-border py-5 first:border-0 md:border-t-0 md:border-l md:px-5 md:py-0 md:first:pl-0">
          <OfferingRadar offering={offering} activeCriteria={activeCriteria} color={degreeColors[index]} embedded />
          <div className="space-y-3 border-t border-border pt-4">
          <p className="text-sm">Intereses declarados: <span className="font-semibold">{interests.label}</span>{interests.value !== null && " de ajuste orientativo"}.</p>
          {reasons.length > 0 ? <ul className="list-disc space-y-2 pl-5 text-sm text-[var(--color-fg-dim)]">
            {reasons.map(reason => <li key={reason}>{reason}</li>)}
          </ul> : <p className="text-sm text-[var(--color-fg-dim)]">No hay motivos adicionales disponibles para explicar esta recomendación.</p>}
          <p className="text-xs text-[var(--color-fg-dim)]">Oferta de referencia: {offering.university.name}{offering.center && ` · ${offering.center.name}`}.</p>
          </div>
        </article>;
      })}
    </div>
    <p className="text-xs text-[var(--color-fg-dim)]">La afinidad es orientativa y no garantiza admisión ni éxito académico. Un dato no respondido no se interpreta como falta de afinidad.</p>
  </section>;
}
