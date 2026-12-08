import test from "node:test";
import assert from "node:assert/strict";
import { madridUniversityRows, vigoUniversityRows, uscUniversityRows, euskadiRegistryCandidates } from "./lib/degree-location-additional-sources.mjs";
import { universityIdentityKey, academicNameKey } from "./lib/degree-center-locations.mjs";
test("documented university language variants identify the same institution without merging distinct universities", () => {
  assert.equal(universityIdentityKey("Universidade de A Coruña"), universityIdentityKey("Universidad de A Coruña"));
  assert.equal(universityIdentityKey("Universitat de les Illes Balears"), universityIdentityKey("Universidad de las Illes Balears"));
  assert.notEqual(universityIdentityKey("Universitat de València"), universityIdentityKey("Universitat Politècnica de València"));
  assert.equal(academicNameKey("Facultade de Ciencias Xurídicas e do Traballo"), academicNameKey("Facultad de Ciencias Jurídicas y del Trabajo"));
  assert.equal(academicNameKey("Facultat de Ciències Econòmiques i Socials"), academicNameKey("Facultad de Ciencias Económicas y Sociales"));
  assert.notEqual(academicNameKey("Facultat de Ciències Econòmiques i Socials"), academicNameKey("Facultad de Ciencias Económicas y Empresariales"));
  assert.equal(academicNameKey("E.T.S. Ingenieros Industriales"), academicNameKey("Escuela Técnica Superior de Ingenieros Industriales"));
  assert.notEqual(academicNameKey("E.T.S. Ingenieros Industriales"), academicNameKey("Escuela Técnica Superior de Ingeniería Industrial"));
});
test("GeoEuskadi must retain all RUCT homonyms for subsequent territorial disambiguation", () => {
  const f = { geometry: { type: "Point", coordinates: [-2.9, 43.3] }, properties: { DENOM_C: "Facultad de Derecho" } };
  const records = [{ center: "Facultad de Derecho", centerCode: "001" }, { center: "Facultad de Derecho", centerCode: "002" }, { center: "Facultad de Medicina", centerCode: "003" }];
  assert.equal(euskadiRegistryCandidates(f, records).length, 2);
  assert.equal(euskadiRegistryCandidates({ ...f, geometry: null }, records).length, 0);
});
test("Madrid retains explicit affiliation and fails on truncated collections", () => {
  assert.throws(() => madridUniversityRows({ features: [], exceededTransferLimit: true }));
  const f = { geometry: { type: "Point", coordinates: [-3.7, 40.4] }, properties: { OBJECTID: 1, NUNIV: "Universidad A", ETIQUETA: "Facultad A", MUNICIPIO: "Madrid" } };
  assert.equal(madridUniversityRows({ features: [f] }).length, 1);
  const udima = madridUniversityRows({ features: [{ ...f, properties: { ...f.properties, NUNIV: "Universidad a Distancia de Madrid", ETIQUETA: "Facultad de Ciencias Jurídicas. UDIMA" } }] });
  assert.equal(udima[0].center, "Facultad de Ciencias Jurídicas");
  assert.equal(madridUniversityRows({ features: [{ ...f, properties: { ...f.properties, NUNIV: null } }] }).length, 0);
});
test("Vigo excludes centres whose institutional affiliation is not documented by a UVigo domain", () => {
  const f = { geometry: { type: "Point", coordinates: [-8.68, 42.17] }, properties: { nombre: "Facultade de Química", web: "https://quimica.uvigo.es", id: 1 } };
  assert.equal(vigoUniversityRows({ features: [f] }).length, 1);
  assert.equal(vigoUniversityRows({ features: [{ ...f, properties: { ...f.properties, web: "https://uvigo.es.example.org" } }] }).length, 0);
});
test("USC campus headings determine province; absent positions and non-teaching buildings remain excluded", () => {
  const item = (name, lat, lon) => `<div class="work-location" data-count="1" data-latitude="${lat}" data-longitude="${lon}"><a href="https://museovirtual.usc.gal/es/localizacion/example">${name}: 1</a></div>`;
  const html = item("Facultad de Química", 42.87, -8.55) + "Campus Lugo" + item("Facultad de Ciencias", 42.99, -7.54) + item("Facultad sin posición", "", "") + "view-id-locations" + item("Biblioteca", 42.88, -8.55);
  const rows = uscUniversityRows(html);
  assert.deepEqual(rows.map(r => r.province), ["A Coruña", "Lugo"]);
  assert.throws(() => uscUniversityRows("estructura cambiada"));
});
