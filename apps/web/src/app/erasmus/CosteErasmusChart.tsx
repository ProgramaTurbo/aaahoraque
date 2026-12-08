"use client";
import { colorAlternativa } from "./coloresAlternativas";
import { EtiquetaAlternativa } from "./ComparacionErasmus";
type Destino = { universidad: string; pais: string; alquilerMensualEur: number | null; otrosGastosMensualesEur: number | null; costeMensualEur: number | null };
const fmt = new Intl.NumberFormat("es-ES",{maximumFractionDigits:1});
const valido = (v:unknown):v is number => typeof v==="number"&&Number.isFinite(v)&&v>=0;
export default function CosteErasmusChart({ destinos, presupuesto, modo }: { destinos: Destino[]; presupuesto: number; modo: string }) {
  const max=Math.max(100,Math.ceil(Math.max(...destinos.map(d=>valido(d.costeMensualEur)?d.costeMensualEur:0),modo!=="indiferente"?presupuesto:0)/100)*100);
  const mostrarLimite=modo!=="indiferente"&&valido(presupuesto)&&presupuesto>0;
  return <section className="space-y-5 rounded-2xl border border-zinc-700 p-4 sm:p-5">
    <h3 className="text-xl font-semibold">Presupuesto y gastos mensuales</h3>
    {mostrarLimite&&<p className="text-sm">Presupuesto utilizado: <strong>{fmt.format(presupuesto)} €/mes</strong> ({modo}). La línea vertical señala tu límite.</p>}
    <div className="flex flex-wrap gap-4 text-xs text-zinc-400"><span className="flex items-center gap-2"><span className="h-3 w-5 rounded bg-zinc-400"/> Alquiler</span><span className="flex items-center gap-2"><span className="h-3 w-5 rounded bg-zinc-400/40"/> Otros gastos</span></div>
    {destinos.map((d,i)=>{const a=d.alquilerMensualEur,g=d.otrosGastosMensualesEur,t=d.costeMensualEur;const ok=valido(a)&&valido(g)&&valido(t);return <div key={i} className="space-y-2"><div className="flex items-start justify-between gap-3"><EtiquetaAlternativa indice={i} nombre={d.universidad}/><strong className="shrink-0 tabular-nums">{valido(t)?`${fmt.format(t)} €`:"—"}</strong></div><div className="relative h-6 rounded bg-zinc-800" aria-hidden="true">{ok&&<div className="flex h-full overflow-hidden rounded" style={{width:`${Math.min(100,(a+g)/max*100)}%`}}><div className="h-full" style={{width:`${a+g===0?0:100*a/(a+g)}%`,backgroundColor:colorAlternativa(i)}}/><div className="h-full flex-1" style={{backgroundColor:colorAlternativa(i),opacity:.4}}/></div>}{mostrarLimite&&<span className="absolute inset-y-[-3px] w-px border-l-2 border-dashed border-amber-400" style={{left:`${Math.min(100,100*presupuesto/max)}%`}}/>}</div><div className="flex flex-wrap justify-between gap-2 text-xs text-zinc-400"><span>{ok?`Alquiler: ${fmt.format(a)} € · Otros gastos: ${fmt.format(g)} €`:"Sin estimación completa"}</span>{mostrarLimite&&valido(t)&&<span className={t<=presupuesto?"text-emerald-400":"text-amber-400"}>{t<=presupuesto?`${fmt.format(presupuesto-t)} € de margen`:`${fmt.format(t-presupuesto)} € por encima`}</span>}</div></div>;})}
    <div className="flex justify-between text-xs text-zinc-400"><span>0 €</span><span>{fmt.format(max)} €/mes</span></div><p className="text-xs text-zinc-400">Estimaciones de demostración, no precios de mercado.</p>
  </section>;
}
