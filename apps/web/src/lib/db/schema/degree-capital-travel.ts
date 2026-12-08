import { sql } from "drizzle-orm";
import { check, foreignKey, integer, jsonb, numeric, pgTable, primaryKey, text, timestamp, varchar } from "drizzle-orm/pg-core";

export const degreeProvinceCapitals = pgTable("degree_province_capitals", {
  provinceCode: varchar("province_code", { length: 2 }).primaryKey(),
  provinceName: text("province_name").notNull(),
  municipalityCode: varchar("municipality_code", { length: 5 }).notNull(),
  capitalName: text("capital_name").notNull(),
  latitude: numeric("latitude", { precision: 12, scale: 8 }).notNull(),
  longitude: numeric("longitude", { precision: 12, scale: 8 }).notNull(),
  landmass: text("landmass").notNull(),
  sourceUrl: text("source_url").notNull(),
  sourceRecordId: text("source_record_id").notNull(),
  retrievedAt: timestamp("retrieved_at", { withTimezone: true }).notNull(),
}, t => [
  check("degree_capital_code", sql`${t.provinceCode} ~ '^(0[1-9]|[1-4][0-9]|5[0-2])$' and ${t.municipalityCode} ~ '^[0-9]{5}$' and left(${t.municipalityCode},2) = ${t.provinceCode}`),
  check("degree_capital_coordinates", sql`${t.latitude} between 27 and 44 and ${t.longitude} between -19 and 5`),
  check("degree_capital_landmass", sql`${t.landmass} in ('peninsula','mallorca','gran_canaria','tenerife','ceuta','melilla')`),
]);

export const degreeTravelModels = pgTable("degree_travel_models", {
  version: text("version").primaryKey(),
  dataKind: text("data_kind").notNull(),
  referenceYear: integer("reference_year").notNull(),
  assumptions: text("assumptions").notNull(),
  parameters: jsonb("parameters").notNull(),
  sources: jsonb("sources").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, t => [check("degree_travel_synthetic", sql`${t.dataKind} = 'synthetic'`)]);

export const degreeCapitalTravelTimes = pgTable("degree_capital_travel_times", {
  modelVersion: text("model_version").notNull(),
  originProvinceCode: varchar("origin_province_code", { length: 2 }).notNull(),
  destinationProvinceCode: varchar("destination_province_code", { length: 2 }).notNull(),
  mode: text("mode").notNull(),
  status: text("status").notNull(),
  durationMinutes: integer("duration_minutes"),
  straightLineKm: numeric("straight_line_km", { precision: 8, scale: 1 }).notNull(),
  components: jsonb("components").notNull(),
}, t => [
  primaryKey({ name: "degree_capital_travel_pk", columns: [t.modelVersion, t.originProvinceCode, t.destinationProvinceCode, t.mode] }),
  foreignKey({ name: "degree_travel_model_fk", columns: [t.modelVersion], foreignColumns: [degreeTravelModels.version] }),
  foreignKey({ name: "degree_travel_origin_fk", columns: [t.originProvinceCode], foreignColumns: [degreeProvinceCapitals.provinceCode] }),
  foreignKey({ name: "degree_travel_destination_fk", columns: [t.destinationProvinceCode], foreignColumns: [degreeProvinceCapitals.provinceCode] }),
  check("degree_travel_mode", sql`${t.mode} in ('car','train','plane')`),
  check("degree_travel_status", sql`${t.status} in ('same_capital','simulated_unverified','requires_sea_or_border','no_air_leg','air_connection_unmodeled')`),
  check("degree_travel_distance", sql`${t.straightLineKm} between 0 and 10000`),
  check("degree_travel_mode_status", sql`(${t.status} <> 'requires_sea_or_border' or ${t.mode} in ('car','train')) and (${t.status} not in ('no_air_leg','air_connection_unmodeled') or ${t.mode} = 'plane')`),
  check("degree_travel_duration_state", sql`(
    ${t.status} = 'same_capital' and ${t.originProvinceCode} = ${t.destinationProvinceCode} and ${t.durationMinutes} is not null and ${t.durationMinutes} = 0 and ${t.straightLineKm} = 0
  ) or (
    ${t.originProvinceCode} <> ${t.destinationProvinceCode} and (
      (${t.status} = 'simulated_unverified' and ${t.durationMinutes} is not null and ${t.durationMinutes} > 0) or
      (${t.status} in ('requires_sea_or_border','no_air_leg','air_connection_unmodeled') and ${t.durationMinutes} is null)
    )
  )`),
]);
