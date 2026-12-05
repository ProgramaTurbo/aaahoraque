import { admissionReference, budgetReference, mobilityReference } from "./offering-viability-data";

export type ViabilitySignal = { color: "green" | "amber" | "red" | "gray"; label: string };
export function admissionSignal(reference: ReturnType<typeof admissionReference>): ViabilitySignal {
  const grade = reference.grade;
  if (grade === null || !reference.references.length) return { color: "gray", label: "Sin datos suficientes para comparar" };
  if (reference.references.every(item => grade >= item.value)) return { color: "green", label: "Alcanzas la nota de corte" };
  if (reference.references.every(item => grade < item.value)) return { color: "red", label: "No alcanzas la nota de corte" };
  return { color: "amber", label: "Alcanzas algunas de las notas publicadas; revisa tu vía o cupo" };
}
export function budgetSignal(reference: ReturnType<typeof budgetReference>): ViabilitySignal {
  switch (reference.status) {
    case "within": return { color: "green", label: "Dentro del presupuesto indicado" };
    case "exceeds_limit": return { color: "red", label: "Supera tu límite obligatorio" };
    case "exceeds_preference": return { color: "amber", label: "Supera tu presupuesto orientativo" };
    case "reference": return { color: "gray", label: "Sin requisito de presupuesto" };
    default: return { color: "gray", label: "Pendiente de comprobar" };
  }
}
export function mobilitySignal(reference: ReturnType<typeof mobilityReference>): ViabilitySignal {
  if (reference.status === "blocked") return { color: "red", label: reference.label };
  if (reference.status === "pending") return { color: "gray", label: "Movilidad pendiente de comprobar" };
  if (reference.status === "outside_preference") return { color: "amber", label: "Fuera de tu zona preferida" };
  if (reference.notes.length) return { color: "amber", label: "Revisar condiciones de desplazamiento" };
  return { color: "green", label: reference.label };
}
