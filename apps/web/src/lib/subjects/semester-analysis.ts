import { selectionCredits, type DecisionDraft, type DecisionSubject, type OfficialEvidence, type Period } from "./decision";
import { methods, topics, technologies } from "./guide-signals";
import { comparisonRows, indexHistory, weeklyLoad, type ComparisonRow } from "./observatory-comparison";
import type { ObservatoryHistory } from "./observatory-history";
import { percent, ratio } from "./observatory-visual-model";
import type { SubjectPreferences } from "./progress";

export type DraftForm = DecisionDraft & { id?: string; version: number; updatedAt?: string };
export type ScenarioForm = DraftForm & { name: string; preferences: SubjectPreferences };
export type SavedDecision = DraftForm & { id: string; kind: "draft" | "scenario"; name: string | null; preferences: SubjectPreferences | null };
export type Semester = "1" | "2";

export const semesterOptions = [["1", "Primer semestre"], ["2", "Segundo semestre"], ["annual", "Curso completo"]] as const;
export const validTarget = (value: number) => Number.isInteger(value) && value >= 1 && value <= 120;
export const signed = (value: number, format: (value: number) => string) => value > 0 ? "+" + format(value) : value < 0 ? "−" + format(-value) : "0";
export const numericalDifference = (a: number, b: number) => Math.round((a - b) * 100) / 100;

export function academicPeriod(item: DecisionSubject) {
  return item.semester === "1" || item.semester === "2" || item.semester === "annual" ? item.semester : "unknown";
}

export function evidenceCourses(evidence: OfficialEvidence[], history: ObservatoryHistory) {
  return [...new Set([...evidence.flatMap((item) => item.grades.map((row) => row.course)), ...history.stats.map((row) => row.course)])].sort().reverse();
}

function citations(row: ComparisonRow) {
  const guide = row.proof?.guide;
  const program = guide?.program.trim() ?? "";
  const teaching = [guide?.assessment, guide?.activities].filter((text) => text?.trim()).join(" ");
  return {
    program: Boolean(program),
    teaching: Boolean(teaching),
    themes: topics.filter(({ pattern }) => pattern.test(program)).map(({ name }) => name),
    tech: technologies.filter(({ pattern }) => pattern.test(program)).map(({ name }) => name),
    methods: methods.filter(({ pattern }) => pattern.test(teaching)).map(({ name }) => name),
  };
}

export function planningRows(subjects: DecisionSubject[], evidence: OfficialEvidence[], history: ObservatoryHistory, course: string) {
  const official = course === "all" ? evidence.flatMap(({ grades }) => grades.map(({ course }) => course)).sort().at(-1) : course;
  const guides = new Map(evidence.map((entry) => [entry.subjectId, entry]));
  const mentions = new Map<string, Set<string>>();
  for (const { subjectId, name } of history.mentions) {
    const subjectMentions = mentions.get(subjectId) ?? new Set<string>();
    subjectMentions.add(name);
    mentions.set(subjectId, subjectMentions);
  }
  return comparisonRows(subjects, guides, indexHistory(history), official, course).map((row) => ({
    ...row, signals: citations(row), mentions: [...(mentions.get(row.item.id) ?? [])],
  }));
}
export type PlanningRow = ReturnType<typeof planningRows>[number];

export function rowsForPeriod(rows: PlanningRow[], period: Period, year = "all") {
  return rows.filter(({ item }) => (year === "all" || String(item.year ?? "unknown") === year) &&
    (period === "annual" || item.semester === period || item.semester === "annual"));
}

function tally<T extends { item: DecisionSubject }>(rows: T[], key: (row: T) => string) {
  const groups = new Map<string, { count: number; credits: number }>();
  for (const row of rows) {
    const value = key(row);
    const group = groups.get(value) ?? { count: 0, credits: 0 };
    groups.set(value, { count: group.count + 1, credits: numericalDifference(group.credits, -row.item.ects) });
  }
  return groups;
}

export function summarizePlan(rows: PlanningRow[], completed: ReadonlySet<string>) {
  const known = rows.filter(({ official }) => official !== undefined);
  const official = known.reduce((sum, { official }) => ({
    n: sum.n + official!.total, passed: sum.passed + official!.passed, absent: sum.absent + official!.notPresented,
  }), { n: 0, passed: 0, absent: 0 });
  const sample = rows.reduce((sum, { stats }) => ({
    n: sum.n + stats.n, passed: sum.passed + stats.passed, absent: sum.absent + stats.absent,
    gradeSum: sum.gradeSum + stats.gradeSum, graded: sum.graded + stats.graded,
    difficulty: sum.difficulty + stats.difficulty, difficultyN: sum.difficultyN + stats.difficultyN,
    satisfaction: sum.satisfaction + stats.satisfaction, satisfactionN: sum.satisfactionN + stats.satisfactionN,
  }), { n: 0, passed: 0, absent: 0, gradeSum: 0, graded: 0, difficulty: 0, difficultyN: 0, satisfaction: 0, satisfactionN: 0 });
  return {
    credits: selectionCredits(rows.map(({ item }) => item)), count: rows.length,
    official: {
      pass: percent(official.passed, official.n), absent: percent(official.absent, official.n), n: official.n, covered: known.length,
    },
    sample: {
      grade: ratio(sample.gradeSum, sample.graded), graded: sample.graded,
      pass: percent(sample.passed, sample.n), n: sample.n,
      difficulty: ratio(sample.difficulty, sample.difficultyN), difficultyN: sample.difficultyN,
      satisfaction: ratio(sample.satisfaction, sample.satisfactionN), satisfactionN: sample.satisfactionN,
      covered: rows.filter(({ stats }) => stats.n > 0).length,
      coveredDifficulty: rows.filter(({ difficulty }) => difficulty !== null).length,
      coveredSatisfaction: rows.filter(({ satisfaction }) => satisfaction !== null).length,
    },
    superadas: rows.filter(({ item }) => completed.has(item.id)),
    noOffer: rows.filter(({ item }) => item.knownUnavailable),
    unknown: rows.filter(({ item }) => academicPeriod(item) === "unknown"),
    types: tally(rows, ({ item }) => item.type ?? "unknown"),
    periods: tally(rows, ({ item }) => academicPeriod(item)),
    docs: {
      covered: rows.filter(({ signals }) => signals.program).length,
      methodologies: rows.filter(({ signals }) => signals.teaching).length,
      themes: new Set(rows.flatMap(({ signals }) => signals.themes)),
      technologies: new Set(rows.flatMap(({ signals }) => signals.tech)),
    },
  };
}

export function planLoad(rows: PlanningRow[], semester: Semester, budget: number | null) {
  const load = weeklyLoad(rows, semester, new Set<string>(), budget ?? 0);
  const unplaced = rows.filter(({ item }) => academicPeriod(item) === "unknown").length;
  const full = load.included.length > 0 && !load.missing && !unplaced;
  return {
    rows: load.included, hours: load.included.length > load.missing ? load.hours : null,
    missing: load.missing, unplaced, full,
    margin: full && budget !== null && load.margin !== null ? numericalDifference(budget, load.hours) : null,
  };
}

export function compositionDifference(reference: PlanningRow[], alternative: PlanningRow[]) {
  const first = new Set(reference.map(({ item }) => item.id));
  const second = new Set(alternative.map(({ item }) => item.id));
  const shared = alternative.filter(({ item }) => first.has(item.id));
  return {
    shared,
    added: alternative.filter(({ item }) => !first.has(item.id)),
    removed: reference.filter(({ item }) => !second.has(item.id)),
    sharedCredits: selectionCredits(shared.map(({ item }) => item)),
  };
}

type Direction = "min" | "max";
export type DominanceCriterion<T> = { label: string; direction: Direction; value: (option: T) => number | null };

export function dominance<T>(options: T[], criteria: DominanceCriterion<T>[]) {
  if (criteria.length < 2) return [];
  const scores = options.map((option) => ({ option, values: criteria.map(({ value }) => value(option)) }));
  return scores.flatMap((candidate) => {
    if (candidate.values.some((value) => value === null)) return [{ option: candidate.option, missing: true, by: [] as T[] }];
    const by = scores.filter((other) => {
      if (other === candidate || other.values.some((value) => value === null)) return false;
      const improvements = criteria.map(({ direction }, i) => (other.values[i]! - candidate.values[i]!) * (direction === "min" ? -1 : 1));
      return improvements.every((delta) => delta >= -1e-8) && improvements.some((delta) => delta > 1e-8);
    }).map(({ option }) => option);
    return [{ option: candidate.option, missing: false, by }];
  });
}
