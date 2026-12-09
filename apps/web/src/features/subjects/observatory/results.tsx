"use client";

import { useMemo, useState } from "react";
import { officialGradeCounts, outcomeCourse, outcomes, outcomeTrends, sampleSource, validDistribution, type Outcome } from "@/lib/subjects/academic-outcomes";
import type { ComparisonRow } from "@/lib/subjects/observatory-comparison";
import { percent } from "@/lib/subjects/observatory-visual-model";
import { DetailTable, type DetailColumn } from "./detail-table";
import { Comparison, fmt, format, Metric, Panel, SelectField, SubjectButton, useInspection, type Column } from "./ui";
import styles from "./observatory.module.css";

const categories = [
  ["No presentados", "#53637b"], ["Suspensos", "#a14b59"], ["Aprobados (5–<7)", "#21714c"],
  ["Notables (7–<9)", "#237486"], ["Sobresalientes y matrículas (≥9)", "#6b4aa0"],
] as const;
const officialCategories = [...categories.slice(0, 4).map(([label]) => label), "Sobresalientes", "Matrículas de honor"];
const detailCategories = [...categories.slice(0, 4).map(([label]) => label), "Notas ≥9"];
const percentage = (label: string): DetailColumn => ({ label, kind: "percent" });
const number = (label: string): DetailColumn => ({ label, kind: "number" });
const source: DetailColumn = { label: "Fuente", kind: "link" };
const measureColumns: DetailColumn[] = ["Asignatura", "Curso", percentage("Tasa"), number("Casos"), number("Registros"), "Procedencia", source];

function StackedGrades({ row }: { row: Outcome }) {
  const values = row.numbers;
  if (!values || !validDistribution(values.counts, values.n)) return <span aria-label="Sin desglose completo">—</span>;
  const labels = categories.map(([label], i) => `${label}: ${format(percent(values.counts[i], values.n), "%")}`);
  return <div className={styles.gradeStack} role="img" aria-label={labels.join(", ")}>
    {values.counts.map((count, i) => {
      const rate = count * 100 / values.n;
      return count > 0 && <span key={categories[i][0]} style={{ width: `${rate}%`, backgroundColor: categories[i][1] }} title={labels[i]}>
        {rate >= 16 && fmt(Math.round(rate)) + "%"}
      </span>;
    })}
  </div>;
}

function GradeLegend() {
  return <ul className={styles.gradeLegend} aria-label="Categorías de calificación">
    {categories.map(([label, color]) => <li key={label}><i aria-hidden="true" style={{ backgroundColor: color }} />{label}</li>)}
  </ul>;
}

function Methodology() {
  return <details className={styles.methodology}>
    <summary aria-label="Metodología del rendimiento académico" title="Metodología del rendimiento académico">
      <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
        <circle cx="10" cy="10" r="7" /><path d="M10 9v5m0-7V6" />
      </svg>
    </summary>
    <div className={styles.methodologyBody}>
      <strong>Fuentes y denominadores</strong>
      <p>La vista general compara en el último curso oficial disponible para la selección. Cuando no existe, usa el último curso con estimaciones si están habilitadas.</p>
      <p>Para cada asignatura y curso se priorizan los recuentos oficiales. Solo si faltan se permite usar los de la simulación del mismo curso. Las tasas y barras usan el total de registros, incluidos los no presentados.</p>
      <p>Cuando se activa la simulación, la nota media y la desviación típica poblacional se calculan sobre las calificaciones registradas. La tabla detallada identifica la procedencia y enlaza las publicaciones oficiales.</p>
      <p>La evolución requiere al menos dos cursos de una misma procedencia. Los huecos se respetan y cada serie mantiene su fuente.</p>
    </div>
  </details>;
}

const summaryMeasures = [["passed", "Aprobados"], ["failed", "Suspensos"], ["absent", "No presentados"]] as const;

export function Results({ rows, course, showSample }: { rows: ComparisonRow[]; course: string; showSample: boolean }) {
  const period = useMemo(() => outcomeCourse(rows, course, showSample), [rows, course, showSample]);
  const data = useMemo(() => outcomes(rows, period, showSample), [rows, period, showSample]);
  const { active } = useInspection();
  const focus = data.find(({ item }) => item.id === active) ?? data[0];
  const [detail, setDetail] = useState("passed");
  const alternatives = useMemo(() => outcomeTrends(rows, showSample), [rows, showSample]);
  const hasRates = data.some(({ numbers }) => numbers);
  const hasGrades = data.some(({ grade }) => grade !== null);
  const hasBreakdown = data.some(({ numbers }) => numbers && validDistribution(numbers.counts, numbers.n));
  const hasEstimate = data.some(({ numbers }) => numbers?.source === sampleSource);
  const columns: Column<Outcome>[] = [
    ...(hasRates ? summaryMeasures.map(([key, label]): Column<Outcome> => {
      const value = (row: Outcome) => row.numbers ? percent(row.numbers[key], row.numbers.n) : null;
      return { key, label, numeric: true, value, cell: (row) => key === "passed" ? <Metric value={value(row)} suffix="%" max={100} /> : format(value(row), "%") };
    }) : [{ key: "coverage", label: "Disponibilidad", cell: () => "Sin datos en este curso" }]),
    ...(hasGrades ? [{ key: "grade", label: "Nota media", hint: "Estimada · sobre 10", numeric: true, value: (row: Outcome) => row.grade,
      cell: ({ grade, sample }: Outcome) => <Metric value={grade} suffix="/10" n={sample?.graded} /> }] : []),
    ...(hasBreakdown ? [{ key: "distribution", label: "Distribución de calificaciones", hint: "0–100%", wide: true, cell: (row: Outcome) => <StackedGrades row={row} /> }] : []),
    ...(hasRates ? [{ key: "n", label: "Registros", numeric: true, value: (row: Outcome) => row.numbers?.n,
      cell: ({ numbers }: Outcome) => <span className={styles.resultCell}>{format(numbers?.n)}{numbers?.source === sampleSource && <small>{sampleSource}</small>}</span> }] : []),
  ];
  const detailTitle = detail === "high" ? "Calificaciones de 9 o más" : summaryMeasures.find(([key]) => key === detail)?.[1];
  const currentMeasure = detail === "high" || detail === "absent" || detail === "failed" ? detail : "passed";
  return <div className={styles.stack}>
    <div className={`${styles.split} ${styles.resultsSplit}`}>
      <div className={styles.stack}>
        <Comparison title="Rendimiento académico" rows={data} columns={columns} provenance="Según indicador"
          note={period ? `${period} · Tasas sobre el total registrado${hasEstimate ? " · Las filas estimadas se identifican junto al recuento" : ""}.`
            : "Sin resultados disponibles para esta selección."}
          meta={<Methodology />}
          extraFields={["Curso", "Procedencia de tasas y distribución", "Fuente oficial", ...detailCategories.map((label) => `${label} (recuento)`),
            ...(hasGrades ? ["Procedencia nota media", "Observaciones nota media", "Desviación típica"] : [])]}
          extraValues={({ numbers, grade, sample, sd }) => [period, numbers?.source, numbers?.url,
            ...detailCategories.map((_, i) => numbers?.counts[i]), ...(hasGrades ? [grade !== null ? sampleSource : null, sample?.graded, sd] : [])]} />
        {hasBreakdown && <GradeLegend />}
      </div>
      {(hasRates || hasGrades) && focus && <Panel title="Detalle de la asignatura">
        <div className={styles.body}>
          <SubjectButton item={focus.item} />
          {focus.numbers ? <>
            <p className={styles.meta}>{focus.period} · {focus.numbers.source} · {fmt(focus.numbers.n)} registros</p>
            {validDistribution(focus.numbers.counts, focus.numbers.n) && <dl className={styles.inspectorData}>
              {categories.map(([label], i) => <div key={label}><dt>{label}</dt><dd>{format(percent(focus.numbers!.counts[i], focus.numbers!.n), "%")}</dd></div>)}
            </dl>}
            {focus.numbers.url && <a href={focus.numbers.url}>Consultar publicación oficial</a>}
          </> : <p className={styles.meta}>Sin tasas ni distribución para este curso.</p>}
        </div>
      </Panel>}
    </div>
    <Evolution data={alternatives} />
    {hasRates && <Panel title="Tablas de rendimiento" meta={<SelectField label="Indicador detallado" value={detail} onChange={setDetail}
      options={[...summaryMeasures, ["high", "Notas ≥9"]]} />}>
      <DetailTable title={`Ver tabla de ${detailTitle?.toLowerCase()}`} columns={measureColumns} rows={() => data.flatMap(({ item, period, numbers, official, sample }) => {
        if (!numbers) return [];
        const n = currentMeasure === "high" ? official ? official.total - official.notPresented : sample?.graded ?? 0 : numbers.n;
        return [[item.name, period, percent(numbers[currentMeasure], n), numbers[currentMeasure], n, numbers.source, numbers.url]];
      })} note={currentMeasure === "high" ? "El porcentaje se calcula sobre las calificaciones registradas." : "El total incluye a quienes no se presentaron."} />
      {hasBreakdown && <DetailTable title="Ver recuentos y porcentajes por calificación"
        columns={["Asignatura", "Categoría", number("Cantidad"), percentage("Porcentaje"), number("Total"), "Curso", "Procedencia", source]}
        rows={() => data.flatMap(({ item, numbers, official, period }) => {
          if (!numbers || !validDistribution(numbers.counts, numbers.n)) return [];
          const counts = official ? officialGradeCounts(official) : numbers.counts;
          const labels = official ? officialCategories : detailCategories;
          return counts.map((count, i) => [item.name, labels[i], count, percent(count, numbers.n), numbers.n, period, numbers.source, numbers.url]);
        })} />}
      {hasGrades && <DetailTable title="Ver nota media y dispersión"
        columns={["Asignatura", "Curso", number("Media /10"), number("Desviación típica"), number("Calificaciones"), "Procedencia"]}
        rows={() => data.filter(({ grade }) => grade !== null).map(({ item, period, grade, sd, sample }) =>
          [item.name, period, grade, sd, sample?.graded, sampleSource])} />}
    </Panel>}
  </div>;
}

function Evolution({ data }: { data: ReturnType<typeof outcomeTrends> }) {
  const [chosen, setChosen] = useState<"pass" | "grade">("pass");
  const hasPass = data.series.some((row) => row.pass.length >= 2);
  const hasGrade = data.series.some((row) => row.grade.length >= 2);
  const mode = chosen === "grade" && hasGrade || !hasPass ? "grade" : "pass";
  const courses = mode === "pass" ? data.passCourses : data.gradeCourses;
  const max = mode === "pass" ? 100 : 10;
  const rows = data.series.filter((row) => row[mode].length >= 2);
  if (!rows.length) return null;
  const unit = mode === "pass" ? "%" : "/10";
  const label = mode === "pass" ? "Aprobados por curso" : "Nota media por curso";
  const columns: Column<typeof rows[number]>[] = [
    { key: "trend", label, hint: mode === "pass" ? "Escala 0–100%" : "Escala 0–10", wide: true, cell: (row) => {
      const values = new Map(row[mode].map((point) => [point.course, point.value]));
      const points = courses.map((course, index) => {
        const value = values.get(course);
        return value == null ? null : { x: 4 + index * 152 / (courses.length - 1), y: 22 - value * 18 / max };
      });
      const description = row[mode].map(({ course, value }) => `${course}: ${format(value, unit)}`).join(", ");
      return <svg className={styles.spark} viewBox="0 0 160 26" role="img" aria-label={description}><title>{description}</title>
        <path d="M4 23h152" stroke="var(--line)" />
        {points.map((point, index) => {
          const previous = points[index - 1];
          return point && <g key={courses[index]}>{previous && <line x1={previous.x} x2={point.x} y1={previous.y} y2={point.y} stroke="currentColor" strokeWidth="1.5" />}
            <circle cx={point.x} cy={point.y} r="2" fill="currentColor" /></g>;
        })}
      </svg>;
    } },
    { key: "latest", label: "Último valor", numeric: true, value: (row) => [...row[mode]].sort((a, b) => a.course.localeCompare(b.course)).at(-1)?.value,
      cell: (row) => {
        const latest = [...row[mode]].sort((a, b) => a.course.localeCompare(b.course)).at(-1);
        return <span className={styles.resultCell}>{format(latest?.value, unit)}<small>{latest?.course}</small></span>;
      } },
    { key: "source", label: "Procedencia", value: (row) => row[mode][0]?.source, cell: (row) => row[mode][0]?.source },
  ];
  return <div className={styles.stack}>
    <Comparison title="Evolución académica" rows={rows} columns={columns} provenance="Según serie"
      note={`${courses[0]} a ${courses.at(-1)} · Solo asignaturas con al menos dos cursos de la misma procedencia.`}
      meta={hasPass && hasGrade && <SelectField label="Indicador de evolución" value={mode} options={[["pass", "Aprobados"], ["grade", "Nota media"]]}
        onChange={(value) => setChosen(value === "grade" ? "grade" : "pass")} />} />
    <DetailTable title={`Ver observaciones de ${label.toLowerCase()}`} columns={["Asignatura", "Curso", mode === "pass" ? percentage("Aprobados") : number("Nota media /10"), number("Observaciones"), "Procedencia", source]}
      rows={() => rows.flatMap(({ item, ...metrics }) => metrics[mode].map((point) => [item.name, point.course, point.value, point.n, point.source, point.url]))} />
  </div>;
}
