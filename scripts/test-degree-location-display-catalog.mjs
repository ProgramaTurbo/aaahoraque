import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { loadProjectModule } from "./lib/load-project-module.mjs";
const require = createRequire(new URL("../apps/web/package.json", import.meta.url));
require("dotenv").config({ path: fileURLToPath(new URL("../apps/web/.env.local", import.meta.url)), quiet: true });
const sql = require("postgres")(process.env.DATABASE_URL, { max: 1, connect_timeout: 5 });
const { drizzle } = require("drizzle-orm/postgres-js");
const { getFacultyLocations } = await loadProjectModule("src/lib/degrees/faculty-locations.ts");
const { displayFacultyLocation } = await loadProjectModule("src/features/degrees/faculty-map-display.ts");
try {
  const offerings = await sql`SELECT o.id,c.province FROM degree_offerings o LEFT JOIN academic_centers c ON c.id=o.academic_center_id`;
  const stored = await getFacultyLocations(offerings.map(o => o.id), drizzle(sql));
  const byId = new Map(stored.map(item => [item.offeringId, item.location]));
  let documented = 0, fictional = 0;
  for (const offering of offerings) {
    const point = displayFacultyLocation(offering.id, offering.province ?? "", byId.get(offering.id));
    assert.ok(Number.isFinite(point.latitude) && Number.isFinite(point.longitude));
    if (point.precision === "fictional") { fictional++; assert.equal(point.sourceUrl, undefined); }
    else documented++;
    // The map also keeps a clearly fictional pin during an API outage.
    assert.equal(displayFacultyLocation(offering.id, offering.province ?? "").precision, "fictional");
  }
  assert.equal(documented + fictional, offerings.length);
  console.log(JSON.stringify({ offerings: offerings.length, documented, fictional, missingDisplayPins: 0, writes: 0 }));
} finally { await sql.end({ timeout: 2 }); }
