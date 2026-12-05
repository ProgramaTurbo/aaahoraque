import test from "node:test";
import assert from "node:assert/strict";
import { loadProjectModule } from "./lib/load-project-module.mjs";
const { fictionalFacultyLocation, displayFacultyLocation, facultyLocationNotice } = await loadProjectModule("src/features/degrees/faculty-map-display.ts");
const { provinceKeys } = await loadProjectModule("src/features/degrees/faculty-map-data.ts");
const provinces = JSON.parse(await (await import("node:fs/promises")).readFile(new URL("../apps/web/src/features/degrees/spain-provinces.json", import.meta.url), "utf8"));

test("every known province has a stable, explicitly fictional display position without source or navigation links", () => {
  for (const province of provinces) {
    const point = fictionalFacultyLocation("offering", province.name);
    assert.equal(point.precision, "fictional");
    assert.ok(Number.isFinite(point.latitude) && Number.isFinite(point.longitude));
    assert.match(point.address, /Dirección ficticia/);
    assert.match(facultyLocationNotice(point), /no corresponde a la ubicación real/);
    assert.equal(point.sourceUrl, undefined);
    assert.equal(point.osmUrl, "");
    assert.deepEqual(point, fictionalFacultyLocation("offering", province.name));
  }
});
test("bilingual and historic province names reuse the same reference", () => {
  for (const [alias, name] of [["La Coruña", "A Coruña"], ["Baleares", "Illes Balears"], ["Álava", "Araba/Álava"], ["València", "Valencia/València"]]) {
    const expected = provinces.find(p => provinceKeys(p.name).some(key => provinceKeys(name).includes(key)));
    const point = fictionalFacultyLocation("id", alias);
    assert.equal(point.latitude, expected.latitude);
    assert.equal(point.longitude, expected.longitude);
  }
});
test("missing, loading, failed and malformed locations still have a fictional pin; another offering never supplies its location", () => {
  for (const input of [undefined, null, { offeringId: "id", latitude: NaN, longitude: 0 }, { offeringId: "id", latitude: 0, longitude: 0 }, { offeringId: "other", latitude: 40, longitude: -3 }]) {
    assert.equal(displayFacultyLocation("id", "Madrid", input).precision, "fictional");
  }
  const unknown = fictionalFacultyLocation("id", "Provincia desconocida");
  assert.ok(Number.isFinite(unknown.latitude));
  assert.match(unknown.address, /provincia no identificada/);
});
test("a verified faculty or campus takes precedence and keeps its provenance and accurate precision", () => {
  for (const precision of ["faculty", "campus"]) {
    const verified = { offeringId: "id", latitude: 40.4, longitude: -3.7, precision, sourceUrl: "https://example.edu", name: "Centro", address: "Dirección real", osmUrl: "https://openstreetmap.org" };
    assert.equal(displayFacultyLocation("id", "Madrid", verified), verified);
    assert.equal(facultyLocationNotice(verified)?.includes("ficticia") ?? false, false);
  }
});
