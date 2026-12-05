import type { Metadata } from "next";
import { OrientationTestPage } from "@/features/degrees/personalized-pages";
import { getAccountUser } from "@/lib/account/session";
import { getOrientationForUser } from "@/lib/degrees/orientation-account";
import { careerPreferencesFromProfile, type CareerPreferences } from "@/features/degrees/career-preferences";
export const metadata: Metadata = { title: "Test de orientación de carreras — AAAhoraQue?" };
export default async function TestPage() {
  const user = await getAccountUser();
  let preferences: CareerPreferences | undefined;
  let preferencesUnavailable = false;
  if (user) {
    try { const saved = await getOrientationForUser(user.id); if (saved) preferences = careerPreferencesFromProfile(saved.answers.profile); }
    catch { preferencesUnavailable = true; }
  }
  return <div className="space-y-8"><h1 id="orientation-test-title" className="scroll-mt-24 font-display text-4xl md:text-5xl">Test de orientación</h1><OrientationTestPage preferences={preferences} preferencesUnavailable={preferencesUnavailable} /></div>;
}
