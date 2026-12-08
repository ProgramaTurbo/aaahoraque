"use client";

import { useEffect, useState } from "react";
import { travelHours, travelModes, travelStatusLabel, type CapitalTravel } from "./capital-travel-data";

export function ProvinceTravelTimes({ origin, destination }: { origin?: string | null; destination?: string | null }) {
  const key = JSON.stringify([origin, destination]);
  const [result, setResult] = useState<{ key: string; data: CapitalTravel | null; failed: boolean } | null>(null);
  useEffect(() => {
    if (!origin || !destination) return;
    const controller = new AbortController();
    const params = new URLSearchParams({ origin, destination });
    void fetch(`/api/degrees/capital-travel?${params}`, { signal: controller.signal }).then(async response => {
      if (!response.ok) throw new Error("Consulta no disponible");
      const body = await response.json() as { data: CapitalTravel | null };
      if (!controller.signal.aborted) setResult({ key, data: body.data, failed: false });
    }).catch(() => {
      if (!controller.signal.aborted) setResult({ key, data: null, failed: true });
    });
    return () => controller.abort();
  }, [origin, destination, key]);
  const current = result?.key === key ? result : null;
  const loading = Boolean(origin && destination && !current);
  return <div className="space-y-2" aria-label="Tiempos de transporte entre capitales" aria-busy={loading}>
    <p className="text-xs text-[var(--color-fg-dim)]">Tiempo entre capitales · simulado</p>
    {travelModes.map(({ mode, emoji, label }) => {
      const time = current?.data?.times.find(item => item.mode === mode);
      const description = loading ? "Consultando tiempo" : travelStatusLabel(time?.status);
      return <div key={mode} className="flex items-center justify-between gap-4 rounded-xl border border-border bg-bg-card px-4 py-3" title={description}>
        <span className="flex items-center gap-2"><span aria-hidden="true" className="text-xl">{emoji}</span><span>{label}</span></span>
        <span className="font-display text-xl tabular-nums" aria-label={`${label}: ${travelHours(time?.durationMinutes)}. ${description}`}>{travelHours(time?.durationMinutes)}</span>
      </div>;
    })}
    <p className="sr-only" aria-live="polite">
      {current?.failed ? "No se pueden consultar los tiempos." : !origin ? "Indica tu provincia de origen." : !destination ? "Selecciona una provincia." : current?.data ? `${current.data.originCapital} → ${current.data.destinationCapital}. —: trayecto sin tiempo modelado.` : loading ? "Consultando…" : "Sin datos para estas provincias."}
    </p>
  </div>;
}
