import type { Pool } from "pg";

// El alquiler del perfil de demostracion se conserva como referencia de una
// habitacion en piso compartido. La residencia es otra estimacion del mismo
// escenario, no una observacion independiente de mercado. No cambia el coste DSS.
export function estimarVivienda(alquiler: number | null, clave: string) {
  if (alquiler === null || !Number.isFinite(alquiler) || alquiler < 0) {
    return { habitacionCompartidaEur: null, residenciaEur: null };
  }
  let hash = 2166136261;
  for (const c of clave) hash = Math.imul(hash ^ c.charCodeAt(0), 16777619) >>> 0;
  const factor = 0.75 + (hash % 51) / 100;
  return {
    habitacionCompartidaEur: alquiler,
    residenciaEur: Math.round(alquiler * factor / 5) * 5,
  };
}

export type DelitoMensual = {
  mes: string;
  serie: string;
  delitos: number;
  poblacion: number;
  fuente: string;
};

// Datos policiales oficiales OPCIONALES. No se crean tablas ni se generan
// cifras de delitos. El indicador de percepcion no permite inferir delitos.
export async function cargarDelitosMensuales(pool: Pool, codigos: string[]): Promise<Map<string, DelitoMensual[]>> {
  const porCiudad = new Map<string, DelitoMensual[]>();
  if (!codigos.length) return porCiudad;
  try {
    const existe = await pool.query<{ tabla: string | null }>("SELECT to_regclass('erasmus_import.delitos_mensuales')::text AS tabla");
    if (!existe.rows[0]?.tabla) return porCiudad;
    const { rows } = await pool.query<DelitoMensual & { codigo_ciudad: string }>(`
      SELECT codigo_ciudad, to_char(mes, 'YYYY-MM') AS mes, serie,
        delitos, poblacion, fuente
      FROM erasmus_import.delitos_mensuales
      WHERE codigo_ciudad = ANY($1::text[])
      ORDER BY mes DESC, serie, codigo_ciudad
    `, [[...new Set(codigos)]]);
    for (const row of rows) {
      if (!Number.isInteger(row.delitos) || row.delitos < 0 || !Number.isInteger(row.poblacion) || row.poblacion <= 0 || !row.fuente || !row.serie) continue;
      const registros = porCiudad.get(row.codigo_ciudad) ?? [];
      registros.push({ mes: row.mes, serie: row.serie, delitos: row.delitos, poblacion: row.poblacion, fuente: row.fuente });
      porCiudad.set(row.codigo_ciudad, registros);
    }
  } catch (error) {
    // La ausencia o falta de permisos en un dataset opcional no rompe Erasmus.
    console.warn("Erasmus: estadísticas policiales opcionales no disponibles.", error instanceof Error ? error.message : "Error de consulta");
  }
  return porCiudad;
}
