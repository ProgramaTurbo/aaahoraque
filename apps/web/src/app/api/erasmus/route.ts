import { NextRequest, NextResponse } from "next/server";
import { Pool } from "pg";
import { tieneSesionErasmus, CABECERAS_PRIVADAS } from "./sesion";
import { vistaPublica } from "./vistaPublica";
import { carrerasDelCentro } from "./carreras";
import { cargarVidaErasmus, cargarSeguridadDemo } from "./complementos";
import { PREFERENCIAS_VIDA, type VidaErasmus } from "../../erasmus/datosComplementos";
import { seleccionarAlternativas, cumplePreferencias, type PreferenciasDSS } from "./decision";
import { estimarVivienda, cargarDelitosMensuales } from "./comparacion";
import { UNIZAR, universidadesOrigen, centrosDemo, carrerasDemo, conveniosDemo,
  cargarPerfilesDemo, claveDestino, numero, completar, type DatosComparados } from "./demo";
import { buscarTransporte, cargarTransporte, type DatosTransporte } from "./transporte";
import { cargarVivienda, type DatosVivienda } from "./vivienda";
import { cargarOcioCultura, type DatosOcioCultura } from "./ocio_cultura";
import {
  cargarSeguridadConvivencia,
  type DatosSeguridadConvivencia,
  type PreferenciaSeguridad,
} from "./seguridad_convivencia";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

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
  plazas: string | number | null;
};

type Clima = {
  ciudad: string;
  pais: string;
  temperatura_media_c: string | null;
  precipitacion_media_anual_mm: string | null;
  horas_sol_medias_anuales: string | null;
};

type Destino = {
  destinoId: string | null;
  vidaErasmus: VidaErasmus | null;
  universidad: string;
  pais: string;
  idioma: string | null;
  plazasNumericas: number | null;
  nivelRequerido: string;
  ciudad: string | null;
  temperaturaMediaC: number | null;
  convenioSimulado: boolean;
  climaSimulado: string[];
  alquilerMensualEur: number | null;
  habitacionCompartidaEur: number | null;
  residenciaEur: number | null;
  otrosGastosMensualesEur: number | null;
  costeMensualEur: number | null;
  precipitacionAnualMm: number | null;
  horasSolAnuales: number | null;
  transporte: DatosComparados<DatosTransporte> | null;
  vivienda: DatosComparados<DatosVivienda> | null;
  ocioCultura: DatosComparados<DatosOcioCultura> | null;
  seguridadConvivencia: DatosComparados<DatosSeguridadConvivencia> | null;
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

type PreferenciaOcio = "indiferente" | "cultura" | "deporte" | "zonasVerdes" | "espaciosPublicos";

export async function GET(request: NextRequest) {
  if (!process.env.DATABASE_URL) {
    return NextResponse.json({ error: "DATABASE_URL no configurada" }, { status: 503 });
  }

  const params = request.nextUrl.searchParams;
  const centro = params.get("centro");
  const universidadOrigen = params.get("universidad") ?? UNIZAR;
  const esUnizar = universidadOrigen === UNIZAR;
  const modoPresupuesto = params.get("modoPresupuesto") ?? "indiferente";
  const presupuesto = Number(params.get("presupuesto") ?? "0");
  if (!["indiferente", "flexible", "estricto"].includes(modoPresupuesto) ||
      !Number.isFinite(presupuesto) || presupuesto < 0 ||
      (modoPresupuesto !== "indiferente" && presupuesto <= 0)) {
    return NextResponse.json({ error: "Presupuesto no válido: introduce una cantidad mayor que cero o selecciona indiferente." }, { status: 400 });
  }
  const ingles = (params.get("ingles") ?? "B2").toUpperCase();
  const preferenciaClima = params.get("clima") ?? "indiferente";
  const preferenciaTransporte = params.get("transporte") ?? "indiferente";
  const preferenciaOcio = params.get("ocioCultura") ?? "indiferente";
  const preferenciaSeguridad = params.get("seguridadConvivencia") ?? "indiferente";
  const preferenciaVivienda = params.get("vivienda") ?? "indiferente";
  const preferenciaVida = params.get("vidaErasmus") ?? "indiferente";
  const leerPrioridad = (clave: string, fallback: number) => {
    const valor = params.get(clave);
    if (valor === null) return fallback;
    return /^[0-5]$/.test(valor) ? Number(valor) : NaN;
  };
  const prioridades = {
    transporte: leerPrioridad("prioridadTransporte", preferenciaTransporte === "excelente" ? 5 : preferenciaTransporte === "bueno" ? 3 : 0),
    seguridad: leerPrioridad("prioridadSeguridad", preferenciaSeguridad === "seguridadCiudad" ? 3 : 0),
    vivienda: leerPrioridad("prioridadVivienda", preferenciaVivienda === "facil_de_encontrar" ? 3 : 0),
  };
  if (Object.values(prioridades).some(v => !Number.isInteger(v))) {
    return NextResponse.json({error:"Prioridades (0–5) no válidas"},{status:400});
  }

  if (!PREFERENCIAS_VIDA.some(v=>v===preferenciaVida)) return NextResponse.json({error:"Preferencia de vida Erasmus no válida"},{status:400});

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
    "indiferente", "seguridadCiudad",
  ];
  if (!opcionesSeguridad.includes(preferenciaSeguridad as PreferenciaSeguridad)) {
    return NextResponse.json({ error: "Preferencia de seguridad y convivencia no válida" }, { status: 400 });
  }
  const seguridadSeleccionada = preferenciaSeguridad as PreferenciaSeguridad;
  if (!["indiferente", "facil_de_encontrar"].includes(preferenciaVivienda)) {
    return NextResponse.json({ error: "Preferencia de vivienda no válida" }, { status: 400 });
  }

  try {
    if (params.get("modo") === "universidades") {
      return NextResponse.json({ universidades: await universidadesOrigen(pool) });
    }
    if (!centro) {
      if (!esUnizar) return NextResponse.json({ centros: await centrosDemo(pool, universidadOrigen) });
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

    // UNIZAR conserva su correspondencia orientativa con áreas de movilidad.
    // Para los demás orígenes, la oferta_id del catálogo identifica la carrera.
    const carreraId = params.get("carrera");
    const opcionesCarrera = esUnizar ? carrerasDelCentro(centro, (await pool.query<{ area: string }>(`
      SELECT DISTINCT TRIM(nombre_area_estudios_mov) AS area
      FROM erasmus_import.agreements
      WHERE TRIM(centro) = $1 AND UPPER(TRIM(in_out)) = 'OUT'
        AND NULLIF(TRIM(nombre_area_estudios_mov), '') IS NOT NULL
      ORDER BY area
    `, [centro])).rows.map(fila => fila.area)) : await carrerasDemo(pool, universidadOrigen, centro);
    if (params.get("modo") === "carreras") {
      return NextResponse.json({ centro, carreras: opcionesCarrera.map(({id, nombre, tipo}) => ({id, nombre, tipo})),
        aviso: esUnizar ? "Correspondencia académica orientativa." : "Ofertas del catálogo con convenios ficticios." });
    }
    const carreraElegida = opcionesCarrera.find(opcion => opcion.id === carreraId);
    if (!carreraElegida) return NextResponse.json({ error: "Selecciona una carrera válida para tu universidad y centro." }, { status: 400 });

    const [acuerdos, climas, transportes, viviendas, ocioCulturas, seguridades, perfiles, vidas] = await Promise.all([
      esUnizar && "areas" in carreraElegida ? pool.query<Convenio>(`
        SELECT universidad_acuerdo AS universidad, pais_universidad_acuerdo AS pais,
          nombre_idioma_nivel_movilidad AS idioma, plazas_ofertadas_alumnos AS plazas
        FROM erasmus_import.agreements
        WHERE TRIM(centro) = $1 AND UPPER(TRIM(in_out)) = 'OUT'
          AND TRIM(nombre_area_estudios_mov) = ANY($2::text[])
      `, [centro, carreraElegida.areas]) : conveniosDemo(pool, universidadOrigen, centro, carreraElegida.id),
      pool.query<Clima>(`
        SELECT ciudad, pais, temperatura_media_c,
          precipitacion_media_anual_mm, horas_sol_medias_anuales
        FROM erasmus_import.climate
      `),
      cargarTransporte(pool),
      cargarVivienda(pool),
      cargarOcioCultura(pool),
      cargarSeguridadConvivencia(pool),
      cargarPerfilesDemo(pool),
      cargarVidaErasmus(pool),
    ]);

    if (preferenciaVida !== "indiferente" && vidas.size === 0) return NextResponse.json({error:"Importa primero el dataset vida_erasmus en la MV."},{status:503});
    const unicos = new Map<string, Destino>();

    for (const acuerdo of acuerdos.rows) {
      const nivel = obtenerNivel(acuerdo.idioma);
      if (!nivel || NIVELES[nivel] > NIVELES[ingles]) continue;
      if (!acuerdo.universidad || !acuerdo.pais) continue;

      const clave = `${normalizar(acuerdo.universidad)}|${normalizar(acuerdo.pais)}`;
      const plazas = numero(acuerdo.plazas);
      const anterior = unicos.get(clave);
      if (anterior && (anterior.plazasNumericas ?? -1) >= (plazas ?? -1)) continue;

      const clima = encontrarClima(acuerdo.universidad, acuerdo.pais, climas.rows);
      const transporte = buscarTransporte(
        acuerdo.universidad, acuerdo.pais, clima?.ciudad ?? null, transportes
      );

      const ciudad = clima?.ciudad ?? transporte?.ciudad ?? null;
      const perfil = perfiles.get(claveDestino(acuerdo.universidad, acuerdo.pais));
      const climaSimulado: string[] = [];
      function datoClima(real: unknown, demo: unknown, campo: string) {
        const observado = numero(real);
        if (observado !== null) return observado;
        const simulado = numero(demo);
        if (simulado !== null) climaSimulado.push(campo);
        return simulado;
      }
      const cod = transporte?.codigoCiudad;
      const viviendaReal = cod ? viviendas.get(cod) ?? null : null;
      const ocioReal = cod ? ocioCulturas.get(cod) ?? null : null;
      const seguridadReal = cod ? seguridades.get(cod) ?? null : null;
      unicos.set(clave, {
        destinoId: perfil?.destino_id ?? null,
        vidaErasmus: perfil ? vidas.get(perfil.destino_id) ?? null : null,
        universidad: acuerdo.universidad, pais: acuerdo.pais, idioma: acuerdo.idioma,
        plazasNumericas: plazas, nivelRequerido: nivel, ciudad,
        convenioSimulado: !esUnizar,
        temperaturaMediaC: datoClima(clima?.temperatura_media_c, perfil?.temperatura_media_c, "temperaturaMediaC"),
        precipitacionAnualMm: datoClima(clima?.precipitacion_media_anual_mm, perfil?.precipitacion_anual_mm, "precipitacionAnualMm"),
        horasSolAnuales: datoClima(clima?.horas_sol_medias_anuales, perfil?.horas_sol_anuales, "horasSolAnuales"),
        climaSimulado,
        alquilerMensualEur: numero(perfil?.alquiler_mensual_eur),
        ...estimarVivienda(numero(perfil?.alquiler_mensual_eur), ciudad ? `${ciudad}|${acuerdo.pais}` : clave),
        otrosGastosMensualesEur: numero(perfil?.otros_gastos_mensuales_eur),
        costeMensualEur: numero(perfil?.coste_mensual_eur),
        transporte: completar<DatosTransporte>(transporte, perfil ? {
          satisfaccion: numero(perfil.transporte_satisfaccion), acceso: numero(perfil.transporte_acceso),
          frecuencia: numero(perfil.transporte_frecuencia), precio: numero(perfil.transporte_precio),
        } : null, ciudad),
        vivienda: completar<DatosVivienda>(viviendaReal, perfil ? {
          facilidadViviendaAsequible: Number(perfil.vivienda_facilidad),
        } : null, ciudad),
        ocioCultura: completar<DatosOcioCultura>(ocioReal, perfil ? {
          cultura: numero(perfil.cultura), deporte: numero(perfil.deporte),
          zonasVerdes: numero(perfil.zonas_verdes), espaciosPublicos: numero(perfil.espacios_publicos),
        } : null, ciudad),
        seguridadConvivencia: completar<DatosSeguridadConvivencia>(seguridadReal, perfil ? {
          seguridadCiudad: numero(perfil.seguridad_ciudad), seguridadBarrio: null,
          confianzaVecinal: null, confianzaCiudad: null, acogidaInmigrantes: null,
        } : null, ciudad),
      });
    }

    const compatibles = [...unicos.values()];
    const candidatos = modoPresupuesto === "estricto"
      ? compatibles.filter(d => d.costeMensualEur !== null && d.costeMensualEur <= presupuesto)
      : compatibles;
    // Solo se evalúan DESTINOS YA ELEGIBLES por centro, carrera e idioma.
    const preferenciasDSS: PreferenciasDSS = {
      clima: preferenciaClima,
      transporte: preferenciaTransporte,
      ocioCultura: ocioSeleccionado,
      seguridadConvivencia: seguridadSeleccionada,
      vivienda: preferenciaVivienda,
      presupuesto: modoPresupuesto === "flexible" ? presupuesto : null,
      vidaErasmus: preferenciaVida,
      prioridades,
    };
    const coincidentes = candidatos.filter(d => cumplePreferencias(d, preferenciasDSS));
    // Las preferencias siempre buscan el equilibrio; no eliminan candidatos.
    const elegibles = candidatos;
    const seleccion = seleccionarAlternativas(elegibles, preferenciasDSS);
    const accesoCompleto = await tieneSesionErasmus(request);
    const codigosCiudad = seleccion.flatMap(({ destino }) => {
      const codigo = destino.seguridadConvivencia?.codigoCiudad ?? destino.transporte?.codigoCiudad;
      return codigo ? [codigo] : [];
    });
    // El visitante recibe las mismas alternativas, no los datos de las gráficas.
    // Las consultas de detalle solo se ejecutan si hay sesión válida.
    const recomendaciones = accesoCompleto ? await (async () => {
      const [delitos, seguridadDemo] = await Promise.all([
        cargarDelitosMensuales(pool, codigosCiudad),
        cargarSeguridadDemo(pool, seleccion.flatMap(({destino})=>destino.destinoId?[destino.destinoId]:[])),
      ]);
      return seleccion.map(({ destino, analisis }) => ({
      ...destino,
      seguridadDemo: seguridadDemo.get(destino.destinoId ?? "") ?? null,
      ajusteVidaErasmus: analisis.estados.vidaErasmus,
      delitosMensuales: delitos.get(destino.seguridadConvivencia?.codigoCiudad ?? destino.transporte?.codigoCiudad ?? "") ?? [],
      ajusteClima: analisis.estados.clima,
      ajusteTransporte: analisis.estados.transporte,
      ajusteOcioCultura: analisis.estados.ocioCultura,
      ajusteSeguridadConvivencia: analisis.estados.seguridad,
      ajusteVivienda: analisis.estados.vivienda,
      ajustePresupuesto: modoPresupuesto === "estricto" ? "Dentro del límite simulado" : analisis.estados.presupuesto,
      explicaciones: analisis.detalles,
      coberturaPreferencias: analisis.cobertura,
      }));
    })() : seleccion.map(({ destino }) => vistaPublica(destino));

    return NextResponse.json({
      accesoCompleto,
      centro,
      carrera: carreraElegida.nombre,
      tipo_correspondencia: carreraElegida.tipo,
      nivel_ingles: ingles,
      universidad_origen: universidadOrigen,
      convenios_simulados: !esUnizar,
      total_compatibles: compatibles.length,
      total_tras_presupuesto: candidatos.length,
      total_que_cumplen_preferencias: coincidentes.length,
      total_tras_preferencias: elegibles.length,
      modo_preferencias: "flexible",
      presupuesto, modo_presupuesto: modoPresupuesto,
      ...(accesoCompleto ? {
        cobertura_transporte: candidatos.filter((d) => d.transporte !== null).length,
        cobertura_vivienda: candidatos.filter((d) => d.vivienda !== null).length,
        cobertura_ocio_cultura: candidatos.filter((d) => d.ocioCultura !== null).length,
        cobertura_seguridad_convivencia: candidatos.filter((d) => d.seguridadConvivencia !== null).length,
        cobertura_clima: candidatos.filter((d) => d.temperaturaMediaC !== null).length,
      } : {}),
      preferencias: {
        clima: preferenciaClima, transporte: prioridades.transporte > 0 ? "priorizado" : "indiferente",
        ocioCultura: ocioSeleccionado, seguridadConvivencia: prioridades.seguridad > 0 ? "seguridadCiudad" : "indiferente",
        vivienda: prioridades.vivienda > 0 ? "facil_de_encontrar" : "indiferente", vidaErasmus: preferenciaVida, prioridades,
      },
      criterio: "Selección multicriterio por afinidad ponderada; presentación alfabética sin orden de mérito",
      metodologia: "Prioridades 0–5 para transporte, seguridad y vivienda; peso 3 para otras preferencias activas. Presupuesto independiente. Se busca el equilibrio ponderado entre todas las preferencias activas; los umbrales sirven solo como referencia informativa.",
      recomendaciones,
      aviso: candidatos.length < 3
        ? (modoPresupuesto === "estricto" && compatibles.length > candidatos.length
          ? "El límite de presupuesto deja menos de tres alternativas. Puedes cambiarlo o utilizar el modo flexible."
          : "Hay menos de tres destinos elegibles para estos estudios y este nivel de idioma.") : null,
    }, { headers: CABECERAS_PRIVADAS });
  } catch (error) {
    console.error("Error consultando Erasmus:", error);
    return NextResponse.json(
      { error: "No se pudo consultar PostgreSQL" }, { status: 500 }
    );
  }
}
