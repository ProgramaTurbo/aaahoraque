import test from "node:test";
import assert from "node:assert/strict";
import { loadProjectModule } from "./lib/load-project-module.mjs";
const { travelHours, travelStatusLabel, travelModes } = await loadProjectModule("src/features/degrees/capital-travel-data.ts");
test("horas con dos decimales como máximo y cero válido", () => {
  assert.equal(travelHours(0), "0 h"); assert.equal(travelHours(270), "4,5 h");
  assert.equal(travelHours(200), "3,33 h"); assert.equal(travelHours(60), "1 h");
});
test("dato ausente o inválido se representa como raya, nunca como cero", () => {
  for (const value of [undefined, null, NaN, Infinity, -1]) assert.equal(travelHours(value), "—");
  assert.match(travelStatusLabel("requires_sea_or_border"), /no modelado/);
  assert.match(travelStatusLabel("simulated_unverified"), /simulado/);
});
test("orden estable de las tres cajas", () => assert.deepEqual(travelModes.map(m => m.mode), ["car", "train", "plane"]));
