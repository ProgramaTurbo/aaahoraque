"use client";

import { useMemo, useState } from "react";
import { semesterName } from "@/lib/subjects/decision";
import { planLoad, summarizePlan, validTarget, type PlanningRow, type SavedDecision, type ScenarioForm } from "@/lib/subjects/semester-analysis";
import { preferenceLabels, subjectPreferenceFields } from "@/lib/subjects/progress";
import { Empty, fmt, format, InspectionProvider, Panel, SelectField, SubjectMark } from "../observatory/ui";
import ui from "../observatory/observatory.module.css";
import { savedDate } from "./semester-planner";
import { NumberField, PeriodField, PlanSubjectPicker, SubjectDetail } from "./planner-controls";
import { ScenarioAnalysis } from "./scenario-analysis";
import styles from "./semester.module.css";

type WorkspaceProps = {
  planLabel: string; scenarios: SavedDecision[]; scenario: ScenarioForm; editorOpen: boolean; dirty: boolean; pending: boolean;
  rows: PlanningRow[]; completed: ReadonlySet<string>; favorites: ReadonlyMap<string, string>; courses: string[]; course: string;
  draftTarget: number; budget: number | null; onCourse: (value: string) => void;
  onNew: () => void; onFromDraft: () => void; onOpen: (scenario: SavedDecision) => void; onDuplicate: (scenario: SavedDecision) => void;
  onEdit: (scenario: ScenarioForm) => void; onSave: () => void; onClose: () => void; onDelete: (scenario: SavedDecision) => void;
  onLoad: (scenario: ScenarioForm | SavedDecision) => void; onObservatory: (id: string) => void;
};

export function ScenarioWorkspace(props: WorkspaceProps) {
  const { planLabel, scenarios, scenario, editorOpen, rows, completed, favorites, courses, course, budget, draftTarget, dirty, pending,
    onNew, onFromDraft, onOpen, onDuplicate, onEdit, onSave, onClose, onDelete, onLoad, onCourse, onObservatory } = props;
  const [chosen, setChosen] = useState(() => scenarios.slice(0, 3).map(({ id }) => id));
  const [pickPeriod, setPickPeriod] = useState("all");
  const [showLibrary, setShowLibrary] = useState(() => scenarios.length < 2);
  const all = useMemo(() => {
    const byId = new Map(rows.map((row) => [row.item.id, row]));
    return scenarios.map((scenario) => ({ scenario, rows: scenario.subjectIds.flatMap((id) => {
      const row = byId.get(id);
      return row ? [row] : [];
    }) }));
  }, [rows, scenarios]);
  const visible = all.filter(({ scenario }) => pickPeriod === "all" || scenario.period === pickPeriod);
  const picks = all.filter(({ scenario }) => chosen.includes(scenario.id));
  const allSelected = visible.length > 0 && visible.every(({ scenario }) => chosen.includes(scenario.id));
  const editingIds = new Set(scenario.subjectIds);
  const editRows = rows.filter(({ item }) => editingIds.has(item.id));
  const editSummary = summarizePlan(editRows, completed);

  function toggle(id: string) {
    setChosen((current) => current.includes(id) ? current.filter((value) => value !== id) : [...current, id]);
  }

  return <section className={`${ui.workspace} ${styles.workspace}`} aria-labelledby="scenarios-title">
    <header className={styles.header}>
      <div>
        <h2 id="scenarios-title">Mis escenarios</h2><p className={ui.meta}>{planLabel}</p>
        {!showLibrary && <p className={ui.meta}>{scenarios.length} guardados · {picks.length} en comparación</p>}
      </div>
      <div className={styles.cardActions}>
        {scenarios.length > 0 && <button className={ui.button} type="button" aria-expanded={showLibrary} aria-controls="scenario-library"
          onClick={() => setShowLibrary(!showLibrary)}>{showLibrary ? "Ocultar biblioteca" : "Mostrar biblioteca"}</button>}
        <button type="button" className={ui.button} disabled={pending} onClick={onFromDraft}>Copiar borrador como escenario</button>
        <button type="button" className={ui.button} data-primary disabled={pending} onClick={onNew}>Nuevo escenario</button>
      </div>
    </header>
    <div id="scenario-library" hidden={!showLibrary}>
      <Panel title="Biblioteca de escenarios" note={`${scenarios.length} guardados · ${picks.length} en comparación`}
        meta={<>
        {showLibrary && scenarios.length > 0 && <SelectField label="Periodo guardado" value={pickPeriod} onChange={setPickPeriod}
          options={[["all", "Todos"], ["1", "Primer semestre"], ["2", "Segundo semestre"], ["annual", "Curso completo"]]} />}
        {showLibrary && visible.length > 1 && <button type="button" className={ui.button} aria-pressed={allSelected} onClick={() => {
          const ids = new Set(visible.map(({ scenario }) => scenario.id));
          setChosen((current) => allSelected ? current.filter((id) => !ids.has(id)) : [...new Set([...current, ...ids])]);
        }}>{allSelected ? "Desmarcar los visibles" : "Comparar los visibles"}</button>}
      </>}>
        {visible.length ? <div className={`${ui.tableScroll} ${styles.libraryScroll}`} tabIndex={0} role="region" aria-label="Escenarios guardados">
          <table className={`${ui.table} ${styles.library}`}>
            <thead><tr><th scope="col">Escenario</th><th scope="col">Comparar</th><th scope="col">Periodo guardado</th>
              <th scope="col" data-numeric>Propuesta</th><th scope="col">Carga simulada</th><th scope="col" data-actions>Acciones</th></tr></thead>
            <tbody>{visible.map(({ scenario: item, rows }) => {
              const summary = summarizePlan(rows, completed);
              const loads = item.period === "annual" ? [planLoad(rows, "1", null), planLoad(rows, "2", null)] : [planLoad(rows, item.period, null)];
              return <tr key={item.id} data-pinned={editorOpen && scenario.id === item.id || undefined}>
                <th scope="row"><button type="button" className={ui.subject} disabled={pending} onClick={() => onOpen(item)}>
                  <SubjectMark id={item.id} /><span><span className={ui.subjectName}>{item.name}</span>
                    {item.updatedAt && <small className={ui.code}><time dateTime={item.updatedAt}>{savedDate(item.updatedAt)}</time></small>}</span>
                </button></th>
                <td><label className={ui.check}><input type="checkbox" checked={chosen.includes(item.id)} onChange={() => toggle(item.id)}
                  aria-label={`Comparar escenario ${item.name}`} /><span className="sr-only">En comparación</span></label></td>
                <td>{semesterName(item.period)}</td>
                <td data-numeric><span className={styles.captioned}><strong>{fmt(summary.credits)} / {fmt(item.target)} ECTS</strong><small>{summary.count} asignaturas</small></span></td>
                <td><span className={styles.captioned}>{loads.map(({ hours, full }) => format(hours, " h/sem") + (hours !== null && !full ? " (parcial)" : "")).join(" · ")}
                  <small>{loads.map((slot) => `${slot.rows.length - slot.missing}/${slot.rows.length}`).join(" · ")} con datos{item.period === "annual" ? " · S1 / S2" : ""}</small>
                </span></td>
                <td data-actions><div className={styles.cardActions}>
                  <button className={ui.button} type="button" disabled={pending} onClick={() => onDuplicate(item)} aria-label={`Duplicar ${item.name}`}>Duplicar</button>
                  <button className={ui.button} type="button" disabled={pending} onClick={() => onLoad(item)} aria-label={`Cargar ${item.name} en el borrador`}>Cargar</button>
                </div></td>
              </tr>;
            })}</tbody>
          </table>
        </div> : <Empty>{scenarios.length ? "No hay escenarios guardados para este periodo." : "Crea un escenario nuevo o guarda una copia del borrador para comparar alternativas."}</Empty>}
      </Panel>
    </div>
    {editorOpen && <Panel title={scenario.id ? "Editar escenario" : "Nuevo escenario independiente"}
      note={dirty ? "Cambios sin guardar" : scenario.updatedAt ? `Último guardado · ${savedDate(scenario.updatedAt)}` : "Personaliza el nombre, el periodo y la selección."}
      meta={<>
        <button type="button" className={ui.button} data-primary disabled={pending || !scenario.name.trim() || !validTarget(scenario.target) || Boolean(scenario.id && !dirty)}
          onClick={onSave}>Guardar escenario</button>
        <button type="button" className={ui.button} disabled={pending} onClick={() => onLoad(scenario)}>Cargar en el borrador</button>
        {scenario.id && <button type="button" className={ui.button} disabled={pending} onClick={() => {
          const saved = scenarios.find(({ id }) => id === scenario.id);
          if (saved) onDelete(saved);
        }}>Borrar escenario</button>}
        <button type="button" className={ui.button} disabled={pending} onClick={onClose}>Cerrar editor</button>
      </>}>
      <div className={ui.body}>
        <div className={styles.inputs}>
          <label className={`${ui.field} ${styles.search}`}>Nombre del escenario
            <input maxLength={80} value={scenario.name} disabled={pending} onChange={(event) => onEdit({ ...scenario, name: event.target.value })} />
          </label>
          <PeriodField label="Periodo del escenario" value={scenario.period} onChange={(period) => onEdit({ ...scenario, period })} />
          <NumberField label="ECTS objetivo del escenario" min={1} max={120} value={scenario.target || null} onChange={(target) => onEdit({ ...scenario, target: target ?? 0 })} />
          <div className={styles.saveState}>{fmt(editSummary.credits)} ECTS · {editSummary.count} asignaturas</div>
        </div>
        <InspectionProvider>
          <div className={ui.split}>
            <PlanSubjectPicker title="Asignaturas del escenario" rows={rows} plan={scenario} completed={completed} favorites={favorites} pending={pending}
              onToggle={(id) => onEdit({ ...scenario, subjectIds: editingIds.has(id) ? scenario.subjectIds.filter((value) => value !== id) : [...scenario.subjectIds, id] })} />
            <SubjectDetail rows={rows} onObservatory={onObservatory} />
          </div>
        </InspectionProvider>
        <details className={ui.details}>
          <summary>Prioridades de este escenario (0–10)</summary>
          <div className={styles.filterGrid}>{subjectPreferenceFields.map((key) => <NumberField key={key} label={preferenceLabels[key]} max={10}
            value={scenario.preferences[key]} onChange={(value) => onEdit({ ...scenario, preferences: { ...scenario.preferences, [key]: value } })} />)}</div>
        </details>
      </div>
    </Panel>}
    <InspectionProvider><ScenarioAnalysis picks={picks} completed={completed} courses={courses} course={course} onCourse={onCourse} budget={budget}
      target={draftTarget} onObservatory={onObservatory} /></InspectionProvider>
  </section>;
}
