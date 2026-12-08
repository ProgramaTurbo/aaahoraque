import type { OfferingComparisonKpis } from "../../lib/degrees/kpi-repository";
import type { selectedDegreeOffers } from "./kpi-comparison-data";

export function dropoutHistoryData(data: OfferingComparisonKpis, selected: ReturnType<typeof selectedDegreeOffers>) {
  const history = data.history.filter((row) => row.kpiCode === "dropout" && row.population === "entry_year" && row.sourceType === data.source);
  const years = [...new Set(history.filter((row) => selected.some((s) => s.offering?.id === row.offeringId)).map((row) => row.referenceYear))].sort((a, b) => a - b);
  const series = selected.map((item, index) => ({ ...item, key: `degree_${index}` }));
  const points = years.map((year) => {
    const row: Record<string, number | null> = { year };
    for (const item of series) {
      const snapshot = item.offering ? history.find((s) => s.offeringId === item.offering!.id && s.referenceYear === year) : undefined;
      const enoughFollowup = snapshot && snapshot.observationEndYear - snapshot.referenceYear >= 2;
      row[item.key] = snapshot?.status === "available" && enoughFollowup && snapshot.value !== null && Number.isFinite(snapshot.value) && snapshot.value >= 0 && snapshot.value <= 100 ? snapshot.value : null;
    }
    return row;
  });
  const windows = new Set(series.flatMap((item) => history.filter((s) => s.offeringId === item.offering?.id && s.status === "available" && s.value !== null && Number.isFinite(s.value) && s.value >= 0 && s.value <= 100 && s.observationEndYear - s.referenceYear >= 2).map((s) => s.observationEndYear - s.referenceYear + 1)));
  return { history, series, points, unequalFollowup: windows.size > 1 };
}
