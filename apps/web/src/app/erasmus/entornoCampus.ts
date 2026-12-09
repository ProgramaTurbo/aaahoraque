import { poligonoSector } from './ubicacionesErasmus';
import { colorTasa, tasaMensualZona, type ZonaDemo } from './datosComplementos';

export type PuntoGeo = { lat: number; lon: number };
type XY = [number, number];
export const RADIO_ENTORNO_M = 1000;
const N = 128;
const EPS = 1e-6;

export function sectoresVigentes(zonas: ZonaDemo[]): ZonaDemo[] {
  const validas = zonas.filter(z => Number.isInteger(z.anio) && Number.isInteger(z.fila) && Number.isInteger(z.columna)
    && z.fila>=0 && z.fila<3 && z.columna>=0 && z.columna<3
    && Number.isFinite(z.poblacion_simulada) && z.poblacion_simulada>0 && Number.isFinite(z.delitos) && z.delitos>=0);
  if (!validas.length) return [];
  const anio = Math.max(...validas.map(z=>z.anio));
  // Las celdas del escenario no deben contabilizarse dos veces.
  const unicas = new Map<string,ZonaDemo>();
  for (const z of validas) if(z.anio===anio) unicas.set(`${z.fila}|${z.columna}`,z);
  return [...unicas.values()];
}
const producto = (a:XY,b:XY,c:XY) => (b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
function area(p:XY[]):number { return Math.abs(p.reduce((s,a,i)=>{const b=p[(i+1)%p.length]; return s+a[0]*b[1]-b[0]*a[1];},0))/2; }
function cortar(p:XY[],a:XY,b:XY):XY[] {
  const resultado:XY[]=[];
  for(let i=0;i<p.length;i++){
    const u=p[i], v=p[(i+1)%p.length], du=producto(a,b,u), dv=producto(a,b,v);
    if(du>=-EPS)resultado.push(u);
    if((du>=-EPS)!==(dv>=-EPS)){
      const t=du/(du-dv);resultado.push([u[0]+t*(v[0]-u[0]),u[1]+t*(v[1]-u[1])]);
    }
  }
  return resultado;
}
function distanciaSegmento(a:XY,b:XY):number {
  const x=b[0]-a[0],y=b[1]-a[1],l=x*x+y*y;
  const t=l?Math.max(0,Math.min(1,-(a[0]*x+a[1]*y)/l)):0;
  return Math.hypot(a[0]+t*x,a[1]+t*y);
}
function distanciaPoligono(p:XY[]):number {
  let dentro=false, minimo=Infinity;
  for(let i=0;i<p.length;i++){
    const a=p[i],b=p[(i+1)%p.length];minimo=Math.min(minimo,distanciaSegmento(a,b));
    if((a[1]>0)!==(b[1]>0)&&0<(b[0]-a[0])*(-a[1])/(b[1]-a[1])+a[0])dentro=!dentro;
  }
  return dentro||minimo<EPS?0:minimo;
}
export function analizarEntorno(centro:PuntoGeo,campus:PuntoGeo,zonas:ZonaDemo[]) {
  // Proyección métrica local, adecuada para el entorno urbano de 1 km.
  // El mismo polígonoSector alimenta los cálculos y Leaflet.
  const escalaLon=111320*Math.cos(campus.lat*Math.PI/180);
  const circulo:XY[]=Array.from({length:N},(_,i)=>[RADIO_ENTORNO_M*Math.cos(2*Math.PI*i/N),RADIO_ENTORNO_M*Math.sin(2*Math.PI*i/N)]);
  const areaCirculo=area(circulo);
  let cubierta=0, roja=0, distanciaRoja=Infinity;
  const sectores:ZonaDemo[]=[];
  for(const z of sectoresVigentes(zonas)){
    const poligono:XY[]=poligonoSector(centro.lat,centro.lon,z.fila,z.columna).map(([lat,lon])=>[(lon-campus.lon)*escalaLon,(lat-campus.lat)*111320]);
    const distancia=distanciaPoligono(poligono);
    if(distancia===0)sectores.push(z);
    let inter=poligono;
    for(let i=0;i<N&&inter.length;i++)inter=cortar(inter,circulo[i],circulo[(i+1)%N]);
    const superficie=area(inter);cubierta+=superficie;
    if(colorTasa(tasaMensualZona(z))==='#dc2626'){roja+=superficie;distanciaRoja=Math.min(distanciaRoja,distancia);}
  }
  const cobertura=Math.max(0,Math.min(100,100*cubierta/areaCirculo));
  return { sectores, cobertura, // No presentar 0 % si no hay datos para todo el radio.
    exposicion:cobertura>=99.9?Math.max(0,Math.min(100,100*roja/areaCirculo)):null,
    distanciaRoja:Number.isFinite(distanciaRoja)?distanciaRoja:null };
}
