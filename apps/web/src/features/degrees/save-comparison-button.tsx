"use client";
import Link from "next/link";
import { degreePrimaryButton, degreeField } from "./styles";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { saveDegreeComparison } from "./comparison-actions";
import { accountPath } from "@/lib/account/paths";
import type { SaveComparisonInput } from "@/lib/degrees/saved-comparison-model";

export function SaveComparisonButton({ input }: { input: Omit<SaveComparisonInput, "name"> }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);
  const [result, setResult] = useState<{ key: string; id?: string; error?: string; needsLogin?: boolean }>();
  const key = JSON.stringify([input, name]);
  const current = result?.key === key ? result : undefined;
  async function save() {
    if (saving) return;
    setSaving(true);
    try {
      const saved = await saveDegreeComparison({ ...input, name: name.trim() || `${input.province} · Cohorte ${input.year}` });
      if ("needsLogin" in saved && saved.needsLogin) {
        router.push(accountPath("/login", "/degrees/personalized-results"));
        return;
      }
      setResult({ ...saved, key });
    }
    catch { setResult({ key, error: "No se pudo guardar. Vuelve a intentarlo." }); }
    finally { setSaving(false); }
  }
  return <section className="info-card info-card-degree space-y-4 rounded-2xl border border-border p-5 sm:p-6" aria-label="Guardar comparativa">
    <h4 className="font-display text-xl">Guarda esta comparativa</h4>
    <p className="text-sm">Conserva las titulaciones, los centros elegidos, la provincia, la cohorte y los valores publicados para consultarlos en Mi perfil · Carreras.</p>
    <label className="block max-w-lg text-sm">Nombre de la comparativa
      <input maxLength={100} disabled={saving} value={name} onChange={(event) => setName(event.target.value)} placeholder={`${input.province} · Cohorte ${input.year}`} className={degreeField} />
    </label>
    <div className="flex flex-wrap items-center gap-4">
      <button type="button" disabled={saving || Boolean(current?.id)} onClick={save} className={degreePrimaryButton}>{saving ? "Guardando…" : current?.id ? "Comparativa guardada" : "Guardar comparativa"}</button>
      <Link href="/panel/careers" className="text-sm underline">Ver mis comparativas de Carreras</Link>
      {current?.id && <Link href={`/degrees/saved-comparisons/${current.id}`} className="text-sm underline">Consultar la comparativa guardada</Link>}
    </div>
    {current?.error && <p role="alert" className="text-sm">{current.error}</p>}
    {current?.id && <p role="status" className="text-sm">Guardada en tu cuenta. Los valores conservados no se actualizan automáticamente.</p>}
  </section>;
}
