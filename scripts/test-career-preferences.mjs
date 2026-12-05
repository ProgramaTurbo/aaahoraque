import test from "node:test";
import assert from "node:assert/strict";
import { loadProjectModule } from "./lib/load-project-module.mjs";
const { careerPreferencesFromProfile, profileWithCareerPreferences, initialCareerTestProfile, parseCareerPreferences } = await loadProjectModule("src/features/degrees/career-preferences.ts");
const { emptyProfile, createRandomProfile } = await loadProjectModule("src/features/degrees/orientation-profile.ts");
const defaults = () => careerPreferencesFromProfile(structuredClone(emptyProfile));
test("only the three editable sections are extracted; vocational answers and test metadata stay outside", () => {
  const profile = createRandomProfile(() => 0.4);
  const preferences = careerPreferencesFromProfile(profile);
  for (const key of ["answers", "comparisons", "interests", "aptitudes", "activities", "goals", "completed", "userId"]) assert.equal(key in preferences, false);
  assert.equal(preferences.access_grade, profile.access_grade);
  assert.equal(preferences.mobility, profile.mobility);
  assert.deepEqual(preferences.priorities, profile.priorities);
});
test("a fresh test receives saved fields, without restoring vocational answers or inventing unknown values", () => {
  const preferences = defaults();
  preferences.budget = 0;
  const initial = initialCareerTestProfile(undefined, undefined, preferences);
  assert.equal(initial.access_grade, null);
  assert.equal(initial.budget, 0);
  assert.equal(initial.mobility, "unknown");
  assert.deepEqual(initial.answers, {});
  assert.deepEqual(initial.comparisons, {});
});
test("an existing draft or completed local test wins over account defaults", () => {
  const draft = createRandomProfile(() => 0.3);
  const completed = createRandomProfile(() => 0.6);
  assert.equal(initialCareerTestProfile(draft, completed, defaults()), draft);
  assert.equal(initialCareerTestProfile(undefined, completed, defaults()), completed);
  assert.equal(initialCareerTestProfile(), undefined);
});
test("empty profile and migrated saved test preferences round-trip including states and restrictions", () => {
  assert.deepEqual(parseCareerPreferences(defaults()), defaults());
  const original = careerPreferencesFromProfile(createRandomProfile(() => 0.4));
  assert.deepEqual(careerPreferencesFromProfile(profileWithCareerPreferences(parseCareerPreferences(original))), original);
});
test("notes, budget, duration, weights and contradictory requirements are validated", () => {
  for (const patch of [{ access_grade: 11 }, { admission_grade: 15 }, { access_grade: 8, admission_grade: 7 }, { budget: -1 }, { max_years: 4.5 },
    { priorities: { interests: 6, location: 1, modality: 1 } }, { priorities: { interests: 1.5, location: 1, modality: 1 } },
    { modality_strict: true }, { budget_strict: true }, { previous_studies: "x".repeat(201) }, { subjects: "x".repeat(2001) },
    { access_grade: "8" }, { origin_region: "Aragón", origin_province: "Madrid" }]) assert.throws(() => parseCareerPreferences({ ...defaults(), ...patch }));
});
test("saving unknown values explicitly clears previous preferences rather than omitting fields", () => {
  const parsed = parseCareerPreferences(defaults());
  const payload = JSON.parse(JSON.stringify(parsed));
  for (const key of ["origin_region", "origin_province", "access_grade", "academicStatus", "locationPreferences", "requirements"]) assert.ok(key in payload);
  assert.equal(payload.origin_region, "");
  assert.equal(payload.origin_province, null);
  assert.equal(payload.academicStatus.access_grade, "unknown");
});
test("browser-injected vocational data and account identity are excluded", () => {
  const saved = parseCareerPreferences({ ...defaults(), userId: "another-user", answers: { "interests.science": { state: "answered", level: 4 } }, completed: true });
  assert.equal(saved.userId, undefined);
  assert.equal(saved.answers, undefined);
  assert.equal(saved.completed, undefined);
});
test("older saved profiles infer the origin community from the province or the complete community list", () => {
  assert.equal(careerPreferencesFromProfile({ ...structuredClone(emptyProfile), origin_province: "Zaragoza" }).origin_region, "Aragón");
  assert.equal(careerPreferencesFromProfile({ ...structuredClone(emptyProfile), allowed_provinces: ["Huesca", "Teruel", "Zaragoza"] }).origin_region, "Aragón");
});
