"use client";

import { useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { coincidentPoints, type ComparisonRow } from "@/lib/subjects/observatory-comparison";
import type { DecisionSubject } from "@/lib/subjects/decision";
import type { ObservatoryHistory } from "@/lib/subjects/observatory-history";
import { guideWords, lexicalSimilarity, subjectColor } from "@/lib/subjects/observatory-visual-model";
import { Comparison, Empty, ExportCsv, fmt, Metric, Panel, SelectField, Source, SubjectButton, subjectLabel, useInspection, type Column } from "./ui";
import { DetailTable } from "./detail-table";
import styles from "./observatory.module.css";

const dimensions = {
  difficulty: { label: "Dificultad", unit: "1–5", ticks: [1, 2, 3, 4, 5], n: (row: ComparisonRow) => row.stats.difficultyN },
  grade: { label: "Nota media", unit: "0–10", ticks: [0, 2, 4, 6, 8, 10], n: (row: ComparisonRow) => row.stats.graded },
  hours: { label: "Dedicación", unit: "h/sem", ticks: [0, 15, 30, 45, 60], n: (row: ComparisonRow) => row.stats.hoursN },
  satisfaction: { label: "Satisfacción", unit: "1–5", ticks: [1, 2, 3, 4, 5], n: (row: ComparisonRow) => row.stats.satisfactionN },
};
const pairs = [
  ["difficulty", "grade"], ["hours", "satisfaction"], ["grade", "satisfaction"], ["hours", "difficulty"],
] as const;
type Axis = typeof dimensions[keyof typeof dimensions];

function axisLabel(axis: Axis) { return `${axis.label} (${axis.unit})`; }

function coordinate(value: number, axis: Axis) {
  return 100 * (value - axis.ticks[0]) / (axis.ticks[axis.ticks.length - 1] - axis.ticks[0]);
}

function Scatter({ rows, sampleCourse }: { rows: ComparisonRow[]; sampleCourse: string }) {
  const inspection = useInspection();
  const [dimension, setDimension] = useState(0);
  const [preview, setPreview] = useState<string>();
  const [locked, setLocked] = useState<string>();
  const [dismissed, setDismissed] = useState<string>();
  const [xKey, yKey] = pairs[dimension];
  const xAxis = dimensions[xKey];
  const yAxis = dimensions[yKey];
  const pointGroups = useMemo(() => coincidentPoints(rows.flatMap((row) => {
    const x = row[xKey];
    const y = row[yKey];
    return x === null || y === null ? [] : [{ row, x, y }];
  })), [rows, xKey, yKey]);
  const active = pointGroups.find(({ key }) => key === preview)
    ?? pointGroups.find(({ points }) => points.some(({ row }) => row.item.id === inspection.active))
    ?? pointGroups.find(({ key }) => key === locked);

  return <Panel title="Compromisos entre indicadores" note="Cada marca compara dos medidas simuladas de la misma asignatura."
    meta={<Source>Simulado</Source>}>
    <div className={styles.body}>
      <SelectField label="Variables del diagrama" value={String(dimension)}
        options={pairs.map(([x, y], i) => [String(i), `${dimensions[x].label} y ${dimensions[y].label.toLowerCase()}`])}
        onChange={(value) => { setDimension(Number(value)); setLocked(undefined); setPreview(undefined); }} />
      {!pointGroups.length ? <p className={styles.meta}>Sin asignaturas con observaciones para las dos variables elegidas.</p> : <>
        <div className={styles.plot} role="group" aria-label={`Dispersión. Eje X: ${axisLabel(xAxis)}. Eje Y: ${axisLabel(yAxis)}.`}>
          <p className={styles.yTitle}>{axisLabel(yAxis)}</p>
          <div className={styles.plotArea}>
            {xAxis.ticks.map((tick) => <span className={styles.xGrid} key={tick} aria-hidden="true" style={{ left: `${coordinate(tick, xAxis)}%` }}><small>{tick}</small></span>)}
            {yAxis.ticks.map((tick) => <span className={styles.yGrid} key={tick} aria-hidden="true" style={{ bottom: `${coordinate(tick, yAxis)}%` }}><small>{tick}</small></span>)}
            {pointGroups.map(({ key, x, y, points }) => {
              const xPos = coordinate(x, xAxis);
              const yPos = coordinate(y, yAxis);
              const first = points[0].row.item;
              const single = points.length === 1;
              const name = single ? first.name : `${points.length} asignaturas coinciden`;
              const exact = `${xAxis.label}: ${fmt(x)} · ${yAxis.label}: ${fmt(y)}`;
              const displayed = active?.key === key;
              const lockedHere = locked === key || points.some(({ row }) => row.item.id === inspection.pinned);
              function hover() {
                setDismissed((current) => current === key ? current : undefined);
                setPreview(key);
                if (single) inspection.enter(first.id);
              }
              function leave() {
                setPreview((current) => current === key ? undefined : current);
                setDismissed((current) => current === key ? undefined : current);
                if (single) inspection.leave(first.id);
              }
              return <div key={key} className={styles.mark} data-active={displayed || undefined} data-muted={Boolean(active && !displayed) || undefined}
                style={{ left: `${xPos}%`, bottom: `${yPos}%`, "--id-color": subjectColor(first.id) } as CSSProperties}
                onPointerEnter={hover} onPointerLeave={leave}>
                <button type="button" className={styles.markButton} aria-label={`${name}. ${exact}`} aria-pressed={lockedHere}
                  onFocus={hover} onBlur={leave} onKeyDown={(event) => {
                    if (event.key === "Escape") setDismissed(key);
                  }}
                  onClick={() => {
                    if (single) {
                      setLocked(undefined);
                      inspection.pin(first.id);
                    } else setLocked(lockedHere ? undefined : key);
                  }}>
                  <span>{single ? "" : points.length}</span>
                </button>
                {displayed && dismissed !== key && <span className={styles.plotTip} data-right={xPos > 50 || undefined} data-down={yPos > 63 || undefined} aria-hidden="true">
                  <strong>{name}</strong><small>{exact}</small>
                </span>}
              </div>;
            })}
          </div>
          <p className={styles.xTitle}>{axisLabel(xAxis)}</p>
        </div>
        <div className={styles.group} aria-label="Inspección de las coordenadas">
          {active ? <>
            <h4>{active.points.length === 1 ? "Asignatura en el punto" : `${active.points.length} asignaturas en las mismas coordenadas`}</h4>
            <ul>{active.points.map(({ row, x, y }) => <li key={row.item.id}>
              <SubjectButton item={row.item} />
              <p className={styles.meta}>{axisLabel(xAxis)} {fmt(x)} · n={xAxis.n(row)}<br />{axisLabel(yAxis)} {fmt(y)} · n={yAxis.n(row)}</p>
            </li>)}</ul>
          </> : <p className={styles.meta}>Enfoca o toca un punto para leer sus valores y muestras. Pulsa para fijar la inspección.</p>}
        </div>
      </>}
      <p className={styles.meta}>{sampleCourse === "all" ? "Todos los cursos" : sampleCourse} · {rows.length - pointGroups.reduce((count, group) => count + group.points.length, 0)} sin pareja de valores. La posición representa una asociación descriptiva.</p>
    </div>
    {pointGroups.length > 0 && <DetailTable title="Ver coordenadas y observaciones"
      columns={["Asignatura", { label: axisLabel(xAxis), kind: "number" }, "n horizontal",
        { label: axisLabel(yAxis), kind: "number" }, "n vertical", "Curso", "Procedencia"]}
      rows={() => pointGroups.flatMap(({ points }) => points.map(({ row, x, y }) =>
        [row.item.name, x, xAxis.n(row), y, yAxis.n(row), sampleCourse === "all" ? "Todos los cursos" : sampleCourse, "Estimación simulada"]))} />}
  </Panel>;
}

type Mention = ObservatoryHistory["mentions"][number];

function Membership({ subjects, mentions }: { subjects: DecisionSubject[]; mentions: Mention[] }) {
  const { active, enter, leave, pinned, pin } = useInspection();
  const [mode, setMode] = useState<"graph" | "matrix">("graph");
  const [mentionFilter, setMentionFilter] = useState("");
  const [hoverMention, setHoverMention] = useState("");
  const [pinnedMention, setPinnedMention] = useState("");
  const [zoom, setZoom] = useState(100);
  const ids = useMemo(() => new Set(subjects.map(({ id }) => id)), [subjects]);
  const subjectMentions = useMemo(() => {
    const index = new Map<string, Map<string, Mention>>();
    for (const entry of mentions) {
      if (!ids.has(entry.subjectId)) continue;
      const related = index.get(entry.subjectId) ?? new Map<string, Mention>();
      const previous = related.get(entry.name);
      if (!previous || previous.course < entry.course) related.set(entry.name, entry);
      index.set(entry.subjectId, related);
    }
    return index;
  }, [ids, mentions]);
  const names = [...new Set([...subjectMentions.values()].flatMap((values) => [...values.keys()]))].sort((a, b) => a.localeCompare(b, "es"));
  const filter = names.includes(mentionFilter) ? mentionFilter : "";
  const visibleNames = filter ? [filter] : names;
  const connected = subjects.filter(({ id }) => visibleNames.some((name) => subjectMentions.get(id)?.has(name)));
  const activeMention = hoverMention || pinnedMention;
  const subjectNode = connected.find(({ id }) => id === active);
  const appearance = mode === "matrix" || connected.length > 18 ? "matrix" : "graph";
  const height = Math.max(175, 57 * connected.length, 66 * visibleNames.length) * zoom / 100;
  const nodeY = (index: number, total: number) => 100 * (index + .5) / total;
  const evidence = subjectNode
    ? [...(subjectMentions.get(subjectNode.id)?.values() ?? [])]
    : activeMention ? [...subjectMentions.values()].flatMap((byName) => byName.get(activeMention) ?? []) : [];
  const sources = [...new Map(evidence.map((entry) => [`${entry.name}:${entry.sourceUrl}:${entry.course}`, entry])).values()];

  return <Panel title="Asignaturas y menciones" note="Pertenencia documentada en el catálogo, con el curso y enlace de cada relación."
    meta={<Source>Oficial</Source>}>
    {!names.length ? <Empty>Sin relaciones de mención documentadas para las asignaturas en vista.</Empty> : <div className={styles.body}>
      <div className={styles.tools}>
        <SelectField label="Mención en la red" value={filter} options={[["", "Todas"], ...names.map((name) => [name, name] as const)]} onChange={(value) => { setMentionFilter(value); setPinnedMention(""); }} />
        <button type="button" className={styles.button} aria-pressed={appearance === "graph"} disabled={connected.length > 18} onClick={() => setMode("graph")}>Red</button>
        <button type="button" className={styles.button} aria-pressed={appearance === "matrix"} onClick={() => setMode("matrix")}>Matriz de pertenencia</button>
        {appearance === "graph" && <>
          <button type="button" className={styles.button} aria-label="Reducir separación de nodos" disabled={zoom <= 100} onClick={() => setZoom(zoom - 25)}>−</button>
          <button type="button" className={styles.button} aria-label="Ampliar separación de nodos" disabled={zoom >= 175} onClick={() => setZoom(zoom + 25)}>+</button>
        </>}
        <ExportCsv title="Pertenencia a menciones" fields={["Asignatura", "Código", "Mención", "Curso", "Fuente"]}
          records={connected.flatMap((item) => visibleNames.flatMap((name) => {
            const entry = subjectMentions.get(item.id)?.get(name);
            return entry ? [[item.name, item.code, name, entry.course, entry.sourceUrl]] : [];
          }))} />
      </div>
      {appearance === "graph" ? <div className={styles.graphScroll} role="region" tabIndex={0} aria-label="Red de menciones y asignaturas">
        <div className={styles.graphHeads}><span>Menciones</span><span>Asignaturas</span></div>
        <div className={styles.graph} style={{ height }}>
          <svg aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none">
            {visibleNames.flatMap((name, i) => connected.flatMap(({ id }, j) => {
              if (!subjectMentions.get(id)?.has(name)) return [];
              const highlight = activeMention === name || subjectNode?.id === id;
              const from = nodeY(i, visibleNames.length);
              const to = nodeY(j, connected.length);
              return <path key={`${name}:${id}`} d={`M0 ${from} C40 ${from} 60 ${to} 100 ${to}`}
                vectorEffect="non-scaling-stroke" data-highlight={highlight || undefined} data-muted={Boolean((activeMention || subjectNode) && !highlight) || undefined} />;
            }))}
          </svg>
          {visibleNames.map((name, index) => <div key={name} className={styles.mentionNode} style={{ top: `${nodeY(index, visibleNames.length)}%` }}>
            <button type="button" aria-pressed={pinnedMention === name} data-active={activeMention === name || undefined}
              onPointerEnter={() => setHoverMention(name)} onPointerLeave={() => setHoverMention("")}
              onFocus={() => setHoverMention(name)} onBlur={() => setHoverMention("")}
              onClick={() => setPinnedMention((current) => current === name ? "" : name)}>{name}</button>
          </div>)}
          {connected.map((item, index) => <div key={item.id} className={styles.subjectNode} data-active={active === item.id || undefined}
            style={{ top: `${nodeY(index, connected.length)}%` }}>
            <SubjectButton item={item} />
          </div>)}
        </div>
      </div> : <div className={styles.tableScroll} role="region" aria-label="Matriz de pertenencia" tabIndex={0}>
        {connected.length > 18 && <p className={styles.meta}>Filtra por mención para abrir una red con menos nodos.</p>}
        <table className={styles.table}>
          <thead><tr><th scope="col">Asignatura</th>{visibleNames.map((name) => <th key={name} scope="col">
            <button type="button" className={styles.sort} aria-pressed={pinnedMention === name}
              onPointerEnter={() => setHoverMention(name)} onPointerLeave={() => setHoverMention("")}
              onFocus={() => setHoverMention(name)} onBlur={() => setHoverMention("")}
              onClick={() => setPinnedMention((current) => current === name ? "" : name)}>{name}</button></th>)}</tr></thead>
          <tbody>{connected.map((item) => <tr key={item.id} data-active={active === item.id || undefined}><th scope="row"><SubjectButton item={item} /></th>
            {visibleNames.map((name) => <td key={name}>{subjectMentions.get(item.id)?.has(name) ? <button type="button" className={styles.button}
              aria-pressed={pinned === item.id} aria-label={`${item.name} pertenece a ${name}`}
              onPointerEnter={() => { enter(item.id); setHoverMention(name); }} onPointerLeave={() => { leave(item.id); setHoverMention(""); }}
              onFocus={() => { enter(item.id); setHoverMention(name); }} onBlur={() => { leave(item.id); setHoverMention(""); }}
              onClick={() => pin(item.id)}>Pertenece</button> : "—"}</td>)}</tr>)}</tbody>
        </table>
      </div>}
      <div className={styles.group}>
        <h4>{subjectNode?.name ?? (activeMention || "Fuentes de la red")}</h4>
        {sources.length > 0 ? <ul>{sources.map(({ name, sourceUrl, course }) => <li key={`${name}:${sourceUrl}:${course}`}><a href={sourceUrl}>{name} · {course}</a></li>)}</ul>
          : <p className={styles.meta}>Explora una mención o asignatura para consultar sus conexiones directas.</p>}
        <p className={styles.meta}>{subjects.length - subjectMentions.size} sin pertenencia documentada entre las asignaturas en vista.</p>
      </div>
    </div>}
    {connected.length > 0 && <DetailTable title="Ver las asignaturas de cada mención"
      columns={["Asignatura", "Código", "Mención", "Curso", { label: "Fuente", kind: "link" }]}
      rows={() => connected.flatMap((item) => visibleNames.flatMap((name) => {
        const entry = subjectMentions.get(item.id)?.get(name);
        return entry ? [[item.name, item.code, name, entry.course, entry.sourceUrl]] : [];
      }))} />}
  </Panel>;
}

type Pair = [string, string];

function Similarity({ rows }: { rows: ComparisonRow[] }) {
  const { enter, leave, pin } = useInspection();
  const [sort, setSort] = useState("name");
  const [pinned, setPinned] = useState<Pair>();
  const [preview, setPreview] = useState<Pair>();
  const [tabCell, setTabCell] = useState<Pair>();
  const region = useRef<HTMLDivElement>(null);
  const data = useMemo(() => {
    const alphabetic = [...rows].sort((a, b) => a.item.name.localeCompare(b.item.name, "es") || a.item.id.localeCompare(b.item.id));
    const words = alphabetic.map(({ proof }) => guideWords(proof?.guide?.program ?? ""));
    const matrix = new Map(alphabetic.map(({ item }, i) => [item.id, new Map(
      alphabetic.map(({ item: right }, j) => [right.id, i === j ? null : lexicalSimilarity(words[i], words[j])]),
    )]));
    return { alphabetic, matrix, byId: new Map(rows.map((row) => [row.item.id, row])) };
  }, [rows]);
  const ordered = useMemo(() => {
    if (sort === "name") return data.alphabetic;
    const queue = [...data.alphabetic];
    const result: ComparisonRow[] = [];
    let reference = queue.find(({ item }) => [...(data.matrix.get(item.id)?.values() ?? [])].some(Boolean));
    while (reference) {
      const current = reference;
      result.push(current);
      queue.splice(queue.indexOf(current), 1);
      const scores = data.matrix.get(current.item.id);
      reference = [...queue].sort((a, b) => (scores?.get(b.item.id)?.value ?? -1) - (scores?.get(a.item.id)?.value ?? -1))[0];
    }
    return result.length ? result : queue;
  }, [data, sort]);
  const active = preview ?? pinned;
  const similarity = active ? data.matrix.get(active[0])?.get(active[1]) : null;
  const a = active ? data.byId.get(active[0]) : undefined;
  const b = active ? data.byId.get(active[1]) : undefined;
  const firstCell = tabCell && data.byId.has(tabCell[0]) && data.byId.has(tabCell[1]) ? tabCell : [ordered[0]?.item.id, ordered[1]?.item.id];

  function move(event: KeyboardEvent, i: number, j: number) {
    const delta: Record<string, [number, number]> = { ArrowRight: [0, 1], ArrowLeft: [0, -1], ArrowDown: [1, 0], ArrowUp: [-1, 0] };
    const direction = delta[event.key];
    if (!direction) return;
    event.preventDefault();
    let nextRow = i + direction[0];
    let nextCol = j + direction[1];
    if (nextRow === nextCol) { nextRow += direction[0]; nextCol += direction[1]; }
    region.current?.querySelector<HTMLButtonElement>(`[data-cell="${nextRow}:${nextCol}"]`)?.focus();
  }

  return <Panel title="Coincidencia entre temarios" note="Jaccard · palabras compartidas ÷ palabras distintas de ambos temarios. Compara vocabulario."
    meta={<>
      <SelectField label="Orden de la matriz" value={sort} options={[["name", "Por nombre"], ["related", "Por cercanía léxica"]]} onChange={setSort} />
      {rows.length > 1 && <ExportCsv title="Similitud entre temarios" fields={["Asignatura A", "Asignatura B", "Jaccard (%)", "Palabras compartidas", "Palabras distintas", "Guía A", "Guía B"]}
        records={ordered.flatMap((left, i) => ordered.slice(i + 1).map((right) => {
          const pair = data.matrix.get(left.item.id)?.get(right.item.id);
          return [left.item.name, right.item.name, pair?.value, pair?.common.length, pair?.union, left.proof?.guide?.sourceUrl, right.proof?.guide?.sourceUrl];
        }))} />}
    </>}>
    {rows.length < 2 ? <Empty>Se necesitan al menos dos asignaturas para comparar sus temarios.</Empty> : <>
      <div className={styles.tableScroll} ref={region} role="region" aria-label="Matriz de similitud de temarios" tabIndex={0}>
        <table className={`${styles.table} ${styles.simTable}`}>
          <caption className="sr-only">Similitud en porcentaje. Usa las flechas para recorrer celdas y pulsa Intro para fijar una pareja.</caption>
          <thead><tr><th scope="col">Asignatura</th>{ordered.map(({ item }) => <th key={item.id} scope="col" data-active={active?.includes(item.id) || undefined}><SubjectButton item={item} short /></th>)}</tr></thead>
          <tbody>{ordered.map(({ item }, i) => <tr key={item.id} data-active={active?.includes(item.id) || undefined}>
            <th scope="row"><SubjectButton item={item} /></th>
            {ordered.map(({ item: right }, j) => {
              const pair = data.matrix.get(item.id)?.get(right.id);
              const current = active?.includes(item.id) && active?.includes(right.id);
              const fixed = pinned?.includes(item.id) && pinned?.includes(right.id);
              const ids: Pair = [item.id, right.id];
              const value = pair ? `${fmt(pair.value)}%` : "Sin datos";
              function show() { setPreview(ids); enter(item.id); }
              function hide() { setPreview((old) => old?.[0] === item.id && old[1] === right.id ? undefined : old); leave(item.id); }
              return <td key={right.id}>{i === j ? <span className={styles.meta} aria-label="Misma asignatura">—</span> :
                <button type="button" className={styles.simCell} data-cell={`${i}:${j}`} data-active={current || undefined}
                  style={{ "--heat": `${pair ? 5 + pair.value * .37 : 0}%` } as CSSProperties}
                  aria-label={`${item.name} y ${right.name}: ${value}`} aria-pressed={Boolean(fixed)}
                  tabIndex={firstCell[0] === item.id && firstCell[1] === right.id ? 0 : -1}
                  onPointerEnter={show} onPointerLeave={hide} onFocus={() => { setTabCell(ids); show(); }} onBlur={hide}
                  onClick={() => { setPinned(fixed ? undefined : ids); pin(item.id); }} onKeyDown={(event) => move(event, i, j)}>
                  {pair ? value : "—"}
                </button>}
              </td>;
            })}
          </tr>)}</tbody>
        </table>
      </div>
      <div className={styles.body}>
        <div className={styles.group}>
          {a && b ? <>
            <h4>{a.item.name} ↔ {b.item.name}</h4>
            <p className={styles.meta}>{similarity ? `${fmt(similarity.value)}% · ${similarity.common.length} palabras compartidas de ${similarity.union} distintas` : "Sin temario comparable."}</p>
            {similarity && <details><summary>Palabras compartidas</summary><p>{similarity.common.join(", ") || "Ninguna"}</p></details>}
            <ul>{[a, b].map(({ item, proof }) => proof?.guide && <li key={item.id}><a href={proof.guide.sourceUrl}>{subjectLabel(item)} · guía {proof.guide.course}</a></li>)}</ul>
          </> : <p className={styles.meta}>Explora una celda para ver el par de asignaturas y la evidencia documental. «—» indica que el par carece de temarios comparables.</p>}
        </div>
        <p className={styles.meta}>Para equivalencia académica, consulta los contenidos y el procedimiento oficial de reconocimiento.</p>
      </div>
    </>}
    {rows.length > 1 && <DetailTable title="Ver el detalle de similitud por pareja"
      columns={["Asignatura A", "Asignatura B", { label: "Jaccard", kind: "percent" }, "Palabras compartidas", "Palabras distintas",
        { label: "Guía A", kind: "link" }, { label: "Guía B", kind: "link" }]}
      rows={() => ordered.flatMap((left, i) => ordered.slice(i + 1).map((right) => {
        const pair = data.matrix.get(left.item.id)?.get(right.item.id);
        return [left.item.name, right.item.name, pair?.value, pair?.common.length, pair?.union, left.proof?.guide?.sourceUrl, right.proof?.guide?.sourceUrl];
      }))} />}
  </Panel>;
}

export function Relations({ rows, history, showSample, sampleCourse }: {
  rows: ComparisonRow[]; history: ObservatoryHistory; showSample: boolean; sampleCourse: string;
}) {
  const subjects = useMemo(() => rows.map(({ item }) => item), [rows]);
  const metrics = (Object.keys(dimensions) as (keyof typeof dimensions)[]).map((key): Column<ComparisonRow> => ({
    key, label: dimensions[key].label, hint: dimensions[key].unit, numeric: true, value: (row) => row[key],
    cell: (row) => <Metric value={row[key]} n={dimensions[key].n(row)} />,
  }));
  const evidence: Column<ComparisonRow>[] = [
    { key: "mentions", label: "Menciones", value: ({ item }) => new Set(history.mentions.filter((row) => row.subjectId === item.id).map(({ name }) => name)).size,
      cell: ({ item }) => [...new Set(history.mentions.filter((row) => row.subjectId === item.id).map(({ name }) => name))].join(" · ") || "Sin relación documentada" },
    { key: "guide", label: "Temario", value: ({ proof }) => proof?.guide?.program.trim() ? proof.guide.course : null,
      cell: ({ proof }) => proof?.guide?.program.trim() ? <a href={proof.guide.sourceUrl}>{proof.guide.course}</a> : "Sin extracto" },
  ];
  return <div className={styles.stack}>
    <div className={showSample ? `${styles.split} ${styles.relations}` : styles.stack}>
      <Comparison title={showSample ? "Perfil comparativo de la muestra" : "Vínculos y evidencia disponible"}
        note={showSample ? "Medias y muestras por dimensión." : "Pertenencia oficial y temarios disponibles por asignatura."}
        rows={rows} columns={showSample ? metrics : evidence} provenance={showSample ? "Simulado" : "Catálogo y guías docentes"}
        meta={<Source>{showSample ? "Simulado" : "Oficial"}</Source>}
        extraFields={showSample ? ["Periodo", ...Object.values(dimensions).map(({ label }) => `n · ${label}`)] : ["Guía"]}
        extraValues={(row) => showSample ? [sampleCourse, ...Object.values(dimensions).map(({ n }) => n(row))] : [row.proof?.guide?.sourceUrl]} />
      {showSample && <Scatter rows={rows} sampleCourse={sampleCourse} />}
    </div>
    <Membership subjects={subjects} mentions={history.mentions} />
    <Similarity rows={rows} />
  </div>;
}
