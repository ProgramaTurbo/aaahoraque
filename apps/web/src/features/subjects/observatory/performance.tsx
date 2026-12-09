"use client";

import { useMemo, useState } from "react";
import { academicCalendar, type ComparisonRow } from "@/lib/subjects/observatory-comparison";
import { mergeSample, type ObservatoryHistory } from "@/lib/subjects/observatory-history";
import { percent, ratio } from "@/lib/subjects/observatory-visual-model";
import { Comparison, Empty, fmt, format, Heat, Metric, Panel, Source, SubjectButton, useInspection, type Column } from "./ui";
import { DetailTable } from "./detail-table";
import styles from "./observatory.module.css";

type Trend = { course: string; value: number | null };

function useTrends(rows: ComparisonRow[]) {
  return useMemo(() => {
    const courses = academicCalendar(rows.flatMap(({ historyRows }) => historyRows.map(({ course }) => course)));
    const byId = new Map(rows.map(({ item, historyRows }) => [item.id, courses.map((course): Trend => ({
      course, value: mergeSample(historyRows.filter((entry) => entry.course === course)).n || null,
    }))]));
    const max = Math.max(1, ...[...byId.values()].flatMap((series) => series.map(({ value }) => value ?? 0)));
    return { byId, courses, max };
  }, [rows]);
}

function Sparkline({ series, max }: { series: Trend[]; max: number }) {
  if (!series.some(({ value }) => value !== null)) return <span aria-label="Sin series disponibles">—</span>;
  const points = series.map(({ value }, index) => ({ x: series.length > 1 ? 3 + index * 94 / (series.length - 1) : 50, y: value === null ? null : 23 - value * 20 / max }));
  const description = series.map(({ course, value }) => `${course}: ${format(value)}`).join(", ");
  return <svg className={styles.spark} viewBox="0 0 100 26" role="img" aria-label={`Registros simulados por curso. ${description}`}>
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

const interestLabels: Record<string, string> = {
  datos: "Datos", computacion: "Computación", software: "Software", infraestructura: "Infraestructura", general: "General",
};
const nameReason = (reason: string) => reason.replaceAll("_", " ");

export function Experience({ rows, history, sampleCourse, enabled }: {
  rows: ComparisonRow[]; history: ObservatoryHistory; sampleCourse: string; enabled: boolean;
}) {
  const trends = useTrends(rows);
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
    { key: "trend", label: "Elecciones por curso", hint: `0–${fmt(trends.max)} registros`, cell: ({ item }) => <Sparkline series={trends.byId.get(item.id) ?? []} max={trends.max} /> },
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

  const period = sampleCourse === "all" ? "Todos los cursos" : sampleCourse;
  const source = "Estimación simulada";

  return <div className={styles.stack}>
    <div className={styles.split}>
      <Comparison title="Valoración y disposición a repetir" note="Cada indicador usa sus propias respuestas válidas."
        rows={rows} columns={metrics} provenance="Simulado" meta={<Source>Simulado</Source>}
        extraFields={["Periodo", "n satisfacción", "n volvería a elegir"]}
        extraValues={({ stats }) => [sampleCourse, stats.satisfactionN, stats.againN]} />
      <Panel title="Lectura de la muestra" note="Registros generados para la simulación histórica.">
        {focus ? <div className={styles.body}><SubjectButton item={focus.item} />
          {(trends.byId.get(focus.item.id) ?? []).some(({ value }) => value !== null) && <details>
            <summary>Registros simulados por curso</summary>
            <dl className={styles.inspectorData}>{trends.byId.get(focus.item.id)?.map(({ course, value }) =>
              <div key={course}><dt>{course}</dt><dd>{format(value)}</dd></div>)}</dl>
          </details>}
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
    <Panel title="Tablas de experiencias">
      <DetailTable title="Ver satisfacción por asignatura" columns={["Asignatura", "Curso", { label: "Satisfacción /5", kind: "number" },
        "Respuestas válidas", "Procedencia"]}
        rows={() => rows.filter(({ satisfaction }) => satisfaction !== null).map(({ item, satisfaction, stats }) =>
          [item.name, period, satisfaction, stats.satisfactionN, source])} />
      <DetailTable title="Ver respuestas sobre volver a elegirla" columns={["Asignatura", "Curso", { label: "Volvería a elegirla", kind: "percent" },
        "Respuestas afirmativas", "Respuestas válidas", "Procedencia"]}
        rows={() => rows.filter(({ again }) => again !== null).map(({ item, again, stats }) =>
          [item.name, period, again, stats.again, stats.againN, source])} />
      {reasonCols.length > 0 && <DetailTable title="Ver recuentos por motivo de elección"
        columns={["Asignatura", "Motivo", "Cantidad", "Total con motivo", { label: "Porcentaje", kind: "percent" }, "Curso", "Procedencia"]}
        rows={() => reasonRows.filter((row) => row.total > 0).flatMap(({ item, counts, total }) =>
          reasonData.names.map((name) => [item.name, nameReason(name), counts.get(name) ?? 0, total, percent(counts.get(name) ?? 0, total), period, source]))} />}
      {interestCols.length > 0 && <DetailTable title="Ver valoraciones por interés previo"
        columns={["Asignatura", "Interés", { label: "Satisfacción /5", kind: "number" }, "Respuestas válidas", "Curso", "Procedencia"]}
        rows={() => interestRows.flatMap(({ item, statsByInterest }) => [...statsByInterest].map(([key, stats]) =>
          [item.name, interestLabels[key] ?? key, ratio(stats.satisfaction, stats.satisfactionN), stats.satisfactionN, period, source]))} />}
      {trends.courses.length > 0 && <DetailTable title="Ver elecciones por curso académico"
        columns={["Asignatura", "Curso", "Registros", "Procedencia"]} rows={() => rows.flatMap(({ item }) =>
          (trends.byId.get(item.id) ?? []).filter(({ value }) => value !== null).map(({ course, value }) => [item.name, course, value, source]))} />}
    </Panel>
  </div>;
}
