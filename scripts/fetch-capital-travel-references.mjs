import { readFile, writeFile, mkdir } from "node:fs/promises";
// Province / capital municipality INE codes. Fetch settlement reference points,
// never the geographic centroid of the province or municipality.
const capitals = [
  ["01059","Vitoria-Gasteiz"],["02003","Albacete"],["03014","Alicante"],["04013","Almería"],
  ["05019","Ávila"],["06015","Badajoz"],["07040","Palma"],["08019","Barcelona"],
  ["09059","Burgos"],["10037","Cáceres"],["11012","Cádiz"],["12040","Castelló de la Plana"],
  ["13034","Ciudad Real"],["14021","Córdoba"],["15030","A Coruña"],["16078","Cuenca"],
  ["17079","Girona"],["18087","Granada"],["19130","Guadalajara"],["20069","Donostia"],
  ["21041","Huelva"],["22125","Huesca"],["23050","Jaén"],["24089","León"],
  ["25120","Lleida"],["26089","Logroño"],["27028","Lugo"],["28079","Madrid"],
  ["29067","Málaga"],["30030","Murcia"],["31201","Pamplona"],["32054","Ourense"],
  ["33044","Oviedo"],["34120","Palencia"],["35016","Las Palmas de Gran Canaria"],["36038","Pontevedra"],
  ["37274","Salamanca"],["38038","Santa Cruz de Tenerife"],["39075","Santander"],["40194","Segovia"],
  ["41091","Sevilla"],["42173","Soria"],["43148","Tarragona"],["44216","Teruel"],
  ["45168","Toledo"],["46250","Valencia"],["47186","Valladolid"],["48020","Bilbao"],
  ["49275","Zamora"],["50297","Zaragoza"],["51001","Ceuta"],["52001","Melilla"],
];
const destination = new URL("../data/synthetic/capital-travel-references-v1.json", import.meta.url);
await mkdir(new URL("../data/synthetic/", import.meta.url), { recursive: true });
let previous;
try { previous = JSON.parse(await readFile(destination, "utf8")); } catch (error) { if (error.code !== "ENOENT") throw error; }
const dataset = previous ?? {
  version: "capital-travel-v1", referenceYear: 2026,
  capitalIdentitySource: "https://www.ign.es/resources/ane/Informacion_Geografica_Destacada/IGN_INFOGEO_PROVINCIAS.html",
  coordinateSource: "CartoCiudad (IGN), punto de referencia de la población, no dirección exacta ni centroide provincial",
  airportSource: "https://www.aena.es/es/pasajeros/nuestros-aeropuertos.html",
  capitals: [],
};
const provinces = JSON.parse(await readFile(new URL("../data/synthetic/province-living-costs-2026-v1.json", import.meta.url), "utf8")).provinces;
let lastRequest = 0;
async function get(url) {
  await new Promise(resolve => setTimeout(resolve, Math.max(0, 1000 - (Date.now() - lastRequest))));
  lastRequest = Date.now();
  const response = await fetch(url, { signal: AbortSignal.timeout(20000), headers: { "User-Agent": "AAAhoraQue-CapitalReferences/1.0" } });
  if (!response.ok) throw Error(`CartoCiudad HTTP ${response.status}`);
  return response.json();
}
for (const [municipalityCode, query] of capitals) {
  if (dataset.capitals.some(c => c.municipalityCode === municipalityCode)) continue;
  const candidatesUrl = "https://www.cartociudad.es/geocoder/api/geocoder/candidates?q=" + encodeURIComponent(query) + "&limit=33";
  const candidates = await get(candidatesUrl);
  const normalize = value => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  let exact = candidates.filter(c => c.muniCode === municipalityCode && c.type.toLowerCase() === "poblacion" && c.poblacion.split("/").some(name => normalize(name) === normalize(query)));
  if (!exact.length) exact = candidates.filter(c => c.muniCode === municipalityCode && c.type === "ngbe" && c.address.startsWith(query + " (Entidad singular)"));
  if (exact.length !== 1) throw Error(`Capital ambigua ${municipalityCode}: ${JSON.stringify(exact.map(c => ({ id: c.id, name: c.poblacion })))}`);
  const sourceUrl = `https://www.cartociudad.es/geocoder/api/geocoder/find?id=${exact[0].id}&type=${exact[0].type}`;
  const detail = await get(sourceUrl);
  if (detail.muniCode !== municipalityCode || !Number.isFinite(detail.lat) || !Number.isFinite(detail.lng) || detail.lat === 0 || detail.lng === 0) throw Error(`Coordenadas inválidas ${municipalityCode}`);
  const provinceCode = municipalityCode.slice(0, 2);
  dataset.capitals.push({ provinceCode, provinceName: provinces.find(p => p.provinceCode === provinceCode).provinceName,
    municipalityCode, capitalName: detail.poblacion || query, latitude: detail.lat, longitude: detail.lng,
    landmass: ({ "07": "mallorca", "35": "gran_canaria", "38": "tenerife", "51": "ceuta", "52": "melilla" })[provinceCode] ?? "peninsula",
    sourceUrl, sourceRecordId: detail.id, retrievedAt: new Date().toISOString() });
  dataset.capitals.sort((a,b) => a.provinceCode.localeCompare(b.provinceCode));
  await writeFile(destination, JSON.stringify(dataset, null, 2) + "\n");
  console.log(JSON.stringify({ capitals: dataset.capitals.length, provinceCode, capital: detail.poblacion }));
}
