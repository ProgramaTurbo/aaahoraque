import { afinidadVida, type VidaErasmus } from "../../erasmus/datosComplementos";

export type DestinoEvaluable = {
  universidad: string;
  pais: string;
  temperaturaMediaC: number | null;
  costeMensualEur?: number | null;
  vidaErasmus?: VidaErasmus | null;
  climaSimulado?: string[];
  transporte: {
    simulados?: string[];
    satisfaccion: number | null;
    acceso: number | null;
    frecuencia: number | null;
    precio?: number | null;
  } | null;
  ocioCultura: {
    simulados?: string[];
    cultura: number | null;
    deporte: number | null;
    zonasVerdes: number | null;
    espaciosPublicos: number | null;
  } | null;
  vivienda: { facilidadViviendaAsequible: number | null; simulados?: string[] } | null;
  seguridadConvivencia: { seguridadCiudad: number | null; simulados?: string[] } | null;
};

export type PreferenciasDSS = {
  clima: string;
  transporte: string;
  ocioCultura: string;
  seguridadConvivencia: string;
  vivienda: string;
  presupuesto?: number | null;
  vidaErasmus?: string;
  prioridades?: { transporte: number; seguridad: number; vivienda: number };
};

type Campo = "clima" | "transporte" | "ocioCultura" | "seguridad" | "vivienda" | "presupuesto" | "vidaErasmus";
export type Analisis = { detalles: string[]; cobertura: string; estados: Record<Campo, string> };
export type AlternativaEvaluada<T> = { destino: T; analisis: Analisis };

type Metrica = {
  campo: Campo;
  afinidad: number | null; // 0..1; null significa falta de dato, NO 0.
  descripcion: string;
  peso: number;
  cumple: boolean | null;
};

const limitar = (n: number) => Math.max(0, Math.min(1, n));
const valido = (n: number | null | undefined): n is number =>
  typeof n === "number" && Number.isFinite(n);
const porc = (n: number | null | undefined) => valido(n) ? limitar(n / 100) : null;

// Los valores 0..5 se validan en la API; el fallback conserva las llamadas V5.
export function prioridadesDSS(prefs: PreferenciasDSS) {
  const normalizar = (n: number) => Number.isInteger(n) && n >= 0 && n <= 5 ? n : 0;
  return {
    transporte: normalizar(prefs.prioridades?.transporte ?? (prefs.transporte === "excelente" ? 5 : prefs.transporte === "indiferente" ? 0 : 3)),
    seguridad: normalizar(prefs.prioridades?.seguridad ?? (prefs.seguridadConvivencia === "seguridadCiudad" ? 3 : 0)),
    vivienda: normalizar(prefs.prioridades?.vivienda ?? (prefs.vivienda === "facil_de_encontrar" ? 3 : 0)),
  };
}

function evaluar<T extends DestinoEvaluable>(d: T, prefs: PreferenciasDSS) {
  const metricas: Metrica[] = [];
  const prioridades = prioridadesDSS(prefs);
  function agregar(campo: Campo, activada: boolean, dato: number | null, descripcion: string, peso = 3, umbral = .6) {
    if (!activada || peso === 0) return;
    metricas.push({ campo, afinidad: dato, descripcion, peso, cumple: dato === null ? null : dato >= umbral });
  }

  if (prefs.clima !== "indiferente") {
    const objetivo = prefs.clima === "frio" ? 7 : prefs.clima === "templado" ? 14 : 22;
    const t = d.temperaturaMediaC;
    agregar("clima", true, valido(t) ? limitar(1 - Math.abs(t - objetivo) / 15) : null,
      valido(t) ? `Clima: ${t.toFixed(1)} °C de media anual; preferencia ${prefs.clima}${d.climaSimulado?.includes("temperaturaMediaC") ? " (simulado)" : " (dato climático)"}.` : "Clima: sin temperatura identificada.", 3, 2/3 - 1e-9);
  }

  if (prioridades.transporte > 0) {
    const trans = d.transporte;
    const valores = [trans?.satisfaccion, trans?.acceso, trans?.frecuencia, trans?.precio];
    const afinidad = valores.every(valido) ? valores.reduce<number>((s, v) => s + porc(v)!, 0) / valores.length : null;
    agregar("transporte", true, afinidad, afinidad === null
      ? "Transporte: faltan indicadores comparables."
      : `Transporte: media de satisfacción, acceso, frecuencia y precio percibido ${ (100 * afinidad).toFixed(1) } %.` , prioridades.transporte);
  }

  if (prefs.ocioCultura !== "indiferente") {
    const campo = prefs.ocioCultura as "cultura" | "deporte" | "zonasVerdes" | "espaciosPublicos";
    const valor = d.ocioCultura?.[campo];
    agregar("ocioCultura", true, porc(valor),
      valido(valor) ? `Ocio y cultura (${d.ocioCultura?.simulados?.includes(campo) ? "simulado" : "Eurostat"}): ${valor.toFixed(1)} % de respuestas positivas en ${campo}.` :
        "Ocio y cultura: sin datos comparables.");
  }

  if (prioridades.seguridad > 0) {
    const valor = d.seguridadConvivencia?.seguridadCiudad;
    agregar("seguridad", true, porc(valor),
      valido(valor) ? `Seguridad al caminar de noche (${d.seguridadConvivencia?.simulados?.includes("seguridadCiudad") ? "simulado" : "Eurostat"}): ${valor.toFixed(1)} % de respuestas positivas.` :
        "Seguridad nocturna: sin datos comparables.", prioridades.seguridad);
  }

  if (prioridades.vivienda > 0) {
    const valor = d.vivienda?.facilidadViviendaAsequible;
    agregar("vivienda", true, porc(valor),
      valido(valor) ? `Vivienda asequible (${d.vivienda?.simulados?.includes("facilidadViviendaAsequible") ? "simulado" : "Eurostat"}): ${valor.toFixed(1)} % percibe que es fácil encontrarla.` :
        "Vivienda: sin datos de percepción comparables.", prioridades.vivienda, .5);
  }

  if (valido(prefs.presupuesto) && prefs.presupuesto > 0) {
    const coste = d.costeMensualEur;
    const limite = prefs.presupuesto;
    // Dentro del presupuesto: ajuste pleno. Por encima: disminuye de forma gradual.
    agregar("presupuesto", true, valido(coste) && coste >= 0 ? (coste <= limite ? 1 : limite / coste) : null,
      valido(coste) ? `Coste mensual simulado: ${coste} €; ${coste <= limite ? `${limite - coste} € de margen` : `${coste - limite} € por encima del presupuesto`}.` : "Coste mensual: sin estimación simulada.");
  }

  if (prefs.vidaErasmus && prefs.vidaErasmus !== "indiferente") {
    const valor = afinidadVida(d.vidaErasmus, prefs.vidaErasmus);
    agregar("vidaErasmus", true, valor, valor === null ? "Vida Erasmus: sin datos." : "Vida Erasmus: escenario de demostración según la preferencia elegida.");
  }

  const total = metricas.reduce((s,m) => s + m.peso,0);
  const conocidas = metricas.filter((m) => m.afinidad !== null);
  const disponible = conocidas.reduce((s,m) => s + m.peso,0);
  const afinidad = disponible > 0 ? conocidas.reduce((sum, m) => sum + m.afinidad! * m.peso, 0) / disponible : 0;
  const cobertura = total > 0 ? disponible / total : 1;
  // La cobertura solo aporta una bonificación por evidencia; ausencia de dato NO equivale a 0%.
  const calidadInterna = total === 0 ? 0 : afinidad * 0.85 + cobertura * 0.15;
  const estados: Record<Campo, string> = {
    clima: "Indiferente", transporte: "Indiferente", ocioCultura: "Indiferente",
    seguridad: "Indiferente", vivienda: "Indiferente", presupuesto: "Indiferente", vidaErasmus: "Indiferente",
  };
  for (const m of metricas) estados[m.campo] = m.cumple === null ? "Sin datos" : m.cumple ? "Cumple el umbral orientativo" : "Por debajo del umbral orientativo";
  if (valido(prefs.presupuesto) && prefs.presupuesto > 0) {
    estados.presupuesto = !valido(d.costeMensualEur) ? "Sin estimación" : d.costeMensualEur <= prefs.presupuesto ? "Dentro del presupuesto simulado" : "Supera el presupuesto simulado";
  }
  return {
    destino: d,
    calidadInterna,
    cobertura,
    detalles: metricas.map((m) => m.descripcion),
    estados,
    coberturaTexto: `${conocidas.length} de ${metricas.length} criterios con valores disponibles (originales o simulados)`,
    // El presupuesto flexible sigue siendo flexible, incluso en modo de coincidencia estricta.
    cumpleTodas: metricas.filter(m => m.campo !== "presupuesto").every(m => m.cumple === true),
  };
}

/** Solo criterios de preferencia activos; un dato ausente no demuestra cumplimiento. */
export function cumplePreferencias<T extends DestinoEvaluable>(destino: T, prefs: PreferenciasDSS): boolean {
  return evaluar(destino, prefs).cumpleTodas;
}

/** Selecciona tres alternativas; NO devuelve una posición de mejor a peor. */
export function seleccionarAlternativas<T extends DestinoEvaluable>(
  candidatos: T[], prefs: PreferenciasDSS, limite = 3
): AlternativaEvaluada<T>[] {
  const evaluados = candidatos.map((d) => evaluar(d, prefs));
  const elegidos: typeof evaluados = [];
  const pendientes = [...evaluados];
  const p = prioridadesDSS(prefs);
  const activas = [prefs.clima, prefs.ocioCultura, prefs.vidaErasmus ?? "indiferente"].some(v=>v!=="indiferente") ||
    p.transporte > 0 || p.seguridad > 0 || p.vivienda > 0 || (valido(prefs.presupuesto) && prefs.presupuesto > 0);

  while (pendientes.length && elegidos.length < limite) {
    pendientes.sort((a, b) => {
      function valor(x: typeof a) {
        const paisDistinto = elegidos.length > 0 && !elegidos.some((e) => e.destino.pais === x.destino.pais);
        const coberturaInformativa = [x.destino.temperaturaMediaC, x.destino.transporte,
          x.destino.vivienda, x.destino.ocioCultura, x.destino.seguridadConvivencia]
          .filter((v) => v !== null).length / 5;
        // Con preferencias activas, la diversidad no puede deshacer su orden de afinidad.
        return activas ? x.calidadInterna : coberturaInformativa + (paisDistinto ? 0.08 : 0);
      }
      return valor(b) - valor(a) || a.destino.universidad.localeCompare(b.destino.universidad, "es");
    });
    elegidos.push(pendientes.shift()!);
  }

  return elegidos
    .sort((a, b) => a.destino.universidad.localeCompare(b.destino.universidad, "es"))
    .map((e) => ({
      destino: e.destino,
      analisis: { detalles: e.detalles, cobertura: e.coberturaTexto, estados: e.estados },
    }));
}
