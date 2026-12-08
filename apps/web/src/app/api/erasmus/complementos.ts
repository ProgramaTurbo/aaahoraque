import type { Pool } from 'pg';
import type { VidaErasmus, DelitoDemo, ZonaDemo, SeguridadDemo } from '../../erasmus/datosComplementos';
import { EJES_VIDA } from '../../erasmus/datosComplementos';
async function existe(pool: Pool, nombre: string) {
  const r = await pool.query<{ tabla: string | null }>('SELECT to_regclass($1)::text AS tabla',[`erasmus_demo.${nombre}`]);
  return !!r.rows[0]?.tabla;
}
export async function cargarVidaErasmus(pool: Pool): Promise<Map<string,VidaErasmus>> {
  const mapa=new Map<string,VidaErasmus>();
  if (!await existe(pool,'vida_erasmus')) return mapa;
  const {rows}=await pool.query<Record<string,unknown>>(`SELECT destino_id,bares_pubs_km2,ocio_nocturno_10000,erasmus_1000_estudiantes,eventos_mes,integracion_pct FROM erasmus_demo.vida_erasmus WHERE procedencia='synthetic'`);
  for(const r of rows) {
    const v=Object.fromEntries(EJES_VIDA.map(e=>[e.campo,r[e.campo]==null?NaN:Number(r[e.campo])])) as VidaErasmus;
    if (typeof r.destino_id==='string' && EJES_VIDA.every(e=>Number.isFinite(v[e.campo])&&v[e.campo]>=0&&v[e.campo]<=e.max)) mapa.set(r.destino_id,v);
  }
  return mapa;
}
export async function cargarSeguridadDemo(pool: Pool, ids: string[]): Promise<Map<string,SeguridadDemo>> {
  const mapa=new Map<string,SeguridadDemo>();
  if(!ids.length) return mapa;
  const [mensual,zonas]=await Promise.all([
    existe(pool,'delitos_mensuales_simulados').then(ok=>ok?pool.query<DelitoDemo & {destino_id:string}>(`SELECT destino_id,to_char(mes,'YYYY-MM') AS mes,poblacion_simulada,delitos,robos_hurtos,agresiones,otros_delitos FROM erasmus_demo.delitos_mensuales_simulados WHERE procedencia='synthetic' AND destino_id=ANY($1::text[]) ORDER BY mes`,[ids]):null),
    existe(pool,'zonas_seguridad_simuladas').then(ok=>ok?pool.query<ZonaDemo & {destino_id:string}>(`SELECT destino_id,anio,zona,fila,columna,poblacion_simulada,delitos,robos_hurtos,agresiones,otros_delitos FROM erasmus_demo.zonas_seguridad_simuladas WHERE procedencia='synthetic' AND destino_id=ANY($1::text[]) ORDER BY anio,zona`,[ids]):null)
  ]);
  function entrada(id:string){let e=mapa.get(id);if(!e){e={mensual:[],zonas:[]};mapa.set(id,e);}return e;}
  for(const {destino_id,...r} of mensual?.rows??[]) if(r.poblacion_simulada>0&&r.delitos>=0) entrada(destino_id).mensual.push(r);
  for(const {destino_id,...r} of zonas?.rows??[]) if(r.poblacion_simulada>0&&r.delitos>=0&&r.fila>=0&&r.fila<3&&r.columna>=0&&r.columna<3) entrada(destino_id).zonas.push(r);
  return mapa;
}
