"use client";

import { useEffect, useRef, useState } from "react";
import "leaflet/dist/leaflet.css";
import { communityBounds, type FacultyLocation } from "./faculty-map-data";
import { facultyLocationNotice } from "./faculty-map-display";

export type FacultyPin = FacultyLocation & { color: string; degree: string; university: string; center: string };
type MapRuntime = { L: typeof import("leaflet"); map: import("leaflet").Map; markers: import("leaflet").LayerGroup; active: boolean };
export default function FacultyMapCanvas({ region, pins }: { region?: string; pins: FacultyPin[] }) {
  const container = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);
  const [runtime, setRuntime] = useState<MapRuntime | null>(null);
  useEffect(() => {
    let disposed = false;
    let destroy: (() => void) | undefined;
    import("leaflet").then((L) => {
      if (disposed || !container.current) return;
      // Leaflet's zoom-transition timeout can otherwise outlive a removed map.
      const map = L.map(container.current, { scrollWheelZoom: false, zoomAnimation: false, markerZoomAnimation: false, fadeAnimation: false });
      const instance: MapRuntime = { L, map, markers: L.layerGroup().addTo(map), active: true };
      const resize = new ResizeObserver(() => {
        if (!disposed && instance.active) map.invalidateSize({ animate: false, pan: false });
      });
      // Register cleanup before adding layers so a partial initialization also gets removed.
      destroy = () => {
        instance.active = false;
        resize.disconnect();
        map.stop();
        map.closePopup();
        map.remove();
      };
      const tiles = L.tileLayer(process.env.NEXT_PUBLIC_DEGREE_MAP_TILES_URL ?? "https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors', maxZoom: 19,
      }).addTo(map);
      tiles.on("tileerror", () => { if (!disposed) setFailed(true); });
      map.setView([40, -3], 6, { animate: false });
      resize.observe(container.current);
      setRuntime(instance);
    }).catch(() => { if (!disposed) { destroy?.(); destroy = undefined; setFailed(true); } });
    return () => { disposed = true; destroy?.(); };
  }, []);
  useEffect(() => {
      if (!runtime?.active) return;
      const { L, map, markers: markerLayer } = runtime;
      map.stop();
      map.closePopup();
      markerLayer.clearLayers();
      const bounds = communityBounds[region ?? ""];
      const view = bounds ? L.latLngBounds([bounds[1], bounds[0]], [bounds[3], bounds[2]]) : L.latLngBounds([35.7, -9.5], [43.9, 4.5]);
      const groups = new Map<string, FacultyPin[]>();
      pins.forEach((pin) => { const key = `${pin.latitude},${pin.longitude}`; groups.set(key, [...(groups.get(key) ?? []), pin]); });
      groups.forEach((group) => {
        const { latitude, longitude } = group[0];
        view.extend([latitude, longitude]);
        // Shared faculties fan out the pins while every tip keeps the same geographic anchor.
        const width = group.length > 1 ? 88 : 40;
        const anchorX = width / 2;
        const markers = group.map((pin, index) => {
          const angle = group.length === 1 ? 0 : (index - (group.length - 1) / 2) * 40;
          const fictional = pin.precision === "fictional";
          const symbol = fictional ? '<circle cx="0" cy="-28" r="9" fill="white"/><text x="0" y="-22" text-anchor="middle" fill="#172033" font-size="20" font-weight="bold">!</text>' : '<circle cx="0" cy="-28" r="5" fill="white"/>';
          return `<g transform="translate(${anchorX} 50) rotate(${angle})"><path d="M0 0 C-4 -7 -14 -18 -14 -28 A14 14 0 1 1 14 -28 C14 -18 4 -7 0 0 Z" fill="${pin.color}" stroke="${fictional ? "#172033" : "white"}" ${fictional ? 'stroke-dasharray="3 2"' : ""} stroke-width="2" stroke-linejoin="round"/>${symbol}</g>`;
        }).join("");
        const icon = L.divIcon({ className: "", html: `<svg width="${width}" height="56" viewBox="0 0 ${width} 56" aria-hidden="true" style="filter:drop-shadow(0 2px 2px #0004)">${markers}</svg>`, iconSize: [width, 56], iconAnchor: [anchorX, 50], popupAnchor: [0, -44] });
        const content = document.createElement("div");
        group.forEach((pin) => {
          const item = document.createElement("p");
          item.textContent = `${pin.degree} · ${pin.university} · ${pin.center}`;
          const notice = facultyLocationNotice(pin);
          if (notice) {
            const label = document.createElement("strong");
            label.textContent = notice;
            label.style.display = "block";
            item.append(label);
          }
          item.style.borderLeft = `4px solid ${pin.color}`;
          item.style.paddingLeft = "8px";
          content.append(item);
        });
        L.marker([latitude, longitude], { icon, title: group.map((pin) => `${pin.precision === "fictional" ? "Dirección ficticia · " : ""}${pin.degree} · ${pin.center}`).join("; ") }).addTo(markerLayer).bindPopup(content, { autoPan: false });
      });
      map.fitBounds(view, { padding: [20, 20], maxZoom: 12, animate: false });
  }, [runtime, region, pins]);
  return <>
    <div ref={container} role="region" aria-label={`Mapa de las facultades seleccionadas en ${region ?? "España"}`} className="relative z-0 h-96 w-full overflow-hidden rounded-xl border border-border" />
    {failed && <p role="status" className="text-sm">No se ha podido cargar parte del mapa. Puedes consultar los centros en los enlaces inferiores.</p>}
  </>;
}
