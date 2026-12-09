"use client";

import { useMemo, useState, type CSSProperties } from "react";
import { academicCalendar, type ComparisonRow } from "@/lib/subjects/observatory-comparison";
import type { OfficialSubjectGrades } from "@/lib/subjects/decision";
import { mergeSample, type ObservatoryHistory } from "@/lib/subjects/observatory-history";
import { percent, ratio } from "@/lib/subjects/observatory-visual-model";
import { Comparison, Empty, fmt, format, Heat, Metric, Panel, Source, SubjectButton, useInspection, type Column } from "./ui";
import styles from "./observatory.module.css";

const categories = [
  ["No presentados", "var(--color-chart-slate)"], ["Suspensos", "var(--color-chart-rose)"],
  ["Aprobados (5–6,99)", "var(--color-chart-green)"], ["Notables", "var(--color-chart-aqua)"],
  ["Sobresalientes", "var(--color-chart-violet)"], ["Matrículas de honor", "var(--color-chart-amber)"],
] as const;
const officialCounts = (row: OfficialSubjectGrades) => [row.notPresented, row.failed, row.pass, row.merit, row.distinction, row.honours];
const sampleCounts = ({ stats }: ComparisonRow) => [stats.low, stats.pass, stats.merit, stats.high];
const gradeCategories = [
  ["Suspensos (<5)", "var(--color-chart-rose)"], ["5 a <7", "var(--color-chart-green)"],
  ["7 a <9", "var(--color-chart-aqua)"], ["9 a 10", "var(--color-chart-violet)"],
] as const;

type Trend = { course: string; value: number | null };
type TrendMode = "official" | "grade" | "count";
const trendLabels: Record<TrendMode, string> = { official: "Tasa de aprobados", grade: "Nota media", count: "Registros simulados" };

function useTrends(rows: ComparisonRow[], mode: TrendMode) {
  return useMemo(() => {
    const courses = academicCalendar(rows.flatMap(({ proof, historyRows }) =>
      mode === "official" ? (proof?.grades ?? []).map(({ course }) => course) : historyRows.map(({ course }) => course)));
    const byId = new Map(rows.map((row) => [row.item.id, courses.map((course): Trend => {
      if (mode === "official") {
        const grade = row.proof?.grades.find((entry) => entry.course === course);
        return { course, value: grade ? percent(grade.passed, grade.total) : null };
      }
      const stats = mergeSample(row.historyRows.filter((entry) => entry.course === course));
      return { course, value: mode === "grade" ? ratio(stats.gradeSum, stats.graded) : stats.n || null };
    })]));
    const max = mode === "official" ? 100 : mode === "grade" ? 10 : Math.max(1, ...[...byId.values()].flatMap((series) => series.map(({ value }) => value ?? 0)));
    return { byId, courses, max };
  }, [rows, mode]);
}

function Sparkline({ series, max, mode }: { series: Trend[]; max: number; mode: TrendMode }) {
  if (!series.some(({ value }) => value !== null)) return <span aria-label="Sin series disponibles">—</span>;
  const points = series.map(({ value }, index) => ({ x: series.length > 1 ? 3 + index * 94 / (series.length - 1) : 50, y: value === null ? null : 23 - value * 20 / max }));
  const description = series.map(({ course, value }) => `${course}: ${format(value, mode === "official" ? "%" : "")}`).join("; ");
  return <svg className={styles.spark} viewBox="0 0 100 26" role="img" aria-label={`${trendLabels[mode]} por curso. ${description}`}>
    <title>{description}</title>
    <path d="M3 23h94" fill="none" stroke="var(--line)" />
    {points.map(({ x, y }, index) => {
      const current = points[index - 1];
      if (y === null) return null;
      return <g key={series[index].course}>
        {current && current.y !== null && <line x1={current.x} y1={current.y} x2={x} y2={y} stroke="currentColor" strokeWidth="1.5" />}
        <circle cx={x} cy={y} r={2.25} fill="currentColor" />
      </g>;
    })}
  </svg>;
}

function trendNote(courses: string[], max: number, unit: string) {
  return courses.length ? `${courses[0]} a ${courses.at(-1)} · 0–${fmt(max)}${unit}` : "Sin serie";
}

function TrendDetails({ series, mode }: { series: Trend[]; mode: TrendMode }) {
  if (!series.length) return null;
  return <details>
    <summary>{trendLabels[mode]} por curso</summary>
    <dl className={styles.inspectorData}>{series.map(({ course, value }) => <div key={course}>
      <dt>{course}</dt><dd>{format(value, mode === "official" ? "%" : "")}</dd>
    </div>)}</dl>
  </details>;
}

function Distribution({ counts, total, labels = categories }: { counts: number[]; total: number; labels?: ReadonlyArray<readonly [string, string]> }) {
  if (!total || counts.reduce((a, b) => a + b, 0) !== total) return <span aria-label="Sin distribución consistente">—</span>;
  const description = labels.map(([label], i) => `${label}: ${counts[i]} de ${total}`).join("; ");
  return <span className={styles.distribution} role="img" aria-label={description} title={description}>
    {counts.map((count, i) => count > 0 && <i key={labels[i][0]} style={{ width: `${count * 100 / total}%`, background: labels[i][1] }} />)}
  </span>;
}

function Legend({ entries }: { entries: ReadonlyArray<readonly [string, string]> }) {
  return <div className={styles.legend}>{entries.map(([label, color]) => <span key={label}>
    <i style={{ "--swatch": color } as CSSProperties} aria-hidden="true" />{label}
  </span>)}</div>;
}

function GradeRange({ mean, sd, n }: { mean: number | null; sd: number | null; n: number }) {
  if (mean === null) return <Metric value={null} />;
  return <div className={styles.inspector}>
    <strong>{fmt(mean)}{sd !== null ? ` ± ${fmt(sd)}` : ""} <small>· n={fmt(n)}</small></strong>
    <svg className={styles.spark} viewBox="0 0 100 26" role="img" aria-label={sd === null ? "Media en escala de 0 a 10" : "Media y una desviación típica en escala de 0 a 10"}>
      <path d="M4 13h92M50 8v10" stroke="var(--line)" strokeWidth="1.5" />
      {sd !== null && <line x1={4 + Math.max(0, mean - sd) * 9.2} x2={4 + Math.min(10, mean + sd) * 9.2}
        y1="13" y2="13" stroke="currentColor" strokeWidth="4" opacity=".52" />}
      <circle cx={4 + mean * 9.2} cy="13" r="3" fill="currentColor" />
    </svg>
  </div>;
}

function GradeInspector({ row, period, series, sample }: { row?: ComparisonRow; period?: string; series: Trend[]; sample: boolean }) {
  return <Panel title={sample ? "Detalle de la simulación" : "Detalle oficial"} meta={<Source kind={sample ? "sample" : "official"}>{sample ? "Simulado" : "Oficial"}</Source>}>
    {!row ? <Empty>Selecciona una asignatura para consultar sus observaciones.</Empty> : <div className={styles.body}>
      <SubjectButton item={row.item} />
      {sample ? row.stats.graded > 0 ? <>
        <p className={styles.meta}>{period} · {fmt(row.stats.graded)} calificaciones</p>
        <dl className={styles.inspectorData}>{gradeCategories.map(([label], i) => <div key={label}>
          <dt>{label}</dt><dd>{fmt(sampleCounts(row)[i])} · {format(percent(sampleCounts(row)[i], row.stats.graded), "%")}</dd>
        </div>)}</dl>
      </> : <p className={styles.meta}>Sin calificaciones simuladas para este periodo.</p> : row.official ? <>
        <p className={styles.meta}>{row.official.course} · {fmt(row.official.total)} registros publicados</p>
        <dl className={styles.inspectorData}>{categories.map(([label], i) => <div key={label}>
          <dt>{label}</dt><dd>{fmt(officialCounts(row.official!)[i])} · {format(percent(officialCounts(row.official!)[i], row.official!.total), "%")}</dd>
        </div>)}</dl>
        <a href={row.official.sourceUrl}>Consultar fuente oficial</a>
      </> : <p className={styles.meta}>Sin resultados oficiales para este periodo.</p>}
      <TrendDetails series={series} mode={sample ? "grade" : "official"} />
    </div>}
  </Panel>;
}

export function Results({ rows, officialCourse, sampleCourse, showSample }: {
  rows: ComparisonRow[]; officialCourse?: string; sampleCourse: string; showSample: boolean;
}) {
  const { active } = useInspection();
  const focus = rows.find(({ item }) => item.id === active) ?? rows[0];
  const officialTrends = useTrends(rows, "official");
  const sampleTrends = useTrends(rows, "grade");
  const [detailSource, setDetailSource] = useState<"official" | "sample">("official");
  const sampleDetails = showSample && detailSource === "sample";
  const getOfficial = (row: ComparisonRow, key: "passed" | "failed" | "notPresented") => row.official ? percent(row.official[key], row.official.total) : null;
  const officialColumns: Column<ComparisonRow>[] = [
    { key: "pass", label: "Aprobados", numeric: true, value: (row) => getOfficial(row, "passed"), cell: (row) => <Metric value={getOfficial(row, "passed")} max={100} suffix="%" /> },
    { key: "fail", label: "Suspensos", numeric: true, value: (row) => getOfficial(row, "failed"), cell: (row) => format(getOfficial(row, "failed"), "%") },
    { key: "absent", label: "No presentados", numeric: true, value: (row) => getOfficial(row, "notPresented"), cell: (row) => format(getOfficial(row, "notPresented"), "%") },
    { key: "count", label: "Registros", hint: "Total", numeric: true, value: (row) => row.official?.total, cell: (row) => format(row.official?.total) },
    { key: "distribution", label: "Distribución", hint: "0–100%", wide: true, cell: ({ official }) => official ? <Distribution counts={officialCounts(official)} total={official.total} /> : "—" },
    { key: "trend", label: "Aprobados por curso", hint: "0–100%", cell: ({ item }) => <Sparkline series={officialTrends.byId.get(item.id) ?? []} max={100} mode="official" /> },
  ];
  const sampleColumns: Column<ComparisonRow>[] = [
    { key: "mean", label: "Media ± σ", hint: "0–10 puntos", numeric: true, value: (row) => row.grade,
      cell: (row) => <GradeRange mean={row.grade} sd={row.deviation} n={row.stats.graded} /> },
    { key: "pass", label: "Aprobados", numeric: true, value: ({ stats }) => percent(stats.passed, stats.n), cell: ({ stats }) => format(percent(stats.passed, stats.n), "%") },
    { key: "absent", label: "No presentados", numeric: true, value: ({ stats }) => percent(stats.absent, stats.n), cell: ({ stats }) => format(percent(stats.absent, stats.n), "%") },
    { key: "excellent", label: "Notas ≥ 9", numeric: true, value: ({ stats }) => percent(stats.high, stats.graded), cell: ({ stats }) => format(percent(stats.high, stats.graded), "%") },
    { key: "records", label: "Registros", numeric: true, value: ({ stats }) => stats.n || null, cell: ({ stats }) => format(stats.n || null) },
    { key: "distribution", label: "Distribución", hint: "Notas registradas", wide: true, cell: (row) => <Distribution counts={sampleCounts(row)} total={row.stats.graded} labels={gradeCategories} /> },
    { key: "trend", label: "Media por curso", hint: "0–10 puntos", cell: ({ item }) => <Sparkline series={sampleTrends.byId.get(item.id) ?? []} max={10} mode="grade" /> },
  ];

  return <div className={styles.stack}>
    <div className={`${styles.split} ${styles.resultsSplit}`}>
      <div className={styles.stack}>
        <Comparison title="Rendimiento académico oficial" rows={rows} columns={officialColumns} provenance="Oficial"
          note={officialCourse ? `${officialCourse} · Tasas sobre el total publicado.` : "Sin periodos oficiales para las asignaturas en vista."}
          meta={<Source kind="official">Oficial</Source>}
          extraFields={["Curso", ...categories.map(([label]) => label + " (recuento)"), "Fuente"]}
          extraValues={({ official }) => official ? [official.course, ...officialCounts(official), official.sourceUrl] : []} />
        {rows.some(({ official }) => official) && <Legend entries={categories} />}
        {officialTrends.courses.length > 0 && <p className={styles.meta}>Evolución oficial en escala común · {trendNote(officialTrends.courses, 100, "%")}. Los huecos indican cursos sin datos.</p>}
      </div>
      <div className={styles.stack}>
        {showSample && <div className={styles.tools} aria-label="Origen del detalle">
          <button type="button" className={styles.button} aria-pressed={!sampleDetails} onClick={() => setDetailSource("official")}>Oficial</button>
          <button type="button" className={styles.button} aria-pressed={sampleDetails} onClick={() => setDetailSource("sample")}>Simulado</button>
        </div>}
        <GradeInspector row={focus} period={sampleCourse === "all" ? "Todos los cursos" : sampleCourse} sample={sampleDetails}
          series={(sampleDetails ? sampleTrends : officialTrends).byId.get(focus?.item.id ?? "") ?? []} />
      </div>
    </div>
    {showSample && <div className={styles.stack}>
      <Comparison title="Resultados de la muestra simulada" rows={rows} columns={sampleColumns} provenance="Simulado"
        meta={<Source kind="sample">Simulado</Source>}
        note="Nota y distribución entre calificaciones registradas. Aprobados y no presentados sobre todos los registros."
        extraFields={["Periodo", "Desviación típica poblacional", "Notas registradas", ...gradeCategories.map(([label]) => label + " (recuento)")]}
        extraValues={(row) => [sampleCourse, row.deviation, row.stats.graded, ...sampleCounts(row)]} />
      <Legend entries={gradeCategories} />
      <p className={styles.meta}>σ describe la dispersión de la muestra. El tramo visual de media ± σ se limita a 0–10. La serie histórica usa todos los cursos disponibles.</p>
    </div>}
  </div>;
}

const interestLabels: Record<string, string> = {
  datos: "Datos", computacion: "Computación", software: "Software", infraestructura: "Infraestructura", general: "General",
};
const nameReason = (reason: string) => reason.replaceAll("_", " ");

export function Experience({ rows, history, sampleCourse, enabled }: {
  rows: ComparisonRow[]; history: ObservatoryHistory; sampleCourse: string; enabled: boolean;
}) {
  const trends = useTrends(rows, "count");
  const { active } = useInspection();
  const focus = rows.find(({ item }) => item.id === active) ?? rows[0];
  const [aggregate, setAggregate] = useState(false);
  const [reasonUnit, setReasonUnit] = useState<"share" | "count">("share");
  const reasonData = useMemo(() => {
    const counts = new Map(rows.map(({ item }) => [item.id, new Map<string, number>()]));
    const totals = new Map<string, number>();
    for (const { subjectId, course, reason, count } of history.reasons) {
      const row = counts.get(subjectId);
      if (!row || (sampleCourse !== "all" && course !== sampleCourse)) continue;
      row.set(reason, (row.get(reason) ?? 0) + count);
      totals.set(reason, (totals.get(reason) ?? 0) + count);
    }
    return { counts, totals, names: [...totals.keys()].sort() };
  }, [rows, history.reasons, sampleCourse]);
  const interests = [...new Set(rows.flatMap(({ sampleRows }) => sampleRows.map(({ interest }) => interest)))].sort();
  if (!enabled) return <Panel title="Experiencia del alumnado"><Empty>{history.stats.length
    ? "Activa los datos simulados para consultar las valoraciones, los motivos y los intereses previos."
    : "Este plan no dispone de datos de experiencias."}</Empty></Panel>;
  const metrics: Column<ComparisonRow>[] = [
    { key: "satisfaction", label: "Satisfacción", hint: "Escala 1–5", numeric: true, value: (row) => row.satisfaction,
      cell: (row) => <Metric value={row.satisfaction} suffix="/5" n={row.stats.satisfactionN} /> },
    { key: "again", label: "Volvería a elegirla", hint: "Respuestas afirmativas", numeric: true, value: (row) => row.again,
      cell: (row) => <Metric value={row.again} suffix="%" max={100} n={row.stats.againN} /> },
    { key: "count", label: "Elecciones registradas", numeric: true, value: (row) => row.stats.n || null, cell: (row) => format(row.stats.n || null) },
    { key: "trend", label: "Elecciones por curso", hint: `0–${fmt(trends.max)} registros`, cell: ({ item }) => <Sparkline series={trends.byId.get(item.id) ?? []} max={trends.max} mode="count" /> },
  ];
  const reasonRows = rows.map((row) => {
    const counts = reasonData.counts.get(row.item.id) ?? new Map<string, number>();
    return { ...row, counts, total: [...counts.values()].reduce((a, b) => a + b, 0) };
  });
  const reasonCols = reasonData.names.map((name): Column<typeof reasonRows[number]> => {
    const count = (row: typeof reasonRows[number]) => row.total ? row.counts.get(name) ?? 0 : null;
    const value = (row: typeof reasonRows[number]) => reasonUnit === "share" ? percent(count(row) ?? 0, row.total) : count(row);
    return { key: name, label: nameReason(name), numeric: true, value, cell: (row) => format(value(row), reasonUnit === "share" ? "%" : "") };
  });
  const interestRows = rows.map((row) => ({
    ...row, statsByInterest: new Map(interests.map((interest) => [interest, mergeSample(row.sampleRows.filter((record) => record.interest === interest))])),
  }));
  const interestCols = interests.map((interest): Column<typeof interestRows[number]> => {
    const value = (row: typeof interestRows[number]) => {
      const stats = row.statsByInterest.get(interest);
      return stats ? ratio(stats.satisfaction, stats.satisfactionN) : null;
    };
    return {
      key: interest, label: interestLabels[interest] ?? interest, value, numeric: true,
      cell: (row) => {
        const score = value(row);
        return <Heat value={score === null ? undefined : (score - 1) / 4}>{format(score)}{score !== null && <small>n={row.statsByInterest.get(interest)?.satisfactionN}</small>}</Heat>;
      },
    };
  });

  return <div className={styles.stack}>
    <div className={styles.split}>
      <Comparison title="Valoración y disposición a repetir" note="Cada indicador usa sus propias respuestas válidas."
        rows={rows} columns={metrics} provenance="Simulado" meta={<Source kind="sample">Simulado</Source>}
        extraFields={["Periodo", "n satisfacción", "n volvería a elegir"]}
        extraValues={({ stats }) => [sampleCourse, stats.satisfactionN, stats.againN]} />
      <Panel title="Lectura de la muestra" note="Registros generados para la simulación histórica.">
        {focus ? <div className={styles.body}><SubjectButton item={focus.item} />
          <p className={styles.meta}>{trendNote(trends.courses, trends.max, "")} registros.</p>
          <TrendDetails series={trends.byId.get(focus.item.id) ?? []} mode="count" />
        </div> : <Empty>Sin asignaturas en esta vista.</Empty>}
      </Panel>
    </div>
    <div className={`${styles.split} ${styles.equal}`}>
      <div className={styles.stack}>
        {reasonCols.length ? <Comparison title="Motivos de elección" note="Un motivo por registro con respuesta. Las cuotas suman el 100% de esas respuestas."
          rows={reasonRows} columns={reasonCols} provenance="Simulado"
          meta={<>
            <button type="button" className={styles.button} onClick={() => setReasonUnit(reasonUnit === "share" ? "count" : "share")}>{reasonUnit === "share" ? "Ver recuentos" : "Ver porcentajes"}</button>
            <button type="button" className={styles.button} aria-pressed={aggregate} onClick={() => setAggregate(!aggregate)}>Total de la vista</button>
          </>}
          extraFields={["Periodo", "Respuestas con motivo"]} extraValues={(row) => [sampleCourse, row.total]} /> :
          <Panel title="Motivos de elección"><Empty>Sin motivos registrados para esta selección y periodo.</Empty></Panel>}
        {aggregate && reasonCols.length > 0 && <Panel title="Motivos en la selección"><div className={styles.body}><dl className={styles.inspectorData}>
          {(() => {
            const total = [...reasonData.totals.values()].reduce((a, b) => a + b, 0);
            return [...reasonData.totals].sort((a, b) => b[1] - a[1]).map(([name, count]) => <div key={name}>
              <dt>{nameReason(name)}</dt><dd>{format(percent(count, total), "%")} · {count}/{total}</dd>
            </div>);
          })()}
        </dl></div></Panel>}
      </div>
      {interestCols.length ? <Comparison title="Satisfacción por interés previo" note="Media de 1 a 5. El tono sigue esa escala y n indica las respuestas válidas."
        rows={interestRows} columns={interestCols} provenance="Simulado"
        extraFields={["Periodo", ...interests.map((interest) => `n · ${interestLabels[interest] ?? interest}`)]}
        extraValues={(row) => [sampleCourse, ...interests.map((interest) => row.statsByInterest.get(interest)?.satisfactionN)]} /> :
        <Panel title="Satisfacción por interés previo"><Empty>Sin valoraciones por interés para esta selección y periodo.</Empty></Panel>}
    </div>
  </div>;
}
