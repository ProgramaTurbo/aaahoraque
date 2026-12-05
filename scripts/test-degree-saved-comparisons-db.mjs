/** Exercises the actual repository with temporary test accounts. Always rolls back. */
import assert from "node:assert/strict";
import { createRequire, Module } from "node:module";
import { realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { randomUUID } from "node:crypto";
const web = fileURLToPath(new URL("../apps/web/", import.meta.url));
const require = createRequire(web + "package.json");
require("dotenv").config({ path: web + ".env.local", quiet: true });
const { build } = createRequire(realpathSync(web + "node_modules/drizzle-kit/bin.cjs"))("esbuild");
const bundled = await build({
  entryPoints: [web + "src/lib/degrees/saved-comparisons.ts"], bundle: true, write: false, platform: "node", format: "cjs", packages: "external", tsconfig: web + "tsconfig.json",
  plugins: [{ name: "server-only-marker", setup(api) {
    api.onResolve({ filter: /^server-only$/ }, () => ({ path: "marker", namespace: "test-marker" }));
    api.onLoad({ filter: /.*/, namespace: "test-marker" }, () => ({ contents: "", loader: "js" }));
  } }],
});
const compiled = new Module(web + "degree-comparison-test.cjs");
compiled.filename = web + "degree-comparison-test.cjs";
compiled.paths = Module._nodeModulePaths(web);
compiled._compile(bundled.outputFiles[0].text, compiled.filename);
const { saveComparisonForUser, getComparisonForUser, listComparisonsForUser } = compiled.exports;
const postgres = require("postgres");
const { drizzle } = require("drizzle-orm/postgres-js");
const db = postgres(process.env.DATABASE_URL, { max: 1, connect_timeout: 5 });
const rollback = new Error("EXPECTED_TEST_ROLLBACK");
let checks = 0;
try {
  await db.begin(async (tx) => {
    await tx`SET LOCAL statement_timeout='60s'`;
    const [sample] = await tx`SELECT c.province FROM degree_offerings o JOIN academic_centers c ON c.id=o.academic_center_id
      WHERE c.province IS NOT NULL AND EXISTS(SELECT 1 FROM degree_kpi_publications p WHERE p.offering_id=o.id AND p.source_type='synthetic') LIMIT 1`;
    assert.ok(sample, "Se necesita alguna oferta con KPI publicados para la prueba");
    const offers = await tx`SELECT o.id,o.degree_id FROM degree_offerings o JOIN academic_centers c ON c.id=o.academic_center_id
      WHERE c.province=${sample.province} AND EXISTS(SELECT 1 FROM degree_kpi_publications p WHERE p.offering_id=o.id AND p.source_type='synthetic') ORDER BY o.degree_id,o.id LIMIT 3`;
    const degreeIds = [...new Set(offers.map((o) => o.degree_id))];
    const input = { name: "Prueba transaccional de Carreras", province: sample.province, degreeIds,
      offeringIds: offers.map((o) => o.id), selectedIds: degreeIds.map((id) => offers.find((o) => o.degree_id === id).id), source: "synthetic", year: 2022 };
    const first = randomUUID(), second = randomUUID();
    for (const id of [first, second]) await tx`INSERT INTO auth_users(id,name,email,email_verified) VALUES(${id},'Cuenta temporal de prueba',${id + "@example.invalid"},true)`;
    // postgres.js transaction handles use the parent's parsers, but do not expose options.
    tx.options = db.options;
    const database = drizzle(tx);
    const saved = await saveComparisonForUser(first, input, database);
    const restored = await getComparisonForUser(first, saved.id, database);
    assert.ok(restored); checks++;
    assert.equal(restored.snapshot.province, input.province);
    assert.deepEqual(restored.snapshot.degrees.map((d) => d.id), degreeIds);
    assert.deepEqual(restored.snapshot.offerings.map((o) => o.id), input.offeringIds);
    assert.equal(restored.snapshot.data.referenceYear, 2022);
    assert.equal(restored.snapshot.data.source, "synthetic"); checks++;
    assert.equal(await getComparisonForUser(second, saved.id, database), null); checks++;
    assert.equal((await listComparisonsForUser(second, 1, 20, database)).rows.length, 0); checks++;
    assert.equal((await saveComparisonForUser(first, input, database)).id, saved.id); checks++;
    assert.equal((await listComparisonsForUser(first, 1, 20, database)).rows.length, 1); checks++;
    const ownSecond = await saveComparisonForUser(second, input, database);
    assert.notEqual(ownSecond.id, saved.id); checks++;
    assert.equal((await listComparisonsForUser(second, 1, 20, database)).rows.length, 1); checks++;
    const invalid = { ...input, degreeIds: [randomUUID()] };
    await assert.rejects(saveComparisonForUser(first, invalid, database), /titula/); checks++;
    assert.deepEqual((await getComparisonForUser(first, saved.id, database)).snapshot, restored.snapshot); checks++;
    throw rollback;
  });
} catch (error) { if (error !== rollback) throw error; }
finally { await db.end(); }
console.log(`Comparativas de Carreras: ${checks} comprobaciones SQL correctas; guardado, restauración, aislamiento e idempotencia. Transacción revertida: no quedan cuentas ni comparativas de prueba.`);
