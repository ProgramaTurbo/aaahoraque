import provinces from "./spain-provinces.json";
import { provinceKeys, type FacultyLocation } from "./faculty-map-data";

/** Display-only reference: never an inferred or verified faculty address. */
export function fictionalFacultyLocation(offeringId: string, province: string): FacultyLocation {
  const reference = provinces.find(item => provinceKeys(item.name).some(key => provinceKeys(province).includes(key)));
  return {
    offeringId, latitude: reference?.latitude ?? 40.4168, longitude: reference?.longitude ?? -3.7038,
    precision: "fictional", name: "Ubicación ficticia de demostración",
    address: `Dirección ficticia · referencia en ${reference?.name ?? "España (provincia no identificada)"}`,
    osmUrl: "",
  };
}

export function facultyLocationNotice(location: FacultyLocation): string | undefined {
  if (location.precision === "fictional") return "Dirección ficticia. Punto de demostración; no corresponde a la ubicación real del centro.";
  if (location.precision === "campus") return "Ubicación del campus; edificio concreto sin confirmar.";
}

export function displayFacultyLocation(offeringId: string, province: string, verified?: FacultyLocation | null): FacultyLocation {
  if (verified?.offeringId === offeringId && Number.isFinite(verified.latitude) && Number.isFinite(verified.longitude)
    && Math.abs(verified.latitude) <= 90 && Math.abs(verified.longitude) <= 180
    && (verified.latitude !== 0 || verified.longitude !== 0)) return verified;
  return fictionalFacultyLocation(offeringId, province);
}
