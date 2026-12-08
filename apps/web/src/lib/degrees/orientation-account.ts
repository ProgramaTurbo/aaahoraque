import "server-only";
import { eq, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { degreeOrientationProfiles } from "@/lib/db/schema";
import { parseOrientationSave } from "./orientation-account-model";
import { parseCareerPreferences, profileWithCareerPreferences } from "@/features/degrees/career-preferences";

export async function saveOrientationForUser(userId: string, value: unknown, database: Pick<typeof db, "insert"> = db) {
  const answers = parseOrientationSave(value);
  const [saved] = await database.insert(degreeOrientationProfiles).values({ userId, answers })
    .onConflictDoUpdate({ target: degreeOrientationProfiles.userId, set: { answers, updatedAt: new Date() } })
    .returning({ updatedAt: degreeOrientationProfiles.updatedAt });
  return saved;
}
export async function getOrientationForUser(userId: string, database: Pick<typeof db, "select"> = db) {
  const [row] = await database.select().from(degreeOrientationProfiles).where(eq(degreeOrientationProfiles.userId, userId));
  if (!row) return null;
  return { ...row, answers: parseOrientationSave(row.answers) };
}
export async function saveCareerPreferencesForUser(userId: string, value: unknown, database: Pick<typeof db, "insert"> = db) {
  const preferences = parseCareerPreferences(value);
  const answers = parseOrientationSave({ profile: profileWithCareerPreferences(preferences), step: 0, completed: false, isRandomProfile: false });
  // Merge only the editable fields atomically. Preserve vocational answers,
  // completed/draft status and step, even if another tab saved the test meanwhile.
  const [saved] = await database.insert(degreeOrientationProfiles).values({ userId, answers })
    .onConflictDoUpdate({ target: degreeOrientationProfiles.userId, set: {
      answers: sql`jsonb_set(${degreeOrientationProfiles.answers}, '{profile}', (${degreeOrientationProfiles.answers}->'profile') || ${JSON.stringify(preferences)}::jsonb)`,
      updatedAt: new Date(),
    } }).returning({ updatedAt: degreeOrientationProfiles.updatedAt });
  return saved;
}
