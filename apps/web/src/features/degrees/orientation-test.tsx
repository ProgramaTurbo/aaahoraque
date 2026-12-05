"use client";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  areas, emptyProfile, interestChoices, orientationReviewStep, migrateOrientationProfile,
  scaleLabels, comparisonOptions, capacityQuestions, activityQuestions, motivationQuestions, subinterests,
  selectExplorationAreas, profileValidationMessages,
  type OrientationProfile, type ScaleAnswer, type ComparisonAnswer,
} from "./orientation-profile";
import { OrientationProfileView } from "./orientation-profile-view";
import { CareerPreferenceFields } from "./career-preference-fields";
import { degreeField, degreeButton, degreePrimaryButton, degreePanel, degreeInset } from "./styles";

const field = degreeField;
const button = degreeButton;
const steps = ["Tus intereses", "Elegir A o B", "Cómo te ves", "Tu formación", "Dónde estudiar", "Condiciones y prioridades", "Revisar respuestas"];

function ScaleQuestion({ label, answer, onChange, capacity = false, area = false }: {
  label: string; answer?: ScaleAnswer; onChange: (value?: ScaleAnswer) => void; capacity?: boolean; area?: boolean;
}) {
  const options = capacity ? ["Me cuesta mucho", "Me cuesta un poco", "Me manejo", "Se me da bien", "Se me da muy bien"] : scaleLabels;
  return <label className="block">{label}<select className={field}
    value={answer?.state === "answered" ? answer.level : answer?.state ?? ""}
    onChange={(event) => {
      const value = event.target.value;
      onChange(value === "" ? undefined : value === "unknown" ? { state: "unknown" } : { state: "answered", level: Number(value) as 0 | 1 | 2 | 3 | 4 });
    }}>
    <option value="">Sin responder</option>
    {options.map((label, level) => <option key={level} value={level}>{label}</option>)}
    <option value="unknown">{capacity ? "No sabría valorarlo" : area ? "No conozco suficientemente esta área para valorarla" : "No conozco suficientemente esta opción para valorarla"}</option>
  </select></label>;
}

export function OrientationTest({ initial, initialStep = 0, onStepChange, onDraftChange, onComplete }: {
  initialStep?: number; onStepChange?: (step: number) => void; onDraftChange?: (profile: OrientationProfile) => void;
  initial?: OrientationProfile; onComplete: (profile: OrientationProfile) => void;
}) {
  const [profile, setProfile] = useState(() => migrateOrientationProfile(initial ?? emptyProfile));
  const [step, setStep] = useState(Math.max(0, Math.min(orientationReviewStep, initialStep)));
  const heading = useRef<HTMLHeadingElement>(null);
  const [submitted, setSubmitted] = useState(false);
  const explored = selectExplorationAreas(profile);
  const validation = profileValidationMessages(profile);
  useEffect(() => { onDraftChange?.(profile); }, [profile, onDraftChange]);
  function change<K extends keyof OrientationProfile>(key: K, value: OrientationProfile[K]) {
    setProfile((current) => ({ ...current, [key]: value }));
  }
  function answerQuestion(id: string, answer?: ScaleAnswer) {
    setProfile((current) => {
      const answers = { ...current.answers };
      if (answer) answers[id] = answer;
      else delete answers[id];
      return { ...current, answers };
    });
  }
  useLayoutEffect(() => {
    heading.current?.focus({ preventScroll: true });
    const scroll = () => document.getElementById("orientation-test-title")?.scrollIntoView({ block: "start", behavior: "instant" });
    scroll();
    const frame = requestAnimationFrame(scroll);
    return () => cancelAnimationFrame(frame);
  }, [step]);
  function move(next: number) { setStep(next); onStepChange?.(next); }
  function scales(dimension: string, questions: readonly (readonly [string, string])[], capacity = false) {
    return <div className="grid gap-4 md:grid-cols-2">{questions.map(([id, label]) => <ScaleQuestion key={id} label={label}
      capacity={capacity} area={dimension === "interests"} answer={profile.answers?.[dimension + "." + id]} onChange={(value) => answerQuestion(dimension + "." + id, value)} />)}</div>;
  }
  return <form onSubmit={(event) => {
    event.preventDefault();
    if (step < orientationReviewStep) move(step + 1);
    else { setSubmitted(true); if (validation.length === 0) onComplete(profile); }
  }} className={`${degreePanel} space-y-7 md:p-8`}>
    <p className="font-mono text-sm text-[var(--color-degree-bright)]">TEST DE ORIENTACIÓN · PASO {step + 1} DE {steps.length}</p>
    <progress aria-label="Progreso del test" max={steps.length} value={step + 1} className="w-full" />
    <h2 ref={heading} tabIndex={-1} className="text-3xl font-semibold">{steps[step]}</h2>
    <p className="text-sm text-[var(--color-fg-dim)]">Todas las preguntas son opcionales. Puedes responder que no sabes valorarlas. El borrador se conserva en esta pestaña. Puedes guardar una copia en tu perfil con el botón superior. «Salir del test» borra el borrador de la pestaña, pero conserva la copia guardada en tu cuenta.</p>
    {step === 0 && <div className="space-y-6">
      <p>¿Cuánto te atrae cada área?</p>
      {scales("interests", areas)}
      {explored.length > 0 && <div className="space-y-4">
        <p>Explora las actividades de tus áreas favoritas. Si cambias tus intereses, estas preguntas se adaptan y conservamos tus respuestas anteriores.</p>
        {explored.map((area) => <details key={area} open className={degreeInset}>
          <summary className="mb-4 cursor-pointer font-semibold">{areas.find(([id]) => id === area)?.[1]}</summary>
          {scales("subinterests." + area, subinterests[area])}
        </details>)}
      </div>}
    </div>}
    {step === 1 && <div className="space-y-5">
      <p>Elige cómo te sientes ante cada pareja. Puedes valorar las dos positivamente.</p>
      {interestChoices.map(([id, a, b], index) => <fieldset key={id} className={`${degreeInset} space-y-2`}>
        <legend className="px-2 font-semibold">Pareja {index + 1}</legend>
        <p>A · {a}</p><p>B · {b}</p>
        {comparisonOptions.map(([value, label]) => <label key={value} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border border-transparent px-3 py-2 transition-colors hover:bg-bg-card-hover has-[:checked]:border-degree/40 has-[:checked]:bg-degree/10">
          <input type="radio" name={id} checked={profile.comparisons?.[id] === value}
            onChange={() => change("comparisons", { ...profile.comparisons, [id]: value as ComparisonAnswer })} />{label}
        </label>)}
        <button type="button" className="text-sm underline" onClick={() => {
          const comparisons = { ...profile.comparisons }; delete comparisons[id]; change("comparisons", comparisons);
        }}>Dejar sin responder</button>
      </fieldset>)}
    </div>}
    {step === 2 && <div className="space-y-7">
      <section className="space-y-3"><h3 className="font-semibold">Cómo percibes tus capacidades</h3>
        <p className="text-sm">Valora cómo te sientes hoy al realizar estas tareas.</p>{scales("capacities", capacityQuestions, true)}</section>
      <section className="space-y-3"><h3 className="font-semibold">Qué actividades te apetece hacer</h3>{scales("activities", activityQuestions)}</section>
      <section className="space-y-3"><h3 className="font-semibold">Qué valoras en tu futuro profesional</h3>{scales("motivations", motivationQuestions)}</section>
      {(profile.activities.length > 0 || profile.goals.length > 0) && <p className="text-sm">Conservamos tus selecciones del test anterior. Valora aquí su intensidad para actualizar el perfil.</p>}
    </div>}
    {(step === 3 || step === 4 || step === 5) && <CareerPreferenceFields profile={profile} onChange={setProfile} section={step} />}
    {step === 6 && <div className="space-y-4">
      <p>Revisa tu perfil y vuelve a cualquier sección para editarla.</p>
      <OrientationProfileView profile={profile} onEdit={move} />
    </div>}
    {validation.length > 0 && <div role={submitted ? "alert" : "status"} className="rounded-xl border border-warning-fg/40 bg-warning-bg p-4 text-sm text-warning-fg">
      <ul className="list-disc pl-5">{validation.map((message) => <li key={message}>{message}</li>)}</ul>
      {submitted && <p className="mt-2">Revisa estas respuestas antes de continuar.</p>}
    </div>}
    <div className="flex flex-wrap gap-4 border-t border-[var(--color-border)] pt-6">
      {step > 0 && <button type="button" className={button} onClick={() => move(step - 1)}>Anterior</button>}
      {step < orientationReviewStep && <button type="button" className={button} onClick={() => move(orientationReviewStep)}>Revisar respuestas</button>}
      <button type="submit" className={degreePrimaryButton}>{step === orientationReviewStep ? "Ver mis opciones afines" : "Continuar"}</button>
    </div>
  </form>;
}
