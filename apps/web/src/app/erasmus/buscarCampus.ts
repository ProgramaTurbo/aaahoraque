/** Localización automática: una coincidencia ambigua devuelve null, nunca el centro urbano. */
export type UbicacionUniversidad = {
  nombre: string; lat: number; lon: number; fuenteUrl: string; tipo: 'campus' | 'universidad';
};
export type ConsultaUniversidad = {
  universidad: string; pais: string; ciudad: string | null; iso: string | null;
  centro: { lat: number; lon: number } | null;
};
type Texto = { value?: string };
type Claim = { rank?: string; qualifiers?: Record<string, unknown>; mainsnak?: { datavalue?: { value?: unknown } } };
type Entidad = { labels?: Record<string, Texto>; aliases?: Record<string, Texto[]>; claims?: Record<string, Claim[]> };
type Hallazgo = { id: string; label?: string };
const normalizar = (s: string) => s.toLowerCase().replace(/ß/g, 'ss').replace(/ø/g, 'o').replace(/ł/g, 'l')
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const PAISES: Record<string, string> = {
  alemania:'DE',austria:'AT',belgica:'BE',bulgaria:'BG',chipre:'CY',croacia:'HR',dinamarca:'DK',eslovaquia:'SK',eslovenia:'SI',espana:'ES',
  estonia:'EE',finlandia:'FI',francia:'FR',grecia:'GR',holanda:'NL','paises bajos':'NL',hungria:'HU',irlanda:'IE','irlanda eire':'IE',
  islandia:'IS',italia:'IT',letonia:'LV',lituania:'LT',luxemburgo:'LU',malta:'MT',noruega:'NO',polonia:'PL',portugal:'PT',
  'reino unido':'GB','republica checa':'CZ',chequia:'CZ',rumania:'RO',serbia:'RS',suecia:'SE',suiza:'CH',turquia:'TR',macedonia:'MK',
  'macedonia del norte':'MK',albania:'AL','bosnia y herzegovina':'BA',montenegro:'ME',georgia:'GE',ucrania:'UA',kosovo:'XK',armenia:'AM',
  azerbaiyan:'AZ',moldavia:'MD',liechtenstein:'LI',bielorrusia:'BY',rusia:'RU',israel:'IL',
};
const IDS_PAIS: Record<string,string> = {
  DE:'Q183',AT:'Q40',BE:'Q31',BG:'Q219',CY:'Q229',HR:'Q224',DK:'Q35',SK:'Q214',SI:'Q215',ES:'Q29',EE:'Q191',FI:'Q33',FR:'Q142',
  GR:'Q41',NL:'Q55',HU:'Q28',IE:'Q27',IS:'Q189',IT:'Q38',LV:'Q211',LT:'Q37',LU:'Q32',MT:'Q233',NO:'Q20',PL:'Q36',PT:'Q45',
  GB:'Q145',CZ:'Q213',RO:'Q218',RS:'Q403',SE:'Q34',CH:'Q39',TR:'Q43',MK:'Q221',AL:'Q222',BA:'Q225',ME:'Q236',GE:'Q230',UA:'Q212',
  XK:'Q1246',AM:'Q399',AZ:'Q227',MD:'Q217',LI:'Q347',BY:'Q184',RU:'Q159',IL:'Q801',
};
const IDIOMAS: Record<string,string> = {
  DE:'de',AT:'de',FR:'fr',BE:'fr',IT:'it',PT:'pt',PL:'pl',RO:'ro',CZ:'cs',SK:'sk',HU:'hu',GR:'el',TR:'tr',NL:'nl',SE:'sv',NO:'no',
  DK:'da',FI:'fi',EE:'et',LV:'lv',LT:'lt',BG:'bg',HR:'hr',SI:'sl',ES:'es',
};
// Cola compartida por los tres destinos, sin peticiones al escribir ni al abrir el mapa.
let cola: Promise<void> = Promise.resolve();
let ultimaPeticion = 0;
const cache = new Map<string,Promise<UbicacionUniversidad|null>>();
function consultar<T>(params:Record<string,string>):Promise<T> {
  const peticion = cola.then(async()=>{
    const espera=Math.max(0,350-(Date.now()-ultimaPeticion));
    if(espera) await new Promise(resolve=>setTimeout(resolve,espera));
    ultimaPeticion=Date.now();
    const url=new URL('https://www.wikidata.org/w/api.php');
    Object.entries({format:'json',origin:'*',...params}).forEach(([k,v])=>url.searchParams.set(k,v));
    const respuesta=await fetch(url,{
      headers:{'Api-User-Agent':'Aaahoraque-Erasmus/1.1 (academic decision support; university location)'},
      credentials:'omit',signal:AbortSignal.timeout(7000),
    });
    if(!respuesta.ok) throw new Error('No se pudo consultar la ubicación de la universidad');
    const datos=await respuesta.json() as T & {error?:unknown};
    if(!datos||typeof datos!=='object'||datos.error) throw new Error('Respuesta de localización no disponible');
    return datos;
  });
  cola=peticion.then(()=>undefined,()=>undefined);
  return peticion;
}
// Quita únicamente el país del final, incluso cuando contiene paréntesis: Irlanda (Eire).
function nombreSinPais(nombre:string,pais:string):string {
  const texto=nombre.trim();if(!texto.endsWith(')')) return texto;
  let profundidad=0;
  for(let i=texto.length-1;i>=0;i--){
    if(texto[i]===')') profundidad++;
    else if(texto[i]==='('&&--profundidad===0){
      return normalizar(texto.slice(i+1,-1))===normalizar(pais)?texto.slice(0,i).trim():texto;
    }
  }
  return texto;
}
function claimsVigentes(claims:Claim[]=[]):Claim[]{
  const vigentes=claims.filter(c=>c.rank!=='deprecated'&&!c.qualifiers?.P582);
  const preferidas=vigentes.filter(c=>c.rank==='preferred');return preferidas.length?preferidas:vigentes;
}
function distanciaKm(a:{lat:number;lon:number},b:{lat:number;lon:number}):number{
  const r=Math.PI/180;
  const x=Math.sin((b.lat-a.lat)*r/2)**2+Math.cos(a.lat*r)*Math.cos(b.lat*r)*Math.sin((b.lon-a.lon)*r/2)**2;
  return 6371*2*Math.atan2(Math.sqrt(x),Math.sqrt(Math.max(0,1-x)));
}
function coordenadaUnica(entidad:Entidad):{lat:number;lon:number}|null{
  const puntos:{lat:number;lon:number}[]=[];
  for(const claim of claimsVigentes(entidad.claims?.P625)){
    const v=claim.mainsnak?.datavalue?.value as {latitude?:unknown;longitude?:unknown;globe?:string;precision?:number}|undefined;
    if(!v||typeof v.latitude!=='number'||typeof v.longitude!=='number'||!Number.isFinite(v.latitude)||!Number.isFinite(v.longitude)
      ||Math.abs(v.latitude)>=84||Math.abs(v.longitude)>180
      ||(v.globe&&v.globe!=='http://www.wikidata.org/entity/Q2'&&v.globe!=='https://www.wikidata.org/entity/Q2')
      ||(v.precision!==undefined&&v.precision>0.001)) continue;
    const punto={lat:v.latitude,lon:v.longitude};
    if(!puntos.some(p=>distanciaKm(p,punto)<0.075)) puntos.push(punto);
  }
  return puntos.length===1?puntos[0]:null;
}
const FUNCIONALES=new Set(['de','del','di','da','do','des','du','din','of','the','for','fur','and','et','in','an','zu']);
const firma=(nombre:string)=>normalizar(nombre).split(' ').filter(x=>!FUNCIONALES.has(x)).sort().join(' ');
function coincide(nombre:string,candidato:string):boolean{
  const a=normalizar(nombre),b=normalizar(candidato);
  if(a===b)return true;
  // Sin coincidencia difusa: conservar términos que distinguen universidad, facultad y campus.
  return a.split(' ').length>=3&&b.split(' ').length>=3&&firma(a)===firma(b);
}
async function resolver(entrada:ConsultaUniversidad):Promise<UbicacionUniversidad|null>{
  const iso=PAISES[normalizar(entrada.pais)]??entrada.iso?.toUpperCase()??'';
  const paisId=IDS_PAIS[iso],consulta=nombreSinPais(entrada.universidad,entrada.pais);
  if(!paisId||consulta.length<4)return null;
  const idiomaLocal=IDIOMAS[iso]??'en';
  const idiomas=[...new Set([idiomaLocal,'en','es'])].slice(0,2);
  const campusSolicitado=/\bcampus\b/u.test(normalizar(consulta));
  for(const idioma of idiomas){
    const {search=[]}=await consultar<{search?:Hallazgo[]}>({action:'wbsearchentities',search:consulta,language:idioma,uselang:'es',type:'item',limit:'8'});
    const ids=[...new Set(search.map(s=>s.id).filter(id=>/^Q\d+$/.test(id)))];
    if(!ids.length)continue;
    const {entities={}}=await consultar<{entities?:Record<string,Entidad>}>({action:'wbgetentities',ids:ids.join('|'),props:'labels|aliases|claims'});
    const posibles:UbicacionUniversidad[]=[];
    for(const id of ids){
      const e=entities[id];if(!e)continue;
      const paises=claimsVigentes(e.claims?.P17).map(c=>(c.mainsnak?.datavalue?.value as {id?:string}|undefined)?.id);
      if(!paises.includes(paisId))continue;
      const etiquetas=Object.values(e.labels??{}).map(v=>v.value).filter((v):v is string=>!!v);
      const nombres=[...etiquetas,...Object.values(e.aliases??{}).flat().map(v=>v.value).filter((v):v is string=>!!v)];
      const nombreCoincidente=nombres.find(n=>coincide(consulta,n));if(!nombreCoincidente)continue;
      // Un alias de campus en una ficha general no prueba dónde está ese campus.
      if(campusSolicitado&&!etiquetas.some(n=>/\bcampus\b/u.test(normalizar(n))))continue;
      const punto=coordenadaUnica(e);if(!punto)continue;
      if(entrada.centro&&distanciaKm(entrada.centro,punto)>50)continue;
      posibles.push({nombre:e.labels?.es?.value??e.labels?.[idiomaLocal]?.value??e.labels?.en?.value??nombreCoincidente,
        ...punto,fuenteUrl:`https://www.wikidata.org/wiki/${id}`,tipo:campusSolicitado?'campus':'universidad'});
    }
    if(posibles.length===1)return posibles[0];
    if(posibles.length>1)return null;
  }
  return null;
}
/** Al recibir alternativas, sin necesidad de abrir el mapa. Fallos de red no se almacenan. */
export function localizarUniversidad(entrada:ConsultaUniversidad):Promise<UbicacionUniversidad|null>{
  const clave=JSON.stringify([entrada.universidad,entrada.pais,entrada.ciudad,entrada.iso,entrada.centro]);
  const previa=cache.get(clave);if(previa)return previa;
  const resultado=resolver(entrada).catch(error=>{cache.delete(clave);throw error;});
  if(cache.size>=100)cache.delete(cache.keys().next().value as string);
  cache.set(clave,resultado);return resultado;
}
