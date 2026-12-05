import { getFacultyLocations } from "@/lib/degrees/faculty-locations";
export async function GET(request: Request) {
  const ids = [...new Set(new URL(request.url).searchParams.getAll("offering"))];
  if (!ids.length || ids.length > 3 || ids.some((id) => !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id))) {
    return Response.json({ error: "Selecciona entre una y tres ofertas válidas." }, { status: 400 });
  }
  try {
    const data = await getFacultyLocations(ids);
    return Response.json({ data }, { headers: { "Cache-Control": "no-store" } });
  }
  catch { return Response.json({ error: "No se pueden consultar las ubicaciones." }, { status: 503 }); }
}
