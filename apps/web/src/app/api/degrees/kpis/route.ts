import { getDegreeKpis, getOfferingComparisonKpis } from "@/lib/degrees/kpi-repository";
export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const offering = params.get("offering") ?? "";
  const source = params.get("source") ?? "synthetic";
  const page = Number(params.get("page") ?? 1);
  const year = params.has("year") ? Number(params.get("year")) : undefined;
  const ids = params.getAll("offerings");
  const validId = (id: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
  if ((ids.length ? ids.length > 200 || ids.some((id) => !validId(id)) || year === undefined : !validId(offering))
    || !["synthetic", "official"].includes(source) || !Number.isInteger(page) || page < 1 || page > 1000
    || year !== undefined && (!Number.isInteger(year) || year < 1950 || year > 2150)) {
    return Response.json({ error: "Parámetros de consulta no válidos" }, { status: 400 });
  }
  try {
    if (ids.length) return Response.json({ data: await getOfferingComparisonKpis([...new Set(ids)], source as "synthetic" | "official", year!) }, { headers: { "Cache-Control": "no-store" } });
    const data = await getDegreeKpis(offering, source as "synthetic" | "official", year, page);
    return data ? Response.json({ data }, { headers: { "Cache-Control": "no-store" } })
      : Response.json({ error: "Oferta no encontrada" }, { status: 404 });
  } catch (error) {
    const code = (error as { cause?: { code?: string }; code?: string }).cause?.code ?? (error as { code?: string }).code;
    if (code === "42P01" || code === "42703") return Response.json({ data: null, status: "not_initialized", message: "Las estadísticas aún no están publicadas." });
    console.error("Degree KPI query failed", code ?? "unknown");
    return Response.json({ error: "No se pueden consultar las estadísticas académicas" }, { status: 503 });
  }
}
