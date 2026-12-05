#!/usr/bin/env node
import { createRequire } from "node:module";
import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { matchCenter } from "./lib/degree-center-locations.mjs";
import { parseRegistryExport, registryForCenter, registryAddress, municipalityKeys } from "./lib/degree-location-registry.mjs";
const require = createRequire(new URL("../apps/web/package.json", import.meta.url));
require("dotenv").config({ path: fileURLToPath(new URL("../apps/web/.env.local", import.meta.url)), quiet: true });
const db = require("postgres")(process.env.DATABASE_URL, { max: 1, connect_timeout: 5 });
try {
  const pending = await db`SELECT c.id,c.official_name AS center,c.official_code,c.province,u.official_name AS university FROM academic_centers c JOIN universities u ON u.id=c.university_id WHERE NOT EXISTS(SELECT 1 FROM degree_center_locations l WHERE l.center_id=c.id) ORDER BY u.official_name,c.official_name`;
  const records = parseRegistryExport(new TextDecoder("iso-8859-15").decode(await readFile(new URL("../data/locations/ruct-centros.csv", import.meta.url))));
  const candidates = JSON.parse(await readFile(new URL("../data/locations/source-candidates.json", import.meta.url), "utf8")).map(row => ({ ...row, municipalityKeys: municipalityKeys(row.municipality) }));
  const rows = pending.map(center => {
    const record = registryForCenter(center, records);
    const campus = center.center.match(/\.\s*Campus de (.+)$/i)?.[1];
    const match = matchCenter({ ...center, official_code: center.official_code ?? record?.centerCode, campusMunicipalityKeys: campus ? municipalityKeys(campus) : undefined }, candidates);
    const reason = center.university === "Universidad Demo AAAhoraQue" ? "synthetic_center_without_real_location"
      : match.candidateCount > 1 ? "multiple_documented_sites" : !record ? "registry_identity_review" : !registryAddress(record) ? "address_requires_review" : "no_unique_exact_portal";
    return { ...center, reason, documentedCandidateCount: match.candidateCount, registry: record ?? null };
  });
  const reasons = Object.fromEntries([...new Set(rows.map(row => row.reason))].map(reason => [reason, rows.filter(row => row.reason === reason).length]));
  const report = { auditedAt: new Date().toISOString(), pending: rows.length, reasons, centers: rows };
  await writeFile(new URL("../data/locations-pending-review.json", import.meta.url), JSON.stringify(report, null, 2) + "\n");
  console.log(JSON.stringify({ pending: report.pending, reasons }));
} finally { await db.end({ timeout: 2 }); }
