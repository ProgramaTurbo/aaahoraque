export const nameKey = (value) => String(value ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const universityAliases = {
  "universidade de a coruna": "universidad de a coruna",
  "universitat de girona": "universidad de girona",
  "universitat de les illes balears": "universidad de las illes balears",
  "universitat internacional de catalunya": "universidad internacional de catalunya",
  "universidad de vic universidad central de cataluna": "universidad de vic universidad central de catalunya",
};
export const universityIdentityKey = value => {
  const key = nameKey(value);
  return (universityAliases[key] ?? key).replace(/^universidad /, "");
};
const academicWords = { facultat: "facultad", escola: "escuela", centre: "centro", universitaria: "universitaria", universitari: "universitario", ciencies: "ciencias", ciencia: "ciencia", biociencies: "biociencias", lletres: "letras", enginyeria: "ingenieria", enginyeries: "ingenierias", dret: "derecho", infermeria: "enfermeria", educacio: "educacion", comunicacio: "comunicacion", informacio: "informacion", treball: "trabajo", socials: "sociales", politiques: "politicas", turisme: "turismo", alimentacio: "alimentacion", veterinaria: "veterinaria", formacio: "formacion", professorat: "profesorado", arts: "artes", disseny: "diseno", salut: "salud", esport: "deporte", esportives: "deportivas", matematica: "matematica", matematiques: "matematicas", fisica: "fisica", optica: "optica", optometria: "optometria", traduccio: "traduccion", interpretacio: "interpretacion", i: "y" };
/** Fixed academic terminology translations, never fuzzy matching proper names. */
Object.assign(academicWords, { facultade: "facultad", bioloxia: "biologia", filoloxia: "filologia", xuridicas: "juridicas", traballo: "trabajo", empresariais: "empresariales", enxenaria: "ingenieria", enxeneria: "ingenieria", enxeneiros: "ingenieros", telecomunicacions: "telecomunicaciones", enerxia: "energia", e: "y", do: "del", da: "de", dos: "de", das: "de" });
Object.assign(academicWords, { economiques: "economicas", empresarials: "empresariales", humanitats: "humanidades", esports: "deportes", hostaleria: "hosteleria", hoteleria: "hosteleria", noves: "nuevas", tecnologies: "tecnologias", interactives: "interactivas", biosistemes: "biosistemas", edificacio: "edificacion", camins: "caminos", canals: "canales", ports: "puertos", telecomunicacio: "telecomunicacion", docent: "docente", fundacio: "fundacion", benestar: "bienestar", relacions: "relaciones", publiques: "publicas", belles: "bellas", mitjans: "medios", audiovisuals: "audiovisuales", estudis: "estudios" });
export const academicNameKey = value => nameKey(String(value)
  .replace(/^(?:E\.\s*T\.\s*S\.|ETS)\s+/i, "Escuela Técnica Superior ")
  .replace(/^(?:E\.\s*U\.|EU)\s+(?=de\b)/i, "Escuela Universitaria ")
  .replace(/^Facultad de CC\.?\s+/i, "Facultad de Ciencias ")
  .replace(/(^|\s)d['’]/gi, "$1de ").replace(/(^|\s)l['’]/gi, "$1la ")).split(" ").map(word => academicWords[word] ?? word).filter(word => !["de", "del", "la", "las", "los", "el"].includes(word)).join(" ");
const aliases = { "la coruna": "a coruna", orense: "ourense", lerida: "lleida", gerona: "girona", vizcaya: "bizkaia", guipuzcoa: "gipuzkoa", alava: "araba", baleares: "illes balears" };
export const provinceKeys = (value) => String(value ?? "").split("/").map(part => aliases[nameKey(part)] ?? nameKey(part));
const provinces = ["Araba", "Albacete", "Alicante/Alacant", "Almería", "Ávila", "Badajoz", "Illes Balears", "Barcelona", "Burgos", "Cáceres", "Cádiz", "Castellón/Castelló", "Ciudad Real", "Córdoba", "A Coruña", "Cuenca", "Girona", "Granada", "Guadalajara", "Gipuzkoa", "Huelva", "Huesca", "Jaén", "León", "Lleida", "La Rioja", "Lugo", "Madrid", "Málaga", "Murcia", "Navarra", "Ourense", "Asturias", "Palencia", "Las Palmas", "Pontevedra", "Salamanca", "Santa Cruz de Tenerife", "Cantabria", "Segovia", "Sevilla", "Soria", "Tarragona", "Teruel", "Toledo", "Valencia/València", "Valladolid", "Bizkaia", "Zamora", "Zaragoza", "Ceuta", "Melilla"];
export function parseCsv(text) {
  const rows = []; let row = [], cell = "", quoted = false;
  text = text.replace(/^\uFEFF/, "");
  const delimiter = text.slice(0, text.indexOf("\n")).includes(";") ? ";" : ",";
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '"') { if (quoted && text[i + 1] === '"') { cell += '"'; i++; } else quoted = !quoted; }
    else if (!quoted && ch === delimiter) { row.push(cell); cell = ""; }
    else if (!quoted && (ch === "\n" || ch === "\r")) {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(cell); if (row.some(Boolean)) rows.push(row); row = []; cell = "";
    } else cell += ch;
  }
  if (quoted) throw new Error("CSV incompleto: comillas sin cerrar.");
  if (cell || row.length) { row.push(cell); rows.push(row); }
  const [header, ...data] = rows;
  if (!header || new Set(header).size !== header.length) throw new Error("Cabecera CSV no válida.");
  return data.map((values) => {
    if (values.length !== header.length) throw new Error("Fila CSV con número de columnas incorrecto.");
    return Object.fromEntries(header.map((key, index) => [key, values[index]]));
  });
}
export function validateLocation(row) {
  if (!row || !Number.isFinite(row.latitude) || !Number.isFinite(row.longitude)
    || row.latitude < 27 || row.latitude > 44.5 || row.longitude < -18.5 || row.longitude > 4.5) throw new Error("Coordenadas españolas WGS84 no válidas.");
  if (!["faculty", "campus"].includes(row.precision) || !["official_dataset", "manual_review"].includes(row.verificationMethod)) throw new Error("Indica precisión y verificación de la ubicación.");
  if (!row.locationName || !row.sourceName || !/^https?:\/\//.test(row.sourceUrl ?? "")) throw new Error("Falta la procedencia documentada de la ubicación.");
  return row;
}
export function universidataRows(rows, sourceUrl, retrievedAt) {
  return rows.flatMap(row => {
    if (row.cod_situacion_centro !== "1") return [];
    const latitude = row.latitude?.trim() ? Number(row.latitude.replace(",", ".")) : NaN;
    const longitude = row.longitude?.trim() ? Number(row.longitude.replace(",", ".")) : NaN;
    const province = provinces[Number(String(row.cod_municipio).padStart(5, "0").slice(0, 2)) - 1];
    const result = { university: row.des_universidad, center: row.des_centro, officialCode: row.cod_centro, province,
      latitude, longitude, precision: "faculty", locationName: row.des_centro, address: null, municipality: row.des_municipio,
      sourceName: `${row.des_universidad} · UniversiDATA ${row.curso_academico}`, sourceUrl,
      sourceRecordId: `${row.cod_centro}:${row.cod_municipio}:${row.cod_campus}`, verificationMethod: "official_dataset", retrievedAt, sourcePriority: 1 };
    try { validateLocation(result); return province && result.university && result.center ? [result] : []; } catch { return []; }
  });
}
export function matchCenter(center, candidates) {
  const allMatches = candidates.filter(row => universityIdentityKey(row.university) === universityIdentityKey(center.university)
    && (center.official_code && row.officialCode === center.official_code || nameKey(row.center) === nameKey(center.center)
      || (row.bilingual === true || row.controlledTerminology === true) && academicNameKey(row.center) === academicNameKey(center.center))
    && provinceKeys(row.province).some(key => provinceKeys(center.province).includes(key)));
  const priority = Math.min(...allMatches.map(row => row.sourcePriority ?? 1));
  let matches = allMatches.filter(row => (row.sourcePriority ?? 1) === priority);
  if (center.campusMunicipalityKeys?.length && matches.every(row => row.municipalityKeys?.length)) {
    matches = matches.filter(row => row.municipalityKeys.some(key => center.campusMunicipalityKeys.includes(key)));
  }
  const unique = [...new Map(matches.map(row => [`${row.latitude.toFixed(7)},${row.longitude.toFixed(7)}`, row])).values()];
  return { location: unique.length === 1 ? unique[0] : null, reason: unique.length > 1 ? "multiple_locations" : "no_documented_match", candidateCount: unique.length };
}
