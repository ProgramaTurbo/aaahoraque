import { sql } from "drizzle-orm";
import { check, numeric, pgTable, text, timestamp, uuid, varchar } from "drizzle-orm/pg-core";
import { academicCenters } from "./catalog";

// Only reviewed/official, uniquely linked locations belong here. Search
// candidates and unresolved multi-campus centres are kept in import reports.
export const degreeCenterLocations = pgTable("degree_center_locations", {
  centerId: uuid("center_id").primaryKey().references(() => academicCenters.id, { onDelete: "cascade" }),
  latitude: numeric("latitude", { precision: 10, scale: 7 }).notNull(),
  longitude: numeric("longitude", { precision: 10, scale: 7 }).notNull(),
  precision: varchar("precision", { length: 20 }).notNull(),
  locationName: text("location_name").notNull(),
  address: text("address"),
  municipality: text("municipality"),
  sourceName: text("source_name").notNull(),
  sourceUrl: text("source_url").notNull(),
  sourceRecordId: text("source_record_id"),
  verificationMethod: varchar("verification_method", { length: 30 }).notNull(),
  verifiedAt: timestamp("verified_at", { withTimezone: true }).defaultNow().notNull(),
  retrievedAt: timestamp("retrieved_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  check("degree_center_locations_latitude", sql`${table.latitude} between -90 and 90`),
  check("degree_center_locations_longitude", sql`${table.longitude} between -180 and 180`),
  check("degree_center_locations_precision", sql`${table.precision} in ('faculty', 'campus')`),
  check("degree_center_locations_verification", sql`${table.verificationMethod} in ('official_dataset', 'manual_review')`),
  check("degree_center_locations_source", sql`${table.sourceUrl} ~ '^https?://'`),
]);
