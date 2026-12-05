import { createRequire } from "node:module";
import { writeFile } from "node:fs/promises";
import { DatabaseSync } from "node:sqlite";
import { createHash } from "node:crypto";
import { nameKey, validateLocation, parseCsv } from "./degree-center-locations.mjs";
import { registryUrl, parseRegistryExport, sameNumberedAddress, detailConfirmsRecord } from "./degree-location-registry.mjs";
const require = createRequire(new URL("../../apps/web/package.json", import.meta.url));
const { unzipSync } = require("fflate");
const proj4 = require("proj4");
export function gpkgPoints(bytes) {
  const b = Buffer.from(bytes);
  if (b[0] !== 71 || b[1] !== 80 || b.readInt32LE(4) !== 25830) throw new Error("GeoPackage distinto de ETRS89 / UTM 30.");
  const envelope = (b[3] >> 1) & 7;
  let offset = 8 + [0, 32, 48, 48, 64][envelope];
  function geometry() {
    const little = b[offset++] === 1;
    const uint = () => { const result = little ? b.readUInt32LE(offset) : b.readUInt32BE(offset); offset += 4; return result; };
    const type = uint();
    if (type === 1) { const x = little ? b.readDoubleLE(offset) : b.readDoubleBE(offset); const y = little ? b.readDoubleLE(offset + 8) : b.readDoubleBE(offset + 8); offset += 16; return [[x, y]]; }
    if (type !== 4) throw new Error("Se esperaba Point o MultiPoint.");
    const count = uint();
    if (count > 1000) throw new Error("Geometría inesperadamente grande.");
    return Array.from({ length: count }, geometry).flat();
  }
  return geometry().map(point => proj4("+proj=utm +zone=30 +ellps=GRS80 +units=m +no_defs", "EPSG:4326", point));
}
export async function archive(url, name, directory) {
  const response = await fetch(url, { signal: AbortSignal.timeout(20000) });
  if (!response.ok) throw new Error(`No se puede descargar ${url}`);
  const bytes = Buffer.from(await response.arrayBuffer());
  const retrievedAt = new Date().toISOString();
  await writeFile(new URL(name, directory), bytes);
  await writeFile(new URL(`${name}.source.json`, directory), JSON.stringify({ sourceUrl: url, retrievedAt, sha256: createHash("sha256").update(bytes).digest("hex") }, null, 2) + "\n");
  return { bytes, retrievedAt };
}
export async function regionalLocations(directory) {
  const rows = [];
  const salamancaUrl = "https://ide.aytosalamanca.es/geoserver/ide_salamanca_callejero/ows?service=WFS&version=1.0.0&request=GetFeature&typeName=ide_salamanca_callejero%3Agemdig_dot_10_cuni_puntos&outputFormat=application%2Fjson&srsName=EPSG%3A4326";
  const salamanca = await archive(salamancaUrl, "salamanca-centros.geojson", directory);
  const sal = JSON.parse(salamanca.bytes.toString("utf8"));
  if (!Array.isArray(sal.features) || sal.totalFeatures && sal.features.length !== sal.totalFeatures) throw new Error("Respuesta de Salamanca incompleta.");
  for (const feature of sal.features) {
    const p = feature.properties;
    if (feature.geometry?.type !== "Point" || !p.instituc || !p.nombre) continue;
    const [longitude, latitude] = feature.geometry.coordinates;
    try { rows.push(validateLocation({ university: p.instituc, center: p.nombre, province: "Salamanca", latitude, longitude,
      precision: "faculty", locationName: p.nombre, address: p["dirección"], municipality: "Salamanca",
      sourceName: "Ayuntamiento de Salamanca · Centros universitarios", sourceUrl: salamancaUrl, sourceRecordId: p.coddot,
      verificationMethod: "official_dataset", retrievedAt: salamanca.retrievedAt, sourcePriority: 2 })); } catch { /* Invalid source coordinates. */ }
  }
  const catalunyaUrl = "https://analisi.transparenciacatalunya.cat/resource/8gmd-gz7i.json?$where=" + encodeURIComponent("categoria like 'Universitats|Centre docent|%'") + "&$limit=1000";
  const catalunya = await archive(catalunyaUrl, "catalunya-centros.json", directory);
  const universitiesUrl = "https://analisi.transparenciacatalunya.cat/resource/hej4-mujh.json?$limit=100";
  const universities = await archive(universitiesUrl, "catalunya-universidades.json", directory);
  const registry = await archive(registryUrl, "ruct-centros.csv", directory);
  const registryRows = parseRegistryExport(new TextDecoder("iso-8859-15").decode(registry.bytes));
  const u = JSON.parse(universities.bytes.toString("utf8"));
  const cat = JSON.parse(catalunya.bytes.toString("utf8"));
  if (!Array.isArray(cat) || cat.length >= 1000) throw new Error("Respuesta de Cataluña incompleta.");
  for (const p of cat) {
    const university = u.find(item => nameKey(item.des_universitat) === nameKey(p.categoria.split("|")[2]));
    if (!university) continue;
    const spanishName = registryRows.find(item => item.universityCode === university.ide_mec)?.university;
    const province = { "08": "Barcelona", "17": "Girona", "25": "Lleida", "43": "Tarragona" }[String(p.cpostal).padStart(5, "0").slice(0, 2)];
    if (!spanishName || !province || !p.latitud || !p.longitud) continue;
    // Remove only the publisher's documented university acronym, not campus names.
    const suffix = ` (${university.des_sigla})`;
    const center = p.nom.toLowerCase().endsWith(suffix.toLowerCase()) ? p.nom.slice(0, -suffix.length) : p.nom;
    const point = { university: spanishName, center, province, latitude: Number(p.latitud), longitude: Number(p.longitud),
      precision: "faculty", locationName: p.nom, address: [p.tipus_via, p.via, p.num].filter(Boolean).join(" "), municipality: p.poblacio,
      sourceName: "Generalitat de Catalunya · Equipaments de Catalunya", sourceUrl: catalunyaUrl, sourceRecordId: p.idequipament,
      verificationMethod: "official_dataset", retrievedAt: catalunya.retrievedAt, sourcePriority: 2, bilingual: true };
    try { validateLocation(point); rows.push(point); } catch { continue; }
    const address = { ...point, postalCode: String(p.cpostal).padStart(5, "0") };
    for (const record of registryRows.filter(record => record.universityCode === university.ide_mec && sameNumberedAddress(record, address))) {
      // Different current/translated names may share an official street address.
      // Verify that identity and address against the labelled RUCT page too.
      const detail = await archive(record.sourceUrl, `ruct-centro-${record.centerCode}.html`, directory);
      if (!detailConfirmsRecord(new TextDecoder("iso-8859-15").decode(detail.bytes), record)) continue;
      rows.push({ ...point, center: record.center, officialCode: record.centerCode, bilingual: false,
        sourceName: point.sourceName + " · Dirección contrastada con RUCT", sourceRecordId: `${p.idequipament}:${record.centerCode}`, sourcePriority: 0.5 });
    }
  }
  const unexUrl = "https://opendata.unex.es/getData?dataset=ou:Centro&format=geojson&geojson=Point";
  const unex = await archive(unexUrl, "unex-centros.geojson", directory);
  for (const feature of JSON.parse(unex.bytes.toString("utf8")).features ?? []) {
    const p = feature.properties;
    if (feature.geometry?.type !== "Point" || p.schema_address_addressCountry !== "ES") continue;
    const [longitude, latitude] = feature.geometry.coordinates;
    const province = p.schema_address_postalCode?.startsWith("06") ? "Badajoz" : p.schema_address_postalCode?.startsWith("10") ? "Cáceres" : null;
    if (!province) continue;
    try { rows.push(validateLocation({ university: "Universidad de Extremadura", center: p.foaf_name, province, latitude, longitude,
      precision: "faculty", locationName: p.foaf_name, address: p.schema_address_streetAddress, municipality: p.schema_address_addressLocality,
      sourceName: "Universidad de Extremadura · Datos abiertos de centros", sourceUrl: unexUrl, sourceRecordId: p.uri,
      verificationMethod: "official_dataset", retrievedAt: unex.retrievedAt, sourcePriority: 1 })); } catch { /* Invalid source coordinates. */ }
  }
  const unicanUrl = "https://datos.unican.es/gobierno/92/listado-de-centros.csv";
  const unican = await archive(unicanUrl, "unican-centros.csv", directory);
  for (const p of parseCsv(unican.bytes.toString("utf8"))) {
    if (!p.lat?.trim() || !p.long?.trim()) continue;
    try { rows.push(validateLocation({ university: "Universidad de Cantabria", center: p.name, officialCode: p.identifier, province: "Cantabria",
      latitude: Number(p.lat), longitude: Number(p.long), precision: "faculty", locationName: p.name, address: p["street-address"], municipality: p.locality,
      sourceName: "Universidad de Cantabria · Listado de centros", sourceUrl: unicanUrl, sourceRecordId: p.identifier,
      verificationMethod: "official_dataset", retrievedAt: unican.retrievedAt, sourcePriority: 1 })); } catch { /* Invalid source coordinates. */ }
  }
  const sourceUrl = "https://www.juntadeandalucia.es/institutodeestadisticaycartografia/dega/sites/default/files/datos/094-dera-12-servicios-gpkg.zip";
  const downloaded = await archive(sourceUrl, "andalucia-servicios.zip", directory);
  const files = unzipSync(downloaded.bytes);
  const data = Object.entries(files).find(([name]) => name.endsWith(".gpkg"))?.[1];
  if (!data) throw new Error("No hay GeoPackage en la fuente DERA.");
  const file = new URL("andalucia-servicios-cache.gpkg", directory);
  await writeFile(file, data);
  const database = new DatabaseSync(file, { readOnly: true });
  try {
    for (const row of database.prepare("SELECT * FROM T12_07_Facultad").all()) {
      if (!row.univers || !row.nombre || !row.Shape) continue;
      const [center, affiliation] = row.nombre.split(/\s+[–—]\s+/);
      if (affiliation && !nameKey(affiliation).startsWith(nameKey(row.univers))) continue;
      gpkgPoints(row.Shape).forEach(([longitude, latitude], index) => {
        const result = { university: row.univers, center, province: row.provincia, latitude, longitude,
          precision: "faculty", locationName: center, address: row.direccion, municipality: row.municipio,
          sourceName: "Instituto de Estadística y Cartografía de Andalucía · DERA", sourceUrl,
          sourceRecordId: `T12_07_Facultad:${row.id_dera}:${index}`, verificationMethod: "official_dataset", retrievedAt: downloaded.retrievedAt, sourcePriority: 2 };
        try { rows.push(validateLocation(result)); } catch { /* Missing/invalid coordinates remain unresolved. */ }
      });
    }
  } finally { database.close(); }
  const asturiasUrl = "https://sig.asturias.es/servicios/rest/services/Visor/Educacion/MapServer/2/query?where=1%3D1&outFields=*&outSR=4326&f=geojson";
  const asturias = await archive(asturiasUrl, "asturias-centros.geojson", directory);
  const body = JSON.parse(asturias.bytes.toString("utf8"));
  if (!Array.isArray(body.features) || body.exceededTransferLimit) throw new Error("Respuesta de Asturias incompleta.");
  for (const feature of body.features) {
    if (feature.geometry?.type !== "Point") continue;
    const [longitude, latitude] = feature.geometry.coordinates;
    const p = feature.properties;
    const result = { university: "Universidad de Oviedo", center: p.nombre, province: "Asturias", latitude, longitude,
      precision: "faculty", locationName: p.nombre, address: p.direccion, municipality: p.concejo,
      sourceName: "Principado de Asturias · Centros Universitarios", sourceUrl: asturiasUrl,
      sourceRecordId: String(p.objectid), verificationMethod: "official_dataset", retrievedAt: asturias.retrievedAt, sourcePriority: 2 };
    try { rows.push(validateLocation(result)); } catch { /* Reported as unresolved, never invented. */ }
  }
  const zaragozaUrl = "https://www.zaragoza.es/sede/servicio/equipamiento/basic/universitaria.json?srsname=wgs84&rows=100";
  const zaragoza = await archive(zaragozaUrl, "zaragoza-centros.json", directory);
  const z = JSON.parse(zaragoza.bytes.toString("utf8"));
  if (!Array.isArray(z.result) || z.totalCount > z.result.length) throw new Error("Respuesta de Zaragoza incompleta.");
  for (const p of z.result) {
    // Affiliation must be explicit in the institutional web domain.
    let domain;
    try { domain = new URL(p.url).hostname; } catch { continue; }
    if (!(domain === "unizar.es" || domain.endsWith(".unizar.es")) || p.geometry?.type !== "Point") continue;
    const [longitude, latitude] = p.geometry.coordinates;
    const result = { university: "Universidad de Zaragoza", center: p.title, province: "Zaragoza", latitude, longitude,
      precision: "faculty", locationName: p.title, address: p.streetAddress, municipality: "Zaragoza",
      sourceName: "Ayuntamiento de Zaragoza · Educación Universitaria", sourceUrl: zaragozaUrl,
      sourceRecordId: p.id, verificationMethod: "official_dataset", retrievedAt: zaragoza.retrievedAt, sourcePriority: 2 };
    try { rows.push(validateLocation(result)); } catch { /* Unresolved. */ }
  }
  const madridUrl = "https://datos.madrid.es/egob/catalogo/203166-0-universidades-educacion.json";
  const madrid = await archive(madridUrl, "madrid-centros.json", directory);
  const m = JSON.parse(madrid.bytes.toString("utf8"));
  if (!Array.isArray(m["@graph"])) throw new Error("Respuesta de Madrid no válida.");
  for (const p of m["@graph"]) {
    // This source explicitly prefixes some centres with their university.
    // Entries without that affiliation are not guessed by faculty name alone.
    const split = p.title?.match(/^(Universidad[^.]+)\.\s+(.+)$/);
    if (!split || !p.location) continue;
    const result = { university: split[1], center: split[2], province: "Madrid", latitude: p.location.latitude, longitude: p.location.longitude,
      precision: "faculty", locationName: p.title, address: p.address?.["street-address"], municipality: "Madrid",
      sourceName: "Ayuntamiento de Madrid · Universidades y centros universitarios", sourceUrl: madridUrl,
      sourceRecordId: p.id, verificationMethod: "official_dataset", retrievedAt: madrid.retrievedAt, sourcePriority: 2 };
    try { rows.push(validateLocation(result)); } catch { /* Unresolved. */ }
  }
  const { additionalLocations } = await import("./degree-location-additional-sources.mjs");
  rows.push(...await additionalLocations(archive, directory));
  return rows;
}
