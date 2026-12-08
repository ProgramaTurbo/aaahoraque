"use client";

import { useEffect, useMemo, useState } from "react";
import { degreeColors, type selectedDegreeOffers } from "./kpi-comparison-data";
import { regionForProvince, type FacultyLocation } from "./faculty-map-data";
import FacultyMapCanvas from "./faculty-map-canvas";
import { displayFacultyLocation, facultyLocationNotice } from "./faculty-map-display";

type LocationResult = { offeringId: string; location: FacultyLocation | null; status: "found" | "not_found" | "unavailable" };
export function SelectedFacultiesMap({ selected, province }: { selected: ReturnType<typeof selectedDegreeOffers>; province: string }) {
  const region = regionForProvince(province);
  const idsKey = JSON.stringify(selected.flatMap(({ offering }) => offering ? [offering.id] : []).sort());
  const [result, setResult] = useState<{ key: string; data?: LocationResult[]; error?: string }>();
  const [attempt, setAttempt] = useState(0);
  const key = JSON.stringify([idsKey, attempt]);
  useEffect(() => {
    const ids: string[] = JSON.parse(idsKey);
    if (!ids.length) return;
    const abort = new AbortController();
    const params = new URLSearchParams({ v: "4" });
    ids.forEach((id) => params.append("offering", id));
    fetch(`/api/degrees/faculty-locations?${params}`, { signal: abort.signal }).then(async (response) => {
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "No se pueden consultar las ubicaciones.");
      if (!Array.isArray(body.data)) throw new Error("La respuesta de ubicaciones no es válida.");
      if (!abort.signal.aborted) setResult({ key, data: body.data });
    }).catch((error) => { if (!abort.signal.aborted) setResult({ key, error: error.message }); });
    return () => abort.abort();
  }, [idsKey, key]);
  const locations = result?.key === key ? result.data : undefined;
  const displayedLocations = useMemo(() => selected.flatMap(({ offering }) => offering ? [displayFacultyLocation(
    offering.id, offering.province || province, locations?.find(item => item.offeringId === offering.id)?.location,
  )] : []), [selected, province, locations]);
  const pins = useMemo(() => selected.flatMap(({ degree, offering }, index) => {
    const location = displayedLocations.find(item => item.offeringId === offering?.id);
    return offering && location ? [{ ...location, color: degreeColors[index], degree: degree.name, university: offering.university.name, center: offering.center?.name ?? "Centro sin indicar" }] : [];
  }), [selected, displayedLocations]);
  return <section className="space-y-4 border-t border-control-border/50 pt-6" aria-labelledby="selected-faculties-title">
    <h3 id="selected-faculties-title" className="font-display text-2xl">Tus facultades en {region ?? province}</h3>
    <p className="text-sm">Centros elegidos en los desplegables. Los colores corresponden a las tres titulaciones. Las chinchetas con «!» y borde discontinuo indican una dirección ficticia.</p>
    <FacultyMapCanvas region={region} pins={pins} />
    {result?.key !== key && <p role="status" className="text-sm">Consultando las ubicaciones guardadas…</p>}
    {result?.key === key && result.error && <p role="status" className="text-sm">{result.error} <button type="button" className="underline" onClick={() => setAttempt((n) => n + 1)}>Reintentar</button></p>}
    <ul className="grid gap-3 text-sm md:grid-cols-3">
      {selected.map(({ degree, offering }, index) => {
        const location = displayedLocations.find(candidate => candidate.offeringId === offering?.id);
        const notice = location && facultyLocationNotice(location);
        return <li key={degree.id} className="border-l-4 pl-3" style={{ borderColor: degreeColors[index] }}>
          <p className="font-semibold">{degree.name}</p>
          {offering ? <><p>{offering.university.name} · {offering.center?.name ?? "Centro sin indicar"}</p>
            {location && <>
              {notice && <p className={location.precision === "fictional" ? "mt-2 font-semibold" : undefined}>{notice}</p>}
              {location.precision === "fictional" ? <p className="text-xs">{location.address}</p> : <a href={location.osmUrl} target="_blank" rel="noreferrer" className="underline">Ver ubicación en OpenStreetMap</a>}
              {location.sourceUrl && <p><a href={location.sourceUrl} target="_blank" rel="noreferrer" className="underline">Fuente de la ubicación del centro</a></p>}
              {location.sourceName && <p className="mt-1 text-xs">{location.sourceName}{location.retrievedAt && ` · Consultado el ${new Intl.DateTimeFormat("es-ES", { timeZone: "Europe/Madrid" }).format(new Date(location.retrievedAt))}`}</p>}
            </>}
          </> : <p>Sin centro seleccionado.</p>}
        </li>;
      })}
    </ul>
    <p className="text-xs">Cartografía de OpenStreetMap. Las ubicaciones documentadas proceden del catálogo y conservan su fuente. Cuando falta una ubicación o no puede consultarse, se muestra una referencia ficticia en la provincia, identificada con «!»; no es una dirección real ni una estimación del centro. Si solo se conoce el campus se indica expresamente.</p>
  </section>;
}
