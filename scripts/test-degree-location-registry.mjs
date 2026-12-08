import test from "node:test";
import assert from "node:assert/strict";
import { registryForCenter, registryAddress, exactRegistryPortal, exactRegistryToponym, registryCampus, exactRegistryCampus, detailConfirmsRecord, municipalityKeys, sameNumberedAddress } from "./lib/degree-location-registry.mjs";
const record = { university: "Universidad de Ejemplo", center: "Facultad de Ciencias", centerCode: "28012345", province: "Madrid", address: "Calle del Centro 25", postalCode: "28001", municipality: "Madrid" };
const portal = { type: "portal", noNumber: false, postalCode: "28001", countryCode: "011", portalNumber: 25, extension: null, lat: 40.4, lng: -3.7, province: "Madrid", muni: "Madrid", address: "CALLE CENTRO 25, Madrid" };
test("named IGN faculties require exact identity, locality and unique position without a competing university", () => {
  const point = { ...portal, type: "toponimo", tip_via: "Centro docente universitario", address: "Facultad de Ciencias, Madrid" };
  assert.ok(exactRegistryToponym(record, [point], [record]));
  for (const patch of [{ address: "Facultad de Biología, Madrid" }, { muni: "Alcorcón" }, { province: "Barcelona" }, { postalCode: "28099" }, { tip_via: "Campus universitario" }, { countryCode: "999" }]) {
    assert.equal(exactRegistryToponym(record, [{ ...point, ...patch }], [record]), null);
  }
  assert.equal(exactRegistryToponym(record, [point, { ...point, lat: 40.5 }], [record]), null);
  assert.equal(exactRegistryToponym({ ...record, universityCode: "001" }, [point], [{ ...record, universityCode: "002" }]), null);
});
test("registry mapping requires exact university, faculty and province and one unique code", () => {
  assert.ok(registryForCenter(record, [record]));
  for (const patch of [{ university: "Otra universidad" }, { center: "Otra facultad" }, { province: "Barcelona" }]) assert.equal(registryForCenter(record, [{ ...record, ...patch }]), null);
  assert.equal(registryForCenter(record, [record, { ...record, centerCode: "28022222" }]), null);
});
test("only an explicitly named registered campus can produce a campus pin", () => {
  const r = { ...record, address: "Campus de Ejemplo. Calle sin número" };
  const point = { ...portal, type: "toponimo", tip_via: "Campus universitario", address: "Campus Universitario de Ejemplo, Madrid" };
  assert.equal(registryCampus(r), "Campus de Ejemplo");
  assert.ok(exactRegistryCampus(r, [point]));
  // Campus reference points can use a geographic postal zone while the
  // institution registers its own correspondence postcode, e.g. León 24071.
  assert.ok(exactRegistryCampus(r, [{ ...point, postalCode: "28099" }]));
  for (const address of ["Campus Universitario, s/n", "Campus de Ejemplo y otro. Campus de Otro", "Calle del Centro 25", "Campus. Avenida de Madrid"]) assert.equal(registryCampus({ ...record, address }), null);
  assert.equal(exactRegistryCampus(r, [{ ...point, address: "Campus de Otro, Madrid" }]), null);
  assert.equal(exactRegistryCampus(r, [{ ...point, muni: "Alcorcón" }]), null);
  assert.equal(exactRegistryCampus(r, [point, { ...point, lat: 40.5 }]), null);
});
test("faculty translations and an explicit town suffix preserve identity, not nearby unrelated faculties", () => {
  const r = { ...record, center: "Facultad de Ciencias de Madrid" };
  const point = { ...portal, type: "toponimo", tip_via: "Centro docente universitario", address: "Facultat de Ciències, Madrid" };
  assert.ok(exactRegistryToponym(r, [point], [r]));
  assert.equal(exactRegistryToponym({ ...r, center: "Facultad de Ciencias de Alcorcón" }, [point], [r]), null);
});
test("an explicit campus suffix only links the faculty in that municipality", () => {
  const named = { ...record, center: "Facultad de Ciencias. Campus de Madrid" };
  assert.ok(registryForCenter(named, [record]));
  assert.equal(registryForCenter({ ...named, center: "Facultad de Ciencias. Campus de Alcorcón" }, [record]), null);
});
test("campus descriptions, ranges, kilometre roads and generic addresses are not turned into exact faculties", () => {
  for (const address of ["Campus de Bellaterra", "Calle del Centro 23-25", "Carretera de Madrid km 15", "Calle del Centro s/n", "Calle del Centro 25, planta 2"]) assert.equal(registryAddress({ ...record, address }), null);
  assert.equal(registryAddress(record).number, 25);
});
test("a portal requires exact number, street type/name, postal code, municipality and province", () => {
  assert.ok(exactRegistryPortal(record, [portal]));
  for (const patch of [{ portalNumber: 24 }, { postalCode: "28002" }, { muni: "Alcorcón" }, { province: "Barcelona" }, { address: "AVENIDA CENTRO 25, Madrid" }, { type: "municipio" }, { noNumber: true }, { extension: "A" }]) assert.equal(exactRegistryPortal(record, [{ ...portal, ...patch }]), null);
});
test("multiple distinct portal coordinates remain ambiguous", () => {
  assert.equal(exactRegistryPortal(record, [portal, { ...portal, lat: 40.5 }]), null);
  assert.ok(exactRegistryPortal(record, [portal, portal]));
});
test("official-correspondence xx071 postcodes are not confused with geographic postal areas", () => {
  const r = { ...record, postalCode: "28071" };
  assert.ok(exactRegistryPortal(r, [portal]));
  assert.equal(exactRegistryPortal(r, [{ ...portal, postalCode: "08001" }]), null);
  assert.equal(exactRegistryPortal(r, [{ ...portal, muni: "Alcorcón" }]), null);
  assert.equal(exactRegistryPortal({ ...record, postalCode: "28072" }, [portal]), null);
  assert.equal(exactRegistryPortal(r, [portal, { ...portal, lat: 40.5 }]), null);
});
test("unnumbered road type and numbered-campus addresses still require an exact unique portal", () => {
  assert.ok(exactRegistryPortal({ ...record, address: "Centro, 25" }, [portal]));
  assert.equal(exactRegistryPortal({ ...record, address: "Centro, 25" }, [portal, { ...portal, address: "AVENIDA CENTRO 25, Madrid", lat: 40.5 }]), null);
  assert.ok(exactRegistryPortal({ ...record, address: "Campus de Ejemplo. Calle del Centro, número 25" }, [portal]));
  assert.ok(exactRegistryPortal({ ...record, address: "Edificio de Ejemplo. Calle del Centro, 25" }, [portal]));
  assert.ok(exactRegistryPortal({ ...record, address: "Calle del Centro, 25. Edificio de Ejemplo" }, [portal]));
  assert.ok(exactRegistryPortal({ ...record, address: "Calle del Centro, 25   Urbanización de Ejemplo" }, [portal]));
});
test("municipality variants are explicit, not fuzzy matches to another town", () => {
  assert.deepEqual(municipalityKeys("Rozas de Madrid, Las"), municipalityKeys("Las Rozas de Madrid"));
  assert.deepEqual(municipalityKeys("Castellón de la Plana"), municipalityKeys("Castelló de la Plana"));
  assert.notDeepEqual(municipalityKeys("Alcorcón"), municipalityKeys("Alcobendas"));
});
test("documented district and road types preserve exact portals, never kilometres or another municipality", () => {
  const r = { ...record, address: "Ronda del Centro, 25,", province: "Málaga", municipality: "Campanillas", postalCode: "29590" };
  const p = { ...portal, address: "RONDA CENTRO 25, Málaga", province: "Málaga", muni: "Málaga", postalCode: "29590" };
  assert.ok(exactRegistryPortal(r, [p]));
  assert.equal(exactRegistryPortal({ ...r, municipality: "Marbella" }, [p]), null);
  assert.equal(exactRegistryPortal({ ...r, address: "Carretera del Centro km 25" }, [{ ...p, address: "CARRETERA CENTRO 25, Málaga" }]), null);
  assert.ok(exactRegistryPortal({ ...r, address: "Carretera del Centro, 25" }, [{ ...p, address: "CARRETERA CENTRO 25, Málaga" }]));
});
test("cross-source address linkage keeps full numbered street, municipality, postal code and province", () => {
  assert.ok(sameNumberedAddress(record, { ...record, address: "C/ Centro, 25" }));
  assert.equal(sameNumberedAddress(record, { ...record, address: "C/ Centro, 24" }), false);
  assert.equal(sameNumberedAddress(record, { ...record, address: "C/ Centro, 25", postalCode: "28002" }), false);
  assert.equal(sameNumberedAddress(record, { ...record, address: "C/ Centro, s/n" }), false);
});
test("the labelled RUCT detail must independently confirm university, faculty, code and address", () => {
  const html = `<h2><strong>${record.university}</strong></h2><h3>${record.center}</h3>` + Object.entries({ codigoCentro: record.centerCode, post_id: record.postalCode, domicilio: record.address, dmunic: record.municipality, dprov: record.province }).map(([id, value]) => `<label for="${id}"><span class="label">Dato:</span><span>${value}</span></label>`).join("");
  assert.equal(detailConfirmsRecord(html, record), true);
  assert.equal(detailConfirmsRecord(html.replace(record.center, "Facultad de Letras"), record), false);
  assert.equal(detailConfirmsRecord(html.replace(record.postalCode, "99999"), record), false);
});
