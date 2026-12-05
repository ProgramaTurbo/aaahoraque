import { regions } from "./orientation-profile";

export const placeKey = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const aliases: Record<string, string> = { "la coruna": "a coruna", orense: "ourense", lerida: "lleida", gerona: "girona", vizcaya: "bizkaia", guipuzcoa: "gipuzkoa", alava: "araba", baleares: "illes balears" };
export const provinceKeys = (value: string) => value.split("/").map((part) => { const key = placeKey(part); return aliases[key] ?? key; });
export function regionForProvince(province: string) {
  return Object.entries(regions).find(([, provinces]) => provinces.some((candidate) => provinceKeys(candidate).some((key) => provinceKeys(province).includes(key))))?.[0];
}
// Geographic viewports, not faculty positions: west, south, east, north.
export const communityBounds: Record<string, [number, number, number, number]> = {
  "Andalucía": [-7.6, 35.9, -1.6, 38.8], "Aragón": [-2.2, 39.8, 0.8, 42.95],
  "Asturias": [-7.2, 42.85, -4.45, 43.7], "Illes Balears": [1.1, 38.6, 4.4, 40.2],
  "Canarias": [-18.2, 27.5, -13.3, 29.5], "Cantabria": [-4.9, 42.7, -3.1, 43.6],
  "Castilla-La Mancha": [-5.5, 38, -0.8, 41.4], "Castilla y León": [-7.1, 40.05, -1.7, 43.3],
  "Cataluña": [0.1, 40.5, 3.4, 42.9], "Comunitat Valenciana": [-1.6, 37.8, 0.6, 40.9],
  "Extremadura": [-7.6, 37.9, -4.6, 40.5], "Galicia": [-9.4, 41.8, -6.7, 43.85],
  "Madrid": [-4.6, 39.85, -3, 41.2], "Murcia": [-2.4, 37.3, -0.6, 38.8],
  "Navarra": [-2.6, 41.85, -0.7, 43.35], "País Vasco": [-3.5, 42.45, -1.7, 43.5],
  "La Rioja": [-3.2, 41.9, -1.65, 42.7], "Ceuta": [-5.4, 35.86, -5.27, 35.93], "Melilla": [-3.01, 35.26, -2.91, 35.33],
};
export type FacultyLocation = { offeringId: string; latitude: number; longitude: number; name: string; address: string; osmUrl: string; precision?: "faculty" | "campus" | "fictional"; sourceUrl?: string; sourceName?: string; retrievedAt?: string };
export type PhotonFeature = { geometry?: { type?: string; coordinates?: number[] }; properties?: Record<string, unknown> };
export function matchFaculty(features: PhotonFeature[], center: string, province: string): Omit<FacultyLocation, "offeringId"> | null {
  const bounds = communityBounds[regionForProvince(province) ?? ""];
  if (!bounds) return null;
  const matches = features.flatMap((feature) => {
    const p = feature.properties ?? {};
    const [longitude, latitude] = feature.geometry?.coordinates ?? [];
    if (feature.geometry?.type !== "Point" || !Number.isFinite(latitude) || !Number.isFinite(longitude)
      || longitude < bounds[0] || longitude > bounds[2] || latitude < bounds[1] || latitude > bounds[3]
      || p.countrycode !== "ES" || typeof p.name !== "string" || placeKey(p.name) !== placeKey(center)) return [];
    const addressParts = [p.county, p.city, p.state, p.district].filter((v): v is string => typeof v === "string");
    if (!addressParts.some((part) => provinceKeys(part.replace(/^(provincia|comunidad) de /i, "")).some((key) => provinceKeys(province).includes(key)))) return [];
    const osmType = { N: "node", W: "way", R: "relation" }[String(p.osm_type)];
    if (!osmType || !Number.isSafeInteger(p.osm_id)) return [];
    return [{ latitude, longitude, name: p.name, address: [p.street, p.housenumber, p.city].filter(Boolean).join(", "), osmUrl: `https://www.openstreetmap.org/${osmType}/${p.osm_id}` }];
  });
  // An ambiguous name must not silently select a different campus.
  const unique = [...new Map(matches.map((match) => [match.osmUrl, match])).values()];
  if (unique.length === 1) return unique[0];
  // OSM can describe one building as both a POI node and a building polygon.
  // Only merge near-identical positions sharing their actual street address.
  if (unique.length > 1 && unique[0].address.includes(",") && unique.every((item) => item.address === unique[0].address
    && Math.hypot((item.latitude - unique[0].latitude) * 111_000, (item.longitude - unique[0].longitude) * 85_000) < 80)) return unique[0];
  return null;
}
