import test from "node:test";
import assert from "node:assert/strict";
import { dropoutHistoryData } from "./dropout-history-data.ts";

const selected = [{ degree: { id: "d1", name: "One" }, offering: { id: "o1" } },
  { degree: { id: "d2", name: "Two" }, offering: { id: "o2" } }, { degree: { id: "d3", name: "Three" } }];
const row = (offeringId, referenceYear, value, overrides = {}) => ({
  offeringId, referenceYear, value, kpiCode: "dropout", population: "entry_year", sourceType: "synthetic",
  status: "available", observationEndYear: 2026, ...overrides,
});
const data = (history) => ({ history, source: "synthetic" });
test("sorts cohorts and keeps three offers separate without replacing missing values by zero", () => {
  const result = dropoutHistoryData(data([row("o1", 2022, 0), row("o2", 2020, 8), row("o1", 2020, 6), row("other", 2019, 50)]), selected);
  assert.deepEqual(result.points, [
    { year: 2020, degree_0: 6, degree_1: 8, degree_2: null },
    { year: 2022, degree_0: 0, degree_1: null, degree_2: null },
  ]);
  assert.equal(result.unequalFollowup, true);
});
test("excludes immature cohorts, unknown scores, invalid values and other sources/populations", () => {
  const result = dropoutHistoryData(data([row("o1", 2026, 0), row("o1", 2024, null), row("o2", 2024, 101),
    row("o1", 2023, 5, { status: "insufficient_data" }), row("o1", 2022, 20, { sourceType: "official" }),
    row("o1", 2021, 25, { population: "graduation_year" })]), selected);
  assert.ok(result.points.every((p) => p.degree_0 === null && p.degree_1 === null && p.degree_2 === null));
  assert.deepEqual(dropoutHistoryData(data([]), selected).points, []);
});
test("recognizes equivalent follow-up rather than treating a common end year as equivalent", () => {
  const result = dropoutHistoryData(data([row("o1", 2020, 5, { observationEndYear: 2023 }),
    row("o1", 2021, 4, { observationEndYear: 2024 }), row("o2", 2020, 6, { observationEndYear: 2023 })]), selected);
  assert.equal(result.unequalFollowup, false);
});
