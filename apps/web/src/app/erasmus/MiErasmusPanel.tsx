"use client";

import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import Link from "next/link";
import { actualizarPerfil, claveFavorito, coincidenPreferencias, type AccionPerfil, type FiltrosErasmus, type PerfilErasmus } from "./perfilTipos";

const boton = "inline-flex items-center justify-center rounded-xl border border-zinc-600 px-4 py-2 text-sm font-semibold hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-40";
const principal = "inline-flex items-center justify-center rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-40";
const select = "mt-1 w-full rounded-lg border border-zinc-600 bg-zinc-900 p-2.5 text-sm text-white disabled:opacity-50";
const tarjeta = "space-y-4 rounded-2xl border border-zinc-700 p-5";
const etiquetas: Record<string, string> = {
  indiferente: "Indiferente", frio: "Frío", templado: "Templado", calido: "Cálido",
  cultura: "Cultura", deporte: "Deporte", zonasVerdes: "Zonas verdes", espaciosPublicos: "Espacios públicos",
  fiesta: "Fiesta y ocio nocturno", social: "Conocer gente y socializar", actividades: "Viajes y actividades", equilibrado: "Un poco de todo",
  flexible: "Flexible", estricto: "Estricto",
};
const etiqueta = (s: string) => etiquetas[s] ?? s;
const prioridad = (n: number) => n === 0 ? "Indiferente" : `${n}/5`;
const niveles = ["A1", "A2", "B1", "B2", "C1", "C2"];
const camposPrioridad = [
  { clave: "prioridadTransporte", nombre: "Transporte público" },
  { clave: "prioridadSeguridad", nombre: "Seguridad" },
  { clave: "prioridadVivienda", nombre: "Vivienda" },
] as const;
const preferenciasOpciones = [
  { clave: "clima", nombre: "Clima", opciones: ["indiferente", "frio", "templado", "calido"] },
  { clave: "ocioCultura", nombre: "Ocio y cultura", opciones: ["indiferente", "cultura", "deporte", "zonasVerdes", "espaciosPublicos"] },
  { clave: "vidaErasmus", nombre: "Vida Erasmus", opciones: ["indiferente", "fiesta", "social", "actividades", "equilibrado"] },
] as const;
const inicial: FiltrosErasmus = {
  universidad: "unizar", universidadNombre: "Universidad de Zaragoza", centro: "", carrera: "", carreraNombre: "", ingles: "B2",
  presupuesto: 600, modoPresupuesto: "flexible", clima: "indiferente", ocioCultura: "indiferente", vidaErasmus: "indiferente",
  prioridadTransporte: 0, prioridadSeguridad: 0, prioridadVivienda: 0, modoPreferencias: "flexible",
};

type Opcion = { id: string; nombre: string };
type Catalogos = { universidades: Opcion[]; centros: string[]; carreras: Opcion[] };
type EstadoLista = "cargando" | "listo" | "error";

async function catalogo<T>(params: URLSearchParams, campo: string, signal: AbortSignal): Promise<T[]> {
  const r = await fetch(`/api/erasmus?${params}`, { credentials: "same-origin", cache: "no-store", signal });
  if (!r.ok) throw new Error("No se pudo consultar el catálogo académico.");
  const datos = await r.json();
  if (!Array.isArray(datos[campo])) throw new Error("El catálogo académico no está disponible.");
  return datos[campo] as T[];
}

function Campo({ nombre, children }: { nombre: string; children: ReactNode }) {
  return <label className="block min-w-0 text-sm font-medium">{nombre}{children}</label>;
}

/** Edita las mismas preferencias que utiliza el formulario de Erasmus. */
function EditorPreferencias({ guardadas, guardando, onGuardar, onCancelar }: {
  guardadas: FiltrosErasmus | null;
  guardando: boolean;
  onGuardar: (f: FiltrosErasmus) => Promise<void>;
  onCancelar: () => void;
}) {
  const [f, setF] = useState<FiltrosErasmus>(() => ({ ...(guardadas ?? inicial), modoPreferencias: "flexible" }));
  const [universidades, setUniversidades] = useState<Catalogos["universidades"]>([]);
  const [centros, setCentros] = useState<Catalogos["centros"]>([]);
  const [carreras, setCarreras] = useState<Catalogos["carreras"]>([]);
  const [estadoU, setEstadoU] = useState<EstadoLista>("cargando");
  const [estadoC, setEstadoC] = useState<EstadoLista>("cargando");
  const [estadoE, setEstadoE] = useState<EstadoLista>("cargando");
  const [intento, setIntento] = useState(0);
  const cambiar = <K extends keyof FiltrosErasmus>(k: K, valor: FiltrosErasmus[K]) => setF(a => ({ ...a, [k]: valor }));

  useEffect(() => {
    const c = new AbortController(); setEstadoU("cargando");
    catalogo<Opcion>(new URLSearchParams({ modo: "universidades" }), "universidades", c.signal)
      .then(lista => { if (!c.signal.aborted) { setUniversidades(lista); setEstadoU("listo"); } })
      .catch(() => { if (!c.signal.aborted) setEstadoU("error"); });
    return () => c.abort();
  }, [intento]);
  useEffect(() => {
    const c = new AbortController(); setCentros([]); setEstadoC("cargando");
    if (!f.universidad) { setEstadoC("listo"); return () => c.abort(); }
    catalogo<string>(new URLSearchParams({ universidad: f.universidad }), "centros", c.signal)
      .then(lista => { if (!c.signal.aborted) { setCentros(lista); setEstadoC("listo"); } })
      .catch(() => { if (!c.signal.aborted) setEstadoC("error"); });
    return () => c.abort();
  }, [f.universidad, intento]);
  useEffect(() => {
    const c = new AbortController(); setCarreras([]); setEstadoE("cargando");
    if (!f.centro) { setEstadoE("listo"); return () => c.abort(); }
    catalogo<Opcion>(new URLSearchParams({ universidad: f.universidad, centro: f.centro, modo: "carreras" }), "carreras", c.signal)
      .then(lista => { if (!c.signal.aborted) { setCarreras(lista); setEstadoE("listo"); } })
      .catch(() => { if (!c.signal.aborted) setEstadoE("error"); });
    return () => c.abort();
  }, [f.universidad, f.centro, intento]);

  const u = universidades.find(o => o.id === f.universidad);
  const carrera = carreras.find(o => o.id === f.carrera);
  const cargando = [estadoU, estadoC, estadoE].includes("cargando");
  const fallo = [estadoU, estadoC, estadoE].includes("error");
  const academicoValido = !!u && centros.includes(f.centro) && !!carrera;
  const presupuestoValido = Number.isFinite(f.presupuesto) && f.presupuesto >= 0 && f.presupuesto <= 100000 && (f.modoPresupuesto === "indiferente" || f.presupuesto > 0);
  const modificado = !guardadas || !coincidenPreferencias(f, guardadas);
  const puedeGuardar = academicoValido && presupuestoValido && !cargando && !fallo && !guardando && modificado;
  async function guardar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!puedeGuardar || !u || !carrera) return;
    await onGuardar({ ...f, universidadNombre: u.nombre, carreraNombre: carrera.nombre, modoPreferencias: "flexible" });
  }
  return <form onSubmit={guardar} className="space-y-5">
    <fieldset disabled={guardando} className="min-w-0 space-y-5 border-0 p-0">
      <h4 className="font-semibold">Datos académicos</h4>
      <div className="grid gap-4 sm:grid-cols-2">
        <Campo nombre="Universidad de origen"><select className={select} value={f.universidad} disabled={estadoU !== "listo"} onChange={e => { setEstadoC("cargando"); setEstadoE("cargando"); setCentros([]); setCarreras([]); setF(a => ({ ...a, universidad: e.target.value, universidadNombre: universidades.find(o => o.id === e.target.value)?.nombre ?? "", centro: "", carrera: "", carreraNombre: "" })); }}>
          <option value="">Selecciona tu universidad</option>
          {f.universidad && !u && <option value={f.universidad}>{f.universidadNombre || f.universidad}</option>}
          {universidades.map(o => <option key={o.id} value={o.id}>{o.nombre}</option>)}
        </select></Campo>
        <Campo nombre="Centro o facultad"><select className={select} value={f.centro} disabled={!f.universidad || estadoC !== "listo"} onChange={e => { setEstadoE("cargando"); setCarreras([]); setF(a => ({ ...a, centro: e.target.value, carrera: "", carreraNombre: "" })); }}>
          <option value="">{estadoC === "cargando" ? "Cargando centros…" : "Selecciona tu centro"}</option>
          {f.centro && !centros.includes(f.centro) && <option value={f.centro}>{f.centro}</option>}
          {centros.map(o => <option key={o} value={o}>{o}</option>)}
        </select></Campo>
        <Campo nombre="Carrera o área de estudios"><select className={select} value={f.carrera} disabled={!f.centro || estadoE !== "listo"} onChange={e => setF(a => ({ ...a, carrera: e.target.value, carreraNombre: carreras.find(o => o.id === e.target.value)?.nombre ?? "" }))}>
          <option value="">{estadoE === "cargando" ? "Cargando estudios…" : "Selecciona tu carrera"}</option>
          {f.carrera && !carrera && <option value={f.carrera}>{f.carreraNombre || f.carrera}</option>}
          {carreras.map(o => <option key={o.id} value={o.id}>{o.nombre}</option>)}
        </select></Campo>
        <Campo nombre="Nivel de inglés"><select className={select} value={f.ingles} onChange={e => cambiar("ingles", e.target.value)}>{niveles.map(n => <option key={n}>{n}</option>)}</select></Campo>
      </div>
      {fallo && <div role="alert" className="flex flex-wrap items-center gap-2 text-sm text-amber-400">No se ha podido cargar el catálogo. <button className={boton} type="button" onClick={() => setIntento(n => n + 1)}>Reintentar</button></div>}
      {!cargando && !fallo && f.centro && f.carrera && !academicoValido && <p className="text-xs text-amber-400">Revisa las opciones de universidad, centro y carrera: alguna ya no aparece en el catálogo.</p>}
      <h4 className="border-t border-zinc-700 pt-4 font-semibold">Presupuesto y preferencias</h4>
      <div className="grid gap-4 sm:grid-cols-2">
        <Campo nombre="Presupuesto mensual (€)"><input className={select} type="number" min="0" max="100000" step="any" value={f.presupuesto} disabled={f.modoPresupuesto === "indiferente"} onChange={e => cambiar("presupuesto", Number(e.target.value) || 0)} /></Campo>
        <Campo nombre="Aplicación del presupuesto"><select className={select} value={f.modoPresupuesto} onChange={e => cambiar("modoPresupuesto", e.target.value)}>
          <option value="flexible">Flexible</option><option value="estricto">Estricto</option><option value="indiferente">Indiferente</option>
        </select></Campo>
        {preferenciasOpciones.map(p => <Campo key={p.clave} nombre={p.nombre}><select className={select} value={f[p.clave]} onChange={e => cambiar(p.clave, e.target.value)}>{p.opciones.map(o => <option key={o} value={o}>{etiqueta(o)}</option>)}</select></Campo>)}
      </div>
      <div className="grid gap-3 sm:grid-cols-3">{camposPrioridad.map(p => <label key={p.clave} className="space-y-2 rounded-xl border border-zinc-700 p-3 text-sm">
        <span className="flex flex-wrap justify-between gap-1 font-medium">{p.nombre}<span className="text-sky-400">{prioridad(f[p.clave])}</span></span>
        <input aria-valuetext={prioridad(f[p.clave])} className="w-full accent-sky-500" type="range" min={0} max={5} step={1} value={f[p.clave]} onChange={e => cambiar(p.clave, Number(e.target.value))} />
        <span className="flex justify-between gap-1 text-[11px] text-zinc-400"><span>No influye</span><span>Muy importante</span></span>
      </label>)}</div>
      <p className="text-xs text-zinc-400">La búsqueda siempre busca un equilibrio entre las preferencias. El presupuesto mantiene su modo independiente.</p>
      {!presupuestoValido && <p role="alert" className="text-sm text-amber-400">Introduce un presupuesto válido mayor que cero o selecciona Indiferente.</p>}
    </fieldset>
    <div className="flex flex-wrap gap-3"><button className={principal} type="submit" disabled={!puedeGuardar}>{guardando ? "Guardando…" : "Guardar mis datos y preferencias"}</button><button type="button" className={boton} disabled={guardando} onClick={onCancelar}>Cancelar</button></div>
    <p className="text-xs text-zinc-400">Los cambios solo se guardan al pulsar Guardar. Tu próxima visita a Erasmus recuperará estas preferencias; tus favoritos y comparaciones no se modifican.</p>
  </form>;
}

/** Se puede montar dentro del perfil común o en /erasmus/perfil. */
export default function MiErasmusPanel() {
  const [perfil, setPerfil] = useState<PerfilErasmus | null>(null);
  const [estado, setEstado] = useState<"cargando" | "invitado" | "listo" | "error">("cargando");
  const [error, setError] = useState("");
  const [mensaje, setMensaje] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [editando, setEditando] = useState(false);
  const [intento, setIntento] = useState(0);
  useEffect(() => {
    const c = new AbortController(); setEstado("cargando"); setError("");
    fetch("/api/erasmus/perfil", { credentials: "same-origin", cache: "no-store", signal: c.signal })
      .then(async r => {
        if (c.signal.aborted) return;
        if (r.status === 401) { setPerfil(null); setEstado("invitado"); return; }
        const datos = await r.json();
        if (c.signal.aborted) return;
        if (!r.ok || datos.autenticado !== true) { setEstado("error"); setError(datos.error ?? "No se pudo consultar Mi Erasmus."); return; }
        setPerfil(datos as PerfilErasmus); setEstado("listo");
      }).catch(() => { if (!c.signal.aborted) { setEstado("error"); setError("No se pudo conectar con Mi Erasmus."); } });
    return () => c.abort();
  }, [intento]);

  async function cambiar(accion: AccionPerfil, texto: string): Promise<boolean> {
    setGuardando(true); setError(""); setMensaje("");
    try { setPerfil(await actualizarPerfil(accion)); setMensaje(texto); return true; }
    catch (e) { setError(e instanceof Error ? e.message : "No se pudo actualizar Mi Erasmus."); return false; }
    finally { setGuardando(false); }
  }
  const f = perfil?.preferencias;
  const comparacion = perfil?.ultimaComparacion;
  const datosAcademicos: [string, string | undefined][] = [
    ["Universidad de origen", f?.universidadNombre], ["Centro o facultad", f?.centro], ["Carrera o área de estudios", f?.carreraNombre], ["Nivel de inglés", f?.ingles],
  ];
  const datosPreferencias: [string, string | undefined][] = [
    ["Presupuesto mensual", f ? f.modoPresupuesto === "indiferente" ? "Indiferente" : `${f.presupuesto.toLocaleString("es-ES")} € · ${etiqueta(f.modoPresupuesto)}` : undefined],
    ["Clima", f ? etiqueta(f.clima) : undefined], ["Ocio y cultura", f ? etiqueta(f.ocioCultura) : undefined], ["Vida Erasmus", f ? etiqueta(f.vidaErasmus) : undefined],
    ...camposPrioridad.map((p): [string, string | undefined] => [p.nombre, f ? prioridad(f[p.clave]) : undefined]),
  ];
  const mostrarCampos = (datos: [string, string | undefined][]) => <dl className="grid gap-3 sm:grid-cols-2">{datos.map(([nombre, valor]) => <div key={nombre} className="min-w-0 rounded-lg border border-zinc-700/70 p-3"><dt className="text-xs text-zinc-400">{nombre}</dt><dd className={`mt-1 break-words text-sm ${valor ? "font-medium" : "text-zinc-500"}`}>{valor || "Sin configurar"}</dd></div>)}</dl>;

  return <section id="mi-erasmus" className="col-span-full scroll-mt-24 space-y-5 rounded-2xl border border-zinc-700 p-5 sm:p-6" aria-labelledby="mi-erasmus-titulo">
    <header className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2"><h2 id="mi-erasmus-titulo" className="text-2xl font-semibold tracking-tight">Mi Erasmus</h2><Link href="/erasmus" className="text-sm font-semibold text-sky-400 hover:underline">Explorar destinos Erasmus →</Link></div>
      <p className="text-sm text-zinc-400">Tus datos, preferencias, comparaciones y universidades favoritas, en un mismo lugar.</p>
    </header>
    {estado === "cargando" && <p role="status" className="text-sm text-zinc-400">Cargando Mi Erasmus…</p>}
    {estado === "invitado" && <div className={tarjeta}>
      <h3 className="text-lg font-semibold">Disponible solo para usuarios registrados</h3>
      <p className="text-sm text-zinc-400">Crea una cuenta o inicia sesión para guardar y editar tus datos académicos y preferencias, recuperar tu última comparación y consultar tus universidades favoritas.</p>
      <div className="grid gap-3 sm:grid-cols-3">{["Datos y preferencias", "Última comparación", "Universidades favoritas"].map(n => <div key={n} className="rounded-lg border border-zinc-700 p-3 text-sm font-medium text-zinc-400">{n}</div>)}</div>
      <div className="flex flex-wrap gap-3"><Link className={principal} href="/registro">Crear cuenta</Link><Link className={boton} href="/login">Iniciar sesión</Link></div>
    </div>}
    {error && <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl border border-amber-700 p-3 text-sm text-amber-400">{error}{estado === "error" && <button className={boton} type="button" onClick={() => setIntento(n => n + 1)}>Reintentar</button>}</div>}
    {mensaje && <p role="status" className="text-sm text-emerald-400">{mensaje}</p>}
    {estado === "listo" && perfil && <>
      <div className={tarjeta}>
        <div className="flex flex-wrap items-center justify-between gap-3"><h3 className="text-lg font-semibold">Mis datos y preferencias</h3>{!editando && <button className={principal} type="button" disabled={guardando} onClick={() => { setEditando(true); setError(""); setMensaje(""); }}>{f ? "Editar mis preferencias" : "Configurar mis preferencias"}</button>}</div>
        {editando ? <EditorPreferencias guardadas={f ?? null} guardando={guardando} onCancelar={() => { setEditando(false); setError(""); }} onGuardar={async filtros => { if (await cambiar({ accion: "preferencias", filtros }, "Preferencias guardadas. Se recuperarán automáticamente en Erasmus.")) setEditando(false); }} /> : <>
          {!f && <p className="text-sm text-zinc-400">Todavía no tienes preferencias guardadas. Completa estos datos para personalizar tu búsqueda.</p>}
          <h4 className="text-sm font-semibold">Datos académicos</h4>{mostrarCampos(datosAcademicos)}
          <h4 className="border-t border-zinc-700 pt-4 text-sm font-semibold">Preferencias Erasmus</h4>{mostrarCampos(datosPreferencias)}
          {f && <div className="flex flex-wrap items-center gap-3"><Link href="/erasmus" className={boton}>Usar mis preferencias</Link><button type="button" className={boton} disabled={guardando} onClick={() => { if (window.confirm("¿Eliminar tus preferencias guardadas? No se eliminarán tus favoritos ni tu comparación.")) void cambiar({ accion: "borrarPreferencias" }, "Preferencias eliminadas."); }}>Eliminar preferencias</button></div>}
        </>}
      </div>
      <div className={tarjeta}>
        <h3 className="text-lg font-semibold">Mi última comparación</h3>
        {comparacion ? <>
          <p className="text-sm text-zinc-400">Guardada el {new Date(comparacion.fecha).toLocaleString("es-ES")} · {comparacion.filtros.carreraNombre} · {comparacion.filtros.ingles}</p>
          <div className="grid gap-3 md:grid-cols-3">{[...comparacion.resultado.recomendaciones].sort((a,b) => a.universidad.localeCompare(b.universidad, "es")).map(d => <article key={claveFavorito(d)} className="space-y-2 rounded-xl border border-zinc-700 p-4"><p className="text-xs text-zinc-400">{d.ciudad ? `${d.ciudad} · ` : ""}{d.pais}</p><h4 className="text-sm font-semibold">{d.universidad}</h4><p className="text-sm text-zinc-300">{d.costeMensualEur == null ? "Coste no disponible" : `${d.costeMensualEur.toLocaleString("es-ES")} €/mes estimados`}</p></article>)}</div>
          <p className="text-xs text-zinc-400">Copia de tu última comparación guardada. Los indicadores pueden incluir datos simulados y no se actualizan automáticamente.</p>
          <div className="flex flex-wrap gap-3"><Link href="/erasmus?restaurar=comparacion" className={principal}>Abrir comparación completa</Link><button type="button" disabled={guardando || editando} className={boton} onClick={() => { if (window.confirm("¿Eliminar la comparación guardada?")) void cambiar({ accion: "borrarComparacion" }, "Comparación eliminada."); }}>Eliminar comparación</button></div>
        </> : <>
          <div className="grid gap-3 sm:grid-cols-3">{[1,2,3].map(n => <div key={n} className="space-y-1 rounded-xl border border-dashed border-zinc-700 p-4"><p className="text-sm font-medium text-zinc-400">Destino Erasmus</p><p className="text-xs text-zinc-500">Universidad, ciudad y coste mensual</p><p className="text-xs text-zinc-500">Sin información guardada</p></div>)}</div>
          <p className="text-sm text-zinc-400">Aquí aparecerán las alternativas de la última comparación que decidas guardar.</p><Link href="/erasmus" className={boton}>Generar mis alternativas</Link>
        </>}
      </div>
      <div className={tarjeta}>
        <h3 className="text-lg font-semibold">Mis universidades favoritas <span className="ml-1 text-sm font-normal text-zinc-400">({perfil.favoritos.length})</span></h3>
        {perfil.favoritos.length ? <div className="divide-y divide-zinc-700">{perfil.favoritos.map(d => <article key={claveFavorito(d)} className="flex flex-wrap items-center justify-between gap-3 py-3"><div className="min-w-0 flex-1"><h4 className="break-words font-medium"><span className="text-amber-400">★</span> {d.universidad}</h4><p className="mt-1 text-sm text-zinc-400">{d.ciudad ? `${d.ciudad} · ` : ""}{d.pais}</p></div><button type="button" className={boton} disabled={guardando || editando} onClick={() => void cambiar({ accion: "favorito", destino: d, guardar: false }, "Destino retirado de favoritos.")}>Quitar favorito</button></article>)}</div> : <div className="rounded-xl border border-dashed border-zinc-700 p-4 text-sm text-zinc-400"><p><span className="mr-2 text-xl text-amber-400">☆</span>No tienes favoritos guardados.</p><p className="mt-1 text-xs">Cuando marques una universidad con una estrella, podrás consultarla aquí.</p></div>}
        <Link href="/erasmus" className={boton}>Explorar destinos</Link>
      </div>
      <p className="text-xs text-zinc-500">El perfil recoge tus preferencias personales; no constituye una solicitud oficial de movilidad.</p>
    </>}
  </section>;
}
