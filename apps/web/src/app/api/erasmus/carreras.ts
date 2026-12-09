export type OpcionCarrera = {
  id: string;
  nombre: string;
  tipo: "grado_orientativo" | "area_del_convenio";
  areas: string[];
};

type DefinicionGrado = {
  id: string;
  nombre: string;
  codigos: string[];
};

const informatica = ["0610", "0611", "0612", "0619", "481", "688"];

const gradosEUPT: DefinicionGrado[] = [
  {
    id: "eupt-informatica",
    nombre: "Grado en Ingeniería Informática",
    codigos: informatica,
  },
  {
    id: "eupt-electronica",
    nombre: "Grado en Ingeniería Electrónica y Automática",
    codigos: ["0714"],
  },
  {
    id: "eupt-conjunto-informatica-ade",
    nombre: "Programa conjunto Ingeniería Informática + ADE",
    codigos: [...informatica, "0410", "0413"],
  },
];

const gradosEINA: DefinicionGrado[] = [
  { id: "eina-informatica", nombre: "Grado en Ingeniería Informática", codigos: informatica },
  { id: "eina-electronica", nombre: "Grado en Ingeniería Electrónica y Automática", codigos: ["0714"] },
  { id: "eina-electrica", nombre: "Grado en Ingeniería Eléctrica", codigos: ["0713"] },
  { id: "eina-mecanica", nombre: "Grado en Ingeniería Mecánica", codigos: ["0715"] },
  { id: "eina-quimica", nombre: "Grado en Ingeniería Química", codigos: ["0711"] },
  { id: "eina-arquitectura", nombre: "Grado en Estudios en Arquitectura", codigos: ["0731"] },
  {
    id: "eina-diseno",
    nombre: "Grado en Ingeniería en Diseño Industrial y Desarrollo de Producto",
    codigos: ["0212"],
  },
];

function normalizar(texto: string): string {
  return texto.toLowerCase().normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ").trim();
}

function codigoArea(area: string): string | null {
  return area.trim().match(/^(\d{3,4})(?=\s*[- ]|$)/)?.[1] ?? null;
}

/** Retorna SOLO las carreras/áreas con convenios presentes en ese centro. */
export function carrerasDelCentro(
  centro: string,
  areasOriginales: string[]
): OpcionCarrera[] {
  const areas = [...new Set(areasOriginales.map((a) => a.trim()).filter(Boolean))];
  const centroNormalizado = normalizar(centro);
  const esEUPT = centroNormalizado.includes("escuela universitaria politecnica de teruel");
  const esEINA = centroNormalizado.includes("escuela de ingenieria y arquitectura");
  const definiciones = esEUPT ? gradosEUPT : esEINA ? gradosEINA : [];

  const grados: OpcionCarrera[] = definiciones.flatMap((grado) => {
    const compatibles = areas.filter((area) => {
      const codigo = codigoArea(area);
      return codigo !== null && grado.codigos.includes(codigo);
    });
    return compatibles.length ? [{
      id: grado.id,
      nombre: grado.nombre,
      tipo: "grado_orientativo" as const,
      areas: compatibles,
    }] : [];
  });

  // Para TODOS los centros, incluido EUPT, mostrar además las áreas
  // Erasmus que todavía no tienen correspondencia con un grado.
  // No son grados oficiales: son áreas reales de los convenios.

  // Para otras facultades nunca inventamos qué grado imparte cada centro.
  // Ofrecemos como alternativa los ámbitos exactos de su CSV de movilidad.
  const cubiertas = new Set(grados.flatMap((grado) => grado.areas));
  const areasSinAsignar: OpcionCarrera[] = areas
    .filter((area) => !cubiertas.has(area))
    .map((area) => ({
      id: `area:${encodeURIComponent(area)}`,
      nombre: `Área del convenio: ${area}`,
      tipo: "area_del_convenio" as const,
      areas: [area],
    }));

  return [...grados, ...areasSinAsignar]
    .sort((a,b) => a.nombre.localeCompare(b.nombre, "es"));
}
