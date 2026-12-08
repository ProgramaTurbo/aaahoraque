import { getCapitalTravel } from "@/lib/degrees/capital-travel";

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const origin = params.get("origin")?.trim(), destination = params.get("destination")?.trim();
  if (!origin || !destination || origin.length > 100 || destination.length > 100) {
    return Response.json({ error: "Indica las provincias de origen y destino." }, { status: 400 });
  }
  try {
    const data = await getCapitalTravel(origin, destination);
    return Response.json({ data }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ error: "No se pueden consultar los tiempos de viaje." }, { status: 503 });
  }
}
