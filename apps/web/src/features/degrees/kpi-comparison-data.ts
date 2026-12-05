import type { DegreeSummary } from "./types";
import type { KpiCode, KpiSnapshot } from "../../lib/degrees/kpi-model";
import type { OfferingComparisonKpis } from "../../lib/degrees/kpi-repository";

export const degreeColors = ["#639aff", "#10B981", "#EAB308"];
export function selectedDegreeOffers(degrees: DegreeSummary["degree"][], offerings: DegreeSummary[], selected: Record<string, string>) {
  return degrees.map((degree) => {
    const candidates = offerings.filter((offer) => offer.degree.id === degree.id);
    return { degree, offering: candidates.find((offer) => offer.id === selected[degree.id]) ?? candidates[0] };
  });
}
export function scopeComparisonToSelectedOffers(data: OfferingComparisonKpis, selected: ReturnType<typeof selectedDegreeOffers>) {
  const offerings = selected.flatMap(({ offering }) => offering ? [offering] : []);
  const ids = new Set(offerings.map((offer) => offer.id));
  return { offerings, data: { ...data,
    snapshots: data.snapshots.filter((snapshot) => ids.has(snapshot.offeringId)),
    history: data.history.filter((snapshot) => ids.has(snapshot.offeringId)),
  } };
}
export const selectedPercentageKpis = ["on_time", "performance", "employment"] as const;
export function selectedKpiEntries(data: OfferingComparisonKpis, selected: ReturnType<typeof selectedDegreeOffers>, code: typeof selectedPercentageKpis[number], canCompare: (reference: KpiSnapshot, candidate: KpiSnapshot) => boolean) {
  const scoped = scopeComparisonToSelectedOffers(data, selected);
  const entries = universityBarGroups(scoped.offerings, scoped.data.snapshots, code, canCompare).flatMap((group) => group.bars);
  return selected.flatMap(({ offering }) => {
    const entry = entries.find((item) => item.offering.id === offering?.id);
    return entry ? [entry] : [];
  });
}
export function universityBarGroups(
  offerings: DegreeSummary[], snapshots: KpiSnapshot[], code: KpiCode,
  canCompare: (reference: KpiSnapshot, candidate: KpiSnapshot) => boolean,
) {
  const candidates = snapshots.filter((s) => s.kpiCode === code);
  const reference = candidates.find((s) => s.status === "available" && s.value !== null) ?? candidates[0];
  const groups = new Map<string, { id: string; name: string; universityName: string; centerName: string; bars: { offering: DegreeSummary; snapshot?: KpiSnapshot; value: number | null; comparable: boolean }[] }>();
  for (const offering of offerings) {
    const snapshot = candidates.find((s) => s.offeringId === offering.id);
    const comparable = Boolean(reference && snapshot && canCompare(reference, snapshot));
    // Unknown centres cannot be assumed to be the same faculty.
    const id = JSON.stringify([offering.university.id, offering.center?.id ?? offering.id]);
    const centerName = offering.center?.name ?? "Centro sin indicar";
    const group = groups.get(id) ?? { id, name: `${offering.university.name} · ${centerName}`,
      universityName: offering.university.name, centerName, bars: [] };
    group.bars.push({ offering, snapshot, comparable,
      value: comparable && snapshot?.status === "available" ? snapshot.value : null });
    groups.set(group.id, group);
  }
  return [...groups.values()].sort((a, b) => a.name.localeCompare(b.name, "es"));
}
