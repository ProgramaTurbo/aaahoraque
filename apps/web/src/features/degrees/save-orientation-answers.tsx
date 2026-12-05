"use client";
import Link from "next/link";
import { degreeButton } from "./styles";
import { useState } from "react";
import { saveOrientationAnswers } from "./orientation-account-actions";
import type { OrientationProfile } from "./orientation-profile";

export function SaveOrientationAnswers({ profile, step, completed, isRandomProfile }: { profile?: OrientationProfile; step: number; completed: boolean; isRandomProfile: boolean }) {
  const [saving, setSaving] = useState(false);
  const [result, setResult] = useState<{ key: string; error?: string; savedAt?: string; needsLogin?: boolean }>();
  const input = { profile, step, completed, isRandomProfile };
  const key = JSON.stringify(input);
  const current = result?.key === key ? result : undefined;
  return <section className="space-y-3 rounded-2xl border border-border bg-bg-card p-5" aria-label="Guardar respuestas de orientación">
    <p className="text-sm">Guarda tus respuestas en Mi perfil · Carreras para revisarlas y continuar en otra sesión. Este guardado sustituye tu copia anterior; las comparativas guardadas se conservan aparte.</p>
    {isRandomProfile && <p className="text-sm">Estas respuestas se generaron aleatoriamente y se guardarán como perfil de prueba.</p>}
    <div className="flex flex-wrap items-center gap-4">
      <button type="button" disabled={!profile || saving || Boolean(current?.savedAt)} className={degreeButton} onClick={async () => {
        if (saving || !profile) return;
        setSaving(true);
        try { setResult({ ...await saveOrientationAnswers(input), key }); }
        catch { setResult({ key, error: "No se pudieron guardar las respuestas. Vuelve a intentarlo." }); }
        finally { setSaving(false); }
      }}>{saving ? "Guardando…" : current?.savedAt ? "Respuestas guardadas" : "Guardar respuestas en mi perfil"}</button>
      <Link href="/panel/careers#orientation" className="text-sm underline">Mi orientación guardada</Link>
    </div>
    {current?.error && <p role="alert" className="text-sm">{current.error} {current.needsLogin && <Link href={`/login?next=${encodeURIComponent(completed ? "/degrees/personalized-results" : "/degrees/personalized-test")}`} className="underline">Iniciar sesión</Link>}</p>}
    {current?.savedAt && <p role="status" className="text-sm">{completed ? "Test completado" : "Borrador"} guardado en tu cuenta. Puedes recuperarlo desde Mi perfil · Carreras.</p>}
  </section>;
}
