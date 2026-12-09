"use client";
import { useState } from "react";
import { colorAlternativa, letraAlternativa } from "./coloresAlternativas";
import { EtiquetaAlternativa } from "./ComparacionErasmus";
type Destino = { universidad: string; pais: string; alquilerMensualEur: number | null; otrosGastosMensualesEur: number | null; costeMensualEur: number | null };
const fmt = new Intl.NumberFormat("es-ES", {maximumFractionDigits: 1});
const valido = (v:unknown):v is number => typeof v==="number"&&Number.isFinite(v)&&v>=0;
const euros = (v:number) => `${fmt.format(v)} €`;

export default function CosteErasmusChart({ destinos, presupuesto, modo }: { destinos: Destino[]; presupuesto: number; modo: string }) {
  const [orientacion,setOrientacion] = useState<"horizontal"|"vertical">("horizontal");
  const mostrarLimite=modo!=="indiferente"&&valido(presupuesto)&&presupuesto>0;
  const filas=destinos.map((d,i)=>{
    const a=valido(d.alquilerMensualEur)?d.alquilerMensualEur:null;
    const g=valido(d.otrosGastosMensualesEur)?d.otrosGastosMensualesEur:null;
    const t=valido(d.costeMensualEur)?d.costeMensualEur:null;
    return {d,i,a,g,t,desglose:a!==null&&g!==null&&t!==null&&Math.abs(a+g-t)<=1};
  });
  const max=Math.max(100,Math.ceil(Math.max(0,...filas.map(f=>Math.max(f.t??0,f.desglose?(f.a!+f.g!):0)),mostrarLimite?presupuesto:0)/100)*100);
  const pct=(v:number)=>Math.max(0,Math.min(100,v/max*100));
  const marcas=[0,.25,.5,.75,1];
  return <section className="space-y-5 rounded-2xl border border-zinc-700 p-4 sm:p-5">
    <div className="flex flex-wrap items-center justify-between gap-3"><h3 className="text-xl font-semibold">Presupuesto y gastos mensuales</h3>
      <div role="group" aria-label="Orientación del gráfico" className="flex rounded-lg border border-zinc-700 p-1">
        {([['horizontal','Horizontal'],['vertical','Vertical']] as const).map(([v,n])=><button type="button" key={v} aria-pressed={orientacion===v} onClick={()=>setOrientacion(v)} className={`rounded-md px-3 py-1.5 text-xs ${orientacion===v?'bg-zinc-700 text-white':'text-zinc-400 hover:text-white'}`}>{n}</button>)}
      </div>
    </div>
    {mostrarLimite&&<p className="text-sm">Presupuesto utilizado: <strong>{euros(presupuesto)}/mes</strong> ({modo}). La línea discontinua señala tu límite.</p>}
    <div className="flex flex-wrap gap-4 text-xs text-zinc-400"><span className="flex items-center gap-2"><span className="h-3 w-5 rounded bg-zinc-400"/> Alquiler</span><span className="flex items-center gap-2"><span className="h-3 w-5 rounded bg-zinc-400/40"/> Otros gastos</span>{mostrarLimite&&<span className="flex items-center gap-2"><span className="w-5 border-t-2 border-dashed border-amber-400"/> Presupuesto</span>}</div>
    {orientacion==='horizontal'?<div className="space-y-4">
      {filas.map(({d,i,a,g,t,desglose})=><div key={i} className="space-y-2"><div className="flex items-start justify-between gap-3"><EtiquetaAlternativa indice={i} nombre={d.universidad}/><strong className="shrink-0 tabular-nums">{t===null?'Sin dato':euros(t)}</strong></div>
        <div className="relative h-8 rounded bg-zinc-800" aria-hidden="true">
          {marcas.slice(1,-1).map(m=><span key={m} className="absolute inset-y-0 border-l border-zinc-700" style={{left:`${m*100}%`}}/>)}
          {desglose?<div className="absolute inset-y-0 left-0 flex overflow-hidden rounded" style={{width:`${pct(a!+g!)}%`}}><div className="h-full" style={{width:`${a!+g! ===0?0:100*a!/(a!+g!)}%`,backgroundColor:colorAlternativa(i)}}/><div className="h-full flex-1" style={{backgroundColor:colorAlternativa(i),opacity:.4}}/></div>:t!==null?<div className="absolute inset-y-0 left-0 rounded" style={{width:`${pct(t)}%`,backgroundColor:colorAlternativa(i),opacity:.65}}/>:null}
          {mostrarLimite&&<span className="absolute inset-y-[-3px] border-l-2 border-dashed border-amber-400" style={{left:`${pct(presupuesto)}%`}}/>}
        </div></div>)}
      <div className="relative h-5 text-xs text-zinc-400" aria-hidden="true">{marcas.map(m=><span key={m} className="absolute whitespace-nowrap tabular-nums" style={{left:`${100*m}%`,transform:m===0?'none':m===1?'translateX(-100%)':'translateX(-50%)'}}>{euros(max*m)}</span>)}</div>
    </div>:<div className="flex gap-2 pt-5" aria-hidden="true">
      <div className="relative h-[260px] w-16 shrink-0 text-right text-xs text-zinc-400">{marcas.map(m=><span key={m} className="absolute right-0 whitespace-nowrap tabular-nums" style={{bottom:`${m*100}%`,transform:'translateY(50%)'}}>{euros(max*m)}</span>)}</div>
      <div className="min-w-0 flex-1"><div className="relative h-[260px] border-b border-zinc-600">
        {marcas.slice(1).map(m=><span key={m} className="absolute inset-x-0 border-t border-zinc-700" style={{bottom:`${m*100}%`}}/>)}
        <div className="absolute inset-0 flex items-end justify-around gap-2 px-2">{filas.map(({i,a,g,t,desglose})=><div key={i} className="relative h-full min-w-0 flex-1 max-w-[100px]">
          {t!==null&&<div className="absolute inset-x-0 bottom-0 flex flex-col-reverse rounded-t" style={{height:`${pct(desglose?a!+g!:t)}%`,backgroundColor:desglose?undefined:colorAlternativa(i)}}>
            {desglose&&<><div className="shrink-0" style={{height:`${a!+g! ===0?0:100*a!/(a!+g!)}%`,backgroundColor:colorAlternativa(i)}}/><div className="min-h-0 flex-1 rounded-t" style={{backgroundColor:colorAlternativa(i),opacity:.4}}/></>}
            <span className="absolute inset-x-0 -top-5 text-center text-xs font-semibold tabular-nums">{euros(t)}</span>
          </div>}
        </div>)}</div>
        {mostrarLimite&&<span className="absolute inset-x-0 z-10 border-t-2 border-dashed border-amber-400" style={{bottom:`${pct(presupuesto)}%`}}/>}
      </div><div className="flex justify-around gap-2 px-2 pt-2">{filas.map(({i})=><span key={i} className="max-w-[100px] flex-1 text-center text-xs font-semibold" style={{color:colorAlternativa(i)}}>Alternativa {letraAlternativa(i)}</span>)}</div></div>
    </div>}
    <div className="space-y-2 border-t border-zinc-700 pt-3">{filas.map(({d,i,a,g,t,desglose})=><div key={i} className="rounded-lg border border-zinc-800 p-3"><div className="flex items-start justify-between gap-3"><EtiquetaAlternativa indice={i} nombre={`${letraAlternativa(i)} · ${d.universidad}`}/><strong className="shrink-0 tabular-nums">{t===null?'—':euros(t)}</strong></div><div className="mt-1 flex flex-wrap justify-between gap-2 text-xs text-zinc-400"><span>{desglose?`Alquiler: ${euros(a!)} · Otros gastos: ${euros(g!)}`:'Sin desglose completo'}</span>{mostrarLimite&&t!==null&&<span className={t<=presupuesto?'text-emerald-400':'text-amber-400'}>{t<=presupuesto?`${euros(presupuesto-t)} de margen`:`${euros(t-presupuesto)} por encima`}</span>}</div></div>)}</div>
    <p className="text-xs text-zinc-400">Estimaciones de demostración, no precios de mercado. Ambas orientaciones usan la misma escala y los mismos datos.</p>
  </section>;
}
