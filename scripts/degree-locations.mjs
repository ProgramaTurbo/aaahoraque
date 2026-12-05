#!/usr/bin/env node
import { createRequire } from "node:module";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { parseCsv, universidataRows, matchCenter, validateLocation } from "./lib/degree-center-locations.mjs";
import { parseRegistryExport, registryForCenter, municipalityKeys } from "./lib/degree-location-registry.mjs";
const require = createRequire(new URL("../apps/web/package.json", import.meta.url));
require("dotenv").config({ path: process.env.DEGREE_LOCATIONS_ENV_FILE ?? fileURLToPath(new URL("../apps/web/.env.local", import.meta.url)), quiet: true });
const [command, ...args] = process.argv.slice(2);
const option = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
if (!["import-official", "import-reviewed", "coverage"].includes(command)) throw new Error("Usa import-official [--apply], import-reviewed --file <json> [--apply] o coverage [--report <json>].");
const db = require("postgres")(process.env.DATABASE_URL, { max: 1, connect_timeout: 5 });
const archive = new URL("../data/locations/", import.meta.url);
try {
  const centers = await db`SELECT c.id,c.official_name AS center,c.official_code,c.province,u.official_name AS university FROM academic_centers c JOIN universities u ON u.id=c.university_id ORDER BY u.official_name,c.official_name,c.id`;
  if (command === "coverage") {
    const locations = await db`SELECT center_id,precision,source_name FROM degree_center_locations`;
    const mapped = new Set(locations.map(row => row.center_id));
    const pending = centers.filter(center => !mapped.has(center.id));
    const report = { centers: centers.length, located: mapped.size, pending: pending.length, faculty: locations.filter(row => row.precision === "faculty").length,
      campus: locations.filter(row => row.precision === "campus").length, universities: [...new Set(centers.map(row => row.university))].map(university => {
        const rows = centers.filter(row => row.university === university); return { university, centers: rows.length, located: rows.filter(row => mapped.has(row.id)).length };
      }), unresolved: pending };
    if (option("--report")) await writeFile(option("--report"), JSON.stringify(report, null, 2) + "\n");
    console.log(JSON.stringify({ centers: report.centers, located: report.located, pending: report.pending, faculty: report.faculty, campus: report.campus }));
  } else {
    let rows = [];
    if (command === "import-official") {
      await mkdir(archive, { recursive: true });
      if (args.includes("--cached")) rows = JSON.parse(await readFile(new URL("source-candidates.json", archive), "utf8"));
      else {
      for (const slug of ["uam", "ucm", "urjc", "uhu", "uva"]) {
        const page = `https://www.universidata.es/datasets/${slug}-centros`;
        const response = await fetch(page, { signal: AbortSignal.timeout(20000) });
        if (!response.ok) throw new Error(`No se puede consultar ${page}`);
        const html = await response.text();
        const urls = [...new Set([...html.matchAll(/href="([^"]*\.csv)"/g)].map(match => new URL(match[1], page).href))]
          .filter(url => new URL(url).hostname === "www.universidata.es" && /centros-20\d\d-\d\d/.test(url)).sort();
        const url = urls.at(-1);
        if (!url) throw new Error(`No hay CSV de centros publicado para ${slug}`);
        const csvResponse = await fetch(url, { signal: AbortSignal.timeout(20000) });
        if (!csvResponse.ok) throw new Error(`No se puede descargar ${url}`);
        const bytes = Buffer.from(await csvResponse.arrayBuffer());
        const retrievedAt = new Date().toISOString();
        await writeFile(new URL(`${slug}-centros.csv`, archive), bytes);
        await writeFile(new URL(`${slug}-source.json`, archive), JSON.stringify({ sourceUrl: url, page, retrievedAt, sha256: createHash("sha256").update(bytes).digest("hex"), license: "https://www.universidata.es/licencia-universidata" }, null, 2) + "\n");
        rows.push(...universidataRows(parseCsv(bytes.toString("utf8")), url, retrievedAt));
        console.error(JSON.stringify({ source: slug, status: "downloaded", rows: rows.length }));
      }
      const { regionalLocations } = await import("./lib/degree-location-sources.mjs");
      rows.push(...await regionalLocations(archive));
      console.error(JSON.stringify({ source: "regional", status: "downloaded", rows: rows.length }));
      await writeFile(new URL("source-candidates.json", archive), JSON.stringify(rows, null, 2) + "\n");
      }
    } else {
      if (!option("--file")) throw new Error("Indica --file <json> con ubicaciones revisadas y centerId del catálogo.");
      rows = JSON.parse(await readFile(option("--file"), "utf8"));
      if (!Array.isArray(rows)) throw new Error("El fichero debe contener una lista.");
      rows.forEach(row => {
        validateLocation(row);
        const center = centers.find(center => center.id === row.centerId);
        if (!center || center.university !== row.university || center.center !== row.center || center.province !== row.province) throw new Error("El centro revisado no coincide con su universidad y provincia del catálogo.");
      });
      if (new Set(rows.map(row => row.centerId)).size !== rows.length) throw new Error("No repitas un centro en el fichero revisado.");
    }
    let registryRows = [];
    if (command === "import-official") registryRows = parseRegistryExport(new TextDecoder("iso-8859-15").decode(await readFile(new URL("ruct-centros.csv", archive))));
    rows = rows.map(row => ({ ...row, municipalityKeys: municipalityKeys(row.municipality) }));
    const matches = centers.map(center => ({ center, ...matchCenter({ ...center,
      official_code: center.official_code ?? registryForCenter(center, registryRows)?.centerCode ?? null,
      campusMunicipalityKeys: center.center.match(/\.\s*Campus de (.+)$/i)?.[1] ? municipalityKeys(center.center.match(/\.\s*Campus de (.+)$/i)[1]) : undefined,
    }, rows.filter(row => !row.centerId || row.centerId === center.id)) }));
    const accepted = matches.filter(match => match.location);
    const summary = { sourceRows: rows.length, centers: centers.length, accepted: accepted.length, ambiguous: matches.filter(match => match.candidateCount > 1).length,
      applied: args.includes("--apply"), unresolved: matches.filter(match => !match.location).map(({ center, reason }) => ({ ...center, reason })) };
    if (args.includes("--apply")) await db.begin(async tx => {
      await tx`SET LOCAL statement_timeout='30s'`;
      for (const { center, location } of accepted) {
        const record = { center_id: center.id, latitude: location.latitude, longitude: location.longitude, precision: location.precision,
          location_name: location.locationName, address: location.address ?? null, municipality: location.municipality ?? null,
          source_name: location.sourceName, source_url: location.sourceUrl, source_record_id: location.sourceRecordId ?? null,
          verification_method: location.verificationMethod, retrieved_at: location.retrievedAt ?? new Date().toISOString() };
        await tx`INSERT INTO degree_center_locations ${tx(record)} ON CONFLICT(center_id) DO UPDATE SET
          latitude=excluded.latitude,longitude=excluded.longitude,precision=excluded.precision,location_name=excluded.location_name,
          address=excluded.address,municipality=excluded.municipality,source_name=excluded.source_name,source_url=excluded.source_url,
          source_record_id=excluded.source_record_id,verification_method=excluded.verification_method,retrieved_at=excluded.retrieved_at,verified_at=now()
          WHERE degree_center_locations.verification_method <> 'manual_review' OR excluded.verification_method = 'manual_review'`;
      }
    });
    if (option("--report")) await writeFile(option("--report"), JSON.stringify(summary, null, 2) + "\n");
    console.log(JSON.stringify({ ...summary, unresolved: summary.unresolved.length }));
  }
} finally { await db.end({ timeout: 2 }); }
