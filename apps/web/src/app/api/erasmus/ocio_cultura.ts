import type { Pool } from "pg";

// Satisfacción de los residentes: no mide cantidad objetiva de equipamientos,
// vida nocturna ni ambiente Erasmus.
export type DatosOcioCultura = {
  codigoCiudad: string;
  ciudad: string;
  anio: number;
  cultura: number | null;
  deporte: number | null;
  zonasVerdes: number | null;
  espaciosPublicos: number | null;
};

type Dimension = "cultura" | "deporte" | "zonasVerdes" | "espaciosPublicos";

type FilaEurostat = {
  codigo: string;
  ciudad: string | null;
  anio: string;
  indicador: string;
  valor: string;
};

// Etiquetas EXACTAS del CSV urb_percep_linear_2_0.csv importado en PostgreSQL.
const PREGUNTAS: Record<Dimension, string> = {
  cultura: "Cultural facilities such as concert halls, theatres, museums and libraries in the city",
  deporte: "Sports facilities such as sport fields and indoor sport halls in the city",
  zonasVerdes: "Green spaces such as public parcs or gardens",
  espaciosPublicos: "Public spaces in this city such as markets, squares, pedestrian areas",
};

const RESPUESTAS = ["very satisfied", "rather satisfied"] as const;

function calcularPositivas(respuestas: Map<string, number>): number | null {
  const muy = respuestas.get(RESPUESTAS[0]);
  const bastante = respuestas.get(RESPUESTAS[1]);
  if (muy === undefined || bastante === undefined ||
      !Number.isFinite(muy) || !Number.isFinite(bastante)) return null;
  const suma = muy + bastante;
  if (suma < 0 || suma > 100.5) return null;
  return Math.round(suma * 10) / 10;
}

/**
 * Consulta todas las ciudades del dataset; para cada ciudad usa el último
 * año que tenga al menos una dimensión válida. Dentro de una ciudad NO mezcla
 * categorías de distintos años. Las dimensiones incompletas quedan en null.
 */
export async function cargarOcioCultura(
  pool: Pool
): Promise<Map<string, DatosOcioCultura>> {
  const indicadores = Object.values(PREGUNTAS).flatMap((pregunta) =>
    RESPUESTAS.map((respuesta) => `${pregunta}: ${respuesta}`)
  );

  const consulta = await pool.query<FilaEurostat>(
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
    [indicadores]
  );

  type Grupo = {
    codigo: string;
    ciudad: string;
    anio: number;
    respuestas: Record<Dimension, Map<string, number>>;
  };
  const grupos = new Map<string, Grupo>();

  for (const fila of consulta.rows) {
    if (!fila.codigo || !fila.ciudad) continue;
    const anio = Number(fila.anio);
    const valor = Number(fila.valor.replace(",", "."));
    if (!Number.isInteger(anio) || !Number.isFinite(valor) ||
        valor < 0 || valor > 100) continue;

    const clave = `${fila.codigo}|${anio}`;
    let grupo = grupos.get(clave);
    if (!grupo) {
      grupo = {
        codigo: fila.codigo,
        ciudad: fila.ciudad.replace(/\s*\(greater city\)/i, "").trim(),
        anio,
        respuestas: {
          cultura: new Map(),
          deporte: new Map(),
          zonasVerdes: new Map(),
          espaciosPublicos: new Map(),
        },
      };
      grupos.set(clave, grupo);
    }

    for (const dimension of Object.keys(PREGUNTAS) as Dimension[]) {
      const prefijo = `${PREGUNTAS[dimension]}: `;
      if (!fila.indicador.startsWith(prefijo)) continue;
      const respuesta = fila.indicador.slice(prefijo.length);
      if (!RESPUESTAS.some((x) => x === respuesta)) break;
      const mapa = grupo.respuestas[dimension];
      // No sumar filas duplicadas: una categoría duplicada queda invalidada.
      mapa.set(respuesta, mapa.has(respuesta) ? Number.NaN : valor);
      break;
    }
  }

  const resultados = new Map<string, DatosOcioCultura>();
  const porAnio = [...grupos.values()].sort((a, b) => b.anio - a.anio);
  for (const grupo of porAnio) {
    if (resultados.has(grupo.codigo)) continue;
    const cultura = calcularPositivas(grupo.respuestas.cultura);
    const deporte = calcularPositivas(grupo.respuestas.deporte);
    const zonasVerdes = calcularPositivas(grupo.respuestas.zonasVerdes);
    const espaciosPublicos = calcularPositivas(grupo.respuestas.espaciosPublicos);

    if ([cultura, deporte, zonasVerdes, espaciosPublicos].every((x) => x === null)) {
      continue;
    }
    resultados.set(grupo.codigo, {
      codigoCiudad: grupo.codigo,
      ciudad: grupo.ciudad,
      anio: grupo.anio,
      cultura,
      deporte,
      zonasVerdes,
      espaciosPublicos,
    });
  }
  return resultados;
}
