/**
 * 2026-12-13 (U) — KLAPPEN IM ARBEITSRAUM: dieselbe Klappe wie überall in der App (`wk-fold`, `ui/components.css`), gesteuert — beim
 * ersten Besuch ist in jeder Gruppe nur die erste offen, danach die zuletzt aufgeklappte (`openParts.ts`). Mehrere dürfen offen sein;
 * gemerkt wird nur, welche zuletzt aufging.
 */

import { createContext, useContext, useState, type ReactNode } from 'react';
import { initialOpen, type OpenStore } from './openParts';

/** Der Speicher des Arbeitsraums (gesetzt von `WorkspaceShell`; fehlt er — einzelne Ansicht in einer Prüfung —, merkt sich nichts). */
export const OpenStoreContext = createContext<OpenStore | null>(null);

export interface Folds {
  readonly isOpen: (key: string) => boolean;
  readonly toggle: (key: string, open: boolean) => void;
}

/** Die Klappen einer Gruppe: `keys` in ihrer Reihenfolge, `first` beim ersten Besuch (sonst die erste). */
export function useFolds(group: string, keys: readonly string[], first: string | null = null): Folds {
  const store = useContext(OpenStoreContext);
  const [open, setOpen] = useState<ReadonlySet<string>>(() => {
    const k = initialOpen(keys, store?.get(group)?.key ?? null, first);
    return new Set(k === null ? [] : [k]);
  });
  return {
    isOpen: (key) => open.has(key),
    toggle: (key, now) => {
      setOpen((had) => {
        if (had.has(key) === now) return had;
        const next = new Set(had);
        if (now) next.add(key); else next.delete(key);
        return next;
      });
      if (now) store?.put(group, key);
    }
  };
}

/** Eine Klappe: Kopf (`summary`) immer sichtbar, der Rest nur offen. */
export function Fold({ folds, id, summary, children, className, data }: {
  folds: Folds; id: string; summary: ReactNode; children: ReactNode; className?: string;
  /** `data-…`-Merkmale am Element (Prüfungen, Stil). */
  data?: Readonly<Record<string, string | number | undefined>>;
}) {
  const open = folds.isOpen(id);
  return (
    <details className={`wk-fold wsp-fold${className === undefined ? '' : ` ${className}`}`} open={open} data-wsp-fold={id}
      onToggle={(e) => { const now = (e.currentTarget as HTMLDetailsElement).open; if (now !== open) folds.toggle(id, now); }} {...data}>
      <summary className="wsp-fold-head">{summary}</summary>
      <div className="wsp-fold-body">{children}</div>
    </details>
  );
}
