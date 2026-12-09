import type { DestinoPublico } from "../api/erasmus/vistaPublica";

export type FiltrosErasmus = {
  universidad: string;
  universidadNombre: string;
  centro: string;
  carrera: string;
  carreraNombre: string;
  ingles: string;
  presupuesto: number;
  modoPresupuesto: string;
  clima: string;
  ocioCultura: string;
  vidaErasmus: string;
  prioridadTransporte: number;
  prioridadSeguridad: number;
  prioridadVivienda: number;
  modoPreferencias: string;
};

export type FavoritoErasmus = {
  universidad: string;
  pais: string;
  ciudad: string | null;
};

export type ComparacionGuardada = {
  filtros: FiltrosErasmus;
  fecha: string;
  resultado: { accesoCompleto: true; recomendaciones: DestinoPublico[] };
};

export type PerfilErasmus = {
  autenticado: true;
  preferencias: FiltrosErasmus | null;
  ultimaComparacion: ComparacionGuardada | null;
  favoritos: FavoritoErasmus[];
};

export function parametrosErasmus(f: FiltrosErasmus) {
  return new URLSearchParams({
    universidad: f.universidad, centro: f.centro, carrera: f.carrera,
    presupuesto: String(f.presupuesto), modoPresupuesto: f.modoPresupuesto,
    ingles: f.ingles, clima: f.clima, ocioCultura: f.ocioCultura, vidaErasmus: f.vidaErasmus,
    prioridadTransporte: String(f.prioridadTransporte), prioridadSeguridad: String(f.prioridadSeguridad),
    prioridadVivienda: String(f.prioridadVivienda), modoPreferencias: "flexible",
  });
}

/** Los nombres de presentación se cargan de forma asíncrona; no son cambios de filtros. */
export function coincidenPreferencias(a: FiltrosErasmus, b: FiltrosErasmus): boolean {
  return a.universidad === b.universidad && a.centro === b.centro && a.carrera === b.carrera &&
    a.ingles === b.ingles && a.presupuesto === b.presupuesto && a.modoPresupuesto === b.modoPresupuesto &&
    a.clima === b.clima && a.ocioCultura === b.ocioCultura && a.vidaErasmus === b.vidaErasmus &&
    a.prioridadTransporte === b.prioridadTransporte && a.prioridadSeguridad === b.prioridadSeguridad &&
    a.prioridadVivienda === b.prioridadVivienda;
}

export function claveFavorito(f: Pick<FavoritoErasmus, "universidad" | "pais">) {
  return JSON.stringify([f.universidad, f.pais]);
}

export type AccionPerfil =
  | { accion: "preferencias"; filtros: FiltrosErasmus }
  | { accion: "comparacion"; filtros: FiltrosErasmus }
  | { accion: "favorito"; destino: FavoritoErasmus; guardar: boolean }
  | { accion: "borrarPreferencias" }
  | { accion: "borrarComparacion" };

/** Solo se invoca desde una interacción del usuario. La identidad viene de la cookie. */
export async function actualizarPerfil(accion: AccionPerfil): Promise<PerfilErasmus> {
  const r = await fetch("/api/erasmus/perfil", {
    method: "POST", credentials: "same-origin", cache: "no-store",
    headers: { "Content-Type": "application/json" }, body: JSON.stringify(accion),
  });
  const datos = await r.json();
  if (!r.ok) throw new Error(datos.error || "No se pudo guardar en tu perfil.");
  return datos as PerfilErasmus;
}
