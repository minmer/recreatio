/**
 * WO DIE LISTE STAND (2026-12-26) — wer die Gespräche durchgeht, eines öffnet, schreibt und zurückkommt, steht
 * wieder an derselben Stelle, mit derselben Suche: sonst fängt jeder Mensch der Reihe von vorn an.
 *
 * Die Stelle ist eine ZEILE, keine Zahl: die Liste ändert sich inzwischen (das beschriebene Gespräch rutscht nach
 * oben). Gemerkt sind darum die Zeilen, die zu sehen waren, mit ihrem Abstand vom oberen Rand; zurück gilt die erste,
 * die es noch gibt und die nicht die geöffnete ist. Nur solange die App offen ist, und eine halbe Stunde lang.
 */

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

interface Place {
  readonly query: string;
  /** Die zuletzt geöffnete Zeile. */
  readonly opened: string;
  readonly rows: readonly { readonly key: string; readonly top: number }[];
  readonly y: number;
  readonly at: number;
}

const KEEP_MS = 30 * 60_000;
const places = new Map<string, Place>();

const placeOf = (name: string): Place | null => {
  const had = places.get(name);
  return had !== undefined && Date.now() - had.at < KEEP_MS ? had : null;
};

/** Welche gemerkte Zeile nach dem Zurückkommen den Ort bestimmt — die erste, die es noch gibt; die geöffnete nur zur Not. */
export function anchorOf(rows: Place['rows'], opened: string, there: (key: string) => boolean): Place['rows'][number] | null {
  return rows.find((r) => r.key !== opened && there(r.key)) ?? rows.find((r) => there(r.key)) ?? null;
}

/**
 * Für eine Liste, deren Seite rollt. Jede Zeile trägt `data-row`; `ready`: die Zeilen stehen da; `stamp` ändert sich,
 * wenn die Liste frisch geladen ist (dann noch einmal, denn erst jetzt ist das Gespräch gerutscht).
 *
 * `opened`: die Zeile, aus der man kommt — sie bekommt ein stilles Zeichen.
 */
export function useListPlace(name: string, query: string, ready: boolean, stamp: unknown): {
  readonly list: React.RefObject<HTMLDivElement>;
  readonly opened: string | null;
  readonly open: (key: string) => void;
} {
  const list = useRef<HTMLDivElement>(null);
  const [had] = useState(() => placeOf(name));
  const holding = useRef(had !== null);

  const find = useCallback((key: string): HTMLElement | null => {
    for (const el of list.current?.querySelectorAll<HTMLElement>('[data-row]') ?? []) if (el.dataset.row === key) return el;
    return null;
  }, []);

  const settle = useCallback(() => {
    if (had === null || !holding.current) return;
    const anchor = anchorOf(had.rows, had.opened, (key) => find(key) !== null);
    const el = anchor === null ? null : find(anchor.key);
    if (el === null) window.scrollTo(0, had.y);
    else window.scrollBy(0, el.getBoundingClientRect().top - anchor!.top);
  }, [had, find]);
  useLayoutEffect(() => { if (ready) settle(); }, [ready, stamp, settle]);

  /*
   * Was darüber später dazukommt (die Leiste der Wysyłki), schiebt die Liste noch einmal. Solange dieser Ort gilt,
   * hält ihn nur diese Stelle: der Browser glich dieselbe Verschiebung sonst ein zweites Mal aus.
   */
  useLayoutEffect(() => {
    const el = list.current;
    if (had === null || !ready || el === null || !holding.current) return undefined;
    const watch = new ResizeObserver(settle);
    watch.observe(el);
    return () => watch.disconnect();
  }, [had, ready, settle]);
  useLayoutEffect(() => {
    if (had === null) return undefined;
    document.documentElement.classList.add('ph-holds-place');
    return () => document.documentElement.classList.remove('ph-holds-place');
  }, [had]);

  /* Wer selbst rollt, tippt oder sucht, dem springt die Liste nicht mehr weg. */
  useEffect(() => {
    if (had === null) return undefined;
    const free = () => { holding.current = false; places.delete(name); document.documentElement.classList.remove('ph-holds-place'); };
    const events = ['wheel', 'touchmove', 'keydown', 'pointerdown'] as const;
    for (const e of events) window.addEventListener(e, free, { passive: true });
    return () => { for (const e of events) window.removeEventListener(e, free); };
  }, [had, name]);

  const open = useCallback((key: string) => {
    const height = window.innerHeight;
    const rows = [...(list.current?.querySelectorAll<HTMLElement>('[data-row]') ?? [])]
      .map((el) => ({ key: el.dataset.row ?? '', top: el.getBoundingClientRect().top }))
      .filter((r) => r.top > 0 && r.top < height);
    places.set(name, { query, opened: key, rows, y: window.scrollY, at: Date.now() });
  }, [name, query]);

  return { list, opened: had?.opened ?? null, open };
}

/** Die Suche von vorhin — für den Anfangswert des Feldes. */
export const placeQuery = (name: string): string => placeOf(name)?.query ?? '';
