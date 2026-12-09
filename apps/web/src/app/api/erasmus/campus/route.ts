import { NextResponse } from "next/server";
import { tieneSesionErasmus, CABECERAS_PRIVADAS } from "../sesion";
import { localizarUniversidad, type ConsultaUniversidad } from "../../../erasmus/buscarCampus";

// La consulta a Wikidata se realiza en el servidor, no desde el navegador.
// Solo recibe nombres públicos y coordenadas de referencia. No consulta la BD.
export const runtime = "nodejs";

const texto = (valor: unknown, limite: number): valor is string =>
  typeof valor === "string" && valor.trim().length > 0 && valor.length <= limite;

export async function POST(request: Request) {
  if (!await tieneSesionErasmus(request)) {
    return NextResponse.json({ error: "Inicia sesión para consultar el entorno universitario." }, { status: 401, headers: CABECERAS_PRIVADAS });
  }
  let datos: unknown;
  try { datos = await request.json(); } catch {
    return NextResponse.json({ error: "Petición no válida" }, { status: 400 });
  }
  if (!datos || typeof datos !== "object") return NextResponse.json({ error: "Petición no válida" }, { status: 400 });
  const d = datos as Record<string, unknown>;
  if (!texto(d.universidad, 350) || !texto(d.pais, 120)) {
    return NextResponse.json({ error: "Universidad y país obligatorios" }, { status: 400 });
  }
  const p = d.centro && typeof d.centro === "object" ? d.centro as Record<string, unknown> : null;
  const centro = p && typeof p.lat === "number" && typeof p.lon === "number"
    && Number.isFinite(p.lat) && Number.isFinite(p.lon) && Math.abs(p.lat) < 84 && Math.abs(p.lon) <= 180
    ? { lat: p.lat, lon: p.lon } : null;
  const consulta: ConsultaUniversidad = {
    universidad: d.universidad.trim(), pais: d.pais.trim(),
    ciudad: texto(d.ciudad, 200) ? d.ciudad.trim() : null,
    iso: typeof d.iso === "string" && /^[A-Z]{2}$/.test(d.iso) ? d.iso : null,
    centro,
  };
  try {
    const ubicacion = await localizarUniversidad(consulta);
    return NextResponse.json({ ubicacion }, { headers: CABECERAS_PRIVADAS });
  } catch (error) {
    console.warn("Erasmus: consulta de campus no disponible", error instanceof Error ? error.message : "Error desconocido");
    return NextResponse.json({ error: "Fuente de coordenadas no disponible" }, { status: 502 });
  }
}
