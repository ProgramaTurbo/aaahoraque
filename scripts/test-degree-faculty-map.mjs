import test from "node:test";
import assert from "node:assert/strict";
import { loadProjectModule } from "./lib/load-project-module.mjs";
const { regionForProvince, communityBounds, matchFaculty } = await loadProjectModule("src/features/degrees/faculty-map-data.ts");
const { reviewedFacultyLocation } = await loadProjectModule("src/features/degrees/faculty-map-locations.ts");
const faculty = (overrides = {}, coordinates = [-3.7337564, 40.4527989]) => ({
  geometry: { type: "Point", coordinates },
  properties: { countrycode: "ES", name: "Facultad de Informática", city: "Madrid", osm_type: "R", osm_id: 5234430, ...overrides },
});
test("the selected province determines its community, including bilingual names and aliases", () => {
  for (const [province, region] of [["Madrid", "Madrid"], ["València/Valencia", "Comunitat Valenciana"], ["La Coruña", "Galicia"], ["Álava", "País Vasco"], ["Lérida", "Cataluña"], ["Santa Cruz de Tenerife", "Canarias"]]) {
    assert.equal(regionForProvince(province), region);
    assert.equal(communityBounds[region].length, 4);
  }
  assert.equal(regionForProvince("Sin indicar"), undefined);
});
test("a matching faculty returns external coordinates and an attributable OSM feature", () => {
  const found = matchFaculty([faculty()], "Facultad de Informática", "Madrid");
  assert.equal(found.latitude, 40.4527989);
  assert.equal(found.osmUrl, "https://www.openstreetmap.org/relation/5234430");
});
test("missing or ambiguous locations are not replaced with province or university coordinates", () => {
  assert.equal(matchFaculty([], "Facultad de Informática", "Madrid"), null);
  assert.equal(matchFaculty([faculty({ name: "Universidad Complutense" })], "Facultad de Informática", "Madrid"), null);
  assert.equal(matchFaculty([faculty(), faculty({ osm_id: 12 }, [-3.7, 40.4])], "Facultad de Informática", "Madrid"), null);
});
test("rejects other provinces, countries, malformed coordinates and names", () => {
  for (const feature of [faculty({ city: "Barcelona" }), faculty({ countrycode: "FR" }), faculty({}, [2, 48]), faculty({}, [NaN, 40]), faculty({}, []), faculty({ name: "Facultad de Filosofía" })]) {
    assert.equal(matchFaculty([feature], "Facultad de Informática", "Madrid"), null);
  }
});
test("repeated representations of the same OSM feature do not create an ambiguity", () => {
  assert.ok(matchFaculty([faculty(), faculty()], "Facultad de Informática", "Madrid"));
});
test("the three reported faculties have documented locations, distinguishing the UFV campus", () => {
  for (const [center, university, precision] of [
    ["Facultad de Ciencias", "Universidad Autónoma de Madrid", "faculty"],
    ["Facultad de Ciencias Geológicas", "Universidad Complutense de Madrid", "faculty"],
    ["Facultad de Ciencias de la Salud", "Universidad Francisco de Vitoria", "campus"],
  ]) {
    const location = reviewedFacultyLocation(center, university, "Madrid");
    assert.ok(location && Number.isFinite(location.latitude) && Number.isFinite(location.longitude));
    assert.equal(location.precision, precision);
    assert.ok(location.osmUrl && location.sourceUrl);
    assert.equal(reviewedFacultyLocation(center, "Otra universidad", "Madrid"), null);
    assert.equal(reviewedFacultyLocation(center, university, "Barcelona"), null);
  }
});
test("a node and building at the same address resolve as one faculty, but nearby faculties without an address do not", () => {
  const first = faculty({ street: "Calle del Centro", housenumber: "7" });
  const second = faculty({ street: "Calle del Centro", housenumber: "7", osm_id: 15 }, [-3.7338, 40.4528]);
  assert.ok(matchFaculty([first, second], "Facultad de Informática", "Madrid"));
  assert.equal(matchFaculty([faculty(), faculty({ osm_id: 15 }, [-3.7338, 40.4528])], "Facultad de Informática", "Madrid"), null);
});
test("Madrid province also matches Comunidad de Madrid for faculties outside Madrid city", () => {
  assert.ok(matchFaculty([faculty({ city: "Pozuelo de Alarcón", state: "Comunidad de Madrid" })], "Facultad de Informática", "Madrid"));
});
