import type { DecisionSubject, OfficialEvidence } from "./decision";
import { mergeSample, type ObservatoryHistory, type SampleBase } from "./observatory-history";
import { deviation, percent, ratio } from "./observatory-visual-model";

export function indexHistory(history: ObservatoryHistory) {
  const subjects = new Map<string, SampleBase[]>();
  for (const row of history.stats) {
    const rows = subjects.get(row.subjectId);
    if (rows) rows.push(row);
    else subjects.set(row.subjectId, [row]);
  }
  return subjects;
}

export function comparisonRows(
  items: DecisionSubject[], evidence: Map<string, OfficialEvidence>, history: Map<string, SampleBase[]>,
  officialCourse: string | undefined, sampleCourse: string,
) {
  return items.map((item) => {
    const proof = evidence.get(item.id);
    const historyRows = history.get(item.id) ?? [];
    const sampleRows = sampleCourse === "all" ? historyRows : historyRows.filter((row) => row.course === sampleCourse);
    const stats = mergeSample(sampleRows);
    return {
      item, proof, historyRows, sampleRows, stats,
      official: proof?.grades.find((row) => row.course === officialCourse),
      grade: ratio(stats.gradeSum, stats.graded),
      deviation: deviation(stats.gradeSum, stats.gradeSquares, stats.graded),
      hours: ratio(stats.hours, stats.hoursN),
      difficulty: ratio(stats.difficulty, stats.difficultyN),
      satisfaction: ratio(stats.satisfaction, stats.satisfactionN),
      again: percent(stats.again, stats.againN),
    };
  });
}
export type ComparisonRow = ReturnType<typeof comparisonRows>[number];

export function academicCalendar(courses: string[]) {
  const observed = [...new Set(courses)].sort();
  if (observed.length < 2 || !observed.every((course) => /^\d{4}[-/]\d{4}$/.test(course))) return observed;
  const byYear = new Map(observed.map((course) => [Number(course.slice(0, 4)), course]));
  const first = Number(observed[0].slice(0, 4));
  const last = Number(observed[observed.length - 1].slice(0, 4));
  if (last - first > 100) return observed;
  return Array.from({ length: last - first + 1 }, (_, index) => {
    const year = first + index;
    return byYear.get(year) ?? `${year}-${year + 1}`;
  });
}

export function weeklyLoad<T extends { item: Pick<DecisionSubject, "id" | "semester">; hours: number | null }>(
  selected: T[], semester: "1" | "2", excluded: Set<string>, budget: number,
) {
  const eligible = selected.filter(({ item }) => item.semester === semester || item.semester === "annual");
  const included = eligible.filter(({ item }) => !excluded.has(item.id));
  const hours = included.reduce((sum, row) => sum + (row.hours ?? 0), 0);
  const missing = included.filter((row) => row.hours === null).length;
  return { eligible, included, hours, missing, margin: included.length && !missing ? budget - hours : null };
}

export function coincidentPoints<T extends { x: number; y: number }>(points: T[]) {
  const groups = new Map<string, T[]>();
  for (const point of points) {
    const key = `${point.x}/${point.y}`;
    const group = groups.get(key);
    if (group) group.push(point);
    else groups.set(key, [point]);
  }
  return [...groups].map(([key, points]) => ({ key, x: points[0].x, y: points[0].y, points }));
}
