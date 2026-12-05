import type { DegreeSummary } from "../../features/degrees/types";
import type { OfferingComparisonKpis } from "./kpi-repository";

export type SaveComparisonInput = {
  name: string; province: string; degreeIds: string[]; offeringIds: string[]; selectedIds: string[];
  source: "synthetic" | "official"; year: number;
};
export type SavedComparisonSnapshot = {
  version: 1; province: string; degrees: DegreeSummary["degree"][]; offerings: DegreeSummary[];
  selectedIds: Record<string, string>; data: OfferingComparisonKpis;
};
const uuid = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
export function parseSaveComparisonInput(value: unknown): SaveComparisonInput {
  if (!value || typeof value !== "object") throw new Error("Comparativa no válida.");
  const v = value as Record<string, unknown>;
  const ids = (key: string, maximum: number) => {
    const list = v[key];
    if (!Array.isArray(list) || !list.length || list.length > maximum || list.some((id) => typeof id !== "string" || !uuid.test(id)) || new Set(list).size !== list.length)
      throw new Error("Ofertas o titulaciones no válidas.");
    return list as string[];
  };
  if (typeof v.name !== "string" || !v.name.trim() || v.name.trim().length > 100 || typeof v.province !== "string" || !v.province.trim() || v.province.length > 150
    || !["synthetic", "official"].includes(String(v.source)) || !Number.isInteger(v.year) || Number(v.year) < 1950 || Number(v.year) > 2150)
    throw new Error("Escribe un nombre de hasta 100 caracteres y selecciona una cohorte y fuente válidas.");
  const result = { name: v.name.trim(), province: v.province.trim(), degreeIds: ids("degreeIds", 3), offeringIds: ids("offeringIds", 200), selectedIds: ids("selectedIds", 3), source: v.source as SaveComparisonInput["source"], year: Number(v.year) };
  if (result.selectedIds.some((id) => !result.offeringIds.includes(id))) throw new Error("La selección no pertenece a la comparativa.");
  return result;
}
export function provinceIdentity(value: string) {
  const normalized = value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
  const aliases: Record<string, string> = { "la coruna": "a coruna", orense: "ourense", gerona: "girona", lerida: "lleida", vizcaya: "bizkaia", guipuzcoa: "gipuzkoa", baleares: "illes balears" };
  return normalized.split("/").map((part) => aliases[part.trim()] ?? part.trim());
}
export function validateComparisonCatalog(input: SaveComparisonInput, offerings: DegreeSummary[]) {
  if (offerings.length !== input.offeringIds.length || offerings.some((o) => !input.offeringIds.includes(o.id) || !input.degreeIds.includes(o.degree.id)))
    throw new Error("Alguna oferta ya no está disponible en estas titulaciones.");
  const province = provinceIdentity(input.province);
  if (offerings.some((o) => !o.province || !provinceIdentity(o.province).some((p) => province.includes(p)))) throw new Error("Las ofertas deben pertenecer a la provincia elegida.");
  const chosen = offerings.filter((o) => input.selectedIds.includes(o.id));
  const degreeIds = new Set(offerings.map((o) => o.degree.id));
  if (chosen.length !== degreeIds.size || new Set(chosen.map((o) => o.degree.id)).size !== chosen.length) throw new Error("Selecciona una oferta por cada titulación disponible en la provincia.");
  return Object.fromEntries(chosen.map((o) => [o.degree.id, o.id]));
}
