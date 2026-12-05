import Link from "next/link";
import { listComparisonsForUser } from "@/lib/degrees/saved-comparisons";

export async function SavedCareerComparisons({ userId, page = 1, preview = false }: { userId: string; page?: number; preview?: boolean }) {
  let result;
  try { result = await listComparisonsForUser(userId, page, preview ? 5 : 20); }
  catch { return <section id="careers" className="rounded-2xl border border-border bg-bg-card p-5"><h2 className="text-xl font-semibold">Carreras · Comparativas guardadas</h2><p className="mt-3 text-sm">No se pueden consultar las comparativas ahora. Comprueba que el servicio está disponible y que se ha aplicado la migración del guardado de Carreras.</p></section>; }
  const date = new Intl.DateTimeFormat("es-ES", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Madrid" });
  return <section id="careers" className="scroll-mt-32 space-y-4 rounded-2xl border border-border bg-bg-card p-5 sm:p-6">
    <h2 className="text-xl font-semibold">Carreras · Comparativas guardadas</h2>
    <p className="text-sm">Consulta las ofertas y los valores que guardaste, con su fuente y cohorte.</p>
    {!result.rows.length && <p className="text-sm">Todavía no tienes comparativas guardadas. Puedes guardar una desde los resultados personalizados de Carreras.</p>}
    <ul className="divide-y divide-border">{result.rows.map((row) => <li key={row.id} className="space-y-2 py-4">
      <Link href={`/degrees/saved-comparisons/${row.id}`} className="font-semibold underline">{row.name}</Link>
      <p className="text-sm">{row.province} · Cohorte {row.year} · {row.source === "synthetic" ? "Datos sintéticos" : "Datos oficiales"}</p>
      <p className="text-xs">Guardada el {date.format(row.createdAt)}</p>
    </li>)}</ul>
    <div className="flex flex-wrap gap-5 text-sm">
      <Link href="/degrees/personalized-results" className="underline">Ir a los resultados personalizados</Link>
      {preview ? <Link href="/panel/careers" className="underline">Ver todas mis comparativas</Link> : <>
        {page > 1 && <Link href={`/panel/careers?page=${page - 1}`} className="underline">Anterior</Link>}
        {result.hasMore && <Link href={`/panel/careers?page=${page + 1}`} className="underline">Siguiente</Link>}
      </>}
    </div>
  </section>;
}
