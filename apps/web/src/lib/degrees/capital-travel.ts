import "server-only";
import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { degreeCapitalTravelTimes, degreeProvinceCapitals, degreeTravelModels } from "@/lib/db/schema";
import { provinceKeys } from "@/features/degrees/faculty-map-data";
import type { CapitalTravel } from "@/features/degrees/capital-travel-data";

export async function getCapitalTravel(origin: string, destination: string, database: Pick<typeof db, "select"> = db): Promise<CapitalTravel | null> {
  const capitals = await database.select({ code: degreeProvinceCapitals.provinceCode, province: degreeProvinceCapitals.provinceName, capital: degreeProvinceCapitals.capitalName }).from(degreeProvinceCapitals);
  const find = (name: string) => capitals.find(c => provinceKeys(c.province).some(key => provinceKeys(name).includes(key)));
  const from = find(origin), to = find(destination);
  if (!from || !to) return null;
  const rows = await database.select({ mode: degreeCapitalTravelTimes.mode, durationMinutes: degreeCapitalTravelTimes.durationMinutes, status: degreeCapitalTravelTimes.status })
    .from(degreeCapitalTravelTimes).innerJoin(degreeTravelModels, eq(degreeTravelModels.version, degreeCapitalTravelTimes.modelVersion))
    .where(and(eq(degreeCapitalTravelTimes.modelVersion, "capital-travel-v1"), eq(degreeTravelModels.dataKind, "synthetic"),
      eq(degreeCapitalTravelTimes.originProvinceCode, from.code), eq(degreeCapitalTravelTimes.destinationProvinceCode, to.code)));
  return { originCapital: from.capital, destinationCapital: to.capital, dataKind: "synthetic", times: rows };
}
