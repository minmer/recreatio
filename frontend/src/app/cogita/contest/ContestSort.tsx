/**
 * 2026-12-07 (Eigentümer: „die Tabellen der Statistik sortieren, durch Klick auf die Spalte") — EINE SORTIERBARE KOPFZEILE für
 * alle Tabellen der Statistik. Ein Klick auf den Kopf einer Spalte sortiert nach ihr (Zahlen zuerst in ihrer natürlichen
 * Richtung: Punkte absteigend, Zeiten und Plätze aufsteigend), ein zweiter dreht die Richtung um. Leere Werte stehen immer
 * unten; Gleiche behalten ihre Folge (die Folge der Daten, meist der Platz). Der Kopf ist ein Knopf (Tab, Enter, Leertaste)
 * und trägt `aria-sort`.
 */

import { useState, type ReactNode } from 'react';

import { useT } from '../../core/i18n';

export type SortDir = 'asc' | 'desc';
export interface SortBy { readonly id: string; readonly dir: SortDir }

/** Eine Spalte: ihr Wert zum Sortieren (`null`: leer — immer unten) und die Richtung beim ersten Klick. */
export interface SortCol<R> {
  readonly id: string;
  readonly label: string;
  readonly value: (row: R) => number | string | null;
  readonly first?: SortDir;
  readonly num?: boolean;
  /** Vor dem Namen der Spalte (etwa die Farbe einer Person). */
  readonly lead?: ReactNode;
}

export function useSort<R>(rows: readonly R[], cols: readonly SortCol<R>[], start: SortBy | null = null): { sorted: readonly R[]; by: SortBy | null; toggle: (id: string) => void } {
  const t = useT();
  const [by, setBy] = useState<SortBy | null>(start);
  const col = by === null ? undefined : cols.find((c) => c.id === by.id);
  let sorted: readonly R[] = rows;
  if (col !== undefined && by !== null) {
    const sign = by.dir === 'asc' ? 1 : -1;
    sorted = rows.map((row, i) => ({ row, i, v: col.value(row) })).sort((a, b) => {
      if (a.v === null || b.v === null) return a.v === b.v ? a.i - b.i : a.v === null ? 1 : -1;
      const d = typeof a.v === 'number' && typeof b.v === 'number' ? a.v - b.v : String(a.v).localeCompare(String(b.v), t.locale, { numeric: true, sensitivity: 'base' });
      return d === 0 ? a.i - b.i : d * sign;
    }).map((x) => x.row);
  }
  const toggle = (id: string) => setBy((was) => {
    if (was?.id === id) return { id, dir: was.dir === 'asc' ? 'desc' : 'asc' };
    return { id, dir: cols.find((c) => c.id === id)?.first ?? 'asc' };
  });
  return { sorted, by, toggle };
}

/** Der Kopf einer sortierbaren Spalte. */
export function SortTh<R>({ col, by, onSort }: { col: SortCol<R>; by: SortBy | null; onSort: (id: string) => void }) {
  const dir = by?.id === col.id ? by.dir : null;
  return (
    <th scope="col" className={`cg-ct-sortable${col.num === true ? ' is-num' : ''}${dir === null ? '' : ' is-sorted'}`} aria-sort={dir === null ? 'none' : dir === 'asc' ? 'ascending' : 'descending'}>
      <button type="button" className="cg-ct-sort" onClick={() => onSort(col.id)} data-contest-sort={col.id}>
        {col.lead}<span>{col.label}</span>
        <svg className={`cg-ct-sortmark${dir === null ? '' : ` is-${dir}`}`} viewBox="0 0 10 14" aria-hidden="true">
          <path className="is-up" d="M5 1 9 6H1z" />
          <path className="is-down" d="M5 13 1 8h8z" />
        </svg>
      </button>
    </th>
  );
}

/** Die ganze Kopfzeile: jede Spalte sortierbar; `tail` steht danach (nicht sortierbar). */
export function SortHead<R>({ cols, by, onSort, tail }: { cols: readonly SortCol<R>[]; by: SortBy | null; onSort: (id: string) => void; tail?: readonly { key: string; label: string }[] }) {
  return (
    <thead>
      <tr>
        {cols.map((c) => <SortTh key={c.id} col={c} by={by} onSort={onSort} />)}
        {tail?.map((x) => <th key={x.key} scope="col">{x.label}</th>)}
      </tr>
    </thead>
  );
}
