"use client";

import { fuenteIndicadores } from "./FuenteIndicadores";

import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

export type DatosOcioCultura = {
  codigoCiudad: string | null;
  ciudad: string | null;
  anio: number | null;
  simulados?: string[];
  cultura: number | null;
  deporte: number | null;
  zonasVerdes: number | null;
  espaciosPublicos: number | null;
};

type DestinoConOcio = {
  universidad: string;
  pais: string;
  ocioCultura: DatosOcioCultura | null;
};

const colores = ["#38bdf8", "#a78bfa", "#f59e0b"];
const dimensiones = [
  { clave: "cultura", etiqueta: "Cultura" },
  { clave: "deporte", etiqueta: "Deportes" },
  { clave: "zonasVerdes", etiqueta: "Zonas verdes" },
  { clave: "espaciosPublicos", etiqueta: "Espacios públicos" },
] as const;

export default function OcioCulturaChart({
  destinos,
}: {
  destinos: DestinoConOcio[];
}) {
  const disponibles = destinos.some((d) =>
    d.ocioCultura && dimensiones.some((dim) =>
      d.ocioCultura?.[dim.clave] !== null
    )
  );

  // Cada categoría tiene hasta tres barras, una por destino. No hay ranking.
  const datosGrafico = dimensiones.map((dimension) => ({
    categoria: dimension.etiqueta,
    ...Object.fromEntries(
      destinos.map((destino, indice) => [
        `destino${indice}`,
        destino.ocioCultura?.[dimension.clave] ?? null,
      ])
    ),
  }));

  return (
    <section className="space-y-6 rounded-2xl border border-zinc-700 p-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-widest text-amber-400">
          Ocio y cultura
        </p>
        <h3 className="mt-2 text-xl font-semibold">
          Compara la oferta cultural y los espacios de ocio
        </h3>
        <p className="mt-2 text-sm text-zinc-500">
          Porcentaje de residentes satisfechos o bastante satisfechos con
          equipamientos culturales, deportivos, zonas verdes y espacios públicos.
          Datos de Eurostat cuando están disponibles, y porcentajes ficticios identificados en cada alternativa. No mide fiesta ni ambiente Erasmus.
        </p>
      </div>

      {!disponibles ? (
        <p className="rounded-lg border border-dashed border-zinc-700 p-5 text-sm text-zinc-400">
          No hay datos de ocio y cultura vinculados a estas alternativas.
          Los valores desconocidos no se sustituyen por ceros.
        </p>
      ) : (
        <>
          <div className="grid gap-2 md:grid-cols-3">
            {destinos.map((destino, i) => (
              <div key={`${destino.universidad}|${destino.pais}`}
                className="flex items-start gap-2 rounded-xl border border-zinc-700 p-3">
                <span className="mt-1 h-3 w-3 shrink-0 rounded-full"
                  style={{ backgroundColor: colores[i % colores.length] }} />
                <div className="min-w-0">
                  <p className="text-sm font-medium">{destino.universidad}</p>
                  <p className="text-xs text-zinc-500">
                    {fuenteIndicadores(destino.ocioCultura)}
                  </p>
                </div>
              </div>
            ))}
          </div>

          <div className="h-[390px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={datosGrafico}
                layout="vertical"
                barCategoryGap="22%"
                margin={{ top: 10, right: 25, left: 10, bottom: 10 }}
              >
                <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                <XAxis type="number" domain={[0, 100]} unit="%" />
                <YAxis type="category" dataKey="categoria" width={115}
                  tick={{ fontSize: 12 }} />
                <Tooltip
                  formatter={(valor, nombre) => [
                    typeof valor === "number"
                      ? `${valor.toLocaleString("es-ES")} %`
                      : "Sin dato",
                    nombre,
                  ]}
                />
                {destinos.map((destino, i) => (
                  <Bar
                    key={`${destino.universidad}|${destino.pais}`}
                    dataKey={`destino${i}`}
                    name={destino.universidad}
                    fill={colores[i % colores.length]}
                    radius={[0, 5, 5, 0]}
                    maxBarSize={21}
                  />
                ))}
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="grid gap-3 md:grid-cols-3">
            {destinos.map((destino, i) => (
              <div key={`${destino.universidad}|${destino.pais}`}
                className="space-y-3 rounded-xl border border-zinc-700 p-4">
                <h4 className="text-sm font-semibold" style={{ color: colores[i % colores.length] }}>
                  {destino.universidad}
                </h4>
                {dimensiones.map((dim) => (
                  <div key={dim.clave} className="flex justify-between gap-3 text-sm">
                    <span className="text-zinc-400">{dim.etiqueta}</span>
                    <strong>
                      {destino.ocioCultura?.[dim.clave] == null
                        ? "Sin dato"
                        : `${destino.ocioCultura[dim.clave]?.toLocaleString("es-ES")} %${destino.ocioCultura.simulados?.includes(dim.clave) ? " (sim.)" : ""}`}
                    </strong>
                  </div>
                ))}
              </div>
            ))}
          </div>
        </>
      )}
      <p className="text-xs text-zinc-500">
        Los porcentajes de encuesta reflejan percepciones de residentes; los simulados son inventados. No representan
        una nota global de la universidad ni una clasificación de destinos.
      </p>
    </section>
  );
}
