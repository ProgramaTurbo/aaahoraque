export type VidaErasmus = {
  bares_pubs_km2: number; ocio_nocturno_10000: number;
  erasmus_1000_estudiantes: number; eventos_mes: number; integracion_pct: number;
};
export const EJES_VIDA = [
  { campo: 'bares_pubs_km2', eje: 'Bares y pubs', unidad: 'locales/km²', max: 30 },
  { campo: 'ocio_nocturno_10000', eje: 'Ocio nocturno', unidad: 'locales/10.000 hab.', max: 8 },
  { campo: 'erasmus_1000_estudiantes', eje: 'Comunidad', unidad: 'Erasmus/1.000 estudiantes', max: 120 },
  { campo: 'eventos_mes', eje: 'Actividades', unidad: 'eventos/mes', max: 24 },
  { campo: 'integracion_pct', eje: 'Integración', unidad: '%', max: 100 },
] as const;
export const PREFERENCIAS_VIDA = ['indiferente','fiesta','social','actividades','equilibrado'] as const;
export type PreferenciaVida = typeof PREFERENCIAS_VIDA[number];
export function afinidadVida(v: VidaErasmus | null | undefined, p: string): number | null {
  if (!v || p === 'indiferente') return null;
  const vals = EJES_VIDA.map(e => Number.isFinite(v[e.campo]) && v[e.campo]>=0 ? Math.min(1,v[e.campo]/e.max) : null);
  const indices = p==='fiesta'?[0,1]:p==='social'?[2,4]:p==='actividades'?[3]:p==='equilibrado'?[0,1,2,3,4]:[];
  if (!indices.length || indices.some(i=>vals[i]===null)) return null;
  return indices.reduce((s,i)=>s+vals[i]!,0)/indices.length;
}
export type DelitoDemo = { mes: string; poblacion_simulada: number; delitos: number; robos_hurtos: number; agresiones: number; otros_delitos: number };
export type ZonaDemo = Omit<DelitoDemo,'mes'> & { anio: number; zona: string; fila: number; columna: number };
export type SeguridadDemo = { mensual: DelitoDemo[]; zonas: ZonaDemo[] };
export const tasaMensualZona = (z: ZonaDemo) => 1000*z.delitos/(12*z.poblacion_simulada);
export const colorTasa = (n: number) => n < 2.5 ? '#16a34a' : n < 4.5 ? '#eab308' : '#dc2626';
