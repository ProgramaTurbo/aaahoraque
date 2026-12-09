import type { OfficialSubjectGrades } from "./decision";
import { academicCalendar, type ComparisonRow } from "./observatory-comparison";
import { mergeSample, type SampleStats } from "./observatory-history";
import { deviation, percent, ratio } from "./observatory-visual-model";

export const officialSource = "Oficial";
export const sampleSource = "Estimación simulada";

export function officialGradeCounts(grade: OfficialSubjectGrades) {
  return [grade.notPresented, grade.failed, grade.pass, grade.merit, grade.distinction, grade.honours] as const;
}

export function sampleGradeCounts(stats: SampleStats) {
  return [stats.absent, stats.low, stats.pass, stats.merit, stats.high] as const;
}

export function validDistribution(counts: readonly number[], n: number) {
  return n > 0 && counts.every((count) => Number.isInteger(count) && count >= 0) && counts.reduce((sum, count) => sum + count, 0) === n;
}

export function outcomeCourse(rows: ComparisonRow[], course: string, includeSample: boolean) {
  if (course !== "all") return course;
  const official = rows.flatMap(({ proof }) => proof?.grades.filter(({ total }) => total > 0).map((row) => row.course) ?? []);
  return official.sort().at(-1) ?? (includeSample ? rows.flatMap(({ historyRows }) => historyRows.filter(({ n }) => n > 0).map((row) => row.course)).sort().at(-1) : undefined);
}

export function outcomes(rows: ComparisonRow[], period: string | undefined, includeSample: boolean) {
  return rows.map(({ item, proof, historyRows }) => {
    const official = proof?.grades.find((row) => row.course === period && row.total > 0);
    const sample = includeSample ? mergeSample(historyRows.filter((row) => row.course === period)) : null;
    const numbers = official ? {
      n: official.total, passed: official.passed, failed: official.failed, absent: official.notPresented,
      high: official.distinction + official.honours,
      counts: [official.notPresented, official.failed, official.pass, official.merit, official.distinction + official.honours],
      source: officialSource, url: official.sourceUrl,
    } : sample && sample.n > 0 ? {
      n: sample.n, passed: sample.passed, failed: sample.low, absent: sample.absent, high: sample.high,
      counts: sampleGradeCounts(sample), source: sampleSource, url: null,
    } : null;
    return {
      item, official, sample, numbers, period,
      grade: sample ? ratio(sample.gradeSum, sample.graded) : null,
      sd: sample ? deviation(sample.gradeSum, sample.gradeSquares, sample.graded) : null,
    };
  });
}
export type Outcome = ReturnType<typeof outcomes>[number];

export function outcomeTrends(rows: ComparisonRow[], includeSample: boolean) {
  const series = rows.map(({ item, proof, historyRows }) => {
    const official = (proof?.grades ?? []).filter(({ total }) => total > 0).map(({ course, passed, total, sourceUrl }) => ({
      course, value: percent(passed, total), n: total, source: officialSource, url: sourceUrl,
    }));
    const byCourse = new Map<string, typeof historyRows>();
    if (includeSample) for (const row of historyRows) {
      const current = byCourse.get(row.course);
      if (current) current.push(row);
      else byCourse.set(row.course, [row]);
    }
    const sample = [...byCourse].map(([course, records]) => ({ course, stats: mergeSample(records) }));
    const sampleRates = sample.filter(({ stats }) => stats.n > 0).map(({ course, stats }) => ({
      course, value: percent(stats.passed, stats.n), n: stats.n, source: sampleSource, url: null,
    }));
    const grade = sample.filter(({ stats }) => stats.graded > 0).map(({ course, stats }) => ({
      course, value: ratio(stats.gradeSum, stats.graded), n: stats.graded, source: sampleSource, url: null,
    }));
    return { item, pass: official.length > 1 || sampleRates.length < 2 ? official : sampleRates, grade };
  });
  const calendar = (mode: "pass" | "grade") => academicCalendar(
    series.flatMap((row) => row[mode].length < 2 ? [] : row[mode].map(({ course }) => course)),
  );
  return { series, passCourses: calendar("pass"), gradeCourses: calendar("grade") };
}
