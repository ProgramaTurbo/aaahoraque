/** Pure helpers for private subject-observatory visualizations. */
const palette = ["#078b85", "#7656c9", "#3276c5", "#b66512", "#b94377", "#38823e", "#64748b", "#b34c37"];

export function subjectColor(id: string) {
  let hash = 0;
  for (const c of id) hash = (Math.imul(hash, 31) + c.charCodeAt(0)) >>> 0;
  return palette[hash % palette.length];
}

export const ratio = (value: number, n: number) => n > 0 ? value / n : null;
export const percent = (value: number, n: number) => n > 0 ? 100 * value / n : null;
export function deviation(sum: number, squares: number, n: number) {
  return n >= 2 ? Math.sqrt(Math.max(0, squares / n - (sum / n) ** 2)) : null;
}

export type DataValue = string | number | null | undefined;
export function csvCell(value: DataValue) {
  let text = value == null ? "" : String(value);
  // Avoid spreadsheet formula injection from imported catalogue text.
  if (typeof value === "string" && /^[\s]*[=+@\-\t\r]/.test(text)) text = "'" + text;
  return `"${text.replaceAll('"', '""')}"`;
}

const commonWords = new Set(["sobre", "entre", "mediante", "estos", "estas", "forma", "temario", "contenidos", "asignatura", "evaluación", "estudio", "introducción", "básicos", "objetivos", "aprendizaje"]);
export function guideWords(program: string) {
  return new Set((program.toLocaleLowerCase("es").match(/\p{L}{5,}/gu) ?? []).filter(word => !commonWords.has(word)));
}
export function lexicalSimilarity(a: Set<string>, b: Set<string>) {
  if (!a.size || !b.size) return null;
  const common = [...a].filter(word => b.has(word)).sort((left, right) => left.localeCompare(right, "es"));
  const union = a.size + b.size - common.length;
  return { common, union, value: 100 * common.length / union };
}
