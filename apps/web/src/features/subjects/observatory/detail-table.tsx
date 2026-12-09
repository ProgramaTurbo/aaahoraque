"use client";

import { useState } from "react";
import type { DataValue } from "@/lib/subjects/observatory-visual-model";
import { Empty, ExportCsv, fmt } from "./ui";
import styles from "./observatory.module.css";

export type DetailColumn = string | { label: string; kind: "number" | "percent" | "link" };

export function DetailTable({ title, columns, rows, note }: {
  title: string; columns: DetailColumn[]; rows: () => DataValue[][]; note?: string;
}) {
  const [open, setOpen] = useState(false);
  const [sort, setSort] = useState<{ index: number; direction: "ascending" | "descending" }>();
  const records = open ? rows().map((values, id) => ({ values, id })) : [];
  const labels = columns.map((col) => typeof col === "string" ? col : col.label);
  if (sort) records.sort((a, b) => {
    const first = a.values[sort.index];
    const second = b.values[sort.index];
    if (first == null || second == null) return Number(first == null) - Number(second == null);
    const order = typeof first === "number" && typeof second === "number" ? first - second : String(first).localeCompare(String(second), "es");
    return sort.direction === "ascending" ? order : -order;
  });

  return <details className={styles.detailTable} onToggle={(event) => setOpen(event.currentTarget.open)}>
    <summary>{title}</summary>
    {open && <>
      {records.length ? <>
        <div className={styles.detailTools}>{note && <p className={styles.meta}>{note}</p>}
          <ExportCsv title={title} fields={labels} records={records.map(({ values }) => values)} />
        </div>
        <div className={styles.tableScroll} role="region" aria-label={title} tabIndex={0}>
          <table className={`${styles.table} ${styles.exactTable}`}>
            <caption className="sr-only">{title}</caption>
            <thead><tr>{labels.map((label, index) => {
              const direction = sort?.index === index ? sort.direction : undefined;
              return <th key={label} scope="col" aria-sort={direction}>
                <button type="button" className={styles.sort} onClick={() => setSort({ index, direction: direction === "ascending" ? "descending" : "ascending" })}>
                  {label} <span aria-hidden="true" className={styles.sortArrow}>{direction === "ascending" ? "↑" : direction === "descending" ? "↓" : "↕"}</span>
                </button>
              </th>;
            })}</tr></thead>
            <tbody>{records.map(({ id, values }) => <tr key={id}><th scope="row">{values[0] ?? "—"}</th>
              {columns.slice(1).map((col, index) => {
                const value = values[index + 1];
                const kind = typeof col === "string" ? null : col.kind;
                return <td key={labels[index + 1]} data-numeric={kind === "number" || kind === "percent" || undefined}>
                  {value == null ? "—" : kind === "link" && typeof value === "string" ? <a href={value}>Abrir fuente</a> :
                    typeof value === "number" ? `${fmt(value)}${kind === "percent" ? "%" : ""}` : value}
                </td>;
              })}
            </tr>)}</tbody>
          </table>
        </div>
      </> : <Empty>Sin observaciones para las asignaturas y el periodo de esta vista.</Empty>}
    </>}
  </details>;
}
