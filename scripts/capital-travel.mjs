import { createRequire } from "node:module";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { buildTravelRows, insertTravelDataset } from "./lib/capital-travel.mjs";
const args = process.argv.slice(2);
if (args.some(arg => arg !== "--apply")) throw Error("Usa node scripts/capital-travel.mjs [--apply]");
const data = JSON.parse(await readFile(new URL("../data/synthetic/capital-travel-references-v1.json", import.meta.url), "utf8"));
const rows = buildTravelRows(data);
console.log(JSON.stringify({ modelVersion: data.version, dataKind: "synthetic", capitals: data.capitals.length,
  rows: rows.length, states: Object.fromEntries([...new Set(rows.map(r => r.status))].map(s => [s, rows.filter(r => r.status === s).length])), apply: args.includes("--apply") }));
if (args.includes("--apply")) {
  const require = createRequire(new URL("../apps/web/package.json", import.meta.url));
  require("dotenv").config({ path: fileURLToPath(new URL("../apps/web/.env.local", import.meta.url)), quiet: true });
  const db = require("postgres")(process.env.DATABASE_URL, { max: 1, connect_timeout: 5 });
  try { const result = await db.begin(async tx => {
    await tx`SET LOCAL statement_timeout='30s'`;
    await tx`SET LOCAL lock_timeout='5s'`;
    return insertTravelDataset(tx, data);
  }); console.log(JSON.stringify({ committed: true, ...result })); }
  finally { await db.end({ timeout: 2 }); }
}
