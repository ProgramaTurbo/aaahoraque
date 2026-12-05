import { readFile } from "node:fs/promises";
import { decodeHtml, parseRegistryExport, detailConfirmsRecord, municipalityKeys } from "./degree-location-registry.mjs";
import { validateLocation, academicNameKey, provinceKeys } from "./degree-center-locations.mjs";

export const madridUniversityUrl = "https://services1.arcgis.com/nCKYwcSONQTkPA4K/ArcGIS/rest/services/Centros_educativos_de_la_Comunidad_de_Madrid_WFL1/FeatureServer/2/query?where=1%3D1&outFields=*&outSR=4326&f=geojson";
export const vigoUniversityUrl = "https://datos.vigo.org/data/educacion/centros-uvigo.geojson";
export const uscUniversityUrl = "https://museovirtual.usc.gal/es/localizacion";
export const euskadiUniversityUrl = "https://www.geo.euskadi.eus/geoeuskadi/rest/services/DGSGIS/WMS_DGSGIS/MapServer/73/query?where=1%3D1&outFields=*&outSR=4326&f=geojson";

export function euskadiRegistryCandidates(feature, records) {
  if (feature.geometry?.type !== "Point" || !feature.properties?.DENOM_C) return [];
  const found = records.filter(record => academicNameKey(record.center) === academicNameKey(feature.properties.DENOM_C));
  // Municipality/province are checked independently by IGN before publication.
  return found;
}
async function euskadiLocations(archive, directory) {
  const source = await archive(euskadiUniversityUrl, "euskadi-centros.geojson", directory);
  const body = JSON.parse(source.bytes.toString("utf8"));
  if (!Array.isArray(body.features) || body.exceededTransferLimit) throw new Error("Directorio GeoEuskadi incompleto.");
  const registry = parseRegistryExport(new TextDecoder("iso-8859-15").decode(await readFile(new URL("ruct-centros.csv", directory))));
  const rows = [];
  for (const feature of body.features) {
    let candidates = euskadiRegistryCandidates(feature, registry);
    if (!candidates.length) continue;
    const [longitude, latitude] = feature.geometry.coordinates;
    if (!Number.isFinite(longitude) || !Number.isFinite(latitude)) continue;
    const geoUrl = `https://www.cartociudad.es/geocoder/api/geocoder/reverseGeocode?lon=${longitude}&lat=${latitude}`;
    await new Promise(resolve => setTimeout(resolve, 1000));
    const geo = await archive(geoUrl, `euskadi-municipio-${feature.id}.json`, directory);
    const point = JSON.parse(geo.bytes.toString("utf8"));
    if (point.countryCode !== "011") continue;
    candidates = candidates.filter(record => provinceKeys(record.province).some(key => provinceKeys(point.province).includes(key))
      && municipalityKeys(record.municipality).some(key => municipalityKeys(point.muni).includes(key)));
    const unique = [...new Map(candidates.map(record => [record.centerCode, record])).values()];
    if (unique.length !== 1) continue;
    const record = unique[0];
    const detail = await archive(record.sourceUrl, `ruct-centro-${record.centerCode}.html`, directory);
    if (!detailConfirmsRecord(new TextDecoder("iso-8859-15").decode(detail.bytes), record)) continue;
    rows.push(validateLocation({ university: record.university, center: record.center, officialCode: record.centerCode,
      province: record.province, municipality: record.municipality, latitude, longitude, precision: "faculty",
      locationName: feature.properties.DENOM_C, sourceName: "GeoEuskadi · Directorio de actividades (universidades); identidad RUCT y municipio IGN contrastados",
      sourceUrl: euskadiUniversityUrl, sourceRecordId: `${feature.id}:${record.centerCode}`, verificationMethod: "official_dataset", retrievedAt: source.retrievedAt, sourcePriority: 2 }));
  }
  return rows;
}

export function madridUniversityRows(body, retrievedAt) {
  if (!Array.isArray(body.features) || body.exceededTransferLimit) throw new Error("Directorio de Madrid incompleto.");
  return body.features.flatMap(f => {
    const p = f.properties;
    if (f.geometry?.type !== "Point" || !p.NUNIV || !p.ETIQUETA || !p.MUNICIPIO) return [];
    const [longitude, latitude] = f.geometry.coordinates;
    // Nomecalles appends the university acronym to UDIMA faculty labels;
    // affiliation is already explicit in NUNIV, and no campus name is removed.
    const center = p.NUNIV === "Universidad a Distancia de Madrid" ? p.ETIQUETA.replace(/\.\s*UDIMA$/, "").trim() : p.ETIQUETA;
    try { return [validateLocation({ university: p.NUNIV, center, province: "Madrid", latitude, longitude,
      precision: "faculty", locationName: p.ETIQUETA, address: p.DIRECCION, municipality: p.MUNICIPIO,
      sourceName: "Instituto de Estadística de la Comunidad de Madrid · Nomecalles (redistribución Esri España)",
      sourceUrl: madridUniversityUrl, sourceRecordId: String(p.OBJECTID), verificationMethod: "official_dataset", retrievedAt, sourcePriority: 3, controlledTerminology: true })]; } catch { return []; }
  });
}
export function vigoUniversityRows(body, retrievedAt) {
  if (!Array.isArray(body.features)) throw new Error("Directorio de Vigo inválido.");
  return body.features.flatMap(f => {
    const p = f.properties;
    let domain;
    try { domain = new URL(p.web).hostname; } catch { return []; }
    if (f.geometry?.type !== "Point" || !(domain === "uvigo.es" || domain.endsWith(".uvigo.es") || domain === "uvigo.gal" || domain.endsWith(".uvigo.gal"))) return [];
    const [longitude, latitude] = f.geometry.coordinates;
    try { return [validateLocation({ university: "Universidad de Vigo", center: p.nombre, province: "Pontevedra", latitude, longitude,
      precision: "faculty", locationName: p.nombre, address: [p.calle, p.numero || "s/n"].join(" "), municipality: "Vigo",
      sourceName: "Concello de Vigo · Centros da Universidade de Vigo", sourceUrl: vigoUniversityUrl,
      sourceRecordId: String(p.id), verificationMethod: "official_dataset", retrievedAt, sourcePriority: 2, bilingual: true })]; } catch { return []; }
  });
}
export function uscUniversityRows(html, retrievedAt) {
  const rows = [];
  // The publisher explicitly separates the Santiago and Lugo campus groups.
  const lugoStart = html.indexOf("Campus Lugo");
  const lugoEnd = html.indexOf("view-id-locations", lugoStart);
  if (lugoStart < 0 || lugoEnd < 0) throw new Error("La estructura de localizaciones USC ha cambiado.");
  const aliases = { "Facultad de CC de la Educación": "Facultad de Ciencias de la Educación", "Facultad de Económicas y Empresariales": "Facultad de Ciencias Económicas y Empresariales", "Facultad de CC Políticas y Sociales": "Facultad de Ciencias Políticas y Sociales", "Facultade de Derecho": "Facultad de Derecho" };
  for (const match of html.matchAll(/class="work-location"[^>]*data-latitude="([^"]*)" data-longitude="([^"]*)">\s*<a href="([^"]+)">([^<]+)<\/a>/g)) {
    const center = decodeHtml(match[4]).replace(/:\s*\d+$/, "");
    if (!/^(Facultad|Facultade|Escuela)/.test(center) || !match[1] || !match[2]) continue;
    const inLugo = match.index > lugoStart && match.index < lugoEnd;
    const point = { university: "Universidad de Santiago de Compostela", center: aliases[center] ?? center,
      province: inLugo ? "Lugo" : "A Coruña", latitude: Number(match[1]), longitude: Number(match[2]),
      precision: "faculty", locationName: center, municipality: inLugo ? "Lugo" : "Santiago de Compostela",
      sourceName: "Universidade de Santiago de Compostela · Museo Virtual, localizaciones", sourceUrl: match[3].split("#")[0],
      verificationMethod: "official_dataset", retrievedAt, sourcePriority: 2 };
    rows.push(validateLocation(point));
  }
  return rows;
}

export async function additionalLocations(archive, directory) {
  const madrid = await archive(madridUniversityUrl, "madrid-comunidad-centros.geojson", directory);
  const vigo = await archive(vigoUniversityUrl, "vigo-centros.geojson", directory);
  const usc = await archive(uscUniversityUrl, "usc-localizaciones.html", directory);
  const euskadi = await euskadiLocations(archive, directory);
  return [...madridUniversityRows(JSON.parse(madrid.bytes.toString("utf8")), madrid.retrievedAt),
    ...vigoUniversityRows(JSON.parse(vigo.bytes.toString("utf8")), vigo.retrievedAt),
    ...uscUniversityRows(usc.bytes.toString("utf8"), usc.retrievedAt), ...euskadi];
}
