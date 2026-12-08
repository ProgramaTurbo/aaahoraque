export const livingCostCategories = [
  { key: "housing", label: "Alojamiento", color: "#639AFF" },
  { key: "food", label: "Alimentación", color: "#10B981" },
  { key: "utilities", label: "Suministros e internet", color: "#A78BFA" },
  { key: "transport", label: "Transporte", color: "#EAB308" },
  { key: "personal", label: "Gastos personales y ocio", color: "#F59E8B" },
  { key: "contingency", label: "Imprevistos", color: "#5AA6A6" },
] as const;
export type LivingCost = {
  province: string; dataKind: "synthetic"; referenceYear: number;
  monthlyTotal: number; categories: { key: string; amount: number }[];
};
export function livingCostBreakdown(data: LivingCost | null) {
  if (!data || !Number.isFinite(data.monthlyTotal) || data.monthlyTotal <= 0) return null;
  const categories = livingCostCategories.map(category => {
    const matches = data.categories.filter(item => item.key === category.key);
    return { ...category, amount: matches.length === 1 ? matches[0].amount : NaN };
  });
  if (categories.some(c => !Number.isFinite(c.amount) || c.amount < 0) || data.categories.length !== categories.length
    || Math.abs(categories.reduce((sum,c) => sum + c.amount,0) - data.monthlyTotal) > 0.02) return null;
  return categories.map(c => ({ ...c, percent: c.amount / data.monthlyTotal * 100 }));
}
/** Both the student budget and living costs are monthly euro amounts. */
export function monthlyLivingComparison(budget: number | null, monthly: number | null) {
  const cost = monthly !== null && Number.isFinite(monthly) && monthly >= 0 ? Math.round(monthly * 100) / 100 : null;
  const validBudget = budget !== null && Number.isFinite(budget) && budget >= 0 ? budget : null;
  return { monthly: cost, difference: cost === null || validBudget === null ? null : Math.round((validBudget - cost) * 100) / 100 };
}
