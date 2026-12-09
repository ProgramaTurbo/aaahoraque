"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { Map as LeafletMap } from "leaflet";
import "leaflet/dist/leaflet.css";
import { type CiudadGeo, ciudadesPais, sugerirCiudad, poligonoSector } from "./ubicacionesErasmus";
import { type ZonaDemo, tasaMensualZona, colorTasa } from "./datosComplementos";
import { analizarEntorno, sectoresVigentes, RADIO_ENTORNO_M } from "./entornoCampus";
import type { ConsultaUniversidad, UbicacionUniversidad } from "./buscarCampus";
import { simularCampus, type CampusSimulado } from "./ubicacionSimulada";

type Lugar = { nombre: string; lat: number; lon: number; referenciaSimulada?: boolean; referenciaUniversidad?: boolean };
type CampusEnMapa = UbicacionUniversidad | CampusSimulado;
type Localizacion = {
  clave: string;
  estado: "cargando" | "lista" | "pendiente" | "error";
  universidad: UbicacionUniversidad | null;
  centro: Lugar | null;
};
const formato = new Intl.NumberFormat("es-ES", { maximumFractionDigits: 1 });
const distancia = (m: number) => m < 1000 ? `${Math.round(m)} m` : `${formato.format(m / 1000)} km`;
const lugar = (c: CiudadGeo): Lugar => ({ nombre: c[0], lat: c[2], lon: c[3] });

let ciudadesEnMemoria: Promise<CiudadGeo[]> | null = null;
function cargarCiudades() {
  if (!ciudadesEnMemoria) {
    ciudadesEnMemoria = fetch("/erasmus/ciudades_geonames.json")
      .then(async respuesta => {
        if (!respuesta.ok) throw new Error("Catálogo de ciudades no disponible");
        return await respuesta.json() as CiudadGeo[];
      })
      .catch(error => { ciudadesEnMemoria = null; throw error; });
  }
  return ciudadesEnMemoria;
}

async function buscarUbicacion(consulta: ConsultaUniversidad): Promise<UbicacionUniversidad | null> {
  const respuesta = await fetch("/api/erasmus/campus", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(consulta),
    signal: AbortSignal.timeout(45000),
  });
  if (!respuesta.ok) throw new Error("No se pudo consultar la ubicación de la universidad");
  const datos = await respuesta.json() as { ubicacion: UbicacionUniversidad | null };
  return datos.ubicacion ?? null;
}

// Alternativa local: usa exactamente los mismos poligonos y coordenadas que el KPI.
// Se muestra inmediatamente al desplegar el mapa, incluso sin teselas ni Leaflet.
function PlanoEsquematico({ centro, universidad, zonas }: {
  centro: Lugar | null; universidad: CampusEnMapa | null; zonas: ZonaDemo[];
}) {
  const origen = universidad ?? centro;
  if (!origen) return null;
  const escalaLon = 111320 * Math.max(0.1, Math.cos(origen.lat * Math.PI / 180));
  const proyectar = (lat: number, lon: number): [number, number] => [
    (lon - origen.lon) * escalaLon, (origen.lat - lat) * 111320,
  ];
  const celdas = centro ? zonas.map(z => ({ z, puntos: poligonoSector(centro.lat, centro.lon, z.fila, z.columna).map(([lat, lon]) => proyectar(lat, lon)) })) : [];
  const puntos = celdas.flatMap(c => c.puntos);
  const xmin = Math.min(-1800, ...puntos.map(p => p[0])), xmax = Math.max(1800, ...puntos.map(p => p[0]));
  const ymin = Math.min(-1800, ...puntos.map(p => p[1])), ymax = Math.max(1800, ...puntos.map(p => p[1]));
  const escala = Math.min(640 / (xmax - xmin), 300 / (ymax - ymin));
  const x = (n: number) => 360 + (n - (xmin + xmax) / 2) * escala;
  const y = (n: number) => 185 + (n - (ymin + ymax) / 2) * escala;
  return <svg viewBox="0 0 720 370" className="h-full w-full" role="img" aria-label="Plano esquemático de las zonas simuladas y de la ubicación universitaria, sin cartografía de calles">
    <rect width="720" height="370" fill="#e2e8f0" />
    {celdas.map(({ z, puntos: vertices }) => {
      const color = colorTasa(tasaMensualZona(z));
      const mx = vertices.reduce((a, p) => a + p[0], 0) / vertices.length;
      const my = vertices.reduce((a, p) => a + p[1], 0) / vertices.length;
      return <g key={`${z.fila}-${z.columna}`}>
        <polygon points={vertices.map(p => `${x(p[0])},${y(p[1])}`).join(" ")} fill={color} fillOpacity={0.28} stroke={color} strokeWidth={2}>
          <title>{`Zona ${z.zona} · ${formato.format(tasaMensualZona(z))} / 1.000 hab./mes · simulación`}</title>
        </polygon>
        <text x={x(mx)} y={y(my)} fill="#334155" textAnchor="middle" fontSize="12" fontWeight="600">{z.zona}</text>
      </g>;
    })}
    {universidad && <g>
      <circle cx={x(0)} cy={y(0)} r={RADIO_ENTORNO_M * escala} stroke="#0284c7" strokeWidth="2" strokeDasharray="5 4" fill="#0284c7" fillOpacity=".08" />
      <g transform={`translate(${x(0)} ${y(0)})`}>
        <path d="M0 0S-14 -15 -14 -24a14 14 0 1 1 28 0C14 -15 0 0 0 0Z" fill="#0284c7" stroke="white" strokeWidth="2" />
        <path d="M-8 -25 0 -30 8 -25Z M-6 -23V-17 M0 -23V-17 M6 -23V-17 M-8 -16H8" fill="white" stroke="white" strokeWidth="1.5" />
        <text x="0" y="-46" fill="#0f172a" stroke="#e2e8f0" strokeWidth="3" paintOrder="stroke" fontSize="13" fontWeight="700" textAnchor="middle">Universidad</text>
      </g>
    </g>}
    <rect x="12" y="12" width="230" height="24" rx="4" fill="#0f172a" />
    <text x="22" y="28" fill="white" fontSize="11" fontWeight="600">PLANO ESQUEMÁTICO · SIMULACIÓN</text>
    <g transform="translate(18 348)"><line x1="0" y1="0" x2={1000 * escala} y2="0" stroke="#334155" strokeWidth="3" /><text x="0" y="-6" fontSize="10" fill="#334155">1 km</text></g>
  </svg>;
}

function Plano({ centro, universidad, zonas, visible }: {
  centro: Lugar | null; universidad: CampusEnMapa | null; zonas: ZonaDemo[]; visible: boolean;
}) {
  const contenedor = useRef<HTMLDivElement>(null);
  const mapa = useRef<LeafletMap | null>(null);
  const [listo, setListo] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!visible || !contenedor.current || (!centro && !universidad)) return;
    let activo = true;
    let frame: number | null = null;
    let observador: ResizeObserver | null = null;
    let teselaCargada = false;
    setListo(false);
    setError("");
    const espera = window.setTimeout(() => {
      if (activo && !teselaCargada) setError("El mapa base no ha respondido. Se muestra el plano esquemático con los mismos datos del análisis.");
    }, 6500);
    // Esperar al siguiente fotograma: <details> ya tiene dimensiones visibles.
    frame = requestAnimationFrame(() => {
      import("leaflet").then(modulo => {
        if (!activo || !contenedor.current) return;
        const L = typeof modulo.map === "function" ? modulo : (modulo as unknown as { default: typeof modulo }).default;
        const m = L.map(contenedor.current, { scrollWheelZoom: false, zoomControl: true, attributionControl: true });
        mapa.current = m;
        // Leaflet necesita una vista inicial antes de proyectar un circulo o calcular sus limites.
        const origen = universidad ?? centro!;
        m.setView([origen.lat, origen.lon], 13);
        const capa = L.featureGroup().addTo(m);
        if (centro) for (const z of zonas) {
          const tasa = tasaMensualZona(z), color = colorTasa(tasa);
          const poligono = L.polygon(poligonoSector(centro.lat, centro.lon, z.fila, z.columna), {
            color, weight: 2, fillColor: color, fillOpacity: 0.30,
          }).addTo(capa);
          const etiqueta = document.createElement("span");
          etiqueta.textContent = `Zona ${z.zona} · ${formato.format(tasa)} / 1.000 hab./mes (simulado)`;
          poligono.bindTooltip(etiqueta);
          const detalle = document.createElement("div");
          detalle.textContent = `${etiqueta.textContent}. Zona ficticia; no es un dato policial.`;
          poligono.bindPopup(detalle);
        }
        if (universidad) {
          const punto: [number, number] = [universidad.lat, universidad.lon];
          const circulo = L.circle(punto, { radius: RADIO_ENTORNO_M, color: "#0284c7", weight: 2, dashArray: "6 5", fillOpacity: 0.04, interactive: false }).addTo(m);
          const icono = L.divIcon({ className: "", html: '<svg width="36" height="46" viewBox="0 0 36 46" aria-hidden="true"><path d="M18 44S2 27 2 18a16 16 0 1 1 32 0c0 9-16 26-16 26Z" fill="#0284c7" stroke="white" stroke-width="2"/><path d="m9 15 9-5 9 5v2H9Zm2 4h3v7h-3Zm6 0h3v7h-3Zm6 0h3v7h-3ZM9 28h18" fill="white" stroke="white" stroke-width="1.5"/></svg>', iconSize: [36, 46], iconAnchor: [18, 44], tooltipAnchor: [0, -42] });
          const marcador = L.marker(punto, { icon: icono, title: universidad.nombre, zIndexOffset: 1000 }).addTo(m);
          const texto = document.createElement("div");
          texto.textContent = `${universidad.nombre}${universidad.tipo === "simulada" ? " · ubicación de referencia" : ""}`;
          marcador.bindPopup(texto);
          marcador.bindTooltip(universidad.tipo === "simulada" ? "Universidad · punto de referencia" : "Universidad de destino", { permanent: true, direction: "top", opacity: 1 });
          m.fitBounds(circulo.getBounds().pad(0.8), { padding: [25, 30], maxZoom: 15 });
        } else if (centro) {
          if (capa.getLayers().length) m.fitBounds(capa.getBounds(), { padding: [18, 18], maxZoom: 13 });
          else m.setView([centro.lat, centro.lon], 12);
        }
        L.control.scale({ imperial: false }).addTo(m);
        L.tileLayer(process.env.NEXT_PUBLIC_ERASMUS_TILE_URL || "https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
          maxZoom: 19, updateWhenIdle: true, updateWhenZooming: false,
          attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a>',
          referrerPolicy: "strict-origin-when-cross-origin",
        }).on("tileload", () => {
          if (!activo) return;
          teselaCargada = true;
          window.clearTimeout(espera);
          setListo(true);
          setError("");
        }).on("tileerror", () => {
          if (activo && !teselaCargada) setError("No se ha podido cargar el fondo de calles. Se muestra el plano esquemático.");
        }).addTo(m);
        m.invalidateSize();
        if (typeof ResizeObserver !== "undefined") {
          observador = new ResizeObserver(() => { if (activo) m.invalidateSize({ pan: false }); });
          observador.observe(contenedor.current);
        }
      }).catch(causa => {
        console.error("Erasmus: error al iniciar Leaflet", causa);
        if (activo) {
          setListo(false);
          setError("No se ha podido iniciar el mapa interactivo. Se muestra el plano esquemático con el mismo pin y las mismas zonas.");
          window.clearTimeout(espera);
          mapa.current?.remove();
          mapa.current = null;
        }
      });
    });
    return () => {
      activo = false;
      window.clearTimeout(espera);
      if (frame !== null) cancelAnimationFrame(frame);
      observador?.disconnect();
      mapa.current?.remove();
      mapa.current = null;
    };
  }, [centro, universidad, zonas, visible]);

  return <div className="space-y-2">
    <div className="relative z-0 overflow-hidden rounded-xl border border-zinc-700" style={{ height: 420 }}>
      {(!visible || !listo) && <div className="absolute inset-0"><PlanoEsquematico centro={centro} universidad={universidad} zonas={zonas} /></div>}
      <div ref={contenedor} className="absolute inset-0 h-full w-full bg-zinc-800" style={{ opacity: visible && listo ? 1 : 0, pointerEvents: visible && listo ? "auto" : "none" }} aria-hidden={!visible || !listo} aria-label={`Plano de ${universidad?.nombre ?? centro?.nombre ?? "la ciudad"}`} />
      <span className="pointer-events-none absolute bottom-7 left-3 z-[500] rounded bg-zinc-950/85 px-2 py-1 text-[10px] font-semibold text-white">ZONAS SIMULADAS</span>
    </div>
    {error ? <p role="status" className="text-xs text-amber-400">{error}</p> : visible && !listo ? <p role="status" className="text-xs text-zinc-400">Cargando el mapa de calles…</p> : null}
    <div className="flex flex-wrap gap-x-4 gap-y-2 text-xs text-zinc-300">
      {[...(universidad ? [["#0284c7", "Universidad y radio de 1 km"]] : []), ["#16a34a", "Incidencia baja"], ["#eab308", "Incidencia media"], ["#dc2626", "Incidencia alta"]].map(([color, etiqueta]) =>
        <span key={etiqueta} className="inline-flex items-center gap-2"><span aria-hidden="true" className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: color }} />{etiqueta}</span>)}
    </div>
  </div>;
}

export default function MapaSeguridadCiudad({ universidad, pais, ciudad, zonas }: {
  universidad: string;
  pais: string;
  ciudad: string | null;
  zonas: ZonaDemo[];
  // Compatibilidad si una versión anterior del componente padre aún envía estas props.
  abierto?: boolean;
  cambiarMapa?: () => void;
}) {
  const [mapaAbierto, setMapaAbierto] = useState(false);
  const clave = JSON.stringify([universidad, pais, ciudad]);
  const [localizacion, setLocalizacion] = useState<Localizacion>({
    clave: "", estado: "cargando", universidad: null, centro: null,
  });

  useEffect(() => {
    let activo = true;
    const base: Localizacion = { clave, estado: "cargando", universidad: null, centro: null };
    setLocalizacion(base);
    (async () => {
      const catalogo = await cargarCiudades().catch(() => [] as CiudadGeo[]);
      if (!activo) return;
      const delPais = ciudadesPais(catalogo, pais);
      const sugerida = sugerirCiudad(delPais, ciudad, universidad);
      const paises = new Set(delPais.map(c => c[1]));
      const iso = sugerida?.[1] ?? (paises.size === 1 ? delPais[0][1] : null);
      // Si la ciudad no está identificada, usar una ciudad de referencia del país
      // SOLO para el escenario ficticio, sin atribuirle el campus real.
      const alternativa = !sugerida && delPais !== catalogo && delPais.length
        ? delPais.reduce((a, b) => b[5] > a[5] ? b : a) : null;
      const centro: Lugar | null = sugerida ? lugar(sugerida)
        : alternativa ? { ...lugar(alternativa), referenciaSimulada: true } : null;
      // El escenario provisional aparece ya, aunque la consulta externa tarde.
      setLocalizacion({ ...base, centro });
      try {
        const ubicacion = await buscarUbicacion({ universidad, pais, ciudad, iso, centro: sugerida ? centro : null });
        // Si hay coordenadas publicadas pero no una ciudad identificada, anclar
        // las zonas ficticias a ese punto en vez de a una ciudad arbitraria.
        const referencia = ubicacion && !sugerida
          ? { nombre: ubicacion.nombre, lat: ubicacion.lat, lon: ubicacion.lon, referenciaUniversidad: true }
          : centro;
        if (activo) setLocalizacion({
          clave, estado: ubicacion ? "lista" : "pendiente", universidad: ubicacion, centro: referencia,
        });
      } catch {
        if (activo) setLocalizacion({ ...base, estado: "error", centro });
      }
    })().catch(() => {
      if (activo) setLocalizacion({ ...base, estado: "error" });
    });
    return () => { activo = false; };
  }, [clave, universidad, pais, ciudad]);

  // No reutilizar el resultado anterior mientras cambian los destinos.
  const actual = localizacion.clave === clave ? localizacion : null;
  const publicada = actual?.universidad ?? null;
  const centro = actual?.centro ?? null;
  const cargando = !actual || actual.estado === "cargando";
  const zonasAnio = useMemo(() => sectoresVigentes(zonas), [zonas]);
  const ubicacion = useMemo(() => publicada ?? (centro ? simularCampus(universidad, pais, centro, zonasAnio) : null),
    [publicada, centro, universidad, pais, zonasAnio]);
  const simulada = ubicacion?.tipo === "simulada";
  const esperandoDatos = cargando && !ubicacion;
  const hayMapa = !!(ubicacion || centro);
  const enlaceBusqueda = `https://www.openstreetmap.org/search?query=${encodeURIComponent(`${universidad}, ${pais}`)}`;
  const analisis = useMemo(() => ubicacion && centro && zonasAnio.length
    ? analizarEntorno(centro, ubicacion, zonasAnio) : null, [ubicacion, centro, zonasAnio]);
  const tasa = analisis?.sectores.length ? Math.max(...analisis.sectores.map(tasaMensualZona)) : null;
  const nivel = tasa === null ? null : tasa >= 4.5 ? "Alta" : tasa >= 2.5 ? "Media" : "Baja";
  const sector = analisis?.sectores.length
    ? analisis.sectores.map(z => z.zona).join(" / ")
    : analisis ? "Fuera de la zona cubierta" : "—";

  return <div className="space-y-3">
    <div aria-live="polite" className="min-h-5 text-xs text-zinc-400">
      {simulada ? <>
        <span className="font-semibold text-amber-400">Ubicación de referencia</span>
        {centro?.referenciaSimulada ? ` · Escenario de referencia: ${centro.nombre} (ciudad del destino no confirmada)` : centro ? ` · ${centro.nombre}` : ""}
        {cargando ? " · Consultando coordenadas publicadas…" : " · No se dispone de coordenadas confirmadas."}
      </> : publicada ? <>
        {publicada.tipo === "campus" ? "Campus identificado" : "Ubicación de referencia de la universidad"}
        {centro?.referenciaUniversidad ? " · Zonas ficticias centradas en la universidad" : ciudad ? ` · ${ciudad}` : ""}
        {" · "}<a className="underline underline-offset-2" href={publicada.fuenteUrl} target="_blank" rel="noopener noreferrer">Fuente de la ubicación</a>
      </> : cargando ? "Cargando la referencia de la ciudad…"
        : "No se dispone de una referencia geográfica para situar la universidad."}
    </div>

    <div className="grid gap-2 sm:grid-cols-3" aria-busy={esperandoDatos}>
      <div className="min-w-0 rounded-xl bg-zinc-800/50 p-3">
        <p className="text-xs text-zinc-400">Zona de la universidad</p>
        <p className="mt-2 break-words text-base font-semibold" style={{ color: tasa === null ? undefined : colorTasa(tasa) }}>{esperandoDatos ? "…" : sector}</p>
        {nivel && <p className="mt-1 text-xs text-zinc-400">Incidencia simulada: {nivel.toLowerCase()}</p>}
      </div>
      <div className="min-w-0 rounded-xl bg-zinc-800/50 p-3" title="IEZR: porcentaje de la superficie del círculo de 1 km que coincide con zonas rojas simuladas.">
        <p className="text-xs text-zinc-400">Entorno en zonas rojas · IEZR</p>
        <p className="mt-2 text-2xl font-semibold tabular-nums">{esperandoDatos ? "…" : analisis?.exposicion != null ? `${formato.format(analisis.exposicion)} %` : "—"}</p>
        <p className="mt-1 text-xs text-zinc-400">Dentro de un radio de 1 km</p>
      </div>
      <div className="min-w-0 rounded-xl bg-zinc-800/50 p-3">
        <p className="text-xs text-zinc-400">Zona roja más cercana</p>
        <p className="mt-2 text-xl font-semibold tabular-nums">{esperandoDatos ? "…" : !analisis ? "—" : analisis.distanciaRoja === null ? "No hay en el mapa" : analisis.distanciaRoja === 0 ? "Dentro de ella" : distancia(analisis.distanciaRoja)}</p>
        <p className="mt-1 text-xs text-zinc-400">Distancia en línea recta</p>
      </div>
    </div>

    {ubicacion && (!analisis || analisis.exposicion === null) && <p className="text-xs text-zinc-400">
      {analisis ? "La cobertura de zonas no abarca todo el entorno: no se calcula el IEZR."
        : "Faltan zonas simuladas para calcular el análisis del entorno."}
    </p>}
    {analisis?.exposicion != null && <p className="text-xs text-zinc-400">
      {analisis.exposicion < 0.05
        ? "El entorno de 1 km no coincide con ninguna zona roja de la simulación."
        : `El ${formato.format(analisis.exposicion)} % del entorno coincide con zonas rojas de la simulación.`}
    </p>}

    <details className="group" onToggle={evento => setMapaAbierto(evento.currentTarget.open)}>
      <summary className="w-fit cursor-pointer select-none rounded-lg border border-sky-500 px-4 py-2 text-sm font-semibold text-sky-300 hover:bg-sky-500/10">
        <span className="group-open:hidden">Ver mapa</span><span className="hidden group-open:inline">Ocultar mapa</span>
      </summary>
      <div className="pt-3">
      {hayMapa ? <>
        <Plano centro={centro} universidad={ubicacion} zonas={zonasAnio} visible={mapaAbierto} />
        <p className="mt-2 text-xs text-zinc-400">{simulada ? <>El pin es un punto orientativo de demostración; no corresponde a una dirección universitaria verificada. </> : publicada ? <>
          El pin muestra la ubicación publicada de {publicada.nombre}. {publicada.tipo === "universidad" ? "No se ha confirmado una sede académica concreta. " : ""}
        </> : <>Mapa de {centro?.nombre}. No se ha identificado una ubicación para el campus. </>}
          Zonas ficticias; no representan barrios oficiales. Referencia urbana: <a className="underline" href="https://www.geonames.org/" target="_blank" rel="noopener noreferrer">GeoNames (CC BY 4.0)</a>.</p>
      </> : <p className="rounded-lg border border-zinc-700 p-3 text-sm text-zinc-400" role="status">{cargando ? "Cargando la referencia de la ciudad…" : "No se ha encontrado una referencia urbana suficiente para situar las zonas."}</p>}
      {!ubicacion && <a className="mt-2 inline-block text-xs text-sky-400 underline" href={enlaceBusqueda} target="_blank" rel="noopener noreferrer">Consultar ubicación en OpenStreetMap</a>}
      </div>
    </details>
  </div>;
}
