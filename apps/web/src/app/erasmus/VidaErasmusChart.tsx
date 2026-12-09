"use client";
import { useState } from "react";
import { Radar, RadarChart, PolarAngleAxis, PolarGrid, PolarRadiusAxis, ResponsiveContainer } from 'recharts';
import { EJES_VIDA, type VidaErasmus } from './datosComplementos';
import { colorAlternativa } from './coloresAlternativas';
import { SelectorRadar, claveRadar, ordenRadar, estiloRadar } from './ComparacionErasmus';
type Destino={universidad:string;pais:string;vidaErasmus?:VidaErasmus|null};
const fmt=new Intl.NumberFormat('es-ES',{maximumFractionDigits:1});
export default function VidaErasmusChart({destinos}:{destinos:Destino[]}){
 const datos=EJES_VIDA.map(e=>({eje:e.eje,...Object.fromEntries(destinos.map((d,i)=>[`d${i}`,d.vidaErasmus?100*d.vidaErasmus[e.campo]/e.max:null]))}));
 const disponibles=destinos.map((d,i)=>d.vidaErasmus&&EJES_VIDA.every(e=>Number.isFinite(d.vidaErasmus![e.campo]))?i:-1).filter(i=>i>=0);
 const [resaltado,setResaltado]=useState<string|null>(null);
 const activo=disponibles.find(i=>claveRadar(destinos[i])===resaltado)??null;
 return <section className="space-y-4 rounded-2xl border border-zinc-700 p-5"><h3 className="text-xl font-semibold">Vida Erasmus</h3>
 <p className="text-sm text-zinc-400">Escenario de demostración. Radar de afinidad: cada indicador se normaliza de 0 a 100 usando los máximos fijos del dataset; la tabla muestra las unidades originales.</p>
 {disponibles.length>0?<><SelectorRadar destinos={destinos} disponibles={disponibles} activo={activo} cambiar={i=>setResaltado(i===null?null:claveRadar(destinos[i]))}/><div className="h-[320px] w-full"><ResponsiveContainer width="100%" height="100%"><RadarChart data={datos} outerRadius="68%"><PolarGrid stroke="#71717a"/><PolarAngleAxis dataKey="eje" tick={{fill:'#a1a1aa',fontSize:12}}/><PolarRadiusAxis domain={[0,100]} tick={{fontSize:10,fill:'#a1a1aa'}}/>{ordenRadar(disponibles,activo).map(i=><Radar key={i} dataKey={`d${i}`} name={destinos[i].universidad} stroke={colorAlternativa(i)} fill={colorAlternativa(i)} {...estiloRadar(i,activo,.13)} isAnimationActive={false}/>)}</RadarChart></ResponsiveContainer></div>
 <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="border-b border-zinc-700"><th className="p-2 text-left">Indicador</th>{destinos.map((d,i)=><th key={i} title={d.universidad} className="p-2 text-right break-words" style={{color:colorAlternativa(i)}}>{d.universidad}</th>)}</tr></thead><tbody>{EJES_VIDA.map(e=><tr key={e.campo} className="border-b border-zinc-800"><th className="p-2 text-left font-normal">{e.eje}<span className="block text-xs text-zinc-400">{e.unidad}</span></th>{destinos.map((d,i)=><td key={i} className="p-2 text-right tabular-nums">{d.vidaErasmus?fmt.format(d.vidaErasmus[e.campo]):'—'}</td>)}</tr>)}</tbody></table></div></>:<p className="text-sm text-zinc-400">Sin datos. Importa los complementos en la máquina virtual.</p>}
 </section>;
}
