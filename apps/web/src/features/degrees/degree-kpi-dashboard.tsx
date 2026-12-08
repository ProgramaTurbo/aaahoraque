"use client";
import { useEffect, useState } from "react";
import { degreeField } from "./styles";
import { SelectedFacultiesMap } from "./selected-faculties-map";
import { OfferingViabilityComparison } from "./offering-viability-comparison";
import type { OrientationProfile } from "./orientation-profile";
import type { DegreeSummary } from "./types";
import { kpiDefinitions, type KpiCode } from "@/lib/degrees/kpi-model";
import { degreeColors, selectedDegreeOffers, scopeComparisonToSelectedOffers } from "./kpi-comparison-data";
import { KpiComparisonCharts } from "./kpi-comparison-charts";
import { DropoutEvolution } from "./dropout-evolution";
import { SelectedPercentageKpis } from "./selected-percentage-kpis";
import { SaveComparisonButton } from "./save-comparison-button";
import type { OfferingComparisonKpis } from "@/lib/degrees/kpi-repository";
import type { DegreeKpiResponse } from "@/lib/degrees/kpi-repository";

import { kpiValueText as valueText } from "@/lib/degrees/kpi-presentation";

const codes = Object.keys(kpiDefinitions) as KpiCode[];
function KpiCards({ data, selected }: { data: OfferingComparisonKpis; selected: ReturnType<typeof selectedDegreeOffers> }) {
  return <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
    {codes.map((code) => <article key={code} className="info-card info-card-degree space-y-3 p-4">
      <h4 className="text-sm font-semibold">{kpiDefinitions[code].name}</h4>
      <p className="text-xs">{data.source === "synthetic" ? "Datos sintéticos" : "Datos oficiales"} · Cohorte {data.referenceYear}</p>
      <div className="divide-y divide-border">{selected.map(({ degree, offering }, index) => {
        const snapshot = offering ? data.snapshots.find((s) => s.offeringId === offering.id && s.kpiCode === code) : undefined;
        return <section key={degree.id} aria-label={degree.name} className="space-y-1 py-3">
          <p className="text-xs font-semibold" style={{ color: degreeColors[index] }}>{degree.name}</p>
          <p className="font-display text-2xl">{valueText(snapshot)}</p>
          {offering ? <>
            <p className="text-xs">{offering.university.name} · {offering.center?.name ?? "Centro sin indicar"} · {offering.modality ?? "Modalidad sin indicar"}</p>
            {!snapshot && <p className="text-xs">Sin datos para esta cohorte</p>}
            {snapshot?.value === null && snapshot.reason && <p className="text-xs">{snapshot.reason}</p>}
          </> : <p className="text-xs">Sin oferta en esta provincia</p>}
        </section>;
      })}</div>
    </article>)}
  </div>;
}
export function DegreeComparisonResults({ data, degrees, selected }: {
  data: OfferingComparisonKpis; degrees: DegreeSummary["degree"][]; selected: ReturnType<typeof selectedDegreeOffers>;
}) {
  const scoped = scopeComparisonToSelectedOffers(data, selected);
  return <div className="space-y-6">
    <KpiCards data={scoped.data} selected={selected} />
    <div className="space-y-8 divide-y divide-control-border/50 [&>div:not(:first-child)]:pt-8">
      <div><KpiComparisonCharts data={scoped.data} offerings={scoped.offerings} degrees={degrees} code="duration" /></div>
      <div><SelectedPercentageKpis data={scoped.data} selected={selected} /></div>
      <div><DropoutEvolution data={scoped.data} selected={selected} /></div>
    </div>
  </div>;
}
export function DegreeKpiDashboard({ offerings, degrees, province, profile }: { offerings: DegreeSummary[]; degrees: DegreeSummary["degree"][]; province: string; profile?: OrientationProfile }) {
  const [selectedIds, setSelectedIds] = useState<Record<string, string>>({});
  const selected = selectedDegreeOffers(degrees, offerings, selectedIds);
  const offeringId = selected.find((item) => item.offering)?.offering?.id ?? "";
  const [source, setSource] = useState<"synthetic" | "official">("synthetic");
  const [year, setYear] = useState("");
  const [attempt, setAttempt] = useState(0);
  const key = JSON.stringify([offeringId, source, year, attempt]);
  const [result, setResult] = useState<{ key: string; data?: DegreeKpiResponse; message?: string; error?: string }>();
  useEffect(() => {
    if (!offeringId) return;
    const abort = new AbortController();
    const params = new URLSearchParams({ offering: offeringId, source, page: "1" });
    if (year) params.set("year", year);
    fetch("/api/degrees/kpis?" + params, { signal: abort.signal }).then(async (response) => {
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Error al consultar estadísticas");
      if (!abort.signal.aborted) setResult({ key, data: body.data ?? undefined, message: body.message });
    }).catch((error) => { if (!abort.signal.aborted) setResult({ key, error: error.message }); });
    return () => abort.abort();
  }, [offeringId, source, year, key]);
  const data = result?.key === key ? result.data : undefined;
  const selectedOfferIds = selected.flatMap(({ offering }) => offering ? [offering.id] : []);
  const idsKey = JSON.stringify([...selectedOfferIds].sort());
  const referenceYear = data?.referenceYear;
  const comparisonKey = JSON.stringify([idsKey, source, referenceYear, attempt]);
  const [comparison, setComparison] = useState<{ key: string; data?: OfferingComparisonKpis; error?: string }>();
  useEffect(() => {
    if (referenceYear === undefined || referenceYear === null) return;
    const abort = new AbortController();
    const ids: string[] = JSON.parse(idsKey);
    const chunks: string[][] = [];
    for (let i = 0; i < ids.length; i += 50) chunks.push(ids.slice(i, i + 50));
    Promise.all(chunks.map(async (chunk) => {
      const params = new URLSearchParams({ source, year: String(referenceYear) });
      chunk.forEach((id) => params.append("offerings", id));
      const response = await fetch("/api/degrees/kpis?" + params, { signal: abort.signal });
      const body = await response.json();
      if (!response.ok || !body.data) throw new Error(body.error ?? body.message ?? "No se pudo cargar la comparación");
      return body.data as OfferingComparisonKpis;
    })).then((parts) => {
      if (!abort.signal.aborted) setComparison({ key: comparisonKey, data: {
        referenceYear, source, snapshots: parts.flatMap((p) => p.snapshots), history: parts.flatMap((p) => p.history),
        historyTruncated: parts.some((p) => p.historyTruncated),
      } });
    }).catch((error) => { if (!abort.signal.aborted) setComparison({ key: comparisonKey, error: error.message }); });
    return () => abort.abort();
  }, [idsKey, source, referenceYear, comparisonKey]);
  if (!offeringId) return null;
  return <div className="space-y-6">
    <section aria-labelledby="academic-kpis-title" className="info-card info-card-degree space-y-5 p-4 sm:p-7">
    <h3 id="academic-kpis-title" className="font-display text-2xl">Trayectorias académicas y empleo</h3>
    <p className="text-sm">{source === "synthetic"
      ? "Escenarios de estudiantes simulados. Las cifras describen la simulación publicada y sus parámetros."
      : "Indicadores de fuentes oficiales publicados con su metodología."}</p>
    <div className="grid gap-3 md:grid-cols-2">
      <label className="text-sm">Fuente<select className={degreeField} value={source}
        onChange={(event) => { setSource(event.target.value as typeof source); setYear(""); }}>
        <option value="synthetic">Datos sintéticos</option><option value="official">Datos oficiales</option>
      </select></label>
      {data && <label className="text-sm">Cohorte de ingreso<select className={degreeField}
        value={year || String(data.referenceYear ?? "")} onChange={(event) => { setYear(event.target.value); }}>
        {data.availableYears.length ? [...data.availableYears].sort((a, b) => a - b).map((year) => <option key={year} value={year}>{year}</option>) : <option value="">Sin cohortes publicadas</option>}
      </select></label>}
    </div>
    <div className="grid gap-3 md:grid-cols-3">
      {selected.map(({ degree, offering }, index) => <label key={degree.id} className="min-w-0 text-sm">
        <span className="font-semibold" style={{ color: degreeColors[index] }}>{degree.name}</span>
        <select aria-label={"Centro para " + degree.name} className={`${degreeField} min-w-0`} value={offering?.id ?? ""} disabled={!offering}
          onChange={(event) => { setSelectedIds((current) => ({ ...current, [degree.id]: event.target.value })); }}>
          {!offering && <option value="">Sin oferta en esta provincia</option>}
          {offerings.filter((o) => o.degree.id === degree.id).map((o) => <option key={o.id} value={o.id}>{o.university.name} · {o.center?.name ?? "Centro sin indicar"} · {o.modality ?? "Modalidad sin indicar"}</option>)}
        </select>
      </label>)}
    </div>
    {result?.key !== key && <p role="status">Consultando estadísticas agregadas…</p>}
    {result?.key === key && result.error && <p role="alert">{result.error} <button type="button" className="underline" onClick={() => setAttempt((value) => value + 1)}>Reintentar</button></p>}
    {result?.key === key && result.message && <p role="status">{result.message}</p>}
    {data && <>
      {data.calibration?.converged === false && <p role="status" className="text-sm">La simulación no alcanzó todos los objetivos de calibración en {data.calibration.attempts} intentos. Puede faltar seguimiento o existir discrepancia con los parámetros objetivo. Se muestran los resultados obtenidos, sin ajustarlos artificialmente.</p>}
      {referenceYear != null && comparison?.key !== comparisonKey && <p role="status">Consultando las tres titulaciones en la provincia…</p>}
      {comparison?.key === comparisonKey && comparison.error && <p role="alert">{comparison.error} <button type="button" className="underline" onClick={() => setAttempt((n) => n + 1)}>Reintentar</button></p>}
      {comparison?.key === comparisonKey && comparison.data && <>
        <DegreeComparisonResults data={comparison.data} degrees={degrees} selected={selected} />
        <SelectedFacultiesMap selected={selected} province={province} />
      </>}

    </>}
    </section>
    {profile && <OfferingViabilityComparison selected={selected} profile={profile} />}
    {data && comparison?.key === comparisonKey && comparison.data && <SaveComparisonButton input={{ province, degreeIds: degrees.map((d) => d.id), offeringIds: selectedOfferIds, selectedIds: selectedOfferIds, source, year: comparison.data.referenceYear }} />}
  </div>;
}
