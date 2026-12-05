import { kpiDefinitions, type KpiCode } from "@/lib/degrees/kpi-model";
import { kpiValueText } from "@/lib/degrees/kpi-presentation";
import type { universityBarGroups } from "./kpi-comparison-data";

type Entry = ReturnType<typeof universityBarGroups>[number]["bars"][number];
export function ComparisonPercentGauge({ entry, color, code }: { entry: Entry; color: string; code: KpiCode }) {
  const { offering, value, snapshot } = entry;
  const available = value !== null && Number.isFinite(value) && value >= 0 && value <= 100;
  const text = available ? kpiValueText(snapshot) : "Sin datos";
  const modality = ({ on_site: "Presencial", online: "Online", hybrid: "Híbrida" } as Record<string, string>)[offering.modality ?? ""] ?? offering.modality ?? "Sin indicar";
  return <div className="min-w-0 space-y-3">
    <p className="flex min-h-16 items-start gap-2 text-xs text-black"><span aria-hidden="true" className="mt-0.5 size-3 shrink-0" style={{ backgroundColor: color }} />{offering.degree.name} · {modality}</p>
    <div role={available ? "meter" : "img"} aria-label={`${kpiDefinitions[code].name} · ${offering.degree.name} · ${offering.university.name} · ${offering.center?.name ?? "Centro sin indicar"} · ${modality}${available ? "" : ": sin datos"}`}
      aria-valuemin={available ? 0 : undefined} aria-valuemax={available ? 100 : undefined} aria-valuenow={available ? value : undefined} aria-valuetext={available ? text : undefined}>
      <svg viewBox="0 0 180 116" className="mx-auto w-full max-w-52" aria-hidden="true">
        <path d="M 14 90 A 76 76 0 0 1 166 90" fill="none" stroke="currentColor" strokeOpacity={0.12} strokeWidth={12} pathLength={100} strokeDasharray={available ? undefined : "3 3"} />
        {available && value > 0 && <path d="M 14 90 A 76 76 0 0 1 166 90" fill="none" stroke={color} strokeWidth={12} pathLength={100} strokeDasharray={`${value} 100`} />}
        <text x={90} y={80} textAnchor="middle" fill="#000000" fontSize={available ? 28 : 21} fontWeight={700}>{text}</text>
        <text x={14} y={111} textAnchor="middle" fill="currentColor" fontSize={11}>0 %</text>
        <text x={166} y={111} textAnchor="middle" fill="currentColor" fontSize={11}>100 %</text>
      </svg>
    </div>
    <p className="mx-auto max-w-52 text-center text-xs font-semibold">{offering.university.name} · {offering.center?.name ?? "Centro sin indicar"}</p>
    {!available && <p className="text-xs">{!entry.comparable && snapshot ? "Ventana o metodología no comparable" : snapshot?.reason ?? "Sin datos para esta cohorte"}</p>}
  </div>;
}
