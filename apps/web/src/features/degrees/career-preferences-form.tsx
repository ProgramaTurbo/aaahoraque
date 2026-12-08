"use client";
import { useState } from "react";
import { degreePrimaryButton } from "./styles";
import { useRouter } from "next/navigation";
import { accountPath } from "@/lib/account/paths";
import { CareerPreferenceFields } from "./career-preference-fields";
import { careerPreferencesFromProfile, profileWithCareerPreferences, type CareerPreferences } from "./career-preferences";
import { profileValidationMessages } from "./orientation-profile";
import { saveCareerPreferences } from "./orientation-account-actions";

export function CareerPreferencesForm({ initial }: { initial: CareerPreferences }) {
  const [profile, setProfile] = useState(() => profileWithCareerPreferences(initial));
  const [saving, setSaving] = useState(false);
  const [result, setResult] = useState<{ key: string; error?: string; savedAt?: string }>();
  const router = useRouter();
  const preferences = careerPreferencesFromProfile(profile);
  const key = JSON.stringify(preferences);
  const current = result?.key === key ? result : undefined;
  const errors = profileValidationMessages(profile);
  const sections = [
    { step: 3, title: "Mi formación", summary: profile.previous_studies || "Vía de acceso, estudios previos y notas" },
    { step: 4, title: "Dónde quiero estudiar", summary: [profile.origin_province, profile.origin_region].filter(Boolean).join(" · ") || "Origen, movilidad y provincias" },
    { step: 5, title: "Mis condiciones y prioridades", summary: "Presupuesto, modalidad, duración y pesos del ranking" },
  ] as const;
  return <form className="space-y-5" onSubmit={async (event) => {
    event.preventDefault();
    if (saving || errors.length) return;
    setSaving(true);
    try {
      const saved = await saveCareerPreferences(preferences);
      if ("needsLogin" in saved && saved.needsLogin) { router.push(accountPath("/login", "/panel#careers")); return; }
      setResult({ ...saved, key });
    } catch { setResult({ key, error: "No se pudieron guardar tus datos. Vuelve a intentarlo." }); }
    finally { setSaving(false); }
  }}>
    <fieldset disabled={saving} className="min-w-0 space-y-3 disabled:opacity-60">
      <legend className="sr-only">Datos personales para elegir carrera</legend>
      {sections.map(({ step, title, summary }) => <section key={step} aria-labelledby={`career-preferences-${step}`} className="rounded-xl border border-border p-4 sm:p-5">
        <h3 id={`career-preferences-${step}`} className="font-semibold">{title}</h3>
        <p className="mt-1 text-sm text-[var(--color-fg-dim)]">{summary}</p>
        <div className="mt-5 border-t border-border pt-5"><CareerPreferenceFields profile={profile} onChange={setProfile} section={step} /></div>
      </section>)}
    </fieldset>
    {errors.length > 0 && <ul role="alert" className="list-disc space-y-1 pl-5 text-sm">{errors.map((error) => <li key={error}>{error}</li>)}</ul>}
    <button type="submit" disabled={saving || errors.length > 0 || Boolean(current?.savedAt)} className={degreePrimaryButton}>{saving ? "Guardando…" : current?.savedAt ? "Datos guardados" : "Guardar mis datos de Carreras"}</button>
    {current?.error && <p role="alert" className="text-sm">{current.error}</p>}
    {current?.savedAt && <p role="status" className="text-sm">Datos guardados. Se rellenarán automáticamente al empezar un nuevo test; el borrador abierto en otra pestaña conserva sus respuestas.</p>}
  </form>;
}
