"use client";

import {
  Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer,
  Tooltip, XAxis, YAxis,
} from "recharts";

export type DatosTransporte = {
  codigoCiudad: string;
  ciudad: string;
  anio: number;
  satisfaccion: number | null;
  acceso: number | null;
  frecuencia: number | null;
  precio: number | null;
};

type Alternativa = {
  universidad: string;
  transporte?: DatosTransporte | null;
};

const COLORES = ["#38bdf8", "#a78bfa", "#34d399"];
const INDICADORES = [
  { etiqueta: "Satisfacción", campo: "satisfaccion" },
  { etiqueta: "Acceso", campo: "acceso" },
  { etiqueta: "Frecuencia", campo: "frecuencia" },
  { etiqueta: "Precio", campo: "precio" },
] as const;

export default function TransporteChart({ destinos }: { destinos: Alternativa[] }) {
  const conDatos = destinos.filter((d) => d.transporte);
  const datos = INDICADORES.map(({ etiqueta, campo }) => {
    const fila: Record<string, number | string | null> = { indicador: etiqueta };
    destinos.forEach((destino, i) => {
      fila[`destino${i}`] = destino.transporte?.[campo] ?? null;
    });
    return fila;
  });

  return (
    <section className="space-y-6 rounded-2xl border border-zinc-700 bg-zinc-950/40 p-6 shadow-lg">
      <div>
        <p className="text-xs font-semibold uppercase tracking-widest text-sky-400">
          Comparación de movilidad urbana
        </p>
        <h2 className="mt-1 text-2xl font-bold">Transporte público</h2>
        <p className="mt-2 text-sm text-zinc-400">
          Porcentaje de residentes con respuestas positivas en Eurostat (último año disponible por ciudad).
          Cada alternativa tiene su propio color; no existe un orden de mejor a peor.
        </p>
      </div>

      {conDatos.length === 0 ? (
        <div className="rounded-xl border border-dashed border-zinc-700 p-8 text-center text-zinc-400">
          No hemos podido vincular estas universidades con una ciudad de la
          encuesta. No asignamos datos de otra ciudad solo por coincidir el país.
        </div>
      ) : (
        <>
          <div className="grid gap-3 md:grid-cols-3">
            {destinos.map((destino, i) => (
              <div key={`${destino.universidad}-${i}`} className="rounded-xl border border-zinc-700 p-3">
                <div className="mb-2 flex items-center gap-2">
                  <span className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: COLORES[i] }} />
                  <span className="text-xs font-bold text-zinc-400">
                    Alternativa {String.fromCharCode(65 + i)}
                  </span>
                </div>
                <p className="text-sm font-semibold">{destino.universidad}</p>
                <p className="mt-1 text-xs text-zinc-400">
                  {destino.transporte
                    ? `${destino.transporte.ciudad} · ${destino.transporte.anio}`
                    : "Sin correspondencia de ciudad"}
                </p>
              </div>
            ))}
          </div>

          <div className="h-[370px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={datos}
                margin={{ top: 16, right: 16, left: 0, bottom: 12 }}
                barGap={3}
              >
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#3f3f46" />
                <XAxis dataKey="indicador" tick={{ fill: "#a1a1aa", fontSize: 12 }} />
                <YAxis domain={[0, 100]} tick={{ fill: "#a1a1aa" }} unit="%" />
                <Tooltip
                  cursor={{ fill: "#27272a", opacity: 0.5 }}
                  contentStyle={{ background: "#18181b", border: "1px solid #52525b", borderRadius: 12 }}
                  formatter={(value, name) => [
                    typeof value === "number" ? `${value.toFixed(1)} %` : "Sin dato",
                    name,
                  ]}
                />
                <Legend wrapperStyle={{ paddingTop: 10 }} />
                {destinos.map((destino, i) => (
                  <Bar
                    key={`${destino.universidad}-${i}`}
                    dataKey={`destino${i}`}
                    name={`Alternativa ${String.fromCharCode(65 + i)}`}
                    fill={COLORES[i]}
                    radius={[5, 5, 0, 0]}
                    maxBarSize={34}
                  />
                ))}
              </BarChart>
            </ResponsiveContainer>
          </div>
          <p className="text-xs text-zinc-400">
            Satisfacción: muy + bastante satisfechos. Acceso, frecuencia y precio:
            totalmente + parcialmente de acuerdo. Son opiniones de residentes,
            no tiempos de trayecto ni tarifas reales. Algunas ciudades tienen años
            diferentes; comprueba el año indicado en cada alternativa.
          </p>
        </>
      )}
    </section>
  );
}
