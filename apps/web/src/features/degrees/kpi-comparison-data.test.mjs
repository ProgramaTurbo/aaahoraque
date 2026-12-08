import test from "node:test";
import assert from "node:assert/strict";
import { universityBarGroups, degreeColors, selectedDegreeOffers, scopeComparisonToSelectedOffers, selectedKpiEntries, selectedPercentageKpis } from "./kpi-comparison-data.ts";
import { comparableKpis } from "../../lib/degrees/kpi-presentation.ts";

const offer = (id, universityId, degreeId, universityName = universityId) => ({
  id, university: { id: universityId, name: universityName }, degree: { id: degreeId, name: degreeId },
  center: { id: universityId + "-center", name: universityId + "-center" },
});
const snapshot = (offeringId, value, overrides = {}) => ({
  offeringId, kpiCode: "performance", value, status: "available", sourceType: "synthetic", unit: "percent",
  formulaVersion: "v1", referenceYear: 2020, observationEndYear: 2026, population: "entry_year", ...overrides,
});
test("KPI cards select one concrete offer per degree, preserving order and missing degrees", () => {
  const a = offer("a", "u1", "d1"), b = offer("b", "u2", "d1"), c = offer("c", "u1", "d2");
  const degrees = [a.degree, c.degree, { id: "d3", name: "Third" }];
  const rows = selectedDegreeOffers(degrees, [a, b, c], { d1: "b", d2: "b" });
  assert.deepEqual(rows.map((r) => r.offering?.id), ["b", "c", undefined]);
  assert.deepEqual(rows.map((r) => r.degree.id), ["d1", "d2", "d3"]);
  assert.equal(selectedDegreeOffers(degrees, [a, c], { d1: "b" })[0].offering.id, "a");
});
test("all charts follow dropdown changes and discard unselected offers, including old saved comparisons", () => {
  const a = offer("a", "u1", "d1"), b = offer("b", "u2", "d1"), c = offer("c", "u1", "d2");
  const degrees = [a.degree, c.degree, { id: "d3", name: "Third" }];
  const data = { source: "synthetic", referenceYear: 2022, snapshots: [snapshot("a", 0), snapshot("b", 90), snapshot("c", null)],
    history: [snapshot("a", 1), snapshot("b", 2), snapshot("c", 3)], historyTruncated: false };
  const before = scopeComparisonToSelectedOffers(data, selectedDegreeOffers(degrees, [a, b, c], { d1: "a" }));
  assert.deepEqual(before.offerings.map((o) => o.id), ["a", "c"]);
  assert.deepEqual(before.data.snapshots.map((s) => s.value), [0, null]);
  const after = scopeComparisonToSelectedOffers(data, selectedDegreeOffers(degrees, [a, b, c], { d1: "b" }));
  assert.deepEqual(after.offerings.map((o) => o.id), ["b", "c"]);
  assert.deepEqual(after.data.snapshots.map((s) => s.offeringId), ["b", "c"]);
  assert.deepEqual(after.data.history.map((s) => s.offeringId), ["b", "c"]);
  assert.equal(data.snapshots.length, 3);
  assert.deepEqual(scopeComparisonToSelectedOffers(data, []).offerings, []);
  assert.deepEqual(scopeComparisonToSelectedOffers(data, []).data.snapshots, []);
});
test("each percentage KPI combines the three chosen offers in colour order regardless of university", () => {
  const offers = [offer("a", "Zulu", "d1"), offer("b", "Alpha", "d2"), offer("c", "Beta", "d3"), offer("other", "Other", "d1")];
  const selected = selectedDegreeOffers(offers.slice(0, 3).map((o) => o.degree), offers, {});
  const snapshots = selectedPercentageKpis.flatMap((kpiCode) => offers.map((o, i) => snapshot(o.id, 70 + i, { kpiCode, theoreticalYears: 4 })));
  const data = { snapshots, history: [], referenceYear: 2020, source: "synthetic", historyTruncated: false };
  for (const code of selectedPercentageKpis) {
    const entries = selectedKpiEntries(data, selected, code, comparableKpis);
    assert.deepEqual(entries.map((e) => e.offering.id), ["a", "b", "c"]);
    assert.deepEqual(entries.map((e) => e.value), [70, 71, 72]);
    assert.ok(entries.every((e) => e.snapshot.kpiCode === code));
  }
});
test("combined KPI values distinguish zero, missing data and incompatible methodologies", () => {
  const offers = [offer("a", "u1", "d1"), offer("b", "u2", "d2"), offer("c", "u3", "d3")];
  const selected = selectedDegreeOffers(offers.map((o) => o.degree), offers, {});
  const data = { snapshots: [snapshot("a", 0), snapshot("b", null), snapshot("c", 80, { formulaVersion: "other" })], history: [] };
  const entries = selectedKpiEntries(data, selected, "performance", comparableKpis);
  assert.deepEqual(entries.map((e) => e.value), [0, null, null]);
  assert.equal(entries[2].comparable, false);
  assert.equal(entries[2].snapshot.value, 80);
});
test("shared university and centre group adjacent offers; separate universities keep their identities", () => {
  const offers = [offer("a", "u1", "d1", "Universidad"), offer("b", "u1", "d2", "Universidad"), offer("c", "u2", "d3", "Universidad")];
  const rows = universityBarGroups(offers, [snapshot("a", 60), snapshot("b", 70), snapshot("c", 80)], "performance", comparableKpis);
  assert.equal(rows.length, 2);
  assert.deepEqual(rows[0].bars.map((b) => b.value), [60, 70]);
  assert.deepEqual(rows[1].bars.map((b) => b.offering.id), ["c"]);
  assert.equal(new Set(degreeColors).size, 3);
});
test("centres are never averaged; null and missing offers are not zero", () => {
  const offers = [offer("a", "u1", "d1"), offer("b", "u1", "d1"), offer("c", "u1", "d2"), offer("d", "u1", "d3")];
  const [row] = universityBarGroups(offers, [snapshot("a", 0), snapshot("b", 80), snapshot("c", null)], "performance", comparableKpis);
  assert.deepEqual(row.bars.map((b) => b.value), [0, 80, null, null]);
  assert.equal(row.bars.length, 4);
  assert.notEqual(row.bars[0].offering.id, row.bars[1].offering.id);
});

test("different centre UUIDs get separate rows even if names match; unknown centres stay separate", () => {
  const offers = [offer("a", "u1", "d1"), offer("b", "u1", "d2"), offer("c", "u1", "d3"),
    { ...offer("d", "u1", "d1"), center: null }, { ...offer("e", "u1", "d2"), center: null }];
  offers[1].center = offers[0].center;
  offers[2].center = { id: "other-centre", name: offers[0].center.name };
  const rows = universityBarGroups(offers, offers.map((o) => snapshot(o.id, 80)), "performance", comparableKpis);
  assert.equal(rows.length, 4);
  assert.ok(rows.some((r) => r.bars.map((b) => b.offering.id).join(",") === "a,b"));
  assert.ok(rows.some((r) => r.bars.length === 1 && r.bars[0].offering.id === "c"));
});
test("different observation windows, source, formulas, immature samples stay undrawn", () => {
  const offers = Array.from({ length: 5 }, (_, i) => offer(String(i), "u", "d"));
  const snapshots = [snapshot("0", 70), snapshot("1", 75, { observationEndYear: 2025 }),
    snapshot("2", 80, { sourceType: "official" }), snapshot("3", 85, { formulaVersion: "v2" }),
    snapshot("4", 90, { status: "immature_cohort" })];
  assert.deepEqual(universityBarGroups(offers, snapshots, "performance", comparableKpis)[0].bars.map((b) => b.value), [70, null, null, null, null]);
  assert.deepEqual(universityBarGroups([], [], "performance", comparableKpis), []);
});
