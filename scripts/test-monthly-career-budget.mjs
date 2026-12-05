import test from "node:test";
import assert from "node:assert/strict";
import { loadProjectModule } from "./lib/load-project-module.mjs";
const { emptyProfile, migrateOrientationProfile, readOrientationSession, toOrientationEngineProfile, createRandomProfile } = await loadProjectModule("src/features/degrees/orientation-profile.ts");
const { parseCareerPreferences, careerPreferencesFromProfile, profileWithCareerPreferences } = await loadProjectModule("src/features/degrees/career-preferences.ts");
const { parseOrientationSave } = await loadProjectModule("src/lib/degrees/orientation-account-model.ts");
const legacy = (budget) => { const p = structuredClone(emptyProfile); delete p.budget_period; return {...p,budget}; };
test("presupuestos anuales antiguos se convierten una vez a euros/mes", () => {
  for (const [annual,monthly] of [[12000,1000],[10000,833.33],[0,0],[null,null]]) {
    const p = migrateOrientationProfile(legacy(annual)); assert.equal(p.budget,monthly); assert.equal(p.budget_period,"monthly");
    assert.deepEqual(migrateOrientationProfile(p),p);
  }
  assert.equal(migrateOrientationProfile({...legacy(12000),budget_period:"annual"}).budget,1000);
});
test("formularios y motor conservan los nuevos importes mensuales", () => {
  const p = {...structuredClone(emptyProfile),budget:850.50};
  assert.equal(migrateOrientationProfile(p).budget,850.50);
  const engine = toOrientationEngineProfile(p); assert.equal(engine.budget,850.50); assert.equal(engine.budget_period,"monthly");
  const random=createRandomProfile(()=>0.5); assert.equal(random.budget_period,"monthly"); assert.ok(random.budget>=300 && random.budget<=2000);
});
test("cuenta, preferencias y borradores antiguos se normalizan y guardan con unidad", () => {
  const old=legacy(14400);
  const stored=parseOrientationSave({profile:old,completed:false,step:5});
  assert.equal(stored.profile.budget,1200); assert.equal(stored.profile.budget_period,"monthly");
  assert.equal(parseOrientationSave(stored).profile.budget,1200);
  const prefs=careerPreferencesFromProfile(old); assert.equal(prefs.budget,1200);
  const oldPrefs={...prefs,budget:14400};delete oldPrefs.budget_period;
  assert.equal(parseCareerPreferences(oldPrefs).budget,1200);
  assert.equal(profileWithCareerPreferences(oldPrefs).budget,1200);
  assert.equal(readOrientationSession(JSON.stringify({draft:old,profile:old})).draft.budget,1200);
});
