#!/usr/bin/env node
import { createRequire } from "node:module";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { validateLocation } from "./lib/degree-center-locations.mjs";
import { registryUrl, parseRegistryExport, registryForCenter, registryAddress, exactRegistryPortal, exactRegistryToponym, registryCampus, exactRegistryCampus, isOfficialCorrespondencePostcode, detailConfirmsRecord } from "./lib/degree-location-registry.mjs";
const require = createRequire(new URL("../apps/web/package.json", import.meta.url));
require("dotenv").config({ path: fileURLToPath(new URL("../apps/web/.env.local", import.meta.url)), quiet: true });
const sql = require("postgres")(process.env.DATABASE_URL, { max: 1, connect_timeout: 5 });
const directory = new URL("../data/locations/registry-cache/", import.meta.url);
const args = process.argv.slice(2);
const apply = args.includes("--apply");
const namedCenters = args.includes("--named-centers");
const namedCampuses = args.includes("--named-campuses");
if (namedCenters && namedCampuses) throw new Error("Selecciona un único modo de resolución.");
const mode = namedCampuses ? "named-campuses" : namedCenters ? "named-centers" : "numbered-portals";
const reportFile = new URL(`../data/locations-${namedCampuses ? "campus" : namedCenters ? "named" : "registry"}-review.json`, import.meta.url);
const limit = args.includes("--limit") ? Number(args[args.indexOf("--limit") + 1]) : 2000;
let lastRequest = 0;
async function cachedFetch(url, binary = false) {
  const file = new URL(createHash("sha256").update(url).digest("hex") + ".json", directory);
  try { const saved = JSON.parse(await readFile(file, "utf8")); if (Date.now() - new Date(saved.retrievedAt).getTime() < 7 * 86400_000) return saved; } catch { /* Not cached. */ }
  const wait = Math.max(0, 1000 - (Date.now() - lastRequest));
  if (wait) await new Promise(resolve => setTimeout(resolve, wait));
  lastRequest = Date.now();
  const response = await fetch(url, { signal: AbortSignal.timeout(15000), headers: { "User-Agent": "AAAhoraQue-CatalogueLocations/1.0" } });
  if (!response.ok) throw new Error(`Fuente no disponible (${response.status})`);
  const data = binary ? new TextDecoder("iso-8859-15").decode(await response.arrayBuffer()) : await response.text();
  const saved = { sourceUrl: url, retrievedAt: new Date().toISOString(), data };
  await writeFile(file, JSON.stringify(saved));
  return saved;
}
try {
  await mkdir(directory, { recursive: true });
  const catalog = await sql`SELECT c.id,c.official_name AS center,c.province,u.official_name AS university FROM academic_centers c JOIN universities u ON u.id=c.university_id WHERE NOT EXISTS(SELECT 1 FROM degree_center_locations l WHERE l.center_id=c.id) ORDER BY u.official_name,c.official_name,c.id`;
  const registry = await cachedFetch(registryUrl, true);
  const records = parseRegistryExport(registry.data);
  const work = catalog.map(center => ({ center, record: registryForCenter(center, records) })).filter(item => item.record && (namedCampuses ? registryCampus(item.record) : namedCenters || registryAddress(item.record))).slice(0, limit);
  console.log(JSON.stringify({ mode, pending: catalog.length, registryMatches: catalog.filter(center => registryForCenter(center, records)).length, candidates: work.length, apply }));
  const report = { startedAt: new Date().toISOString(), mode, pendingAtStart: catalog.length, totalCandidates: work.length, completed: false, checked: 0, accepted: [], unresolved: [], errors: [] };
  for (const { center, record } of work) {
    try {
      const address = registryAddress(record);
      const url = new URL("https://www.cartociudad.es/geocoder/api/geocoder/candidates");
      url.searchParams.set("q", namedCampuses ? `${registryCampus(record)}, ${record.municipality}` : namedCenters ? `${record.center}, ${record.municipality}` : address.query);
      if (!namedCampuses && /^\d{5}$/.test(record.postalCode) && !isOfficialCorrespondencePostcode(record.postalCode)) url.searchParams.set("cod_postal_filter", record.postalCode);
      url.searchParams.set("limit", "33");
      const found = await cachedFetch(url.href);
      const candidates = JSON.parse(found.data);
      if (!Array.isArray(candidates) || candidates.length >= 33) throw new Error("Respuesta geográfica incompleta o truncada; requiere revisión.");
      const portal = namedCampuses ? exactRegistryCampus(record, candidates) : namedCenters ? exactRegistryToponym(record, candidates, records) : exactRegistryPortal(record, candidates);
      if (!portal) report.unresolved.push({ ...center, reason: namedCampuses ? "no_unique_exact_campus" : namedCenters ? "no_unique_exact_faculty" : "no_unique_exact_portal", address: record.address });
      else {
        const detail = await cachedFetch(record.sourceUrl, true);
        if (!detailConfirmsRecord(detail.data, record)) {
          const error = new Error("registry_detail_mismatch");
          error.code = "REGISTRY_DETAIL_MISMATCH";
          throw error;
        }
        const row = validateLocation({ latitude: portal.lat, longitude: portal.lng, precision: namedCampuses ? "campus" : namedCenters ? "faculty" : /\bcampus\b/i.test(record.address) ? "campus" : "faculty", locationName: namedCampuses ? registryCampus(record) : center.center,
          sourceName: "Ministerio de Ciencia, Innovación y Universidades · RUCT + IGN/CartoCiudad", sourceUrl: record.sourceUrl,
          verificationMethod: "official_dataset" });
        if (apply) await sql`INSERT INTO degree_center_locations(center_id,latitude,longitude,precision,location_name,address,municipality,source_name,source_url,source_record_id,verification_method,retrieved_at)
          VALUES(${center.id},${row.latitude},${row.longitude},${row.precision},${row.locationName},${record.address ?? null},${record.municipality},${row.sourceName},${row.sourceUrl},${record.centerCode + ':' + portal.id},${row.verificationMethod},${found.retrievedAt}) ON CONFLICT(center_id) DO NOTHING`;
        report.accepted.push({ centerId: center.id, university: center.university, center: center.center, latitude: portal.lat, longitude: portal.lng,
          sourceUrl: record.sourceUrl, geocoderUrl: url.href, portalId: portal.id, address: record.address, registryPostcode: record.postalCode, geographicPostcode: portal.postalCode, retrievedAt: found.retrievedAt });
      }
    } catch (error) {
      if (error.code === "REGISTRY_DETAIL_MISMATCH") report.unresolved.push({ ...center, reason: "registry_detail_mismatch", address: record.address });
      else report.errors.push({ ...center, error: error.message });
    }
    report.checked++;
    await writeFile(reportFile, JSON.stringify(report, null, 2) + "\n");
    if (report.checked % 10 === 0 || report.checked === work.length) console.log(JSON.stringify({ checked: report.checked, total: work.length, located: report.accepted.length, unresolved: report.unresolved.length, errors: report.errors.length }));
    if (report.errors.length >= 5) { console.error("Se detiene tras cinco errores de fuente; se puede reanudar sin perder los centros ya confirmados."); process.exitCode = 1; break; }
  }
  report.completed = report.checked === work.length;
  report.finishedAt = new Date().toISOString();
  await writeFile(reportFile, JSON.stringify(report, null, 2) + "\n");
} finally { await sql.end({ timeout: 2 }); }
