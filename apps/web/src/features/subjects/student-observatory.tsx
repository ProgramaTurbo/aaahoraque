"use client";

import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { normalizeSearch } from "./catalog-search";
import { comparisonRows, indexHistory } from "@/lib/subjects/observatory-comparison";
import {
  isOutsidePeriod, selectionCredits, semesterName, subjectTypes,
  type DecisionDraft, type DecisionSubject, type OfficialEvidence,
} from "@/lib/subjects/decision";
import type { ObservatoryHistory } from "@/lib/subjects/observatory-history";
import type { SubjectPreferenceField } from "@/lib/subjects/progress";
import { Experience, Results } from "./observatory/performance";
import { Effort, Formation, Organization } from "./observatory/planning";
import { Relations } from "./observatory/relations";
import { ActionIcon, Empty, fmt, InspectionProvider, SelectField, Source, SubjectButton, SubjectMark, useInspection } from "./observatory/ui";
import styles from "./observatory/observatory.module.css";

const sections = {
  resultados: { title: "Resultados", question: "¿Cómo se comparan los resultados académicos?", source: "Resultados oficiales", kind: "official" },
  experiencias: { title: "Experiencias", question: "¿Qué valoraciones y motivos distinguen a cada asignatura?", source: "Muestra simulada", kind: "sample" },
  esfuerzo: { title: "Esfuerzo", question: "¿Cuánto tiempo requiere cada alternativa y cómo se evalúa?", source: "Guías docentes", kind: "guide" },
  organizacion: { title: "Organización", question: "¿Cómo encajan las alternativas en tu plan y en tu borrador?", source: "Catálogo y expediente", kind: "personal" },
  formacion: { title: "Formación", question: "¿Qué contenidos comparten las alternativas y qué aporta cada una?", source: "Guías docentes", kind: "guide" },
  relaciones: { title: "Relaciones", question: "¿Qué compromisos y vínculos hay entre las alternativas?", source: "Menciones y guías", kind: "official" },
} as const;
type Section = keyof typeof sections;

type Props = {
  planLabel: string;
  subjects: DecisionSubject[];
  totalCredits: number;
  completed: Set<string>;
  evidence: OfficialEvidence[];
  history: ObservatoryHistory;
  compared: string[];
  setCompared: (ids: string[]) => void;
  initialSubjectId?: string;
  inspectionRequest?: { id: string };
  draft: DecisionDraft;
  favorites: Map<string, string>;
  priorities: { key: SubjectPreferenceField; label: string; value: number }[];
  pending: boolean;
  onFavorite: (id: string) => void;
  onDraft: (id: string) => void;
  onScenario: () => void;
};

const effortKeys = new Set<SubjectPreferenceField>([
  "practice_preference", "project_preference", "teamwork_preference", "workload_tolerance", "difficulty_tolerance",
  "learning_compatibility", "effort_compatibility",
]);
const periodOrder = new Map<string | null, number>([["1", 0], ["2", 1], ["annual", 2], [null, 3]]);
const defaultFilters = { state: "pending", period: "all", type: "all", search: "", mentions: [] as string[] };

function suggestedYear(subjects: DecisionSubject[], completed: Set<string>) {
  const passed = subjects.flatMap(({ id, year }) => completed.has(id) && year !== null ? [year] : []);
  if (!passed.length) return "all";
  const recent = Math.max(...passed);
  const pending = subjects.filter(({ id, knownUnavailable, year }) => !completed.has(id) && !knownUnavailable && year !== null);
  if (pending.some(({ year, type }) => year === recent && type !== "optional")) return String(recent);
  const future = pending.flatMap(({ year }) => year !== null && year > recent ? [year] : []);
  return future.length ? String(Math.min(...future)) : pending.some(({ year }) => year === recent) ? String(recent) : "all";
}

export function StudentObservatory(props: Props) {
  return <InspectionProvider initialId={props.initialSubjectId} request={props.inspectionRequest}><Workspace {...props} /></InspectionProvider>;
}

function Workspace({ planLabel, subjects, totalCredits, completed, evidence, history, compared, setCompared,
  draft, favorites, priorities, pending, onFavorite, onDraft, onScenario }: Props) {
  const [section, setSection] = useState<Section>(() => {
    const key = priorities[0]?.key;
    return key ? effortKeys.has(key) ? "esfuerzo" : "formacion" : "resultados";
  });
  const [visited, setVisited] = useState<Set<Section>>(() => new Set([section]));
  const [catalogOpen, setCatalogOpen] = useState(false);
  const [detailOpen, setDetailOpen] = useState(false);
  const [applyFilters, setApplyFilters] = useState(false);
  const [filters, setFilters] = useState(() => ({ ...defaultFilters, year: suggestedYear(subjects, completed) }));
  const [course, setCourse] = useState("all");
  const [showSample, setShowSample] = useState(false);
  const [headerHeight, setHeaderHeight] = useState(57);
  const root = useRef<HTMLDivElement>(null);
  const context = useRef<HTMLDivElement>(null);
  const catalogToggle = useRef<HTMLButtonElement>(null);
  const { pinned } = useInspection();
  const byId = useMemo(() => new Map(subjects.map((item) => [item.id, item])), [subjects]);
  const proof = useMemo(() => new Map(evidence.map((item) => [item.subjectId, item])), [evidence]);
  const historyById = useMemo(() => indexHistory(history), [history]);
  const selectedIds = useMemo(() => new Set(compared), [compared]);
  const selected = useMemo(() => compared.flatMap((id) => {
    const item = byId.get(id);
    return item ? [item] : [];
  }), [byId, compared]);
  const draftItems = useMemo(() => subjects.filter((item) => draft.subjectIds.includes(item.id)), [subjects, draft.subjectIds]);
  const years = useMemo(() => [...new Set(subjects.map(({ year }) => year))].sort((a, b) => (a ?? Infinity) - (b ?? Infinity)), [subjects]);
  const periods = useMemo(() => [...new Set(subjects.map(({ semester }) => semester))].sort((a,b) => (periodOrder.get(a) ?? 4) - (periodOrder.get(b) ?? 4)), [subjects]);
  const types = useMemo(() => [...new Set(subjects.map(({ type }) => type))], [subjects]);
  const mentions = useMemo(() => [...new Set(history.mentions.map(({ name }) => name))].sort((a, b) => a.localeCompare(b, "es")), [history.mentions]);
  const initialYear = suggestedYear(subjects, completed);
  const filtered = useMemo(() => {
    const tokens = normalizeSearch(filters.search).split(/\s+/).filter(Boolean);
    const mentionIds = filters.mentions.length ? new Set(history.mentions.flatMap(({ name, subjectId }) => filters.mentions.includes(name) ? [subjectId] : [])) : null;
    return subjects.filter((item) =>
      (filters.state === "all" || completed.has(item.id) === (filters.state === "completed")) &&
      (filters.year === "all" || String(item.year ?? "none") === filters.year) &&
      (filters.period === "all" || (item.semester ?? "none") === filters.period) &&
      (filters.type === "all" || (item.type ?? "none") === filters.type) &&
      (!mentionIds || mentionIds.has(item.id)) &&
      (!tokens.length || tokens.every((token) => normalizeSearch(subjectLabelForSearch(item)).includes(token))),
    );
  }, [subjects, filters, completed, history.mentions]);
  const visible = useMemo(() => {
    if (!selected.length) return filtered;
    if (!applyFilters) return selected;
    const matched = new Set(filtered.map(({ id }) => id));
    return selected.filter(({ id }) => matched.has(id));
  }, [selected, filtered, applyFilters]);

  const officialCourses = useMemo(() => [...new Set(visible.flatMap(({ id }) => proof.get(id)?.grades.map((grade) => grade.course) ?? []))].sort().reverse(), [visible, proof]);
  const sampleCourses = useMemo(() => [...new Set(history.stats.map((row) => row.course))].sort().reverse(), [history.stats]);
  const historyCourses = useMemo(() => [...new Set([
    ...officialCourses, ...(showSample ? sampleCourses : []), ...(course === "all" ? [] : [course]),
  ])].sort().reverse(), [officialCourses, sampleCourses, showSample, course]);
  const officialCourse = course === "all" ? officialCourses[0] : course;
  const rows = useMemo(() => comparisonRows(visible, proof, historyById, officialCourse, course), [visible, proof, historyById, officialCourse, course]);
  const earlierPending = filters.year === "all" || filters.year === "none" ? 0 : subjects.filter(({ id, type, year }) =>
    year !== null && year < Number(filters.year) && (type === "mandatory" || type === "basic") && !completed.has(id)).length;
  const earned = selectionCredits(subjects.filter(({ id }) => completed.has(id)));
  const creditsRemaining = Math.max(0, Math.round((totalCredits - earned) * 100) / 100);
  const pendingCount = subjects.filter(({ id }) => !completed.has(id)).length;
  const focus = (pinned ? byId.get(pinned) : undefined) ?? visible[0] ?? selected[0];
  const sampleAvailable = history.stats.length > 0;
  const canUseHistory = section === "resultados" || section === "experiencias" || section === "esfuerzo" || section === "relaciones";
  const activeFilters = [
    filters.year === "all" ? null : filters.year === "none" ? "Curso sin indicar" : `${filters.year}.º curso`,
    filters.period === "all" ? null : semesterName(filters.period === "none" ? null : filters.period),
    filters.state === "all" ? null : filters.state === "pending" ? "Pendientes" : "Superadas",
    filters.type === "all" ? null : subjectTypes[filters.type] ?? (filters.type === "none" ? "Tipo sin indicar" : filters.type),
    ...filters.mentions, filters.search.trim() || null,
  ].filter(Boolean);

  useEffect(() => {
    const header = document.querySelector("body > header");
    if (!header) return;
    const observer = new ResizeObserver(([entry]) => setHeaderHeight(Math.ceil(entry.target.getBoundingClientRect().height)));
    observer.observe(header);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const element = context.current;
    const workspace = root.current;
    if (!element || !workspace) return;
    const observer = new ResizeObserver(() => workspace.style.setProperty("--context-height", `${Math.ceil(element.getBoundingClientRect().height)}px`));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  function changeFilter<K extends keyof typeof filters>(key: K, value: (typeof filters)[K]) {
    setFilters((previous) => ({ ...previous, [key]: value }));
  }
  function changeSection(next: Section) {
    setSection(next);
    if (!visited.has(next)) setVisited((current) => new Set([...current, next]));
    const currentTop = root.current?.getBoundingClientRect().top ?? 0;
    if (currentTop < headerHeight) window.scrollBy({ top: currentTop - headerHeight - 4, behavior: "instant" });
  }
  function toggleSubject(id: string) {
    setCompared(selectedIds.has(id) ? compared.filter((current) => current !== id) : [...compared, id]);
  }
  function sampleToggle(value: boolean) {
    setShowSample(value);
    if (!value && !officialCourses.includes(course)) setCourse("all");
  }

  return <div ref={root} className={styles.workspace} style={{ "--site-header": `${headerHeight}px` } as CSSProperties}>
    <div ref={context} className={styles.context} data-open={catalogOpen || undefined}>
      <div className={styles.contextTop}>
        <div className={styles.contextGroup}>
          <div className={styles.contextTitle}>{planLabel}<small>{activeFilters.join(" · ") || "Catálogo completo"} {applyFilters && selected.length > 0 && "· Filtros en comparación"}</small></div>
          <span className={styles.contextCount}>{selected.length ? `${selected.length} en comparación` : `${visible.length} del catálogo`} · {fmt(selectionCredits(visible))} ECTS</span>
        </div>
        <div className={styles.tools}>
          <span className={styles.contextMode}><Source kind={sections[section].kind}>{sections[section].source}</Source></span>
          <button ref={catalogToggle} type="button" className={styles.button} data-primary aria-expanded={catalogOpen} aria-controls="observatory-catalog"
            onClick={() => setCatalogOpen(!catalogOpen)}><ActionIcon name="sliders" /> Selección y filtros</button>
          <button type="button" className={styles.button} aria-expanded={detailOpen} aria-controls="observatory-subject"
            onClick={() => setDetailOpen(!detailOpen)}>Ficha</button>
          <button type="button" className={styles.button} disabled={selected.length < 2 || pending} onClick={onScenario}>Crear escenario</button>
        </div>
      </div>
      {(selected.length > 0 || !catalogOpen) && <div className={styles.chips} aria-label="Asignaturas comparadas">
        {selected.slice(0, 3).map((item) => <button key={item.id} type="button" className={styles.chip}
          aria-label={`Quitar ${item.name} de la comparación`} title={item.name} onClick={() => toggleSubject(item.id)}>
          <SubjectMark id={item.id} />{item.code ?? item.name}<ActionIcon name="close" />
        </button>)}
        {selected.length > 3 && <button className={styles.chip} type="button" onClick={() => setCatalogOpen(true)}>+{selected.length - 3} en la selección</button>}
        {selected.length > 0 && <button type="button" className={styles.chip} onClick={() => setCompared([])}>Limpiar selección</button>}
        <span className={`${styles.meta} ${styles.contextMode}`}>{selected.length ? (applyFilters ? `${visible.length} con estos filtros` : "") : "Selecciona asignaturas para acotar la comparación."}</span>
      </div>}
      <div className={styles.navRow}>
        <nav className={styles.tabbar} aria-label="Categorías de indicadores">
          {(Object.keys(sections) as Section[]).map((key) => <button key={key} type="button" className={styles.tab}
            aria-pressed={section === key} aria-controls={`observatory-${key}`} onClick={() => changeSection(key)}>{sections[key].title}</button>)}
        </nav>
        {canUseHistory && <div className={styles.historyControls}>
          {historyCourses.length > 0 && <SelectField label="Curso académico de los datos" value={course}
            options={[["all", "Vista general"], ...historyCourses.map((value) => [value, value] as const)]} onChange={setCourse} />}
          {sampleAvailable && <label className={styles.check}><input type="checkbox" checked={showSample} onChange={(event) => sampleToggle(event.target.checked)} /> Ver datos simulados</label>}
          {canUseHistory && showSample && <Source kind="sample">Simulado</Source>}
        </div>}
      </div>
      <div id="observatory-catalog" hidden={!catalogOpen} onKeyDown={(event) => {
        if (event.key === "Escape") { setCatalogOpen(false); catalogToggle.current?.focus(); }
      }}>
        {catalogOpen && <div className={styles.filters}>
          <div className={styles.filterGrid}>
            <label className={styles.field}>Buscar asignatura<input type="search" placeholder="Nombre o código" value={filters.search} onChange={(event) => changeFilter("search", event.target.value)} /></label>
            <SelectField label="Estado académico" value={filters.state} options={[["pending", "Pendientes"], ["completed", "Superadas"], ["all", "Todas"]]} onChange={(value) => changeFilter("state", value)} />
            <SelectField label="Curso del plan" value={filters.year} options={[["all", "Todos"], ...years.map((year) => [String(year ?? "none"), year === null ? "Sin indicar" : `${year}.º curso`] as const)]} onChange={(value) => changeFilter("year", value)} />
            <SelectField label="Periodo" value={filters.period} options={[["all", "Todos"], ...periods.map((period) => [period ?? "none", semesterName(period)] as const)]} onChange={(value) => changeFilter("period", value)} />
            <SelectField label="Tipo" value={filters.type} options={[["all", "Todos"], ...types.map((type) => [type ?? "none", subjectTypes[type ?? ""] ?? type ?? "Sin indicar"] as const)]} onChange={(value) => changeFilter("type", value)} />
          </div>
          {mentions.length > 0 && <fieldset className={styles.tools}>
            <legend className={styles.meta}>Filtrar por menciones</legend>
            {mentions.map((name) => <button key={name} type="button" className={styles.button} aria-pressed={filters.mentions.includes(name)}
              onClick={() => changeFilter("mentions", filters.mentions.includes(name) ? filters.mentions.filter((active) => active !== name) : [...filters.mentions, name])}>{name}</button>)}
          </fieldset>}
          {earlierPending > 0 && <p className={styles.warning}>{earlierPending} {earlierPending === 1 ? "asignatura básica u obligatoria pendiente" : "asignaturas básicas u obligatorias pendientes"} de cursos anteriores.{" "}
            <button type="button" className="underline" onClick={() => setFilters({ ...defaultFilters, year: "all" })}>Ver todos los cursos</button></p>}
          <div className={styles.filterLinks}>
            <p className={styles.meta} role="status">{filtered.length} en el catálogo filtrado</p>
            <button type="button" className={styles.button} onClick={() => setFilters({ ...defaultFilters, year: initialYear })}>Restablecer filtros</button>
            <button type="button" className={styles.button} disabled={filtered.every(({ id }) => selectedIds.has(id))}
              onClick={() => setCompared([...new Set([...compared, ...filtered.map(({ id }) => id)])])}>Comparar todas las visibles</button>
          </div>
          {filtered.length ? <ul className={styles.catalog} aria-label="Catálogo filtrado">
            {filtered.map((item) => <li key={item.id}>
              <label><input type="checkbox" checked={selectedIds.has(item.id)} aria-label={`Comparar ${item.name}`} onChange={() => toggleSubject(item.id)} /></label>
              <SubjectButton item={item} />
              <span>{fmt(item.ects)} ECTS · {semesterName(item.semester)}</span>
            </li>)}
          </ul> : <Empty>{subjects.length ? "No hay asignaturas con estos filtros." : "El catálogo todavía no dispone de asignaturas para este plan."}</Empty>}
          {selected.length > 0 && <button type="button" className={`${styles.button} ${styles.mobileClear}`} onClick={() => setCompared([])}>Limpiar selección</button>}
          <label className={styles.check}><input type="checkbox" checked={applyFilters} onChange={(event) => setApplyFilters(event.target.checked)} />
            Aplicar los filtros también a la selección</label>
          {selected.length > 0 && <details><summary>Gestionar las {selected.length} asignaturas seleccionadas</summary>
            <ul className={styles.catalog}>{selected.map((item) => <li key={item.id}>
              <label><input type="checkbox" checked aria-label={`Mantener ${item.name} en comparación`} onChange={() => toggleSubject(item.id)} /></label>
              <SubjectButton item={item} />
            </li>)}</ul>
          </details>}
        </div>}
      </div>

    </div>

    <div id="observatory-subject" hidden={!detailOpen}>
      {detailOpen && <div className={`${styles.panel} ${styles.body} ${styles.subjectSheet}`}>
        <h3>Ficha de asignatura</h3>
        {focus ? <>
          <SubjectButton item={focus} />
          <p className={styles.meta}>{[focus.code, `${fmt(focus.ects)} ECTS`, subjectTypes[focus.type ?? ""] ?? focus.type,
            focus.year === null ? null : `${focus.year}.º curso`, semesterName(focus.semester)].filter(Boolean).join(" · ")}</p>
          <p className={styles.meta}>{completed.has(focus.id) ? "Superada según tu expediente" : "Pendiente en el expediente"} · {focus.knownUnavailable ? "No ofertada" : "Oferta por confirmar"}</p>
          <div className={styles.tools}>
            {proof.get(focus.id)?.guide && <a href={proof.get(focus.id)?.guide?.sourceUrl}>Guía docente</a>}
            {focus.sourceUrl && <a href={focus.sourceUrl}>Fuente del catálogo</a>}
          </div>
          {!completed.has(focus.id) && !focus.knownUnavailable && !draft.subjectIds.includes(focus.id) && <p className={styles.meta}>
            Al añadirla, el borrador quedaría en {fmt(selectionCredits([...draftItems, focus]))} ECTS.
            {draftItems.length > 0 && isOutsidePeriod(focus, draft.period) && " Corresponde a otro semestre."}
          </p>}
          <div className={styles.actions}>
            {!completed.has(focus.id) && !focus.knownUnavailable && <button type="button" className={styles.button} data-primary onClick={() => onDraft(focus.id)}>
              {draft.subjectIds.includes(focus.id) ? "Ver en mi borrador" : "Añadir al semestre"}
            </button>}
            <button type="button" className={styles.button} disabled={pending} aria-pressed={favorites.has(focus.id)} onClick={() => onFavorite(focus.id)}>
              {favorites.has(focus.id) ? "Quitar de favoritos" : "Guardar en favoritos"}
            </button>
          </div>
        </> : <p className={styles.meta}>Elige una asignatura del catálogo.</p>}
      </div>}
    </div>

    {(Object.keys(sections) as Section[]).map((key) => <section key={key} hidden={section !== key} className={styles.view} id={`observatory-${key}`} aria-labelledby={`observatory-title-${key}`}>
      {visited.has(key) && <>
        <header className={styles.viewHead}>
          <div><h2 id={`observatory-title-${key}`}>{sections[key].title}</h2><p>{sections[key].question}</p></div>
          {priorities.length > 0 && <details className={styles.priority}>
            <summary>Tus prioridades</summary><p>{priorities.map(({ label, value }) => `${label} ${value}/10`).join(" · ")}</p>
            <p>La prioridad principal determina la vista inicial. Las métricas conservan sus unidades.</p>
          </details>}
        </header>
        {key === "resultados" && <Results rows={rows} officialCourse={officialCourse} sampleCourse={course} showSample={showSample} />}
        {key === "experiencias" && <Experience rows={rows} history={history} sampleCourse={course} enabled={showSample} />}
        {key === "esfuerzo" && <Effort rows={rows} selectedIds={selectedIds} sampleCourse={course} showSample={showSample} period={draft.period} />}
        {key === "organizacion" && <Organization rows={rows} draftItems={draftItems} draft={draft} completed={completed} earned={earned}
          creditsRemaining={creditsRemaining} pendingCount={pendingCount} totalCredits={totalCredits} onDraft={onDraft} />}
        {key === "formacion" && <Formation rows={rows} />}
        {key === "relaciones" && <Relations rows={rows} history={history} showSample={showSample} sampleCourse={course} />}
      </>}
    </section>)}
  </div>;
}

function subjectLabelForSearch({ name, code }: DecisionSubject) {
  return `${name} ${code ?? ""}`;
}
