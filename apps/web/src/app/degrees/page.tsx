import Link from "next/link";
import type { Metadata } from "next";
import { degreePanel, degreePrimaryButton } from "@/features/degrees/styles";
export const metadata: Metadata = { title: "Carreras — AAAhoraQue?" };
export default function DegreesPage() {
  return <div className="space-y-10">
    <header><h1 className="font-display text-4xl md:text-6xl">¿Qué quieres estudiar?</h1><p className="mt-5 max-w-3xl text-[var(--color-fg-dim)]">Descubre qué opciones encajan con tus intereses y condiciones. Empieza por tu perfil o explora las ofertas disponibles.</p></header>
    <section className={`${degreePanel} max-w-3xl md:p-8`}>
      <p className="font-mono text-sm text-[var(--color-degree-bright)]">PRIMERO, VAMOS A CONOCERTE</p>
      <h2 className="mt-4 text-3xl font-semibold">Encuentra opciones que tengan sentido para ti</h2>
      <p className="mt-5 text-[var(--color-fg-dim)]">Cuéntanos qué te interesa, cómo te ves y dónde podrías estudiar. Puedes dejar cualquier respuesta sin definir y cambiarla después.</p>
      <p className="mt-4 text-sm">Test orientativo de siete pasos con intereses, actividades y capacidades autopercibidas.</p>
      <Link href="/degrees/personalized-test" className={`${degreePrimaryButton} mt-7`}>Empezar mi orientación →</Link>
      <Link href="/degrees/compare" className="mt-5 block text-sm underline">Explorar el comparador general</Link>
    </section>
  </div>;
}
