"use client";

import { useState } from "react";
import { Radar, RadarChart, PolarAngleAxis, PolarGrid, PolarRadiusAxis, ResponsiveContainer } from "recharts";
import type { DatosTransporte } from "./TransporteChart";
import type { DatosVivienda } from "./ViviendaChart";
import type { DatosOcioCultura } from "./OcioCulturaChart";
import type { DatosSeguridadConvivencia } from "./SeguridadChart";
import { colorAlternativa } from "./coloresAlternativas";

export type DestinoComparacion = {
  universidad: string;
  pais: string;
  ciudad: string | null;
  temperaturaMediaC: number | null;
  precipitacionAnualMm: number | null;
  horasSolAnuales: number | null;
  climaSimulado: string[];
  transporte: DatosTransporte | null;
  vivienda: DatosVivienda | null;
  ocioCultura: DatosOcioCultura | null;
  seguridadConvivencia: DatosSeguridadConvivencia | null;
};

type Dato = { valor: number | null; fuente: string };
type Grupo = { anio: number | null; simulados?: string[] };
type Dimension = { eje: string; etiqueta: string; leer: (d: DestinoComparacion) => Dato };
const formato = new Intl.NumberFormat("es-ES", { maximumFractionDigits: 1 });

// No se convierte un valor ausente en cero. Cada celda conserva su procedencia.
export function datoPorcentual(grupo: Grupo | null, campo: string, valor: number | null | undefined): Dato {
  if (typeof valor !== "number" || !Number.isFinite(valor) || valor < 0 || valor > 100) {
    return { valor: null, fuente: "Sin dato" };
  }
  return {
    valor,
    fuente: grupo?.simulados?.includes(campo) || grupo?.anio == null ? "Simulado" : `Eurostat ${grupo.anio}`,
  };
}

const movilidad: Dimension[] = [
  { eje: "Satisfacción", etiqueta: "Satisfacción general", leer: d => datoPorcentual(d.transporte, "satisfaccion", d.transporte?.satisfaccion) },
  { eje: "Acceso", etiqueta: "Facilidad de acceso", leer: d => datoPorcentual(d.transporte, "acceso", d.transporte?.acceso) },
  { eje: "Frecuencia", etiqueta: "Satisfacción con la frecuencia", leer: d => datoPorcentual(d.transporte, "frecuencia", d.transporte?.frecuencia) },
  { eje: "Precio", etiqueta: "Precio percibido como asequible", leer: d => datoPorcentual(d.transporte, "precio", d.transporte?.precio) },
];
const vidaUrbana: Dimension[] = [
  { eje: "Cultura", etiqueta: "Instalaciones culturales", leer: d => datoPorcentual(d.ocioCultura, "cultura", d.ocioCultura?.cultura) },
  { eje: "Deporte", etiqueta: "Instalaciones deportivas", leer: d => datoPorcentual(d.ocioCultura, "deporte", d.ocioCultura?.deporte) },
  { eje: "Zonas verdes", etiqueta: "Zonas verdes", leer: d => datoPorcentual(d.ocioCultura, "zonasVerdes", d.ocioCultura?.zonasVerdes) },
  { eje: "Esp. públicos", etiqueta: "Espacios públicos", leer: d => datoPorcentual(d.ocioCultura, "espaciosPublicos", d.ocioCultura?.espaciosPublicos) },
];

export function EtiquetaAlternativa({ indice, nombre }: { indice: number; nombre: string }) {
  return <span className="inline-flex min-w-0 items-start gap-2 break-words text-sm font-semibold" style={{ color: colorAlternativa(indice) }}>
    <span aria-hidden="true" className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: colorAlternativa(indice) }} />
    <span className="min-w-0 break-words">{nombre}</span>
  </span>;
}

// Una selección visual no altera el cálculo ni el orden de las alternativas.
type IdentidadRadar = { universidad: string; pais: string };
export const claveRadar = (d: IdentidadRadar) => JSON.stringify([d.universidad, d.pais]);
export function ordenRadar(indices: number[], activo: number | null): number[] {
  return [...indices].sort((a, b) => Number(a === activo) - Number(b === activo));
}
export function estiloRadar(i: number, activo: number | null, opacidad = 0.10) {
  const atenuado = activo !== null && activo !== i;
  return { fillOpacity: atenuado ? 0.025 : activo === i ? 0.30 : opacidad,
    strokeOpacity: atenuado ? 0.18 : 1, strokeWidth: activo === i ? 3.5 : atenuado ? 1 : 2,
    dot: atenuado ? false as const : { r: activo === i ? 4 : 3, fill: colorAlternativa(i) } };
}
export function SelectorRadar({ destinos, disponibles, activo, cambiar }: {
  destinos: IdentidadRadar[]; disponibles: number[]; activo: number | null;
  cambiar: (i: number | null) => void;
}) {
  return <div className="space-y-2">
    <p className="text-xs text-zinc-400">Pulsa una universidad para resaltar su contorno. Las demás se atenúan.</p>
    <div className="flex flex-wrap gap-2" role="group" aria-label="Resaltar universidad en el radar">
      {destinos.map((d,i)=><button type="button" key={claveRadar(d)} disabled={!disponibles.includes(i)}
        aria-pressed={activo===i} onClick={()=>cambiar(activo===i?null:i)}
        title={disponibles.includes(i)?d.universidad:"Sin datos completos para dibujar el radar"}
        className={`min-w-0 max-w-full rounded-lg border px-3 py-2 text-left transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400 disabled:cursor-not-allowed disabled:opacity-40 ${activo===i?"border-current bg-zinc-800":"border-zinc-700 hover:bg-zinc-800"}`}
        style={activo===i?{borderColor:colorAlternativa(i)}:undefined}>
        <EtiquetaAlternativa indice={i} nombre={d.universidad}/>
      </button>)}
      <button type="button" aria-pressed={activo===null} onClick={()=>cambiar(null)} className="rounded-lg border border-zinc-700 px-3 py-2 text-xs hover:bg-zinc-800">Ver todas</button>
    </div>
  </div>;
}

export function LeyendaAlternativas({ destinos }: { destinos: DestinoComparacion[] }) {
  return <div className="grid gap-3 md:grid-cols-3">
    {destinos.map((d, i) => <div key={`${d.universidad}|${d.pais}|${i}`} className="min-w-0 rounded-xl border border-zinc-700 p-3">
      <EtiquetaAlternativa indice={i} nombre={d.universidad} />
      <p className="mt-1 text-xs text-zinc-400">{d.pais}</p>
    </div>)}
  </div>;
}

export function prepararRadar(destinos: DestinoComparacion[], dimensiones: Dimension[]) {
  const filas = dimensiones.map(dim => ({ eje: dim.eje, etiqueta: dim.etiqueta, valores: destinos.map(dim.leer) }));
  // Recharts puede representar null en el centro del radar. Para evitarlo,
  // solo se dibujan poligonos completos; la tabla conserva los datos parciales.
  const completos = destinos.map((_, i) => i).filter(i => filas.every(f => f.valores[i].valor !== null));
  const datos = filas.map(f => ({ indicador: f.eje,
    ...Object.fromEntries(completos.map(i => [`destino${i}`, f.valores[i].valor])) }));
  return { filas, completos, datos };
}

function RadarIndicadores({ titulo, descripcion, destinos, dimensiones }: {
  titulo: string; descripcion: string; destinos: DestinoComparacion[]; dimensiones: Dimension[];
}) {
  const { filas, completos, datos } = prepararRadar(destinos, dimensiones);
  const [resaltado, setResaltado] = useState<string|null>(null);
  const activo = completos.find(i => claveRadar(destinos[i]) === resaltado) ?? null;
  return <section className="min-w-0 space-y-4 rounded-2xl border border-zinc-700 p-4 sm:p-5">
    <div><h3 className="text-xl font-semibold">{titulo}</h3>
      <p className="mt-2 text-sm text-zinc-400">{descripcion}</p></div>
    <SelectorRadar destinos={destinos} disponibles={completos} activo={activo} cambiar={i=>setResaltado(i===null?null:claveRadar(destinos[i]))}/>
    {completos.length > 0 ? <div className="overflow-x-auto">
      <div className="h-[320px] min-w-[300px] w-full sm:h-[360px]" role="img" aria-label={`${titulo}. Radar de porcentajes entre 0 y 100. Valores en la tabla siguiente.`}>
        <ResponsiveContainer width="100%" height="100%">
          <RadarChart data={datos} outerRadius="62%" margin={{ top: 16, right: 28, bottom: 16, left: 28 }}>
            <PolarGrid stroke="#52525b" />
            <PolarAngleAxis dataKey="indicador" tick={{ fill: "#a1a1aa", fontSize: 11 }} />
            <PolarRadiusAxis angle={90} domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} tick={{ fill: "#a1a1aa", fontSize: 10 }} axisLine={false} />
            {ordenRadar(completos, activo).map(i => <Radar key={i} name={destinos[i].universidad} dataKey={`destino${i}`}
              stroke={colorAlternativa(i)} fill={colorAlternativa(i)} {...estiloRadar(i, activo)}
              strokeDasharray={i === 1 ? "7 3" : i === 2 ? "2 3" : undefined} isAnimationActive={false} />)}
          </RadarChart>
        </ResponsiveContainer>
      </div>
    </div> : <p className="rounded-lg border border-dashed border-zinc-700 p-4 text-sm text-zinc-400">No hay perfiles completos para dibujar el radar. Consulta los indicadores disponibles en la tabla.</p>}
    {completos.length > 0 && completos.length < destinos.length && <p className="text-xs text-zinc-400">Las alternativas con valores ausentes no dibujan un polígono; sus datos disponibles se muestran debajo.</p>}
    <p className="text-xs text-zinc-400">Escala común: 0–100 %. El área del radar no es una puntuación global ni determina el orden de las alternativas.</p>
    <div className="overflow-x-auto rounded-lg border border-zinc-700">
      <table className="w-full text-left text-xs">
        <thead className="border-b border-zinc-700"><tr><th scope="col" className="p-2 font-semibold">Indicador</th>
          {destinos.map((d, i) => <th key={`${d.universidad}|${i}`} scope="col" title={d.universidad} className="p-2 text-center font-semibold break-words" style={{ color: colorAlternativa(i) }}>{d.universidad}</th>)}
        </tr></thead>
        <tbody>{filas.map(f => <tr key={f.eje} className="border-b border-zinc-800 last:border-0">
          <th scope="row" className="p-2 font-normal text-zinc-400">{f.etiqueta}</th>
          {f.valores.map((v, i) => <td key={i} className="p-2 text-center align-middle">
            {v.valor === null ? <span className="text-zinc-400">Sin dato</span> : <span title={v.fuente} className="whitespace-nowrap font-semibold">{formato.format(v.valor)} %</span>}
          </td>)}
        </tr>)}</tbody>
      </table>
    </div>
  </section>;
}

export function RadaresErasmus({ destinos }: { destinos: DestinoComparacion[] }) {
  return <div className="grid min-w-0 gap-5 xl:grid-cols-2">
    <RadarIndicadores titulo="Transporte público" descripcion="Compara satisfacción, acceso, frecuencia y precio percibido del transporte." destinos={destinos} dimensiones={movilidad} />
    <RadarIndicadores titulo="Ocio y cultura" descripcion="Satisfacción con instalaciones culturales y deportivas, zonas verdes y espacios públicos." destinos={destinos} dimensiones={vidaUrbana} />
  </div>;
}

const clima = [
  { campo: "temperaturaMediaC", etiqueta: "Temperatura media", unidad: "°C", min: -10, max: 30, paso: 10, icono: "°C" },
  { campo: "precipitacionAnualMm", etiqueta: "Precipitación anual", unidad: "mm/año", min: 0, max: 2000, paso: 500, icono: "mm" },
  { campo: "horasSolAnuales", etiqueta: "Horas de sol anuales", unidad: "h/año", min: 0, max: 4000, paso: 1000, icono: "h" },
] as const;

function valorClima(d: DestinoComparacion, campo: typeof clima[number]["campo"]): number | null {
  const v = d[campo];
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

export function ejesClima(destinos: DestinoComparacion[]) {
  return clima.map(eje => {
    const valores = destinos.flatMap(d => { const v = valorClima(d, eje.campo); return v === null ? [] : [v]; });
    const min = Math.min(eje.min, Math.floor(Math.min(eje.min, ...valores) / eje.paso) * eje.paso);
    const max = Math.max(eje.max, Math.ceil(Math.max(eje.max, ...valores) / eje.paso) * eje.paso);
    return { ...eje, min, max };
  });
}

export function ClimaErasmus({ destinos }: { destinos: DestinoComparacion[] }) {
  const ejes = ejesClima(destinos);
  return <section className="space-y-5 rounded-2xl border border-zinc-700 p-4 sm:p-5">
    <div><h3 className="text-xl font-semibold">Clima</h3><p className="mt-2 text-sm text-zinc-400">Tres comparaciones alineadas, con una escala propia por indicador y valores anuales. No son series temporales.</p></div>
    <div className="grid gap-3 lg:grid-cols-3">{ejes.map(e => <article key={e.campo} className="min-w-0 space-y-4 rounded-xl border border-zinc-700 p-4">
      <h4 className="font-semibold">{e.etiqueta} <span className="text-xs font-normal text-zinc-400">({e.unidad})</span></h4>
      {destinos.map((d,i)=>{const v=valorClima(d,e.campo);const posicion=v===null?0:100*(v-e.min)/(e.max-e.min);return <div key={i} className="space-y-2" title={v===null?"Sin dato":d.climaSimulado?.includes(e.campo)?"Estimación de demostración":"Dataset climático original"}>
        <div className="flex items-start justify-between gap-2"><EtiquetaAlternativa indice={i} nombre={d.universidad}/><strong className="shrink-0 text-sm tabular-nums">{v===null?"—":`${formato.format(v)} ${e.icono}`}</strong></div>
        <div className="relative h-6" aria-hidden="true"><div className="absolute inset-x-0 top-[11px] h-px bg-zinc-600"/>{[0,25,50,75,100].map(n=><span key={n} className="absolute top-2 h-2 w-px bg-zinc-600" style={{left:`${n}%`}}/>)}{v!==null&&<span className="absolute top-1.5 h-3 w-3 -translate-x-1/2 rounded-full border border-zinc-950" style={{left:`${posicion}%`,backgroundColor:colorAlternativa(i)}}/>}</div>
      </div>;})}
      <div className="flex justify-between text-[10px] tabular-nums text-zinc-400"><span>{formato.format(e.min)}</span><span>{formato.format((e.min+e.max)/2)}</span><span>{formato.format(e.max)}</span></div>
    </article>)}</div>
  </section>;
}
