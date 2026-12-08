import test from "node:test";
import assert from "node:assert/strict";
import { loadProjectModule } from "./lib/load-project-module.mjs";
const { provinceDistance } = await loadProjectModule("src/features/degrees/province-distance.ts");
test("the same province and its language variants have zero distance", () => {
  assert.equal(provinceDistance("Madrid", "Madrid"), 0);
  assert.equal(provinceDistance("Gerona", "Girona"), 0);
  assert.equal(provinceDistance("Álava", "Araba/Álava"), 0);
});
test("provincial distances are symmetric and in kilometers", () => {
  const distance = provinceDistance("Madrid", "Zaragoza");
  assert.ok(distance > 200 && distance < 400);
  assert.ok(Math.abs(distance - provinceDistance("Zaragoza", "Madrid")) < 0.000001);
});
test("missing and unknown provinces do not invent a zero distance", () => {
  assert.equal(provinceDistance(null, "Madrid"), undefined);
  assert.equal(provinceDistance("Madrid", "Desconocida"), undefined);
});
