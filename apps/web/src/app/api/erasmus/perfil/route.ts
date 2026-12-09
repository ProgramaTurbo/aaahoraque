import { NextRequest, NextResponse } from "next/server";
import { Pool } from "pg";
import { usuarioSesionErasmus, CABECERAS_PRIVADAS } from "../sesion";
import { GET as calcularErasmus } from "../route";
import { parametrosErasmus, type PerfilErasmus, type FiltrosErasmus, type ComparacionGuardada, type FavoritoErasmus } from "../../../erasmus/perfilTipos";
import { validarFavorito, validarFiltros } from "./validacion";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 3 });
const json = (datos: unknown, status = 200) => NextResponse.json(datos, { status, headers: CABECERAS_PRIVADAS });

async function leerPerfil(id: string): Promise<PerfilErasmus> {
  const [perfil, favoritos] = await Promise.all([
    pool.query<{ preferencias: FiltrosErasmus | null; ultima_comparacion: ComparacionGuardada | null }>(
      "SELECT preferencias, ultima_comparacion FROM public.erasmus_perfiles WHERE usuario_id = $1", [id]),
    pool.query<FavoritoErasmus>(
      "SELECT universidad, pais, ciudad FROM public.erasmus_favoritos WHERE usuario_id = $1 ORDER BY universidad, pais", [id]),
  ]);
  const guardadas = perfil.rows[0]?.preferencias;
  // Las preferencias antiguas conservan todos sus valores; el modo ya es fijo.
  return { autenticado: true, preferencias: guardadas ? { ...guardadas, modoPreferencias: "flexible" } : null,
    ultimaComparacion: perfil.rows[0]?.ultima_comparacion ?? null, favoritos: favoritos.rows };
}

function errorBD(e: unknown) {
  // No se devuelven credenciales, SQL ni detalles internos al navegador.
  const codigo = e && typeof e === "object" && "code" in e ? String(e.code) : "";
  console.error("Perfil Erasmus: error PostgreSQL", codigo || "sin código");
  return json({ autenticado: true, error: codigo === "42P01" || codigo === "42501"
    ? "El almacenamiento de Mi Erasmus aún no está preparado. Ejecuta la instalación de sus tablas."
    : "No se pudo acceder al almacenamiento de Mi Erasmus." }, 503);
}

export async function GET(request: NextRequest) {
  const id = await usuarioSesionErasmus(request);
  if (!id) return json({ autenticado: false, error: "Inicia sesión para acceder a Mi Erasmus." }, 401);
  try { return json(await leerPerfil(id)); }
  catch (e) { return errorBD(e); }
}

export async function POST(request: NextRequest) {
  // Solo peticiones JSON del mismo origen. Impide que otra web escriba usando la cookie.
  const origen = request.headers.get("origin");
  const origenesPermitidos = new Set([request.nextUrl.origin]);
  try { if (process.env.BETTER_AUTH_URL) origenesPermitidos.add(new URL(process.env.BETTER_AUTH_URL).origin); } catch { /* URL de configuración inválida */ }
  if (!origen || !origenesPermitidos.has(origen) || request.headers.get("sec-fetch-site") === "cross-site") {
    return json({ error: "Origen de la petición no permitido." }, 403);
  }
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) {
    return json({ error: "Formato de petición no válido." }, 415);
  }
  const id = await usuarioSesionErasmus(request);
  if (!id) return json({ autenticado: false, error: "Tu sesión ha caducado. Vuelve a iniciar sesión." }, 401);
  let datos: Record<string, unknown>;
  try {
    const texto = await request.text();
    if (texto.length > 20000) return json({ error: "Petición demasiado grande." }, 413);
    const valor: unknown = JSON.parse(texto);
    if (!valor || typeof valor !== "object" || Array.isArray(valor)) return json({ error: "Petición no válida." }, 400);
    datos = valor as Record<string, unknown>;
  } catch { return json({ error: "Petición no válida." }, 400); }
  try {
    switch (datos.accion) {
      case "preferencias": {
        const f = validarFiltros(datos.filtros);
        if (!f) return json({ error: "Completa los datos académicos y revisa tus preferencias." }, 400);
        await pool.query(`INSERT INTO public.erasmus_perfiles (usuario_id, preferencias) VALUES ($1, $2::jsonb)
          ON CONFLICT (usuario_id) DO UPDATE SET preferencias=EXCLUDED.preferencias, actualizado_en=now()`, [id, JSON.stringify(f)]);
        break;
      }
      case "comparacion": {
        const f = validarFiltros(datos.filtros);
        if (!f) return json({ error: "Los filtros de la comparación no son válidos." }, 400);
        // Reutiliza el motor existente; nunca almacena recomendaciones inventadas por el cliente.
        const url = new URL("/api/erasmus", request.url);
        url.search = parametrosErasmus(f).toString();
        const cookie = request.headers.get("cookie") ?? "";
        const r = await calcularErasmus(new NextRequest(url, { headers: { cookie } }));
        const resultado = await r.json();
        if (!r.ok) return json({ error: resultado.error ?? "No se pudo calcular la comparación." }, r.status);
        if (resultado.accesoCompleto !== true) return json({ error: "Inicia sesión de nuevo para guardar la comparación." }, 401);
        if (!Array.isArray(resultado.recomendaciones) || resultado.recomendaciones.length === 0 || resultado.recomendaciones.length > 3) {
          return json({ error: "No hay alternativas para guardar con estos criterios." }, 400);
        }
        const comparacion = { filtros: f, fecha: new Date().toISOString(), resultado };
        const serializado = JSON.stringify(comparacion);
        if (serializado.length > 2000000) return json({ error: "La comparación es demasiado grande para guardar." }, 413);
        await pool.query(`INSERT INTO public.erasmus_perfiles (usuario_id, ultima_comparacion) VALUES ($1, $2::jsonb)
          ON CONFLICT (usuario_id) DO UPDATE SET ultima_comparacion=EXCLUDED.ultima_comparacion, actualizado_en=now()`, [id, serializado]);
        break;
      }
      case "favorito": {
        const f = validarFavorito(datos.destino);
        if (!f || typeof datos.guardar !== "boolean") return json({ error: "Destino no válido." }, 400);
        if (datos.guardar) {
          await pool.query(`INSERT INTO public.erasmus_favoritos (usuario_id, universidad, pais, ciudad)
            VALUES ($1,$2,$3,$4) ON CONFLICT (usuario_id, universidad, pais) DO UPDATE SET ciudad=EXCLUDED.ciudad`,
            [id, f.universidad, f.pais, f.ciudad]);
        } else {
          await pool.query("DELETE FROM public.erasmus_favoritos WHERE usuario_id=$1 AND universidad=$2 AND pais=$3", [id, f.universidad, f.pais]);
        }
        break;
      }
      case "borrarPreferencias":
        await pool.query("UPDATE public.erasmus_perfiles SET preferencias=NULL, actualizado_en=now() WHERE usuario_id=$1", [id]);
        break;
      case "borrarComparacion":
        await pool.query("UPDATE public.erasmus_perfiles SET ultima_comparacion=NULL, actualizado_en=now() WHERE usuario_id=$1", [id]);
        break;
      default: return json({ error: "Acción no reconocida." }, 400);
    }
    return json(await leerPerfil(id));
  } catch (e) { return errorBD(e); }
}
