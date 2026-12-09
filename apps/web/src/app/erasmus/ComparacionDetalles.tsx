"use client";

import type { DelitoMensual } from "../api/erasmus/comparacion";
import { Bar, BarChart, CartesianGrid, Cell, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { colorAlternativa } from "./coloresAlternativas";
import { EtiquetaAlternativa, datoPorcentual, type DestinoComparacion } from "./ComparacionErasmus";
import SeguridadSimulada from "./SeguridadSimulada";
import type { SeguridadDemo } from "./datosComplementos";
export type { DelitoMensual } from "../api/erasmus/comparacion";

type DestinoDetalle = DestinoComparacion & {
  plazasNumericas: number | null;
  habitacionCompartidaEur: number | null;
  residenciaEur: number | null;
  delitosMensuales?: DelitoMensual[];
  seguridadDemo?: SeguridadDemo | null;
};
const formato = new Intl.NumberFormat("es-ES", { maximumFractionDigits: 1 });
const valido = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v) && v >= 0;
const importe = (v: unknown) => valido(v) ? `${formato.format(v)} €` : "—";
const porcentaje = (v: unknown) => valido(v) ? `${formato.format(v)} %` : "—";

function Barra({ valor, max, color, tenue = false }: {valor:number|null;max:number;color:string;tenue?:boolean}) {
  return <div className="relative h-3 overflow-hidden rounded bg-zinc-800" aria-hidden="true">{valor!==null&&<div className="h-full rounded" style={{width:`${Math.max(0,Math.min(100,valor/max*100))}%`,backgroundColor:color,opacity:tenue ? 0.45 : 1}}/>}</div>;
}

export function PlazasErasmus({ destinos }: { destinos: DestinoDetalle[] }) {
  const datos = destinos.map((d,i)=>({ indice:i, etiqueta:d.ciudad || (d.universidad.length > 28 ? `${d.universidad.slice(0,25)}…` : d.universidad), universidad:d.universidad, plazas:valido(d.plazasNumericas)?d.plazasNumericas:null }));
  const max = Math.max(1,...datos.map(d=>d.plazas??0));
  return <section className="space-y-3 rounded-2xl border border-zinc-700 p-4 sm:p-5">
    <h3 className="text-xl font-semibold">Plazas ofertadas</h3>
    <div className="overflow-x-auto"><div className="h-56 w-full min-w-[320px]" role="img" aria-label="Comparación del número de plazas Erasmus ofertadas">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={datos} margin={{top:20,right:12,left:0,bottom:8}}>
          <CartesianGrid stroke="#3f3f46" strokeDasharray="3 3" vertical={false}/>
          <XAxis dataKey="etiqueta" tick={{fill:"#a1a1aa",fontSize:11}} interval={0}/>
          <YAxis allowDecimals={false} domain={[0,max+1]} tick={{fill:"#a1a1aa",fontSize:11}}/>
          <Tooltip contentStyle={{backgroundColor:"#18181b",color:"#f4f4f5",borderColor:"#52525b"}} labelFormatter={(_label,items)=>items?.[0]?.payload?.universidad??""} formatter={(v)=>[`${v}`,"Plazas"]}/>
          <Bar dataKey="plazas" maxBarSize={64} radius={[5,5,0,0]} isAnimationActive={false}>{datos.map(d=><Cell key={d.indice} fill={colorAlternativa(d.indice)}/>)}<LabelList dataKey="plazas" position="top" fill="#e4e4e7" fontSize={12}/></Bar>
        </BarChart>
      </ResponsiveContainer>
    </div></div>
    <div className="grid gap-3 md:grid-cols-3">{datos.map(d=><div key={d.indice} className="min-w-0 rounded-xl border border-zinc-700 p-3"><EtiquetaAlternativa indice={d.indice} nombre={d.universidad}/><p className="mt-2 text-sm tabular-nums">{d.plazas===null?"Sin dato":`${d.plazas} plazas`}</p></div>)}</div>
    <p className="text-xs text-zinc-400">Número de plazas del convenio, no de solicitudes ni de plazas disponibles actualmente.</p>
  </section>;
}

export function ViviendaErasmus({ destinos }: { destinos: DestinoDetalle[] }) {
  const max = Math.max(250, Math.ceil(Math.max(0, ...destinos.flatMap(d => [
    valido(d.habitacionCompartidaEur) ? d.habitacionCompartidaEur : 0,
    valido(d.residenciaEur) ? d.residenciaEur : 0,
  ])) / 250) * 250);
  return <section className="space-y-5 rounded-2xl border border-zinc-700 p-4 sm:p-5">
    <div>
      <h3 className="text-xl font-semibold">Vivienda</h3>
      <p className="mt-2 text-sm text-zinc-400">Compara todas las universidades en una misma gráfica: precios mensuales por persona y facilidad percibida de encontrar vivienda asequible.</p>
    </div>
    <div className="flex flex-wrap gap-x-5 gap-y-2 text-xs text-zinc-300">
      <span className="inline-flex items-center gap-2"><span aria-hidden="true" className="h-2.5 w-5 rounded bg-zinc-200"/>Habitación en piso compartido</span>
      <span className="inline-flex items-center gap-2"><span aria-hidden="true" className="h-2.5 w-5 rounded bg-zinc-200/45"/>Residencia</span>
    </div>
    <div className="space-y-0">
      <div className="hidden items-end gap-5 border-b border-zinc-700 pb-3 text-xs font-semibold text-zinc-300 lg:grid lg:grid-cols-[minmax(0,1.2fr)_minmax(0,2fr)_minmax(0,1.1fr)]">
        <span>Universidad</span>
        <div className="space-y-2"><span>Precio del alojamiento (€/mes)</span><div className="grid grid-cols-[minmax(0,1fr)_5rem] gap-2"><div className="flex justify-between font-normal text-zinc-400"><span>0</span><span>{formato.format(max/2)}</span><span>{formato.format(max)}</span></div><span/></div></div>
        <div className="space-y-2"><span>Facilidad de alojamiento</span><div className="grid grid-cols-[minmax(0,1fr)_3.5rem] gap-2"><div className="flex justify-between font-normal text-zinc-400"><span>0%</span><span>100%</span></div><span/></div></div>
      </div>
      {destinos.map((d,i) => {
        const color = colorAlternativa(i);
        const facilidad = datoPorcentual(d.vivienda,"facilidadViviendaAsequible",d.vivienda?.facilidadViviendaAsequible);
        return <div key={`${d.universidad}|${d.pais}|${i}`} className="grid items-center gap-4 border-b border-zinc-700 py-4 last:border-b-0 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,2fr)_minmax(0,1.1fr)] lg:gap-5">
          <div className="min-w-0"><EtiquetaAlternativa indice={i} nombre={d.universidad}/>{d.ciudad && <p className="mt-1 text-xs text-zinc-400">{d.ciudad}</p>}</div>
          <div className="min-w-0 space-y-3">
            {[{nombre:"Habitación compartida",valor:d.habitacionCompartidaEur,tenue:false},{nombre:"Residencia",valor:d.residenciaEur,tenue:true}].map(t => <div key={t.nombre} className="grid grid-cols-[minmax(0,1fr)_5rem] items-center gap-2" aria-label={`${t.nombre}: ${importe(t.valor)}`}>
              <div className="space-y-1"><span className="block text-xs text-zinc-400 lg:sr-only">{t.nombre}</span><Barra valor={valido(t.valor)?t.valor:null} max={max} color={color} tenue={t.tenue}/></div>
              <strong className="text-right text-sm tabular-nums">{importe(t.valor)}</strong>
            </div>)}
            <div className="grid grid-cols-[minmax(0,1fr)_5rem] gap-2 lg:hidden"><div className="flex justify-between text-[10px] text-zinc-400"><span>0 €</span><span>{formato.format(max)} €</span></div></div>
          </div>
          <div title={facilidad.fuente} className="min-w-0 space-y-1">
            <span className="text-xs text-zinc-400 lg:sr-only">Facilidad de encontrar vivienda asequible</span>
            <div className="grid grid-cols-[minmax(0,1fr)_3.5rem] items-center gap-2"><Barra valor={facilidad.valor} max={100} color={color}/><strong className="text-right text-sm tabular-nums">{porcentaje(facilidad.valor)}</strong></div>
            <div className="grid grid-cols-[minmax(0,1fr)_3.5rem] gap-2 lg:hidden"><div className="flex justify-between text-[10px] text-zinc-400"><span>0%</span><span>100%</span></div></div>
          </div>
        </div>;
      })}
    </div>
    <p className="text-xs text-zinc-400">Precios de demostración. El presupuesto usa la habitación compartida como referencia. El porcentaje mide la percepción de facilidad para encontrar vivienda asequible, no la probabilidad individual de conseguir alojamiento.</p>
  </section>;
}

// Solo se comparan registros oficiales del mismo mes y serie explícita.
export function serieComun(destinos: { delitosMensuales?: DelitoMensual[] }[]) {
  if (!destinos.length) return null;
  const validoRegistro=(r:DelitoMensual)=>/^\d{4}-\d{2}$/.test(r.mes)&&r.serie&&r.fuente&&Number.isInteger(r.delitos)&&r.delitos>=0&&Number.isInteger(r.poblacion)&&r.poblacion>0;
  const ordenar=(a:DelitoMensual,b:DelitoMensual)=>b.mes.localeCompare(a.mes)||a.serie.localeCompare(b.serie);
  const candidatos=[...(destinos[0].delitosMensuales??[])].filter(validoRegistro).sort(ordenar);
  for (const r of candidatos) {
    const filas=destinos.map(d=>(d.delitosMensuales??[]).find(v=>v.mes===r.mes&&v.serie===r.serie&&validoRegistro(v)));
    if (filas.every((f):f is DelitoMensual=>f!==undefined)) return {mes:r.mes,serie:r.serie,filas};
  }
  return null;
}

export function SeguridadErasmus({ destinos }: { destinos: DestinoDetalle[] }) {
  const valores=destinos.map(d=>datoPorcentual(d.seguridadConvivencia,"seguridadCiudad",d.seguridadConvivencia?.seguridadCiudad));
  const comun=serieComun(destinos);
  return <section className="space-y-5 rounded-2xl border border-zinc-700 p-4 sm:p-5">
    <div><h3 className="text-xl font-semibold">Seguridad</h3><p className="mt-2 text-sm text-zinc-400">Consulta el entorno de cada universidad, las cifras mensuales y, al final, la percepción de seguridad nocturna.</p></div>
    <SeguridadSimulada destinos={destinos}/>
    {comun&&<div className="space-y-3 border-t border-zinc-700 pt-4"><h4 className="font-semibold">Registros policiales comparables</h4><p className="text-sm text-zinc-400">Periodo común: {comun.mes} · {comun.serie}.</p><div className="overflow-x-auto"><table className="w-full text-xs sm:text-sm"><thead><tr className="border-b border-zinc-700"><th className="p-2 text-left">Destino</th><th className="p-2 text-right">Delitos</th><th className="p-2 text-right">Por 1.000 hab.</th><th className="p-2 text-left">Fuente</th></tr></thead><tbody>{comun.filas.map((f,i)=><tr key={i} className="border-b border-zinc-800 last:border-0"><th className="p-2 text-left" style={{color:colorAlternativa(i)}}>{destinos[i].universidad}</th><td className="p-2 text-right">{formato.format(f.delitos)}</td><td className="p-2 text-right">{formato.format(1000*f.delitos/f.poblacion)}</td><td className="p-2 text-left break-words">{f.fuente}</td></tr>)}</tbody></table></div><p className="text-xs text-zinc-400">Las diferencias en denuncias y registro limitan la comparación.</p></div>}
    <div className="space-y-4 border-t border-zinc-700 pt-4"><h4 className="font-semibold">Sensación de seguridad nocturna</h4>{valores.map((v,i)=><div key={i} className="space-y-2" title={v.fuente}><div className="flex items-start justify-between gap-3"><EtiquetaAlternativa indice={i} nombre={destinos[i].universidad}/><strong className="shrink-0 tabular-nums">{porcentaje(v.valor)}</strong></div><Barra valor={v.valor} max={100} color={colorAlternativa(i)}/></div>)}<div className="flex justify-between text-xs text-zinc-400"><span>0 %</span><span>100 %</span></div><p className="text-xs text-zinc-400">Porcentaje que se siente seguro caminando solo de noche. Este indicador interviene en la selección, no los delitos ficticios.</p></div>
  </section>;
}
