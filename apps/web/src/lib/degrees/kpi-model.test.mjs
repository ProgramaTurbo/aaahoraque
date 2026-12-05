import test from "node:test";
import assert from "node:assert/strict";
import { calculateKpis, calculateHistory, simulateCohort, parseSimulationConfig, validateCohort, calibrateSimulation } from "./kpi-model.ts";
import { kpiValueText, comparableKpis } from "./kpi-presentation.ts";
import { snapshotRecords, deterministicId, stableJson } from "./kpi-admin.mjs";

function fixture(count = 1, end = 2025) {
  return { entryYear: 2016, observationEndYear: end, degreeDurationYears: 4, totalEcts: 240, studentCount: count,
    students: Array.from({ length: count }, (_, index) => ({ id: "s" + index, entryYear: 2016, graduationYear: null,
      academicStatus: "active", lastEnrolledYear: end, exitReason: null, latentPreparation: .5, latentPersistence: .5 })),
    enrollments: Array.from({ length: count }, (_, index) => ({ studentId: "s" + index, academicYear: end,
      creditsEnrolled: 60, creditsPassed: 0, creditsRecognized: 0, enrollmentStatus: "enrolled" })), employment: [] };
}
function graduate(data, index, years) {
  const s = data.students[index], year = s.entryYear + years - 1;
  s.academicStatus = "graduated"; s.graduationYear = year; s.lastEnrolledYear = year;
  data.enrollments = data.enrollments.filter((e) => e.studentId !== s.id);
  for (let y = s.entryYear; y <= year; y++) data.enrollments.push({ studentId: s.id, academicYear: y,
    creditsEnrolled: 240 / years, creditsPassed: 240 / years, creditsRecognized: 0, enrollmentStatus: "enrolled" });
}
const metric = (data, code, minimum = 1) => calculateKpis(data, minimum).find((k) => k.kpiCode === code);

test("A: duración 4, 5 y 6 cursos; excluye activos", () => {
  const data = fixture(4); [4,5,6].forEach((years, i) => graduate(data, i, years));
  const result = metric(data, "duration");
  assert.equal(result.value, 5); assert.equal(result.numerator, 15); assert.equal(result.denominator, 3);
});
test("B: idoneidad usa 100 ingresos originales y 60 graduados a tiempo", () => {
  const data = fixture(100); for (let i = 0; i < 60; i++) graduate(data, i, 4);
  assert.equal(metric(data, "on_time").value, 60);
});
test("C: una ausencia no confirma salida; dos sí; puede regresar", () => {
  const data = fixture(1, 2017); data.students[0].lastEnrolledYear = 2016; data.enrollments[0].academicYear = 2016;
  assert.equal(metric(data, "dropout").value, null);
  data.observationEndYear = 2018; data.students[0].academicStatus = "inactive"; data.students[0].exitReason = "university_exit";
  assert.equal(metric(data, "dropout").value, 100);
  data.students[0].academicStatus = "active"; data.students[0].exitReason = null; data.students[0].lastEnrolledYear = 2018;
  data.enrollments.push({ ...data.enrollments[0], academicYear: 2018 });
  assert.equal(metric(data, "dropout").value, 0);
});
test("D: rendimiento 480/600 = 80%, ponderado y excluyendo reconocimiento", () => {
  const data = fixture(10); data.enrollments.forEach((e) => { e.creditsEnrolled = 66; e.creditsRecognized = 6; e.creditsPassed = 48; });
  assert.equal(metric(data, "performance").value, 80);
  const weighted = fixture(2); weighted.enrollments[0].creditsEnrolled = 60; weighted.enrollments[0].creditsPassed = 60;
  weighted.enrollments[1].creditsEnrolled = 30;
  assert.ok(Math.abs(metric(weighted, "performance").value - 100 * 60 / 90) < 1e-10);
});
test("E: empleo 60/80 = 75%, cobertura 80/100; desconocido no es desempleo", () => {
  const data = fixture(100); data.students.forEach((_, i) => graduate(data, i, 4));
  data.employment = data.students.map((s, i) => ({ studentId: s.id, observationDate: "2021-06-30", monthsSinceGraduation: 12,
    employmentStatus: i < 60 ? "employed" : i < 80 ? "unemployed" : "unknown",
    jobRelatedToDegree: i < 60 ? true : null, employmentDataKnown: i < 80 }));
  const result = metric(data, "employment"); assert.equal(result.value, 75); assert.equal(result.followupCoverage, 80);
  data.employment = []; assert.equal(metric(data, "employment").value, null); assert.match(metric(data, "employment").reason, /Sin datos laborales/);
});
test("F: cohorte reciente, muestra insuficiente y denominadores cero", () => {
  const recent = fixture(1, 2017); assert.equal(metric(recent, "on_time").status, "immature_cohort");
  assert.equal(metric(recent, "on_time").value, null);
  assert.equal(metric(fixture(), "performance", 10).status, "insufficient_data");
  const empty = fixture(0); for (const k of calculateKpis(empty)) { assert.equal(k.value, null); assert.equal(k.denominator, 0); }
  const zero = fixture(); assert.equal(metric(zero, "performance").value, 0);
});
test("G: misma semilla/configuración, trayectorias y calibración idénticas", () => {
  const config = parseSimulationConfig({ cohortSize: 80, calibration: { maxAttempts: 3 } });
  assert.deepEqual(simulateCohort(config), simulateCohort(config));
  assert.deepEqual(calibrateSimulation(config), calibrateSimulation(config));
  assert.notDeepEqual(simulateCohort(config), simulateCohort({ ...config, randomSeed: 43 }));
  assert.deepEqual(validateCohort(simulateCohort(config)), []);
  assert.equal(deterministicId(stableJson({ b: 2, a: 1 })), deterministicId(stableJson({ a: 1, b: 2 })));
});
test("I: rechaza matrícula posgraduación, exceso ECTS, bloques repetidos y empleo anticipado", () => {
  const data = fixture(); graduate(data, 0, 4); assert.deepEqual(validateCohort(data), []);
  data.enrollments.push({ ...data.enrollments[0], academicYear: 2020 }); assert.ok(validateCohort(data).length);
  const blocks = fixture(); blocks.enrollments[0].creditsPassed = 12;
  blocks.enrollments[0].creditBlocks = [{ id: "same", ects: 6 }, { id: "same", ects: 6 }];
  assert.ok(validateCohort(blocks).some((e) => e.includes("repetido")));
  const employment = fixture(); graduate(employment, 0, 4);
  employment.employment.push({ studentId: "s0", observationDate: "2019-06-30", monthsSinceGraduation: -12,
    employmentStatus: "employed", jobRelatedToDegree: true, employmentDataKnown: true });
  assert.ok(validateCohort(employment).length);
});
test("J: presentación conserva snapshots, diferencia null y 0 y comprueba comparabilidad", () => {
  const data = fixture(); graduate(data, 0, 4);
  const snapshots = snapshotRecords(data, parseSimulationConfig({ minimumSamples: 1 }), "run", "cohort", "offer");
  const duration = snapshots.find((k) => k.kpi_code === "duration" && k.population === "entry_year");
  assert.equal(kpiValueText({ value: duration.value, unit: duration.unit }), "4,0 años");
  assert.equal(kpiValueText({ value: null, unit: "percent" }), "—");
  assert.equal(kpiValueText({ value: 0, unit: "percent" }), "0,0 %");
  assert.equal(kpiValueText({ value: 4.56789, unit: "years" }), "4,57 años");
  assert.equal(kpiValueText({ value: 75.12345, unit: "percent" }), "75,12 %");
  const ref = { kpiCode: "on_time", sourceType: "synthetic", unit: "percent", formulaVersion: "v1", referenceYear: 2016, observationEndYear: 2025, population: "entry_year", theoreticalYears: 4 };
  assert.equal(comparableKpis(ref, { ...ref }), true);
  for (const change of [{ sourceType: "official" }, { observationEndYear: 2024 }, { theoreticalYears: 3 }]) assert.equal(comparableKpis(ref, { ...ref, ...change }), false);
});
test("histórico usa cursos/promociones reales sin mezclar poblaciones", () => {
  const data = fixture(); graduate(data, 0, 4);
  const history = calculateHistory(data);
  assert.equal(history.find((k) => k.kpiCode === "duration" && k.referenceYear === 2019).value, 4);
  assert.equal(history.find((k) => k.kpiCode === "performance" && k.referenceYear === 2016).value, 100);
  assert.equal(history.find((k) => k.kpiCode === "duration" && k.referenceYear === 2018).value, null);
});
test("seguimiento a 12 meses: prioriza fecha comparable, no un empleo anterior", () => {
  const data = fixture(); graduate(data, 0, 4);
  data.employment = [{ studentId: "s0", observationDate: "2021-05-30", monthsSinceGraduation: 11, employmentStatus: "employed", jobRelatedToDegree: true, employmentDataKnown: true },
    { studentId: "s0", observationDate: "2021-06-30", monthsSinceGraduation: 12, employmentStatus: "unemployed", jobRelatedToDegree: null, employmentDataKnown: true }];
  assert.equal(metric(data, "employment").value, 0);
  data.observationEndYear = 2019; data.employment = [];
  assert.equal(metric(data, "employment").status, "immature_cohort");
});
test("configuración inválida se rechaza y ECTS decimales válidos se aceptan", () => {
  assert.throws(() => parseSimulationConfig({ cohortSize: 0 }));
  assert.throws(() => parseSimulationConfig({ employmentFollowupCoverage: 2 }));
  assert.throws(() => parseSimulationConfig({ observationEndYear: 2010 }));
  assert.throws(() => parseSimulationConfig({ totalEcts: 240.123 }));
  assert.equal(parseSimulationConfig({ defaultAnnualEcts: 60.1 }).defaultAnnualEcts, 60.1);
});
