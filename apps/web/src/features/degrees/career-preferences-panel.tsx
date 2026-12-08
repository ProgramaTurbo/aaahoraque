import { getOrientationForUser } from "@/lib/degrees/orientation-account";
import { emptyProfile } from "./orientation-profile";
import { careerPreferencesFromProfile } from "./career-preferences";
import { CareerPreferencesForm } from "./career-preferences-form";

export async function CareerPreferencesPanel({ userId }: { userId: string }) {
  let saved;
  try { saved = await getOrientationForUser(userId); }
  catch { return <section className="rounded-2xl border border-border bg-bg-card p-5"><h2 className="text-xl font-semibold">Mis datos para elegir carrera</h2><p className="mt-3 text-sm">No se pueden cargar tus datos ahora. Recarga la página para volver a intentarlo.</p></section>; }
  return <section id="career-preferences" className="scroll-mt-32 space-y-4 rounded-2xl border border-border bg-bg-card p-5 sm:p-6">
    <h2 className="text-xl font-semibold">Mis datos para elegir carrera</h2>
    <p className="text-sm">Actualiza tu formación, dónde podrías estudiar y tus condiciones sin entrar en el test. Puedes dejar los datos que aún no conozcas sin indicar.</p>
    <p className="text-sm text-[var(--color-fg-dim)]">Al empezar un nuevo test se usarán estos datos guardados. Tus intereses y las comparativas que ya guardaste se conservan.</p>
    <CareerPreferencesForm key={saved?.updatedAt.toISOString() ?? "new"} initial={careerPreferencesFromProfile(saved?.answers.profile ?? emptyProfile)} />
  </section>;
}
