import test from "node:test";
import assert from "node:assert/strict";
import { loadProjectModule } from "./lib/load-project-module.mjs";
const { admissionSignal, budgetSignal, mobilitySignal } = await loadProjectModule("src/features/degrees/offering-viability-traffic.ts");
const { budgetReference } = await loadProjectModule("src/features/degrees/offering-viability-data.ts");
const { emptyProfile } = await loadProjectModule("src/features/degrees/orientation-profile.ts");
test("admission compares all cutoffs as current under the simulation assumption, regardless of reference year", () => {
  const reference = { grade: 12, academicYear: "2025/2026", references: [{ value: 10 }, { value: 12 }] };
  assert.equal(admissionSignal(reference).color, "green");
  assert.equal(admissionSignal({ ...reference, grade: 9 }).color, "red");
  assert.equal(admissionSignal({ ...reference, grade: 11 }).color, "amber");
  assert.equal(admissionSignal({ ...reference, academicYear: null }).color, "green");
  assert.equal(admissionSignal({ ...reference, academicYear: null, grade: 9 }).color, "red");
  assert.equal(admissionSignal({ ...reference, academicYear: "2015/2016" }).color, "green");
  assert.equal(admissionSignal({ ...reference, grade: null }).color, "gray");
  assert.equal(admissionSignal({ ...reference, references: [] }).color, "gray");
});
test("missing prices never become green, while strict and flexible over-budget cases differ", () => {
  assert.equal(budgetSignal(budgetReference({ ...emptyProfile, budget: 1000 }, null)).color, "gray");
  assert.equal(budgetSignal(budgetReference({ ...emptyProfile, budget: 1000 }, 900)).color, "green");
  assert.equal(budgetSignal(budgetReference({ ...emptyProfile, budget: 1000 }, 1100)).color, "amber");
  assert.equal(budgetSignal(budgetReference({ ...emptyProfile, budget: 1000, budget_strict: true }, 1100)).color, "red");
});
test("mobility keeps exclusions, preferences and incomplete travel conditions distinct", () => {
  const reference = { status: "matches", label: "Coincide con tu zona", notes: [] };
  assert.equal(mobilitySignal(reference).color, "green");
  assert.equal(mobilitySignal({ ...reference, notes: ["No puedo mudarme"] }).color, "amber");
  assert.equal(mobilitySignal({ ...reference, status: "outside_preference" }).color, "amber");
  assert.equal(mobilitySignal({ ...reference, status: "blocked" }).color, "red");
  assert.equal(mobilitySignal({ ...reference, status: "pending" }).color, "gray");
});
