import "server-only";
import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { degreeProvinceLivingCosts as costs } from "@/lib/db/schema";
import { provinceKeys } from "@/features/degrees/faculty-map-data";
import { livingCostBreakdown, type LivingCost } from "@/features/degrees/living-cost-data";

export async function getProvinceLivingCosts(province: string, database: Pick<typeof db, "select"> = db): Promise<LivingCost | null> {
  const rows = await database.select().from(costs).where(and(eq(costs.countryCode,"ES"), eq(costs.referenceYear,2026),
    eq(costs.scenario,"student_shared_room"), eq(costs.simulationVersion,"province-living-costs-2026-v1"), eq(costs.dataKind,"synthetic")));
  const row = rows.find(r => provinceKeys(r.provinceName).some(key => provinceKeys(province).includes(key)));
  if (!row) return null;
  const result: LivingCost = { province: row.provinceName, dataKind: "synthetic", referenceYear: row.referenceYear,
    monthlyTotal: Number(row.totalMonthly), categories: [
      { key: "housing", amount: Number(row.housingMonthly) }, { key: "food", amount: Number(row.foodMonthly) },
      { key: "utilities", amount: Number(row.utilitiesInternetMonthly) }, { key: "transport", amount: Number(row.transportMonthly) },
      { key: "personal", amount: Number(row.personalLeisureMonthly) }, { key: "contingency", amount: Number(row.contingencyMonthly) },
    ] };
  return livingCostBreakdown(result) ? result : null;
}
