import type { Pool } from "pg";

// Percepciones de residentes, no tasas objetivas de criminalidad ni de delitos.
export type DatosSeguridadConvivencia = {
  codigoCiudad: string;
  ciudad: string;
  anio: number;
  seguridadCiudad: number | null;
  seguridadBarrio: number | null;
  confianzaVecinal: number | null;
  confianzaCiudad: number | null;
  acogidaInmigrantes: number | null;
};

export type PreferenciaSeguridad =
  | "indiferente"
  | "seguridadCiudad"
  | "seguridadBarrio"
  | "confianzaVecinal"
  | "confianzaCiudad"
  | "acogidaInmigrantes";

type Dimension = Exclude<PreferenciaSeguridad, "indiferente">;

type Respuestas = {
  pregunta: string;
  positivas: readonly string[];
};

type FilaEurostat = {
  codigo: string;
  ciudad: string | null;
  anio: string;
  indicador: string;
  valor: string;
};

// Textos exactos de 'Urban audit indicator' en urb_percep_linear_2_0.csv.
// El último indicador refleja lo que opinan los encuestados sobre si la
// ciudad es buena para los inmigrantes: NO son respuestas de inmigrantes
// identificados ni una tasa objetiva de integración.
const PREGUNTAS: Record<Dimension, Respuestas> = {
  seguridadCiudad: {
    pregunta: "I feel safe walking alone at night in my city",
    positivas: ["strongly agree", "somewhat agree"],
  },
  seguridadBarrio: {
    pregunta: "I feel safe walking alone at night in my neighbourhood",
    positivas: ["strongly agree", "somewhat agree"],
  },
  confianzaVecinal: {
    pregunta: "Most people in my neighbourhood can be trusted",
    positivas: ["strongly agree", "somewhat agree"],
  },
  confianzaCiudad: {
    pregunta: "Generally speaking, most people in this city can be trusted",
    positivas: ["strongly agree", "somewhat agree"],
  },
  acogidaInmigrantes: {
    pregunta: "Immigrants from other countries consider the city",
    positivas: ["a good place to live"],
  },
};

const DIMENSIONES = Object.keys(PREGUNTAS) as Dimension[];

function porcentajePositivo(
  mapa: Map<string, number>,
  respuestas: readonly string[]
): number | null {
  const valores = respuestas.map((nombre) => mapa.get(nombre));
  if (valores.some((n) => n === undefined || !Number.isFinite(n))) return null;
  const total = (valores as number[]).reduce((a, b) => a + b, 0);
  return total >= 0 && total <= 100.5 ? Math.round(total * 10) / 10 : null;
}

/**
 * Consulta todos los códigos Eurostat con datos de seguridad y convivencia.
 * Usa el año más reciente con alguna dimensión completa por ciudad y NO
 * suma respuestas de años distintos. Si faltan categorías, devuelve null.
 */
export async function cargarSeguridadConvivencia(
  pool: Pool
): Promise<Map<string, DatosSeguridadConvivencia>> {
  const indicadores = DIMENSIONES.flatMap((dimension) => {
    const { pregunta, positivas } = PREGUNTAS[dimension];
    return positivas.map((respuesta) => `${pregunta}: ${respuesta}`);
  });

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
    const valor = Number(String(fila.valor).replace(",", "."));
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
          seguridadCiudad: new Map(),
          seguridadBarrio: new Map(),
          confianzaVecinal: new Map(),
          confianzaCiudad: new Map(),
          acogidaInmigrantes: new Map(),
        },
      };
      grupos.set(clave, grupo);
    }

    for (const dimension of DIMENSIONES) {
      const { pregunta, positivas } = PREGUNTAS[dimension];
      const prefijo = `${pregunta}: `;
      if (!fila.indicador.startsWith(prefijo)) continue;
      const respuesta = fila.indicador.slice(prefijo.length);
      if (!positivas.includes(respuesta)) break;
      const mapa = grupo.respuestas[dimension];
      // Si una respuesta figura dos veces no se duplica el porcentaje.
      mapa.set(respuesta, mapa.has(respuesta) ? Number.NaN : valor);
      break;
    }
  }

  const resultados = new Map<string, DatosSeguridadConvivencia>();
  for (const grupo of [...grupos.values()].sort((a, b) => b.anio - a.anio)) {
    if (resultados.has(grupo.codigo)) continue;
    const datos: DatosSeguridadConvivencia = {
      codigoCiudad: grupo.codigo,
      ciudad: grupo.ciudad,
      anio: grupo.anio,
      seguridadCiudad: porcentajePositivo(
        grupo.respuestas.seguridadCiudad, PREGUNTAS.seguridadCiudad.positivas
      ),
      seguridadBarrio: porcentajePositivo(
        grupo.respuestas.seguridadBarrio, PREGUNTAS.seguridadBarrio.positivas
      ),
      confianzaVecinal: porcentajePositivo(
        grupo.respuestas.confianzaVecinal, PREGUNTAS.confianzaVecinal.positivas
      ),
      confianzaCiudad: porcentajePositivo(
        grupo.respuestas.confianzaCiudad, PREGUNTAS.confianzaCiudad.positivas
      ),
      acogidaInmigrantes: porcentajePositivo(
        grupo.respuestas.acogidaInmigrantes,
        PREGUNTAS.acogidaInmigrantes.positivas
      ),
    };
    if (DIMENSIONES.every((dimension) => datos[dimension] === null)) continue;
    resultados.set(grupo.codigo, datos);
  }
  return resultados;
}
