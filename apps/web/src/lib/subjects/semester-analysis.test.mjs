import { test } from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";

// Next's bundler resolves extensionless TS imports. Match that convention in the Node test runner.
const hook = registerHooks({
  resolve(specifier, context, next) {
    const localModel = context.parentURL?.includes("/lib/subjects/") && /^\.\/[-\w]+$/.test(specifier);
    return next(localModel ? `${specifier}.ts` : specifier, context);
  },
});
const { compositionDifference, dominance, planLoad, planningRows, rowsForPeriod, summarizePlan } = await import("./semester-analysis.ts");
hook.deregister();

const subject = (id, semester, ects = 6) => ({
  id, semester, ects, name: id, code: null, year: 3, type: "optional", sourceUrl: null, knownUnavailable: false,
});
const record = (subjectId, hours, hoursN, overrides = {}) => ({
  subjectId, course: "2025-2026", interest: "general", n: 10, graded: 5, passed: 5, absent: 5,
  gradeSum: 35, gradeSquares: 245, low: 0, pass: 0, merit: 5, high: 0,
  hours, hoursN, difficulty: 12, difficultyN: 4, satisfaction: 16, satisfactionN: 4,
  again: 2, againN: 4, ...overrides,
});
const evidence = (subjectId, passed, total) => ({
  subjectId, guide: null, grades: [{
    course: "2025-2026", sourceUrl: "https://example.test/grades", total, passed, pass: passed, notPresented: 0, failed: total - passed,
    merit: 0, distinction: 0, honours: 0,
  }],
});
const items = [
  subject("first", "1"), subject("second", "2", 9), subject("annual", "annual", 3),
  subject("missing", "1"), subject("unknown", null), subject("zero", "1", 0),
];
const rows = planningRows(items, [evidence("first", 1, 2), evidence("annual", 9, 10)], {
  stats: [record("first", 18, 3), record("second", 70, 7), record("annual", 6, 3, { difficulty: 1, difficultyN: 1 }), record("zero", 0, 3)],
  reasons: [], mentions: [],
}, "all");
const get = (...ids) => rows.filter(({item}) => ids.includes(item.id));

test("weekly loads separate semesters and include annual subjects in both", () => {
  const selection = get("first", "second", "annual");
  assert.equal(planLoad(selection, "1", 10).hours, 8);
  assert.equal(planLoad(selection, "2", 10).hours, 12);
  assert.equal(planLoad(selection, "2", 10).margin, -2);
  assert.equal(planLoad(selection, "1", 10).margin, 2);
});

test("unknown hours or periods prevent claiming a total margin", () => {
  const missing = planLoad(get("first", "missing"), "1", 12);
  assert.equal(missing.hours, 6);
  assert.equal(missing.missing, 1);
  assert.equal(missing.margin, null);
  const unknown = planLoad(get("first", "unknown"), "1", 12);
  assert.equal(unknown.unplaced, 1);
  assert.equal(unknown.margin, null);
  assert.equal(planLoad(get("missing"), "1", 12).hours, null);
});

test("a measured zero remains distinct from an empty semester", () => {
  assert.equal(planLoad(get("zero"), "1", 4).hours, 0);
  assert.equal(planLoad(get("zero"), "1", 4).margin, 4);
  assert.equal(planLoad(get("zero"), "2", 4).hours, null);
  assert.equal(planLoad(get("zero"), "2", 4).margin, null);
});

test("rates pool official counts and ratings pool valid simulated observations", () => {
  const metrics = summarizePlan(get("first", "annual", "missing"), new Set(["first"]));
  assert.equal(metrics.official.pass, 100 * 10 / 12);
  assert.equal(metrics.official.covered, 2);
  assert.equal(metrics.official.n, 12);
  assert.equal(metrics.sample.difficulty, 13 / 5);
  assert.equal(metrics.sample.difficultyN, 5);
  assert.equal(metrics.sample.coveredDifficulty, 2);
  assert.deepEqual(metrics.superadas.map(({item})=>item.id), ["first"]);
});

test("the visible semester keeps annual assignments while membership uses subject IDs", () => {
  const first = rowsForPeriod(get("first","second","annual","unknown"), "1");
  const second = rowsForPeriod(get("first","second","annual","unknown"), "2");
  const difference = compositionDifference(first, second);
  assert.equal(difference.sharedCredits, 3);
  assert.deepEqual(difference.added.map(({item})=>item.id), ["second"]);
  assert.deepEqual(difference.removed.map(({item})=>item.id), ["first"]);
});

test("Pareto respects explicit directions and excludes incomplete scenarios", () => {
  const a = {name:"A",time:5,coverage:9}, b = {name:"B",time:7,coverage:9};
  const c = {name:"C",time:4,coverage:4}, d = {name:"D",time:null,coverage:10};
  const values = dominance([a,b,c,d], [
    {label:"Time",direction:"min",value:(option)=>option.time},
    {label:"Coverage",direction:"max",value:(option)=>option.coverage},
  ]);
  assert.deepEqual(values.map(({missing,by})=>[missing,by.map(({name})=>name)]), [[false,[]],[false,["A"]],[false,[]],[true,[]]]);
});
