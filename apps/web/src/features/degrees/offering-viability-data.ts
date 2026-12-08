import type { OrientationProfile } from "./orientation-profile";
import { provinceKeys } from "./faculty-map-data";
import type { DegreeSummary } from "./types";

export const viabilityNumber = new Intl.NumberFormat("es-ES", { maximumFractionDigits: 3 });
export const viabilityMoney = new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR", maximumFractionDigits: 2 });
const valid = (value: unknown, maximum: number): value is number => typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= maximum;
const differenceAt = (a: number, b: number, factor: number) => {
  const difference = Math.round((a - b) * factor) / factor;
  return Object.is(difference, -0) ? 0 : difference;
};
const sameProvince = (a: string, b: string) => provinceKeys(a).some(key => provinceKeys(b).includes(key));

export function admissionReference(profile: OrientationProfile, offering: DegreeSummary) {
  const grade = profile.academicStatus?.admission_grade !== "unknown" && valid(profile.admission_grade, 14) ? profile.admission_grade : null;
  const cutoffs = [...new Set(offering.cutoff?.values ?? [])].filter(value => valid(value, 14)).sort((a, b) => a - b);
  return { grade, estimated: profile.academicStatus?.admission_grade !== "confirmed", academicYear: offering.cutoff?.academicYear ?? null,
    references: cutoffs.map(value => ({ value, difference: grade === null ? null : differenceAt(grade, value, 1000) })) };
}

export function parseAnnualEstimate(raw: string): number | null {
  if (!raw.trim()) return null;
  const value = Number(raw.replace(",", "."));
  return valid(value, 1_000_000) ? value : null;
}

export function budgetReference(profile: OrientationProfile, monthlyCost: number | null) {
  const budget = valid(profile.budget, 1_000_000) ? profile.budget : null;
  const cost = valid(monthlyCost, 1_000_000) ? monthlyCost : null;
  const requirement = profile.requirements?.budget ?? (profile.budget_strict ? "mandatory" : "flexible");
  const difference = budget === null || cost === null ? null : differenceAt(budget, cost, 100);
  const status = budget === null || cost === null ? "pending" : requirement === "none" ? "reference" : cost <= budget ? "within" : requirement === "mandatory" ? "exceeds_limit" : "exceeds_preference";
  return { budget, cost, difference, requirement, status };
}

export function mobilityReference(profile: OrientationProfile, offering: DegreeSummary) {
  const province = offering.province;
  const notes: string[] = [];
  if (!province) return { status: "pending", label: "Sin datos de la provincia del centro", notes };
  if (offering.modality && ["online", "a distancia", "no presencial"].includes(offering.modality.toLocaleLowerCase("es"))) notes.push("La provincia identifica el centro; los posibles desplazamientos de la modalidad online están pendientes de comprobar.");
  if (profile.origin_province && !sameProvince(province, profile.origin_province)) {
    if (profile.locationPreferences?.moving === "impossible") notes.push("Has indicado que no puedes mudarte; falta comprobar si el desplazamiento es posible.");
    if (profile.locationPreferences?.commuting === "impossible") notes.push("Has indicado que no puedes desplazarte habitualmente; revisa las necesidades de asistencia.");
  }
  if (profile.locationPreferences?.unavailable.some(item => sameProvince(item, province))) return { status: "blocked", label: "Provincia marcada como imposible en tus respuestas", notes };
  const restricted = profile.mobility.startsWith("require");
  const provincial = profile.mobility === "prefer_province" || profile.mobility === "require_province";
  const regional = profile.mobility === "prefer_region" || profile.mobility === "require_region";
  const targets = provincial ? profile.origin_province ? [profile.origin_province] : [] : regional ? profile.allowed_provinces : [];
  if (provincial || regional) {
    if (!targets.length) return { status: "pending", label: "Falta concretar tu zona para comprobar esta condición", notes };
    const matches = targets.some(item => sameProvince(item, province));
    return { status: matches ? "matches" : restricted ? "blocked" : "outside_preference",
      label: matches ? restricted ? "Cumple tu restricción territorial" : "Coincide con tu zona preferida" : restricted ? "No cumple tu restricción territorial" : "Fuera de tu zona preferida; es una preferencia flexible", notes };
  }
  if (profile.mobility === "anywhere") return { status: "unrestricted", label: "Sin restricción territorial declarada", notes };
  if (profile.locationPreferences?.preferred.some(item => sameProvince(item, province))) return { status: "matches", label: "Provincia indicada como preferida", notes };
  if (profile.locationPreferences?.acceptable.some(item => sameProvince(item, province))) return { status: "matches", label: "Provincia indicada como aceptable", notes };
  return { status: "pending", label: "Movilidad no concretada: pendiente de comprobar", notes };
}
