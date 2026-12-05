export const travelModes = [
  { mode: "car", label: "Coche", emoji: "🚗" },
  { mode: "train", label: "Tren", emoji: "🚆" },
  { mode: "plane", label: "Avión", emoji: "✈️" },
] as const;
export type CapitalTravel = {
  originCapital: string; destinationCapital: string; dataKind: "synthetic";
  times: { mode: string; durationMinutes: number | null; status: string }[];
};
export function travelHours(minutes?: number | null) {
  return minutes === null || minutes === undefined || !Number.isFinite(minutes) || minutes < 0
    ? "—" : `${new Intl.NumberFormat("es-ES", { maximumFractionDigits: 2 }).format(minutes / 60)} h`;
}
export function travelStatusLabel(status?: string) {
  switch (status) {
    case "simulated_unverified": return "Tiempo simulado; conexión sin verificar";
    case "same_capital": return "Misma capital, sin desplazamiento";
    case "requires_sea_or_border": return "Trayecto con mar o frontera no modelado";
    case "no_air_leg": return "Mismo aeropuerto de referencia; vuelo no modelado";
    case "air_connection_unmodeled": return "Conexión aérea no modelada";
    default: return "Sin tiempo disponible";
  }
}
