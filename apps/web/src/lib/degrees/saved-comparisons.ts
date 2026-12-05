import "server-only";
import { createHash } from "node:crypto";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { degreeSavedComparisons, degrees } from "@/lib/db/schema";
import { getDegreeOffersByIds } from "@/lib/catalog/degrees";
import { getOfferingComparisonKpis } from "./kpi-repository";
import { validateComparisonCatalog, type SaveComparisonInput, type SavedComparisonSnapshot } from "./saved-comparison-model";

export async function saveComparisonForUser(userId: string, input: SaveComparisonInput, database: Pick<typeof db, "select" | "insert" | "execute"> = db): Promise<{ id: string }> {
  if (database === db) return db.transaction((tx) => saveComparisonForUser(userId, input, tx), { isolationLevel: "repeatable read" });
  const [offerings, degreeRows] = await Promise.all([
    getDegreeOffersByIds(input.offeringIds, database), database.select({ id: degrees.id, name: degrees.name, academicLevel: degrees.academicLevel }).from(degrees).where(inArray(degrees.id, input.degreeIds)),
  ]);
  if (degreeRows.length !== input.degreeIds.length) throw new Error("Alguna titulación ya no está disponible.");
  const selectedIds = validateComparisonCatalog(input, offerings);
  // Read authoritative values; never trust KPI numbers or labels sent by the browser.
  const published = await getOfferingComparisonKpis(input.offeringIds, input.source, input.year, database, input.selectedIds);
  const snapshot: SavedComparisonSnapshot = {
    version: 1, province: input.province, offerings: input.offeringIds.map((id) => offerings.find((o) => o.id === id)!),
    degrees: input.degreeIds.map((id) => degreeRows.find((d) => d.id === id)!), selectedIds,
    data: { ...published, history: published.history.filter((s) => s.kpiCode === "dropout" && s.population === "entry_year" && input.selectedIds.includes(s.offeringId)) },
  };
  const fingerprint = createHash("sha256").update(JSON.stringify({ name: input.name, snapshot })).digest("hex");
  await database.insert(degreeSavedComparisons).values({ userId, name: input.name, fingerprint, snapshot }).onConflictDoNothing();
  const [saved] = await database.select({ id: degreeSavedComparisons.id }).from(degreeSavedComparisons)
    .where(and(eq(degreeSavedComparisons.userId, userId), eq(degreeSavedComparisons.fingerprint, fingerprint)));
  if (!saved) throw new Error("No se pudo guardar la comparativa.");
  return saved;
}
export async function listComparisonsForUser(userId: string, page = 1, size = 20, database: Pick<typeof db, "select"> = db) {
  const rows = await database.select({ id: degreeSavedComparisons.id, name: degreeSavedComparisons.name, createdAt: degreeSavedComparisons.createdAt,
    province: sql<string>`${degreeSavedComparisons.snapshot}->>'province'`,
    year: sql<number>`(${degreeSavedComparisons.snapshot}->'data'->>'referenceYear')::integer`,
    source: sql<string>`${degreeSavedComparisons.snapshot}->'data'->>'source'`,
  }).from(degreeSavedComparisons).where(eq(degreeSavedComparisons.userId, userId))
    .orderBy(desc(degreeSavedComparisons.createdAt), degreeSavedComparisons.id).limit(size + 1).offset((page - 1) * size);
  return { rows: rows.slice(0, size), hasMore: rows.length > size };
}
export async function getComparisonForUser(userId: string, id: string, database: Pick<typeof db, "select"> = db) {
  const [row] = await database.select().from(degreeSavedComparisons).where(and(eq(degreeSavedComparisons.userId, userId), eq(degreeSavedComparisons.id, id)));
  return row ?? null;
}
