
import type { Pool } from "pg";

const INDICADORES = {
  satisfaccion: {
    pregunta: "Public transport in the city, for example bus, tram or metro",
    respuestas: ["very satisfied", "rather satisfied"],
  },
  acceso: {
    pregunta: "Public transport easy to get",
    respuestas: ["strongly agree", "somewhat agree"],
  },
  frecuencia: {
    pregunta: "Public transport frequent (comes often)",
    respuestas: ["strongly agree", "somewhat agree"],
  },
  precioTransporte: {
    pregunta: "Public transport affordable",
    respuestas: ["strongly agree", "somewhat agree"],
  },
  vivienda: {
    pregunta:
      "In this city, it is easy to find good housing at a reasonable price",
    respuestas: ["strongly agree", "somewhat agree"],
  },
} as const;

export type IndicadoresEurostat = {
  anio: number;
  codigoCiudad: string;
  satisfaccion: number | null;
  acceso: number | null;
  frecuencia: number | null;
  precioTransporte: number | null;
  vivienda: number | null;
};

function normalizar(texto: string) {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

function codigoEurostat(
  universidad: string,
  pais: string,
  ciudad: string | null
): string | null {
  const nombre = normalizar(universidad);
  const lugar = normalizar(ciudad ?? "");
  const origen = normalizar(pais);

  // Correspondencia inicial verificada.
  if (
    origen === "austria" &&
    (
      /\b(wien|vienna|viena)\b/.test(nombre) ||
      /\b(wien|vienna|viena)\b/.test(lugar)
    )
  ) {
    return "AT001C";
  }

  // Añadiremos más códigos cuando estén verificados.
  return null;
}

export async function obtenerEurostat(
  pool: Pool,
  universidad: string,
  pais: string,
  ciudad: string | null
): Promise<IndicadoresEurostat | null> {
  const codigo = codigoEurostat(universidad, pais, ciudad);

  if (!codigo) return null;

  const etiquetas = Object.values(INDICADORES).flatMap(
    ({ pregunta, respuestas }) =>
      respuestas.map((respuesta) => `${pregunta}: ${respuesta}`)
  );

  const resultado = await pool.query<{
    urban_audit_indicator: string;
    obs_value: string;
  }>(
    `
    SELECT urban_audit_indicator, obs_value
    FROM erasmus_import.eurostat
    WHERE cities = $1
      AND time_period = '2023'
      AND unit = 'PC'
      AND urban_audit_indicator = ANY($2::text[])
      AND obs_value ~ '^[0-9]+([.,][0-9]+)?$'
    `,
    [codigo, etiquetas]
  );

  const valores = new Map<string, number[]>();

  for (const fila of resultado.rows) {
    const valor = Number(fila.obs_value.replace(",", "."));

    if (!Number.isFinite(valor)) continue;

    const anteriores = valores.get(fila.urban_audit_indicator) ?? [];
    anteriores.push(valor);
    valores.set(fila.urban_audit_indicator, anteriores);
  }

  function porcentaje(
    indicador: (typeof INDICADORES)[keyof typeof INDICADORES]
  ): number | null {
    const respuestas = indicador.respuestas.map(
      (respuesta) => valores.get(`${indicador.pregunta}: ${respuesta}`)
    );

    // Solo sumar si cada categoría tiene un único dato válido.
    if (respuestas.some((datos) => !datos || datos.length !== 1)) {
      return null;
    }

    const total = respuestas.reduce(
      (suma, datos) => suma + datos![0],
      0
    );

    return total >= 0 && total <= 100.5
      ? Math.round(total * 10) / 10
      : null;
  }

  return {
    anio: 2023,
    codigoCiudad: codigo,
    satisfaccion: porcentaje(INDICADORES.satisfaccion),
    acceso: porcentaje(INDICADORES.acceso),
    frecuencia: porcentaje(INDICADORES.frecuencia),
    precioTransporte: porcentaje(INDICADORES.precioTransporte),
    vivienda: porcentaje(INDICADORES.vivienda),
  };
}
