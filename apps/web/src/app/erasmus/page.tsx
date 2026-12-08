
"use client";

import { useEffect, useState } from "react";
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

type Resultado = {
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
  recomendaciones: Destino[];
};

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
  const [modoPreferencias, setModoPreferencias] = useState("estricto");
  const [vidaErasmus, setVidaErasmus] = useState("indiferente");

  const [resultado, setResultado] = useState<Resultado | null>(null);
  const [destinoElegido, setDestinoElegido] = useState<string | null>(null);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState("");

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
    setCentro("");
    setCarreras([]);
    setCarrera("");
    setCargandoCentros(true);
    const controller = new AbortController();
    const params = new URLSearchParams({ universidad });
    fetch(`/api/erasmus?${params}`, { signal: controller.signal })
      .then(async respuesta => {
        if (!respuesta.ok) throw new Error("No se pudieron cargar los centros");
        return respuesta.json();
      })
      .then((datos: { centros?: string[] }) => {
        if (!controller.signal.aborted) setCentros(datos.centros ?? []);
      })
      .catch(() => {
        if (!controller.signal.aborted) setError("No se pudieron cargar los centros de esta universidad.");
      })
      .finally(() => { if (!controller.signal.aborted) setCargandoCentros(false); });
    return () => controller.abort();
  }, [universidad]);

  useEffect(() => {
    setCarreras([]);
    setCarrera("");
    if (!centro) { setCargandoCarreras(false); return; }

    const controller = new AbortController();
    setCargandoCarreras(true);
    const parametros = new URLSearchParams({ universidad, centro, modo: "carreras" });

    fetch(`/api/erasmus?${parametros}`, { signal: controller.signal })
      .then(async (respuesta) => {
        if (!respuesta.ok) throw new Error("No se pudieron consultar las carreras");
        return respuesta.json();
      })
      .then((datos: { carreras?: OpcionCarrera[] }) => {
        if (!controller.signal.aborted) setCarreras(datos.carreras ?? []);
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

    setCargando(true);
    setError("");
    setResultado(null);
    setDestinoElegido(null);

    try {
      const parametros = new URLSearchParams({
        universidad,
        centro,
        carrera,
        presupuesto: String(presupuesto),
        modoPresupuesto,
        ingles,
        clima,
        ocioCultura,
        vidaErasmus,
        prioridadTransporte: String(prioridadTransporte),
        prioridadSeguridad: String(prioridadSeguridad),
        prioridadVivienda: String(prioridadVivienda),
        modoPreferencias,
      });

      const respuesta = await fetch(`/api/erasmus?${parametros}`);

      const datos = await respuesta.json() as Resultado & { error?: string };
      if (!respuesta.ok) throw new Error(datos.error ?? "Error consultando los destinos");

      // Orden alfabético: no mostramos puestos ni rankings.
      const alternativas = [...(datos.recomendaciones ?? [])].sort(
        (a, b) =>
          a.universidad.localeCompare(b.universidad, "es")
      );

      setResultado({
        ...datos,
        recomendaciones: alternativas,
      });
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

  const destinos = resultado?.recomendaciones ?? [];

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
      </header>

      <section className="space-y-6 rounded-2xl border border-zinc-700 p-6">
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
            <label className="block text-sm font-semibold" htmlFor="modo-preferencias">¿Cómo quieres aplicar tus preferencias?</label>
            <select id="modo-preferencias" className={`${estiloSelect} mt-2`} value={modoPreferencias} onChange={e=>setModoPreferencias(e.target.value)}>
              <option value="estricto">Exigir todas las preferencias seleccionadas</option>
              <option value="flexible">Buscar el mejor equilibrio entre ellas</option>
            </select>
            <p className="mt-2 text-xs text-zinc-400">{modoPreferencias === "estricto" ? "Solo se muestran destinos que cumplen todos los umbrales de las preferencias activas. Pueden aparecer menos de tres." : "Se tienen en cuenta todos los criterios activos, aunque un destino no cumpla alguno."} El modo del presupuesto sigue siendo independiente.</p>
            <details className="mt-3 text-xs text-zinc-400"><summary className="cursor-pointer font-medium">Cómo se aplican los criterios</summary><p className="mt-2">Clima: diferencia máxima de 5 °C respecto a 7/14/22 °C para frío/templado/cálido. Transporte: media de sus cuatro indicadores ≥ 60 %. Seguridad nocturna y ocio elegido ≥ 60 %. Vivienda asequible ≥ 50 %. Vida Erasmus ≥ 60/100 en las dimensiones elegidas. Son umbrales orientativos del DSS, no normas oficiales. Las escalas de 1 a 5 cambian la importancia, no los umbrales; cero desactiva el criterio. Clima, ocio, vida Erasmus y presupuesto flexible tienen peso 3. Los datos ausentes no acreditan el cumplimiento estricto.</p></details>
          </div>
        </div>

        <button
          type="button"
          onClick={buscarDestinos}
          disabled={!centro || !carrera || cargando || cargandoCarreras || cargandoCentros}
          className="rounded-xl bg-blue-600 px-6 py-3 font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-40"
        >
          {cargando
            ? "Consultando destinos..."
            : "Ver mis alternativas Erasmus"}
        </button>

        <p className="text-xs text-zinc-500">
          Se filtra por centro, estudios e inglés. El presupuesto estricto también excluye destinos
          que exceden el límite; el flexible favorece destinos que se ajustan al presupuesto.
          Se valoran todas las preferencias activas conjuntamente. «Indiferente» y las prioridades de valor cero no influyen.
        </p>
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
            {typeof resultado.total_que_cumplen_preferencias === "number" && <p className="mt-2 text-sm text-zinc-400">{resultado.total_que_cumplen_preferencias} de {resultado.total_tras_presupuesto} destinos cumplen todos los umbrales de tus preferencias activas (sin contar el presupuesto flexible). {resultado.modo_preferencias === "estricto" ? "Búsqueda estricta." : "Búsqueda flexible: se permiten concesiones."}</p>}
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
              {resultado.modo_preferencias === "estricto" ? "Revisa los criterios activos o elige la búsqueda flexible." : "Revisa el presupuesto, el idioma o el área académica seleccionada."}
            </div>
          ) : (
            <>
              <div className="grid gap-5 md:grid-cols-3">
                {destinos.map((destino, indice) => {
                  const clave =
                    `${destino.universidad}|${destino.pais}`;

                  const seleccionado =
                    destinoElegido === clave;

                  return (
                    <article
                      key={clave}
                      className={`flex flex-col rounded-2xl border p-6 shadow-sm transition ${seleccionado
                        ? "border-blue-500 ring-2 ring-blue-500"
                        : "border-zinc-700"
                        }`}
                    >
                      <span aria-hidden="true" className="h-1 w-12 rounded-full" style={{backgroundColor: colorAlternativa(indice)}} />
                      <p className="mt-2 text-sm text-zinc-500">
                        {destino.pais}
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

              <PlazasErasmus destinos={destinos} />
              <MapaEuropaErasmus destinos={destinos} />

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

              <div className="space-y-3">
                <h2 className="text-2xl font-semibold">4. Comparación visual</h2>
                <p className="text-sm text-zinc-400">Los nombres y colores identifican los mismos destinos en todas las gráficas, sin establecer un ranking.</p>
              </div>
              <ClimaErasmus destinos={destinos} />
              <CosteErasmusChart destinos={destinos} presupuesto={resultado.presupuesto} modo={resultado.modo_presupuesto} />
              <RadaresErasmus destinos={destinos} />
              <ViviendaErasmus destinos={destinos} />
              <VidaErasmusChart destinos={destinos} />
              <SeguridadErasmus destinos={destinos} />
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
