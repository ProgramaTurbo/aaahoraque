import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getAccountUser } from "@/lib/account/session";
import { getComparisonForUser } from "@/lib/degrees/saved-comparisons";
import { selectedDegreeOffers } from "@/features/degrees/kpi-comparison-data";
import { DegreeComparisonResults } from "@/features/degrees/degree-kpi-dashboard";
import { degreeButton, degreeInset } from "@/features/degrees/styles";
export const dynamic = "force-dynamic";
export const metadata = { title: "Comparativa guardada de Carreras · AAAhoraQue" };
export default async function SavedCareerComparisonPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) notFound();
  const user = await getAccountUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(`/degrees/saved-comparisons/${id}`)}`);
  const saved = await getComparisonForUser(user.id, id);
  if (!saved || saved.snapshot.version !== 1) notFound();
  const snapshot = saved.snapshot;
  const selected = selectedDegreeOffers(snapshot.degrees, snapshot.offerings, snapshot.selectedIds);
  return <div className="space-y-6">
    <Link href="/panel/careers" className={degreeButton}>◀ Mis comparativas de Carreras</Link>
    <h1 className="font-display text-4xl">{saved.name}</h1>
    <p className="text-sm">{snapshot.province} · Cohorte {snapshot.data.referenceYear} · {snapshot.data.source === "synthetic" ? "Datos sintéticos" : "Datos oficiales"}</p>
    <p className="text-sm">Guardada el {new Intl.DateTimeFormat("es-ES", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Madrid" }).format(saved.createdAt)}. Esta vista conserva los valores guardados; no se actualiza automáticamente.</p>
    <ul className="grid gap-3 md:grid-cols-3">{selected.map(({ degree, offering }) => <li key={degree.id} className={`${degreeInset} text-sm`}>
      <p className="font-semibold">{degree.name}</p>
      <p>{offering ? `${offering.university.name} · ${offering.center?.name ?? "Centro sin indicar"} · ${offering.modality ?? "Modalidad sin indicar"}` : "Sin oferta en esta provincia"}</p>
    </li>)}</ul>
    <DegreeComparisonResults data={snapshot.data} degrees={snapshot.degrees} selected={selected} />
  </div>;
}
