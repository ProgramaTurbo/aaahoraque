import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { livingCostRows, livingCostComponents } from "./lib/province-living-costs.mjs";
const dataset = JSON.parse(await readFile(new URL("../data/synthetic/province-living-costs-2026-v1.json", import.meta.url), "utf8"));
const provinces = JSON.parse(await readFile(new URL("../apps/web/src/features/degrees/spain-provinces.json", import.meta.url), "utf8"));
test("all 50 provinces and both autonomous cities have a reproducible synthetic monthly budget", () => {
  const rows = livingCostRows(dataset);
  assert.equal(rows.length, 52);
  assert.deepEqual(new Set(dataset.provinces.map(p => p.provinceName)), new Set(provinces.map(p => p.name)));
  assert.equal(rows.find(p => p.province_code === "28").province_name, "Madrid");
  assert.equal(rows.find(p => p.province_code === "08").province_name, "Barcelona");
  assert.deepEqual(rows, livingCostRows(structuredClone(dataset)));
  assert.ok(rows.every(row => row.data_kind === "synthetic" && row.currency === "EUR" && row.reference_year === 2026));
  for (const province of dataset.provinces) {
    const total = livingCostComponents.reduce((sum, key) => sum + province[key], 0);
    assert.ok(total >= 500 && total <= 1500);
  }
});
test("invalid, duplicate or incomplete territories and missing monetary components fail before database writes", () => {
  for (const mutate of [d => d.provinces.pop(), d => { d.provinces[0].provinceCode = "53"; }, d => { d.provinces[0].provinceCode = "28"; }, d => { delete d.provinces[0].foodMonthly; }]) {
    const copy = structuredClone(dataset); mutate(copy); assert.throws(() => livingCostRows(copy));
  }
});
test("synthetic provenance and valid nonnegative currency amounts are required; zero is explicit", () => {
  for (const value of [-1, NaN, Infinity, null, "100", 1.111]) {
    const copy = structuredClone(dataset); copy.provinces[0].foodMonthly = value; assert.throws(() => livingCostRows(copy));
  }
  const zero = structuredClone(dataset); zero.provinces[0].transportMonthly = 0;
  assert.equal(livingCostRows(zero)[0].transport_monthly, "0.00");
  for (const patch of [{ dataKind: "official" }, { currency: "USD" }, { sourceName: "" }, { assumptions: "" }]) assert.throws(() => livingCostRows({ ...dataset, ...patch }));
});
