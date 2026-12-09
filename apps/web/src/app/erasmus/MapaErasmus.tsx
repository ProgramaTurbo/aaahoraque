"use client";

import { useEffect, useState } from "react";

type DestinoMapa = {
  universidad: string;
  pais: string;
  ciudad: string | null;
};

type Coordenadas = { lat: number; lon: number };

// Marcadores aproximados en el interior de cada país, NO ubicaciones de campus.
// Se contemplan los 30 países presentes en los convenios de UNIZAR.
const CENTROS_PAISES: Record<string, Coordenadas> = {
  italia: { lat: 42.8, lon: 12.6 },
  francia: { lat: 46.7, lon: 2.2 },
  alemania: { lat: 51.0, lon: 10.0 },
  portugal: { lat: 39.6, lon: -8.1 },
  polonia: { lat: 52.1, lon: 19.0 },
  rumania: { lat: 45.8, lon: 24.9 },
  belgica: { lat: 50.8, lon: 4.6 },
  turquia: { lat: 39.1, lon: 34.0 },
  grecia: { lat: 39.0, lon: 22.4 },
  austria: { lat: 47.7, lon: 14.0 },
  "republica checa": { lat: 49.9, lon: 15.3 },
  "reino unido": { lat: 54.1, lon: -2.5 },
  finlandia: { lat: 64.4, lon: 25.2 },
  holanda: { lat: 52.2, lon: 5.3 },
  "paises bajos": { lat: 52.2, lon: 5.3 },
  "irlanda eire": { lat: 53.2, lon: -8.1 },
  irlanda: { lat: 53.2, lon: -8.1 },
  suecia: { lat: 62.2, lon: 15.0 },
  hungria: { lat: 47.2, lon: 19.4 },
  lituania: { lat: 55.1, lon: 23.9 },
  noruega: { lat: 63.5, lon: 10.7 },
  croacia: { lat: 45.0, lon: 16.3 },
  estonia: { lat: 58.7, lon: 25.3 },
  eslovaquia: { lat: 48.7, lon: 19.5 },
  dinamarca: { lat: 56.0, lon: 9.6 },
  eslovenia: { lat: 46.0, lon: 14.9 },
  letonia: { lat: 56.9, lon: 24.6 },
  bulgaria: { lat: 42.7, lon: 25.4 },
  serbia: { lat: 44.0, lon: 20.7 },
  macedonia: { lat: 41.6, lon: 21.6 },
  "macedonia del norte": { lat: 41.6, lon: 21.6 },
  malta: { lat: 35.9, lon: 14.4 },
  chipre: { lat: 35.1, lon: 33.2 },
};

function normalizar(valor: string): string {
  return valor.toLowerCase()
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ").trim();
}

// Enlaces verificados solo para instituciones identificadas sin ambigüedad.
// Para el resto, no se atribuye una web ajena: se ofrece una búsqueda.
export function enlaceUniversidad(nombre: string): {
  href: string;
  oficial: boolean;
} {
  const n = normalizar(nombre);
  const conocidos: { coincide: (valor: string) => boolean; web: string }[] = [
    { coincide: (v) => /latvijas universita/.test(v), web: "https://www.lu.lv/" },
    { coincide: (v) => /^tallinn university(?: estonia)?$/.test(v), web: "https://www.tlu.ee/en" },
    { coincide: (v) => /canterbury christ church/.test(v), web: "https://www.canterbury.ac.uk/" },
    { coincide: (v) => /studi di cagliari/.test(v), web: "https://www.unica.it/it" },
    { coincide: (v) => /universidade de coimbra/.test(v), web: "https://www.uc.pt/en" },
    { coincide: (v) => /(?:universita di bologna|universita degli studi di bologna|university of bologna)/.test(v), web: "https://www.unibo.it/it" },
    { coincide: (v) => /agh university/.test(v), web: "https://www.agh.edu.pl/en/" },
  ];
  const conocido = conocidos.find((entrada) => entrada.coincide(n));
  if (conocido) return { href: conocido.web, oficial: true };
  return {
    href: `https://www.google.com/search?q=${encodeURIComponent(`${nombre} sitio web oficial universidad`)}`,
    oficial: false,
  };
}

export default function MapaEuropaErasmus({ destinos }: { destinos: DestinoMapa[] }) {
  const [activo, setActivo] = useState(0);
  useEffect(() => { setActivo(0); }, [destinos]);

  const grupos = new Map<string, { pais: string; coordenadas: Coordenadas; indices: number[] }>();
  destinos.forEach((d, indice) => {
    const clave = normalizar(d.pais);
    const coordenadas = CENTROS_PAISES[clave];
    if (!coordenadas) return;
    const grupo = grupos.get(clave) ?? { pais: d.pais, coordenadas, indices: [] };
    grupo.indices.push(indice);
    grupos.set(clave, grupo);
  });

  const marcado = destinos[activo] ?? null;
  const enlace = marcado ? enlaceUniversidad(marcado.universidad) : null;
  const sinPosicion = destinos.filter((d) => !CENTROS_PAISES[normalizar(d.pais)]);

  return (
    <section className="space-y-4 rounded-2xl border border-zinc-700 p-4 sm:p-6">
      <div>
        <h3 className="text-xl font-semibold">Tus destinos en Europa</h3>
        <p className="mt-1 text-sm text-zinc-400">
          Pulsa un marcador para explorar las universidades de ese país.
          Los puntos indican países, no la posición exacta de cada campus.
        </p>
      </div>
      <div className="relative aspect-[3/2] w-full overflow-hidden rounded-xl bg-[#0b1220] ring-1 ring-zinc-700">
        <img
          src="/erasmus/europa.svg"
          alt="Mapa de Europa con las fronteras de los países"
          className="absolute inset-0 h-full w-full select-none"
          draggable={false}
        />
        {[...grupos.entries()].map(([clave, grupo]) => {
          const { lon, lat } = grupo.coordenadas;
          const destacado = grupo.indices.includes(activo);
          const izquierda = ((lon + 15) / 60) * 100;
          const arriba = ((72 - lat) / 40) * 100;
          return (
            <button
              key={clave}
              type="button"
              aria-label={`Ver alternativas en ${grupo.pais}`}
              aria-pressed={destacado}
              title={`${grupo.pais}: ${grupo.indices.length} universidad(es)`}
              onClick={() => setActivo(grupo.indices[0])}
              className={`absolute z-10 flex h-8 w-8 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 text-xs font-bold text-zinc-950 shadow-lg transition hover:scale-125 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white sm:h-10 sm:w-10 ${destacado ? "border-white bg-amber-400 ring-4 ring-amber-400/30" : "border-white bg-cyan-400 ring-4 ring-cyan-400/20"}`}
              style={{ left: `${izquierda}%`, top: `${arriba}%` }}
            >
              {grupo.indices.length > 1 ? grupo.indices.length : "●"}
            </button>
          );
        })}
        <div className="pointer-events-none absolute bottom-2 left-2 rounded-md bg-[#0b1220]/85 px-2 py-1 text-[10px] text-zinc-300 sm:text-xs">
          Marcadores aproximados por país
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        {destinos.map((d, i) => (
          <button
            key={`${d.universidad}|${d.pais}`}
            type="button"
            onClick={() => setActivo(i)}
            aria-pressed={i === activo}
            className={`rounded-lg border p-3 text-left text-sm transition ${i === activo ? "border-amber-400 bg-amber-400/10" : "border-zinc-700 hover:border-zinc-400"}`}
          >
            <span className="block font-semibold">{d.universidad}</span>
            <span className="mt-1 block text-zinc-400">{d.pais}</span>
          </button>
        ))}
      </div>
      {marcado && enlace && (
        <div className="flex flex-col gap-3 rounded-lg border border-zinc-700 bg-zinc-900 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="font-semibold">{marcado.universidad}</p>
            <p className="text-sm text-zinc-400">{marcado.pais}{marcado.ciudad ? ` · ${marcado.ciudad}` : ""}</p>
          </div>
          <a
            href={enlace.href}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex shrink-0 items-center justify-center rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-500"
          >
            {enlace.oficial ? "Visitar web oficial ↗" : "Buscar web oficial ↗"}
          </a>
        </div>
      )}
      {sinPosicion.length > 0 && (
        <p className="text-xs text-amber-300">
          No se ha podido situar en el mapa: {sinPosicion.map((d) => d.pais).join(", ")}.
          Las alternativas siguen disponibles para comparar.
        </p>
      )}
      <p className="text-xs text-zinc-500">
        El enlace directo aparece cuando la universidad tiene una web identificada y contrastada.
        En los demás casos se abre una búsqueda de su web oficial.
      </p>
    </section>
  );
}
