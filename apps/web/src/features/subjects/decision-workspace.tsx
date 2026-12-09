"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { deleteScenario, saveDecision } from "@/app/subjects/decision/actions";
import { addFavorite, removeFavorite } from "@/app/panel/favorite-actions";
import { isPeriod, type DecisionSubject, type DecisionTab, type OfficialEvidence } from "@/lib/subjects/decision";
import { emptySubjectPreferences, preferenceLabels, subjectPreferenceFields, type SubjectProgress } from "@/lib/subjects/progress";
import { evidenceCourses, planningRows, validTarget, type DraftForm, type SavedDecision, type ScenarioForm } from "@/lib/subjects/semester-analysis";
import type { ObservatoryHistory } from "@/lib/subjects/observatory-history";
import { ScenarioWorkspace } from "./semester/scenario-workspace";
import { SemesterPlanner } from "./semester/semester-planner";
import { StudentObservatory } from "./student-observatory";

type Props = {
  planId: string; planLabel: string; totalCredits: number; subjects: DecisionSubject[]; progress: SubjectProgress | null;
  decisions: SavedDecision[]; evidence: OfficialEvidence[]; history: ObservatoryHistory; favorites: { id: string; subjectId: string }[];
  initialTab: DecisionTab; scenarioId?: string; subjectId?: string;
};

const defaultDraft: DraftForm = { period: "1", target: 30, subjectIds: [], version: 0 };
const primary = "rounded-lg bg-subjects-fill px-4 py-2.5 text-sm font-semibold text-subjects-on-fill hover:bg-subjects-fill-hover";
const secondary = "rounded-lg border border-control-border px-3 py-2 text-sm font-semibold text-fg hover:bg-bg-card-hover";

function editSaved(saved: SavedDecision): ScenarioForm {
  return { ...saved, name: saved.name ?? "", preferences: saved.preferences ?? emptySubjectPreferences() };
}

function copyOfPlan(draft: DraftForm, preferences: SubjectProgress["preferences"], subjectIds: string[]): ScenarioForm {
  return { period: draft.period, target: validTarget(draft.target) ? draft.target : 30, subjectIds: [...subjectIds], name: "", version: 0, preferences: { ...preferences } };
}

export function DecisionWorkspace({ planId, planLabel, totalCredits, subjects, progress, decisions, evidence, history, favorites, initialTab, scenarioId, subjectId }: Props) {
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);
  const [tab, setTab] = useState<DecisionTab>(initialTab);
  const [visited, setVisited] = useState(() => new Set<DecisionTab>([initialTab]));
  const [inspectionRequest, setInspectionRequest] = useState<{ id: string }>();
  const workspaceNav = useRef<HTMLElement>(null);
  const planPreferences = progress?.preferences ?? emptySubjectPreferences();
  const [compared, setCompared] = useState<string[]>(() => [...new Set([subjectId, ...(progress?.shortlist ?? [])].filter((id): id is string =>
    Boolean(id && subjects.some((subject) => subject.id === id))))]);
  const [draft, setDraft] = useState<DraftForm>(() => decisions.find((row) => row.kind === "draft") ?? defaultDraft);
  const [scenarios, setScenarios] = useState(() => decisions.filter((row) => row.kind === "scenario"));
  const [draftDirty, setDraftDirty] = useState(false);
  const [scenarioDirty, setScenarioDirty] = useState(false);
  const [editorOpen, setEditorOpen] = useState(() => scenarios.some((saved) => saved.id === scenarioId));
  const [scenario, setScenario] = useState<ScenarioForm>(() => {
    const saved = scenarios.find((entry) => entry.id === scenarioId);
    return saved ? editSaved(saved) : copyOfPlan(draft, planPreferences, []);
  });
  const [budget, setBudget] = useState<number | null>(null);
  const [course, setCourse] = useState("all");
  const courses = useMemo(() => evidenceCourses(evidence, history), [evidence, history]);
  const needsPlanning = visited.has("semestre") || visited.has("escenarios");
  const planning = useMemo(() => needsPlanning ? planningRows(subjects, evidence, history, course) : [], [subjects, evidence, history, course, needsPlanning]);
  const byId = useMemo(() => new Map(subjects.map((subject) => [subject.id, subject])), [subjects]);
  const completed = useMemo(() => new Set(progress?.completed ?? []), [progress]);
  const favoriteIds = useMemo(() => new Map(favorites.map((item) => [item.subjectId, item.id])), [favorites]);
  const priorities = progress ? subjectPreferenceFields.filter((key) => (progress.preferences[key] ?? 0) > 0)
    .sort((a, b) => (progress.preferences[b] ?? 0) - (progress.preferences[a] ?? 0)).slice(0, 3)
    .map((key) => ({ key, label: preferenceLabels[key], value: progress.preferences[key] ?? 0 })) : [];

  useEffect(() => {
    if (!draftDirty && !scenarioDirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [draftDirty, scenarioDirty]);

  function run(action: () => Promise<void>) {
    if (pending) return;
    setMessage(null);
    startTransition(async () => {
      try { await action(); } catch { setMessage({ text: "No se ha podido guardar el cambio. Vuelve a intentarlo.", error: true }); }
    });
  }

  function chooseTab(next: DecisionTab, fromAction = false) {
    setTab(next);
    if (!visited.has(next)) setVisited((current) => new Set([...current, next]));
    setMessage(null);
    if (fromAction) requestAnimationFrame(() => {
      workspaceNav.current?.scrollIntoView({ block: "start" });
      workspaceNav.current?.querySelector<HTMLButtonElement>("button[aria-pressed=true]")?.focus({ preventScroll: true });
    });
  }

  function editDraft(value: DraftForm) {
    if (pending) return;
    setDraft(value);
    setDraftDirty(true);
    setMessage(null);
  }

  function editScenario(value: ScenarioForm) {
    if (pending) return;
    setScenario(value);
    setScenarioDirty(true);
    setMessage(null);
  }

  function replaceScenario(value: ScenarioForm, dirty = false) {
    if (pending || (scenarioDirty && !window.confirm("Tienes cambios sin guardar en el escenario. ¿Quieres descartarlos?"))) return;
    setScenario(value);
    setScenarioDirty(dirty);
    setEditorOpen(true);
    chooseTab("escenarios", tab !== "escenarios");
  }

  function closeScenario() {
    if (scenarioDirty && !window.confirm("¿Descartar los cambios sin guardar del escenario?")) return;
    setEditorOpen(false);
    setScenarioDirty(false);
    setScenario(copyOfPlan(draft, planPreferences, []));
  }

  function duplicate(saved: SavedDecision) {
    const copy = editSaved(saved);
    replaceScenario({
      name: `${copy.name.slice(0, 72)} (copia)`, period: copy.period, target: copy.target,
      subjectIds: [...copy.subjectIds], preferences: { ...copy.preferences }, version: 0,
    }, true);
  }

  function saveDraft() {
    const value = { ...draft, subjectIds: draft.subjectIds.filter((id) => byId.has(id)) };
    run(async () => {
      const result = await saveDecision(planId, "draft", value);
      if (result.error) setMessage({ text: result.error, error: true });
      if (result.saved) {
        setDraft({ ...value, ...result.saved });
        setDraftDirty(false);
        setMessage({ text: "Borrador de semestre guardado." });
      }
    });
  }

  function saveScenario() {
    const value = { ...scenario, name: scenario.name.trim(), subjectIds: scenario.subjectIds.filter((id) => byId.has(id)) };
    run(async () => {
      const result = await saveDecision(planId, "scenario", value);
      if (result.error) setMessage({ text: result.error, error: true });
      if (result.saved) {
        const saved: SavedDecision = { ...value, ...result.saved, kind: "scenario" };
        setScenario(editSaved(saved));
        setScenarios((current) => [saved, ...current.filter(({ id }) => id !== saved.id)]);
        setScenarioDirty(false);
        setMessage({ text: "Escenario guardado." });
      }
    });
  }

  function removeScenario(saved: SavedDecision) {
    if (pending || !window.confirm(`¿Borrar «${saved.name}»${scenarioDirty ? " y descartar los cambios sin guardar" : ""}?`)) return;
    run(async () => {
      const result = await deleteScenario(planId, saved.id, saved.version);
      if (result.error) setMessage({ text: result.error, error: true });
      if (result.removed) {
        setScenarios((current) => current.filter(({ id }) => id !== saved.id));
        setScenario(copyOfPlan(draft, planPreferences, []));
        setEditorOpen(false);
        setScenarioDirty(false);
        setMessage({ text: "Escenario eliminado." });
      }
    });
  }

  function loadDraft(value: DraftForm) {
    if (pending || ((draft.subjectIds.length > 0 || draftDirty) && !window.confirm("¿Sustituir la selección y el objetivo de tu borrador en edición?"))) return;
    editDraft({ ...draft, period: value.period, target: value.target, subjectIds: [...value.subjectIds] });
    chooseTab("semestre", true);
    setMessage({ text: "Copia cargada en el borrador. Guarda el borrador para conservarla." });
  }

  function addToDraft(id: string) {
    if (pending) return;
    if (!draft.subjectIds.includes(id)) {
      const semester = byId.get(id)?.semester;
      const untouched = !draft.id && !draftDirty && draft.subjectIds.length === 0;
      editDraft({ ...draft, period: untouched && isPeriod(semester) ? semester : draft.period, subjectIds: [...draft.subjectIds, id] });
    }
    chooseTab("semestre", true);
  }

  function viewSubject(id: string) {
    setCompared((current) => current.includes(id) ? current : [...current, id]);
    setInspectionRequest({ id });
    chooseTab("decidir", true);
  }

  const tabs = [
    { id: "decidir", label: "Observatorio de asignaturas" },
    { id: "semestre", label: "Próximo semestre" },
    { id: "escenarios", label: "Mis escenarios" },
  ] as const;
  return <div className="space-y-3">
    <nav ref={workspaceNav} aria-label="Ayuda a la decisión" className="scroll-mt-24 flex flex-wrap gap-1.5 border-b border-border pb-2">
      {tabs.map((item) => <button key={item.id} type="button" aria-pressed={tab === item.id} onClick={() => chooseTab(item.id)}
        className={tab === item.id ? primary : secondary}>{item.label}</button>)}
    </nav>
    {message && <p role={message.error ? "alert" : "status"} className="rounded-lg border border-subjects-border bg-subjects-surface p-3 text-sm">{message.text}</p>}

    <div hidden={tab !== "decidir"}>
      <StudentObservatory
        planLabel={planLabel} subjects={subjects} totalCredits={totalCredits} completed={completed} evidence={evidence} history={history}
        compared={compared} setCompared={setCompared} initialSubjectId={subjectId} inspectionRequest={inspectionRequest} draft={draft}
        favorites={favoriteIds} priorities={priorities} pending={pending} onDraft={addToDraft}
        onScenario={() => replaceScenario(copyOfPlan(draft, planPreferences, compared), true)}
        onFavorite={(id) => run(async () => {
          const favorite = favoriteIds.get(id);
          const result = favorite ? await removeFavorite(favorite) : await addFavorite({ kind: "subject", id });
          setMessage({
            text: result.error ?? (favorite ? "Asignatura retirada de favoritos." : "Asignatura guardada en favoritos."),
            error: Boolean(result.error),
          });
        })}
      />
    </div>

    {visited.has("semestre") && <div hidden={tab !== "semestre"}>
      <SemesterPlanner planLabel={planLabel} draft={draft} rows={planning} completed={completed} favorites={favoriteIds}
        preferences={progress?.preferences ?? null} courses={courses} course={course} onCourse={setCourse}
        budget={budget} onBudget={setBudget} dirty={draftDirty} pending={pending} onEdit={editDraft} onSave={saveDraft}
        onScenario={() => replaceScenario(copyOfPlan(draft, planPreferences, draft.subjectIds), true)} onObservatory={viewSubject} />
    </div>}
    {visited.has("escenarios") && <div hidden={tab !== "escenarios"}>
      <ScenarioWorkspace planLabel={planLabel} scenarios={scenarios} scenario={scenario} editorOpen={editorOpen} dirty={scenarioDirty} pending={pending}
        rows={planning} completed={completed} favorites={favoriteIds} courses={courses} course={course} onCourse={setCourse} budget={budget} draftTarget={draft.target}
        onNew={() => replaceScenario(copyOfPlan(draft, planPreferences, []))}
        onFromDraft={() => replaceScenario(copyOfPlan(draft, planPreferences, draft.subjectIds), true)}
        onOpen={(saved) => { if (!editorOpen || scenario.id !== saved.id) replaceScenario(editSaved(saved)); }}
        onDuplicate={duplicate} onEdit={editScenario} onSave={saveScenario} onClose={closeScenario}
        onDelete={removeScenario} onLoad={loadDraft} onObservatory={viewSubject} />
    </div>}
  </div>;
}
