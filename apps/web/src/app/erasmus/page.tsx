
"use client";

import { useEffect, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import TransporteChart, {
  type DatosTransporte,
} from "./TransporteChart";
import ViviendaChart, { type DatosVivienda } from "./ViviendaChart";
import OcioCulturaChart, { type DatosOcioCultura } from "./OcioCulturaChart";
import SeguridadConvivenciaChart, {
  type DatosSeguridadConvivencia,
} from "./SeguridadChart";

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
  ajusteOcioCultura: string;
  ajusteSeguridadConvivencia: string;
  ajusteClima: string;
  ajusteTransporte: string;
};


type Resultado = {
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
  const [centros, setCentros] = useState<string[]>([]);
  const [centro, setCentro] = useState("");
  const [ingles, setIngles] = useState("B2");
  const [presupuesto, setPresupuesto] = useState(600);

  const [clima, setClima] = useState("indiferente");
  const [ocioCultura, setOcioCultura] = useState("indiferente");
  const [seguridadConvivencia, setSeguridadConvivencia] = useState("indiferente");
  const [transporte, setTransporte] = useState("indiferente");
  const [vivienda, setVivienda] = useState("indiferente");

  const [resultado, setResultado] = useState<Resultado | null>(null);
  const [destinoElegido, setDestinoElegido] = useState<string | null>(null);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    async function cargarCentros() {
      try {
        const respuesta = await fetch("/api/erasmus");

        if (!respuesta.ok) {
          throw new Error("No se pudieron cargar los centros");
        }

        const datos = await respuesta.json();
        setCentros(datos.centros ?? []);
      } catch {
        setError("No se pudieron cargar los centros de UNIZAR.");
      }
    }

    cargarCentros();
  }, []);

  async function buscarDestinos() {
    if (!centro) return;

    setCargando(true);
    setError("");
    setResultado(null);
    setDestinoElegido(null);

    try {
      const parametros = new URLSearchParams({
        centro,
        ingles,
        clima,
        transporte,
        ocioCultura,
        seguridadConvivencia,
      });

      const respuesta = await fetch(`/api/erasmus?${parametros}`);

      if (!respuesta.ok) {
        throw new Error("Error consultando los destinos");
      }

      const datos: Resultado = await respuesta.json();

      // Orden alfabético: no mostramos puestos ni rankings.
      const alternativas = [...(datos.recomendaciones ?? [])].sort(
        (a, b) =>
          a.universidad.localeCompare(b.universidad, "es")
      );

      setResultado({
        ...datos,
        recomendaciones: alternativas,
      });
    } catch {
      setError("No se pudieron obtener los destinos Erasmus.");
    } finally {
      setCargando(false);
    }
  }

  const preferencias = [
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
    {
      nombre: "Seguridad y convivencia",
      valor: seguridadConvivencia,
      cambiar: setSeguridadConvivencia,
      opciones: [
        ["indiferente", "Indiferente"],
        ["seguridadCiudad", "Priorizar seguridad nocturna en la ciudad"],
        ["seguridadBarrio", "Priorizar seguridad nocturna en el barrio"],
        ["confianzaVecinal", "Priorizar confianza entre vecinos"],
        ["confianzaCiudad", "Priorizar confianza entre habitantes"],
        ["acogidaInmigrantes", "Priorizar percepción de acogida a inmigrantes"],
      ],
    },
    {
      nombre: "Transporte público",
      valor: transporte,
      cambiar: setTransporte,
      opciones: [
        ["indiferente", "Indiferente"],
        ["bueno", "Buen transporte"],
        ["excelente", "Transporte excelente"],
      ],
    },
    {
      nombre: "Vivienda",
      valor: vivienda,
      cambiar: setVivienda,
      opciones: [
        ["indiferente", "Indiferente"],
        ["economica", "Alquiler económico"],
        ["facil_de_encontrar", "Facilidad para encontrar vivienda"],
      ],
    },
  ];

  const destinos = resultado?.recomendaciones ?? [];

  const datosGrafico = destinos.map((destino) => ({
    universidad: destino.universidad,
    plazas: destino.plazasNumericas,
  }));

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
            Introduce tus datos para consultar los convenios
            reales de la Universidad de Zaragoza.
          </p>
        </div>

        <div className="grid gap-6 md:grid-cols-2">
          <div>
            <label className="mb-2 block text-sm font-medium">
              Universidad de origen
            </label>

            <select className={estiloSelect} value="unizar" disabled>
              <option value="unizar" className={estiloOption}>
                Universidad de Zaragoza
              </option>
            </select>
          </div>

          <div>
            <label className="mb-2 block text-sm font-medium">
              Centro o facultad
            </label>

            <select
              className={estiloSelect}
              value={centro}
              onChange={(e) => {
                setCentro(e.target.value);
                setResultado(null);
                setDestinoElegido(null);
              }}
            >
              <option value="" className={estiloOption}>
                Selecciona tu centro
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
              Nivel de inglés
            </label>

            <select
              className={estiloSelect}
              value={ingles}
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
        </div>

        <button
          type="button"
          onClick={buscarDestinos}
          disabled={!centro || cargando}
          className="rounded-xl bg-blue-600 px-6 py-3 font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-40"
        >
          {cargando
            ? "Consultando destinos..."
            : "Ver mis tres alternativas Erasmus"}
        </button>

        <p className="text-xs text-zinc-500">
          Primera versión conectada a convenios reales de UNIZAR.
          El clima, transporte, ocio y cultura y seguridad y convivencia
          influyen en la selección.
          Indiferente significa que ese aspecto no influye. En ocio y cultura
          se priorizan destinos con al menos un 50 % de satisfacción positiva
          en el indicador elegido; es un umbral orientativo del DSS.
          Para seguridad y convivencia se usa un umbral orientativo del 60 %
          de respuestas favorables en la dimensión elegida.
          Vivienda y presupuesto todavía no determinan las alternativas.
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
              universidades compatibles con tu centro y
              nivel de inglés.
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
              Prueba otro nivel de idioma o centro.
            </div>
          ) : (
            <>
              <div className="grid gap-5 md:grid-cols-3">
                {destinos.map((destino) => {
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
                      <p className="text-sm text-zinc-500">
                        {destino.pais}
                      </p>

                      <h3 className="mt-2 text-xl font-bold">
                        {destino.universidad}
                      </h3>

                      <dl className="mt-6 space-y-4 text-sm">
                        <div className="flex justify-between gap-3">
                          <dt>Idioma del convenio</dt>
                          <dd className="text-right font-semibold">
                            {destino.idioma ?? "No indicado"}
                          </dd>
                        </div>

                        <div className="flex justify-between gap-3">
                          <dt>Nivel de inglés requerido</dt>
                          <dd className="font-semibold">
                            {destino.nivelRequerido}
                          </dd>
                        </div>

                        <div className="flex justify-between gap-3">
                          <dt>Plazas ofertadas</dt>
                          <dd className="font-semibold">
                            {destino.plazasNumericas}
                          </dd>
                        </div>
                        <div className="flex justify-between gap-3">
                          <dt>Preferencia de clima</dt>
                          <dd className="font-semibold">{destino.ajusteClima}</dd>
                        </div>
                        <div className="flex justify-between gap-3">
                          <dt>Preferencia de transporte</dt>
                          <dd className="font-semibold">{destino.ajusteTransporte}</dd>
                        </div>
                        <div className="flex justify-between gap-3">
                          <dt>Preferencia de ocio y cultura</dt>
                          <dd className="font-semibold">{destino.ajusteOcioCultura}</dd>
                        </div>
                        <div className="flex justify-between gap-3">
                          <dt>Preferencia de seguridad y convivencia</dt>
                          <dd className="font-semibold">{destino.ajusteSeguridadConvivencia}</dd>
                        </div>
                        <div className="flex justify-between gap-3">
                          <dt>Ciudad</dt>
                          <dd className="text-right font-semibold">
                            {destino.ciudad ?? "Sin verificar"}
                          </dd>
                        </div>

                        <div className="flex justify-between gap-3">
                          <dt>Temperatura media</dt>
                          <dd className="font-semibold">
                            {destino.temperaturaMediaC !== null
                              ? `${destino.temperaturaMediaC} °C`
                              : "Sin dato"}
                          </dd>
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

              <div className="space-y-5 rounded-2xl border border-zinc-700 p-6">
                <h2 className="text-2xl font-semibold">
                  4. Comparación visual
                </h2>

                <h3 className="text-lg font-medium">
                  Plazas Erasmus ofertadas
                </h3>

                <p className="text-sm text-zinc-500">
                  Este gráfico muestra cuántas plazas figuran en
                  los convenios. Una mayor cantidad de plazas
                  no significa que una universidad sea mejor,
                  ni garantiza que estén disponibles.
                </p>

                <div className="h-80 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={datosGrafico}
                      layout="vertical"
                      margin={{
                        top: 5,
                        right: 25,
                        left: 20,
                        bottom: 5,
                      }}
                    >
                      <CartesianGrid strokeDasharray="3 3" />

                      <XAxis
                        type="number"
                        allowDecimals={false}
                      />

                      <YAxis
                        type="category"
                        dataKey="universidad"
                        width={180}
                        tick={{ fontSize: 11 }}
                      />

                      <Tooltip />

                      <Bar
                        dataKey="plazas"
                        name="Plazas ofertadas"
                        fill="#3b82f6"
                        radius={[0, 6, 6, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="space-y-5 rounded-2xl border border-zinc-700 p-6">
                <h3 className="text-xl font-semibold">
                  Comparación del clima
                </h3>

                <p className="text-sm text-zinc-500">
                  Temperatura media anual de las ciudades identificadas.
                  Los destinos sin correspondencia climática disponible
                  no aparecen en este gráfico.
                </p>

                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={destinos
                        .filter((d) => d.temperaturaMediaC !== null)
                        .map((d) => ({
                          universidad: d.universidad,
                          temperatura: d.temperaturaMediaC,
                        }))}
                      layout="vertical"
                      margin={{ left: 20, right: 25 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis type="number" unit=" °C" />
                      <YAxis
                        type="category"
                        dataKey="universidad"
                        width={180}
                        tick={{ fontSize: 11 }}
                      />
                      <Tooltip />
                      <Bar
                        dataKey="temperatura"
                        name="Temperatura media"
                        fill="#f59e0b"
                        radius={[0, 6, 6, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
              <TransporteChart destinos={destinos} />
              <ViviendaChart destinos={destinos} />
              <OcioCulturaChart destinos={destinos} />
              <SeguridadConvivenciaChart destinos={destinos} />
            </>
          )}
        </section>
      )}

      <p className="text-xs text-zinc-500">
        Sistema de apoyo a la decisión. Los destinos proceden
        de convenios Erasmus de UNIZAR; la selección final
        corresponde al estudiante.
      </p>
    </main>
  );
}
