import { calculationVersion, emptyProfile, migrateOrientationProfile, orientationReviewStep, profileValidationMessages, type OrientationProfile } from "@/features/degrees/orientation-profile";

export type SavedOrientationData = {
  version: 1; calculationVersion: string; profile: OrientationProfile;
  step: number; completed: boolean; isRandomProfile: boolean;
};
export function parseOrientationSave(value: unknown): SavedOrientationData {
  if (!value || typeof value !== "object" || JSON.stringify(value).length > 65536) throw new Error("Respuestas de orientación no válidas o demasiado extensas.");
  const v = value as Record<string, unknown>;
  if (v.version !== undefined && v.version !== 1) throw new Error("La versión de estas respuestas no es compatible.");
  if (!v.profile || typeof v.profile !== "object" || Array.isArray(v.profile) || typeof v.completed !== "boolean" || !Number.isInteger(v.step) || Number(v.step) < 0 || Number(v.step) > orientationReviewStep)
    throw new Error("El borrador o el paso del test no son válidos.");
  const allowed = new Set([...Object.keys(emptyProfile), "academicStatus", "locationPreferences", "requirements", "legacyAnswers", "origin_region", "interest_choices"]);
  const profile = migrateOrientationProfile(Object.fromEntries(Object.entries(v.profile).filter(([key]) => allowed.has(key))));
  if (v.completed) {
    const errors = profileValidationMessages(profile);
    if (errors.length) throw new Error(errors.join(" "));
  }
  return { version: 1, calculationVersion, profile, step: v.completed ? orientationReviewStep : Number(v.step), completed: v.completed, isRandomProfile: v.isRandomProfile === true };
}
