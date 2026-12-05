import { provinceDistance } from "./province-distance";

function ProvincePin() {
  return <svg viewBox="0 0 40 44" className="relative z-10 h-11 w-10 text-[var(--color-degree)]" aria-hidden="true">
    <path d="M20 41C16 34 5 24 5 16a15 15 0 1 1 30 0c0 8-11 18-15 25Z" fill="currentColor" stroke="var(--color-bg-card)" strokeWidth="2" />
    <circle cx="20" cy="16" r="5" fill="var(--color-bg-card)" />
  </svg>;
}

export function ProvinceMobilityRoute({ origin, destination }: { origin?: string | null; destination?: string | null }) {
  const distance = provinceDistance(origin, destination);
  const label = distance === undefined ? "Sin datos" : `${new Intl.NumberFormat("es-ES", { maximumFractionDigits: 0 }).format(distance)} km`;
  return <div className="rounded-xl border border-border bg-bg-card px-3 py-4">
    <div className="relative grid grid-cols-[1fr_auto_1fr] items-start gap-2">
      <div aria-hidden="true" className="absolute top-5 right-[16%] left-[16%] border-t-2 border-dashed border-control-border" />
      <div className="flex min-w-0 flex-col items-center gap-1 text-center">
        <ProvincePin />
        <p className="text-xs text-[var(--color-fg-dim)]">Provincia Origen</p>
        <p className="break-words font-semibold">{origin || "No indicada"}</p>
      </div>
      <div className="relative z-10 pt-1 text-center">
        <p className="rounded-full border border-border bg-bg-card px-3 py-1 font-display text-xl tabular-nums">{label}</p>
        <p className="mt-2 text-xs text-[var(--color-fg-dim)]">En línea recta</p>
      </div>
      <div className="flex min-w-0 flex-col items-center gap-1 text-center">
        <ProvincePin />
        <p className="text-xs text-[var(--color-fg-dim)]">Provincia Seleccionada</p>
        <p className="break-words font-semibold">{destination || "Sin datos"}</p>
      </div>
    </div>
    <p className="mt-3 text-center text-xs text-[var(--color-fg-dim)]">Distancia orientativa entre referencias provinciales, no entre domicilios o facultades.</p>
  </div>;
}
