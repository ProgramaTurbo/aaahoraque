import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { readFile } from "node:fs/promises";
import { livingCostRows, insertLivingCosts } from "./lib/province-living-costs.mjs";
const args = process.argv.slice(2);
if (args.some(arg => arg !== "--apply")) throw Error("Usa node scripts/province-living-costs.mjs [--apply]");
const dataset = JSON.parse(await readFile(new URL("../data/synthetic/province-living-costs-2026-v1.json", import.meta.url), "utf8"));
const rows = livingCostRows(dataset);
console.log(JSON.stringify({ kind: dataset.dataKind, scenario: dataset.scenario, version: dataset.simulationVersion, referenceYear: dataset.referenceYear, provinces: rows.length, apply: args.includes("--apply") }));
if (args.includes("--apply")) {
  const require = createRequire(new URL("../apps/web/package.json", import.meta.url));
  require("dotenv").config({ path: fileURLToPath(new URL("../apps/web/.env.local", import.meta.url)), quiet: true });
  const db = require("postgres")(process.env.DATABASE_URL, { max: 1, connect_timeout: 5 });
  try {
    await db.begin(async tx => {
      await tx`SET LOCAL statement_timeout='30s'`;
      const inserted = await insertLivingCosts(tx, rows);
      const stored = await tx`SELECT province_code,total_monthly,data_kind,currency FROM degree_province_living_costs WHERE country_code=${dataset.countryCode} AND reference_year=${dataset.referenceYear} AND scenario=${dataset.scenario} AND simulation_version=${dataset.simulationVersion}`;
      if (stored.length !== 52 || stored.some(row => row.data_kind !== "synthetic" || row.currency !== "EUR")) throw Error("La cobertura de la carga no es completa.");
      console.log(JSON.stringify({ inserted: inserted.length, retained: 52 - inserted.length, totalProvinces: stored.length, monthlyTotalRange: { min: Math.min(...stored.map(row => Number(row.total_monthly))), max: Math.max(...stored.map(row => Number(row.total_monthly))) } }));
    });
  } finally { await db.end({ timeout: 2 }); }
}
