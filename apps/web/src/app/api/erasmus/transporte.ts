import type { Pool } from "pg";

export type DatosTransporte = {
  codigoCiudad: string;
  ciudad: string;
  anio: number;
  satisfaccion: number | null;
  acceso: number | null;
  frecuencia: number | null;
  precio: number | null;
};

type Dimension = "satisfaccion" | "acceso" | "frecuencia" | "precio";

type FilaEurostat = {
  codigo: string;
  ciudad: string | null;
  indicador: string;
  valor: string;
  anio: string;
};

const PREGUNTAS: Record<Dimension, { pregunta: string; positivas: string[] }> = {
  satisfaccion: {
    pregunta: "Public transport in the city, for example bus, tram or metro",
    positivas: ["very satisfied", "rather satisfied"],
  },
  acceso: {
    pregunta: "Public transport easy to get",
    positivas: ["strongly agree", "somewhat agree"],
  },
  frecuencia: {
    pregunta: "Public transport frequent (comes often)",
    positivas: ["strongly agree", "somewhat agree"],
  },
  precio: {
    pregunta: "Public transport affordable",
    positivas: ["strongly agree", "somewhat agree"],
  },
};

const PAISES: Record<string, string[]> = {
  AT: ["Austria"], BE: ["Bélgica", "Belgica"], BG: ["Bulgaria"],
  CH: ["Suiza"], CY: ["Chipre"], CZ: ["República Checa", "Chequia"],
  DE: ["Alemania"], DK: ["Dinamarca"], EE: ["Estonia"],
  EL: ["Grecia"], ES: ["España"], FI: ["Finlandia"],
  FR: ["Francia"], HR: ["Croacia"], HU: ["Hungría"],
  IE: ["Irlanda", "Irlanda (Eire)"], IS: ["Islandia"],
  IT: ["Italia"], LT: ["Lituania"], LU: ["Luxemburgo"],
  LV: ["Letonia"], MT: ["Malta"], NL: ["Países Bajos"],
  NO: ["Noruega"], PL: ["Polonia"], PT: ["Portugal"],
  RO: ["Rumanía"], RS: ["Serbia"], SE: ["Suecia"],
  SI: ["Eslovenia"], SK: ["Eslovaquia"], TR: ["Turquía"],
  UK: ["Reino Unido"], GB: ["Reino Unido"],
};

const ALIAS: Record<string, string[]> = {
  wien: ["viena", "vienna"],
  praha: ["praga", "prague"],
  munchen: ["munich", "munich"],
  koln: ["colonia", "cologne"],
  bruxelles: ["brussels", "bruselas", "brussel"],
  lisboa: ["lisbon"],
  roma: ["rome"],
  firenze: ["florence", "florencia"],
  milano: ["milan", "milan"],
  warszawa: ["warsaw", "varsovia"],
  krakow: ["cracovia", "cracow"],
  wroclaw: ["breslavia"],
  bucuresti: ["bucharest", "bucarest"],
  athina: ["athens", "atenas"],
  dublin: ["dublin", "dublin city"],
  kopenhavn: ["copenhagen", "copenhague"],
  zurich: ["zuerich"],
  geneva: ["geneve", "ginebra"],
  torino: ["turin"],
  napoli: ["naples", "napoles"],
  gent: ["ghent", "gante"],
  liege: ["luik"],
  goteborg: ["gothenburg", "gotemburgo"],
  istanbul: ["estambul"],
};

function normalizar(texto: string): string {
  return texto
    .toLowerCase()
    .replace(/ß/g, "ss")
    .replace(/ø/g, "o")
    .replace(/ł/g, "l")
    .replace(/æ/g, "ae")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function alternativasCiudad(nombre: string): string[] {
  return nombre
    .replace(/\(greater city\)/gi, "")
    .split("/")
    .flatMap((variante) => {
      const base = normalizar(variante);
      return [base, ...(ALIAS[base] ?? []).map(normalizar)];
    })
    .filter((valor) => valor.length >= 4);
}

function contieneNombre(texto: string, lugar: string): boolean {
  return ` ${texto} `.includes(` ${lugar} `);
}

function calcularPositivas(
  respuestas: Map<string, number>,
  nombres: string[]
): number | null {
  const valores = nombres.map((nombre) => respuestas.get(nombre));
  if (valores.some((valor) => valor === undefined || !Number.isFinite(valor))) {
    return null;
  }
  const suma = (valores as number[]).reduce((a, b) => a + b, 0);
  return suma >= 0 && suma <= 100.5 ? Math.round(suma * 10) / 10 : null;
}

/** Lee todos los códigos de ciudad, utilizando el último año disponible para cada uno. */
export async function cargarTransporte(pool: Pool): Promise<DatosTransporte[]> {
  const resultado = await pool.query<FilaEurostat>(`
    SELECT
      cities AS codigo,
      geopolitical_entity AS ciudad,
      urban_audit_indicator AS indicador,
      obs_value AS valor,
      time_period AS anio
    FROM erasmus_import.eurostat
    WHERE time_period ~ '^[0-9]{4}$'
      AND unit = 'PC'
      AND obs_value ~ '^[0-9]+([.,][0-9]+)?$'
      AND urban_audit_indicator LIKE ANY(ARRAY[
        'Public transport in the city, for example bus, tram or metro:%',
        'Public transport easy to get:%',
        'Public transport frequent (comes often):%',
        'Public transport affordable:%'
      ])
  `);

  type Acumulado = {
    ciudad: string;
    codigoCiudad: string;
    anio: number;
    respuestas: Record<Dimension, Map<string, number>>;
  };
  const grupos = new Map<string, Acumulado>();

  for (const fila of resultado.rows) {
    if (!fila.codigo || !fila.ciudad) continue;

    const claveGrupo = `${fila.codigo}|${fila.anio}`;
    let grupo = grupos.get(claveGrupo);
    if (!grupo) {
      grupo = {
        ciudad: fila.ciudad,
        codigoCiudad: fila.codigo,
        anio: Number(fila.anio),
        respuestas: {
          satisfaccion: new Map(), acceso: new Map(),
          frecuencia: new Map(), precio: new Map(),
        },
      };
      grupos.set(claveGrupo, grupo);
    }

    for (const dimension of Object.keys(PREGUNTAS) as Dimension[]) {
      const { pregunta, positivas } = PREGUNTAS[dimension];
      const prefijo = `${pregunta}: `;
      if (!fila.indicador.startsWith(prefijo)) continue;
      const respuesta = fila.indicador.slice(prefijo.length);
      if (!positivas.includes(respuesta)) break;

      const valor = Number(String(fila.valor).replace(",", "."));
      if (!Number.isFinite(valor) || valor < 0 || valor > 100) break;
      const mapa = grupo.respuestas[dimension];
      // Duplicados no se suman para evitar porcentajes falsos.
      mapa.set(respuesta, mapa.has(respuesta) ? NaN : valor);
      break;
    }
  }

  const datos = [...grupos.values()].map((grupo) => ({
    codigoCiudad: grupo.codigoCiudad,
    ciudad: grupo.ciudad.replace(/\s*\(greater city\)/i, "").trim(),
    anio: grupo.anio,
    satisfaccion: calcularPositivas(
      grupo.respuestas.satisfaccion, PREGUNTAS.satisfaccion.positivas
    ),
    acceso: calcularPositivas(grupo.respuestas.acceso, PREGUNTAS.acceso.positivas),
    frecuencia: calcularPositivas(
      grupo.respuestas.frecuencia, PREGUNTAS.frecuencia.positivas
    ),
    precio: calcularPositivas(grupo.respuestas.precio, PREGUNTAS.precio.positivas),
  })).filter((dato) => dato.satisfaccion !== null);

  // Conserva el año más reciente con satisfacción válida para cada ciudad.
  const ultimo = new Map<string, DatosTransporte>();
  for (const dato of datos.sort((a, b) => b.anio - a.anio)) {
    if (!ultimo.has(dato.codigoCiudad)) ultimo.set(dato.codigoCiudad, dato);
  }
  return [...ultimo.values()];
}

/** Nunca asigna datos de otra ciudad basándose solo en el país. */
export function buscarTransporte(
  universidad: string,
  pais: string,
  ciudadConocida: string | null,
  ciudades: DatosTransporte[]
): DatosTransporte | null {
  const uni = normalizar(universidad);
  const ciudad = normalizar(ciudadConocida ?? "");
  const paisDestino = normalizar(pais);

  const coincidencias = ciudades.filter((dato) => {
    const codigoPais = dato.codigoCiudad.slice(0, 2);
    const nombresPais = PAISES[codigoPais];
    if (nombresPais && !nombresPais.some((nombre) => normalizar(nombre) === paisDestino)) {
      return false;
    }
    const alternativas = alternativasCiudad(dato.ciudad);
    return alternativas.some((nombre) =>
      contieneNombre(uni, nombre) ||
      (ciudad.length > 0 && (contieneNombre(ciudad, nombre) || contieneNombre(nombre, ciudad)))
    );
  });

  // Solo aceptamos una correspondencia inequívoca.
  return coincidencias.length === 1 ? coincidencias[0] : null;
}
