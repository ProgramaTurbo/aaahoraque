import { getProvinceLivingCosts } from "@/lib/degrees/province-living-costs";
export async function GET(request: Request) {
  const province = new URL(request.url).searchParams.get("province")?.trim();
  if (!province || province.length > 100) return Response.json({ error: "Indica una provincia válida." }, { status: 400 });
  try { return Response.json({ data: await getProvinceLivingCosts(province) }, { headers: { "Cache-Control": "no-store" } }); }
  catch { return Response.json({ error: "No se pueden consultar los costes de vida." }, { status: 503 }); }
}
