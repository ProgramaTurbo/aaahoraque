import { test } from 'node:test';
import assert from 'node:assert/strict';
import { subjectColor, csvCell, ratio, percent, deviation, guideWords, lexicalSimilarity } from './observatory-visual-model.ts';
import { mergeSample } from './observatory-history.ts';

test('missing values are not interpreted as zero; zero is a valid observation', () => {
  assert.equal(ratio(0, 0), null);
  assert.equal(percent(0, 4), 0);
  assert.equal(percent(3, 4), 75);
});
test('population deviation uses real graded records, not all records', () => {
  assert.equal(deviation(10, 52, 2), 1); // observations 4 and 6
  assert.equal(deviation(6, 36, 1), null);
  assert.equal(deviation(0, 0, 0), null);
});
test('weekly-hours denominator is independent of total records', () => {
  const common = {subjectId:'x',course:'2025-2026',interest:'datos',n:10,graded:0,passed:0,absent:0,gradeSum:0,gradeSquares:0,low:0,pass:0,merit:0,high:0,difficulty:0,difficultyN:0,satisfaction:0,satisfactionN:0,again:0,againN:0};
  const total = mergeSample([{...common,hours:20,hoursN:4},{...common,hours:18,hoursN:3}]);
  assert.equal(total.n, 20);
  assert.equal(total.hoursN, 7);
  assert.equal(ratio(total.hours,total.hoursN),38/7);
  assert.equal(mergeSample([]).hoursN, 0);
});
test('Jaccard is symmetric, and unknown texts remain unknown', () => {
  const a=guideWords('Programación programación análisis temario');
  const b=guideWords('programación seguridad');
  const ab=lexicalSimilarity(a,b),ba=lexicalSimilarity(b,a);
  assert.equal(ab.union,3);
  assert.equal(ab.value,100/3);
  assert.deepEqual(ab,ba);
  assert.equal(lexicalSimilarity(new Set(),b),null);
  assert.equal(lexicalSimilarity(new Set(['alfa']),new Set(['beta'])).value,0);
});
test('stable subject colors', () => {
  assert.equal(subjectColor('subject-716'),subjectColor('subject-716'));
  assert.match(subjectColor('subject-716'),/^#[0-9a-f]{6}$/);
});
test('CSV escaping and formula-injection prevention', () => {
  assert.equal(csvCell('A;B'), '"A;B"');
  assert.equal(csvCell('A"B'), '"A""B"');
  assert.equal(csvCell('=1+2'), '"\'=1+2"');
  assert.equal(csvCell(-2), '"-2"');
  assert.equal(csvCell(null), '""');
});
