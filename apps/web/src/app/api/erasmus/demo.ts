import type { Pool } from "pg";

// La importación de datos demo ya existe. Este módulo solo lee PostgreSQL.
export const UNIZAR = "unizar";
export type UniversidadOrigen = { id: string; nombre: string; simulada: boolean };
export type CarreraCatalogo = { id: string; nombre: string; tipo: "oferta_catalogo" };
export type PerfilDemo = {
  destino_id: string; universidad: string; pais: string;
  temperatura_media_c: string; precipitacion_anual_mm: string; horas_sol_anuales: number;
  transporte_satisfaccion: string; transporte_acceso: string;
  transporte_frecuencia: string; transporte_precio: string;
  vivienda_facilidad: string; cultura: string; deporte: string;
  zonas_verdes: string; espacios_publicos: string; seguridad_ciudad: string;
  alquiler_mensual_eur: number; otros_gastos_mensuales_eur: number; coste_mensual_eur: number;
};

export async function universidadesOrigen(pool: Pool): Promise<UniversidadOrigen[]> {
  const { rows } = await pool.query<{ id: string; nombre: string }>(`
    SELECT DISTINCT origen_universidad_id AS id, origen_universidad AS nombre
    FROM erasmus_demo.convenios_simulados WHERE procedencia = 'synthetic'
    ORDER BY nombre, id
  `);
  return [{ id: UNIZAR, nombre: "Universidad de Zaragoza", simulada: false },
    ...rows.map(row => ({ ...row, simulada: true }))];
}

export async function centrosDemo(pool: Pool, universidad: string): Promise<string[]> {
  const { rows } = await pool.query<{ centro: string }>(`
    SELECT DISTINCT centro FROM erasmus_demo.convenios_simulados
    WHERE origen_universidad_id = $1 AND procedencia = 'synthetic' ORDER BY centro
  `, [universidad]);
  return rows.map(row => row.centro);
}

export async function carrerasDemo(pool: Pool, universidad: string, centro: string): Promise<CarreraCatalogo[]> {
  const { rows } = await pool.query<{ id: string; nombre: string; centro_id: string | null }>(`
    SELECT DISTINCT oferta_id AS id, carrera AS nombre, centro_id
    FROM erasmus_demo.convenios_simulados
    WHERE origen_universidad_id = $1 AND centro = $2 AND procedencia = 'synthetic'
    ORDER BY nombre, id, centro_id
  `, [universidad, centro]);
  const counts = new Map<string, number>();
  for (const r of rows) counts.set(r.nombre, (counts.get(r.nombre) ?? 0) + 1);
  return rows.map(r => ({ id: r.id, nombre: (counts.get(r.nombre) ?? 0) > 1
    ? `${r.nombre} (oferta ${r.id.slice(0, 8)})` : r.nombre, tipo: "oferta_catalogo" }));
}

export type ConvenioDemo = { universidad: string; pais: string; idioma: string; plazas: number };
export async function conveniosDemo(pool: Pool, universidad: string, centro: string, oferta: string) {
  return pool.query<ConvenioDemo>(`
    SELECT universidad_acuerdo AS universidad, pais_universidad_acuerdo AS pais,
      nombre_idioma_nivel_movilidad AS idioma, plazas_ofertadas_alumnos AS plazas
    FROM erasmus_demo.convenios_simulados
    WHERE origen_universidad_id = $1 AND centro = $2 AND oferta_id = $3
      AND procedencia = 'synthetic'
  `, [universidad, centro, oferta]);
}

export function claveDestino(universidad: string, pais: string) {
  return JSON.stringify([universidad.trim(), pais.trim()]);
}

export async function cargarPerfilesDemo(pool: Pool): Promise<Map<string, PerfilDemo>> {
  const { rows } = await pool.query<PerfilDemo>(`
    SELECT destino_id, universidad, pais, temperatura_media_c, precipitacion_anual_mm,
      horas_sol_anuales, transporte_satisfaccion, transporte_acceso, transporte_frecuencia,
      transporte_precio, vivienda_facilidad, cultura, deporte, zonas_verdes, espacios_publicos,
      seguridad_ciudad, alquiler_mensual_eur, otros_gastos_mensuales_eur, coste_mensual_eur
    FROM erasmus_demo.perfiles_destino WHERE procedencia = 'synthetic'
  `);
  return new Map(rows.map(p => [claveDestino(p.universidad, p.pais), p]));
}

export function numero(valor: unknown): number | null {
  if (valor == null || String(valor).trim() === "") return null;
  const n = Number(String(valor).replace(",", "."));
  return Number.isFinite(n) ? n : null;
}

type Encuesta = { codigoCiudad: string; ciudad: string; anio: number };
export type DatosComparados<T extends Encuesta> = Omit<T, keyof Encuesta> & {
  codigoCiudad: string | null; ciudad: string | null; anio: number | null;
  simulados: string[];
};

// Solo se completan campos nulos. Un cero real es un dato y se conserva.
// Los perfiles demo se generan por destino, NO son una encuesta de una ciudad.
export function completar<T extends Encuesta>(real: T | null, respaldo: Omit<T, keyof Encuesta> | null,
  ciudad: string | null): DatosComparados<T> | null {
  if (!real && !respaldo) return null;
  const campos = { ...(real ?? {}) } as Record<string, unknown>;
  const simulados: string[] = [];
  if (respaldo) for (const [clave, valor] of Object.entries(respaldo)) {
    if (campos[clave] == null) {
      campos[clave] = valor;
      if (valor != null) simulados.push(clave);
    }
  }
  return { ...campos, codigoCiudad: real?.codigoCiudad ?? null,
    ciudad: real?.ciudad ?? ciudad, anio: real?.anio ?? null, simulados } as DatosComparados<T>;
}
