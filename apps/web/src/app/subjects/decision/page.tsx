import Link from "next/link";
import { redirect } from "next/navigation";
import { DecisionWorkspace } from "@/features/subjects/decision-workspace";
import { getFavoriteSubjects } from "@/lib/account/favorites";
import { accountPath } from "@/lib/account/paths";
import { getOfficialPlanContext, getSavedPlanProgress, getStudentProfile, subjectsPlanPath, uuidPattern } from "@/lib/account/profile";
import { getAccountUser } from "@/lib/account/session";
import { getPlanSubjects } from "@/lib/subjects/catalog";
import { getObservatoryHistory } from "@/lib/subjects/get-observatory-history";
import { decisionPath } from "@/lib/subjects/decision";
import { getDecisionPlans, getOfficialEvidence, safeSourceUrl } from "@/lib/subjects/student-decisions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Mi ayuda a la decisión · AAAhoraQue" };

type SearchParams = Promise<{ plan?: string; tab?: string; scenario?: string; asignatura?: string }>;

export default async function DecisionPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const tab = params.tab === "semestre" || params.tab === "escenarios" ? params.tab : "decidir";
  const scenarioId = typeof params.scenario === "string" && uuidPattern.test(params.scenario) ? params.scenario : undefined;
  const subjectId = typeof params.asignatura === "string" && uuidPattern.test(params.asignatura) ? params.asignatura : undefined;
  const user = await getAccountUser();
  if (!user) {
    const next = typeof params.plan === "string" && uuidPattern.test(params.plan)
      ? decisionPath(params.plan, tab, scenarioId) + (subjectId ? `&asignatura=${subjectId}` : "") : "/subjects/decision";
    redirect(accountPath("/login", next));
  }

  const id = params.plan ?? (await getStudentProfile(user.id))?.currentStudyPlanId;
  if (!id) redirect("/subjects");
  const plan = await getOfficialPlanContext(id);
  if (!plan) return <div className="mx-auto max-w-5xl space-y-4 px-5 py-10">
    <h1 className="font-display text-4xl">Elige un plan oficial</h1>
    <p>Selecciona en el catálogo una titulación con asignaturas oficiales para abrir tu ayuda a la decisión.</p>
    <Link href="/subjects?buscar=1" className="font-semibold text-subjects underline">Buscar mi plan</Link>
  </div>;

  const [subjects, progress, decisions, favorites] = await Promise.all([
    getPlanSubjects(plan.id), getSavedPlanProgress(user.id, plan.id), getDecisionPlans(user.id, plan.id),
    getFavoriteSubjects(user.id, plan.id),
  ]);
  const [evidence, history] = await Promise.all([getOfficialEvidence(plan.id, subjects), getObservatoryHistory(plan.id)]);

  return <div className="min-h-screen">
    <div className="mx-auto max-w-[1550px] space-y-3 px-3 py-4 sm:px-6 lg:px-9 lg:py-5">
      <nav aria-label="Contexto del plan" className="flex flex-wrap gap-x-5 gap-y-1 text-sm font-semibold text-subjects">
        <Link href="/panel">← Mi panel</Link>
        <Link href={subjectsPlanPath(plan, "expediente")}>Editar expediente</Link>
        <Link href={subjectsPlanPath(plan, "preferencias")}>Editar prioridades del plan</Link>
      </nav>
      <header className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <h1 className="font-display text-2xl tracking-tight sm:text-3xl">Mi ayuda a la decisión</h1>
        <p className="text-sm text-fg-dim">{plan.universityName}</p>
      </header>
      <DecisionWorkspace key={`${plan.id}:${tab}:${scenarioId ?? ""}:${subjectId ?? ""}`}
        planId={plan.id} planLabel={[plan.degreeName, plan.name === plan.degreeName ? null : plan.name].filter(Boolean).join(" · ")} totalCredits={Number(plan.totalEcts)} initialTab={tab} scenarioId={scenarioId} subjectId={subjectId}
        subjects={subjects.map(({ id, name, code, ects, year, semester, type, knownUnavailable, sourceUrl }) =>
          ({ id, name, code, ects, year, semester, type, knownUnavailable, sourceUrl: safeSourceUrl(sourceUrl) }))}
        progress={progress} decisions={decisions.map(({ id, kind, name, period, target, subjectIds, version, preferences, updatedAt }) =>
          ({ id, kind, name, period, target, subjectIds, version, preferences, updatedAt: updatedAt.toISOString() }))}
        evidence={evidence} history={history} favorites={favorites} />
    </div>
  </div>;
}
