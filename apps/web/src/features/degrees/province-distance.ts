import provinces from "./spain-provinces.json";
import { provinceKeys } from "./faculty-map-data";

/** Great-circle distance between the existing provincial reference points. */
export function provinceDistance(from?: string | null, to?: string | null): number | undefined {
  if (!from || !to) return undefined;
  const find = (name: string) => provinces.find(province => provinceKeys(province.name).some(key => provinceKeys(name).includes(key)));
  const start = find(from), end = find(to);
  if (!start || !end) return undefined;
  const radians = Math.PI / 180;
  const latitudeDelta = (end.latitude - start.latitude) * radians;
  const longitudeDelta = (end.longitude - start.longitude) * radians;
  const haversine = Math.sin(latitudeDelta / 2) ** 2
    + Math.cos(start.latitude * radians) * Math.cos(end.latitude * radians) * Math.sin(longitudeDelta / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(Math.min(1, haversine)));
}
