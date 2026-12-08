"use client";
import { Radar, RadarChart, PolarAngleAxis, PolarGrid, PolarRadiusAxis, ResponsiveContainer } from 'recharts';
import { EJES_VIDA, type VidaErasmus } from './datosComplementos';
import { colorAlternativa } from './coloresAlternativas';
import { EtiquetaAlternativa } from './ComparacionErasmus';
type Destino={universidad:string;pais:string;vidaErasmus?:VidaErasmus|null};
const fmt=new Intl.NumberFormat('es-ES',{maximumFractionDigits:1});
export default function VidaErasmusChart({destinos}:{destinos:Destino[]}){
 const datos=EJES_VIDA.map(e=>({eje:e.eje,...Object.fromEntries(destinos.map((d,i)=>[`d${i}`,d.vidaErasmus?100*d.vidaErasmus[e.campo]/e.max:null]))}));
 const disponibles=destinos.map((d,i)=>d.vidaErasmus?i:-1).filter(i=>i>=0);
 return <section className="space-y-4 rounded-2xl border border-zinc-700 p-5"><h3 className="text-xl font-semibold">Vida Erasmus</h3>
 <p className="text-sm text-zinc-400">Escenario de demostración. Radar de afinidad: cada indicador se normaliza de 0 a 100 usando los máximos fijos del dataset; la tabla muestra las unidades originales.</p>
 {disponibles.length>0?<><div className="flex flex-wrap gap-4">{destinos.map((d,i)=><span key={i} title={d.universidad}><EtiquetaAlternativa indice={i} nombre={d.universidad}/></span>)}</div><div className="h-[320px] w-full"><ResponsiveContainer width="100%" height="100%"><RadarChart data={datos} outerRadius="68%"><PolarGrid stroke="#71717a"/><PolarAngleAxis dataKey="eje" tick={{fill:'#a1a1aa',fontSize:12}}/><PolarRadiusAxis domain={[0,100]} tick={{fontSize:10,fill:'#a1a1aa'}}/>{disponibles.map(i=><Radar key={i} dataKey={`d${i}`} name={destinos[i].universidad} stroke={colorAlternativa(i)} fill={colorAlternativa(i)} fillOpacity={.13} isAnimationActive={false}/>)}</RadarChart></ResponsiveContainer></div>
 <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="border-b border-zinc-700"><th className="p-2 text-left">Indicador</th>{destinos.map((d,i)=><th key={i} title={d.universidad} className="p-2 text-right break-words" style={{color:colorAlternativa(i)}}>{d.universidad}</th>)}</tr></thead><tbody>{EJES_VIDA.map(e=><tr key={e.campo} className="border-b border-zinc-800"><th className="p-2 text-left font-normal">{e.eje}<span className="block text-xs text-zinc-400">{e.unidad}</span></th>{destinos.map((d,i)=><td key={i} className="p-2 text-right tabular-nums">{d.vidaErasmus?fmt.format(d.vidaErasmus[e.campo]):'—'}</td>)}</tr>)}</tbody></table></div></>:<p className="text-sm text-zinc-400">Sin datos. Importa los complementos en la máquina virtual.</p>}
 </section>;
}
