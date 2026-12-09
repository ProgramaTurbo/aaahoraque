"use client";

import { useId, useMemo, useRef, useState, type ReactNode } from "react";
import { semesterName, subjectTypes, type DecisionDraft, type Period } from "@/lib/subjects/decision";
import { academicPeriod, semesterOptions, type PlanningRow } from "@/lib/subjects/semester-analysis";
import { percent } from "@/lib/subjects/observatory-visual-model";
import { normalizeSearch } from "../catalog-search";
import { Panel, SelectField, Empty, Table, Metric, fmt, format, useInspection, type Column } from "../observatory/ui";
import ui from "../observatory/observatory.module.css";
import styles from "./semester.module.css";

export function NumberField({ label, value, max, min = 0, onChange }: {
  label: string; value: number | null; max: number; min?: number; onChange: (value: number | null) => void;
}) {
  const id = useId();
  return <div className={ui.field}><label htmlFor={id}>{label}</label>
    <input id={id} type="number" min={min} max={max} step="1" value={value ?? ""}
      onChange={(event) => {
        const input = event.target;
        const next = input.valueAsNumber;
        if (!input.value) onChange(null);
        else if (Number.isFinite(next)) onChange(next);
      }} onBlur={() => {
        if (value !== null && (value < min || value > max || !Number.isInteger(value))) onChange(Math.min(max, Math.max(min, Math.round(value))));
      }} />
  </div>;
}

export function PeriodField({ label, value, onChange }: { label: string; value: Period; onChange: (value: Period) => void }) {
  return <SelectField label={label} value={value} onChange={(value) => onChange(value as Period)} options={semesterOptions} />;
}

export function CourseField({ courses, course, onChange }: { courses: string[]; course: string; onChange: (value: string) => void }) {
  return courses.length > 0 && <SelectField label="Curso de los datos" value={course} onChange={onChange}
    options={[["all", "Vista general"], ...courses.map((item) => [item, item] as const)]} />;
}

export function planStatus(row: PlanningRow, completed: ReadonlySet<string>) {
  return completed.has(row.item.id) ? "Superada" : "Pendiente";
}

type PickerProps = {
  title: string; rows: PlanningRow[]; plan: DecisionDraft; completed: ReadonlySet<string>; favorites: ReadonlyMap<string, string>;
  pending: boolean; onToggle: (id: string) => void; children?: ReactNode; initialScope?: string;
};

export function PlanSubjectPicker({ title, rows, plan, completed, favorites, pending, onToggle, children, initialScope }: PickerProps) {
  const [scope, setScope] = useState(initialScope ?? (plan.subjectIds.length ? "picked" : "all"));
  const [query, setQuery] = useState("");
  const [year, setYear] = useState("all");
  const [period, setPeriod] = useState("all");
  const [type, setType] = useState("all");
  const [mention, setMention] = useState("all");
  const [status, setStatus] = useState("all");
  const [more, setMore] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const filtersId = useId();
  const search = useRef<HTMLInputElement>(null);
  const picked = useMemo(() => new Set(plan.subjectIds), [plan.subjectIds]);
  const name = normalizeSearch(query.trim());
  const shown = rows.filter(({ item, mentions }) => {
    const rowPeriod = academicPeriod(item);
    const isPicked = picked.has(item.id);
    return (scope === "all" || isPicked === (scope === "picked")) &&
      (year === "all" || String(item.year ?? "unknown") === year) &&
      (period === "all" || rowPeriod === period || (period === "current" && (plan.period === "annual" || rowPeriod === plan.period || rowPeriod === "annual"))) &&
      (type === "all" || (item.type ?? "unknown") === type) &&
      (mention === "all" || mentions.includes(mention)) &&
      (status === "all" || (status === "passed" && completed.has(item.id)) ||
        (status === "pending" && !completed.has(item.id)) || (status === "favorites" && favorites.has(item.id))) &&
      (!name || name.split(/\s+/).every((part) => normalizeSearch(`${item.name} ${item.code ?? ""}`).includes(part)));
  });
  const clean = new Set(rows.map(({ item }) => item.id));
  const excluded = plan.subjectIds.filter((id) => !clean.has(id)).length;
  const years = [...new Set(rows.map(({ item }) => item.year))].sort((a, b) => (a ?? Infinity) - (b ?? Infinity));
  const types = [...new Set(rows.map(({ item }) => item.type ?? "unknown"))].sort();
  const mentions = [...new Set(rows.flatMap((row) => row.mentions))].sort((a, b) => a.localeCompare(b, "es"));
  const columns: Column<PlanningRow>[] = [
    { key: "ects", label: "ECTS", numeric: true, value: ({ item }) => item.ects, cell: ({ item }) => fmt(item.ects) },
    { key: "semester", label: "Periodo", value: ({ item }) => academicPeriod(item),
      cell: ({ item }) => <span className={styles.captioned}>{semesterName(item.semester)}<small>{item.year ? `${item.year}.º · ` : ""}{subjectTypes[item.type ?? ""] ?? item.type ?? "Tipo sin indicar"}</small></span> },
    { key: "hours", label: "Dedicación", hint: "Simulada · h/sem", numeric: true, value: (row) => row.hours,
      cell: ({ hours, stats }) => <Metric value={hours} max={60} suffix=" h" n={stats.hoursN} /> },
    { key: "difficulty", label: "Dificultad", hint: "Simulada · 1–5", numeric: true, value: (row) => row.difficulty,
      cell: ({ difficulty, stats }) => <Metric value={difficulty} suffix="/5" n={stats.difficultyN} /> },
    { key: "official", label: "Aprobados", hint: "Oficial", numeric: true,
      value: ({ official }) => official ? percent(official.passed, official.total) : null,
      cell: ({ official }) => <Metric value={official ? percent(official.passed, official.total) : null} max={100} suffix="%" n={official?.total} /> },
    ...(more ? [
      { key: "grade", label: "Nota media", hint: "Simulada · 0–10", numeric: true, value: (row: PlanningRow) => row.grade,
        cell: ({ grade, stats }: PlanningRow) => <Metric value={grade} suffix="/10" n={stats.graded} /> },
      { key: "satisfaction", label: "Satisfacción", hint: "Simulada · 1–5", numeric: true, value: (row: PlanningRow) => row.satisfaction,
        cell: ({ satisfaction, stats }: PlanningRow) => <Metric value={satisfaction} suffix="/5" n={stats.satisfactionN} /> },
    ] : []),
    { key: "status", label: "Estado", value: (row) => planStatus(row, completed),
      cell: (row) => <span className={styles.captioned}>{planStatus(row, completed)}
        {row.item.knownUnavailable && <small className={styles.critical}>No ofertada</small>}
        {favorites.has(row.item.id) && <small className={styles.activeBadge}>★ Favorita</small>}
      </span> },
    { key: "action", label: "Selección", cell: ({ item, hours }) => {
      const current = picked.has(item.id);
      const registered = academicPeriod(item);
      const inPeriod = registered !== "unknown" && (plan.period === "annual" || registered === "annual" || registered === plan.period);
      const effect = inPeriod ? hours === null ? "horas sin datos" : `${current ? "−" : "+"}${fmt(hours)} h/sem${registered === "annual" && plan.period === "annual" ? " por semestre" : ""}`
        : registered === "unknown" ? "periodo sin confirmar" : "otro semestre";
      return <div className={styles.rowAction}>
        <button type="button" className={ui.button} disabled={pending} aria-pressed={current}
          aria-label={`${current ? "Quitar" : "Añadir"} ${item.name}`} onClick={() => {
            onToggle(item.id);
            if (scope !== "all") requestAnimationFrame(() => search.current?.focus({ preventScroll: true }));
            if (current && scope === "picked" && picked.size === 1) setScope("all");
          }}>{current ? "Quitar" : "Añadir"}</button>
        <small>{current ? "−" : "+"}{fmt(item.ects)} ECTS · {effect}</small>
      </div>;
    } },
  ];

  return <Panel title={title} note={`${shown.length} en vista · ${picked.size - excluded} seleccionadas`} meta={<label className={`${ui.field} ${styles.search}`}>Buscar asignatura
    <input ref={search} type="search" value={query} placeholder="Nombre o código" onChange={(event) => setQuery(event.target.value)} />
  </label>}>
    <div className={styles.filterBar}>
      <div className={ui.tools} aria-label="Asignaturas en vista">
        {[["picked", "Mi selección"], ["catalog", "Por añadir"], ["all", "Todas"]].map(([value, label]) => <button key={value} type="button"
          className={ui.button} aria-pressed={scope === value} onClick={() => setScope(value)}>{label}</button>)}
      </div>
      <button type="button" className={ui.button} aria-expanded={filtersOpen} aria-controls={filtersId}
        onClick={() => setFiltersOpen(!filtersOpen)}>Filtros de catálogo{[year, period, type, mention, status].some((value) => value !== "all") ? " · activos" : ""}</button>
      <button type="button" className={ui.button} aria-pressed={more} onClick={() => setMore(!more)}>Nota y satisfacción</button>
    </div>
    <div className={styles.detailBox} id={filtersId} hidden={!filtersOpen}>
      <div className={styles.filterGrid}>
        <SelectField label="Curso del plan" value={year} onChange={setYear} options={[["all", "Todos"], ...years.map((item) => [String(item ?? "unknown"), item === null ? "Sin indicar" : `${item}.º curso`] as const)]} />
        <SelectField label="Periodo del catálogo" value={period} onChange={setPeriod} options={[["all", "Todos"], ["current", "Periodo seleccionado"], ["1", "Primer semestre"], ["2", "Segundo semestre"], ["annual", "Anuales"], ["unknown", "Sin confirmar"]]} />
        <SelectField label="Tipo de asignatura" value={type} onChange={setType} options={[["all", "Todos"], ...types.map((item) => [item, subjectTypes[item] ?? (item === "unknown" ? "Sin indicar" : item)] as const)]} />
        {mentions.length > 0 && <SelectField label="Mención" value={mention} onChange={setMention} options={[["all", "Todas"], ...mentions.map((item) => [item, item] as const)]} />}
        <SelectField label="Estado o favorito" value={status} onChange={setStatus} options={[["all", "Todos"], ["pending", "Pendientes"], ["passed", "Superadas"], ["favorites", "Favoritas"]]} />
        <button className={ui.button} type="button" onClick={() => { setYear("all"); setPeriod("all"); setType("all"); setMention("all"); setStatus("all"); setQuery(""); }}>Limpiar filtros</button>
      </div>
    </div>
    {shown.length ? <div className={styles.selector}><Table title={title} rows={shown} columns={columns} /></div>
      : <Empty>{scope === "picked" && !picked.size ? "Elige asignaturas en «Por añadir» para construir tu planificación." : "Sin asignaturas en esta vista. Ajusta la búsqueda o los filtros."}</Empty>}
    {excluded > 0 && <p className={ui.empty}>{excluded} {excluded === 1 ? "asignatura guardada ya no figura" : "asignaturas guardadas ya no figuran"} en el catálogo. Se retirarán al guardar.</p>}
    {children}
  </Panel>;
}

export function SubjectDetail({ rows, onObservatory }: { rows: PlanningRow[]; onObservatory: (id: string) => void }) {
  const { pinned } = useInspection();
  const item = rows.find((row) => row.item.id === pinned);
  if (!item) return null;
  const guide = item.proof?.guide;
  return <Panel title={item.item.name} note={`${item.item.code ?? ""} · ${fmt(item.item.ects)} ECTS · ${semesterName(item.item.semester)}`}>
    <div className={ui.body}>
      <dl className={ui.inspectorData}>
        <div><dt>Aprobados oficiales {item.official?.course}</dt><dd>{item.official ? format(percent(item.official.passed, item.official.total), "%") + ` · n=${fmt(item.official.total)}` : "Sin datos"}</dd></div>
        <div><dt>Nota media simulada</dt><dd>{format(item.grade, "/10")}</dd></div>
        <div><dt>Satisfacción simulada</dt><dd>{format(item.satisfaction, "/5")}</dd></div>
        {item.mentions.length > 0 && <div><dt>Menciones</dt><dd>{item.mentions.join(" · ")}</dd></div>}
      </dl>
      {item.signals.themes.length > 0 && <p className={ui.meta}>Temas citados · {item.signals.themes.join(" · ")}</p>}
      <div className={ui.tools}>
        <button type="button" className={ui.button} onClick={() => onObservatory(item.item.id)}>Ver en el Observatorio</button>
        {guide && <a className={styles.guideLink} href={guide.sourceUrl}>Guía {guide.course}</a>}
        {item.official && <a href={item.official.sourceUrl}>Fuente de resultados</a>}
      </div>
    </div>
  </Panel>;
}
