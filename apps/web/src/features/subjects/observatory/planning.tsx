"use client";

import { useMemo, useState } from "react";
import { selectionCredits, semesterName, subjectTypes, isOutsidePeriod, type DecisionDraft, type DecisionSubject, type OfficialEvidence } from "@/lib/subjects/decision";
import { weeklyLoad, type ComparisonRow } from "@/lib/subjects/observatory-comparison";
import { subjectColor } from "@/lib/subjects/observatory-visual-model";
import { methods, topics, technologies, type Signal } from "@/lib/subjects/guide-signals";
import { normalizeSearch } from "../catalog-search";
import { GuideExtract } from "../observatory-charts";
import { Comparison, Empty, fmt, Heat, Metric, Panel, SelectField, Source, SubjectButton, SubjectMark, useInspection, type Column } from "./ui";
import { DetailTable } from "./detail-table";
import styles from "./observatory.module.css";

type Guide = NonNullable<OfficialEvidence["guide"]>;
const methodologyText = (guide?: Guide | null) => [guide?.assessment, guide?.activities].filter((value) => value?.trim()).join("\n");

function assessmentLabel(guide?: Guide | null) {
  return guide?.assessment.trim() ? "Disponible" : "Sin extracto";
}

function signalText(value: boolean | null) {
  return value === null ? "Sin extracto" : value ? "Citada" : "Sin mención";
}

function signalColumns(signals: Signal[], extract: (row: ComparisonRow) => string) {
  return signals.map(({ name, pattern }): Column<ComparisonRow> => {
    const value = (row: ComparisonRow) => {
      const text = extract(row);
      return text.trim() ? pattern.test(text) : null;
    };
    return {
      key: name, label: name, value: (row) => value(row) === null ? null : Number(value(row)),
      cell: (row) => <Heat value={value(row) ? .65 : undefined}>{signalText(value(row))}</Heat>,
    };
  });
}

function Extract({ text }: { text: string }) {
  const [query, setQuery] = useState("");
  const paragraphs = text.split(/\n+/).map((part) => part.trim()).filter(Boolean);
  const matches = paragraphs.filter((part) => normalizeSearch(part).includes(normalizeSearch(query.trim())));
  return <div className={styles.detailsInner}>
    <label className={styles.field}>Buscar en el extracto<input value={query} type="search" onChange={(event) => setQuery(event.target.value)} /></label>
    {matches.length ? <GuideExtract text={matches.join("\n\n")} /> : <p className={styles.meta}>No hay coincidencias.</p>}
  </div>;
}

const guideSource = { label: "Guía", kind: "link" } as const;

function GuideTable({ title, rows, signals, extract }: {
  title: string; rows: ComparisonRow[]; signals: Signal[]; extract: (guide?: Guide | null) => string;
}) {
  return <DetailTable title={title} columns={["Asignatura", "Categoría", "Estado", "Coincidencia textual", "Curso", guideSource]}
    rows={() => rows.flatMap(({ item, proof }) => {
      const guide = proof?.guide;
      const text = extract(guide);
      return signals.map(({ name, pattern }) => {
        const match = text.match(pattern);
        return [item.name, name, signalText(text.trim() ? Boolean(match) : null), match?.[0], guide?.course, guide?.sourceUrl];
      });
    })} />;
}

function GuideInspector({ row, mode }: { row?: ComparisonRow; mode: "methods" | "formation" }) {
  const guide = row?.proof?.guide;
  const extracts = mode === "methods"
    ? [["Sistema de evaluación", guide?.assessment], ["Actividades de aprendizaje", guide?.activities]]
    : [["Temario", guide?.program], ["Resultados de aprendizaje", guide?.outcomes], ["Orientaciones de la guía", guide?.basic]];
  return <Panel title={mode === "methods" ? "Evaluación y actividades" : "Guía de la asignatura"} meta={<Source>Guía docente</Source>}>
    {row ? <div className={styles.body}>
      <SubjectButton item={row.item} />
      {guide ? <>
        <p className={styles.meta}>{guide.course}{guide.multicenter && " · Guía compartida por varios centros"}</p>
        <a href={guide.sourceUrl}>Consultar guía docente original</a>
        {extracts.map(([label, text], index) => text?.trim() ? <details key={`${row.item.id}-${label}`} className={styles.details} open={index === 0 || undefined}>
          <summary>{label}</summary><Extract text={text} />
        </details> : <p key={label} className={styles.meta}>{label}: sin extracto.</p>)}
      </> : <p className={styles.meta}>No hay una guía docente disponible en el catálogo para esta asignatura.</p>}
    </div> : <Empty>Elige una asignatura para consultar la evidencia.</Empty>}
  </Panel>;
}

function Workload({ selected, period, enabled }: { selected: ComparisonRow[]; period: string; enabled: boolean }) {
  const [semester, setSemester] = useState<"1" | "2">(period === "2" ? "2" : "1");
  const [budget, setBudget] = useState(25);
  const [excluded, setExcluded] = useState<Set<string>>(() => new Set());
  const { active, enter, leave } = useInspection();
  const load = weeklyLoad(selected, semester, excluded, budget);
  const max = Math.max(1, load.hours, budget);

  return <Panel title="Simulador de carga" meta={<Source>Simulado</Source>}>
    {!enabled ? <Empty>Activa los datos simulados para estimar la dedicación.</Empty> : !selected.length
      ? <Empty>Selecciona asignaturas en el catálogo para estimar su carga conjunta.</Empty> : <div className={styles.body}>
      <SelectField label="Semestre de la simulación" value={semester} options={[["1", "Primer semestre"], ["2", "Segundo semestre"]]}
        onChange={(value) => setSemester(value === "2" ? "2" : "1")} />
      <label className={styles.field}>Horas disponibles por semana
        <input type="number" min={0} max={168} step={1} value={budget} onChange={(event) => setBudget(Math.min(168, Math.max(0, Number(event.target.value))))} />
      </label>
      <dl className={styles.inspectorData} aria-live="polite">
        <div><dt>{load.missing ? "Dedicación parcial" : "Dedicación acumulada"}</dt><dd>{load.included.length ? `${fmt(load.hours)} h/sem` : "—"}</dd></div>
        <div><dt>{load.margin !== null && load.margin < 0 ? "Exceso estimado" : "Margen estimado"}</dt>
          <dd>{load.margin === null ? "—" : `${fmt(Math.abs(load.margin))} h/sem`}</dd></div>
      </dl>
      {load.missing > 0 && <p className={styles.meta}>Faltan horas de {load.missing} {load.missing === 1 ? "asignatura incluida" : "asignaturas incluidas"}.</p>}
      <div className={styles.loadBar} aria-hidden="true">{load.included.map(({ item, hours }) => hours !== null && <span key={item.id} style={{
        width: `${hours * 100 / max}%`, background: subjectColor(item.id), opacity: !active || active === item.id ? 1 : .65,
      }} />)}</div>
      <ul className={styles.scrollList}>{load.eligible.map(({ item, hours, stats }) => <li key={item.id}>
        <label className={styles.check} onPointerEnter={() => enter(item.id)} onPointerLeave={() => leave(item.id)}>
          <input type="checkbox" checked={!excluded.has(item.id)} onFocus={() => enter(item.id)} onBlur={() => leave(item.id)}
            onChange={(event) => setExcluded((old) => {
              const next = new Set(old);
              if (event.target.checked) next.delete(item.id);
              else next.add(item.id);
              return next;
            })} />
          <SubjectMark id={item.id} /><span>{item.name}</span>
          <strong>{hours === null ? "Sin datos" : `${fmt(hours)} h`} <span className="sr-only">n={stats.hoursN}</span></strong>
        </label>
      </li>)}</ul>
      {!load.eligible.length && <p className={styles.meta}>No hay asignaturas seleccionadas para este semestre.</p>}
      <p className={styles.meta}>Suma de medias simuladas del semestre y las anuales. El periodo sin confirmar queda fuera. La simulación se aplica solo a esta vista.</p>
      {load.eligible.length > 0 && <DetailTable title="Ver detalle de la carga semanal"
        columns={["Asignatura", "Periodo", { label: "Horas semanales", kind: "number" }, "Observaciones", "Incluida", "Procedencia"]}
        rows={() => load.eligible.map(({ item, hours, stats }) =>
          [item.name, semesterName(item.semester), hours, stats.hoursN, excluded.has(item.id) ? "No" : "Sí", "Estimación simulada"])} />}
    </div>}
  </Panel>;
}

export function Effort({ rows, selectedIds, sampleCourse, showSample, period }: {
  rows: ComparisonRow[]; selectedIds: Set<string>; sampleCourse: string; showSample: boolean; period: string;
}) {
  const { pinned } = useInspection();
  const selected = rows.filter(({ item }) => selectedIds.has(item.id));
  const focus = rows.find(({ item }) => item.id === pinned) ?? rows[0];
  const metrics: Column<ComparisonRow>[] = [
    { key: "hours", label: "Horas semanales", numeric: true, value: (row) => row.hours, cell: (row) => <Metric value={row.hours} max={60} suffix=" h" n={row.stats.hoursN} /> },
    { key: "difficulty", label: "Dificultad", hint: "Escala 1–5", numeric: true, value: (row) => row.difficulty,
      cell: (row) => <Metric value={row.difficulty} suffix="/5" n={row.stats.difficultyN} /> },
    { key: "grade", label: "Nota media", hint: "Escala 0–10", numeric: true, value: (row) => row.grade,
      cell: (row) => <Metric value={row.grade} max={10} suffix="/10" n={row.stats.graded} /> },
  ];
  const documented = signalColumns(methods, ({ proof }) => methodologyText(proof?.guide));
  const evaluation: Column<ComparisonRow> = {
    key: "evaluation", label: "Evaluación", value: ({ proof }) => assessmentLabel(proof?.guide), cell: ({ proof }) => assessmentLabel(proof?.guide),
  };
  return <div className={styles.stack}>
    <div className={styles.split}>
      {showSample ? <Comparison title="Dedicación, dificultad y rendimiento" note="Medias calculadas sobre las respuestas válidas de cada medida."
        rows={rows} columns={metrics} provenance="Simulado" meta={<Source>Simulado</Source>}
        extraFields={["Periodo", "n horas", "n dificultad", "n nota"]}
        extraValues={({ stats }) => [sampleCourse, stats.hoursN, stats.difficultyN, stats.graded]} /> :
        <Comparison title="Metodologías y evaluación" note="Menciones detectadas en evaluación y actividades." rows={rows} columns={[evaluation, ...documented]} provenance="Guías docentes"
          meta={<Source>Guía docente</Source>} extraFields={["Curso", "Fuente"]} extraValues={({ proof }) => [proof?.guide?.course, proof?.guide?.sourceUrl]} />}
      <Workload selected={selected} period={period} enabled={showSample} />
    </div>
    <div className={styles.split}>
      {showSample ? <Comparison title="Metodologías y evaluación" note="Menciones detectadas en evaluación y actividades."
        rows={rows} columns={[evaluation, ...documented]} provenance="Guías docentes" meta={<Source>Guía docente</Source>}
        extraFields={["Curso", "Fuente"]} extraValues={({ proof }) => [proof?.guide?.course, proof?.guide?.sourceUrl]} /> : <GuideInspector row={focus} mode="methods" />}
      {showSample && <GuideInspector row={focus} mode="methods" />}
    </div>
    <Panel title="Tablas de esfuerzo y docencia">
      {showSample && <DetailTable title="Ver dedicación, dificultad y nota por asignatura"
        columns={["Asignatura", "Curso", { label: "Horas / semana", kind: "number" }, "n dedicación",
          { label: "Dificultad /5", kind: "number" }, "n dificultad", { label: "Nota media /10", kind: "number" }, "Calificaciones", "Procedencia"]}
        rows={() => rows.filter(({ stats }) => stats.n > 0).map(({ item, hours, difficulty, grade, stats }) =>
          [item.name, sampleCourse === "all" ? "Todos los cursos" : sampleCourse, hours, stats.hoursN, difficulty, stats.difficultyN, grade, stats.graded, "Estimación simulada"])} />}
      <GuideTable title="Ver evidencias de metodologías docentes" rows={rows} signals={methods} extract={methodologyText} />
      <DetailTable title="Ver extractos de evaluación y actividades"
        columns={["Asignatura", "Curso", "Sistema de evaluación", "Actividades de aprendizaje", guideSource]}
        rows={() => rows.map(({ item, proof }) => [item.name, proof?.guide?.course, proof?.guide?.assessment || null,
          proof?.guide?.activities || null, proof?.guide?.sourceUrl])} />
    </Panel>
  </div>;
}

function subjectState(item: DecisionSubject, completed: Set<string>, draft: DecisionDraft) {
  if (completed.has(item.id)) return "Superada";
  if (draft.subjectIds.includes(item.id)) return "En el borrador";
  return "Pendiente";
}

export function Organization({ rows, draftItems, draft, completed, earned, creditsRemaining, pendingCount, totalCredits, onDraft }: {
  rows: ComparisonRow[]; draftItems: DecisionSubject[]; draft: DecisionDraft; completed: Set<string>;
  earned: number; creditsRemaining: number; pendingCount: number; totalCredits: number; onDraft: (id: string) => void;
}) {
  const [scope, setScope] = useState("comparison");
  const [availability, setAvailability] = useState("all");
  const draftCredits = selectionCredits(draftItems);
  const groupRows = scope === "draft" ? draftItems : rows.map(({ item }) => item);
  const inView = groupRows.filter((item) => availability === "all" || item.knownUnavailable === (availability === "unavailable"));
  const periodGroups = [...new Set(inView.map((item) => item.semester))].sort((a, b) => (a ?? "z").localeCompare(b ?? "z"));
  const outside = draftItems.filter((item) => isOutsidePeriod(item, draft.period)).length;
  const columns: Column<{ item: DecisionSubject }>[] = [
    { key: "credits", label: "ECTS", numeric: true, value: ({ item }) => item.ects, cell: ({ item }) => fmt(item.ects) },
    { key: "year", label: "Curso del plan", numeric: true, value: ({ item }) => item.year, cell: ({ item }) => item.year ? `${item.year}.º` : "—" },
    { key: "period", label: "Periodo", value: ({ item }) => item.semester, cell: ({ item }) => semesterName(item.semester) },
    { key: "type", label: "Tipo", value: ({ item }) => subjectTypes[item.type ?? ""] ?? item.type, cell: ({ item }) => subjectTypes[item.type ?? ""] ?? item.type ?? "—" },
    { key: "status", label: "Estado", value: ({ item }) => subjectState(item, completed, draft), cell: ({ item }) => subjectState(item, completed, draft) },
    { key: "availability", label: "Oferta", value: ({ item }) => Number(item.knownUnavailable),
      cell: ({ item }) => item.knownUnavailable ? "No ofertada" : "Por confirmar" },
    { key: "draft", label: "Borrador", cell: ({ item }) => !completed.has(item.id) && !item.knownUnavailable
      ? <button className={styles.button} type="button" onClick={() => onDraft(item.id)}
        aria-label={`${draft.subjectIds.includes(item.id) ? "Ver en el borrador" : "Añadir al borrador"}: ${item.name}`}>
        {draft.subjectIds.includes(item.id) ? "Ver" : "Añadir"}
      </button> : "—" },
  ];
  const delta = draft.target - draftCredits;
  return <div className={styles.stack}>
    <section className={styles.panel} aria-label="Créditos del plan y borrador">
      <div className={styles.summaryStrip}>
        <div><strong>{fmt(earned)} ECTS</strong><small>Superados{totalCredits > 0 ? ` de ${fmt(totalCredits)}` : ""}</small></div>
        <div><strong>{totalCredits > 0 ? `${fmt(creditsRemaining)} ECTS` : "—"}</strong><small>Por completar · {pendingCount} asignaturas pendientes</small></div>
        <div><strong>{fmt(draftCredits)}{draft.target > 0 ? ` / ${fmt(draft.target)}` : ""} ECTS</strong><small>Borrador · {semesterName(draft.period)} · {draft.target > 0 ? delta < 0
          ? `${fmt(-delta)} ECTS sobre el objetivo` : `${fmt(delta)} ECTS hasta el objetivo` : "Borrador sin objetivo"}</small></div>
        <div><strong>{fmt(selectionCredits(rows.map(({ item }) => item)))} ECTS</strong><small>En la comparación</small></div>
      </div>
      {outside > 0 && <div className={styles.details}><p className={styles.meta}>{outside} {outside === 1 ? "asignatura del borrador pertenece" : "asignaturas del borrador pertenecen"} a otro semestre.</p></div>}
    </section>
    <Comparison title="Planificación académica" note="Curso y periodo del catálogo. La oferta, los horarios y los grupos se confirman por separado."
      rows={inView.map((item) => ({ item }))} columns={columns} provenance="Catálogo y expediente"
      meta={<>
        <SelectField label="Asignaturas en vista" value={scope} options={[["comparison", "Comparación"], ["draft", "Mi borrador"]]} onChange={setScope} />
        <SelectField label="Oferta" value={availability} options={[["all", "Cualquier estado"], ["unavailable", "No ofertadas"], ["unknown", "Por confirmar"]]} onChange={setAvailability} />
      </>} extraFields={["Fuente del catálogo"]} extraValues={({ item }) => [item.sourceUrl]} />
    <Panel title="Distribución por periodo" note="Créditos y asignaturas agrupados por curso y tipo." meta={<Source>Catálogo</Source>}>
      <div className={`${styles.body} ${styles.periodGrid}`}>{periodGroups.map((period) => {
        const periodItems = inView.filter((item) => item.semester === period);
        const years = [...new Set(periodItems.map((item) => item.year))].sort((a, b) => (a ?? Infinity) - (b ?? Infinity));
        return <section className={styles.group} key={period ?? "none"}>
          <h4>{semesterName(period)}</h4><p className={styles.meta}>{fmt(selectionCredits(periodItems))} ECTS · {periodItems.length} asignaturas</p>
          <ul>{years.map((year) => {
            const items = periodItems.filter((item) => item.year === year);
            return <li key={year ?? "none"}><details><summary>{year === null ? "Curso sin indicar" : `${year}.º curso`} · {fmt(selectionCredits(items))} ECTS</summary>
              <ul>{items.map((item) => <li key={item.id}><SubjectButton item={item} /> <small>{subjectTypes[item.type ?? ""]} · {fmt(item.ects)} ECTS</small></li>)}</ul>
            </details></li>;
          })}</ul>
        </section>;
      })}</div>
    </Panel>
    <Panel title="Tablas de organización">
      <DetailTable title="Ver créditos por periodo, curso y tipo"
        columns={["Periodo", "Curso", "Tipo", "Asignaturas", { label: "ECTS", kind: "number" }]}
        rows={() => {
          const grouped = new Map<string, DecisionSubject[]>();
          for (const item of inView) {
            const key = JSON.stringify([item.semester, item.year, item.type]);
            const group = grouped.get(key) ?? [];
            group.push(item);
            grouped.set(key, group);
          }
          return [...grouped.values()].map((group) => {
            const item = group[0];
            return [semesterName(item.semester), item.year, subjectTypes[item.type ?? ""] ?? item.type ?? "Sin indicar", group.length, selectionCredits(group)];
          });
        }} />
      <DetailTable title="Ver créditos, oferta y estado por asignatura"
        columns={["Asignatura", "Código", { label: "ECTS", kind: "number" }, "Curso", "Periodo", "Tipo", "Oferta", "Estado", { label: "Catálogo", kind: "link" }]}
        rows={() => inView.map((item) => [item.name, item.code, item.ects, item.year, semesterName(item.semester),
          subjectTypes[item.type ?? ""] ?? item.type, item.knownUnavailable ? "No ofertada" : "Por confirmar", subjectState(item, completed, draft), item.sourceUrl])} />
      <DetailTable title="Ver las asignaturas de mi borrador" columns={["Asignatura", { label: "ECTS", kind: "number" }, "Periodo", "Estado"]}
        rows={() => draftItems.map((item) => [item.name, item.ects, semesterName(item.semester), subjectState(item, completed, draft)])} />
    </Panel>
  </div>;
}

export function Formation({ rows }: { rows: ComparisonRow[] }) {
  const { pinned } = useInspection();
  const focus = rows.find(({ item }) => item.id === pinned) ?? rows[0];
  const [mode, setMode] = useState<"topics" | "technologies">("topics");
  const [signal, setSignal] = useState("");
  const [split, setSplit] = useState(false);
  const [groupB, setGroupB] = useState<Set<string>>(() => new Set());
  const definitions = mode === "topics" ? topics : technologies;
  const documented = useMemo(() => rows.filter(({ proof }) => Boolean(proof?.guide?.program.trim())), [rows]);
  const present = definitions.filter(({ pattern }) => documented.some(({ proof }) => pattern.test(proof?.guide?.program ?? "")));
  const activeSignal = present.find(({ name }) => name === signal);
  const visible = activeSignal ? rows.filter(({ proof }) => activeSignal.pattern.test(proof?.guide?.program ?? "")) : rows;
  const content = signalColumns(present, (row) => row.proof?.guide?.program ?? "");
  const guideColumn: Column<ComparisonRow> = {
    key: "guide", label: "Temario", value: ({ proof }) => proof?.guide?.program.trim() ? proof.guide.course : null,
    cell: ({ proof }) => proof?.guide?.program.trim() ? <a href={proof.guide.sourceUrl}>{proof.guide.course}</a> : "Sin extracto",
  };
  const sets = split ? [documented.filter(({ item }) => !groupB.has(item.id)), documented.filter(({ item }) => groupB.has(item.id))] : [documented];
  return <div className={styles.stack}>
    <div className={styles.split}>
      <Comparison title={mode === "topics" ? "Temas en las guías docentes" : "Tecnologías citadas en los temarios"}
        note={present.length ? "Coincidencias textuales en extractos de temario." : "Sin coincidencias en las categorías disponibles. Consulta las guías para conocer su contenido."}
        rows={visible} columns={[guideColumn, ...content]} provenance="Guías docentes"
        meta={<>
          <button type="button" className={styles.button} aria-pressed={mode === "topics"} onClick={() => { setMode("topics"); setSignal(""); }}>Temas</button>
          <button type="button" className={styles.button} aria-pressed={mode === "technologies"} onClick={() => { setMode("technologies"); setSignal(""); }}>Tecnologías</button>
          <SelectField label={mode === "topics" ? "Filtrar por tema" : "Filtrar por tecnología"} value={activeSignal?.name ?? ""}
            options={[["", "Todas las asignaturas"], ...present.map(({ name }) => [name, name] as const)]} onChange={setSignal} />
        </>} extraFields={["Curso", "Fuente"]} extraValues={({ proof }) => [proof?.guide?.course, proof?.guide?.sourceUrl]} />
      <GuideInspector row={focus} mode="formation" />
    </div>
    <Panel title="Cobertura documental" note="Proporción de temarios disponibles que citan cada categoría. La taxonomía temática está orientada a Informática."
      meta={<button type="button" className={styles.button} aria-pressed={split} onClick={() => setSplit(!split)}>Comparar dos grupos</button>}>
      {!present.length ? <Empty>Los temarios disponibles no permiten calcular cobertura para estas categorías.</Empty> : <div className={styles.body}>
        {split && <details className={styles.details}>
          <summary>Elegir asignaturas del grupo B</summary>
          <ul className={styles.scrollList}>{rows.map(({ item }) => <li key={item.id}><label className={styles.check}>
            <input type="checkbox" checked={groupB.has(item.id)} onChange={(event) => setGroupB((old) => {
              const next = new Set(old);
              if (event.target.checked) next.add(item.id);
              else next.delete(item.id);
              return next;
            })} />
            <SubjectMark id={item.id} />{item.name}
          </label></li>)}</ul>
        </details>}
        <div className={styles.tableScroll} role="region" aria-label="Cobertura documental por grupo" tabIndex={0}><table className={styles.table}>
          <thead><tr><th scope="col">Categoría</th>{sets.map((set, i) => <th key={i} scope="col" data-numeric="true">
            {split ? `Grupo ${i === 0 ? "A" : "B"}` : "Selección"} <small>{set.length} temarios disponibles</small>
          </th>)}</tr></thead>
          <tbody>{definitions.map(({ name, pattern }) => <tr key={name}><th scope="row">{name}</th>{sets.map((set, i) => {
            const found = set.filter(({ proof }) => pattern.test(proof?.guide?.program ?? "")).length;
            return <td key={i} data-numeric="true"><Metric value={set.length ? found * 100 / set.length : null} max={100} suffix="%" n={set.length} /></td>;
          })}</tr>)}</tbody>
        </table></div>
        <p className={styles.meta}>Las coincidencias indican cobertura textual. Para conocer las competencias y el nivel esperado, consulta los resultados de aprendizaje de la guía.</p>
      </div>}
    </Panel>
    <Panel title="Tablas y extractos de formación">
      <GuideTable title={mode === "topics" ? "Ver evidencias por tema" : "Ver evidencias por tecnología"}
        rows={visible} signals={activeSignal ? [activeSignal] : definitions} extract={(guide) => guide?.program ?? ""} />
      <DetailTable title="Ver cobertura por grupo"
        columns={["Categoría", "Grupo", "Temarios que citan la categoría", "Temarios disponibles", { label: "Cobertura", kind: "percent" }]}
        rows={() => definitions.flatMap(({ name, pattern }) => sets.map((set, i) => {
          const found = set.filter(({ proof }) => pattern.test(proof?.guide?.program ?? "")).length;
          return [name, split ? i === 0 ? "Grupo A" : "Grupo B" : "Selección", found, set.length, set.length ? found * 100 / set.length : null];
        }))} />
      <DetailTable title="Ver temarios, resultados de aprendizaje y orientaciones"
        columns={["Asignatura", "Curso", "Temario", "Resultados de aprendizaje", "Orientaciones", guideSource]}
        rows={() => visible.map(({ item, proof }) => [item.name, proof?.guide?.course, proof?.guide?.program || null,
          proof?.guide?.outcomes || null, proof?.guide?.basic || null, proof?.guide?.sourceUrl])} />
    </Panel>
  </div>;
}
