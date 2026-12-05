import test from "node:test";
import assert from "node:assert/strict";
import { parseSaveComparisonInput, validateComparisonCatalog, provinceIdentity } from "./saved-comparison-model.ts";
import { afterLoginPath } from "../account/paths.ts";
const id = (n) => `00000000-0000-0000-0000-${String(n).padStart(12, "0")}`;
const input = { name: " Mi comparación ", province: "Málaga", degreeIds: [id(1), id(2), id(3)], offeringIds: [id(11), id(12), id(13)], selectedIds: [id(11), id(13)], source: "synthetic", year: 2022 };
const offering = (n, degree, province = "Málaga") => ({ id: id(n), degree: { id: id(degree) }, province });
const catalog = [offering(11, 1), offering(12, 1), offering(13, 2)];
test("validates IDs and scope while discarding browser identity, values and untrusted labels", () => {
  const parsed = parseSaveComparisonInput({ ...input, userId: "another-user", value: 100, snapshots: [{ value: 100 }] });
  assert.equal(parsed.name, "Mi comparación");
  assert.equal(parsed.userId, undefined);
  assert.equal(parsed.snapshots, undefined);
  assert.deepEqual(validateComparisonCatalog(parsed, catalog), { [id(1)]: id(11), [id(2)]: id(13) });
});
test("rejects malformed, duplicate, foreign and oversized selections and invalid source or year", () => {
  for (const changes of [{ name: " " }, { name: "x".repeat(101) }, { source: "mixed" }, { year: 2022.5 },
    { year: 2200 }, { offeringIds: [] }, { degreeIds: ["invalid"] }, { offeringIds: [id(11), id(11)] },
    { degreeIds: [id(1), id(2), id(3), id(4)] }, { selectedIds: [id(999)] }, { offeringIds: Array.from({ length: 201 }, (_, i) => id(1000 + i)) }]) {
    assert.throws(() => parseSaveComparisonInput({ ...input, ...changes }));
  }
});
test("requires a single offer per available degree in the selected province", () => {
  assert.throws(() => validateComparisonCatalog(input, catalog.slice(1)), /disponible/);
  assert.throws(() => validateComparisonCatalog(input, [catalog[0], catalog[1], offering(13, 99)]), /titulaciones/);
  assert.throws(() => validateComparisonCatalog(input, [catalog[0], catalog[1], offering(13, 2, "Madrid")]), /provincia/);
  assert.throws(() => validateComparisonCatalog({ ...input, selectedIds: [id(11), id(12), id(13)] }, catalog), /una oferta/);
  assert.throws(() => validateComparisonCatalog({ ...input, selectedIds: [id(11)] }, catalog), /una oferta/);
});
test("province aliases and bilingual names compare without changing identities or inventing values", () => {
  assert.deepEqual(provinceIdentity("La Coruña"), provinceIdentity("A Coruña"));
  assert.doesNotThrow(() => validateComparisonCatalog({ ...input, province: "Valencia/València" }, catalog.map((o) => ({ ...o, province: "València" }))));
});
test("login returns to the saved comparison or Careers list and refuses external destinations", () => {
  assert.equal(afterLoginPath(`/degrees/saved-comparisons/${id(1)}`), `/degrees/saved-comparisons/${id(1)}`);
  assert.equal(afterLoginPath("/panel/careers?page=2"), "/panel/careers?page=2");
  assert.equal(afterLoginPath("/panel#careers"), "/panel#careers");
  assert.equal(afterLoginPath("/degrees/personalized-results"), "/degrees/personalized-results");
  for (const path of ["https://example.com", "//example.com", "/degrees/saved-comparisons/invalid", "/\\example.com"]) assert.equal(afterLoginPath(path), "/panel");
});
