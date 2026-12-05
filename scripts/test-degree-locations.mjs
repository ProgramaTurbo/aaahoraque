import test from "node:test";
import assert from "node:assert/strict";
import { parseCsv, universidataRows, matchCenter, validateLocation } from "./lib/degree-center-locations.mjs";
import { gpkgPoints } from "./lib/degree-location-sources.mjs";
const center = { id: "c1", university: "Universidad de Ejemplo", center: "Facultad de Ciencias", province: "Madrid", official_code: null };
const point = { university: center.university, center: center.center, province: "Madrid", latitude: 40.4, longitude: -3.7,
  precision: "faculty", locationName: center.center, sourceName: "Fuente institucional", sourceUrl: "https://example.edu/centros", verificationMethod: "official_dataset" };
test("CSV preserves BOM, CRLF, quoted separators, escaped quotes and embedded lines", () => {
  assert.deepEqual(parseCsv('\uFEFF"a","b"\r\n"Centro, ciencias","Una ""cita""\nsegunda línea"\r\n'), [{ a: "Centro, ciencias", b: 'Una "cita"\nsegunda línea' }]);
  assert.throws(() => parseCsv('"a","b"\n"unfinished'));
  assert.throws(() => parseCsv('a,b\n1,2,3'));
});
test("blank, zero, non-finite, out-of-Spain coordinates and missing provenance never become a pin", () => {
  for (const patch of [{ latitude: NaN }, { latitude: 0 }, { longitude: 0, latitude: 90 }, { longitude: 8 }, { sourceUrl: "" }, { precision: "city" }]) assert.throws(() => validateLocation({ ...point, ...patch }));
});
test("faculty matching requires university AND centre/code AND province, never a shared name alone", () => {
  assert.ok(matchCenter(center, [point]).location);
  for (const patch of [{ university: "Otra universidad" }, { center: "Facultad de Letras" }, { province: "Barcelona" }]) assert.equal(matchCenter(center, [{ ...point, ...patch }]).location, null);
});
test("multi-campus centres with different coordinates remain ambiguous, identical rows are deduplicated", () => {
  assert.equal(matchCenter(center, [point, { ...point, latitude: 40.5 }]).reason, "multiple_locations");
  assert.equal(matchCenter(center, [point, point]).candidateCount, 1);
});
test("only an explicitly selected campus can restrict multi-site candidates to a municipality", () => {
  const sites = [{ ...point, municipalityKeys: ["mostoles"] }, { ...point, latitude: 40.5, municipalityKeys: ["fuenlabrada"] }];
  assert.equal(matchCenter(center, sites).location, null);
  assert.equal(matchCenter({ ...center, campusMunicipalityKeys: ["fuenlabrada"] }, sites).location.latitude, 40.5);
  assert.equal(matchCenter({ ...center, campusMunicipalityKeys: ["alcorcon"] }, sites).location, null);
});
test("the publishing university takes precedence over a secondary regional directory", () => {
  const found = matchCenter(center, [{ ...point, sourcePriority: 1 }, { ...point, latitude: 40.5, sourcePriority: 2 }]);
  assert.equal(found.location.latitude, 40.4);
});
test("documented bilingual terminology preserves the faculty identity and rejects other areas", () => {
  assert.ok(matchCenter({ ...center, center: "Facultad de Ciencias de la Educación" }, [{ ...point, center: "Facultat de Ciències de l'Educació", bilingual: true }]).location);
  assert.equal(matchCenter({ ...center, center: "Facultad de Ciencias de la Educación" }, [{ ...point, center: "Facultat de Ciències Polítiques", bilingual: true }]).location, null);
  assert.equal(matchCenter(center, [{ ...point, center: "Facultat de Ciències" }]).location, null);
});
test("inactive official centres, blank coordinates and invalid municipality province codes are excluded", () => {
  const row = { des_universidad: center.university, des_centro: center.center, cod_situacion_centro: "1", cod_municipio: "28079", latitude: "40.4", longitude: "-3.7" };
  assert.equal(universidataRows([row], point.sourceUrl, "2026-12-05").length, 1);
  for (const patch of [{ latitude: "" }, { longitude: "" }, { cod_situacion_centro: "2" }, { cod_municipio: "99000" }]) assert.equal(universidataRows([{ ...row, ...patch }], point.sourceUrl, "2026-12-05").length, 0);
});
test("DERA coordinates are transformed from their declared CRS, not plotted as lat/lon", () => {
  const buffer = Buffer.alloc(29);
  buffer.write("GP"); buffer[3] = 1; buffer.writeInt32LE(25830, 4);
  buffer[8] = 1; buffer.writeUInt32LE(1, 9); buffer.writeDoubleLE(500000, 13); buffer.writeDoubleLE(4427757.218, 21);
  const [[longitude, latitude]] = gpkgPoints(buffer);
  assert.ok(Math.abs(longitude + 3) < 0.00001);
  assert.ok(Math.abs(latitude - 40) < 0.00001);
  buffer.writeInt32LE(4326, 4);
  assert.throws(() => gpkgPoints(buffer));
});
