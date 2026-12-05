import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { randomUUID } from "node:crypto";
import { loadProjectModule } from "./lib/load-project-module.mjs";
const require = createRequire(new URL("../apps/web/package.json", import.meta.url));
require("dotenv").config({ path: new URL("../apps/web/.env.local", import.meta.url).pathname.replace(/^\/([A-Z]:)/i, "$1"), quiet: true });
const { getFacultyLocations } = await loadProjectModule("src/lib/degrees/faculty-locations.ts");
const { drizzle } = require("drizzle-orm/postgres-js");
const sql = require("postgres")(process.env.DATABASE_URL, { max: 1, connect_timeout: 5 });
const rollback = new Error("EXPECTED_ROLLBACK");
let checks = 0;
try {
  await sql.begin(async tx => {
    await tx`SET LOCAL statement_timeout='30s'`;
    tx.options = sql.options;
    const database = drizzle(tx);
    const university = randomUUID(), faculty = randomUUID(), missing = randomUUID(), degree = randomUUID(), first = randomUUID(), second = randomUUID();
    await tx`INSERT INTO universities(id,official_name,country_code) VALUES(${university},'Universidad temporal ubicación','ES')`;
    for (const id of [faculty, missing]) await tx`INSERT INTO academic_centers(id,university_id,official_name,province) VALUES(${id},${university},'Centro temporal ubicación','Madrid')`;
    await tx`INSERT INTO degrees(id,name,academic_level) VALUES(${degree},'Grado temporal ubicación','bachelor')`;
    await tx`INSERT INTO degree_offerings(id,degree_id,university_id,academic_center_id) VALUES(${first},${degree},${university},${faculty}),(${second},${degree},${university},${missing})`;
    const record = { center_id: faculty, latitude: 40.4, longitude: -3.7, precision: "faculty", location_name: "Centro temporal ubicación", source_name: "Fuente temporal", source_url: "https://example.edu/centros", verification_method: "manual_review" };
    await tx`INSERT INTO degree_center_locations ${tx(record)}`;
    const previousFetch = globalThis.fetch;
    globalThis.fetch = () => { throw new Error("External geocoding must not be used"); };
    let rows;
    try { rows = await getFacultyLocations([first, second, first, randomUUID()], database); }
    finally { globalThis.fetch = previousFetch; }
    assert.equal(rows.length, 2); checks++;
    assert.equal(rows.find(row => row.offeringId === first).location.latitude, 40.4); checks++;
    assert.equal(rows.find(row => row.offeringId === second).status, "not_found");
    assert.equal(rows.find(row => row.offeringId === second).location, null); checks++;
    assert.ok(rows.find(row => row.offeringId === first).location.sourceUrl); checks++;
    for (const [patch, code] of [[{ center_id: randomUUID() }, "23503"], [{ center_id: missing, latitude: 91 }, "23514"], [{ center_id: missing, precision: "city" }, "23514"], [{}, "23505"]]) {
      await assert.rejects(tx.savepoint(async savepoint => savepoint`INSERT INTO degree_center_locations ${savepoint({ ...record, ...patch })}`), error => error.code === code); checks++;
    }
    throw rollback;
  });
} catch (error) { if (error !== rollback) throw error; }
finally { await sql.end({ timeout: 2 }); }
console.log(`Ubicaciones: ${checks} comprobaciones SQL correctas; transacción revertida.`);
