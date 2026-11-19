import type { Pool } from "pg";

export type DatosVivienda = {
  codigoCiudad: string;
  ciudad: string;
  anio: number;
  // % de residentes que responden "strongly agree" + "somewhat agree".
  facilidadViviendaAsequible: number;
};

type Fila = {
  codigo: string;
  ciudad: string | null;
  anio: string;
  indicador: string;
  valor: string;
};

const PREGUNTA =
  "In this city, it is easy to find good housing at a reasonable price";
const FUERTE = `${PREGUNTA}: strongly agree`;
const MODERADA = `${PREGUNTA}: somewhat agree`;

/**
 * Lee la encuesta de Eurostat. Usa para cada ciudad el último año con
 * ambas respuestas positivas válidas. Nunca suma categorías de distintos años.
 */
export async function cargarVivienda(
  pool: Pool
): Promise<Map<string, DatosVivienda>> {
  const consulta = await pool.query<Fila>(
    `
    SELECT
      cities AS codigo,
      geopolitical_entity AS ciudad,
      time_period AS anio,
      urban_audit_indicator AS indicador,
      obs_value AS valor
    FROM erasmus_import.eurostat
    WHERE unit = 'PC'
      AND time_period ~ '^[0-9]{4}$'
      AND urban_audit_indicator = ANY($1::text[])
      AND obs_value ~ '^[0-9]+([.,][0-9]+)?$'
    `,
    [[FUERTE, MODERADA]]
  );

  type Grupo = {
    codigo: string;
    ciudad: string;
    anio: number;
    fuerte?: number;
    moderada?: number;
  };
  const porCiudadYAnio = new Map<string, Grupo>();

  for (const fila of consulta.rows) {
    if (!fila.codigo || !fila.ciudad) continue;
    const anio = Number(fila.anio);
    const valor = Number(fila.valor.replace(",", "."));
    if (!Number.isInteger(anio) || !Number.isFinite(valor) || valor < 0 || valor > 100) {
      continue;
    }

    const clave = `${fila.codigo}|${anio}`;
    const grupo = porCiudadYAnio.get(clave) ?? {
      codigo: fila.codigo,
      ciudad: fila.ciudad.replace(/\s*\(greater city\)/i, "").trim(),
      anio,
    };

    // Si existen respuestas duplicadas, se invalidan: no sumar porcentajes repetidos.
    if (fila.indicador === FUERTE) {
      grupo.fuerte = grupo.fuerte === undefined ? valor : Number.NaN;
    } else if (fila.indicador === MODERADA) {
      grupo.moderada = grupo.moderada === undefined ? valor : Number.NaN;
    }
    porCiudadYAnio.set(clave, grupo);
  }

  const ultimos = new Map<string, DatosVivienda>();
  for (const grupo of [...porCiudadYAnio.values()].sort((a, b) => b.anio - a.anio)) {
    if (ultimos.has(grupo.codigo)) continue;
    const fuerte = grupo.fuerte;
    const moderada = grupo.moderada;
    if (fuerte === undefined || moderada === undefined ||
        !Number.isFinite(fuerte) || !Number.isFinite(moderada)) {
      continue;
    }
    const suma = fuerte + moderada;
    if (suma < 0 || suma > 100.5) continue;

    ultimos.set(grupo.codigo, {
      codigoCiudad: grupo.codigo,
      ciudad: grupo.ciudad,
      anio: grupo.anio,
      facilidadViviendaAsequible: Math.round(suma * 10) / 10,
    });
  }
  return ultimos;
}
