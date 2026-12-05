import Link from "next/link";
import { redirect } from "next/navigation";
import { getAccountUser } from "@/lib/account/session";
import { SavedCareerComparisons } from "@/features/degrees/saved-comparisons-panel";
export const dynamic = "force-dynamic";
export const metadata = { title: "Mi perfil de Carreras · AAAhoraQue" };
export default async function CareerComparisonsPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const user = await getAccountUser();
  if (!user) redirect("/login?next=%2Fpanel%2Fcareers");
  const requested = Number((await searchParams).page ?? 1);
  const page = Number.isInteger(requested) && requested >= 1 && requested <= 1000 ? requested : 1;
  return <div className="mx-auto max-w-7xl space-y-6 px-5 py-8 md:px-9">
    <Link href="/panel#careers" className="text-sm underline">◀ Mi perfil</Link>
    <h1 className="font-display text-4xl">Mi perfil de Carreras</h1>
    <SavedCareerComparisons userId={user.id} page={page} />
  </div>;
}
