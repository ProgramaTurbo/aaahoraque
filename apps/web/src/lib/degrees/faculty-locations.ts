import "server-only";
import { eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import { degreeOfferings, degreeCenterLocations } from "@/lib/db/schema";
import type { FacultyLocation } from "@/features/degrees/faculty-map-data";

/** Stable catalogue locations only: no fuzzy search or external request at render time. */
export async function getFacultyLocations(ids: string[], database: Pick<typeof db, "select"> = db) {
  if (!ids.length) return [];
  const rows = await database.select({ offeringId: degreeOfferings.id, location: degreeCenterLocations })
    .from(degreeOfferings).leftJoin(degreeCenterLocations, eq(degreeOfferings.academicCenterId, degreeCenterLocations.centerId))
    .where(inArray(degreeOfferings.id, [...new Set(ids)]));
  return rows.map(({ offeringId, location }) => {
    if (!location) return { offeringId, location: null, status: "not_found" as const };
    const latitude = Number(location.latitude), longitude = Number(location.longitude);
    const point: FacultyLocation = { offeringId, latitude, longitude, name: location.locationName,
      address: location.address ?? location.municipality ?? "", precision: location.precision as "faculty" | "campus",
      osmUrl: `https://www.openstreetmap.org/?mlat=${latitude}&mlon=${longitude}#map=17/${latitude}/${longitude}`,
      sourceUrl: location.sourceUrl, sourceName: location.sourceName, retrievedAt: location.retrievedAt.toISOString() };
    return { offeringId, location: point, status: "found" as const };
  });
}
