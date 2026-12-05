import { createRequire } from "node:module";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import { insertTravelDataset } from "./lib/capital-travel.mjs";
const require = createRequire(new URL("../apps/web/package.json", import.meta.url));
require("dotenv").config({ path: fileURLToPath(new URL("../apps/web/.env.local", import.meta.url)), quiet: true });
const db = require("postgres")(process.env.DATABASE_URL, { max: 1, connect_timeout: 5, onnotice: () => {} });
const schema = "capital_travel_test_" + randomUUID().replaceAll("-", "");
const rollback = new Error("EXPECTED_ROLLBACK"); let checks = 0;
try {
  await db.begin(async tx => {
    await tx`SET LOCAL statement_timeout='30s'`;
    await tx.unsafe(`CREATE SCHEMA "${schema}"`);
    await tx.unsafe(`SET LOCAL search_path TO "${schema}"`);
    const ddl = await readFile(new URL("../apps/web/drizzle/0013_degree-capital-travel.sql", import.meta.url), "utf8");
    await tx.unsafe(ddl.replaceAll('"public".',`"${schema}".`)); checks++;
    const data = JSON.parse(await readFile(new URL("../data/synthetic/capital-travel-references-v1.json", import.meta.url), "utf8"));
    assert.equal((await insertTravelDataset(tx,data)).inserted,8112); checks++;
    assert.equal((await insertTravelDataset(tx,data)).inserted,0); checks++;
    assert.equal((await tx`SELECT count(*)::int AS n FROM degree_province_capitals`)[0].n,52); checks++;
    for (const patch of [{ duration_minutes:-1 }, { duration_minutes:null }, { mode:"boat" }, { status:"no_air_leg" }, { straight_line_km:"NaN" }]) {
      await assert.rejects(tx.savepoint(sp => sp`UPDATE degree_capital_travel_times SET ${sp(patch)} WHERE origin_province_code='28' AND destination_province_code='08' AND mode='car'`), e => e.code === "23514"); checks++;
    }
    await assert.rejects(tx.savepoint(sp => sp`UPDATE degree_capital_travel_times SET duration_minutes=null WHERE origin_province_code=destination_province_code`),e => e.code === "23514"); checks++;
    await assert.rejects(tx.savepoint(sp => sp`UPDATE degree_capital_travel_times SET origin_province_code='99' WHERE origin_province_code='28' AND destination_province_code='08' AND mode='car'`),e => e.code === "23503"); checks++;
    await assert.rejects(tx.savepoint(sp => sp`UPDATE degree_travel_models SET data_kind='official'`),e => e.code === "23514"); checks++;
    await tx`UPDATE degree_travel_models SET parameters=jsonb_set(parameters,'{hubs,28}','"WRONG"'::jsonb)`;
    await assert.rejects(tx.savepoint(sp => insertTravelDataset(sp,data)), /otros parámetros/); checks++;
    throw rollback;
  });
} catch (error) { if (error !== rollback) throw error; }
finally { await db.end({ timeout: 2 }); }
console.log(JSON.stringify({ passed: checks, isolatedSchemaRolledBack: true }));
