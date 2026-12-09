import Link from "next/link";
import MiErasmusPanel from "../MiErasmusPanel";

export default function MiErasmusPage() {
  return <main className="mx-auto max-w-5xl space-y-6 px-6 py-10">
    <Link href="/erasmus" className="text-sm font-semibold text-sky-400 hover:underline">← Volver a Erasmus</Link>
    <h1 className="text-3xl font-bold tracking-tight">Mi perfil Erasmus</h1>
    <MiErasmusPanel />
  </main>;
}
