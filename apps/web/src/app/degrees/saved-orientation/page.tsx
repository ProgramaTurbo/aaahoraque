import Link from "next/link";
import { redirect } from "next/navigation";
import { getAccountUser } from "@/lib/account/session";
import { getOrientationForUser } from "@/lib/degrees/orientation-account";
import { RestoreOrientationProfile } from "@/features/degrees/restore-orientation-profile";
export const dynamic = "force-dynamic";
export const metadata = { title: "Mi orientación guardada · AAAhoraQue" };
export default async function SavedOrientationPage({ searchParams }: { searchParams: Promise<{ mode?: string }> }) {
  const mode = (await searchParams).mode === "results" ? "results" : "test";
  const user = await getAccountUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(`/degrees/saved-orientation?mode=${mode}`)}`);
  const saved = await getOrientationForUser(user.id);
  if (!saved) return <section className="space-y-4 rounded-2xl border border-border bg-bg-card p-6"><h1 className="text-2xl font-semibold">Todavía no tienes respuestas guardadas</h1><Link href="/degrees/personalized-test" className="underline">Ir al test de orientación</Link></section>;
  return <RestoreOrientationProfile saved={saved.answers} mode={mode} />;
}
