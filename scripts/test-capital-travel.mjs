import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { buildTravelRows, distanceKm, journey, validateReferences } from "./lib/capital-travel.mjs";
const data = JSON.parse(await readFile(new URL("../data/synthetic/capital-travel-references-v1.json", import.meta.url), "utf8"));
const cap = code => data.capitals.find(c => c.provinceCode === code);
test("52 capitales identificadas: Oviedo, Pontevedra y capitales insulares correctas", () => {
  validateReferences(data);
  assert.equal(cap("33").municipalityCode, "33044"); assert.equal(cap("36").capitalName, "Pontevedra");
  assert.equal(cap("07").capitalName, "Palma"); assert.equal(cap("35").landmass, "gran_canaria");
  assert.equal(cap("28").municipalityCode, "28079");
});
test("Haversine: cero, simetría y escala Madrid–Barcelona", () => {
  assert.equal(distanceKm(cap("28"), cap("28")), 0);
  const d = distanceKm(cap("28"),cap("08")); assert.ok(d > 480 && d < 520);
  assert.equal(d, distanceKm(cap("08"),cap("28")));
});
test("matriz completa, finita, simétrica y ceros solo sin desplazamiento", () => {
  const rows = buildTravelRows(data), byKey = new Map(rows.map(r => [r.origin_province_code+r.destination_province_code+r.mode,r]));
  assert.equal(rows.length, 8112); assert.equal(byKey.size,8112);
  for (const r of rows) {
    const reverse = byKey.get(r.destination_province_code+r.origin_province_code+r.mode);
    assert.equal(r.duration_minutes, reverse.duration_minutes); assert.equal(r.status,reverse.status);
    if (r.origin_province_code === r.destination_province_code) assert.equal(r.duration_minutes,0);
    else if (r.status === "simulated_unverified") { assert.ok(r.duration_minutes > 0 && Number.isFinite(r.duration_minutes)); assert.equal(r.duration_minutes % 5,0); }
    else assert.equal(r.duration_minutes,null);
  }
});
test("no hay carretera/tren ficticios sobre el mar ni vuelos circulares", () => {
  for (const mode of ["car","train"]) for (const code of ["07","35","38","51","52"]) {
    assert.equal(journey(cap("28"),cap(code),mode,data.capitals).duration_minutes,null);
  }
  assert.equal(journey(cap("28"),cap("45"),"plane",data.capitals).status,"no_air_leg");
  assert.equal(journey(cap("28"),cap("51"),"plane",data.capitals).status,"air_connection_unmodeled");
});
test("tiempo aéreo total incluye terminales; escalas explícitas y sin disponibilidad afirmada", () => {
  const direct = journey(cap("28"),cap("08"),"plane",data.capitals);
  assert.ok(direct.duration_minutes >= 240 && direct.duration_minutes <= 330);
  assert.equal(direct.components.flightLegs,1); assert.equal(direct.components.availabilityVerified,false);
  const connection = journey(cap("08"),cap("41"),"plane",data.capitals);
  assert.equal(connection.components.connectionAirport,"MAD"); assert.equal(connection.components.flightLegs,2);
  assert.ok(connection.duration_minutes > direct.duration_minutes);
});
test("entradas incompletas, duplicadas y coordenadas no finitas se rechazan", () => {
  for (const mutate of [d => d.capitals.pop(), d => d.capitals[1] = d.capitals[0], d => d.capitals[0].latitude = NaN,
    d => d.capitals[0].municipalityCode = "28079", d => d.capitals[0].sourceUrl = "inventado"]) {
    const copy = structuredClone(data); mutate(copy); assert.throws(() => validateReferences(copy));
  }
});
