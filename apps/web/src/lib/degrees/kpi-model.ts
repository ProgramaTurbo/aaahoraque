/** Academic-year convention: 2020 is September 2020–June 2021.
 * Credits enrolled include recognized credits; only enrolled - recognized are evaluable.
 * Absolute rates are calculated from longitudinal records, never from the calibration targets.
 */
export const generatorVersion = "academic-trajectories-v1.1";
export const encouragingGeneratorVersion = "academic-encouraging-v1";
export function simulationGeneratorVersion(config: { scenario?: unknown }) {
  return config.scenario === "encouraging" ? encouragingGeneratorVersion : generatorVersion;
}
export const encouragingRanges = { duration: [4, 6], on_time: [70, 90], dropout: [0, 15], performance: [60, 90], employment: [60, 90] } as const;
export const formulaVersion = "degree-kpis-v1";
export const kpiDefinitions = {
  duration: { name: "Duración media de estudios", unit: "years", formula: "Suma de cursos de los graduados / graduados", description: "Duración observada entre quienes se han graduado.", population: "graduation_year" },
  on_time: { name: "Graduación en tiempo previsto", unit: "percent", formula: "Graduados en la duración teórica o antes / nuevos ingresos × 100", description: "Incluye en el denominador a toda la cohorte original.", population: "entry_year" },
  dropout: { name: "Abandono del estudio", unit: "percent", formula: "Salidas confirmadas tras dos cursos sin matrícula / nuevos ingresos × 100", description: "Salida del estudio de origen a la fecha de observación.", population: "entry_year" },
  performance: { name: "Rendimiento académico", unit: "percent", formula: "ECTS superados / ECTS matriculados evaluables × 100", description: "Agregación ponderada por créditos. Excluye créditos reconocidos.", population: "academic_year" },
  employment: { name: "Empleo relacionado a 12 meses", unit: "percent", formula: "Graduados con empleo relacionado / graduados con seguimiento conocido × 100", description: "Estado a los doce meses, con una tolerancia de un mes.", population: "graduation_year" },
} as const;
export type KpiCode = keyof typeof kpiDefinitions;
export type KpiStatus = "available" | "insufficient_data" | "immature_cohort" | "unavailable";
export type AcademicStatus = "active" | "graduated" | "transferred" | "inactive";
export type ExitReason = "degree_change" | "university_exit" | "interruption";
export type Student = {
  id: string; entryYear: number; graduationYear: number | null; academicStatus: AcademicStatus;
  lastEnrolledYear: number | null; exitReason: ExitReason | null;
  latentPreparation: number; latentPersistence: number;
};
export type Enrollment = {
  studentId: string; academicYear: number; creditsEnrolled: number; creditsPassed: number;
  creditsRecognized: number; enrollmentStatus: "enrolled"; creditBlocks?: { id: string; ects: number }[];
};
export type Employment = {
  studentId: string; observationDate: string; monthsSinceGraduation: number;
  employmentStatus: "employed" | "unemployed" | "unknown";
  jobRelatedToDegree: boolean | null; employmentDataKnown: boolean;
};
export type CohortData = {
  entryYear: number; observationEndYear: number; degreeDurationYears: number; totalEcts: number;
  studentCount: number; students: Student[]; enrollments: Enrollment[]; employment: Employment[];
};
export type KpiValue = {
  kpiCode: KpiCode; numerator: number | null; denominator: number | null; value: number | null;
  unit: "years" | "percent"; sampleSize: number; status: KpiStatus; reason: string | null;
  followupKnown: number | null; followupEligible: number | null; followupCoverage: number | null;
  observationEndYear: number; referenceYear: number; population: string;
};
export type KpiSnapshot = KpiValue & {
  theoreticalYears?: number | null;
  id: string; offeringId: string; cohortId: string | null; periodStart: string | null; periodEnd: string | null;
  sourceType: "synthetic" | "official"; sourceReference: string | null; formulaVersion: string;
  simulationRunId: string | null; calculatedAt: string;
};
export type SimulationConfig = {
  scenario: "baseline" | "encouraging";
  cohortSize: number; entryYear: number; observationEndYear: number; degreeDurationYears: number;
  totalEcts: number; defaultAnnualEcts: number; targetAcademicPerformance: number; targetDropoutRate: number;
  targetRelatedEmploymentRate: number; preparationDistribution: { mean: number; spread: number };
  persistenceDistribution: { mean: number; spread: number }; annualProgressVariability: number;
  employmentFollowupCoverage: number; randomSeed: number; minimumSamples: number;
  calibration: { maxAttempts: number; performanceTolerance: number; dropoutTolerance: number; employmentTolerance: number };
  calibrationReference?: string;
};
export function parseSimulationConfig(input: unknown): SimulationConfig {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new Error("Configuración no válida");
  const raw = input as Record<string, unknown>;
  const config = {
    scenario: "baseline", cohortSize: 100, entryYear: 2016, observationEndYear: 2025, degreeDurationYears: 4, totalEcts: 240,
    defaultAnnualEcts: 60, targetAcademicPerformance: 0.8, targetDropoutRate: 0.15,
    targetRelatedEmploymentRate: 0.65, preparationDistribution: { mean: 0.6, spread: 0.2 },
    persistenceDistribution: { mean: 0.7, spread: 0.2 }, annualProgressVariability: 0.12,
    employmentFollowupCoverage: 0.8, randomSeed: 42, minimumSamples: 10,
    ...raw,
    calibration: { maxAttempts: 1, performanceTolerance: 0.08, dropoutTolerance: 0.08, employmentTolerance: 0.1,
      ...(raw.calibration && typeof raw.calibration === "object" ? raw.calibration : {}) },
  } as SimulationConfig;
  if (!["baseline", "encouraging"].includes(config.scenario)) throw new Error("Escenario no válido");
  for (const [key, minimum, maximum] of [
    ["cohortSize", 1, 10000], ["entryYear", 1950, 2100], ["observationEndYear", 1950, 2150],
    ["degreeDurationYears", 1, 10], ["randomSeed", 0, 2147483647], ["minimumSamples", 1, 10000],
  ] as const) {
    const value = config[key];
    if (!Number.isInteger(value) || value < minimum || value > maximum) throw new Error("Valor no válido para " + key);
  }
  if (config.observationEndYear < config.entryYear || config.observationEndYear - config.entryYear > 30) throw new Error("Ventana de observación no válida");
  for (const key of ["totalEcts", "defaultAnnualEcts"] as const) {
    if (!Number.isFinite(config[key]) || config[key] <= 0 || config[key] > 1000) throw new Error("Créditos no válidos");
  }
  if ([config.totalEcts, config.defaultAnnualEcts].some((value) => Math.abs(Math.round(value * 100) - value * 100) > 1e-8)) throw new Error("Los ECTS admiten hasta dos decimales");
  if (config.defaultAnnualEcts > 100) throw new Error("La carga base anual máxima es de 100 ECTS");
  for (const value of [config.targetAcademicPerformance, config.targetDropoutRate, config.targetRelatedEmploymentRate,
    config.employmentFollowupCoverage, config.annualProgressVariability]) {
    if (!Number.isFinite(value) || value < 0 || value > 1) throw new Error("Las probabilidades deben estar entre 0 y 1");
  }
  for (const distribution of [config.preparationDistribution, config.persistenceDistribution]) {
    if (!distribution || !Number.isFinite(distribution.mean) || !Number.isFinite(distribution.spread)
      || distribution.mean < 0 || distribution.mean > 1 || distribution.spread < 0 || distribution.spread > 1) throw new Error("Distribución latente no válida");
  }
  if (!Number.isInteger(config.calibration.maxAttempts) || config.calibration.maxAttempts < 1 || config.calibration.maxAttempts > 12) throw new Error("Número de intentos de calibración no válido");
  for (const value of [config.calibration.performanceTolerance, config.calibration.dropoutTolerance, config.calibration.employmentTolerance]) {
    if (!Number.isFinite(value) || value < 0 || value > 1) throw new Error("Tolerancia de calibración no válida");
  }
  return config;
}
const clamp = (value: number) => Math.max(0, Math.min(1, value));
// Source credits have two decimal places. Sum integer hundredths to avoid binary-float drift;
// KPI ratios retain full precision and are rounded only by the presentation layer.
const sumCredits = (rows: Enrollment[], credit: (row: Enrollment) => number) =>
  rows.reduce((sum, row) => sum + Math.round(credit(row) * 100), 0) / 100;
export function createSeededRandom(seed: number) {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let value = Math.imul(state ^ state >>> 15, 1 | state);
    value ^= value + Math.imul(value ^ value >>> 7, 61 | value);
    return ((value ^ value >>> 14) >>> 0) / 4294967296;
  };
}
function observationDate(academicYear: number) { return String(academicYear + 1) + "-06-30"; }
export function confirmedStudyExit(student: Student, enrollments: Enrollment[], observationEndYear: number) {
  if (student.graduationYear !== null && student.graduationYear <= observationEndYear) return false;
  const last = enrollments.filter((row) => row.studentId === student.id && row.academicYear <= observationEndYear)
    .reduce((year, row) => Math.max(year, row.academicYear), student.entryYear - 1);
  return observationEndYear - last >= 2;
}
export function validateCohort(data: CohortData) {
  const errors: string[] = [];
  if (data.studentCount !== data.students.length) errors.push("Tamaño de cohorte inconsistente");
  if (data.observationEndYear < data.entryYear || data.degreeDurationYears <= 0 || data.totalEcts <= 0) errors.push("Ventana o duración no válida");
  const students = new Map(data.students.map((student) => [student.id, student]));
  if (students.size !== data.students.length) errors.push("Estudiante duplicado");
  const seenEnrollments = new Set<string>();
  const progress = new Map<string, number>();
  const creditedBlocks = new Set<string>();
  const last = new Map<string, number>();
  for (const row of data.enrollments) {
    const student = students.get(row.studentId);
    const key = row.studentId + ":" + row.academicYear;
    if (!student || seenEnrollments.has(key)) { errors.push("Matrícula duplicada o sin estudiante"); continue; }
    seenEnrollments.add(key);
    if (![row.creditsEnrolled, row.creditsPassed, row.creditsRecognized].every(Number.isFinite)
      || row.creditsEnrolled <= 0 || row.creditsRecognized < 0 || row.creditsPassed < 0
      || row.creditsRecognized > row.creditsEnrolled || row.creditsPassed > row.creditsEnrolled - row.creditsRecognized + 1e-8) errors.push("Créditos no válidos");
    if (row.academicYear < student.entryYear || row.academicYear > data.observationEndYear) errors.push("Matrícula fuera del seguimiento");
    if (student.graduationYear !== null && row.academicYear > student.graduationYear) errors.push("Matrícula posterior a graduación");
    if (row.creditBlocks) {
      const total = row.creditBlocks.reduce((sum, block) => sum + block.ects, 0);
      if (Math.abs(total - row.creditsPassed) > 1e-8) errors.push("Bloques de créditos inconsistentes");
      for (const block of row.creditBlocks) {
        const blockKey = student.id + ":" + block.id;
        if (creditedBlocks.has(blockKey) || !Number.isFinite(block.ects) || block.ects <= 0) errors.push("Bloque de créditos repetido o inválido");
        creditedBlocks.add(blockKey);
      }
    }
    progress.set(student.id, (progress.get(student.id) ?? 0) + row.creditsPassed + row.creditsRecognized);
    last.set(student.id, Math.max(last.get(student.id) ?? student.entryYear - 1, row.academicYear));
  }
  for (const student of data.students) {
    const passed = progress.get(student.id) ?? 0;
    if (student.entryYear !== data.entryYear) errors.push("Ingreso fuera de la cohorte");
    if ((student.academicStatus === "graduated") !== (student.graduationYear !== null)) errors.push("Estado y graduación incompatibles");
    if (student.graduationYear !== null && (student.graduationYear < student.entryYear || student.graduationYear > data.observationEndYear || passed + 1e-8 < data.totalEcts)) errors.push("Graduación sin créditos o fuera de observación");
    if (passed > data.totalEcts + 1e-8) errors.push("Progreso acumulado duplicado");
    if ((last.get(student.id) ?? null) !== student.lastEnrolledYear) errors.push("Última matrícula inconsistente");
    if (["inactive", "transferred"].includes(student.academicStatus) && data.observationEndYear - (last.get(student.id) ?? student.entryYear - 1) < 2) errors.push("Salida confirmada prematura");
    if (student.academicStatus === "active" && data.observationEndYear - (last.get(student.id) ?? student.entryYear - 1) >= 2) errors.push("Estado activo incompatible con salida confirmada");
    if (![student.latentPreparation, student.latentPersistence].every((value) => Number.isFinite(value) && value >= 0 && value <= 1)) errors.push("Variable latente fuera de rango");
  }
  const seenEmployment = new Set<string>();
  for (const row of data.employment) {
    const student = students.get(row.studentId);
    const key = row.studentId + ":" + row.observationDate;
    if (!student || student.graduationYear === null || seenEmployment.has(key)) { errors.push("Seguimiento laboral inválido o duplicado"); continue; }
    seenEmployment.add(key);
    const graduationDate = new Date(observationDate(student.graduationYear) + "T00:00:00Z");
    const date = new Date(row.observationDate + "T00:00:00Z");
    const months = (date.getUTCFullYear() - graduationDate.getUTCFullYear()) * 12 + date.getUTCMonth() - graduationDate.getUTCMonth();
    if (!Number.isFinite(date.getTime()) || months !== row.monthsSinceGraduation || months < 1 || row.observationDate > observationDate(data.observationEndYear)) errors.push("Fecha laboral incoherente");
    if (!row.employmentDataKnown && (row.employmentStatus !== "unknown" || row.jobRelatedToDegree !== null)) errors.push("Desconocimiento laboral incoherente");
    if (row.employmentDataKnown && (row.employmentStatus === "unknown" || row.employmentStatus === "employed" && row.jobRelatedToDegree === null)) errors.push("Seguimiento laboral incompleto marcado como conocido");
    if (row.employmentStatus !== "employed" && row.jobRelatedToDegree !== null) errors.push("Relación laboral sin empleo");
  }
  return [...new Set(errors)];
}
function metric(data: CohortData, code: KpiCode, numerator: number, denominator: number, samples: number,
  referenceYear: number, minimumSamples: number, immature = false): KpiValue {
  const status: KpiStatus = immature ? "immature_cohort" : denominator === 0 ? "unavailable" : samples < minimumSamples ? "insufficient_data" : "available";
  const value = status === "available" ? numerator / denominator * (code === "duration" ? 1 : 100) : null;
  if (value !== null && (!Number.isFinite(value) || value < 0 || code !== "duration" && value > 100 || code === "duration" && value <= 0)) throw new Error("Indicador fuera de rango");
  return { kpiCode: code, numerator, denominator, value, unit: kpiDefinitions[code].unit, sampleSize: samples,
    status, reason: immature ? "Seguimiento insuficiente de la cohorte" : denominator === 0 ? "Sin observaciones válidas" : samples < minimumSamples ? "Muestra inferior al mínimo configurado" : null,
    followupKnown: null, followupEligible: null, followupCoverage: null,
    observationEndYear: data.observationEndYear, referenceYear, population: kpiDefinitions[code].population };
}
export function calculateKpis(data: CohortData, minimumSamples = 1): KpiValue[] {
  const errors = validateCohort(data);
  if (errors.length) throw new Error(errors.join("; "));
  const graduated = data.students.filter((student) => student.graduationYear !== null);
  const mature = data.observationEndYear >= data.entryYear + data.degreeDurationYears - 1;
  const duration = metric(data, "duration", graduated.reduce((sum, student) => sum + student.graduationYear! - student.entryYear + 1, 0),
    graduated.length, graduated.length, data.entryYear, minimumSamples, !graduated.length && !mature);
  duration.population = "entry_year";
  const onTime = metric(data, "on_time", graduated.filter((student) => student.graduationYear! - student.entryYear + 1 <= data.degreeDurationYears).length,
    data.studentCount, data.studentCount, data.entryYear, minimumSamples, !mature);
  const dropout = metric(data, "dropout", data.students.filter((student) => student.graduationYear === null && data.observationEndYear - (student.lastEnrolledYear ?? student.entryYear - 1) >= 2).length,
    data.studentCount, data.studentCount, data.entryYear, minimumSamples, data.observationEndYear < data.entryYear + 2);
  const performance = metric(data, "performance", sumCredits(data.enrollments, (row) => row.creditsPassed),
    sumCredits(data.enrollments, (row) => row.creditsEnrolled - row.creditsRecognized), new Set(data.enrollments.map((row) => row.studentId)).size,
    data.entryYear, minimumSamples);
  performance.population = "entry_year";
  const eligible = graduated.filter((student) => student.graduationYear! + 1 <= data.observationEndYear);
  const employmentByStudent = new Map<string, Employment[]>();
  for (const row of data.employment) {
    const rows = employmentByStudent.get(row.studentId) ?? [];
    rows.push(row); employmentByStudent.set(row.studentId, rows);
  }
  const observations = eligible.flatMap((student) => {
    const rows = (employmentByStudent.get(student.id) ?? []).filter((row) => Math.abs(row.monthsSinceGraduation - 12) <= 1)
      .sort((a, b) => Math.abs(a.monthsSinceGraduation - 12) - Math.abs(b.monthsSinceGraduation - 12) || b.observationDate.localeCompare(a.observationDate));
    return rows[0] ? [rows[0]] : [];
  }).filter((row) => row.employmentDataKnown);
  const employment = metric(data, "employment", observations.filter((row) => row.employmentStatus === "employed" && row.jobRelatedToDegree === true).length,
    observations.length, observations.length, data.entryYear, minimumSamples, graduated.length > 0 && eligible.length === 0);
  employment.population = "entry_year";
  employment.followupKnown = observations.length;
  employment.followupEligible = eligible.length;
  employment.followupCoverage = eligible.length ? 100 * observations.length / eligible.length : null;
  if (eligible.length && !observations.length) employment.reason = "Sin datos laborales conocidos a 12 meses";
  return [duration, onTime, dropout, performance, employment];
}
export function calculateHistory(data: CohortData, minimumSamples = 1): KpiValue[] {
  const values: KpiValue[] = [];
  for (let year = data.entryYear; year <= data.observationEndYear; year++) {
    const rows = data.enrollments.filter((row) => row.academicYear === year);
    values.push(metric(data, "performance", sumCredits(rows, (row) => row.creditsPassed),
      sumCredits(rows, (row) => row.creditsEnrolled - row.creditsRecognized), new Set(rows.map((row) => row.studentId)).size, year, minimumSamples));
    const graduates = data.students.filter((student) => student.graduationYear === year);
    const graduateIds = new Set(graduates.map(({ id }) => id));
    const duration = metric(data, "duration", graduates.reduce((sum, student) => sum + year - student.entryYear + 1, 0), graduates.length, graduates.length, year, minimumSamples);
    values.push(duration);
    const cohort = { ...data, studentCount: graduates.length, students: graduates, enrollments: data.enrollments.filter((row) => graduateIds.has(row.studentId)),
      employment: data.employment.filter((row) => graduateIds.has(row.studentId)) };
    const promoted = calculateKpis(cohort, minimumSamples)[4];
    values.push({ ...promoted, referenceYear: year, population: "graduation_year" });
  }
  return values;
}
export function simulateCohort(config: SimulationConfig): CohortData {
  const random = createSeededRandom(config.randomSeed);
  const students: Student[] = [], enrollments: Enrollment[] = [], employment: Employment[] = [];
  const latent = (distribution: { mean: number; spread: number }) => clamp(distribution.mean + (random() + random() + random() - 1.5) * distribution.spread);
  for (let index = 0; index < config.cohortSize; index++) {
    const preparation = latent(config.preparationDistribution);
    const persistence = clamp(0.2 * preparation + 0.8 * latent(config.persistenceDistribution));
    // A shared preparation variable determines sustained progress, not independent KPI draws.
    // The prepared group passes its annual load; other students can fail, delay or leave.
    const supported = config.scenario === "encouraging" && preparation >= 0.65;
    const student: Student = { id: "student-" + index, entryYear: config.entryYear, graduationYear: null, academicStatus: "active",
      lastEnrolledYear: null, exitReason: null, latentPreparation: preparation, latentPersistence: persistence };
    let accumulated = 0, missed = 0;
    for (let year = config.entryYear; year <= config.observationEndYear; year++) {
      const hazard = 1 - Math.pow(1 - config.targetDropoutRate, 1 / config.degreeDurationYears);
      const skips = year > config.entryYear && random() < clamp(hazard * (1.5 - persistence) * (missed ? 5 : 1));
      if (skips) {
        missed++;
        if (missed >= 2) {
          student.academicStatus = random() < 0.3 ? "transferred" : "inactive";
          student.exitReason = student.academicStatus === "transferred" ? "degree_change" : "university_exit";
          break;
        }
        continue;
      }
      missed = 0;
      const remaining = Math.max(0, config.totalEcts - accumulated);
      const plannedYears = config.degreeDurationYears > 4 && preparation > 0.88 ? config.degreeDurationYears - 1 : config.degreeDurationYears;
      const annualLoad = config.scenario === "encouraging" ? Math.min(120, Math.ceil(config.totalEcts / plannedYears * 100) / 100)
        : config.defaultAnnualEcts * (0.9 + random() * 0.3);
      const enrolled = Math.min(remaining, Math.round(annualLoad * 100) / 100);
      const momentum = accumulated / config.totalEcts;
      const success = config.scenario === "encouraging" ? supported ? 1 : clamp(config.targetAcademicPerformance * .35 + .08 * preparation)
        : clamp(config.targetAcademicPerformance + 0.35 * (preparation - 0.5) + 0.08 * momentum
          + (random() * 2 - 1) * config.annualProgressVariability);
      const creditBlocks: { id: string; ects: number }[] = [];
      let passed = 0;
      for (let evaluated = 0; evaluated < enrolled - 1e-8; evaluated = Math.round((evaluated + 6) * 100) / 100) {
        const credits = Math.round(Math.min(6, enrolled - evaluated) * 100) / 100;
        if (random() < success) {
          creditBlocks.push({ id: "credit-" + Math.round((accumulated + passed) * 100), ects: credits });
          passed = Math.round((passed + credits) * 100) / 100;
        }
      }
      enrollments.push({ studentId: student.id, academicYear: year, creditsEnrolled: enrolled, creditsPassed: passed, creditsRecognized: 0, enrollmentStatus: "enrolled", creditBlocks });
      accumulated = Math.round((accumulated + passed) * 100) / 100;
      student.lastEnrolledYear = year;
      if (accumulated + 1e-8 >= config.totalEcts) {
        student.graduationYear = year;
        student.academicStatus = "graduated";
        break;
      }
    }
    if (student.graduationYear !== null && student.graduationYear + 1 <= config.observationEndYear) {
      const known = random() < config.employmentFollowupCoverage;
      const employmentChance = clamp(Math.max(0.85, config.targetRelatedEmploymentRate) + 0.1 * (preparation - 0.5));
      const employed = known && random() < employmentChance;
      const related = employed ? random() < clamp(config.targetRelatedEmploymentRate / Math.max(employmentChance, 0.01)) : null;
      employment.push({ studentId: student.id, observationDate: observationDate(student.graduationYear + 1), monthsSinceGraduation: 12,
        employmentStatus: !known ? "unknown" : employed ? "employed" : "unemployed", jobRelatedToDegree: related, employmentDataKnown: known });
    }
    students.push(student);
  }
  const data = { entryYear: config.entryYear, observationEndYear: config.observationEndYear, degreeDurationYears: config.degreeDurationYears,
    totalEcts: config.totalEcts, studentCount: config.cohortSize, students, enrollments, employment };
  const errors = validateCohort(data);
  if (errors.length) throw new Error(errors.join("; "));
  return data;
}
export function calibrateSimulation(input: SimulationConfig) {
  if (input.scenario === "encouraging") return calibrateEncouraging(input);
  let config = structuredClone(input);
  const attempts: { attempt: number; performance: number | null; dropout: number | null; employment: number | null; withinTolerance: boolean }[] = [];
  let data = simulateCohort(config);
  for (let attempt = 1; attempt <= input.calibration.maxAttempts; attempt++) {
    data = simulateCohort(config);
    const kpis = calculateKpis(data, 1);
    const achieved = (code: KpiCode) => kpis.find((item) => item.kpiCode === code)?.value ?? null;
    const performance = achieved("performance"), dropout = achieved("dropout"), employment = achieved("employment");
    const matches = (actual: number | null, target: number, tolerance: number) => actual !== null && Math.abs(actual / 100 - target) <= tolerance;
    const withinTolerance = matches(performance, input.targetAcademicPerformance, input.calibration.performanceTolerance)
      && matches(dropout, input.targetDropoutRate, input.calibration.dropoutTolerance)
      && matches(employment, input.targetRelatedEmploymentRate, input.calibration.employmentTolerance);
    attempts.push({ attempt, performance, dropout, employment, withinTolerance });
    if (withinTolerance || attempt === input.calibration.maxAttempts) break;
    config = { ...config,
      targetAcademicPerformance: clamp(config.targetAcademicPerformance + 0.5 * (input.targetAcademicPerformance - (performance ?? 0) / 100)),
      targetDropoutRate: dropout === null ? config.targetDropoutRate : clamp(config.targetDropoutRate + 0.5 * (input.targetDropoutRate - dropout / 100)),
      targetRelatedEmploymentRate: employment === null ? config.targetRelatedEmploymentRate : clamp(config.targetRelatedEmploymentRate + 0.5 * (input.targetRelatedEmploymentRate - employment / 100)),
    };
  }
  return { data, effectiveConfig: config, attempts, converged: attempts[attempts.length - 1].withinTolerance };
}

function calibrateEncouraging(input: SimulationConfig) {
  let config = structuredClone(input), data = simulateCohort(config);
  const attempts = [];
  for (let attempt = 1; attempt <= input.calibration.maxAttempts; attempt++) {
    data = simulateCohort(config);
    const kpis = calculateKpis(data, input.minimumSamples);
    const value = (code: KpiCode) => kpis.find((item) => item.kpiCode === code)!.value;
    const checks = kpis.map((item) => ({ kpiCode: item.kpiCode, value: item.value, status: item.status,
      range: encouragingRanges[item.kpiCode], withinRange: item.value === null ? null : item.value >= encouragingRanges[item.kpiCode][0] && item.value <= encouragingRanges[item.kpiCode][1] }));
    const withinTolerance = checks.every((item) => item.withinRange === true);
    const performance = value("performance"), dropout = value("dropout"), employment = value("employment"), onTime = value("on_time"), duration = value("duration");
    attempts.push({ attempt, performance, dropout, employment, onTime, duration, withinTolerance, checks });
    // More attempts cannot create missing observation years. Stop if every evaluable KPI fits.
    if (checks.filter((item) => item.withinRange !== null).every((item) => item.withinRange)
      || attempt === input.calibration.maxAttempts) break;
    let mean = config.preparationDistribution.mean;
    if (onTime !== null && (onTime < 70 || onTime > 90)) mean += .12 * (.8 - onTime / 100);
    if (performance !== null && performance > 90) mean -= .015;
    config = { ...config, preparationDistribution: { ...config.preparationDistribution, mean: clamp(mean) },
      targetAcademicPerformance: performance !== null && performance < 60 ? clamp(config.targetAcademicPerformance + .1) : config.targetAcademicPerformance,
      targetDropoutRate: dropout !== null && dropout > 15 ? config.targetDropoutRate / 2 : config.targetDropoutRate,
      targetRelatedEmploymentRate: employment !== null && (employment < 60 || employment > 90)
        ? clamp(config.targetRelatedEmploymentRate + .5 * (.75 - employment / 100)) : config.targetRelatedEmploymentRate,
    };
  }
  return { data, effectiveConfig: config, attempts, converged: attempts.at(-1)!.withinTolerance };
}
