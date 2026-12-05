import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { loadProjectModule } from "./lib/load-project-module.mjs";
const { admissionReference, budgetReference, mobilityReference, parseAnnualEstimate } = await loadProjectModule("src/features/degrees/offering-viability-data.ts");
const { emptyProfile } = await loadProjectModule("src/features/degrees/orientation-profile.ts");
const profile = overrides => ({ ...structuredClone(emptyProfile), ...overrides });
const offering = overrides => ({ id: "offering", province: "Madrid", modality: "Presencial", degree: { id: "degree", name: "Grado de prueba", academicLevel: "bachelor" }, university: { id: "university", name: "Universidad de prueba" }, center: null, ...overrides });

test("admission compares every published cutoff without treating a historical reference as admission", () => {
  const result = admissionReference(profile({ admission_grade: 11.5 }), offering({ cutoff: { values: [12, 10.5, 12], academicYear: "2025/2026" } }));
  assert.deepEqual(result.references, [{ value: 10.5, difference: 1 }, { value: 12, difference: -0.5 }]);
  assert.equal(result.academicYear, "2025/2026");
  assert.equal(result.estimated, true);
});
test("missing admission grade never uses access grade or zero as a substitute", () => {
  assert.equal(admissionReference(profile({ access_grade: 9 }), offering()).grade, null);
  const result = admissionReference(profile({ admission_grade: 12, academicStatus: { admission_grade: "unknown" } }), offering({ cutoff: { values: [11] } }));
  assert.equal(result.references[0].difference, null);
  assert.equal(result.academicYear, null);
  assert.equal(admissionReference(profile(), offering()).references.length, 0);
  assert.equal(admissionReference(profile({ admission_grade: 0 }), offering()).grade, 0);
});
test("invalid cutoffs are excluded, precision is stable and a changed offering uses its own data", () => {
  assert.deepEqual(admissionReference(profile({ admission_grade: 10 }), offering({ cutoff: { values: [NaN, Infinity, -1, 15, 10.00001] } })).references, [{ value: 10.00001, difference: 0 }]);
  const p = profile({ admission_grade: 12 });
  assert.equal(admissionReference(p, offering({ cutoff: { values: [10] } })).references[0].difference, 2);
  assert.equal(admissionReference(p, offering({ id: "other", cutoff: { values: [13] } })).references[0].difference, -1);
});
test("budget distinguishes no data, a genuine zero, a strict limit and a flexible preference", () => {
  assert.equal(parseAnnualEstimate(""), null);
  assert.equal(parseAnnualEstimate("0"), 0);
  assert.equal(parseAnnualEstimate("1200,50"), 1200.5);
  for (const raw of ["-1", "NaN", "Infinity", "1000001"]) assert.equal(parseAnnualEstimate(raw), null);
  assert.equal(budgetReference(profile({ budget: 1000 }), null).status, "pending");
  assert.equal(budgetReference(profile(), 500).status, "pending");
  assert.equal(budgetReference(profile({ budget: 0 }), 0).status, "within");
  assert.equal(budgetReference(profile({ budget: 1000, budget_strict: true }), 1200).status, "exceeds_limit");
  assert.equal(budgetReference(profile({ budget: 1000 }), 1200).status, "exceeds_preference");
  assert.equal(budgetReference(profile({ budget: 1000, requirements: { budget: "none" } }), 1200).status, "reference");
});
test("budget differences use cents and only manually supplied amounts", () => {
  assert.equal(budgetReference(profile({ budget: 1500 }), 1200.25).difference, 299.75);
  assert.equal(budgetReference(profile({ budget: 1500 }), 1700).difference, -200);
  assert.equal(budgetReference(profile({ budget: 1500 }), undefined).difference, null);
});
test("territory distinguishes requirements from preferences and recognizes provincial aliases", () => {
  assert.equal(mobilityReference(profile({ origin_province: "Madrid", mobility: "require_province" }), offering({ province: "Zaragoza" })).status, "blocked");
  assert.equal(mobilityReference(profile({ origin_province: "Madrid", mobility: "prefer_province" }), offering({ province: "Zaragoza" })).status, "outside_preference");
  assert.equal(mobilityReference(profile({ origin_province: "Álava", mobility: "require_province" }), offering({ province: "Araba/Álava" })).status, "matches");
  assert.equal(mobilityReference(profile({ mobility: "require_region", allowed_provinces: ["Girona", "Barcelona"] }), offering({ province: "Gerona" })).status, "matches");
});
test("missing territory remains pending, explicit exclusions prevail and travel feasibility is not invented", () => {
  assert.equal(mobilityReference(profile(), offering()).status, "pending");
  assert.equal(mobilityReference(profile({ mobility: "require_region" }), offering()).status, "pending");
  assert.equal(mobilityReference(profile({ mobility: "anywhere" }), offering({ province: null })).status, "pending");
  assert.equal(mobilityReference(profile({ mobility: "anywhere", locationPreferences: { preferred: [], acceptable: [], unavailable: ["Madrid"], moving: "unknown", commuting: "unknown" } }), offering()).status, "blocked");
  const result = mobilityReference(profile({ mobility: "anywhere", origin_province: "Zaragoza", locationPreferences: { preferred: [], acceptable: [], unavailable: [], moving: "impossible", commuting: "unknown" } }), offering({ modality: "online" }));
  assert.equal(result.status, "unrestricted");
  assert.ok(result.notes.some(note => note.includes("mudarte")));
  assert.ok(result.notes.some(note => note.includes("online")));
});
test("the comparison renders all three alternatives and explicit missing data without requiring KPI results", async () => {
  const require = createRequire(new URL("../apps/web/package.json", import.meta.url));
  const React = require("react");
  const { renderToStaticMarkup } = require("react-dom/server");
  const { OfferingViabilityComparison } = await loadProjectModule("src/features/degrees/offering-viability-comparison.tsx");
  const selected = [0, 1, 2].map(index => ({ degree: { id: `d${index}`, name: `Carrera ${index}` }, offering: index === 2 ? undefined : offering({ id: `o${index}` }) }));
  const html = renderToStaticMarkup(React.createElement(OfferingViabilityComparison, { selected, profile: profile() }));
  for (const name of ["Carrera 0", "Carrera 1", "Carrera 2", "Sin datos de nota de corte", "Tu presupuesto", "Mensual", "Sin oferta seleccionada"]) assert.ok(html.includes(name));
  assert.ok(!html.includes("Estimación anual"));
  assert.ok(!html.includes("undefined"));
});
