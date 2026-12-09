"use client";

import { useMemo, useState, type CSSProperties } from "react";
import { isOutsidePeriod, semesterName, subjectTypes } from "@/lib/subjects/decision";
import { academicPeriod, numericalDifference, planLoad, summarizePlan, validTarget, type DraftForm, type PlanningRow, type Semester } from "@/lib/subjects/semester-analysis";
import { subjectColor } from "@/lib/subjects/observatory-visual-model";
import { preferenceLabels, type SubjectPreferences } from "@/lib/subjects/progress";
import { Empty, fmt, format, InspectionProvider, Panel, Source, SubjectButton, useInspection } from "../observatory/ui";
import ui from "../observatory/observatory.module.css";
import { CourseField, NumberField, PeriodField, PlanSubjectPicker, SubjectDetail } from "./planner-controls";
import styles from "./semester.module.css";

const dateFormat = new Intl.DateTimeFormat("es-ES", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Madrid" });
export const savedDate = (saved: string) => dateFormat.format(new Date(saved));
const week = (value: number | null) => format(value, " h/sem");

function creditStatus(target: number, credits: number) {
  const remains = numericalDifference(target, credits);
  if (!validTarget(target)) return "Define el objetivo de créditos";
  if (remains === 0) return "Objetivo de ECTS alcanzado";
  return remains > 0 ? `Faltan ${fmt(remains)} ECTS para el objetivo` : `${fmt(-remains)} ECTS por encima del objetivo`;
}

type Capacity = ReturnType<typeof planLoad>;

function CapacityBar({ load, budget, name }: { load: Capacity; budget: number | null; name: string }) {
  const { active, pinned, enter, leave, pin } = useInspection();
  const max = Math.max(load.hours ?? 0, budget ?? 0, 1);
  const known = load.rows.filter(({ hours }) => hours !== null);
  const focus = load.rows.find(({ item }) => item.id === active);
  const safeMarker = budget === null ? null : Math.max(0, Math.min(99, budget * 100 / max));
  return <section className={ui.group} aria-label={name}>
    <div className={styles.capacityTitle}>
      <h4>{name}</h4>
      <strong>{week(load.hours)}{load.hours !== null && !load.full && <small className={ui.meta}> · parcial</small>}</strong>
    </div>
    <p className={ui.meta}>{load.rows.length - load.missing}/{load.rows.length} con horas{budget !== null ? ` · ${fmt(budget)} h disponibles` : ""}</p>
    {known.length > 0 && <div className={`${styles.capacityTrack} mt-2`} role="group" aria-label={`Contribuciones semanales · ${name}`}>
      {known.filter(({ hours }) => hours! > 0).map(({ item, hours }) => <button key={item.id} type="button"
        className={styles.segment} data-dim={Boolean(active && active !== item.id) || undefined} data-focus={active === item.id || undefined}
        style={{ width: `${hours! * 100 / max}%`, "--segment": subjectColor(item.id) } as CSSProperties}
        aria-label={`${item.name}: ${week(hours)}`} aria-pressed={pinned === item.id}
        onPointerEnter={() => enter(item.id)} onPointerLeave={() => leave(item.id)} onFocus={() => enter(item.id)} onBlur={() => leave(item.id)} onClick={() => pin(item.id)} />)}
      {safeMarker !== null && <span className={styles.budgetMark} style={{ left: `${safeMarker}%` }} aria-hidden="true" />}
    </div>}
    <p className={`${ui.meta} mt-2`}>
      {load.margin === null ? (load.missing || load.unplaced ? "La cobertura actual impide estimar el margen total."
        : budget === null ? "Indica tus horas disponibles para calcular el margen." : "Sin asignaturas en este periodo.")
        : load.margin < 0 ? <strong className={styles.critical}>Exceso de {week(-load.margin)}</strong>
          : <strong>{week(load.margin)} de margen</strong>}
    </p>
    {known.length > 0 && <p className={`${ui.meta} ${styles.segmentDetail}`}>
      {focus ? <><strong>{focus.item.name}</strong> · {week(focus.hours)}
        {focus.hours !== null && budget !== null && budget > 0 ? ` · ${fmt(focus.hours * 100 / budget)}% de las horas disponibles` : ""}</>
        : "Enfoca un segmento para ver su contribución."}
    </p>}
    {load.rows.length > 0 && <details>
      <summary>Ver dedicación por asignatura</summary>
      <ul className={ui.scrollList}>{load.rows.map(({ item, hours }) => <li key={item.id} className={styles.capacityTitle}>
        <SubjectButton item={item} /><span>{format(hours, " h/sem")}</span>
      </li>)}</ul>
    </details>}
  </section>;
}

type PlannerProps = {
  planLabel: string; draft: DraftForm; rows: PlanningRow[]; completed: ReadonlySet<string>; favorites: ReadonlyMap<string, string>;
  preferences: SubjectPreferences | null; courses: string[]; course: string; onCourse: (value: string) => void;
  budget: number | null; onBudget: (value: number | null) => void; dirty: boolean; pending: boolean;
  onEdit: (value: DraftForm) => void; onSave: () => void; onScenario: () => void; onObservatory: (id: string) => void;
};

export function SemesterPlanner(props: PlannerProps) {
  return <InspectionProvider><SemesterPlannerContent {...props} /></InspectionProvider>;
}

function SemesterPlannerContent({ planLabel, draft, rows, completed, favorites, preferences, courses, course, onCourse, budget, onBudget, dirty, pending,
  onEdit, onSave, onScenario, onObservatory }: PlannerProps) {
  const [effect, setEffect] = useState("");
  const pick = useMemo(() => {
    const ids = new Set(draft.subjectIds);
    return rows.filter(({ item }) => ids.has(item.id));
  }, [draft.subjectIds, rows]);
  const summary = summarizePlan(pick, completed);
  const capacityBudget = budget !== null && budget >= 0 && budget <= 168 ? budget : null;
  const loads: [Semester, Capacity][] = draft.period === "annual" ? [["1", planLoad(pick, "1", capacityBudget)], ["2", planLoad(pick, "2", capacityBudget)]] :
    [[draft.period, planLoad(pick, draft.period, capacityBudget)]];
  const outside = pick.filter(({ item }) => isOutsidePeriod(item, draft.period));
  const unknownOffer = summary.count - summary.noOffer.length;
  const focusMethods = [
    ["practice_preference", "Prácticas"], ["project_preference", "Proyectos"], ["teamwork_preference", "Trabajo en equipo"],
  ] as const;
  const profileMethods = focusMethods.filter(([key]) => (preferences?.[key] ?? 0) > 0)
    .sort(([a], [b]) => (preferences?.[b] ?? 0) - (preferences?.[a] ?? 0));
  const eligible = new Set(loads.flatMap(([, load]) => load.rows.map(({ item }) => item.id)));
  const observed = new Set(loads.flatMap(([, load]) => load.rows.flatMap(({ item, hours }) => hours === null ? [] : [item.id])));

  function toggle(id: string) {
    const row = rows.find(({ item }) => item.id === id);
    if (!row) return;
    const removing = draft.subjectIds.includes(id);
    const next = removing ? draft.subjectIds.filter((current) => current !== id) : [...draft.subjectIds, id];
    const period = academicPeriod(row.item);
    const withinPeriod = period !== "unknown" && (draft.period === "annual" || period === "annual" || draft.period === period);
    onEdit({ ...draft, subjectIds: next });
    setEffect(`${removing ? "Retirada" : "Añadida"} ${row.item.name} · ${removing ? "−" : "+"}${fmt(row.item.ects)} ECTS${withinPeriod
      ? row.hours === null ? " · dedicación sin datos" : ` · ${removing ? "−" : "+"}${week(row.hours)} simuladas`
      : period === "unknown" ? " · periodo sin confirmar" : " · corresponde a otro semestre"}.`);
  }

  return <section className={`${ui.workspace} ${styles.workspace}`} aria-labelledby="semester-title">
    <header className={styles.header}>
      <div><h2 id="semester-title">Próximo semestre</h2><p className={ui.meta}>{planLabel}</p></div>
      <div className={styles.cardActions}>
        <button type="button" className={ui.button} disabled={pending} onClick={onScenario}>Copiar como escenario</button>
        <button type="button" className={ui.button} data-primary disabled={pending || !validTarget(draft.target) || Boolean(draft.id && !dirty)}
          onClick={onSave}>{pending ? "Guardando…" : "Guardar borrador"}</button>
      </div>
    </header>
    <div className={`${ui.context} ${styles.context}`}>
      <div className={styles.inputs}>
        <PeriodField label="Periodo del borrador" value={draft.period} onChange={(period) => onEdit({ ...draft, period })} />
        <NumberField label="Objetivo de ECTS" min={1} max={120} value={draft.target || null} onChange={(value) => onEdit({ ...draft, target: value ?? 0 })} />
        <NumberField label="Horas disponibles por semana" max={168} value={budget} onChange={onBudget} />
        <CourseField courses={courses} course={course} onChange={onCourse} />
        <div className={`${styles.saveState} ${ui.meta}`} role="status">{dirty ? "Cambios sin guardar" : draft.id ? "Guardado" : "Borrador nuevo"}
          {draft.updatedAt && <small className="block">Último guardado · <time dateTime={draft.updatedAt}>{savedDate(draft.updatedAt)}</time></small>}
        </div>
      </div>
    </div>
    <section className={ui.panel} aria-label="Resumen del borrador">
      <dl className={styles.deck}>
        <div><dt>Créditos</dt><dd>{fmt(summary.credits)}{validTarget(draft.target) ? ` / ${fmt(draft.target)}` : ""} ECTS</dd>
          {validTarget(draft.target) && <dd><progress aria-label="Progreso de créditos" value={Math.min(summary.credits, draft.target)} max={draft.target} /></dd>}
          <dd className={ui.meta}>{creditStatus(draft.target, summary.credits)}</dd>
        </div>
        <div><dt>Asignaturas</dt><dd>{summary.count}</dd><dd>{summary.superadas.length} superadas · {outside.length} de otro periodo</dd></div>
        <div><dt>Dedicación simulada</dt><dd>{loads.map(([, load]) => week(load.hours)).join(" · ")}</dd>
          <dd>{observed.size}/{eligible.size} con horas{summary.unknown.length ? ` · ${summary.unknown.length} sin periodo` : ""}{draft.period === "annual" ? " · S1 / S2" : ""}</dd></div>
        <div><dt>Dificultad simulada</dt><dd>{format(summary.sample.difficulty, "/5")}</dd><dd>{summary.sample.coveredDifficulty}/{summary.count} asignaturas · n={fmt(summary.sample.difficultyN)}</dd></div>
      </dl>
    </section>
    <div className={ui.split}>
      <div className={ui.stack}>
        <PlanSubjectPicker title="Asignaturas del borrador" rows={rows} plan={draft} completed={completed} favorites={favorites} pending={pending} onToggle={toggle}>
          <div className={`${ui.details} ${styles.actionFeedback}`} aria-live="polite">{effect || "Selecciona un nombre para abrir su ficha y consultar las fuentes."}</div>
        </PlanSubjectPicker>
        {pick.length > 0 && <Panel title="Distribución académica" note="Periodos y tipos del catálogo." meta={<Source kind="official">Catálogo</Source>}>
          <div className={`${ui.body} ${ui.periodGrid}`}>{[...summary.periods.entries()].sort().map(([period, group]) => <section key={period} className={ui.group}>
            <h4>{semesterName(period === "unknown" ? null : period)}</h4><p className={ui.meta}>{fmt(group.credits)} ECTS · {group.count} asignaturas</p>
            <details><summary>Ver asignaturas</summary><ul>{pick.filter(({ item }) => academicPeriod(item) === period).map(({ item }) => <li key={item.id}><SubjectButton item={item} /></li>)}</ul></details>
          </section>)}</div>
        </Panel>}
      </div>
      <div className={ui.stack}>
        <Panel title="Carga por semestre" note="Suma de medias simuladas de asignaturas simultáneas. Incluye las anuales en ambos semestres."
          meta={<Source kind="sample">Simulado</Source>}>
          {pick.length ? <div className={ui.body}>{loads.map(([period, load]) => <CapacityBar key={period} load={load} budget={capacityBudget} name={semesterName(period)} />)}</div>
            : <Empty>Añade asignaturas para evaluar la carga semanal.</Empty>}
        </Panel>
        <SubjectDetail rows={rows} onObservatory={onObservatory} />
        <Panel title="Diagnóstico" note="Objetivos personales, expediente y evidencia disponible.">
          <div className={ui.body}>
            <ul className={styles.statusList}>
              <li><strong>Objetivo personal</strong><small>{creditStatus(draft.target, summary.credits)}.</small></li>
              {loads.map(([period, load]) => load.margin === null ? null : <li key={period}>
                <strong>{semesterName(period)} · disponibilidad declarada</strong>
                <small className={load.margin < 0 ? styles.critical : styles.good}>{load.margin < 0 ? `Exceso de ${week(-load.margin)}` : `${week(load.margin)} de margen`} con las asignaturas en este periodo.</small>
              </li>)}
              {summary.count > 0 && <>
                <li><strong>Expediente y oferta</strong><small>{summary.superadas.length} ya superadas · {summary.noOffer.length} no ofertadas · {unknownOffer} con oferta por confirmar.</small></li>
                {(outside.length > 0 || summary.unknown.length > 0) && <li><strong>Periodos que conviene revisar</strong><small>{outside.length} de otro semestre · {summary.unknown.length} con periodo sin confirmar.</small></li>}
                <li><strong>Composición</strong><small>{[...summary.types].map(([type, group]) => `${subjectTypes[type] ?? "Tipo sin indicar"} · ${fmt(group.credits)} ECTS`).join(" / ")}</small></li>
                {loads.map(([period, load]) => {
                  const first = [...load.rows].sort((a, b) => (b.hours ?? -1) - (a.hours ?? -1))[0];
                  return load.hours && first && first.hours !== null ? <li key={`focus-${period}`}><strong>Mayor carga observada · {semesterName(period)}</strong>
                    <small>{first.item.name} · {week(first.hours)} · {fmt(first.hours * 100 / load.hours)}% de las horas con datos.</small></li> : null;
                })}
                {profileMethods.length > 0 && <li><strong>Preferencias en las guías</strong><small>{profileMethods.map(([key, method]) => `${preferenceLabels[key]}: ${pick.filter((row) => row.signals.methods.includes(method)).length}/${summary.docs.methodologies}`).join(" · ")}. Denominador: guías con extracto de evaluación o actividades.</small></li>}
              </>}
            </ul>
            <p className={ui.meta}>El catálogo aporta periodos y oferta documentada. Para valorar horarios o requisitos de matrícula hacen falta sus fuentes específicas.</p>
          </div>
        </Panel>
      </div>
    </div>
  </section>;
}
