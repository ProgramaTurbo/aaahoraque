"use client";

import { fuenteIndicadores } from "./FuenteIndicadores";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

export type DatosVivienda = {
  codigoCiudad: string | null;
  ciudad: string | null;
  anio: number | null;
  simulados?: string[];
  facilidadViviendaAsequible: number;
};

type DestinoConVivienda = {
  universidad: string;
  pais: string;
  vivienda: DatosVivienda | null;
};

const colores = ["#0ea5e9", "#a78bfa", "#f59e0b"];

export default function ViviendaChart({
  destinos,
}: {
  destinos: DestinoConVivienda[];
}) {
  const datos = destinos.map((destino, indice) => ({
    universidad: destino.universidad,
    etiqueta: destino.universidad.length > 26
      ? `${destino.universidad.slice(0, 26)}…`
      : destino.universidad,
    porcentaje: destino.vivienda?.facilidadViviendaAsequible ?? null,
    fuente: fuenteIndicadores(destino.vivienda),
    simulado: destino.vivienda?.simulados?.includes("facilidadViviendaAsequible") ?? false,
    color: colores[indice % colores.length],
  }));

  const disponibles = datos.filter(
    (dato): dato is typeof dato & { porcentaje: number } =>
      dato.porcentaje !== null
  );

  return (
    <section className="space-y-5 rounded-2xl border border-zinc-700 p-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-widest text-violet-400">
          Vivienda
        </p>
        <h3 className="mt-2 text-xl font-semibold">
          ¿Es fácil encontrar vivienda asequible?
        </h3>
        <p className="mt-2 text-sm text-zinc-500">
          Porcentaje de residentes que consideran fácil encontrar una vivienda
          de calidad a un precio razonable en la encuesta de Eurostat, o porcentaje sintético señalado como tal.
          No representa el alquiler mensual ni el precio de una residencia Erasmus.
        </p>
      </div>

      {disponibles.length === 0 ? (
        <p className="rounded-lg border border-dashed border-zinc-700 p-5 text-sm text-zinc-400">
          No hay datos de vivienda vinculados a estas alternativas.
          No se sustituyen por ceros.
        </p>
      ) : (
        <>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={disponibles}
                layout="vertical"
                margin={{ top: 12, right: 30, left: 10, bottom: 10 }}
              >
                <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                <XAxis type="number" domain={[0, 100]} unit="%" />
                <YAxis
                  type="category"
                  dataKey="etiqueta"
                  width={190}
                  tick={{ fontSize: 11 }}
                />
                <Tooltip
                  formatter={(valor, _nombre, item) => [`${valor} %${item.payload?.simulado ? " (simulado)" : ""}`, "Indicador"]}
                  labelFormatter={(_etiqueta, items) =>
                    items?.[0]?.payload?.universidad ?? ""
                  }
                />
                <Bar
                  dataKey="porcentaje"
                  name="Respuestas positivas"
                  radius={[0, 7, 7, 0]}
                  maxBarSize={44}
                >
                  {disponibles.map((dato) => (
                    <Cell key={dato.universidad} fill={dato.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="grid gap-3 md:grid-cols-3">
            {disponibles.map((dato) => (
              <div
                key={dato.universidad}
                className="rounded-xl border border-zinc-700 p-4"
              >
                <p className="text-xs text-zinc-400">{dato.universidad}</p>
                <p className="mt-1 text-2xl font-bold" style={{ color: dato.color }}>
                  {dato.porcentaje.toLocaleString("es-ES")} %
                </p>
                <p className="text-xs text-zinc-500">{dato.fuente}</p>
              </div>
            ))}
          </div>
        </>
      )}
      {datos.some((dato) => dato.porcentaje === null) && (
        <p className="text-xs text-zinc-500">
          Algunas alternativas no aparecen porque su ciudad todavía no se ha
          relacionado con un código Eurostat. Eso no significa un 0 %.
        </p>
      )}
      <p className="text-xs text-zinc-500">
        La facilidad de encontrar vivienda puede influir en el DSS. El presupuesto se evalúa por separado con costes mensuales simulados.
      </p>
    </section>
  );
}
