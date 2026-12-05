import { sql } from "drizzle-orm";
import { check, integer, numeric, pgTable, primaryKey, text, timestamp, varchar } from "drizzle-orm/pg-core";

/** Editorial student-budget scenarios; amounts are synthetic, not observed provincial averages. */
export const degreeProvinceLivingCosts = pgTable("degree_province_living_costs", {
  countryCode: varchar("country_code", { length: 2 }).default("ES").notNull(),
  provinceCode: varchar("province_code", { length: 2 }).notNull(),
  provinceName: text("province_name").notNull(),
  referenceYear: integer("reference_year").notNull(),
  scenario: varchar("scenario", { length: 60 }).notNull(),
  simulationVersion: varchar("simulation_version", { length: 60 }).notNull(),
  dataKind: varchar("data_kind", { length: 20 }).default("synthetic").notNull(),
  currency: varchar("currency", { length: 3 }).default("EUR").notNull(),
  housingMonthly: numeric("housing_monthly", { precision: 10, scale: 2 }).notNull(),
  foodMonthly: numeric("food_monthly", { precision: 10, scale: 2 }).notNull(),
  utilitiesInternetMonthly: numeric("utilities_internet_monthly", { precision: 10, scale: 2 }).notNull(),
  transportMonthly: numeric("transport_monthly", { precision: 10, scale: 2 }).notNull(),
  personalLeisureMonthly: numeric("personal_leisure_monthly", { precision: 10, scale: 2 }).notNull(),
  contingencyMonthly: numeric("contingency_monthly", { precision: 10, scale: 2 }).notNull(),
  totalMonthly: numeric("total_monthly", { precision: 10, scale: 2 }).generatedAlwaysAs(sql`"housing_monthly" + "food_monthly" + "utilities_internet_monthly" + "transport_monthly" + "personal_leisure_monthly" + "contingency_monthly"`),
  sourceName: text("source_name").notNull(),
  assumptions: text("assumptions").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, table => [
  primaryKey({ columns: [table.countryCode, table.provinceCode, table.referenceYear, table.scenario, table.simulationVersion] }),
  check("degree_living_costs_country", sql`${table.countryCode} = 'ES'`),
  check("degree_living_costs_province", sql`${table.provinceCode} ~ '^(0[1-9]|[1-4][0-9]|5[0-2])$'`),
  check("degree_living_costs_year", sql`${table.referenceYear} between 2000 and 2100`),
  check("degree_living_costs_synthetic", sql`${table.dataKind} = 'synthetic'`),
  check("degree_living_costs_currency", sql`${table.currency} = 'EUR'`),
  check("degree_living_costs_nonnegative", sql`${table.housingMonthly} >= 0 and ${table.foodMonthly} >= 0 and ${table.utilitiesInternetMonthly} >= 0 and ${table.transportMonthly} >= 0 and ${table.personalLeisureMonthly} >= 0 and ${table.contingencyMonthly} >= 0`),
]);
