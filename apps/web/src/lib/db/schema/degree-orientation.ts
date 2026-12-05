import { jsonb, pgTable, timestamp, uuid } from "drizzle-orm/pg-core";
import { authUsers } from "./account";
import type { SavedOrientationData } from "../../degrees/orientation-account-model";

export const degreeOrientationProfiles = pgTable("degree_orientation_profiles", {
  userId: uuid("user_id").primaryKey().references(() => authUsers.id, { onDelete: "cascade" }),
  answers: jsonb("answers").$type<SavedOrientationData>().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});
