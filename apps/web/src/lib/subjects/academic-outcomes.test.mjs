import { test } from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";

const hook = registerHooks({
  resolve(specifier, context, next) {
    return next(context.parentURL?.includes("/lib/subjects/") && /^\.\/[-\w]+$/.test(specifier) ? `${specifier}.ts` : specifier, context);
  },
});
const { outcomes, outcomeCourse, outcomeTrends, validDistribution } = await import("./academic-outcomes.ts");
hook.deregister();

function official(course) {
  return { course, total: 20, passed: 11, failed: 7, notPresented: 2, pass: 5, merit: 4, distinction: 1, honours: 1, sourceUrl: "https://example.test/grades" };
}

function sample(course) {
  return { course, n: 10, graded: 9, absent: 1, passed: 8, low: 1, pass: 3, merit: 4, high: 1, gradeSum: 63, gradeSquares: 441 };
}

function subject(id, grades, historyRows) {
  return { item: { id }, proof: { grades }, historyRows };
}

test("unifies measures around one period and keeps sources distinct", () => {
  const rows = [
    subject("A", [official("2024-2025")], [sample("2025-2026"), sample("2024-2025")]),
    subject("B", [], [sample("2025-2026"), sample("2024-2025")]),
  ];
  const period = outcomeCourse(rows, "all", true);
  assert.equal(period, "2024-2025");
  const [a, b] = outcomes(rows, period, true);
  assert.equal(a.numbers.n, 20);
  assert.equal(a.numbers.passed, 11);
  assert.deepEqual(a.numbers.counts, [2, 7, 5, 4, 2]);
  assert.equal(a.grade, 7);
  assert.equal(b.numbers.n, 10);
  assert.equal(b.numbers.source, "Estimación simulada");
  assert.equal(outcomeCourse(rows.slice(1), "all", true), "2025-2026");
  assert.equal(outcomes(rows, "2025-2026", false)[0].numbers, null);
  assert.equal(outcomes(rows, period, false)[1].numbers, null);
});

test("temporal comparison never joins official and simulated points into one series", () => {
  const sampleYears = [sample("2022-2023"), sample("2024-2025")];
  const rows = [subject("A", [official("2024-2025")], sampleYears),
    subject("B", [official("2021-2022"), official("2024-2025")], sampleYears),
    subject("C", [official("2025-2026")], [])];
  const { series, passCourses } = outcomeTrends(rows, true);
  assert.deepEqual(series[0].pass.map(({ source }) => source), ["Estimación simulada", "Estimación simulada"]);
  assert.deepEqual(series[1].pass.map(({ source }) => source), ["Oficial", "Oficial"]);
  assert.deepEqual(passCourses, ["2021-2022", "2022-2023", "2023-2024", "2024-2025"]);
  assert.equal(outcomeTrends(rows.slice(0, 1), false).series[0].pass.length, 1);
});

test("a breakdown is shown only when its bins account for the full denominator", () => {
  assert.equal(validDistribution([2, 0, 3], 5), true);
  assert.equal(validDistribution([2, 0, 2], 5), false);
  assert.equal(validDistribution([0, 0], 0), false);
  assert.equal(validDistribution([-1, 6], 5), false);
});
