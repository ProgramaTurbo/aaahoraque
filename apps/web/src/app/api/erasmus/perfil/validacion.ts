import type { FiltrosErasmus, FavoritoErasmus } from "../../../erasmus/perfilTipos";

type Objeto = Record<string, unknown>;
const objeto = (v: unknown): v is Objeto => typeof v === "object" && v !== null && !Array.isArray(v);
const texto = (v: unknown, max = 500): v is string => typeof v === "string" && v.trim().length > 0 && v.length <= max && !v.includes("\0");
const opcion = (v: unknown, opciones: string[]): v is string => typeof v === "string" && opciones.includes(v);
const prioridad = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= 5;

export function validarFiltros(v: unknown): FiltrosErasmus | null {
  if (!objeto(v)) return null;
  const { universidad, universidadNombre, centro, carrera, carreraNombre, ingles, presupuesto, modoPresupuesto,
    clima, ocioCultura, vidaErasmus, prioridadTransporte, prioridadSeguridad, prioridadVivienda } = v;
  if (!texto(universidad) || !texto(universidadNombre) || !texto(centro) || !texto(carrera) || !texto(carreraNombre) ||
    !opcion(ingles, ["A1","A2","B1","B2","C1","C2"]) ||
    typeof presupuesto !== "number" || !Number.isFinite(presupuesto) || presupuesto < 0 || presupuesto > 100000 ||
    !opcion(modoPresupuesto, ["flexible","estricto","indiferente"]) || (modoPresupuesto !== "indiferente" && presupuesto <= 0) ||
    !opcion(clima, ["indiferente","frio","templado","calido"]) ||
    !opcion(ocioCultura, ["indiferente","cultura","deporte","zonasVerdes","espaciosPublicos"]) ||
    !opcion(vidaErasmus, ["indiferente","fiesta","social","actividades","equilibrado"]) ||
    !prioridad(prioridadTransporte) || !prioridad(prioridadSeguridad) || !prioridad(prioridadVivienda)) return null;
  return { universidad, universidadNombre, centro, carrera, carreraNombre, ingles, presupuesto, modoPresupuesto,
    clima, ocioCultura, vidaErasmus, prioridadTransporte, prioridadSeguridad, prioridadVivienda, modoPreferencias: "flexible" };
}

export function validarFavorito(v: unknown): FavoritoErasmus | null {
  if (!objeto(v) || !texto(v.universidad) || !texto(v.pais, 200) || !(v.ciudad === null || texto(v.ciudad, 200))) return null;
  return { universidad: v.universidad, pais: v.pais, ciudad: v.ciudad };
}
