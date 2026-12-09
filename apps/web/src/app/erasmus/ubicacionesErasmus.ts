// Localizador offline: no utiliza geocodificacion masiva ni Nominatim.
// Formato de GeoNames: nombre, pais ISO, latitud, longitud, region, poblacion, alias.
export type CiudadGeo = [string,string,number,number,string,number,string[]];
const PAISES:Record<string,string>={alemania:'DE',austria:'AT',belgica:'BE',bulgaria:'BG',chipre:'CY',croacia:'HR',dinamarca:'DK',eslovaquia:'SK',eslovenia:'SI',espana:'ES',estonia:'EE',finlandia:'FI',francia:'FR',grecia:'GR',holanda:'NL','paises bajos':'NL',hungria:'HU',irlanda:'IE','irlanda eire':'IE',islandia:'IS',italia:'IT',letonia:'LV',lituania:'LT',luxemburgo:'LU',malta:'MT',noruega:'NO',polonia:'PL',portugal:'PT','reino unido':'GB','republica checa':'CZ',chequia:'CZ',rumania:'RO',serbia:'RS',suecia:'SE',suiza:'CH',turquia:'TR',macedonia:'MK','macedonia del norte':'MK',albania:'AL','bosnia y herzegovina':'BA',montenegro:'ME',georgia:'GE',ucrania:'UA',kosovo:'XK',armenia:'AM',moldavia:'MD',liechtenstein:'LI'};
export const normalizarGeo=(s:string)=>s.toLowerCase().replace(/ß/g,'ss').replace(/ø/g,'o').replace(/ł/g,'l').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const nombres=(c:CiudadGeo)=>[c[0],...c[6]].map(normalizarGeo).filter(Boolean);
export function ciudadesPais(ciudades:CiudadGeo[],pais:string){const iso=PAISES[normalizarGeo(pais)];return iso?ciudades.filter(c=>c[1]===iso):ciudades;}
export function buscarCiudades(ciudades:CiudadGeo[],texto:string):CiudadGeo[]{const q=normalizarGeo(texto);if(q.length<2)return [];return ciudades.map(c=>({c,score:nombres(c).some(n=>n===q)?2:nombres(c).some(n=>n.startsWith(q))?1:0})).filter(x=>x.score).sort((a,b)=>b.score-a.score||b.c[5]-a.c[5]).slice(0,12).map(x=>x.c);}
export function sugerirCiudad(ciudades:CiudadGeo[],ciudad:string|null,universidad:string):CiudadGeo|null{
 if(ciudad){const opciones=ciudad.split('/').map(normalizarGeo);const matches=ciudades.filter(c=>nombres(c).some(n=>opciones.includes(n)));if(matches.length===1)return matches[0];if(matches.length>1)return null;}
 // Referencia urbana del escenario; no representa la ubicación de la universidad.
 // Se prefiere el nombre coincidente más largo y se rechazan ambigüedades.
 const uni=` ${normalizarGeo(universidad)} `;
 const scores=ciudades.map(c=>({c,score:Math.max(0,...nombres(c).filter(n=>n.length>=5&&uni.includes(` ${n} `)).map(n=>n.length))})).filter(x=>x.score).sort((a,b)=>b.score-a.score);
 return scores.length&&(!scores[1]||scores[0].score>scores[1].score)?scores[0].c:null;
}

// Nueve polígonos ficticios, contiguos e irregulares, sobre unos 13,5 km.
// Escala fija de demostración: no depende de la universidad ni de sus preferencias.
// Mantienen el centro urbano de referencia; no son límites de barrios reales.
export function poligonoSector(lat:number,lon:number,fila:number,col:number):[number,number][]{
 const dlat=4.5/111.32,dlon=4.5/(111.32*Math.max(.1,Math.cos(lat*Math.PI/180)));
 function v(r:number,c:number):[number,number]{const dy=Math.sin(r*19+c*7)*.23;const dx=Math.cos(r*13+c*11)*.23;return [lat+(1.5-r+dy)*dlat,lon+(c-1.5+dx)*dlon];}
 return [v(fila,col),v(fila,col+1),v(fila+1,col+1),v(fila+1,col)];
}

