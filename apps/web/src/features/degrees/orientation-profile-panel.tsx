import Link from "next/link";
import { getOrientationForUser } from "@/lib/degrees/orientation-account";
import { OrientationProfileView } from "./orientation-profile-view";

export async function OrientationProfilePanel({ userId }: { userId: string }) {
  let saved;
  try { saved = await getOrientationForUser(userId); }
  catch { return <section id="orientation" className="rounded-2xl border border-border bg-bg-card p-5"><h2 className="text-xl font-semibold">Mi orientación académica</h2><p className="mt-3 text-sm">No se pueden consultar tus respuestas guardadas en este momento.</p></section>; }
  const button = "inline-block rounded-lg border border-control-border px-4 py-2 text-sm font-semibold hover:bg-bg-card-hover";
  return <section id="orientation" className="scroll-mt-32 space-y-4 rounded-2xl border border-border bg-bg-card p-5 sm:p-6">
    <h2 className="text-xl font-semibold">Mi orientación académica</h2>
    {saved ? <>
      <p className="text-sm">{saved.answers.completed ? "Test completado" : `Borrador · Paso ${saved.answers.step + 1} de 7`} · Guardado el {new Intl.DateTimeFormat("es-ES", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Madrid" }).format(saved.updatedAt)}</p>
      <p className="text-sm">{saved.answers.isRandomProfile ? "Perfil de prueba generado aleatoriamente." : "Respuestas declaradas por ti en el test de orientación."}</p>
      <div className="flex flex-wrap gap-3">
        <Link href="/degrees/saved-orientation?mode=test" className={button}>{saved.answers.completed ? "Revisar y editar mis respuestas" : "Continuar mi test"}</Link>
        {saved.answers.completed && <Link href="/degrees/saved-orientation?mode=results" className={button}>Ver resultados con estas respuestas</Link>}
      </div>
      <details className="border-t border-border pt-4"><summary className="cursor-pointer text-sm font-semibold">Consultar mis respuestas guardadas</summary><div className="mt-4"><OrientationProfileView profile={saved.answers.profile} /></div></details>
    </> : <>
      <p className="text-sm">Todavía no has guardado respuestas de orientación en tu cuenta. Completa el test o guarda su borrador para verlo aquí.</p>
      <Link href="/degrees/personalized-test" className={button}>Empezar el test de orientación</Link>
    </>}
  </section>;
}
