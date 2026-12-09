/**
 * Comprueba la sesión real de Better Auth usando el endpoint ya instalado.
 * BETTER_AUTH_URL es la URL de confianza configurada por el proyecto.
 * No se acepta un parámetro de la URL ni una cabecera inventada como sesión.
 */
export const CABECERAS_PRIVADAS = {
  "Cache-Control": "private, no-store, max-age=0",
  "Vary": "Cookie",
};

export async function usuarioSesionErasmus(request: Request): Promise<string | null> {
  const cookie = request.headers.get("cookie");
  if (!cookie) return null;
  try {
    const configurada = process.env.BETTER_AUTH_URL;
    if (!configurada) return null;
    const url = new URL(configurada);
    if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) return null;
    const ruta = url.pathname.replace(/\/+$/, "");
    url.pathname = `${ruta || "/api/auth"}/get-session`;
    url.search = "";
    url.hash = "";
    url.searchParams.set("disableCookieCache", "true");
    const respuesta = await fetch(url, {
      method: "GET",
      headers: { cookie, accept: "application/json" },
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(8000),
    });
    if (!respuesta.ok) return null;
    const datos: unknown = await respuesta.json();
    if (!datos || typeof datos !== "object") return null;
    const { user, session } = datos as {
      user?: { id?: unknown }; session?: { id?: unknown; userId?: unknown };
    };
    return typeof user?.id === "string" && user.id.length > 0 &&
      typeof session?.id === "string" && session.id.length > 0 && session.userId === user.id
      ? user.id : null;
  } catch {
    // Si la autenticación no está disponible, conservamos el acceso público.
    return null;
  }
}

export async function tieneSesionErasmus(request: Request): Promise<boolean> {
  return (await usuarioSesionErasmus(request)) !== null;
}
