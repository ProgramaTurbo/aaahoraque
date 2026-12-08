/** Read-only smoke tests against a running web app and the published example dataset. */
import assert from "node:assert/strict";
const base = process.env.DEGREE_KPI_TEST_URL ?? "http://localhost:3000";
const offering = "02f09986-5e24-5917-afb3-7ce32dd1d8b2";
const query = (extra = "") => base + "/api/degrees/kpis?offering=" + offering + extra;
const get = async (url) => { const response = await fetch(url); return { status: response.status, body: await response.json() }; };
const mature = await get(query("&year=2016"));
assert.equal(mature.status, 200);
assert.equal(mature.body.data.snapshots.length, 5);
assert.equal(mature.body.data.comparisons.length, 12);
for (const snapshot of mature.body.data.snapshots) {
  assert.equal(snapshot.sourceType, "synthetic");
  assert.equal(snapshot.referenceYear, 2016);
  assert.ok(snapshot.value === null || Number.isFinite(snapshot.value));
  assert.ok(!("latentPreparation" in snapshot));
}
const recent = await get(query("&year=2024"));
assert.equal(recent.body.data.snapshots.find((s) => s.kpiCode === "on_time").status, "immature_cohort");
assert.equal(recent.body.data.snapshots.find((s) => s.kpiCode === "on_time").value, null);
const official = await get(query("&source=official"));
assert.equal(official.status, 200);
assert.deepEqual(official.body.data.snapshots, []);
assert.equal((await get(base + "/api/degrees/kpis?offering=invalid")).status, 400);
assert.equal((await get(query("&page=0"))).status, 400);
assert.equal((await get(query("&source=mixed"))).status, 400);
assert.equal((await get(base + "/api/degrees/kpis?offering=00000000-0000-4000-8000-000000000000")).status, 404);
assert.equal((await fetch(query(), { method: "POST" })).status, 405);
const methodology = await get(base + "/api/degrees/kpis/methodology");
assert.equal(methodology.status, 200);
console.log("API KPI: datos publicados, inmadurez, fuente oficial vacía, validación, 404, 405 y metodología correctos.");
