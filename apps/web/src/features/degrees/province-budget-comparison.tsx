"use client";

import { useEffect, useState } from "react";
import type { OrientationProfile } from "./orientation-profile";
import { budgetReference, viabilityMoney as money } from "./offering-viability-data";
import { monthlyLivingComparison, livingCostBreakdown, type LivingCost } from "./living-cost-data";

const number = new Intl.NumberFormat("es-ES", { maximumFractionDigits: 2 });

function LivingCostDonut({ data }: { data: LivingCost }) {
  const [active, setActive] = useState<string | null>(null);
  const categories = livingCostBreakdown(data);
  if (!categories) return <p className="text-sm">Desglose no disponible.</p>;
  const highlighted = categories.find(c => c.key === active);
  const circumference = 2 * Math.PI * 78;
  const offsets = categories.map((_,index) => categories.slice(0,index).reduce((sum,c) => sum + c.percent,0));
  return <div className="flex flex-wrap items-center justify-center gap-5">
    <div className="relative size-60 shrink-0">
      <svg viewBox="0 0 220 220" className="size-full" aria-label="Desglose mensual del coste de vida">
        {categories.filter(c => c.amount > 0).map(c => {
          const index = categories.findIndex(category => category.key === c.key);
          return <circle key={c.key} cx="110" cy="110" r="78" fill="none" stroke={c.color} strokeWidth={active === c.key ? 32 : 27}
            strokeDasharray={`${circumference * c.percent / 100} ${circumference}`} strokeDashoffset={-circumference * offsets[index] / 100}
            transform="rotate(-90 110 110)" opacity={active && active !== c.key ? 0.4 : 1}
            className="cursor-pointer transition-[opacity,stroke-width] focus:outline-none" tabIndex={0} role="button"
            aria-label={`${c.label}: ${number.format(c.percent)} %, ${money.format(c.amount)} al mes`}
            onMouseEnter={() => setActive(c.key)} onMouseLeave={() => setActive(null)} onFocus={() => setActive(c.key)} onBlur={() => setActive(null)}
            onClick={() => setActive(c.key)} onKeyDown={e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setActive(c.key); } }} />;
        })}
      </svg>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-12 text-center" aria-live="polite">
        <p className="text-xs text-[var(--color-fg-dim)]">{highlighted?.label ?? "Coste mensual"}</p>
        <p className="mt-1 font-display text-3xl tabular-nums">{highlighted ? `${number.format(highlighted.percent)} %` : money.format(data.monthlyTotal)}</p>
        <p className="mt-1 text-sm font-semibold tabular-nums">{highlighted ? `${money.format(highlighted.amount)}/mes` : "estimado"}</p>
      </div>
    </div>
    <ul className="space-y-2 text-xs">
      {categories.map(c => <li key={c.key}><button type="button" className="flex items-center gap-2 rounded px-1 py-1 text-left hover:bg-current/5 focus-visible:outline-2 focus-visible:outline-offset-2"
        onMouseEnter={() => setActive(c.key)} onMouseLeave={() => setActive(null)} onFocus={() => setActive(c.key)} onBlur={() => setActive(null)} onClick={() => setActive(c.key)}>
        <span className="size-3 shrink-0 rounded-sm" style={{ backgroundColor: c.color }} aria-hidden="true" />{c.label}
      </button></li>)}
    </ul>
  </div>;
}

export function ProvinceBudgetComparison({ province, profile }: { province?: string | null; profile: OrientationProfile }) {
  const [result, setResult] = useState<{ province: string; data: LivingCost | null; failed: boolean } | null>(null);
  useEffect(() => {
    if (!province) return;
    const controller = new AbortController();
    void fetch(`/api/degrees/living-costs?${new URLSearchParams({ province })}`, { signal: controller.signal }).then(async response => {
      if (!response.ok) throw Error("Consulta no disponible");
      const body = await response.json() as { data: LivingCost | null };
      if (!controller.signal.aborted) setResult({ province, data: body.data, failed: false });
    }).catch(() => { if (!controller.signal.aborted) setResult({ province, data: null, failed: true }); });
    return () => controller.abort();
  }, [province]);
  const current = result?.province === province ? result : null;
  const data = current?.data && livingCostBreakdown(current.data) ? current.data : null;
  const { budget, requirement } = budgetReference(profile, null);
  const comparison = monthlyLivingComparison(budget, data?.monthlyTotal ?? null);
  const difference = comparison.difference;
  return <div className="mx-auto max-w-5xl space-y-3">
    <div className="grid items-center gap-6 xl:grid-cols-2">
      <div className="grid grid-cols-2 divide-x divide-border rounded-xl border border-border bg-bg-card p-4 text-center">
        <div className="flex flex-col justify-center gap-3 px-2">
          <p className="font-semibold">Tu presupuesto</p>
          <p className="font-display text-3xl tabular-nums">{budget === null ? "—" : money.format(budget)}</p>
          <p className="text-xs text-[var(--color-fg-dim)]">Mensual</p>
          {requirement === "mandatory" && <p className="text-xs">Límite obligatorio declarado</p>}
        </div>
        <div className="space-y-3 px-2">
          <p className="font-semibold">Coste de vida · {province || "Provincia sin seleccionar"}</p>
          <p className="font-display text-3xl tabular-nums">{comparison.monthly === null ? "—" : money.format(comparison.monthly)}</p>
          <p className="text-xs text-[var(--color-fg-dim)]">Estimación mensual</p>
          {difference !== null && <p className={`rounded-lg border px-2 py-2 text-xs font-semibold ${difference >= 0 ? "border-emerald-500/40 bg-emerald-500/10" : "border-amber-500/40 bg-amber-500/10"}`}>
            {difference > 0 ? `${money.format(difference)} de margen` : difference === 0 ? "Coincide con tu presupuesto" : `Faltarían ${money.format(-difference)}`}
          </p>}
        </div>
      </div>
      <div>
        {data ? <LivingCostDonut key={province} data={data} /> : <p className="py-10 text-center text-sm text-[var(--color-fg-dim)]" role="status">
          {current?.failed ? "No se pueden consultar los costes." : !province ? "Selecciona una provincia para ver el desglose." : !current ? "Consultando costes…" : "Sin costes disponibles para esta provincia."}
        </p>}
      </div>
    </div>
  </div>;
}
