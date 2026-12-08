import type { KpiSnapshot } from "./kpi-model";

const number = new Intl.NumberFormat("es-ES", { maximumFractionDigits: 2, minimumFractionDigits: 1 });
/** Presentation only: values are the snapshots' values, never recalculated rates. */
export function kpiValueText(snapshot?: Pick<KpiSnapshot, "value" | "unit">) {
  return snapshot?.value === null || snapshot?.value === undefined ? "—"
    : number.format(snapshot.value) + (snapshot.unit === "years" ? " años" : " %");
}
export function comparableKpis(reference?: KpiSnapshot, candidate?: KpiSnapshot) {
  return Boolean(reference && candidate && reference.kpiCode === candidate.kpiCode
    && reference.sourceType === candidate.sourceType && reference.unit === candidate.unit
    && reference.formulaVersion === candidate.formulaVersion && reference.referenceYear === candidate.referenceYear
    && reference.observationEndYear === candidate.observationEndYear && reference.population === candidate.population
    && (reference.kpiCode !== "on_time" || reference.theoreticalYears != null && reference.theoreticalYears === candidate.theoreticalYears));
}
