import { placeKey, provinceKeys, type FacultyLocation } from "./faculty-map-data";

// Reviewed campus/centre mappings. Never use a university's headquarters as a
// fallback for an arbitrary faculty. Coordinates identify the linked OSM object.
const reviewed = [
  { university: "Universidad Autónoma de Madrid", center: "Facultad de Ciencias", province: "Madrid",
    latitude: 40.5454288, longitude: -3.6952067, name: "Facultad de Ciencias", address: "Avenida de Francisco Tomás y Valiente, 7, Cantoblanco, Madrid",
    osmUrl: "https://www.openstreetmap.org/way/295692386", precision: "faculty" as const,
    sourceUrl: "https://www.uam.es/ciencias/facultad/conocenos" },
  { university: "Universidad Complutense de Madrid", center: "Facultad de Ciencias Geológicas", province: "Madrid",
    latitude: 40.4489962, longitude: -3.7253647, name: "Facultad de Ciencias Biológicas y Ciencias Geológicas", address: "Calle de José Antonio Novais, 12, Madrid",
    osmUrl: "https://www.openstreetmap.org/way/15431473", precision: "faculty" as const,
    sourceUrl: "https://geologicas.ucm.es/localizacion-y-contacto" },
  { university: "Universidad Francisco de Vitoria", center: "Facultad de Ciencias de la Salud", province: "Madrid",
    latitude: 40.4402647, longitude: -3.8339056, name: "Campus de la Universidad Francisco de Vitoria", address: "Carretera de Pozuelo a Majadahonda, km 1,800, Pozuelo de Alarcón",
    osmUrl: "https://www.openstreetmap.org/way/29337964", precision: "campus" as const,
    sourceUrl: "https://gestiona3.madrid.org/bvirtual/BVCM051771.pdf#page=11" },
];
export function reviewedFacultyLocation(center: string, university: string, province: string): Omit<FacultyLocation, "offeringId"> | null {
  const found = reviewed.find((item) => placeKey(item.university) === placeKey(university) && placeKey(item.center) === placeKey(center)
    && provinceKeys(item.province).some((key) => provinceKeys(province).includes(key)));
  if (!found) return null;
  const { latitude, longitude, name, address, osmUrl, precision, sourceUrl } = found;
  return { latitude, longitude, name, address, osmUrl, precision, sourceUrl };
}
