// A, B y C identifican alternativas alfabeticas, no puestos de una clasificacion.
const COLORES = ["#38bdf8", "#c084fc", "#34d399"] as const;
export const colorAlternativa = (indice: number) => COLORES[indice % COLORES.length];
export const letraAlternativa = (indice: number) => String.fromCharCode(65 + indice);
