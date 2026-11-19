"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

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

type Destino = {
  universidad: string;
  pais: string;
  seguridadConvivencia: DatosSeguridadConvivencia | null;
};

const colores = ["#38bdf8", "#a78bfa", "#f59e0b"];
const dimensiones = [
  { clave: "seguridadCiudad", etiqueta: "Seguridad nocturna · ciudad" },
  { clave: "seguridadBarrio", etiqueta: "Seguridad nocturna · barrio" },
  { clave: "confianzaVecinal", etiqueta: "Confianza en vecinos" },
  { clave: "confianzaCiudad", etiqueta: "Confianza en habitantes" },
  { clave: "acogidaInmigrantes", etiqueta: "Ciudad acogedora¹" },
] as const;

export default function SeguridadConvivenciaChart({ destinos }: { destinos: Destino[] }) {
  const disponibles = destinos.some((destino) =>
    destino.seguridadConvivencia &&
    dimensiones.some((dimension) =>
      destino.seguridadConvivencia?.[dimension.clave] !== null
    )
  );

  const datosGrafico = dimensiones.map((dimension) => ({
    categoria: dimension.etiqueta,
    ...Object.fromEntries(
      destinos.map((destino, indice) => [
        `destino${indice}`,
        destino.seguridadConvivencia?.[dimension.clave] ?? null,
      ])
    ),
  }));

  return (
    <section className="space-y-6 rounded-2xl border border-zinc-700 p-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-widest text-sky-400">
          Seguridad y convivencia
        </p>
        <h3 className="mt-2 text-xl font-semibold">
          Compara cómo se perciben la seguridad y la convivencia
        </h3>
        <p className="mt-2 text-sm text-zinc-500">
          Porcentajes de respuestas favorables en la encuesta urbana de Eurostat.
          Son percepciones de residentes, no estadísticas de delitos ni una
          medición directa de la experiencia Erasmus.
        </p>
      </div>

      {!disponibles ? (
        <p className="rounded-lg border border-dashed border-zinc-700 p-5 text-sm text-zinc-400">
          No hay indicadores de seguridad y convivencia vinculados a estas
          alternativas. Los datos desconocidos no se convierten en ceros.
        </p>
      ) : (
        <>
          <div className="grid gap-2 md:grid-cols-3">
            {destinos.map((destino, indice) => (
              <div
                key={`${destino.universidad}|${destino.pais}`}
                className="flex items-start gap-2 rounded-xl border border-zinc-700 p-3"
              >
                <span
                  className="mt-1 h-3 w-3 shrink-0 rounded-full"
                  style={{ backgroundColor: colores[indice % colores.length] }}
                />
                <div className="min-w-0">
                  <p className="text-sm font-medium">{destino.universidad}</p>
                  <p className="text-xs text-zinc-500">
                    {destino.seguridadConvivencia
                      ? `${destino.seguridadConvivencia.ciudad} · Encuesta ${destino.seguridadConvivencia.anio}`
                      : "Sin datos de la ciudad"}
                  </p>
                </div>
              </div>
            ))}
          </div>

          <div className="h-[490px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={datosGrafico}
                layout="vertical"
                barCategoryGap="22%"
                margin={{ top: 10, right: 22, left: 4, bottom: 5 }}
              >
                <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                <XAxis type="number" domain={[0, 100]} unit="%" />
                <YAxis type="category" dataKey="categoria" width={190}
                  tick={{ fontSize: 11 }} />
                <Tooltip
                  formatter={(valor, nombre) => [
                    typeof valor === "number"
                      ? `${valor.toLocaleString("es-ES")} %`
                      : "Sin dato",
                    nombre,
                  ]}
                />
                {destinos.map((destino, indice) => (
                  <Bar
                    key={`${destino.universidad}|${destino.pais}`}
                    dataKey={`destino${indice}`}
                    name={destino.universidad}
                    fill={colores[indice % colores.length]}
                    radius={[0, 5, 5, 0]}
                    maxBarSize={21}
                  />
                ))}
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="grid gap-3 md:grid-cols-3">
            {destinos.map((destino, indice) => (
              <div
                key={`${destino.universidad}|${destino.pais}`}
                className="space-y-3 rounded-xl border border-zinc-700 p-4"
              >
                <h4
                  className="text-sm font-semibold"
                  style={{ color: colores[indice % colores.length] }}
                >
                  {destino.universidad}
                </h4>
                {dimensiones.map((dimension) => (
                  <div key={dimension.clave} className="flex justify-between gap-3 text-sm">
                    <span className="text-zinc-400">{dimension.etiqueta}</span>
                    <strong>
                      {destino.seguridadConvivencia?.[dimension.clave] == null
                        ? "Sin dato"
                        : `${destino.seguridadConvivencia[dimension.clave]?.toLocaleString("es-ES")} %`}
                    </strong>
                  </div>
                ))}
              </div>
            ))}
          </div>
          <p className="text-xs text-zinc-500">
            ¹ «Ciudad acogedora» representa el porcentaje de encuestados que
            consideran que la ciudad es un buen lugar para vivir para
            inmigrantes de otros países. No mide directamente su experiencia.
            En las otras dimensiones se suman «muy de acuerdo» y «algo de acuerdo».
            Si los años difieren entre ciudades, se indican arriba.
          </p>
        </>
      )}
    </section>
  );
}
