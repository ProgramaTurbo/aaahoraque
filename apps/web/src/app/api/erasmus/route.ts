import { NextRequest, NextResponse } from "next/server";
import { Pool } from "pg";
import { buscarTransporte, cargarTransporte, type DatosTransporte } from "./transporte";
import { cargarVivienda, type DatosVivienda } from "./vivienda";
import { cargarOcioCultura, type DatosOcioCultura } from "./ocio_cultura";
import {
  cargarSeguridadConvivencia,
  type DatosSeguridadConvivencia,
  type PreferenciaSeguridad,
} from "./seguridad_convivencia";

export const runtime = "nodejs";

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: 5,
});

const NIVELES: Record<string, number> = {
  A1: 1, A2: 2, B1: 3, B2: 4, C1: 5, C2: 6,
};

type Convenio = {
  universidad: string;
  pais: string;
  idioma: string | null;
  plazas: string | null;
};

type Clima = {
  ciudad: string;
  pais: string;
  temperatura_media_c: string | null;
  precipitacion_media_anual_mm: string | null;
  horas_sol_medias_anuales: string | null;
};

type Destino = {
  universidad: string;
  pais: string;
  idioma: string | null;
  plazasNumericas: number;
  nivelRequerido: string;
  ciudad: string | null;
  temperaturaMediaC: number | null;
  precipitacionAnualMm: number | null;
  horasSolAnuales: number | null;
  transporte: DatosTransporte | null;
  vivienda: DatosVivienda | null;
  ocioCultura: DatosOcioCultura | null;
  seguridadConvivencia: DatosSeguridadConvivencia | null;
};

function normalizar(texto: string): string {
  return texto.toLowerCase()
    .replace(/ß/g, "ss").replace(/ø/g, "o").replace(/ł/g, "l")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ").trim();
}

function contiene(texto: string, frase: string): boolean {
  return ` ${texto} `.includes(` ${frase} `);
}

function obtenerNivel(texto: string | null): string | null {
  const valor = (texto ?? "").toUpperCase();
  if (!valor.includes("INGLÉS") && !valor.includes("INGLES")) return null;
  return valor.match(/\b(A1|A2|B1|B2|C1|C2)\b/)?.[1] ?? null;
}

function numero(valor: string | null): number | null {
  if (valor === null || String(valor).trim() === "") return null;
  const n = Number(String(valor).replace(",", "."));
  return Number.isFinite(n) ? n : null;
}

function encontrarClima(
  universidad: string,
  pais: string,
  climas: Clima[]
): Clima | null {
  const nombre = normalizar(universidad);
  const paisNormalizado = normalizar(pais);

  const coincidencias = climas.filter((fila) => {
    if (normalizar(fila.pais) !== paisNormalizado) return false;
    return fila.ciudad.split("/").some((alternativa) => {
      const ciudad = normalizar(alternativa);
      return ciudad.length >= 4 && contiene(nombre, ciudad);
    });
  });

  return coincidencias.length === 1 ? coincidencias[0] : null;
}

function coincideClima(temperatura: number | null, preferencia: string): boolean {
  if (preferencia === "indiferente") return true;
  if (temperatura === null) return false;
  if (preferencia === "frio") return temperatura < 10;
  if (preferencia === "templado") return temperatura >= 10 && temperatura < 17;
  if (preferencia === "calido") return temperatura >= 17;
  return false;
}

// Umbrales orientativos definidos por esta aplicación, no etiquetas oficiales de Eurostat.
// Los porcentajes proceden de respuestas positivas de residentes.
function coincideTransporte(datos: DatosTransporte | null, preferencia: string): boolean {
  if (preferencia === "indiferente") return true;
  if (!datos || datos.satisfaccion === null || datos.acceso === null) return false;

  if (preferencia === "bueno") {
    return datos.satisfaccion >= 60 && datos.acceso >= 60;
  }
  if (preferencia === "excelente") {
    return datos.satisfaccion >= 80 && datos.acceso >= 80 &&
      datos.frecuencia !== null && datos.frecuencia >= 75;
  }
  return false;
}

type PreferenciaOcio = "indiferente" | "cultura" | "deporte" | "zonasVerdes" | "espaciosPublicos";

function coincideOcioCultura(datos: DatosOcioCultura | null, preferencia: PreferenciaOcio): boolean {
  if (preferencia === "indiferente") return true;
  const porcentaje = datos?.[preferencia] ?? null;
  // 50% es un umbral operativo del DSS (mayoría positiva), no una nota oficial.
  return porcentaje !== null && porcentaje >= 50;
}

// 60% = umbral orientativo de respuestas favorables; NO es una clasificación oficial.
function coincideSeguridadConvivencia(
  datos: DatosSeguridadConvivencia | null,
  preferencia: PreferenciaSeguridad
): boolean {
  if (preferencia === "indiferente") return true;
  const porcentaje = datos?.[preferencia] ?? null;
  return porcentaje !== null && porcentaje >= 60;
}

function estadoSeguridadConvivencia(
  destino: Destino,
  preferencia: PreferenciaSeguridad
): string {
  if (preferencia === "indiferente") return "Indiferente";
  if (destino.seguridadConvivencia?.[preferencia] == null) return "Sin datos";
  return coincideSeguridadConvivencia(destino.seguridadConvivencia, preferencia)
    ? "Coincide" : "No coincide";
}

function estadoOcioCultura(destino: Destino, preferencia: PreferenciaOcio): string {
  if (preferencia === "indiferente") return "Indiferente";
  if (!destino.ocioCultura || destino.ocioCultura[preferencia] === null) return "Sin datos";
  return coincideOcioCultura(destino.ocioCultura, preferencia) ? "Coincide" : "No coincide";
}

function estadoClima(destino: Destino, preferencia: string): string {
  if (preferencia === "indiferente") return "Indiferente";
  if (destino.temperaturaMediaC === null) return "Sin datos";
  return coincideClima(destino.temperaturaMediaC, preferencia) ? "Coincide" : "No coincide";
}

function estadoTransporte(destino: Destino, preferencia: string): string {
  if (preferencia === "indiferente") return "Indiferente";
  if (!destino.transporte || destino.transporte.satisfaccion === null ||
      destino.transporte.acceso === null ||
      (preferencia === "excelente" && destino.transporte.frecuencia === null)) {
    return "Sin datos";
  }
  return coincideTransporte(destino.transporte, preferencia) ? "Coincide" : "No coincide";
}

export async function GET(request: NextRequest) {
  if (!process.env.DATABASE_URL) {
    return NextResponse.json({ error: "DATABASE_URL no configurada" }, { status: 503 });
  }

  const params = request.nextUrl.searchParams;
  const centro = params.get("centro");
  const ingles = (params.get("ingles") ?? "B2").toUpperCase();
  const preferenciaClima = params.get("clima") ?? "indiferente";
  const preferenciaTransporte = params.get("transporte") ?? "indiferente";
  const preferenciaOcio = params.get("ocioCultura") ?? "indiferente";
  const preferenciaSeguridad = params.get("seguridadConvivencia") ?? "indiferente";

  if (!Object.prototype.hasOwnProperty.call(NIVELES, ingles)) {
    return NextResponse.json({ error: "Nivel de inglés no válido" }, { status: 400 });
  }
  if (!["indiferente", "frio", "templado", "calido"].includes(preferenciaClima)) {
    return NextResponse.json({ error: "Clima no válido" }, { status: 400 });
  }
  if (!["indiferente", "bueno", "excelente"].includes(preferenciaTransporte)) {
    return NextResponse.json({ error: "Transporte no válido" }, { status: 400 });
  }

  if (!["indiferente", "cultura", "deporte", "zonasVerdes", "espaciosPublicos"].includes(preferenciaOcio)) {
    return NextResponse.json({ error: "Preferencia de ocio y cultura no válida" }, { status: 400 });
  }
  const ocioSeleccionado = preferenciaOcio as PreferenciaOcio;
  const opcionesSeguridad: PreferenciaSeguridad[] = [
    "indiferente", "seguridadCiudad", "seguridadBarrio",
    "confianzaVecinal", "confianzaCiudad", "acogidaInmigrantes",
  ];
  if (!opcionesSeguridad.includes(preferenciaSeguridad as PreferenciaSeguridad)) {
    return NextResponse.json({ error: "Preferencia de seguridad y convivencia no válida" }, { status: 400 });
  }
  const seguridadSeleccionada = preferenciaSeguridad as PreferenciaSeguridad;

  try {
    if (!centro) {
      const resultado = await pool.query<{ centro: string }>(`
        SELECT DISTINCT TRIM(centro) AS centro
        FROM erasmus_import.agreements
        WHERE centro IS NOT NULL
          AND TRIM(centro) <> ''
          AND UPPER(TRIM(in_out)) = 'OUT'
        ORDER BY centro
      `);
      return NextResponse.json({ centros: resultado.rows.map((fila) => fila.centro) });
    }

    const [acuerdos, climas, transportes, viviendas, ocioCulturas, seguridades] = await Promise.all([
      pool.query<Convenio>(`
        SELECT universidad_acuerdo AS universidad,
          pais_universidad_acuerdo AS pais,
          nombre_idioma_nivel_movilidad AS idioma,
          plazas_ofertadas_alumnos AS plazas
        FROM erasmus_import.agreements
        WHERE TRIM(centro) = $1 AND UPPER(TRIM(in_out)) = 'OUT'
      `, [centro]),
      pool.query<Clima>(`
        SELECT ciudad, pais, temperatura_media_c,
          precipitacion_media_anual_mm, horas_sol_medias_anuales
        FROM erasmus_import.climate
      `),
      cargarTransporte(pool),
      cargarVivienda(pool),
      cargarOcioCultura(pool),
      cargarSeguridadConvivencia(pool),
    ]);

    const unicos = new Map<string, Destino>();

    for (const acuerdo of acuerdos.rows) {
      const nivel = obtenerNivel(acuerdo.idioma);
      if (!nivel || NIVELES[nivel] > NIVELES[ingles]) continue;
      if (!acuerdo.universidad || !acuerdo.pais) continue;

      const clave = `${normalizar(acuerdo.universidad)}|${normalizar(acuerdo.pais)}`;
      const plazas = numero(acuerdo.plazas) ?? 0;
      const anterior = unicos.get(clave);
      if (anterior && anterior.plazasNumericas >= plazas) continue;

      const clima = encontrarClima(acuerdo.universidad, acuerdo.pais, climas.rows);
      const transporte = buscarTransporte(
        acuerdo.universidad, acuerdo.pais, clima?.ciudad ?? null, transportes
      );

      unicos.set(clave, {
        universidad: acuerdo.universidad,
        pais: acuerdo.pais,
        idioma: acuerdo.idioma,
        plazasNumericas: plazas,
        nivelRequerido: nivel,
        ciudad: clima?.ciudad ?? transporte?.ciudad ?? null,
        temperaturaMediaC: clima ? numero(clima.temperatura_media_c) : null,
        precipitacionAnualMm: clima ? numero(clima.precipitacion_media_anual_mm) : null,
        horasSolAnuales: clima ? numero(clima.horas_sol_medias_anuales) : null,
        transporte,
        vivienda: transporte ? (viviendas.get(transporte.codigoCiudad) ?? null) : null,
        ocioCultura: transporte ? (ocioCulturas.get(transporte.codigoCiudad) ?? null) : null,
        seguridadConvivencia: transporte
          ? (seguridades.get(transporte.codigoCiudad) ?? null) : null,
      });
    }

    const candidatos = [...unicos.values()];
    const alfabetico = (a: Destino, b: Destino) =>
      a.universidad.localeCompare(b.universidad, "es");

    // Selección por preferencias, no ranking de universidades.
    // "Indiferente" no suma ni penaliza. Si faltan datos, no se inventa un 0%.
    const climaOK = (d: Destino) => coincideClima(d.temperaturaMediaC, preferenciaClima);
    const transporteOK = (d: Destino) => coincideTransporte(d.transporte, preferenciaTransporte);
    const ocioOK = (d: Destino) => coincideOcioCultura(d.ocioCultura, ocioSeleccionado);
    const seguridadOK = (d: Destino) =>
      coincideSeguridadConvivencia(d.seguridadConvivencia, seguridadSeleccionada);

    const preferenciasActivas = Number(preferenciaClima !== "indiferente") +
      Number(preferenciaTransporte !== "indiferente") +
      Number(ocioSeleccionado !== "indiferente") +
      Number(seguridadSeleccionada !== "indiferente");

    const coincidencias = (d: Destino) =>
      Number(preferenciaClima !== "indiferente" && climaOK(d)) +
      Number(preferenciaTransporte !== "indiferente" && transporteOK(d)) +
      Number(ocioSeleccionado !== "indiferente" && ocioOK(d)) +
      Number(seguridadSeleccionada !== "indiferente" && seguridadOK(d));

    const completos = candidatos.filter((d) => coincidencias(d) === preferenciasActivas);

    // La cobertura mejora la utilidad de la comparación; no es calidad del destino.
    const cobertura = (d: Destino) =>
      Number(d.transporte !== null) + Number(d.temperaturaMediaC !== null) +
      Number(d.vivienda !== null) + Number(d.ocioCultura !== null) +
      Number(d.seguridadConvivencia !== null);

    const seleccion = candidatos
      .sort((a, b) =>
        coincidencias(b) - coincidencias(a) ||
        cobertura(b) - cobertura(a) ||
        alfabetico(a, b)
      )
      .slice(0, 3)
      .sort(alfabetico); // Orden mostrado neutral, sin "primera/segunda/tercera mejor".

    const recomendaciones = seleccion.map((d) => ({
      ...d,
      ajusteClima: estadoClima(d, preferenciaClima),
      ajusteTransporte: estadoTransporte(d, preferenciaTransporte),
      ajusteOcioCultura: estadoOcioCultura(d, ocioSeleccionado),
      ajusteSeguridadConvivencia: estadoSeguridadConvivencia(d, seguridadSeleccionada),
    }));

    return NextResponse.json({
      centro,
      nivel_ingles: ingles,
      total_compatibles: candidatos.length,
      cobertura_transporte: candidatos.filter((d) => d.transporte !== null).length,
      cobertura_vivienda: candidatos.filter((d) => d.vivienda !== null).length,
      cobertura_ocio_cultura: candidatos.filter((d) => d.ocioCultura !== null).length,
      cobertura_seguridad_convivencia: candidatos.filter((d) => d.seguridadConvivencia !== null).length,
      cobertura_clima: candidatos.filter((d) => d.temperaturaMediaC !== null).length,
      alternativas_que_cumplen_preferencias: completos.length,
      preferencias: {
        clima: preferenciaClima,
        transporte: preferenciaTransporte,
        ocioCultura: ocioSeleccionado,
        seguridadConvivencia: seguridadSeleccionada,
      },
      criterio: "Selección según preferencias y cobertura de datos; presentación sin ranking",
      recomendaciones,
      aviso: completos.length < 3
        ? "Hay menos de tres alternativas que cumplan todas las preferencias. Se incluyen otras opciones para comparar, identificadas como tales."
        : null,
    });
  } catch (error) {
    console.error("Error consultando Erasmus:", error);
    return NextResponse.json(
      { error: "No se pudo consultar PostgreSQL" }, { status: 500 }
    );
  }
}
