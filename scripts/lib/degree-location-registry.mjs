import { nameKey, academicNameKey, provinceKeys, parseCsv, universityIdentityKey } from "./degree-center-locations.mjs";

export const registryUrl = "https://www.educacion.gob.es/ruct/listacentros?actual=centros&consulta=1&codigoUniversidad=&6578706f7274=1&d-443487-e=1";
export const universityKey = universityIdentityKey;
// xx071 is reserved for official correspondence, not a geographic delivery
// zone. Keep exact town/province and identity or numbered street checks.
export const isOfficialCorrespondencePostcode = value => /^\d{2}071$/.test(value ?? "");
const samePostcode = (registered, geographic) => registered === geographic
  || isOfficialCorrespondencePostcode(registered) && /^\d{5}$/.test(geographic ?? "") && registered.slice(0, 2) === geographic.slice(0, 2);
const municipalityAliases = { "castellon de la plana": "castello de la plana", alicante: "alacant", valencia: "valencia", lerida: "lleida", gerona: "girona", orense: "ourense", "la coruna": "a coruna" };
export const municipalityKeys = value => String(value ?? "").split("/").map(part => {
  const reordered = part.trim().replace(/^(.+),\s*(El|La|Los|Las|L')$/i, "$2 $1");
  const key = nameKey(reordered);
  return municipalityAliases[key] ?? key;
}).filter(Boolean);
const sameMunicipality = (a, b, province) => {
  // Campanillas is a Málaga district, although some RUCT records put it in
  // the municipality field. Scope the equivalence to its documented province.
  const normalize = value => municipalityKeys(value).map(key => provinceKeys(province).includes("malaga") && key === "campanillas" ? "malaga" : key);
  return normalize(a).some(key => normalize(b).includes(key));
};
export function parseRegistryExport(text) {
  // Displaytag exports the RUCT bean without headings. Fail closed on changes
  // and validate each accepted match again against the labelled detail page.
  const count = text.slice(0, text.indexOf("\n")).split(",").length;
  if (count !== 60) throw new Error("El formato del RUCT ha cambiado; requiere revisión.");
  const rows = parseCsv(Array.from({ length: count }, (_, index) => "c" + index).join(",") + "\n" + text);
  return rows.flatMap(row => /^\d{3}$/.test(row.c40) && /^\d{8}$/.test(row.c56) && row.c34 && row.c45 ? [{
    university: row.c45, universityCode: row.c40, center: row.c34, centerCode: row.c56,
    address: row.c37, postalCode: row.c22, municipality: row.c52, province: row.c54,
    sourceUrl: `https://www.educacion.gob.es/ruct/centro.action?codigoUniversidad=${row.c40}&codigoCentro=${row.c56}&actual=centros`,
  }] : []);
}
export function registryForCenter(center, records) {
  const campus = center.center.match(/^(.*?)\.\s*Campus de (.+)$/i);
  const candidates = records.filter(record => universityKey(record.university) === universityKey(center.university)
    && (nameKey(record.center) === nameKey(center.center) || campus && nameKey(record.center) === nameKey(campus[1]) && sameMunicipality(record.municipality, campus[2], record.province))
    && provinceKeys(record.province).some(key => provinceKeys(center.province).includes(key)));
  const unique = [...new Map(candidates.map(record => [record.centerCode, record])).values()];
  return unique.length === 1 ? unique[0] : null;
}
const roadTypes = { calle: "calle", carrer: "calle", rua: "calle", c: "calle", avenida: "avenida", av: "avenida", avda: "avenida", avinguda: "avenida", paseo: "paseo", passeig: "paseo", pg: "paseo", plaza: "plaza", placa: "plaza", pza: "plaza", pl: "plaza", camino: "camino", cami: "camino", via: "via", barrio: "barrio" };
Object.assign(roadTypes, { ronda: "ronda", glorieta: "glorieta", travesia: "travesia", travessera: "travesia", praza: "plaza", plazuela: "plazuela", pasaje: "pasaje", passatge: "pasaje", bulevar: "bulevar", bulevard: "bulevar", carretera: "carretera", ctra: "carretera" });
export function roadKey(value, untyped = false) {
  const key = nameKey(value);
  const [type, ...words] = key.split(" ");
  if (!roadTypes[type] && !untyped) return null;
  const name = roadTypes[type] ? words : [type, ...words];
  return [roadTypes[type] ?? "?", ...name.filter(word => !["de", "del", "la", "las", "los", "el", "dels", "les"].includes(word))].join(" ");
}
export function registryAddress(record) {
  if (!/^\d{5}$/.test(record.postalCode) || !record.municipality || !record.address) return null;
  // Only an explicit single house number. Ranges, floor numbers,
  // generic campuses and kilometre roads need individual review.
  const cleaned = record.address.trim().replace(/[,;]\s*$/, "").replace(/^(?:Campus|Edificio)[^.]+\.\s*/i, "")
    .replace(/(\d+[a-z]?)\.\s*(?:Edificio|Campus)\b.*$/i, "$1")
    .replace(/(\d+[a-z]?)\s+Urbanizaci[oó]n\b.*$/i, "$1")
    .replace(/\s+(?:n[uú]mero|n[úu]m\.?|n[º°o]\.?)\s*(?=\d+[a-z]?\.?$)/i, " ");
  if (/\bkm\b/i.test(cleaned)) return null;
  const match = cleaned.match(/^(.*?)(?:,\s*|\s+)(\d+)([a-z]?)\.?$/i);
  if (!match || /\d\s*[-–]\s*$/.test(match[1]) || /\b(planta|piso|puerta|campus|edificio)\b/i.test(nameKey(match[1])) || Number(match[2]) < 1) return null;
  const road = roadKey(match[1], true);
  if (!road) return null;
  return { road, number: Number(match[2]), extension: match[3].toUpperCase(), query: `${match[1]} ${match[2]}${match[3]}, ${record.municipality}` };
}
export function exactRegistryPortal(record, candidates) {
  const address = registryAddress(record);
  if (!address) return null;
  const matches = candidates.filter(p => {
    if (p.type !== "portal" || p.noNumber || !samePostcode(record.postalCode, p.postalCode) || p.countryCode !== "011"
      || Number(p.portalNumber) !== address.number || String(p.extension ?? "").toUpperCase() !== address.extension
      || !Number.isFinite(p.lat) || !Number.isFinite(p.lng)) return false;
    if (!provinceKeys(p.province).some(key => provinceKeys(record.province).includes(key))) return false;
    if (!sameMunicipality(p.muni, record.municipality, record.province)) return false;
    const street = p.address?.split(",")[0].replace(/\s+\d+\s*[a-z]?$/i, "");
    const candidateRoad = street && roadKey(street);
    return candidateRoad && (candidateRoad === address.road || address.road.startsWith("? ") && candidateRoad.split(" ").slice(1).join(" ") === address.road.slice(2));
  });
  const unique = [...new Map(matches.map(p => [`${p.lat.toFixed(7)},${p.lng.toFixed(7)}`, p])).values()];
  return unique.length === 1 ? unique[0] : null;
}
export function sameNumberedAddress(first, second) {
  const a = registryAddress(first), b = registryAddress(second);
  return Boolean(a && b && a.number === b.number && a.extension === b.extension
    && first.postalCode === second.postalCode && sameMunicipality(first.municipality, second.municipality, first.province)
    && provinceKeys(first.province).some(key => provinceKeys(second.province).includes(key))
    && (a.road === b.road || a.road.startsWith("? ") && a.road.slice(2) === b.road.split(" ").slice(1).join(" ")
      || b.road.startsWith("? ") && b.road.slice(2) === a.road.split(" ").slice(1).join(" ")));
}
/** Official named university buildings, independently linked to a unique RUCT identity. */
function facultyIdentityKeys(record) {
  const names = [record.center];
  const normalized = nameKey(record.center);
  for (const municipality of municipalityKeys(record.municipality)) {
    for (const suffix of [` de ${municipality}`, ` campus de ${municipality}`]) {
      if (normalized.endsWith(suffix)) names.push(normalized.slice(0, -suffix.length));
    }
  }
  return names.map(academicNameKey);
}
const campusKey = value => academicNameKey(value).replace(/^campus(?: universitario)?\s*/, "").trim();
export function registryCampus(record) {
  const mentions = [...String(record.address ?? "").matchAll(/\bcampus\b[^.,;]*/gi)].map(match => match[0].trim());
  if (mentions.length !== 1) return null;
  const name = mentions[0];
  if (!campusKey(name) || /\b(calle|avenida|carretera|edificio|aulario|kilometro)\b|\d|\bs\s*\/\s*n\b/i.test(nameKey(name))) return null;
  return name;
}
export function exactRegistryCampus(record, candidates) {
  const campus = registryCampus(record);
  if (!campus) return null;
  const matches = candidates.filter(p => p.type === "toponimo" && p.tip_via === "Campus universitario"
    && p.countryCode === "011" && Number.isFinite(p.lat) && Number.isFinite(p.lng)
    && sameMunicipality(p.muni, record.municipality, record.province)
    && provinceKeys(p.province).some(key => provinceKeys(record.province).includes(key))
    && campusKey(p.address?.slice(0, p.address.lastIndexOf(","))) === campusKey(campus));
  const unique = [...new Map(matches.map(p => [`${p.lat.toFixed(7)},${p.lng.toFixed(7)}`, p])).values()];
  return unique.length === 1 ? unique[0] : null;
}
export function exactRegistryToponym(record, candidates, records) {
  if (!record.municipality || !record.center) return null;
  // An identical faculty name in another university in the same town is not a
  // sufficient affiliation, even when the geocoder happens to return one point.
  if (records.some(other => other.universityCode !== record.universityCode
    && facultyIdentityKeys(other).some(key => facultyIdentityKeys(record).includes(key))
    && sameMunicipality(other.municipality, record.municipality, record.province))) return null;
  const matches = candidates.filter(p => p.type === "toponimo"
    && p.tip_via === "Centro docente universitario" && p.countryCode === "011"
    && Number.isFinite(p.lat) && Number.isFinite(p.lng)
    && sameMunicipality(p.muni, record.municipality, record.province)
    && provinceKeys(p.province).some(key => provinceKeys(record.province).includes(key))
    && (!/^\d{5}$/.test(record.postalCode) || samePostcode(record.postalCode, p.postalCode))
    && facultyIdentityKeys(record).includes(academicNameKey(p.address?.slice(0, p.address.lastIndexOf(",")))));
  const unique = [...new Map(matches.map(p => [`${p.lat.toFixed(7)},${p.lng.toFixed(7)}`, p])).values()];
  return unique.length === 1 ? unique[0] : null;
}
export function decodeHtml(value) {
  const entities = { amp: "&", quot: '"', apos: "'", lt: "<", gt: ">", nbsp: " ", aacute: "á", eacute: "é", iacute: "í", oacute: "ó", uacute: "ú", ntilde: "ñ", uuml: "ü", ccedil: "ç", agrave: "à", egrave: "è", ograve: "ò", middot: "·" };
  return value.replace(/&#(x[0-9a-f]+|\d+);/gi, (_, code) => String.fromCodePoint(code[0].toLowerCase() === "x" ? parseInt(code.slice(1), 16) : Number(code)))
    .replace(/&([a-z]+);/gi, (whole, entity) => entities[entity.toLowerCase()] ?? whole).replace(/<[^>]*>/g, "").trim();
}
export function detailConfirmsRecord(html, record) {
  const label = id => {
    const block = html.match(new RegExp(`<label\\s+for="${id}">([\\s\\S]*?)<\\/label>`))?.[1] ?? "";
    const spans = [...block.matchAll(/<span[^>]*>([\s\S]*?)<\/span>/g)];
    return decodeHtml(spans.at(-1)?.[1] ?? "");
  };
  const university = decodeHtml(html.match(/<h2>([\s\S]*?)<\/h2>/)?.[1] ?? "");
  const center = decodeHtml(html.match(/<h3>([\s\S]*?)<\/h3>/)?.[1] ?? "");
  return universityKey(university) === universityKey(record.university) && nameKey(center) === nameKey(record.center)
    && label("codigoCentro") === record.centerCode && label("post_id") === (record.postalCode ?? "")
    && nameKey(label("domicilio")) === nameKey(record.address) && sameMunicipality(label("dmunic"), record.municipality, record.province)
    && provinceKeys(label("dprov")).some(key => provinceKeys(record.province).includes(key));
}
