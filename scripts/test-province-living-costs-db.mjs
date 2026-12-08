import { createRequire } from "node:module";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import { livingCostRows, insertLivingCosts } from "./lib/province-living-costs.mjs";
const require = createRequire(new URL("../apps/web/package.json", import.meta.url));
require("dotenv").config({ path: fileURLToPath(new URL("../apps/web/.env.local", import.meta.url)), quiet: true });
const db = require("postgres")(process.env.DATABASE_URL, { max: 1, connect_timeout: 5, onnotice: () => {} });
const schema = "living_costs_test_" + randomUUID().replaceAll("-", "");
const rollback = new Error("EXPECTED_ROLLBACK");
let checks = 0;
try {
  await db.begin(async tx => {
    await tx`SET LOCAL statement_timeout='30s'`;
    await tx.unsafe(`CREATE SCHEMA "${schema}"`);
    await tx.unsafe(`SET LOCAL search_path TO "${schema}"`);
    const ddl = await readFile(new URL("../apps/web/drizzle/0012_degree-province-living-costs.sql", import.meta.url), "utf8");
    await tx.unsafe(ddl); checks++;
    const dataset = JSON.parse(await readFile(new URL("../data/synthetic/province-living-costs-2026-v1.json", import.meta.url), "utf8"));
    const rows = livingCostRows(dataset);
    assert.equal((await insertLivingCosts(tx, rows)).length, 52); checks++;
    assert.equal((await insertLivingCosts(tx, rows)).length, 0); checks++;
    assert.equal((await tx`SELECT count(*)::int AS n FROM degree_province_living_costs`)[0].n, 52); checks++;
    assert.equal((await tx`SELECT count(*)::int AS n FROM degree_province_living_costs WHERE total_monthly <> housing_monthly+food_monthly+utilities_internet_monthly+transport_monthly+personal_leisure_monthly+contingency_monthly`)[0].n, 0); checks++;
    await tx`UPDATE degree_province_living_costs SET housing_monthly=housing_monthly+10 WHERE province_code='28'`;
    const updated = (await tx`SELECT total_monthly FROM degree_province_living_costs WHERE province_code='28'`)[0];
    assert.equal(Number(updated.total_monthly), dataset.provinces.find(p => p.provinceCode === "28").housingMonthly + dataset.provinces.find(p => p.provinceCode === "28").foodMonthly + dataset.provinces.find(p => p.provinceCode === "28").utilitiesInternetMonthly + dataset.provinces.find(p => p.provinceCode === "28").transportMonthly + dataset.provinces.find(p => p.provinceCode === "28").personalLeisureMonthly + dataset.provinces.find(p => p.provinceCode === "28").contingencyMonthly + 10); checks++;
    await insertLivingCosts(tx, rows);
    assert.equal((await tx`SELECT total_monthly FROM degree_province_living_costs WHERE province_code='28'`)[0].total_monthly, updated.total_monthly); checks++;
    for (const patch of [{ country_code: "FR" }, { province_code: "53" }, { data_kind: "official" }, { currency: "USD" }, { food_monthly: "-1" }]) {
      await assert.rejects(tx.savepoint(savepoint => savepoint`INSERT INTO degree_province_living_costs ${savepoint({ ...rows[0], simulation_version: "test-invalid", ...patch })}`), e => e.code === "23514"); checks++;
    }
    await assert.rejects(tx.savepoint(savepoint => savepoint`UPDATE degree_province_living_costs SET total_monthly=1 WHERE province_code='28'`), e => e.code === "428C9"); checks++;
    throw rollback;
  });
} catch (error) { if (error !== rollback) throw error; }
finally { await db.end({ timeout: 2 }); }
console.log(JSON.stringify({ passed: checks, isolatedSchemaRolledBack: true }));
