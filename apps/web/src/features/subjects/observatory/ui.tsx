"use client";

import { createContext, useContext, useId, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { creditsFormat, type DecisionSubject } from "@/lib/subjects/decision";
import { csvCell, subjectColor, type DataValue } from "@/lib/subjects/observatory-visual-model";
import styles from "./observatory.module.css";

export const fmt = creditsFormat.format;
export const format = (value: number | null | undefined, suffix = "") => value == null ? "—" : `${fmt(value)}${suffix}`;
export const subjectLabel = (item: DecisionSubject) => item.code ? `${item.name} · ${item.code}` : item.name;

type Interaction = {
  active?: string;
  pinned?: string;
  enter: (id: string) => void;
  leave: (id: string) => void;
  pin: (id: string) => void;
};
const InteractionContext = createContext<Interaction>({ enter: () => {}, leave: () => {}, pin: () => {} });
export const useInspection = () => useContext(InteractionContext);

export function InspectionProvider({ initialId, request, children }: { initialId?: string; request?: { id: string }; children: ReactNode }) {
  const [pointer, setPointer] = useState<{ request?: { id: string }; value: string }>();
  const [selection, setSelection] = useState({ request, value: initialId });
  const pinned = selection.request === request ? selection.value : request?.id ?? selection.value;
  return <InteractionContext.Provider value={{
    active: (pointer?.request === request ? pointer?.value : undefined) ?? pinned, pinned,
    enter: (value) => setPointer({ request, value }),
    leave: (id) => setPointer((current) => current?.value === id ? undefined : current),
    pin: (id) => setSelection({ request, value: pinned === id ? undefined : id }),
  }}>{children}</InteractionContext.Provider>;
}

export function SubjectMark({ id }: { id: string }) {
  return <span aria-hidden="true" className={styles.subjectDot} style={{ "--id-color": subjectColor(id) } as CSSProperties} />;
}

export function SubjectButton({ item, short = false, rowHover = false }: { item: DecisionSubject; short?: boolean; rowHover?: boolean }) {
  const inspection = useInspection();
  const events = {
    onPointerEnter: rowHover ? undefined : () => inspection.enter(item.id),
    onPointerLeave: rowHover ? undefined : () => inspection.leave(item.id),
    onFocus: () => inspection.enter(item.id), onBlur: () => inspection.leave(item.id),
    onClick: () => inspection.pin(item.id),
  };
  return <button type="button" className={styles.subject} {...events}
    aria-label={subjectLabel(item)} aria-pressed={inspection.pinned === item.id} title={short ? subjectLabel(item) : undefined}>
    <SubjectMark id={item.id} />
    <span>
      <span className={styles.subjectName}>{short && item.code ? item.code : item.name}</span>
      {!short && item.code && <small className={styles.code}>{item.code}</small>}
    </span>
  </button>;
}

export function ActionIcon({ name }: { name: "sliders" | "download" | "plus" | "arrow" | "close" }) {
  const paths = {
    sliders: "M3 5h4m4 0h6M3 10h8m4 0h2M3 15h2m4 0h8M7 3v4m4 1v4m-6 1v4",
    download: "M10 3v9m-3-3 3 3 3-3M4 13v4h12v-4",
    plus: "M10 4v12M4 10h12",
    arrow: "M5 8l5 5 5-5",
    close: "M5 5l10 10M15 5 5 15",
  };
  return <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">{<path d={paths[name]} />}</svg>;
}

export function Source({ kind, children }: { kind: "official" | "sample" | "guide" | "personal"; children: ReactNode }) {
  return <span className={styles.source} data-kind={kind}>{children}</span>;
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className={styles.empty}>{children}</p>;
}

export function Panel({ title, note, meta, children }: { title: string; note?: ReactNode; meta?: ReactNode; children: ReactNode }) {
  const id = useId();
  return <section className={styles.panel} aria-labelledby={id}>
    <header className={styles.panelHead}>
      <div><h3 id={id}>{title}</h3>{note && <p className={styles.meta}>{note}</p>}</div>
      {meta && <div className={styles.tools}>{meta}</div>}
    </header>
    {children}
  </section>;
}

export function SelectField({ label, value, options, onChange }: {
  label: string; value: string; options: ReadonlyArray<readonly [string, string]>; onChange: (value: string) => void;
}) {
  const id = useId();
  return <div className={styles.field}>
    <label htmlFor={id}>{label}</label>
    <select id={id} value={value} onChange={(event) => onChange(event.target.value)}>
      {options.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
    </select>
  </div>;
}

export function ExportCsv({ title, fields, records }: { title: string; fields: string[]; records: DataValue[][] }) {
  function download() {
    const csv = [fields, ...records].map((row) => row.map(csvCell).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob(["\ufeff", csv], { type: "text/csv;charset=utf-8" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = title.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-") + ".csv";
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return <button type="button" className={styles.button} onClick={download} aria-label={`Exportar ${title} en CSV`}>
    <ActionIcon name="download" /> CSV
  </button>;
}

export type Column<T> = {
  key: string;
  label: string;
  hint?: string;
  value?: (row: T) => string | number | null | undefined;
  cell: (row: T) => ReactNode;
  numeric?: boolean;
  wide?: boolean;
};

type TableItem = { item: DecisionSubject };
type Sort = { key: string; direction: "ascending" | "descending" };
const alphabetical = (a: DecisionSubject, b: DecisionSubject) => a.name.localeCompare(b.name, "es") || a.id.localeCompare(b.id);

export function Table<T extends TableItem>({ title, rows, columns, expanded = false }: {
  title: string; rows: T[]; columns: Column<T>[]; expanded?: boolean;
}) {
  const body = useRef<HTMLTableSectionElement>(null);
  const oldPositions = useRef<Map<string, number>>(new Map());
  const [sort, setSort] = useState<Sort>({ key: "", direction: "ascending" });
  const { active, pinned, enter, leave } = useInspection();
  const value = columns.find((column) => column.key === sort.key)?.value;
  const sorted = sort.key ? [...rows].sort((a, b) => {
    const first = value ? value(a) : a.item.name;
    const second = value ? value(b) : b.item.name;
    if (first == null || second == null) return Number(first == null) - Number(second == null) || alphabetical(a.item, b.item);
    const diff = typeof first === "number" && typeof second === "number" ? first - second : String(first).localeCompare(String(second), "es");
    return diff ? diff * (sort.direction === "ascending" ? 1 : -1) : alphabetical(a.item, b.item);
  }) : rows;

  useLayoutEffect(() => {
    if (!oldPositions.current.size) return;
    for (const row of Array.from(body.current?.rows ?? [])) {
      const previous = oldPositions.current.get(row.dataset.subject ?? "");
      if (previous === undefined) continue;
      const delta = previous - row.getBoundingClientRect().top;
      if (Math.abs(delta) > 1) row.animate([{ translate: `0 ${delta}px` }, { translate: "0 0" }], {
        duration: 180, easing: "ease-out",
      });
    }
    oldPositions.current.clear();
  }, [sort]);

  function heading(key: string, label: string, numeric: boolean, hint?: string) {
    return <button type="button" className={styles.sort} onClick={() => {
      if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        const bounds = body.current?.parentElement?.parentElement?.getBoundingClientRect();
        const positions = new Map<string, number>();
        for (const row of Array.from(body.current?.rows ?? [])) {
          const rect = row.getBoundingClientRect();
          if (bounds && rect.bottom >= bounds.top && rect.top <= bounds.bottom && row.dataset.subject) positions.set(row.dataset.subject, rect.top);
        }
        oldPositions.current = positions;
      }
      setSort({
        key, direction: sort.key === key ? sort.direction === "ascending" ? "descending" : "ascending" : numeric ? "descending" : "ascending",
      });
    }}>
      <span>{label}{hint && <small>{hint}</small>}</span>
      <span aria-hidden="true" className={styles.sortArrow}>{sort.key === key ? sort.direction === "ascending" ? "↑" : "↓" : "↕"}</span>
    </button>;
  }

  return <div className={styles.tableScroll} data-expanded={expanded || undefined} role="region" aria-label={title} tabIndex={0}>
    <table className={styles.table}>
      <caption className="sr-only">{title}</caption>
      <thead><tr>
        <th scope="col" aria-sort={sort.key === "subject" ? sort.direction : undefined}>{heading("subject", "Asignatura", false)}</th>
        {columns.map(({ key, label, value, hint, numeric, wide }) => <th key={key} scope="col" data-numeric={numeric || undefined} data-wide={wide || undefined}
          aria-sort={sort.key === key ? sort.direction : undefined}>
          {value ? heading(key, label, Boolean(numeric), hint) : <>{label}{hint && <small>{hint}</small>}</>}
        </th>)}
      </tr></thead>
      <tbody ref={body}>{sorted.map((row) => <tr key={row.item.id} data-subject={row.item.id}
        onPointerEnter={() => enter(row.item.id)} onPointerLeave={() => leave(row.item.id)} data-active={active === row.item.id || undefined} data-pinned={pinned === row.item.id || undefined}>
        <th scope="row"><SubjectButton item={row.item} rowHover /></th>
        {columns.map(({ key, cell, numeric, wide }) => <td key={key} data-numeric={numeric || undefined} data-wide={wide || undefined}>{cell(row)}</td>)}
      </tr>)}</tbody>
    </table>
  </div>;
}

export function Comparison<T extends TableItem>({ title, rows, columns, note, meta, provenance, extraFields = [], extraValues }: {
  title: string; rows: T[]; columns: Column<T>[]; note?: ReactNode; meta?: ReactNode; provenance: string;
  extraFields?: string[]; extraValues?: (row: T) => DataValue[];
}) {
  const [expanded, setExpanded] = useState(false);
  const values = columns.filter((column) => column.value);
  return <Panel title={title} note={note} meta={<>
    {meta}{rows.length > 8 && <button className={styles.button} type="button" aria-pressed={expanded} onClick={() => setExpanded(!expanded)}>
      {expanded ? "Limitar altura" : "Ampliar tabla"}
    </button>}
    {rows.length > 0 && <ExportCsv title={title} fields={["Asignatura", "Código", "Procedencia", ...values.map((col) => col.label), ...extraFields]}
      records={rows.map((row) => {
        const extra = extraValues?.(row) ?? [];
        return [row.item.name, row.item.code, provenance, ...values.map((col) => col.value?.(row)), ...extraFields.map((_, index) => extra[index])];
      })} />}
  </>}>
    {rows.length ? <Table title={title} rows={rows} columns={columns} expanded={expanded} /> : <Empty>Sin asignaturas en esta vista. Ajusta los filtros o añade alternativas.</Empty>}
  </Panel>;
}

export function Metric({ value, max, min = 0, suffix = "", n }: { value: number | null; max?: number; min?: number; suffix?: string; n?: number }) {
  if (value === null) return <span className={styles.meta}><span aria-hidden="true">—</span><span className="sr-only">Sin datos</span></span>;
  const width = max === undefined ? undefined : `${Math.max(0, Math.min(100, (value - min) * 100 / (max - min)))}%`;
  return <span className={styles.metric}>
    <strong>{format(value, suffix)}</strong>
    {n !== undefined && <small>n={fmt(n)}</small>}
    {width !== undefined && <span className={styles.bar} aria-hidden="true"><i style={{ width }} /></span>}
  </span>;
}

export function Heat({ value, label, children }: { value?: number; label?: string; children: ReactNode }) {
  return <span className={styles.heat} style={{ "--heat": `${value === undefined ? 0 : 6 + value * 27}%` } as CSSProperties} aria-label={label}>{children}</span>;
}
