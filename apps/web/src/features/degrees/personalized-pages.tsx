"use client";
import Link from "next/link";
import { degreeButton, degreePrimaryButton, degreePanel } from "./styles";
import { useRouter } from "next/navigation";
import { OrientationTest } from "./orientation-test";
import { DegreesWorkspace } from "./degrees-workspace";
import { useOrientationSession } from "./orientation-session";
import { createRandomProfile, orientationReviewStep } from "./orientation-profile";
import { SaveOrientationAnswers } from "./save-orientation-answers";
import { initialCareerTestProfile, type CareerPreferences } from "./career-preferences";

export function OrientationTestPage({ preferences, preferencesUnavailable = false }: { preferences?: CareerPreferences; preferencesUnavailable?: boolean }) {
  const session = useOrientationSession();
  const router = useRouter();
  function exitTest() {
    session.setDraft(undefined);
    session.setProfile(undefined);
    session.setStep(0);
    session.setIsRandomProfile(false);
    router.push("/degrees");
  }
  function randomizeTest() {
    const profile = createRandomProfile();
    session.setProfile(profile);
    session.setDraft(profile);
    session.setStep(orientationReviewStep);
    session.setIsRandomProfile(true);
    router.push("/degrees/personalized-results");
  }
  return <div className="space-y-5">
    {preferencesUnavailable && <p role="status" className="text-sm">No se pudieron recuperar tus datos del perfil. Puedes completar el test o recargar para volver a intentarlo.</p>}
    {preferences && !session.draft && !session.profile && <p className="text-sm">Hemos rellenado tu formación, movilidad y condiciones con tus datos guardados. Puedes revisarlos durante el test o en <Link href="/panel#career-preferences" className="underline">Mi perfil</Link>.</p>}
    <div className="flex flex-wrap gap-3">
    <button type="button" onClick={exitTest} className={degreeButton}>Salir del test</button>
    <button type="button" onClick={randomizeTest} className={degreeButton}>Autocompletado aleatorio</button>
    </div>
    <SaveOrientationAnswers profile={session.draft ?? session.profile} step={session.step} completed={false} isRandomProfile={session.isRandomProfile} />
    <OrientationTest initial={initialCareerTestProfile(session.draft, session.profile, preferences)} initialStep={session.step} onStepChange={session.setStep} onDraftChange={session.setDraft}
      onComplete={(profile) => { session.setProfile(profile); session.setDraft(profile); router.push("/degrees/personalized-results"); }} />
  </div>;
}
export function OrientationResultsPage() {
  const { profile, isRandomProfile } = useOrientationSession();
  if (!profile) return <section className={`${degreePanel} space-y-5`}><h2 className="text-2xl font-semibold">Todavía no hay un perfil completado</h2><p>Completa el test para ver tus opciones afines. Puedes recuperar tu borrador en esta pestaña desde el test.</p><Link href="/degrees/personalized-test" className={degreePrimaryButton}>Ir al test de orientación</Link></section>;
  return <div className="space-y-6">{isRandomProfile && <p role="status" className={`${degreePanel} text-sm`}>Perfil de prueba generado aleatoriamente. Las respuestas son simuladas; puedes revisarlas y modificarlas.</p>}<Link href="/degrees/personalized-test" className={degreeButton}><span aria-hidden="true">◀</span>Volver al test</Link><SaveOrientationAnswers profile={profile} step={orientationReviewStep} completed isRandomProfile={isRandomProfile} /><DegreesWorkspace key={JSON.stringify(profile)} profile={profile} /></div>;
}
