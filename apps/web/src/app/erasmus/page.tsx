
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import type { DestinoPublico } from "../api/erasmus/vistaPublica";
import type { DatosTransporte } from "./TransporteChart";
import type { DatosVivienda } from "./ViviendaChart";
import type { DatosOcioCultura } from "./OcioCulturaChart";
import type { DatosSeguridadConvivencia } from "./SeguridadChart";
import { ClimaErasmus, RadaresErasmus } from "./ComparacionErasmus";
import { colorAlternativa } from "./coloresAlternativas";
import { PlazasErasmus, ViviendaErasmus, SeguridadErasmus, type DelitoMensual } from "./ComparacionDetalles";
import VidaErasmusChart from "./VidaErasmusChart";
import type { VidaErasmus, SeguridadDemo } from "./datosComplementos";
import MapaEuropaErasmus from "./MapaErasmus";
import CosteErasmusChart from "./CosteErasmusChart";
import { actualizarPerfil, claveFavorito, coincidenPreferencias, parametrosErasmus, type FiltrosErasmus, type PerfilErasmus, type AccionPerfil } from "./perfilTipos";

type Destino = {
  vidaErasmus?: VidaErasmus | null;
  seguridadDemo?: SeguridadDemo | null;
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
  delitosMensuales?: DelitoMensual[];
  otrosGastosMensualesEur: number | null;
  costeMensualEur: number | null;
  ajustePresupuesto: string;
  precipitacionAnualMm: number | null;
  horasSolAnuales: number | null;
  transporte: DatosTransporte | null;
  vivienda: DatosVivienda | null;
  ocioCultura: DatosOcioCultura | null;
  seguridadConvivencia: DatosSeguridadConvivencia | null;
  ajusteOcioCultura: string;
  ajusteSeguridadConvivencia: string;
  ajusteClima: string;
  ajusteTransporte: string;
  ajusteVivienda: string;
  explicaciones?: string[];
  coberturaPreferencias?: string;
};


type OpcionCarrera = {
  id: string;
  nombre: string;
  tipo: "grado_orientativo" | "area_del_convenio" | "oferta_catalogo";
};

type UniversidadOrigen = { id: string; nombre: string; simulada: boolean };

type ResultadoBase = {
  convenios_simulados: boolean;
  total_tras_presupuesto: number;
  total_que_cumplen_preferencias?: number;
  total_tras_preferencias?: number;
  modo_preferencias?: string;
  presupuesto: number;
  modo_presupuesto: string;
  carrera?: string;
  total_compatibles: number;
  criterio?: string;
  aviso?: string | null;
  alternativas_que_cumplen_ambas?: number;
};
type Resultado = ResultadoBase & (
  | { accesoCompleto: true; recomendaciones: Destino[] }
  | { accesoCompleto: false; recomendaciones: DestinoPublico[] }
);

function ordenarResultado(datos: Resultado): Resultado {
  const ordenar = <T extends DestinoPublico>(alternativas: T[]): T[] =>
    [...alternativas].sort((a, b) => a.universidad.localeCompare(b.universidad, "es"));
  return datos.accesoCompleto === true
    ? { ...datos, recomendaciones: ordenar(datos.recomendaciones ?? []) }
    : { ...datos, accesoCompleto: false, recomendaciones: ordenar(datos.recomendaciones ?? []) };
}

const NIVELES = ["A1", "A2", "B1", "B2", "C1", "C2"];

const estiloSelect =
  "w-full rounded-lg border border-zinc-600 " +
  "bg-zinc-900 p-3 text-white";

const estiloOption = "bg-zinc-900 text-white";

export default function ErasmusPage() {
  const [universidades, setUniversidades] = useState<UniversidadOrigen[]>([]);
  const [universidad, setUniversidad] = useState("unizar");
  const [cargandoCentros, setCargandoCentros] = useState(true);
  const [centros, setCentros] = useState<string[]>([]);
  const [centro, setCentro] = useState("");
  const [carreras, setCarreras] = useState<OpcionCarrera[]>([]);
  const [carrera, setCarrera] = useState("");
  const [cargandoCarreras, setCargandoCarreras] = useState(false);
  const [ingles, setIngles] = useState("B2");
  const [presupuesto, setPresupuesto] = useState(600);
  const [modoPresupuesto, setModoPresupuesto] = useState("flexible");

  const [clima, setClima] = useState("indiferente");
  const [ocioCultura, setOcioCultura] = useState("indiferente");
  const [prioridadSeguridad, setPrioridadSeguridad] = useState(0);
  const [prioridadTransporte, setPrioridadTransporte] = useState(0);
  const [prioridadVivienda, setPrioridadVivienda] = useState(0);
  const [vidaErasmus, setVidaErasmus] = useState("indiferente");

  const [resultado, setResultado] = useState<Resultado | null>(null);
  const [destinoElegido, setDestinoElegido] = useState<string | null>(null);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState("");

  const [perfil, setPerfil] = useState<PerfilErasmus | null>(null);
  const [cargandoPerfil, setCargandoPerfil] = useState(true);
  const [errorPerfil, setErrorPerfil] = useState("");
  const [mensajePerfil, setMensajePerfil] = useState("");
  const [guardandoPerfil, setGuardandoPerfil] = useState(false);
  const [filtrosResultado, setFiltrosResultado] = useState<FiltrosErasmus | null>(null);
  const [fechaComparacion, setFechaComparacion] = useState<string | null>(null);
  const formularioTocado = useRef(false);

  const aplicarFiltros = useCallback((f: FiltrosErasmus) => {
    setUniversidad(f.universidad); setCentro(f.centro); setCarrera(f.carrera);
    setIngles(f.ingles); setPresupuesto(f.presupuesto); setModoPresupuesto(f.modoPresupuesto);
    setClima(f.clima); setOcioCultura(f.ocioCultura); setVidaErasmus(f.vidaErasmus);
    setPrioridadTransporte(f.prioridadTransporte); setPrioridadSeguridad(f.prioridadSeguridad);
    setPrioridadVivienda(f.prioridadVivienda);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/erasmus/perfil", { cache: "no-store", credentials: "same-origin", signal: controller.signal })
      .then(async r => {
        if (r.status === 401) return;
        const datos = await r.json();
        if (controller.signal.aborted) return;
        if (!r.ok) { setErrorPerfil(datos.error ?? "No se pudo cargar Mi Erasmus."); return; }
        if (datos.autenticado !== true) return;
        const guardado = datos as PerfilErasmus;
        setPerfil(guardado);
        if (formularioTocado.current) return;
        const reabrir = new URLSearchParams(window.location.search).get("restaurar") === "comparacion";
        // El formulario siempre recupera las preferencias guardadas explícitamente.
        if (guardado.preferencias) aplicarFiltros(guardado.preferencias);
        if (reabrir && guardado.ultimaComparacion) {
          const c = guardado.ultimaComparacion;
          if (!guardado.preferencias) aplicarFiltros(c.filtros);
          setResultado(ordenarResultado(c.resultado as Resultado));
          setFiltrosResultado(c.filtros);
          setFechaComparacion(c.fecha);
          setMensajePerfil("Comparación guardada recuperada. Tus preferencias guardadas no han cambiado.");
        } else if (guardado.preferencias) {
          setMensajePerfil("Hemos recuperado tus preferencias guardadas.");
        }
      })
      .catch(() => { if (!controller.signal.aborted) setErrorPerfil("No se pudo cargar Mi Erasmus."); })
      .finally(() => { if (!controller.signal.aborted) setCargandoPerfil(false); });
    return () => controller.abort();
  }, [aplicarFiltros]);

  function filtrosActuales(): FiltrosErasmus {
    return {
      universidad, universidadNombre: universidades.find(u => u.id === universidad)?.nombre ?? (universidad === "unizar" ? "Universidad de Zaragoza" : universidad),
      centro, carrera, carreraNombre: carreras.find(c => c.id === carrera)?.nombre ?? carrera,
      ingles, presupuesto, modoPresupuesto, clima, ocioCultura, vidaErasmus,
      prioridadTransporte, prioridadSeguridad, prioridadVivienda, modoPreferencias: "flexible",
    };
  }

  async function guardarEnPerfil(accion: AccionPerfil, mensaje: string) {
    setGuardandoPerfil(true); setErrorPerfil(""); setMensajePerfil("");
    try {
      const datos = await actualizarPerfil(accion);
      setPerfil(datos); setMensajePerfil(mensaje);
      // El servidor vuelve a calcular la comparación con los filtros de la búsqueda original.
      // Mostramos exactamente la copia persistida, no una comparación distinta.
      if (accion.accion === "comparacion" && datos.ultimaComparacion) {
        setResultado(ordenarResultado(datos.ultimaComparacion.resultado as Resultado));
        setFiltrosResultado(datos.ultimaComparacion.filtros);
        setFechaComparacion(datos.ultimaComparacion.fecha);
      }
    } catch (e) {
      setErrorPerfil(e instanceof Error ? e.message : "No se pudo guardar en Mi Erasmus.");
    } finally { setGuardandoPerfil(false); }
  }

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/erasmus?modo=universidades", { signal: controller.signal })
      .then(async respuesta => {
        if (!respuesta.ok) throw new Error("No se pudieron cargar las universidades");
        return respuesta.json();
      })
      .then((datos: { universidades?: UniversidadOrigen[] }) => {
        if (!controller.signal.aborted) setUniversidades(datos.universidades ?? []);
      })
      .catch(() => {
        if (!controller.signal.aborted) setError("No se pudieron cargar las universidades. Comprueba el acceso a erasmus_demo.");
      });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    setCentros([]);
    setCarreras([]);
    setCargandoCentros(true);
    const controller = new AbortController();
    const params = new URLSearchParams({ universidad });
    fetch(`/api/erasmus?${params}`, { signal: controller.signal })
      .then(async respuesta => {
        if (!respuesta.ok) throw new Error("No se pudieron cargar los centros");
        return respuesta.json();
      })
      .then((datos: { centros?: string[] }) => {
        if (!controller.signal.aborted) {
          const lista = datos.centros ?? [];
          setCentros(lista);
          setCentro(actual => actual && !lista.includes(actual) ? "" : actual);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setError("No se pudieron cargar los centros de esta universidad.");
      })
      .finally(() => { if (!controller.signal.aborted) setCargandoCentros(false); });
    return () => controller.abort();
  }, [universidad]);

  useEffect(() => {
    setCarreras([]);
    if (!centro) { setCarrera(""); setCargandoCarreras(false); return; }

    const controller = new AbortController();
    setCargandoCarreras(true);
    const parametros = new URLSearchParams({ universidad, centro, modo: "carreras" });

    fetch(`/api/erasmus?${parametros}`, { signal: controller.signal })
      .then(async (respuesta) => {
        if (!respuesta.ok) throw new Error("No se pudieron consultar las carreras");
        return respuesta.json();
      })
      .then((datos: { carreras?: OpcionCarrera[] }) => {
        if (!controller.signal.aborted) {
          const lista = datos.carreras ?? [];
          setCarreras(lista);
          setCarrera(actual => actual && !lista.some(c => c.id === actual) ? "" : actual);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setError("No se pudieron cargar los estudios de este centro.");
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setCargandoCarreras(false);
      });

    return () => controller.abort();
  }, [universidad, centro]);

  async function buscarDestinos() {
    if (!centro || !carrera) return;
    if (modoPresupuesto !== "indiferente" && presupuesto <= 0) {
      setError("Introduce un presupuesto mayor que cero o selecciona Indiferente.");
      return;
    }

    formularioTocado.current = true;
    const filtros = filtrosActuales();
    setCargando(true);
    setError("");
    setResultado(null);
    setDestinoElegido(null);
    setFiltrosResultado(null);
    setFechaComparacion(null);

    try {
      const parametros = parametrosErasmus(filtros);

      const respuesta = await fetch(`/api/erasmus?${parametros}`, { cache: "no-store", credentials: "same-origin" });

      const datos = await respuesta.json() as Resultado & { error?: string };
      if (!respuesta.ok) throw new Error(datos.error ?? "Error consultando los destinos");

      setResultado(ordenarResultado(datos));
      setFiltrosResultado(filtros);
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudieron obtener los destinos Erasmus.");
    } finally {
      setCargando(false);
    }
  }

  const preferencias = [
    { nombre: "Vida Erasmus", valor: vidaErasmus, cambiar: setVidaErasmus, opciones: [
      ["indiferente","Indiferente"], ["fiesta","Fiesta y ocio nocturno"], ["social","Conocer gente y socializar"], ["actividades","Viajes y actividades"], ["equilibrado","Un poco de todo"],
    ] },
    {
      nombre: "Clima",
      valor: clima,
      cambiar: setClima,
      opciones: [
        ["indiferente", "Indiferente"],
        ["frio", "Frío"],
        ["templado", "Templado"],
        ["calido", "Cálido"],
      ],
    },
    {
      nombre: "Ocio y cultura",
      valor: ocioCultura,
      cambiar: setOcioCultura,
      opciones: [
        ["indiferente", "Indiferente"],
        ["cultura", "Priorizar oferta cultural"],
        ["deporte", "Priorizar instalaciones deportivas"],
        ["zonasVerdes", "Priorizar parques y zonas verdes"],
        ["espaciosPublicos", "Priorizar espacios públicos"],
      ],
    },
  ];

  const preferenciasModificadas = !perfil?.preferencias || !coincidenPreferencias(filtrosActuales(), perfil.preferencias);
  const destinos = resultado?.recomendaciones ?? [];
  const destinosCompletos = resultado?.accesoCompleto === true ? resultado.recomendaciones : null;

  return (
    <main className="mx-auto max-w-6xl space-y-10 px-6 py-12">
      <header className="space-y-3">
        <p className="text-sm font-semibold uppercase tracking-widest text-blue-500">
          Erasmus · Apoyo a la decisión
        </p>

        <h1 className="text-4xl font-bold tracking-tight">
          Encuentra tu destino Erasmus
        </h1>

        <p className="max-w-3xl text-zinc-500">
          Compara alternativas Erasmus según tus requisitos y
          preferencias. La decisión final siempre será tuya.
        </p>
        <div className="flex flex-wrap items-center gap-3 pt-2">
          <Link href="/erasmus/perfil" className="rounded-xl border border-sky-500/60 px-4 py-2 text-sm font-semibold text-sky-400 hover:bg-sky-500/10">☆ Mi Erasmus{!perfil && !cargandoPerfil ? " · Solo usuarios registrados" : ""}</Link>
          {perfil?.ultimaComparacion && <Link href="/erasmus/perfil" className="text-sm text-zinc-400 underline underline-offset-4">Recuperar mi última comparación</Link>}
        </div>
      </header>

      <section onChangeCapture={() => { formularioTocado.current = true; }} className="space-y-6 rounded-2xl border border-zinc-700 p-6">
        {cargandoPerfil && <p role="status" className="text-sm text-zinc-400">Cargando tus preferencias guardadas...</p>}
        <fieldset disabled={cargandoPerfil} className="min-w-0 space-y-6 border-0 p-0">
        <div>
          <h2 className="text-2xl font-semibold">
            1. Tu perfil
          </h2>
          <p className="mt-1 text-sm text-zinc-500">
            Selecciona tu universidad, centro y estudios.
          </p>
        </div>

        <div className="grid gap-6 md:grid-cols-2">
          <div>
            <label className="mb-2 block text-sm font-medium">
              Universidad de origen
            </label>

            <select className={estiloSelect} value={universidad} disabled={cargando || universidades.length === 0}
              onChange={(e) => {
                setUniversidad(e.target.value); setCentro(""); setCentros([]); setCarrera(""); setCarreras([]);
                setError(""); setResultado(null); setDestinoElegido(null);
              }}>
              {universidades.length === 0 && <option value="unizar">Universidad de Zaragoza</option>}
              {universidades.map(u => <option key={u.id} value={u.id} className={estiloOption}>{u.nombre}</option>)}
            </select>
            <p className="mt-2 text-xs text-zinc-400">{universidades.length > 0 ? `${universidades.length} universidades disponibles` : ""}</p>
          </div>

          <div>
            <label className="mb-2 block text-sm font-medium">
              Centro o facultad
            </label>

            <select
              className={estiloSelect}
              value={centro}
              disabled={cargando || cargandoCentros}
              onChange={(e) => {
                setCentro(e.target.value);
                setCarrera("");
                setCarreras([]);
                setError("");
                setResultado(null);
                setDestinoElegido(null);
              }}
            >
              <option value="" className={estiloOption}>
                {cargandoCentros ? "Cargando centros..." : "Selecciona tu centro"}
              </option>

              {centros.map((nombre) => (
                <option
                  key={nombre}
                  value={nombre}
                  className={estiloOption}
                >
                  {nombre}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-2 block text-sm font-medium">
              Carrera que estudias
            </label>
            <select
              className={estiloSelect}
              value={carrera}
              disabled={!centro || cargandoCarreras || cargando}
              onChange={(e) => {
                setCarrera(e.target.value);
                setResultado(null);
                setDestinoElegido(null);
              }}
            >
              <option value="" className={estiloOption}>
                {!centro
                  ? "Selecciona primero tu centro"
                  : cargandoCarreras
                    ? "Cargando estudios..."
                    : "Selecciona tu carrera o área de estudios"}
              </option>
              {carreras.map((opcion) => (
                <option key={opcion.id} value={opcion.id} className={estiloOption}>
                  {opcion.nombre}
                </option>
              ))}
            </select>
            <p className="mt-2 text-xs text-zinc-500">
              {universidad === "unizar" ? "Correspondencia orientativa con las áreas de los convenios Erasmus. Confirma la elegibilidad con el coordinador de movilidad." : "Titulaciones del catálogo académico."}
            </p>
          </div>

          <div>
            <label className="mb-2 block text-sm font-medium">
              Nivel de inglés
            </label>

            <select
              className={estiloSelect}
              value={ingles}
              disabled={cargando}
              onChange={(e) => setIngles(e.target.value)}
            >
              {NIVELES.map((nivel) => (
                <option
                  key={nivel}
                  value={nivel}
                  className={estiloOption}
                >
                  {nivel}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-2 block text-sm font-medium">
              Presupuesto mensual (€)
            </label>

            <input
              type="number"
              min="0"
              step="50"
              disabled={modoPresupuesto === "indiferente"}
              value={presupuesto}
              onChange={(e) =>
                setPresupuesto(
                  Math.max(0, Number(e.target.value) || 0)
                )
              }
              className={estiloSelect}
            />
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <label className="block text-sm font-medium">¿Cómo quieres aplicar el presupuesto?
            <select className={`${estiloSelect} mt-2`} value={modoPresupuesto} onChange={e => setModoPresupuesto(e.target.value)}>
              <option value="flexible">Flexible: favorecer destinos que encajen</option>
              <option value="estricto">Estricto: no superar el límite</option>
              <option value="indiferente">Indiferente: no influye</option>
            </select>
          </label>
        </div>

        <div className="border-t border-zinc-700 pt-6">
          <h3 className="mb-5 text-xl font-semibold">
            2. Tus preferencias
          </h3>

          <div className="grid gap-6 md:grid-cols-2">
            {preferencias.map((preferencia) => (
              <div key={preferencia.nombre}>
                <label className="mb-2 block text-sm font-medium">
                  {preferencia.nombre}
                </label>

                <select
                  className={estiloSelect}
                  value={preferencia.valor}
                  onChange={(e) =>
                    preferencia.cambiar(e.target.value)
                  }
                >
                  {preferencia.opciones.map(([valor, texto]) => (
                    <option
                      key={valor}
                      value={valor}
                      className={estiloOption}
                    >
                      {texto}
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </div>
          <div className="mt-6 grid gap-4 md:grid-cols-3">
            {[{nombre:"Transporte público", detalle:"Satisfacción, acceso, frecuencia y precio percibido", valor:prioridadTransporte, cambiar:setPrioridadTransporte},
              {nombre:"Seguridad", detalle:"Sensación de seguridad nocturna en la ciudad", valor:prioridadSeguridad, cambiar:setPrioridadSeguridad},
              {nombre:"Vivienda", detalle:"Facilidad percibida para encontrar vivienda asequible", valor:prioridadVivienda, cambiar:setPrioridadVivienda}].map(p => (
              <div key={p.nombre} className="min-w-0 space-y-3 rounded-xl border border-zinc-700 p-4">
                <div className="flex items-center justify-between gap-2"><label htmlFor={`prioridad-${p.nombre}`} className="text-sm font-semibold">{p.nombre}</label><span className="text-sm font-bold tabular-nums text-sky-400">{p.valor === 0 ? "Indiferente" : `${p.valor}/5`}</span></div>
                <p className="min-h-[40px] text-xs text-zinc-400">{p.detalle}</p>
                <input id={`prioridad-${p.nombre}`} type="range" min={0} max={5} step={1} value={p.valor} onChange={e=>p.cambiar(Number(e.target.value))} aria-valuetext={p.valor===0?"Indiferente":`${p.valor} de 5`} className="w-full accent-sky-500" />
                <div className="flex justify-between text-xs text-zinc-400"><span>No influye</span><span>Muy importante</span></div>
              </div>))}
          </div>
          <div className="mt-6 rounded-xl border border-zinc-700 p-4">
            <p className="text-sm text-zinc-400">Buscamos un equilibrio entre tus preferencias: todos los criterios activos se valoran según su importancia, sin excluir destinos por no cumplir alguno. El modo del presupuesto sigue siendo independiente.</p>
            <details className="mt-3 text-xs text-zinc-400"><summary className="cursor-pointer font-medium">Cómo se aplican los criterios</summary><p className="mt-2">Clima: diferencia máxima de 5 °C respecto a 7/14/22 °C para frío/templado/cálido. Transporte: media de sus cuatro indicadores ≥ 60 %. Seguridad nocturna y ocio elegido ≥ 60 %. Vivienda asequible ≥ 50 %. Vida Erasmus ≥ 60/100 en las dimensiones elegidas. Son umbrales orientativos del DSS, no normas oficiales. Las escalas de 1 a 5 cambian la importancia, no los umbrales; cero desactiva el criterio. Clima, ocio, vida Erasmus y presupuesto flexible tienen peso 3. Los umbrales son informativos, no filtros de exclusión. Los datos ausentes no acreditan su cumplimiento.</p></details>
          </div>
        </div>

        <button
          type="button"
          onClick={buscarDestinos}
          disabled={!centro || !carrera || cargando || cargandoCarreras || cargandoCentros || guardandoPerfil}
          className="rounded-xl bg-blue-600 px-6 py-3 font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-40"
        >
          {cargando
            ? "Consultando destinos..."
            : "Ver mis alternativas Erasmus"}
        </button>
        {perfil && <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" disabled={!preferenciasModificadas || !centro || !carrera || guardandoPerfil || cargando || cargandoCentros || cargandoCarreras}
              onClick={() => guardarEnPerfil({ accion: "preferencias", filtros: filtrosActuales() }, "Datos y preferencias guardados en Mi Erasmus.")}
              className={`rounded-xl border px-4 py-2 text-sm font-semibold disabled:cursor-default ${preferenciasModificadas ? "border-zinc-600 hover:bg-zinc-800 disabled:opacity-40" : "border-emerald-700 text-emerald-400"}`}>
              {!preferenciasModificadas ? "✓ Preferencias guardadas" : guardandoPerfil ? "Guardando..." : "Guardar mis datos y preferencias"}
            </button>
            {perfil.preferencias && preferenciasModificadas && <button type="button" disabled={cargando || guardandoPerfil}
              onClick={() => { formularioTocado.current = true; aplicarFiltros(perfil.preferencias!); setResultado(null); setFiltrosResultado(null); setFechaComparacion(null); setDestinoElegido(null); setMensajePerfil("Preferencias guardadas recuperadas."); }}
              className="text-sm text-sky-400 underline underline-offset-4 disabled:opacity-40">Descartar cambios</button>}
          </div>
          <p className="text-xs text-zinc-400">{perfil.preferencias ? preferenciasModificadas ? "Tienes cambios sin guardar. Si no los guardas, la próxima visita recuperará tus preferencias anteriores." : "Tus preferencias se recuperarán automáticamente cuando vuelvas a Erasmus." : "Guarda tus preferencias para recuperarlas automáticamente en tus próximas visitas."}</p>
        </div>}
        {mensajePerfil && <p role="status" className="text-sm text-emerald-400">{mensajePerfil}</p>}
        {errorPerfil && <p role="alert" className="text-sm text-amber-400">{errorPerfil}</p>}

        <p className="text-xs text-zinc-500">
          Se filtra por centro, estudios e inglés. El presupuesto estricto también excluye destinos
          que exceden el límite; el flexible favorece destinos que se ajustan al presupuesto.
          Se valoran todas las preferencias activas conjuntamente. «Indiferente» y las prioridades de valor cero no influyen.
        </p>
        </fieldset>
      </section>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-500 p-4 text-red-500"
        >
          {error}
        </div>
      )}

      {resultado && (
        <section className="space-y-8">
          <div>
            <h2 className="text-2xl font-semibold">
              3. Tus alternativas Erasmus
            </h2>

            <p className="mt-2 text-sm text-zinc-500">
              Se han encontrado {resultado.total_compatibles}{" "}
              alternativas relacionadas con {resultado.carrera ?? "tus estudios"},
              tu centro y tu nivel de inglés.
            </p>
            {resultado.modo_presupuesto === "estricto" && <p className="mt-2 text-sm text-zinc-400">{resultado.total_tras_presupuesto} destinos tras aplicar el límite de {resultado.presupuesto} €/mes (sin estimación también se excluye).</p>}
            {typeof resultado.total_que_cumplen_preferencias === "number" && <p className="mt-2 text-sm text-zinc-400">{resultado.total_que_cumplen_preferencias} de {resultado.total_tras_presupuesto} destinos cumplen todos los umbrales de tus preferencias activas (sin contar el presupuesto flexible). {resultado.modo_preferencias === "estricto" && fechaComparacion ? "Comparación histórica guardada con el modo anterior." : "Se busca un equilibrio entre tus preferencias."}</p>}
            <p className="mt-3 text-xs text-zinc-400">
              Demostración académica: {resultado.convenios_simulados ? "los convenios de este origen son ficticios; " : "convenios originales de UNIZAR (correspondencia académica orientativa); "}se combinan indicadores originales y sintéticos. Los costes de alojamiento y manutención son estimaciones ficticias, no precios de mercado.
            </p>

            <p className="mt-1 text-sm text-zinc-500">
              Estas alternativas no están clasificadas de mejor
              a peor. Compara sus características y elige la que
              consideres más adecuada.
            </p>
            {resultado.aviso && (
              <p className="mt-3 rounded-xl border border-amber-700 p-3 text-sm text-amber-400">
                {resultado.aviso}
              </p>
            )}
          </div>

          {destinos.length === 0 ? (
            <div className="rounded-xl border border-zinc-700 p-6">
              No se han encontrado destinos compatibles.
              {" Revisa el presupuesto, el idioma o el área académica seleccionada."}
            </div>
          ) : (
            <>
              {(perfil || resultado.accesoCompleto) && <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <p className="text-zinc-400">Pulsa la estrella de cada universidad para guardarla en tus favoritos.</p>
                <Link href="/erasmus/perfil" className="font-semibold text-amber-400 hover:underline">Ver mis favoritos{perfil ? ` (${perfil.favoritos.length})` : ""}</Link>
              </div>}
              {mensajePerfil && <p role="status" className="text-sm text-emerald-400">{mensajePerfil}</p>}
              {errorPerfil && <p role="alert" className="text-sm text-amber-400">{errorPerfil}</p>}
              <div className="grid gap-5 md:grid-cols-3">
                {destinos.map((destino, indice) => {
                  const clave =
                    `${destino.universidad}|${destino.pais}`;

                  const seleccionado =
                    destinoElegido === clave;
                  const favorito = perfil?.favoritos.some(f => claveFavorito(f) === claveFavorito(destino)) ?? false;

                  return (
                    <article
                      key={clave}
                      className={`flex flex-col rounded-2xl border p-6 shadow-sm transition ${seleccionado
                        ? "border-blue-500 ring-2 ring-blue-500"
                        : "border-zinc-700"
                        }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span aria-hidden="true" className="h-1 w-12 rounded-full" style={{backgroundColor: colorAlternativa(indice)}} />
                        {perfil || resultado.accesoCompleto ? (
                          <button type="button" aria-pressed={favorito} title={favorito ? "Quitar de mis favoritos" : "Guardar en mis favoritos"}
                            disabled={guardandoPerfil} onClick={() => guardarEnPerfil({ accion: "favorito", destino: { universidad: destino.universidad, pais: destino.pais, ciudad: destino.ciudad }, guardar: !favorito }, favorito ? "Destino retirado de favoritos." : "Destino guardado en favoritos.")}
                            className={`inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-semibold text-amber-400 transition hover:bg-amber-500/15 disabled:opacity-40 ${favorito ? "border-amber-400 bg-amber-500/10" : "border-amber-500/50"}`}>
                            <svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill={favorito ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round"><path d="m12 2 3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2Z"/></svg>
                            {favorito ? "Favorito guardado" : "Guardar favorito"}
                          </button>
                        ) : <Link href="/login" className="inline-flex items-center gap-1 rounded-lg border border-zinc-600 px-3 py-2 text-xs text-zinc-400 hover:text-amber-400" title="Inicia sesión para guardar destinos"><span aria-hidden="true" className="text-lg">☆</span> Inicia sesión para guardar</Link>}
                      </div>
                      <p className="mt-2 text-sm text-zinc-500">
                        {destino.ciudad ? `${destino.ciudad} · ` : ""}{destino.pais}
                      </p>

                      <h3 className="mt-2 text-xl font-bold">
                        {destino.universidad}
                      </h3>

                      <dl className="mt-5 space-y-3 text-sm">
                        <div className="flex justify-between gap-3">
                          <dt className="text-zinc-400">Inglés requerido</dt>
                          <dd className="font-semibold">{destino.nivelRequerido}</dd>
                        </div>
                        <div className="flex justify-between gap-3">
                          <dt className="text-zinc-400">Plazas ofertadas</dt>
                          <dd className="font-semibold tabular-nums">{destino.plazasNumericas ?? "Sin dato"}</dd>
                        </div>
                        <div className="flex justify-between gap-3">
                          <dt className="text-zinc-400">Coste mensual estimado</dt>
                          <dd className="text-right font-semibold tabular-nums">{destino.costeMensualEur !== null ? `${destino.costeMensualEur.toLocaleString("es-ES")} €` : "Sin dato"}</dd>
                        </div>
                      </dl>

                      <button
                        type="button"
                        onClick={() =>
                          setDestinoElegido(clave)
                        }
                        className={`mt-auto w-full rounded-xl px-4 py-3 pt-3 font-semibold transition ${seleccionado
                          ? "bg-emerald-600 text-white"
                          : "bg-zinc-800 text-white hover:bg-zinc-700"
                          }`}
                        style={{ marginTop: "2rem" }}
                      >
                        {seleccionado
                          ? "✓ Alternativa seleccionada"
                          : "Elegir este destino"}
                      </button>
                    </article>
                  );
                })}
              </div>

              {destinosCompletos && <PlazasErasmus destinos={destinosCompletos} />}
              <MapaEuropaErasmus destinos={destinos} />

              {perfil && resultado.accesoCompleto && filtrosResultado && <div className="space-y-3 rounded-xl border border-zinc-700 p-5">
                <h3 className="font-semibold">Guarda tu comparación Erasmus</h3>
                <p className="text-sm text-zinc-400">Conserva las alternativas y sus datos en tu perfil. Se guardarán los criterios usados en esta búsqueda; no los cambios del formulario que aún no hayas aplicado.</p>
                {fechaComparacion && <p className="text-sm text-emerald-400">Comparación guardada: {new Date(fechaComparacion).toLocaleString("es-ES")}</p>}
                <div className="flex flex-wrap gap-3">
                  <button type="button" disabled={guardandoPerfil || cargando} onClick={() => guardarEnPerfil({ accion: "comparacion", filtros: filtrosResultado }, "Comparación guardada en Mi Erasmus.")}
                    className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-40">{guardandoPerfil ? "Guardando..." : "Guardar comparación"}</button>
                  <Link href="/erasmus/perfil" className="rounded-xl border border-zinc-600 px-4 py-2 text-sm font-semibold hover:bg-zinc-800">Ver Mi Erasmus</Link>
                </div>
                {mensajePerfil && <p role="status" className="text-sm text-emerald-400">{mensajePerfil}</p>}
                {errorPerfil && <p role="alert" className="text-sm text-amber-400">{errorPerfil}</p>}
              </div>}

              {destinoElegido && (
                <div className="rounded-xl border border-emerald-700 p-5">
                  <h3 className="font-semibold text-emerald-500">
                    Has seleccionado{" "}
                    {
                      destinos.find(
                        (d) =>
                          `${d.universidad}|${d.pais}` ===
                          destinoElegido
                      )?.universidad
                    }
                  </h3>

                  <p className="mt-2 text-sm text-zinc-500">
                    Tu elección es provisional. Puedes cambiarla
                    después de comparar las alternativas.
                  </p>
                </div>
              )}

              {destinosCompletos ? <>
              <div className="space-y-3">
                <h2 className="text-2xl font-semibold">4. Comparación visual</h2>
                <p className="text-sm text-zinc-400">Los nombres y colores identifican los mismos destinos en todas las gráficas, sin establecer un ranking.</p>
              </div>
              <ClimaErasmus destinos={destinosCompletos} />
              <CosteErasmusChart destinos={destinosCompletos} presupuesto={resultado.presupuesto} modo={resultado.modo_presupuesto} />
              <RadaresErasmus destinos={destinosCompletos} />
              <ViviendaErasmus destinos={destinosCompletos} />
              <VidaErasmusChart destinos={destinosCompletos} />
              <SeguridadErasmus destinos={destinosCompletos} />
              </> : (
                <section className="space-y-5 rounded-2xl border border-sky-500/40 bg-zinc-900/50 p-6 text-center sm:p-8" aria-labelledby="erasmus-acceso">
                  <div aria-hidden="true" className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-sky-500/40 bg-sky-500/10 text-sky-300">
                    <svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3"/></svg>
                  </div>
                  <h2 id="erasmus-acceso" className="text-2xl font-semibold">Descubre todo sobre tus destinos Erasmus</h2>
                  <p className="mx-auto max-w-2xl text-sm leading-relaxed text-zinc-300">¿Quieres más información? Crea una cuenta o inicia sesión para acceder a la comparación completa de tus alternativas: gastos mensuales, clima, transporte, vivienda, vida Erasmus y análisis del entorno universitario. También podrás guardar tus preferencias, comparaciones y destinos favoritos.</p>
                  <div className="flex flex-wrap justify-center gap-3">
                    <Link href="/registro" className="rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-blue-700">Crear cuenta</Link>
                    <Link href="/login" className="rounded-xl border border-zinc-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-zinc-800">Iniciar sesión</Link>
                  </div>
                  <p className="text-xs text-zinc-400">Una vez dentro, vuelve a Erasmus y genera tus alternativas para acceder a todos los datos.</p>
                </section>
              )}
            </>
          )}
        </section>
      )}

      <p className="text-xs text-zinc-500">
        Sistema de apoyo a la decisión. La decisión final corresponde al estudiante.
      </p>
    </main>
  );
}
