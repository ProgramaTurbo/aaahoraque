import { emptyProfile, migrateOrientationProfile, profileValidationMessages, regions, type OrientationProfile } from "./orientation-profile";

export const careerPreferenceKeys = ["access_route", "previous_studies", "subjects", "access_grade", "admission_grade", "academicStatus",
  "origin_region", "origin_province", "allowed_provinces", "mobility", "locationPreferences", "distance",
  "budget", "budget_period", "budget_strict", "institution", "modality", "modality_strict", "max_years", "requirements", "priorities"] as const;
export type CareerPreferences = Pick<OrientationProfile, typeof careerPreferenceKeys[number]>;
export function careerPreferencesFromProfile(profile: OrientationProfile): CareerPreferences {
  const normalized = migrateOrientationProfile(profile);
  return { ...Object.fromEntries(careerPreferenceKeys.map((key) => [key, normalized[key]])) as CareerPreferences,
    origin_region: normalized.origin_region || Object.keys(regions).find((name) => regions[name].includes(normalized.origin_province ?? "")
      || (normalized.allowed_provinces.length > 0 && JSON.stringify(regions[name]) === JSON.stringify(normalized.allowed_provinces))) || "",
    academicStatus: normalized.academicStatus!, requirements: normalized.requirements ?? {},
    locationPreferences: normalized.locationPreferences ?? { preferred: [], acceptable: [], unavailable: [], moving: "unknown", commuting: "unknown" } };
}
export function profileWithCareerPreferences(preferences: CareerPreferences): OrientationProfile {
  return migrateOrientationProfile({ ...structuredClone(emptyProfile), ...preferences, budget_period: preferences.budget_period });
}
/** Local work wins; account defaults only seed a genuinely new questionnaire. */
export function initialCareerTestProfile(draft?: OrientationProfile, completed?: OrientationProfile, preferences?: CareerPreferences) {
  return draft ?? completed ?? (preferences ? profileWithCareerPreferences(preferences) : undefined);
}
export function parseCareerPreferences(value: unknown): CareerPreferences {
  if (!value || typeof value !== "object" || Array.isArray(value) || JSON.stringify(value).length > 16384) throw new Error("Los datos de Carreras no son válidos o son demasiado extensos.");
  const raw = value as Record<string, unknown>;
  if (raw.budget_period !== undefined && raw.budget_period !== "annual" && raw.budget_period !== "monthly") throw new Error("El periodo del presupuesto no es válido.");
  for (const [key, max] of [["previous_studies", 200], ["subjects", 2000], ["distance", 150]] as const) {
    if (typeof raw[key] !== "string" || raw[key].length > max) throw new Error("Revisa la extensión de los datos de formación y desplazamiento.");
  }
  for (const key of ["access_grade", "admission_grade", "budget", "max_years"] as const) {
    if (raw[key] !== null && (typeof raw[key] !== "number" || !Number.isFinite(raw[key]))) throw new Error("Revisa las notas, el presupuesto y la duración.");
  }
  const priorities = raw.priorities as Record<string, unknown> | undefined;
  if (!priorities || ["interests", "location", "modality"].some((key) => !Number.isInteger(priorities[key]) || Number(priorities[key]) < 0 || Number(priorities[key]) > 5)) throw new Error("Los pesos deben ser números enteros entre 0 y 5.");
  const input = Object.fromEntries(careerPreferenceKeys.map((key) => [key, raw[key]]));
  const profile = migrateOrientationProfile({ ...structuredClone(emptyProfile), ...input });
  const errors = profileValidationMessages(profile);
  if (profile.origin_province && !Object.values(regions).flat().includes(profile.origin_province)) errors.push("Selecciona una provincia válida.");
  if (profile.origin_region && profile.origin_province && !regions[profile.origin_region]?.includes(profile.origin_province)) errors.push("La provincia debe pertenecer a la comunidad de origen.");
  if (errors.length) throw new Error(errors.join(" "));
  return careerPreferencesFromProfile(profile);
}
