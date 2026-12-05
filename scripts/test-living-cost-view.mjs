import test from "node:test";
import assert from "node:assert/strict";
import { loadProjectModule } from "./lib/load-project-module.mjs";
const { monthlyLivingComparison, livingCostBreakdown } = await loadProjectModule("src/features/degrees/living-cost-data.ts");
const data = { province: "Madrid", dataKind: "synthetic", referenceYear: 2026, monthlyTotal: 1000,
  categories: [{key:"housing",amount:500},{key:"food",amount:250},{key:"utilities",amount:75},
    {key:"transport",amount:50},{key:"personal",amount:100},{key:"contingency",amount:25}] };
test("porcentajes conservan importes y suman cien", () => {
  const parts = livingCostBreakdown(data);
  assert.equal(parts.length,6); assert.equal(parts.find(c=>c.key==="housing").percent,50);
  assert.equal(parts.find(c=>c.key==="food").amount,250);
  assert.ok(Math.abs(parts.reduce((sum,c)=>sum+c.percent,0)-100)<1e-10);
});
test("comparación mensual conserva cero y distingue presupuesto desconocido", () => {
  assert.deepEqual(monthlyLivingComparison(1500,1000),{monthly:1000,difference:500});
  assert.deepEqual(monthlyLivingComparison(0,1000),{monthly:1000,difference:-1000});
  assert.deepEqual(monthlyLivingComparison(null,1000),{monthly:1000,difference:null});
  assert.deepEqual(monthlyLivingComparison(1200,null),{monthly:null,difference:null});
  assert.equal(monthlyLivingComparison(1000,1000).difference,0);
});
test("desglose vacío, incoherente o incompleto no genera un donut ficticio", () => {
  assert.equal(livingCostBreakdown(null),null);
  for (const mutate of [d=>d.monthlyTotal=0,d=>d.monthlyTotal=1200,d=>d.categories.pop(),d=>d.categories[0].amount=NaN,
    d=>d.categories[0].amount=-1,d=>d.categories[1].key="housing"]) {
    const copy=structuredClone(data); mutate(copy); assert.equal(livingCostBreakdown(copy),null);
  }
});
