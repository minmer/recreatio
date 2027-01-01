/**
 * COGITA HINTER EINEM PERSÖNLICHEN LINK (0109, COGITA.md §7): ein Platz liest
 * die Baza wiedzy seines Kurses über seinen eigenen Weg (`/seat/…/library`)
 * mit den Schlüsseln, die er hält (Freigabe oder die Rolle seines
 * Formulars, `areaReader`), und lernt als er selbst — seine Antworten gehen
 * versiegelt in den Bereich des Kurses. 0110: ihre Quellen ebenso, jede mit
 * dem Zugang des Platzes zu ihrem Bereich.
 *
 * Gebraucht vom Baustein „Nauka (osoba z linkiem)" und vom Schritt „Naucz się".
 */

import { useEffect, useMemo, useState } from 'react';

import { areaReader, type AreaReader } from '../areas/areaRead';
import { t } from '../core/i18n';
import { citedSource, followCited } from '../library/citedRead';
import { libraryNameWith, loadSeatEntries, loadSeatLibrary, type LibraryRow } from '../library/library';
import { readOnlyStore, type Entry, type LibraryStore } from '../library/libraryStore';
import type { SeatView } from '../seats/seatContext';
import type { Card } from './cardBasics';
import { holderOfSeat, useLearner } from './holders';
import { average, knownessOf, shareOf } from './knowness';
import type { Holder, Learner } from './learn';
import { runPython } from './python';
import { planFor } from './RevisionRun';
import { useSources, type OpenSource, type SourceState } from './sources';
import { CogitaLibrary } from './store';
import type { CogitaCtx } from './ui';

interface SeatLibrary {
  /** `undefined`: wird geöffnet; `null`: dieser Platz liest sie nicht. */
  readonly lib: CogitaLibrary | null | undefined;
  readonly name: string;
  readonly keyOf: (epoch: number) => Promise<Uint8Array | undefined>;
  /** 0110 — die Schlüssel eines anderen Bereichs (die Dateien einer Quelle). */
  readonly keyIn: (areaId: string, epoch: number) => Promise<Uint8Array | undefined>;
  readonly sources: SourceState;
}

/**
 * Was ein Platz von einer Bibliothek liest: ihre Zeile (Bereich, Name) und ihre Hüllen — `null`: nicht lesbar. `from` (0171, R37): was er schon liest —
 * eine Quelle, aus der er nur Zitiertes bekommt, wird danach gefragt.
 */
async function seatStore(token: string, libraryId: string, reader: AreaReader, from: () => readonly Entry[] = () => []): Promise<{ row: LibraryRow; store: LibraryStore } | null> {
  const row = await loadSeatLibrary(token, libraryId).catch(() => null);
  if (row === null) return null;
  const keys = async (area: string, epochs: readonly number[]) => {
    const out = new Map<number, Uint8Array>();
    for (const epoch of epochs) {
      const key = await reader.key(area, epoch);
      if (key !== undefined) out.set(epoch, key);
    }
    return out;
  };
  if (row.cited === true) {
    const cited: LibraryStore = readOnlyStore(row, citedSource((ids) => loadSeatEntries(token, row.libraryId, null, ids), () => [...from(), ...cited.all()]), keys);
    await cited.sync();
    await followCited(cited);
    return { row, store: cited };
  }
  const store = readOnlyStore(row, (since, ids, kinds) => loadSeatEntries(token, row.libraryId, since, ids, kinds), keys);
  await store.sync();
  return { row, store };
}

/** Die Baza wiedzy, wie dieser Platz sie liest — über seinen Weg, mit den Schlüsseln, die er hält; dazu ihre Quellen. */
export function useSeatLibrary(seat: SeatView, libraryId: string): SeatLibrary {
  const reader = useMemo(() => areaReader(null), []);
  const [lib, setLib] = useState<CogitaLibrary | null | undefined>(undefined);
  const [name, setName] = useState(t('aiAccess.part.knowledge'));
  const [areaId, setAreaId] = useState<string | null>(null);
  const [, setTick] = useState(0);
  useEffect(() => {
    if (libraryId === '') { setLib(null); return undefined; }
    let alive = true;
    let off = () => undefined as void;
    setLib(undefined);
    void (async () => {
      try {
        const opened = await seatStore(seat.token, libraryId, reader);
        if (opened === null) { if (alive) setLib(null); return; }
        /* Schon aufgeräumt: kein Abonnement mehr, das niemand beendet. */
        if (!alive) return;
        const { row, store } = opened;
        off = store.subscribe(() => setTick((n) => n + 1));
        const nameKey = await reader.key(row.areaId, row.epoch);
        const made = new CogitaLibrary(store, false);
        made.python = runPython;
        const named = nameKey === undefined ? t('aiAccess.part.knowledge') : await libraryNameWith(nameKey, row);
        if (!alive) return;
        setName(named);
        setAreaId(row.areaId);
        setLib(made);
      } catch {
        if (alive) setLib(null);
      }
    })();
    return () => { alive = false; off(); };
  }, [seat.token, libraryId, reader]);
  /* 0110 — die Quellen über denselben Weg: was dieser Platz nicht liest, fehlt. */
  const open = useMemo<OpenSource>(() => async (ref) => (await seatStore(seat.token, ref.id, reader, () => (lib == null ? [] : lib.store.all())))?.store ?? null, [seat.token, reader, lib]);
  const sources = useSources(lib ?? null, open);
  const keyOf = useMemo(() => (epoch: number) => (areaId === null ? Promise.resolve(undefined) : reader.key(areaId, epoch)), [areaId, reader]);
  const keyIn = useMemo(() => (area: string, epoch: number) => reader.key(area, epoch), [reader]);
  return { lib, name, keyOf, keyIn, sources };
}

/**
 * Der Platz als Lernender dieser Bibliothek — seine Identität entsteht beim ersten Mal (wie für die Rozmowa).
 * `answers` (2026-11-01): der Bereich, den der Baustein für die Antworten nennt (`answersTo.ts`).
 */
export function useSeatLearner(seat: SeatView, lib: CogitaLibrary | null | undefined, answers: string | null = null): { learner: Learner | null; failed: string | null } {
  const [holder, setHolder] = useState<Holder | null>(null);
  useEffect(() => {
    let alive = true;
    void holderOfSeat(seat).then((h) => { if (alive) setHolder(h); }, () => { if (alive) setHolder(null); });
    return () => { alive = false; };
  }, [seat]);
  const { learner, failed } = useLearner(lib ?? null, holder, answers);
  return { learner, failed };
}

/** Was die Bausteine von Cogita brauchen, für einen Platz (Dateien über seinen Weg, Hinweise über ihn). */
export const seatCtx = (lib: CogitaLibrary, opened: Pick<SeatLibrary, 'name' | 'keyOf' | 'keyIn' | 'sources'>, token: string): CogitaCtx => ({
  lib, name: opened.name, writes: false, keyOf: opened.keyOf, keyIn: opened.keyIn, sources: opened.sources, seat: token, me: null, who: null, href: () => '#'
});

/**
 * WIE GUT ER ES KANN — die mittlere Kenntnis über die Karten der
 * Wiederholung (ohne eine: über alle Karten der Baza wiedzy), 0..1. Gerechnet
 * im Browser; der Dienst sieht nur den Haken, wenn die Schwelle erreicht ist.
 */
export async function learnedShare(lib: CogitaLibrary, learner: Learner, revisionId: string | null, now = Date.now()): Promise<{ share: number; cards: readonly Card[] }> {
  let cards: readonly Card[] = [];
  if (revisionId !== null && lib.docs('revision').some((r) => r.id === revisionId)) {
    const made = await planFor(lib, revisionId, null, 'step', now);
    cards = made.plan?.cards ?? [];
  }
  if (cards.length === 0) cards = (await lib.cards('step')).cards;
  if (cards.length === 0) return { share: 0, cards };
  return { share: average(cards.map((c) => shareOf(knownessOf(learner.marks(c.key, c.fingerprint), now, learner.spacing)))), cards };
}
