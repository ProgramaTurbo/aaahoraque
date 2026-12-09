"use client";

import { useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { semesterName, subjectTypes, type Period } from "@/lib/subjects/decision";
import { topics, technologies } from "@/lib/subjects/guide-signals";
import { coincidentPoints } from "@/lib/subjects/observatory-comparison";
import { compositionDifference, dominance, numericalDifference, planLoad, rowsForPeriod, signed, summarizePlan, validTarget,
  type DominanceCriterion, type PlanningRow, type SavedDecision, type Semester } from "@/lib/subjects/semester-analysis";
import { subjectColor } from "@/lib/subjects/observatory-visual-model";
import { preferenceLabels, subjectPreferenceFields } from "@/lib/subjects/progress";
import { Empty, ExportCsv, fmt, format, Heat, Panel, SelectField, Source, SubjectMark, useInspection } from "../observatory/ui";
import ui from "../observatory/observatory.module.css";
import { CourseField, NumberField, PeriodField } from "./planner-controls";
import styles from "./semester.module.css";

type Starter = { scenario: SavedDecision; rows: PlanningRow[] };
function buildMetrics(picks: Starter[], completed: ReadonlySet<string>, budget: number | null, period: Period, year: string) {
  return picks.map(({ scenario, rows: full }) => {
    const rows = rowsForPeriod(full, period, year);
    const relevant = period === "annual" ? rows : [...rows, ...full.filter(({ item }) =>
      (year === "all" || String(item.year ?? "unknown") === year) && !["1", "2", "annual"].includes(item.semester ?? ""))];
    const total = summarizePlan(rows, completed);
    const fullSummary = summarizePlan(full, completed);
    const load = { "1": planLoad(relevant, "1", budget), "2": planLoad(relevant, "2", budget) };
    return { scenario, full, rows, total, fullSummary, load, offPeriod: full.filter(({ item }) =>
      scenario.period !== "annual" && (item.semester === "1" || item.semester === "2") && item.semester !== scenario.period).length };
  });
}
type Alternative = ReturnType<typeof buildMetrics>[number];
type Measure = { label: string; unit?: string; value: (row: Alternative) => number | null; note?: (row: Alternative) => string; delta?: (row: Alternative) => number | null };
type Group = { name: string; measures: Measure[] };
const scenarioName = (scenario: SavedDecision) => scenario.name ?? "Escenario";

function ScenarioButton({ item }: { item: SavedDecision }) {
  const { enter, leave, pin, pinned } = useInspection();
  return <button type="button" className={ui.subject} aria-pressed={pinned === item.id}
    onPointerEnter={() => enter(item.id)} onPointerLeave={() => leave(item.id)} onFocus={() => enter(item.id)} onBlur={() => leave(item.id)} onClick={() => pin(item.id)}>
    <SubjectMark id={item.id} /><span className={ui.subjectName}>{scenarioName(item)}</span>
  </button>;
}

function SummaryTable({ groups, rows, reference, children }: { groups: Group[]; rows: Alternative[]; reference: Alternative; children?: ReactNode }) {
  const { active, enter, leave } = useInspection();
  return <Panel title="Comparación de alternativas" note="Diferencias respecto a la referencia, en las unidades de cada indicador."
    meta={<ExportCsv title="Comparación de escenarios" fields={["Escenario", "Referencia", ...groups.flatMap((group) => group.measures.map((item) => `${group.name} · ${item.label}${item.unit ?? ""}`))]}
      records={rows.map((row) => [scenarioName(row.scenario), scenarioName(reference.scenario), ...groups.flatMap((group) => group.measures.map((item) => item.value(row)))])} />}>
    <div className={ui.tableScroll} role="region" aria-label="Matriz comparativa por escenario" tabIndex={0}>
      <table className={`${ui.table} ${styles.matrix}`}>
        <caption className="sr-only">Indicadores por escenario y diferencias respecto a {scenarioName(reference.scenario)}.</caption>
        <thead><tr><th scope="col">Indicador</th>{rows.map(({ scenario }) => <th scope="col" key={scenario.id} data-highlight={active === scenario.id || undefined}>
          <ScenarioButton item={scenario} />{scenario.id === reference.scenario.id && <small className={styles.activeBadge}>Referencia</small>}
        </th>)}</tr></thead>
        {groups.map((group) => <tbody key={group.name}>
          <tr><th scope="rowgroup" colSpan={rows.length + 1} data-group>{group.name}</th></tr>
          {group.measures.map((measure) => {
            const getDelta = measure.delta ?? measure.value;
            const base = getDelta(reference);
            const differences = rows.map((row) => {
              const result = getDelta(row);
              return result === null || base === null ? null : numericalDifference(result, base);
            });
            const max = Math.max(1, ...differences.map((value) => Math.abs(value ?? 0)));
            return <tr key={measure.label}><th scope="row">{measure.label}</th>{rows.map((row, index) => {
              const value = measure.value(row);
              const diff = differences[index];
              const isBase = row.scenario.id === reference.scenario.id;
              return <td key={row.scenario.id} data-highlight={active === row.scenario.id || undefined} data-reference={isBase || undefined}
                onPointerEnter={() => enter(row.scenario.id)} onPointerLeave={() => leave(row.scenario.id)}>
                <span className={styles.entry}>
                  <strong>{format(value, measure.unit)}</strong>
                  {measure.note && <small>{measure.note(row)}</small>}
                  {diff !== null && !isBase && <span className={styles.delta}>{signed(diff, fmt)}{measure.unit}<span className="sr-only"> frente a la referencia</span></span>}
                  {diff !== null && diff !== 0 && !isBase && <span className={styles.deltaLine} aria-hidden="true">
                    <i style={{ left: `${diff < 0 ? 50 + diff * 50 / max : 50}%`, width: `${Math.abs(diff * 50 / max)}%` }} />
                  </span>}
                </span>
              </td>;
            })}</tr>;
          })}
        </tbody>)}
      </table>
    </div>
    {children}
  </Panel>;
}

function Membership({ rows, reference, onObservatory }: { rows: Alternative[]; reference: Alternative; onObservatory: (id: string) => void }) {
  const [scope, setScope] = useState("all");
  const [focus, setFocus] = useState<string>();
  const { active, enter, leave } = useInspection();
  const byId = new Map(rows.flatMap((row) => row.rows).map((row) => [row.item.id, row]));
  const sets = new Map(rows.map(({ scenario, rows }) => [scenario.id, new Set(rows.map(({ item }) => item.id))]));
  const baseline = sets.get(reference.scenario.id)!;
  const count = (id: string) => [...sets.values()].filter((set) => set.has(id)).length;
  const shown = [...byId.values()].filter(({ item }) => scope === "all" || (scope === "common" ? count(item.id) === rows.length : count(item.id) < rows.length))
    .sort((a, b) => count(b.item.id) - count(a.item.id) || a.item.name.localeCompare(b.item.name, "es"));
  const last = focus ? byId.get(focus) : undefined;
  return <Panel title="Composición de los escenarios" note="Las incorporaciones y retiradas se calculan respecto a la referencia en el horizonte visible."
    meta={<SelectField label="Asignaturas de la matriz" value={scope} onChange={setScope}
      options={[["all", "Todas"], ["changes", "Diferencias"], ["common", "Comunes a todos"]]} />}>
    {!shown.length ? <Empty>No hay asignaturas con este filtro.</Empty> : <div className={ui.tableScroll} role="region" aria-label="Matriz de pertenencia de asignaturas" tabIndex={0}>
      <table className={`${ui.table} ${styles.matrix} ${styles.membership}`}>
        <thead><tr><th scope="col">Asignatura</th><th scope="col">Catálogo</th>{rows.map(({ scenario }) => <th key={scenario.id} scope="col" data-highlight={active === scenario.id || undefined}><ScenarioButton item={scenario} /></th>)}</tr></thead>
        <tbody>
          <tr><th scope="row">ECTS en común<br />con la referencia</th><td>ECTS</td>{rows.map((row) => <td key={row.scenario.id}>
            <strong>{fmt(compositionDifference(reference.rows, row.rows).sharedCredits)}</strong>
          </td>)}</tr>
          {shown.map(({ item, mentions, proof }) => <tr key={item.id} data-active={focus === item.id || undefined}>
            <th scope="row"><button type="button" className={ui.subject} aria-pressed={focus === item.id} onClick={() => setFocus(focus === item.id ? undefined : item.id)}>
              <SubjectMark id={item.id} /><span><span className={ui.subjectName}>{item.name}</span><small className={ui.code}>{item.code ?? ""}</small></span>
            </button></th>
            <td><span className={styles.captioned}>{fmt(item.ects)} ECTS · {subjectTypes[item.type ?? ""] ?? "Tipo sin indicar"}
              <small>{mentions.join(" · ") || semesterName(item.semester)}</small>{proof?.guide && <a href={proof.guide.sourceUrl}>Guía {proof.guide.course}</a>}</span></td>
            {rows.map(({ scenario }) => {
              const present = sets.get(scenario.id)!.has(item.id);
              const inBase = baseline.has(item.id);
              const kind = present && !inBase ? "added" : !present && inBase ? "removed" : undefined;
              return <td key={scenario.id} data-membership={kind} data-highlight={active === scenario.id || undefined}
                onPointerEnter={() => enter(scenario.id)} onPointerLeave={() => leave(scenario.id)}>
                {kind === "added" ? "+ Añadida" : kind === "removed" ? "− Retirada" : present ? count(item.id) === rows.length ? "Común" : count(item.id) === 1 ? "Exclusiva" : "Incluida" : "—"}
              </td>;
            })}
          </tr>)}
        </tbody>
      </table>
    </div>}
    {last && <div className={ui.body}><div className={ui.tools}><strong>{last.item.name}</strong>
      <button type="button" className={ui.button} onClick={() => onObservatory(last.item.id)}>Ver en el Observatorio</button></div></div>}
  </Panel>;
}

const themeCount = (row: Alternative, theme: string) => row.rows.filter(({ signals }) => signals.themes.includes(theme)).length;
const themeShare = (row: Alternative, theme: string) => row.total.docs.covered > 0 ? 100 * themeCount(row, theme) / row.total.docs.covered : null;
const chartModes = [["credits", "ECTS y dedicación"], ["satisfaction", "Satisfacción y dedicación"], ["grades", "Nota media y dificultad"], ["theme", "Cobertura temática y dedicación"]] as const;

function Tradeoffs({ rows, semester, theme }: { rows: Alternative[]; semester: Semester; theme: string }) {
  const { active, pinned, enter, leave, pin } = useInspection();
  const [mode, setMode] = useState("credits");
  const [group, setGroup] = useState<string>();
  const [hover, setHover] = useState<string>();
  const [dismissed, setDismissed] = useState<string>();
  const x = mode === "grades" ? { label: "Dificultad (1–5)", min: 1, max: 5, get: (row: Alternative) => row.total.sample.difficulty } :
    { label: `Dedicación (h/sem) · S${semester}`, min: 0, max: Math.max(5, Math.ceil(Math.max(0, ...rows.map((row) => row.load[semester].hours ?? 0)) / 5) * 5),
      get: (row: Alternative) => row.load[semester].full ? row.load[semester].hours : null };
  const ys = {
    credits: { label: "Créditos (ECTS)", min: 0, max: Math.max(6, Math.ceil(Math.max(0, ...rows.map(({ total }) => total.credits)) / 6) * 6), get: (row: Alternative) => row.total.credits },
    satisfaction: { label: "Satisfacción (1–5)", min: 1, max: 5, get: (row: Alternative) => row.total.sample.satisfaction },
    grades: { label: "Nota media (0–10)", min: 0, max: 10, get: (row: Alternative) => row.total.sample.grade },
    theme: { label: "Cobertura documental (%)", min: 0, max: 100, get: (row: Alternative) => theme ? themeShare(row, theme) : null },
  };
  const y = ys[mode as keyof typeof ys];
  const points = coincidentPoints(rows.flatMap((row) => {
    if (!row.total.count) return [];
    const a = x.get(row), b = y.get(row);
    return a === null || b === null ? [] : [{ row, x: a, y: b }];
  }));
  const shown = points.find((point) => point.key === hover) ?? points.find((point) => point.points.some(({ row }) => row.scenario.id === active))
    ?? points.find((point) => point.key === group);
  const position = (value: number, axis: typeof x) => 100 * (value - axis.min) / (axis.max - axis.min);
  const ticks = (axis: typeof x) => Array.from({ length: 5 }, (_, i) => axis.min + (axis.max - axis.min) * i / 4);

  return <Panel title="Compromisos" note="Cada punto representa un escenario. Pulsa para fijar sus valores."
    meta={<Source kind={mode === "theme" ? "guide" : "sample"}>{mode === "theme" ? "Guías y simulación" : "Con simulación"}</Source>}>
    <div className={ui.body}>
      <SelectField label="Variables del diagrama" value={mode} options={chartModes} onChange={(value) => { setMode(value); setGroup(undefined); setHover(undefined); setDismissed(undefined); }} />
      {!points.length ? <p className={ui.meta}>{mode === "theme" && !theme ? "Elige un interés formativo en las opciones de análisis."
        : "Ningún escenario tiene las dos medidas necesarias para esta vista."}</p> : <>
        <div className={ui.plot} role="group" aria-label={`Compromisos. Eje X: ${x.label}. Eje Y: ${y.label}.`}>
          <p className={ui.yTitle}>{y.label}</p>
          <div className={ui.plotArea}>
            {ticks(x).map((tick) => <span className={ui.xGrid} key={tick} aria-hidden="true" style={{ left: `${position(tick, x)}%` }}><small>{fmt(tick)}</small></span>)}
            {ticks(y).map((tick) => <span className={ui.yGrid} key={tick} aria-hidden="true" style={{ bottom: `${position(tick, y)}%` }}><small>{fmt(tick)}</small></span>)}
            {points.map(({ key, x: vx, y: vy, points }) => {
              const item = points[0].row.scenario;
              const single = points.length === 1;
              const label = single ? scenarioName(item) : `${points.length} escenarios coinciden`;
              const values = `${x.label}: ${fmt(vx)} · ${y.label}: ${fmt(vy)}`;
              const hovered = shown?.key === key;
              const pressed = group === key || points.some(({ row }) => row.scenario.id === pinned);
              function highlight() { setHover(key); if (single) enter(item.id); }
              function clear() { setHover((value) => value === key ? undefined : value); setDismissed(undefined); if (single) leave(item.id); }
              return <div key={key} className={ui.mark} data-active={hovered || undefined} data-muted={Boolean(shown && !hovered) || undefined}
                style={{ left: `${position(vx, x)}%`, bottom: `${position(vy, y)}%`, "--id-color": subjectColor(item.id) } as CSSProperties}
                onPointerEnter={highlight} onPointerLeave={clear}>
                <button type="button" className={`${ui.markButton} ${styles.analysisPoint}`} aria-pressed={pressed} aria-label={`${label}. ${values}`}
                  onFocus={highlight} onBlur={clear} onKeyDown={(event) => { if (event.key === "Escape") setDismissed(key); }}
                  onClick={() => {
                    if (single) { setGroup(undefined); pin(item.id); }
                    else setGroup((value) => value === key ? undefined : key);
                  }}><span>{single ? "" : points.length}</span></button>
                {hovered && dismissed !== key && <span className={`${ui.plotTip} ${styles.axisTip}`} data-right={position(vx, x) > 50 || undefined}
                  data-down={position(vy, y) > 63 || undefined} aria-hidden="true"><strong>{label}</strong><small>{values}</small></span>}
              </div>;
            })}
          </div>
          <p className={ui.xTitle}>{x.label}</p>
        </div>
        <div className={ui.group} aria-label="Detalle del punto">
          {shown ? <ul>{shown.points.map(({ row, x: vx, y: vy }) => <li key={row.scenario.id}>
            <ScenarioButton item={row.scenario} /><p className={ui.meta}>{x.label} {fmt(vx)} · {y.label} {fmt(vy)}</p>
          </li>)}</ul> : <p className={ui.meta}>Enfoca o toca un punto para leer sus valores.</p>}
        </div>
      </>}
      <p className={ui.meta}>{rows.length - points.reduce((n, point) => n + point.points.length, 0)} sin pareja de valores. {mode === "theme" && theme ? `Interés: ${theme}.` : "Las horas requieren cobertura completa del periodo."}</p>
    </div>
  </Panel>;
}

function DocumentationMatrix({ rows }: { rows: Alternative[] }) {
  const { active } = useInspection();
  const [mode, setMode] = useState("themes");
  const definitions = mode === "themes" ? topics : technologies;
  const available = definitions.filter(({ name }) => rows.some(({ total }) =>
    (mode === "themes" ? total.docs.themes : total.docs.technologies).has(name)));
  return <Panel title="Cobertura en las guías docentes" note="Temarios que mencionan cada categoría entre los disponibles."
    meta={<SelectField label="Categorías de cobertura" value={mode} onChange={setMode} options={[["themes", "Temas"], ["tech", "Tecnologías"]]} />}>
    {!available.length ? <Empty>Sin coincidencias documentadas en las categorías disponibles.</Empty> :
      <div className={ui.tableScroll} role="region" aria-label="Matriz de cobertura de guías" tabIndex={0}>
        <table className={`${ui.table} ${styles.matrix}`}>
          <thead><tr><th scope="col">Categoría</th>{rows.map(({ scenario }) => <th key={scenario.id} scope="col"><ScenarioButton item={scenario} /></th>)}</tr></thead>
          <tbody>{available.map(({ name }) => <tr key={name}><th scope="row">{name}</th>{rows.map((row) => {
            const matched = row.rows.filter(({ signals }) => (mode === "themes" ? signals.themes : signals.tech).includes(name));
            const total = row.total.docs.covered;
            return <td key={row.scenario.id} data-highlight={active === row.scenario.id || undefined}>
              <Heat value={total ? matched.length / total : undefined}>{total ? `${matched.length}/${total}` : "—"}</Heat>
            </td>;
          })}</tr>)}</tbody>
        </table>
      </div>}
  </Panel>;
}

function Priorities({ rows }: { rows: Alternative[] }) {
  const keys = subjectPreferenceFields.filter((key) => rows.some(({ scenario }) => scenario.preferences?.[key] != null));
  if (!keys.length) return null;
  return <Panel title="Prioridades guardadas" note="Preferencias declaradas, de 0 a 10.">
    <div className={ui.tableScroll} role="region" aria-label="Prioridades guardadas por escenario" tabIndex={0}>
      <table className={`${ui.table} ${styles.matrix}`}>
        <thead><tr><th scope="col">Prioridad</th>{rows.map(({ scenario }) => <th scope="col" key={scenario.id}><ScenarioButton item={scenario} /></th>)}</tr></thead>
        <tbody>{keys.map((key) => <tr key={key}><th scope="row">{preferenceLabels[key]}</th>
          {rows.map(({ scenario }) => <td data-numeric key={scenario.id}>{format(scenario.preferences?.[key], "/10")}</td>)}
        </tr>)}</tbody>
      </table>
    </div>
  </Panel>;
}

function Pareto({ rows, target, semester, theme }: { rows: Alternative[]; target: number; semester: Semester; theme: string }) {
  const [directions, setDirections] = useState<Record<string, string>>({});
  const choices: { id: string; label: string; unit: string; value: (row: Alternative) => number | null }[] = [
    { id: "gap", label: "Distancia al objetivo de créditos", unit: " ECTS", value: ({ total }) => total.count && validTarget(target) ? Math.abs(total.credits - target) : null },
    { id: "work", label: `Dedicación S${semester}`, unit: " h/sem", value: (row) => row.load[semester].full ? row.load[semester].hours : null },
    { id: "difficulty", label: "Dificultad percibida", unit: "/5", value: ({ total }) => total.sample.coveredDifficulty === total.count ? total.sample.difficulty : null },
    { id: "satisfaction", label: "Satisfacción", unit: "/5", value: ({ total }) => total.sample.coveredSatisfaction === total.count ? total.sample.satisfaction : null },
    { id: "theme", label: "Cobertura del interés formativo", unit: "%", value: (row) => theme && row.total.docs.covered === row.total.count ? themeShare(row, theme) : null },
  ];
  const criteria = choices.flatMap((choice): (DominanceCriterion<Alternative> & { unit: string })[] => {
    const direction = directions[choice.id];
    return direction === "min" || direction === "max" ? [{ ...choice, direction }] : [];
  });
  const result = dominance(rows, criteria);
  return <Panel title="Dominancia de Pareto" note="Una alternativa domina a otra si iguala o mejora todos los criterios activados y mejora al menos uno.">
    <div className={ui.body}>
      <details>
        <summary>Elegir los criterios y su dirección</summary>
        <div className={`${styles.filterGrid} mt-2`}>{choices.map((choice) => <SelectField key={choice.id} label={choice.label} value={directions[choice.id] ?? ""}
          options={choice.id === "gap" ? [["", "Excluir"], ["min", "Más cerca del objetivo"]] : [["", "Excluir"], ["min", "Minimizar"], ["max", "Maximizar"]]}
          onChange={(value) => setDirections((current) => ({ ...current, [choice.id]: value }))} />)}</div>
      </details>
      {!result.length ? <p className={ui.meta}>Activa dos o más criterios para evaluar estas alternativas.</p> :
        <ul className={styles.statusList}>{result.map(({ option, missing, by }) => <li key={option.scenario.id}>
          <strong>{scenarioName(option.scenario)} · {missing ? "Datos insuficientes" : by.length ? "Dominada en los criterios activos" : "Sin dominancia observada"}</strong>
          {by.length > 0 && <ul>{by.map((winner) => <li key={winner.scenario.id}><small>{scenarioName(winner.scenario)} · {criteria.map((criterion) =>
            `${criterion.label}: ${format(criterion.value(option), criterion.unit)} → ${format(criterion.value(winner), criterion.unit)}`).join(" · ")}</small></li>)}</ul>}
          {missing && <small>{criteria.filter(({ value }) => value(option) === null).map(({ label }) => label).join(" · ")}</small>}
        </li>)}</ul>}
    </div>
  </Panel>;
}

function Explanation({ rows, reference, target, semester, theme, budget }: {
  rows: Alternative[]; reference: Alternative; target: number; semester: Semester; theme: string; budget: number | null;
}) {
  const { active, pinned } = useInspection();
  const row = rows.find(({ scenario }) => scenario.id === (active ?? pinned)) ?? reference;
  const delta = numericalDifference(row.total.credits, reference.total.credits);
  const gap = numericalDifference(row.total.credits, target);
  const diff = compositionDifference(reference.rows, row.rows);
  const load = row.load[semester];
  const baseLoad = reference.load[semester];
  const difference = load.full && baseLoad.full && load.hours !== null && baseLoad.hours !== null ? numericalDifference(load.hours, baseLoad.hours) : null;
  return <Panel title="Lectura de la alternativa" note="Destaca un escenario en la matriz o en el diagrama.">
    <div className={ui.body}>
      <ScenarioButton item={row.scenario} />
      <ul className={styles.statusList}>
        <li><strong>Objetivo de créditos</strong><small>{fmt(row.total.credits)} ECTS en la vista. {validTarget(target) ?
          gap === 0 ? "Alcanza el objetivo del análisis." : gap > 0 ? `Excede el objetivo en ${fmt(gap)} ECTS.` : `Faltan ${fmt(-gap)} ECTS para el objetivo.` : "Indica un objetivo para analizarlo."}</small></li>
        <li><strong>Disponibilidad · {semesterName(semester)}</strong><small>{load.hours === null ? "Sin dedicación simulada para estimar la carga." :
          `${fmt(load.hours)} h/sem simuladas${load.full ? "." : " · cobertura parcial."}`}{load.margin !== null ? (load.margin < 0
            ? ` Exceso de ${fmt(-load.margin)} h/sem.` : ` Margen de ${fmt(load.margin)} h/sem.`) : budget === null ? " Horas disponibles sin indicar." : " Margen indeterminado."}</small></li>
        <li><strong>{row.scenario.id === reference.scenario.id ? "Escenario de referencia" : `Frente a ${scenarioName(reference.scenario)}`}</strong>
          <small>{row.scenario.id === reference.scenario.id ? `${fmt(row.total.credits)} ECTS en el horizonte visible.` :
            `${signed(delta, fmt)} ECTS · ${diff.added.length} incorporadas · ${diff.removed.length} retiradas · ${fmt(diff.sharedCredits)} ECTS compartidos${difference !== null ? ` · ${signed(difference, fmt)} h/sem en S${semester}` : ""}.`}</small></li>
        {theme && <li><strong>Interés · {theme}</strong><small>{themeCount(row, theme)}/{row.total.docs.covered} temarios disponibles lo citan.</small></li>}
        <li><strong>Expediente y cobertura</strong><small>{row.total.superadas.length} superadas · {row.total.noOffer.length} no ofertadas · {row.offPeriod} fuera del periodo guardado.
          {" "}{row.total.official.covered}/{row.total.count} con resultados oficiales · {row.total.sample.covered}/{row.total.count} con muestra simulada.</small></li>
      </ul>
    </div>
  </Panel>;
}

export function ScenarioAnalysis({ picks, completed, courses, course, onCourse, budget: initialBudget, target: initialTarget, onObservatory }: {
  picks: Starter[]; completed: ReadonlySet<string>; courses: string[]; course: string; onCourse: (value: string) => void;
  budget: number | null; target: number; onObservatory: (id: string) => void;
}) {
  const [referenceId, setReference] = useState("");
  const [period, setPeriod] = useState<Period>("annual");
  const [semester, setSemester] = useState<Semester>("1");
  const [year, setYear] = useState("all");
  const [budgetValue, setBudget] = useState<number | null>(initialBudget);
  const [targetValue, setTarget] = useState(initialTarget);
  const [theme, setTheme] = useState("");
  const [view, setView] = useState("criteria");
  const budget = budgetValue !== null && budgetValue >= 0 && budgetValue <= 168 ? budgetValue : null;
  const effectiveSemester = period === "annual" ? semester : period;
  const alternatives = useMemo(() => buildMetrics(picks, completed, budget, period, year), [picks, completed, budget, period, year]);
  const reference = alternatives.find(({ scenario }) => scenario.id === referenceId) ?? alternatives[0];
  const years = [...new Set(picks.flatMap(({ rows }) => rows.map(({ item }) => item.year)))].sort((a, b) => (a ?? Infinity) - (b ?? Infinity));
  const types = [...new Set(alternatives.flatMap(({ total }) => [...total.types.keys()]))];
  const capacity: Group = { name: "Dedicación semanal · simulada", measures: [] };
  const periods = period === "annual" ? ["1", "2"] as const : [period];
  for (const id of periods) {
    capacity.measures.push(
      { label: `Carga S${id}`, unit: " h/sem", value: (row) => row.load[id].hours, delta: (row) => row.load[id].full ? row.load[id].hours : null,
        note: (row) => {
          const slot = row.load[id];
          return `${slot.rows.length - slot.missing}/${slot.rows.length} con horas${slot.hours !== null && !slot.full ? " · parcial" : ""}${slot.unplaced ? ` · ${slot.unplaced} sin periodo` : ""}`;
        } },
      { label: `Margen S${id}`, unit: " h/sem", value: (row) => row.load[id].margin },
    );
  }
  const groups: Group[] = [
    { name: "Créditos y composición · catálogo", measures: [
      { label: "Créditos en vista", unit: " ECTS", value: ({ total }) => total.credits },
      { label: "Objetivo guardado", unit: " ECTS", value: ({ scenario }) => scenario.target, note: ({ scenario, fullSummary }) =>
        `${fmt(fullSummary.credits)} ECTS en toda la selección · ${semesterName(scenario.period)}` },
      { label: "Asignaturas en vista", value: ({ total }) => total.count },
    ] },
    capacity,
    { name: "Resultados oficiales", measures: [
      { label: "Aprobados", unit: "%", value: ({ total }) => total.official.pass, note: ({ total }) => `${total.official.covered}/${total.count} asignaturas · n=${fmt(total.official.n)}` },
      { label: "No presentados", unit: "%", value: ({ total }) => total.official.absent },
    ] },
    { name: "Resultados y experiencia · muestra simulada", measures: [
      { label: "Aprobados", unit: "%", value: ({ total }) => total.sample.pass, note: ({ total }) => `${total.sample.covered}/${total.count} asignaturas · n=${fmt(total.sample.n)}` },
      { label: "Nota media", unit: "/10", value: ({ total }) => total.sample.grade, note: ({ total }) => `n=${fmt(total.sample.graded)}` },
      { label: "Dificultad", unit: "/5", value: ({ total }) => total.sample.difficulty, note: ({ total }) => `${total.sample.coveredDifficulty}/${total.count} asignaturas · n=${fmt(total.sample.difficultyN)}` },
      { label: "Satisfacción", unit: "/5", value: ({ total }) => total.sample.satisfaction, note: ({ total }) => `${total.sample.coveredSatisfaction}/${total.count} asignaturas · n=${fmt(total.sample.satisfactionN)}` },
    ] },
    { name: "Formación y distribución · guías y catálogo", measures: [
      { label: "Temarios disponibles", value: ({ total }) => total.docs.covered, note: ({ total }) => `de ${total.count} asignaturas` },
      { label: "Tecnologías citadas", value: ({ total }) => total.docs.covered ? total.docs.technologies.size : null },
      ...(theme ? [{ label: theme, unit: "%", value: (row: Alternative) => themeShare(row, theme), note: (row: Alternative) => `${themeCount(row, theme)}/${row.total.docs.covered} temarios` }] : []),
      ...types.map((type) => ({ label: subjectTypes[type] ?? "Tipo sin indicar", unit: " ECTS", value: ({ total }: Alternative) => total.types.get(type)?.credits ?? 0 })),
      ...periods.map((key) => ({ label: semesterName(key), unit: " ECTS", value: ({ total }: Alternative) => total.periods.get(key)?.credits ?? 0 })),
      { label: "Anuales", unit: " ECTS", value: ({ total }) => total.periods.get("annual")?.credits ?? 0 },
      ...(period === "annual" ? [{ label: "Periodo sin confirmar", unit: " ECTS", value: ({ total }: Alternative) => total.periods.get("unknown")?.credits ?? 0 }] : []),
    ] },
  ];
  if (!reference || alternatives.length < 2) return <Panel title="Comparación de alternativas">
    <Empty>Marca al menos dos escenarios guardados para ver sus diferencias.</Empty>
  </Panel>;

  return <>
    <section className={ui.panel} aria-label="Opciones de análisis">
      <div className={`${ui.body} ${styles.analysisBar}`}>
        <SelectField label="Escenario de referencia" value={reference.scenario.id} onChange={setReference}
          options={alternatives.map(({ scenario }) => [scenario.id, scenarioName(scenario)] as const)} />
        <PeriodField label="Horizonte de comparación" value={period} onChange={setPeriod} />
        <NumberField label="Horas disponibles en el análisis" value={budgetValue} max={168} onChange={setBudget} />
        <NumberField label="Objetivo de ECTS del análisis" value={targetValue || null} min={1} max={120} onChange={(value) => setTarget(value ?? 0)} />
      </div>
      <details className={styles.detailBox}>
        <summary>Filtros y variables del análisis</summary>
        <p className={ui.meta}>Los filtros y objetivos se aplican a esta comparación.</p>
        <div className={`${styles.analysisBar} pb-2`}>
          {period === "annual" && <SelectField label="Semestre de la dispersión y Pareto" value={semester} onChange={(value) => setSemester(value === "2" ? "2" : "1")}
            options={[["1", "Primer semestre"], ["2", "Segundo semestre"]]} />}
          <SelectField label="Curso del plan" value={year} onChange={setYear} options={[["all", "Todos"], ...years.map((item) =>
            [String(item ?? "unknown"), item === null ? "Sin confirmar" : `${item}.º curso`] as const)]} />
          <CourseField courses={courses} course={course} onChange={onCourse} />
          <SelectField label="Interés formativo" value={theme} onChange={setTheme} options={[["", "Todos"], ...topics.map(({ name }) => [name, name] as const)]} />
        </div>
      </details>
    </section>
    <div className={ui.tools} aria-label="Vistas de la comparación">
      {[["criteria", "Indicadores"], ["composition", "Composición"], ["training", "Formación y preferencias"], ["efficiency", "Dominancia"]].map(([value, name]) =>
        <button type="button" className={ui.button} key={value} aria-pressed={view === value} onClick={() => setView(value)}>{name}</button>)}
    </div>
    {view === "criteria" && <div className={`${ui.split} ${styles.comparison}`}>
      <SummaryTable groups={groups} rows={alternatives} reference={reference}>
        <details className={ui.details}><summary>Cómo se calculan los indicadores</summary>
          <p className={ui.meta}>Las tasas reúnen recuentos de las asignaturas con datos. Las medias reúnen observaciones válidas. Las horas suman medias por asignatura
            de un mismo semestre, incluidas las anuales. La vista general usa el último curso oficial del catálogo y todos los cursos simulados. Las tasas describen registros históricos.</p>
          <ul className={`${ui.scrollList} mt-2`}>{alternatives.map(({ scenario, rows }) => <li key={scenario.id}>
            <strong>{scenarioName(scenario)} · fuentes</strong>{" "}
            {[...new Map(rows.flatMap(({ official }) => official ? [[official.sourceUrl, official.course]] as const : [])).entries()]
              .map(([url, date], index) => <a key={url} className="mr-2" href={url}>Oficial {date} · fuente {index + 1}</a>)}
          </li>)}</ul>
        </details>
      </SummaryTable>
      <div className={ui.stack}>
        <Tradeoffs rows={alternatives} semester={effectiveSemester} theme={theme} />
        <Explanation rows={alternatives} reference={reference} target={targetValue} semester={effectiveSemester} theme={theme} budget={budget} />
      </div>
    </div>}
    {view === "composition" && <Membership rows={alternatives} reference={reference} onObservatory={onObservatory} />}
    {view === "training" && <div className={`${ui.split} ${ui.equal}`}><DocumentationMatrix rows={alternatives} /><Priorities rows={alternatives} /></div>}
    {view === "efficiency" && <Pareto rows={alternatives} semester={effectiveSemester} target={targetValue} theme={theme} />}
  </>;
}
