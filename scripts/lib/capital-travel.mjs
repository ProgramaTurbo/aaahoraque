export const parameters = Object.freeze({ earthRadiusKm: 6371, roadFactor: 1.25, carKmh: 85,
  carUrbanMinutes: 20, restEveryDrivingMinutes: 120, restMinutes: 15,
  railFactor: 1.2, trainKmh: 120, stationMinutes: 40, trainTransferThresholdKm: 300, trainTransferMinutes: 30,
  planeKmh: 650, flightOverheadMinutes: 30, airportTransferMinutes: 45,
  securityMinutes: 90, arrivalMinutes: 30, airConnectionMinutes: 90, roundingMinutes: 5 });
// Small, explicit reference-airport set. Reference coordinates are those of
// the associated capital, NOT surveyed airport positions. No service is asserted.
export const hubs = Object.freeze({ "03": "ALC", "07": "PMI", "08": "BCN", "15": "LCG", "28": "MAD",
  "29": "AGP", "33": "OVD", "35": "LPA", "38": "TFN", "39": "SDR", "41": "SVQ", "46": "VLC", "48": "BIO", "50": "ZAZ", "52": "MLN" });
export function distanceKm(a, b) {
  const rad = n => n * Math.PI / 180;
  const h = Math.sin(rad(b.latitude - a.latitude) / 2) ** 2 + Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(rad(b.longitude - a.longitude) / 2) ** 2;
  return 2 * parameters.earthRadiusKm * Math.asin(Math.sqrt(Math.min(1, Math.max(0, h))));
}
const rounded = n => Math.max(5, Math.round(n / parameters.roundingMinutes) * parameters.roundingMinutes);
export function validateReferences(data) {
  if (data.version !== "capital-travel-v1" || data.referenceYear !== 2026 || data.capitals.length !== 52) throw Error("Versión o cobertura de capitales inválida");
  const codes = new Set();
  for (const c of data.capitals) {
    if (!/^(0[1-9]|[1-4][0-9]|5[0-2])$/.test(c.provinceCode) || codes.has(c.provinceCode) || !/^\d{5}$/.test(c.municipalityCode) || !c.municipalityCode.startsWith(c.provinceCode)) throw Error("Código de capital inválido o duplicado");
    if (!c.capitalName || !c.provinceName || !Number.isFinite(c.latitude) || c.latitude < 27 || c.latitude > 44 || !Number.isFinite(c.longitude) || c.longitude < -19 || c.longitude > 5 || !["peninsula", "mallorca", "gran_canaria", "tenerife", "ceuta", "melilla"].includes(c.landmass)) throw Error("Referencia geográfica inválida");
    if (!c.sourceUrl.startsWith("https://www.cartociudad.es/geocoder/api/geocoder/find?") || !c.sourceRecordId || !Number.isFinite(Date.parse(c.retrievedAt))) throw Error("Falta procedencia geográfica");
    codes.add(c.provinceCode);
  }
  return data;
}
export function travelModel(data) {
  return { version: data.version, data_kind: "synthetic", reference_year: data.referenceYear,
    assumptions: "SIMULACIÓN SIN VALIDACIÓN DE HORARIOS NI RUTAS. Capital a capital mediante puntos de población IGN aproximados. Tiempos totales de escenario, simétricos y redondeados a 5 min; no son duraciones observadas. Coche: distancia recta*1,25 a 85 km/h, 20 min urbanos y descansos. Tren: distancia recta*1,2 a 120 km/h, 40 min de acceso/espera y 30 min de transbordo si >300 km. Avión: acceso terrestre al aeropuerto de referencia, 45 min adicionales por terminal, seguridad 90 min y llegada 30 min; tramo hipotético a 650 km/h +30 min por vuelo, vía Madrid y 90 min de escala si ningún extremo es Madrid. Las coordenadas de las capitales asociadas aproximan los aeropuertos; no son posiciones aeroportuarias. No prueba existencia, frecuencia ni reserva de conexiones. Mar/fronteras y Ceuta por avión sin modelar: NULL. Mismo aeropuerto de referencia: avión NULL. Misma capital: cero, sin viaje.",
    parameters: { ...parameters, hubs, airRouting: "hypothetical_via_MAD", airportCoordinatePrecision: "associated_capital_reference" },
    sources: { capitalIdentity: data.capitalIdentitySource, coordinates: data.coordinateSource, airports: data.airportSource,
      timetableResearch: "https://data.renfe.com/dataset/horarios-de-alta-velocidad-larga-distancia-y-media-distancia", observedTimesImported: false } };
}
function carMinutes(km) {
  const driving = km * parameters.roadFactor / parameters.carKmh * 60;
  return driving + parameters.carUrbanMinutes + Math.floor(driving / parameters.restEveryDrivingMinutes) * parameters.restMinutes;
}
function referenceHub(c, capitals) {
  return capitals.filter(h => hubs[h.provinceCode] && h.landmass === c.landmass)
    .sort((a,b) => distanceKm(c,a) - distanceKm(c,b) || a.provinceCode.localeCompare(b.provinceCode))[0];
}
export function journey(a, b, mode, capitals) {
  if (!["car", "train", "plane"].includes(mode)) throw Error("Medio inválido");
  const rawDistance = distanceKm(a, b);
  const row = { origin_province_code: a.provinceCode, destination_province_code: b.provinceCode, mode,
    status: "simulated_unverified", duration_minutes: null, straight_line_km: rawDistance.toFixed(1), components: {} };
  if (a.provinceCode === b.provinceCode) return { ...row, status: "same_capital", duration_minutes: 0, straight_line_km: "0.0", components: { reason: "Sin desplazamiento entre capitales" } };
  if (mode !== "plane") {
    if (a.landmass !== "peninsula" || b.landmass !== "peninsula") return { ...row, status: "requires_sea_or_border", components: { reason: "Requiere mar o frontera internacional; no se modelan ferris, cruces ni trenes inexistentes" } };
    if (mode === "car") return { ...row, duration_minutes: rounded(carMinutes(rawDistance)), components: { modeledRoadKm: +(rawDistance * parameters.roadFactor).toFixed(1) } };
    const transfer = rawDistance > parameters.trainTransferThresholdKm ? parameters.trainTransferMinutes : 0;
    return { ...row, duration_minutes: rounded(rawDistance * parameters.railFactor / parameters.trainKmh * 60 + parameters.stationMinutes + transfer),
      components: { modeledRailKm: +(rawDistance * parameters.railFactor).toFixed(1), transferMinutes: transfer, reason: "Servicio y vía hipotéticos; no implica tren directo ni alta velocidad" } };
  }
  const originHub = referenceHub(a, capitals), destinationHub = referenceHub(b, capitals);
  if (!originHub || !destinationHub) return { ...row, status: "air_connection_unmodeled", components: { reason: "Sin aeropuerto de referencia modelado; Ceuta dispone de helipuerto, fuera del modo avión" } };
  const airportCodes = { originAirport: hubs[originHub.provinceCode], destinationAirport: hubs[destinationHub.provinceCode] };
  if (originHub.provinceCode === destinationHub.provinceCode) return { ...row, status: "no_air_leg", components: { ...airportCodes, reason: "Mismo aeropuerto de referencia: no se inventa un vuelo circular" } };
  const madrid = capitals.find(c => c.provinceCode === "28");
  const connection = originHub.provinceCode !== "28" && destinationHub.provinceCode !== "28";
  const airKm = connection ? distanceKm(originHub, madrid) + distanceKm(madrid, destinationHub) : distanceKm(originHub, destinationHub);
  const access = (a.provinceCode === originHub.provinceCode ? 0 : carMinutes(distanceKm(a, originHub))) +
    (b.provinceCode === destinationHub.provinceCode ? 0 : carMinutes(distanceKm(b, destinationHub))) + 2 * parameters.airportTransferMinutes;
  const total = access + parameters.securityMinutes + parameters.arrivalMinutes + airKm / parameters.planeKmh * 60 + parameters.flightOverheadMinutes * (connection ? 2 : 1) + (connection ? parameters.airConnectionMinutes : 0);
  return { ...row, duration_minutes: rounded(total), components: { ...airportCodes, connectionAirport: connection ? "MAD" : null,
    accessMinutes: +access.toFixed(1), modeledAirKm: +airKm.toFixed(1), flightLegs: connection ? 2 : 1, availabilityVerified: false } };
}
export function buildTravelRows(data) {
  validateReferences(data);
  return data.capitals.flatMap(a => data.capitals.flatMap(b => ["car", "train", "plane"].map(mode => ({ model_version: data.version, ...journey(a,b,mode,data.capitals) }))));
}
export function capitalRows(data) {
  validateReferences(data);
  return data.capitals.map(c => ({ province_code: c.provinceCode, province_name: c.provinceName, municipality_code: c.municipalityCode,
    capital_name: c.capitalName, latitude: String(c.latitude), longitude: String(c.longitude), landmass: c.landmass,
    source_url: c.sourceUrl, source_record_id: c.sourceRecordId, retrieved_at: c.retrievedAt }));
}
export async function insertTravelDataset(tx, data) {
  const capitals = capitalRows(data), model = travelModel(data), rows = buildTravelRows(data);
  await tx`INSERT INTO degree_province_capitals ${tx(capitals)} ON CONFLICT DO NOTHING`;
  // Never silently reuse a version against changed coordinates or assumptions.
  const storedCapitals = await tx`SELECT * FROM degree_province_capitals ORDER BY province_code`;
  for (const c of capitals) {
    const s = storedCapitals.find(row => row.province_code === c.province_code);
    if (!s || Object.keys(c).filter(k => k !== "retrieved_at").some(k => k === "latitude" || k === "longitude" ? Math.abs(Number(c[k]) - Number(s[k])) > 1e-8 : c[k] !== s[k])) throw Error("Capital guardada distinta: requiere revisión, no se sobrescribe");
  }
  await tx`INSERT INTO degree_travel_models ${tx({ ...model, parameters: tx.json(model.parameters), sources: tx.json(model.sources) })} ON CONFLICT DO NOTHING`;
  const [storedModel] = await tx`SELECT * FROM degree_travel_models WHERE version=${data.version}`;
  for (const key of ["data_kind", "reference_year", "assumptions"]) if (storedModel[key] !== model[key]) throw Error("Versión de modelo ya existente con otros supuestos");
  const sorted = value => value && typeof value === "object" && !Array.isArray(value) ? Object.fromEntries(Object.keys(value).sort().map(key => [key, sorted(value[key])])) : value;
  const canonical = value => JSON.stringify(sorted(value));
  for (const key of ["parameters", "sources"]) if (canonical(storedModel[key]) !== canonical(model[key])) throw Error("Versión de modelo ya existente con otros parámetros");
  let inserted = 0;
  for (let offset = 0; offset < rows.length; offset += 250) {
    const batch = rows.slice(offset, offset + 250).map(row => ({ ...row, components: tx.json(row.components) }));
    inserted += (await tx`INSERT INTO degree_capital_travel_times ${tx(batch)} ON CONFLICT DO NOTHING RETURNING mode`).length;
  }
  const [count] = await tx`SELECT count(*)::int AS n FROM degree_capital_travel_times WHERE model_version=${data.version}`;
  if (count.n !== rows.length) throw Error("Cobertura de tiempos incompleta");
  return { inserted, retained: rows.length - inserted, total: count.n };
}
