"use client";

import { degreeColors, type selectedDegreeOffers } from "./kpi-comparison-data";
import type { OrientationProfile } from "./orientation-profile";
import { admissionReference, mobilityReference, viabilityNumber as number } from "./offering-viability-data";
import { admissionSignal, mobilitySignal, type ViabilitySignal } from "./offering-viability-traffic";
import { ProvinceMobilityRoute } from "./province-mobility-route";
import { ProvinceTravelTimes } from "./province-travel-times";
import { ProvinceBudgetComparison } from "./province-budget-comparison";

const signalStyles = {
  green: { dot: "bg-emerald-600", panel: "border-emerald-500/40 bg-emerald-500/10", name: "Verde" },
  amber: { dot: "bg-amber-500", panel: "border-amber-500/40 bg-amber-500/10", name: "Amarillo" },
  red: { dot: "bg-red-600", panel: "border-red-500/40 bg-red-500/10", name: "Rojo" },
  gray: { dot: "bg-slate-400", panel: "border-slate-400/40 bg-slate-400/10", name: "Gris" },
};
function Signal({ color, label }: ViabilitySignal) {
  const style = signalStyles[color];
  return <p className={`flex items-start gap-2 rounded-lg border px-3 py-2 font-semibold ${style.panel}`}>
    <span aria-hidden="true" className={`mt-1 size-3 shrink-0 rounded-full ${style.dot}`} />
    <span><span className="sr-only">{style.name}: </span>{label}</span>
  </p>;
}

export function OfferingViabilityComparison({ selected, profile }: { selected: ReturnType<typeof selectedDegreeOffers>; profile: OrientationProfile }) {
  const cell = "min-w-60 space-y-3 p-4 align-top text-sm";
  const missing = <Signal color="gray" label="Sin oferta seleccionada" />;
  const provincialOffering = selected.find(item => item.offering)?.offering;
  const mobility = provincialOffering ? mobilityReference(profile, { ...provincialOffering, modality: null }) : null;
  const mobilityNotes = [...new Set(selected.flatMap(({ offering }) => offering ? mobilityReference(profile, offering).notes : []))];
  const sharedColumns = Math.max(1, selected.length);
  return <section className="info-card info-card-degree space-y-5 rounded-2xl border border-border p-5 sm:p-6" aria-labelledby="offering-viability-title">
    <div>
      <h4 id="offering-viability-title" className="font-display text-2xl">¿Es una opción viable para ti?</h4>
      <p className="mt-2 text-sm text-[var(--color-fg-dim)]">Matriz de semáforo de las ofertas seleccionadas. Cada fila valora una condición concreta, sin emitir una decisión global de admisión o viabilidad.</p>
    </div>
    <ul className="flex flex-wrap gap-x-5 gap-y-2 text-xs" aria-label="Leyenda de la matriz de semáforo">
      {([ ["green", "Coincidencia o referencia favorable"], ["amber", "Revisar o preferencia no cumplida"], ["red", "Restricción incumplida o referencia desfavorable"], ["gray", "Sin datos o sin condición que evaluar"] ] as const).map(([color, label]) => <li key={color} className="flex items-center gap-2">
        <span aria-hidden="true" className={`size-3 rounded-full ${signalStyles[color].dot}`} />{signalStyles[color].name} · {label}
      </li>)}
    </ul>
    <div className="overflow-x-auto rounded-xl border border-border">
      <table className="w-full border-collapse text-left">
        <caption className="sr-only">Matriz de semáforo: acceso, presupuesto y movilidad de las tres ofertas seleccionadas</caption>
        <thead className="bg-current/5"><tr><th scope="col" className="p-4 align-top">Aspecto</th>{selected.map(({ degree, offering }, index) => <th key={degree.id} scope="col" className={cell}>
          <span className="block border-l-4 pl-3 font-semibold" style={{ borderColor: degreeColors[index] }}>{degree.name}</span>
          <span className="block font-normal">{offering ? `${offering.university.name} · ${offering.center?.name ?? "Centro sin indicar"}` : "Sin oferta en esta provincia"}</span>
        </th>)}</tr></thead>
        <tbody className="[&>tr>td]:border-l [&>tr>td]:border-border">
          <tr className="border-t border-border"><th scope="row" className="p-4 align-top font-semibold">Acceso</th>{selected.map(({ degree, offering }) => {
            if (!offering) return <td key={degree.id} className={cell}>{missing}</td>;
            const access = admissionReference(profile, offering);
            return <td key={degree.id} className={cell}>
              <Signal {...admissionSignal(access)} />
              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-border bg-bg-card p-3 text-center">
                  <p className="font-semibold">Tu nota</p>
                  <p className="font-display text-3xl tabular-nums">{access.grade === null ? "—" : number.format(access.grade)}</p>
                  <p className="text-xs text-[var(--color-fg-dim)]">{access.grade === null ? "No indicada o desconocida" : `${access.estimated ? "Estimada" : "Declarada"} · sobre 14`}</p>
                </div>
                <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-border bg-bg-card p-3 text-center">
                  <p className="font-semibold">{access.references.length > 1 ? "Notas de corte" : "Nota de corte"}</p>
                  {access.references.length ? <ul className="w-full space-y-3">
                    {access.references.map(({ value, difference }) => <li key={value} className="space-y-2 border-t border-border pt-3 first:border-0 first:pt-0">
                      <p className="font-display text-3xl tabular-nums">{number.format(value)}</p>
                      <p className="text-xs font-semibold tabular-nums">{difference === null ? "Sin comparación disponible" : `${difference > 0 ? "+" : ""}${number.format(difference)} puntos`}</p>
                    </li>)}
                  </ul> : <p className="text-xs text-[var(--color-fg-dim)]">Sin datos de nota de corte en el catálogo</p>}
                </div>
              </div>
              {access.references.length > 0 && <p className="text-center text-xs text-[var(--color-fg-dim)]">Notas QEDU utilizadas para este acceso</p>}
            </td>;
          })}</tr>
          <tr className="border-t border-border"><th scope="row" className="p-4 align-top font-semibold">Presupuesto</th>
            <td colSpan={sharedColumns} className={cell}><ProvinceBudgetComparison province={provincialOffering?.province} profile={profile} /></td>
          </tr>
          <tr className="border-t border-border"><th scope="row" className="p-4 align-top font-semibold">Movilidad</th>
            <td colSpan={sharedColumns} className={cell}><div className="mx-auto grid max-w-4xl items-center gap-6 lg:grid-cols-[minmax(0,1fr)_14rem]">
              <div className="mx-auto w-full max-w-xl space-y-3">
                {mobility ? <Signal {...mobilitySignal(mobility)} /> : missing}
                <ProvinceMobilityRoute origin={profile.origin_province} destination={provincialOffering?.province} />
                {mobilityNotes.map(note => <p key={note} className="text-xs text-[var(--color-fg-dim)]">{note}</p>)}
              </div>
              <ProvinceTravelTimes origin={profile.origin_province} destination={provincialOffering?.province} />
            </div></td>
          </tr>
        </tbody>
      </table>
    </div>
    <p className="text-xs text-[var(--color-fg-dim)]">Para esta simulación se suponen vigentes las notas publicadas para el próximo acceso. El semáforo comprueba si alcanzas la nota; no garantiza plaza ni verifica otros requisitos o cupos. Movilidad compara provincias; no confirma tiempos de viaje ni posibilidad de mudanza. El presupuesto compara costes de vida simulados y no el coste completo de estudiar.</p>
  </section>;
}
