"use server";
import { revalidatePath } from "next/cache";
import { getAccountUser } from "@/lib/account/session";
import { parseSaveComparisonInput } from "@/lib/degrees/saved-comparison-model";
import { saveComparisonForUser } from "@/lib/degrees/saved-comparisons";

export async function saveDegreeComparison(value: unknown) {
  const user = await getAccountUser();
  if (!user) return { error: "Inicia sesión para guardar la comparativa en tu perfil.", needsLogin: true };
  let input;
  try {
    input = parseSaveComparisonInput(value);
    if (JSON.stringify(input).length > 32768) return { error: "La selección es demasiado grande." };
  } catch (error) { return { error: error instanceof Error ? error.message : "Comparativa no válida." }; }
  try {
    const saved = await saveComparisonForUser(user.id, input);
    revalidatePath("/panel");
    revalidatePath("/panel/careers");
    return { id: saved.id };
  } catch (error) {
    const code = (error as { cause?: { code?: string }; code?: string }).cause?.code ?? (error as { code?: string }).code;
    if (code === "42P01" || code === "42703") return { error: "El guardado de comparativas aún no está habilitado en esta base de datos." };
    if (error instanceof Error && !code && /oferta|titula|provincia|Selecciona/.test(error.message)) return { error: error.message };
    return { error: "No se pudo guardar la comparativa. Comprueba la conexión e inténtalo de nuevo." };
  }
}
