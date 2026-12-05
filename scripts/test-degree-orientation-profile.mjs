import test from "node:test";
import assert from "node:assert/strict";
import { loadProjectModule } from "./lib/load-project-module.mjs";
const { parseOrientationSave } = await loadProjectModule("src/lib/degrees/orientation-account-model.ts");
const { createRandomProfile, emptyProfile, calculationVersion, readOrientationSession } = await loadProjectModule("src/features/degrees/orientation-profile.ts");
const input = () => ({ profile: createRandomProfile(() => 0.4), completed: true, step: 6, isRandomProfile: false });

test("keeps full questionnaire answers, unknown/null values and raw A/B evidence", () => {
  const value = input();
  value.profile.answers["interests.technology"] = { state: "unknown" };
  value.profile.comparisons["technology:arts"] = "neither";
  value.profile.access_grade = null;
  value.profile.academicStatus.access_grade = "unknown";
  const saved = parseOrientationSave(value);
  assert.deepEqual(saved.profile.answers, value.profile.answers);
  assert.deepEqual(saved.profile.comparisons, value.profile.comparisons);
  assert.equal(saved.profile.access_grade, null);
  assert.equal(saved.calculationVersion, calculationVersion);
  assert.equal(saved.completed, true);
  assert.equal(saved.isRandomProfile, false);
});
test("draft resumes its exact step; completed answers restore into the existing session contract", () => {
  const saved = parseOrientationSave({ profile: emptyProfile, completed: false, step: 3 });
  assert.equal(saved.step, 3);
  const full = parseOrientationSave({ ...input(), step: 2, isRandomProfile: true });
  assert.equal(full.step, 6);
  const restored = readOrientationSession(JSON.stringify({ draft: full.profile, profile: full.profile, step: full.step, isRandomProfile: full.isRandomProfile }));
  assert.deepEqual(restored.profile, full.profile);
  assert.equal(restored.isRandomProfile, true);
});
test("does not trust owner, calculation versions or unknown root profile fields", () => {
  const saved = parseOrientationSave({ ...input(), userId: "another-account", calculationVersion: "fake", profile: { ...input().profile, userId: "another-account", injectedMetric: 100 } });
  assert.equal(saved.userId, undefined);
  assert.equal(saved.profile.userId, undefined);
  assert.equal(saved.profile.injectedMetric, undefined);
  assert.equal(saved.calculationVersion, calculationVersion);
});
test("rejects malformed, oversized and invalid completed tests; unfinished fields may remain in drafts", () => {
  for (const bad of [null, {}, { ...input(), profile: [] }, { ...input(), step: -1 }, { ...input(), step: 7 }, { ...input(), step: 1.5 }, { ...input(), version: 99 }, { ...input(), completed: "yes" }, { ...input(), extra: "x".repeat(70000) }]) assert.throws(() => parseOrientationSave(bad));
  const invalid = { ...input(), profile: { ...input().profile, access_grade: 99 } };
  assert.throws(() => parseOrientationSave(invalid), /nota/);
  assert.equal(parseOrientationSave({ ...invalid, completed: false }).profile.access_grade, 99);
});
