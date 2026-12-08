import { index, jsonb, pgTable, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { authUsers } from "./account";
import type { SavedComparisonSnapshot } from "../../degrees/saved-comparison-model";

export const degreeSavedComparisons = pgTable("degree_saved_comparisons", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id").notNull().references(() => authUsers.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  fingerprint: text("fingerprint").notNull(),
  snapshot: jsonb("snapshot").$type<SavedComparisonSnapshot>().notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (t) => [index("degree_comparisons_user_created_idx").on(t.userId, t.createdAt), uniqueIndex("degree_comparisons_user_fingerprint_unique").on(t.userId, t.fingerprint)]);
