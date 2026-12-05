"use server";
import { revalidatePath } from "next/cache";
import { getAccountUser } from "@/lib/account/session";
import { parseOrientationSave } from "@/lib/degrees/orientation-account-model";
import { saveOrientationForUser, saveCareerPreferencesForUser } from "@/lib/degrees/orientation-account";
import { parseCareerPreferences } from "./career-preferences";

export async function saveOrientationAnswers(value: unknown) {
  const user = await getAccountUser();
  if (!user) return { error: "Inicia sesión para guardar las respuestas en tu perfil.", needsLogin: true };
  let answers;
  try { answers = parseOrientationSave(value); }
  catch (error) { return { error: error instanceof Error ? error.message : "Respuestas no válidas." }; }
  try {
    const saved = await saveOrientationForUser(user.id, answers);
    revalidatePath("/panel");
    revalidatePath("/panel/careers");
    return { savedAt: saved.updatedAt.toISOString() };
  } catch { return { error: "No se pudieron guardar las respuestas. Comprueba la conexión y vuelve a intentarlo." }; }
}
export async function saveCareerPreferences(value: unknown) {
  const user = await getAccountUser();
  if (!user) return { error: "Inicia sesión para guardar tus datos de Carreras.", needsLogin: true };
  let preferences;
  try { preferences = parseCareerPreferences(value); }
  catch (error) { return { error: error instanceof Error ? error.message : "Datos no válidos." }; }
  try {
    const saved = await saveCareerPreferencesForUser(user.id, preferences);
    revalidatePath("/panel");
    revalidatePath("/degrees/personalized-test");
    return { savedAt: saved.updatedAt.toISOString() };
  } catch { return { error: "No se pudieron guardar tus datos. Vuelve a intentarlo." }; }
}
