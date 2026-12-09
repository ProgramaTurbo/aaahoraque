import { analizarEntorno, sectoresVigentes, type PuntoGeo } from "./entornoCampus";
import { normalizarGeo, poligonoSector } from "./ubicacionesErasmus";
import type { ZonaDemo } from "./datosComplementos";

export type CampusSimulado = PuntoGeo & {
  nombre: string; tipo: "simulada"; fuenteUrl: null;
};

// La misma universidad y país generan el mismo escenario. No depende del usuario,
// de las preferencias ni de la incidencia de los sectores.
function semilla(texto: string): number {
  let h = 2166136261;
  for (let i = 0; i < texto.length; i++) h = Math.imul(h ^ texto.charCodeAt(i), 16777619);
  return h >>> 0;
}

export function simularCampus(universidad: string, pais: string, centro: PuntoGeo, zonas: ZonaDemo[]): CampusSimulado {
  const sectores = sectoresVigentes(zonas).sort((a, b) => a.fila - b.fila || a.columna - b.columna);
  const hash = semilla(`${normalizarGeo(universidad)}|${normalizarGeo(pais)}`);
  const resultado = (p: PuntoGeo): CampusSimulado => ({
    nombre: universidad, lat: p.lat, lon: p.lon, tipo: "simulada", fuenteUrl: null,
  });
  if (!sectores.length) return resultado(centro);
  // Escoger el centro de una celda válida da margen al círculo de 1 km.
  // Se comprueba la cobertura con la misma geometría que utiliza el mapa.
  let mejor: PuntoGeo = centro, cobertura = -1;
  for (let i = 0; i < sectores.length; i++) {
    const z = sectores[(hash + i) % sectores.length];
    const vertices = poligonoSector(centro.lat, centro.lon, z.fila, z.columna);
    const punto = {
      lat: vertices.reduce((s, v) => s + v[0], 0) / vertices.length,
      lon: vertices.reduce((s, v) => s + v[1], 0) / vertices.length,
    };
    const analisis = analizarEntorno(centro, punto, sectores);
    if (analisis.exposicion !== null) return resultado(punto);
    if (analisis.cobertura > cobertura) { mejor = punto; cobertura = analisis.cobertura; }
  }
  // Si faltan zonas, mantener el pin y declarar cobertura insuficiente en el KPI.
  return resultado(mejor);
}
