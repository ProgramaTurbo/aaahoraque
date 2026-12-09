// Los campos sintéticos jamás se atribuyen a Eurostat ni a un año de encuesta.
export type Fuente = { anio: number | null; ciudad: string | null; simulados?: string[] };
const nombres: Record<string, string> = {
  satisfaccion: "satisfacción", acceso: "acceso", frecuencia: "frecuencia", precio: "precio",
  facilidadViviendaAsequible: "vivienda asequible", cultura: "cultura", deporte: "deporte",
  zonasVerdes: "zonas verdes", espaciosPublicos: "espacios públicos", seguridadCiudad: "seguridad nocturna",
};
export function fuenteIndicadores(datos: Fuente | null | undefined): string {
  if (!datos) return "Sin datos";
  const simulados = datos.simulados ?? [];
  if (datos.anio === null) return "Perfil sintético del destino (no encuesta)";
  const real = `Eurostat ${datos.anio}${datos.ciudad ? ` · ${datos.ciudad}` : ""}`;
  return simulados.length ? `${real}. Simulados: ${simulados.map(c => nombres[c] ?? c).join(", ")}.` : real;
}
