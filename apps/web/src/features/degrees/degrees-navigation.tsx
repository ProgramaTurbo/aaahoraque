"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
const labels: Record<string, string> = {
  "/degrees/compare": "COMPARADOR GENERAL",
  "/degrees/personalized-test": "GUÍA PERSONALIZADA - TEST",
  "/degrees/personalized-results": "GUÍA PERSONALIZADA - RESULTADOS",
  "/degrees/saved-orientation": "MI ORIENTACIÓN GUARDADA",
};
export function DegreesNavigation() {
  const pathname = usePathname();
  return <header className="border-b border-border pb-5">
    <nav aria-label="Ruta de navegación de Carreras" className="flex flex-wrap gap-2 text-sm font-medium text-degree">
      {pathname === "/degrees" ? <span aria-current="page">CARRERAS</span> : <><Link href="/degrees" className="underline">CARRERAS</Link><span aria-hidden="true">/</span><span aria-current="page">{pathname.startsWith("/degrees/saved-comparisons/") ? "COMPARATIVA GUARDADA" : labels[pathname] ?? "CARRERAS"}</span></>}
    </nav>
  </header>;
}
