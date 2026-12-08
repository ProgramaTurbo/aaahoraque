"use client";
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Map as LeafletMap } from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { type CiudadGeo, ciudadesPais, buscarCiudades, sugerirCiudad, poligonoSector } from './ubicacionesErasmus';
import { type ZonaDemo, tasaMensualZona, colorTasa } from './datosComplementos';

type Lugar={nombre:string;lat:number;lon:number};
const fmt=new Intl.NumberFormat('es-ES',{maximumFractionDigits:1});
const lugar=(c:CiudadGeo):Lugar=>({nombre:`${c[0]} (${c[1]})`,lat:c[2],lon:c[3]});
// Catálogo local descargado una vez; no peticiones externas de búsqueda.
let cache:Promise<CiudadGeo[]>|null=null;
function cargarCiudades(){if(!cache)cache=fetch('/erasmus/ciudades_geonames.json').then(r=>{if(!r.ok)throw Error('Catálogo no instalado');return r.json() as Promise<CiudadGeo[]>;}).catch(e=>{cache=null;throw e;});return cache;}


function Plano({centro,zonas}:{centro:Lugar;zonas:ZonaDemo[]}){
 const div=useRef<HTMLDivElement>(null), mapa=useRef<LeafletMap|null>(null);
 const [error,setError]=useState('');
 useEffect(()=>{
  let activo=true;let frame:number|null=null;setError('');
  import('leaflet').then(L=>{
   if(!activo||!div.current)return;
   const m=L.map(div.current,{scrollWheelZoom:false,zoomControl:true,attributionControl:true});mapa.current=m;
   const url=process.env.NEXT_PUBLIC_ERASMUS_TILE_URL||'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
   L.tileLayer(url,{maxZoom:19,updateWhenIdle:true,updateWhenZooming:false,attribution:'&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a>',referrerPolicy:'strict-origin-when-cross-origin'}).on('tileerror',()=>{if(activo)setError('No se han podido cargar algunos mosaicos del mapa. Comprueba Internet.');}).addTo(m);
   L.control.scale({imperial:false}).addTo(m);
   const capa=L.featureGroup().addTo(m);
   for(const z of zonas){
    if(z.poblacion_simulada<=0)continue;
    const tasa=tasaMensualZona(z),color=colorTasa(tasa);
    const p=L.polygon(poligonoSector(centro.lat,centro.lon,z.fila,z.columna),{color,weight:2,fillColor:color,fillOpacity:.36}).addTo(capa);
    const content=document.createElement('div');
    content.textContent=`Sector ficticio ${z.zona} · ${fmt.format(tasa)} delitos/1.000 hab./mes · media ${fmt.format(z.delitos/12)} delitos/mes · robos ${fmt.format(z.robos_hurtos/12)}/mes · agresiones ${fmt.format(z.agresiones/12)}/mes. Simulación, no dato policial.`;
    const label=document.createElement('span');label.textContent=`${z.zona} · ${fmt.format(tasa)} / 1.000 hab.`;p.bindTooltip(label);
    p.bindPopup(content);p.on('mouseover',()=>p.setStyle({fillOpacity:.55,weight:3}));p.on('mouseout',()=>p.setStyle({fillOpacity:.36,weight:2}));
   }
   if(capa.getLayers().length)m.fitBounds(capa.getBounds(),{padding:[18,18],maxZoom:13});else m.setView([centro.lat,centro.lon],12);
   frame=requestAnimationFrame(()=>{if(activo)m.invalidateSize();});
  }).catch(()=>{if(activo)setError('No se pudo iniciar Leaflet. Comprueba que esté instalado.');});
  return ()=>{activo=false;if(frame!==null)cancelAnimationFrame(frame);mapa.current?.remove();mapa.current=null;};
 },[centro.lat,centro.lon,zonas]);
 return <div className="space-y-2"><div className="relative z-0 overflow-hidden rounded-xl border border-zinc-700" style={{height:440}}><div ref={div} className="h-full w-full bg-zinc-800" aria-label={`Plano de ${centro.nombre} con sectores de demostración`}/><div className="pointer-events-none absolute left-12 top-3 z-[500] rounded bg-zinc-950/90 px-2 py-1 text-[10px] font-bold text-white">SIMULACIÓN · NO ES UN MAPA POLICIAL</div></div>{error&&<p className="text-xs text-amber-400">{error}</p>}</div>;
}

export default function MapaSeguridadCiudad({universidad,pais,ciudad,zonas}:{universidad:string;pais:string;ciudad:string|null;zonas:ZonaDemo[]}){
 const [catalogo,setCatalogo]=useState<CiudadGeo[]>([]),[cargando,setCargando]=useState(true),[centro,setCentro]=useState<Lugar|null>(null),[texto,setTexto]=useState(''),[lat,setLat]=useState(''),[lon,setLon]=useState(''),[manual,setManual]=useState(false);
 useEffect(()=>{let ok=true;cargarCiudades().then(c=>{if(ok)setCatalogo(c);}).catch(()=>{}).finally(()=>{if(ok)setCargando(false);});return()=>{ok=false;};},[]);
 const delPais=useMemo(()=>ciudadesPais(catalogo,pais),[catalogo,pais]);
 const sugerida=useMemo(()=>sugerirCiudad(delPais,ciudad,universidad),[delPais,ciudad,universidad]);
 const resultados=useMemo(()=>buscarCiudades(delPais,texto),[delPais,texto]);
 const zonasAnio=useMemo(()=>zonas.filter(z=>z.anio===Math.max(...zonas.map(z=>z.anio))),[zonas]);
 const la=lat.trim()!==''?Number(lat.replace(',','.')):NaN,lo=lon.trim()!==''?Number(lon.replace(',','.')):NaN;
 if(!zonasAnio.length)return <p className="text-sm text-zinc-400">No hay sectores disponibles para este destino.</p>;
 return <div className="space-y-3"><div className="flex flex-wrap items-center justify-between gap-2"><h4 className="font-semibold">Plano urbano · {centro?.nombre??ciudad??pais}</h4>{centro&&<button type="button" className="text-sm text-sky-400 underline" onClick={()=>setCentro(null)}>Cambiar ciudad</button>}</div>
 {!centro&&<div className="space-y-3 rounded-xl border border-zinc-700 p-4"><p className="text-sm text-zinc-400">Confirma la ciudad del campus antes de cargar el plano. El mapa muestra sectores ficticios de una zona central, no barrios reales.</p>
 {cargando?<p className="text-xs">Cargando catálogo local…</p>:sugerida?<button type="button" className="rounded-lg bg-blue-600 px-4 py-2 text-sm text-white" onClick={()=>setCentro(lugar(sugerida))}>Abrir mapa de {sugerida[0]}</button>:null}
 {catalogo.length>0?<><label className="block text-sm">Buscar otra ciudad <input value={texto} onChange={e=>setTexto(e.target.value)} placeholder={ciudad??'Nombre de ciudad'} className="mt-1 w-full rounded-lg border border-zinc-600 bg-zinc-900 p-2 text-white"/></label>{resultados.length>0&&<div className="max-h-40 overflow-auto rounded-lg border border-zinc-700">{resultados.map(c=><button type="button" key={`${c[0]}-${c[2]}-${c[3]}`} className="block w-full border-b border-zinc-800 p-2 text-left text-sm hover:bg-zinc-800" onClick={()=>setCentro(lugar(c))}>{c[0]} ({c[1]} · {c[4]})</button>)}</div>}</>:!cargando&&<p className="text-xs text-amber-400">Catálogo local no instalado. Ejecuta preparar_ciudades_erasmus.py o introduce coordenadas verificadas.</p>}
 <button type="button" className="text-sm text-sky-400 underline" onClick={()=>setManual(!manual)}>Introducir coordenadas manualmente</button>{manual&&<div className="space-y-2"><a href={`https://www.openstreetmap.org/search?query=${encodeURIComponent(`${ciudad??universidad}, ${pais}`)}`} target="_blank" rel="noopener noreferrer" className="text-sm text-sky-400 underline">Localizar la ciudad en OpenStreetMap</a><div className="grid grid-cols-2 gap-2"><input aria-label="Latitud" placeholder="Latitud" value={lat} onChange={e=>setLat(e.target.value)} className="w-full rounded border border-zinc-600 bg-zinc-900 p-2 text-white"/><input aria-label="Longitud" placeholder="Longitud" value={lon} onChange={e=>setLon(e.target.value)} className="w-full rounded border border-zinc-600 bg-zinc-900 p-2 text-white"/></div><button type="button" disabled={!(Math.abs(la)<84&&Math.abs(lo)<=180)} onClick={()=>setCentro({nombre:ciudad??'Ubicación indicada',lat:la,lon:lo})} className="rounded bg-blue-600 px-3 py-2 text-white disabled:opacity-40">Mostrar ubicación indicada</button></div>}</div>}
 {centro&&<><Plano centro={centro} zonas={zonasAnio}/><div className="flex flex-wrap gap-4 text-xs">{[["#16a34a","Baja: < 2,5"],["#eab308","Media: 2,5–< 4,5"],["#dc2626","Alta: ≥ 4,5"]].map(([c,t])=><span key={t} className="flex items-center gap-2"><span className="h-3 w-3 rounded" style={{backgroundColor:c}}/>{t}</span>)}</div><p className="text-xs text-zinc-400">Tasas ficticias medias mensuales por 1.000 habitantes, {zonasAnio[0].anio}. Colores con umbrales de demostración, no niveles de seguridad reales. Haz clic sobre un sector para ver sus cifras. Catálogo de coordenadas: <a className="underline" href="https://www.geonames.org/" target="_blank" rel="noopener noreferrer">GeoNames (CC BY 4.0)</a>. <a className="underline" href="https://www.openstreetmap.org/fixthemap" target="_blank" rel="noopener noreferrer">Notificar error del mapa base</a>.</p></>}
 </div>;
}
