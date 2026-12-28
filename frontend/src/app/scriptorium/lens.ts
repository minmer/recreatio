/**
 * NAUKA, VOM SKRYPTORIUM AUS GESEHEN (2026-10-23).
 *
 * Ein Rodzaj tekstu kann auf Einträge in Nauka zeigen („Kazanie maryjne":
 * Tajemnica, Obszar). Damit der Editor eines Rodzaju die Rodzaje von Nauka
 * anbieten und der Text einen ihrer Einträge wählen kann, sieht das
 * Skryptorium alle Bazy wiedzy und Bibliotheken, die dieses Konto lesen
 * kann — durch eine Linse: eine `CogitaLibrary` über dem Speicher des
 * Skryptorium, mit ihnen als Quellen. Sie liest nur; einen Eintrag in Nauka
 * legt sie nie an (`kinds` ist leer, `saveEntity` sagt nein) — dafür ist
 * Nauka da. Verweise gehen nur in eine Richtung: vom Skryptorium hinaus.
 */

import { useEffect, useState } from 'react';

import { CogitaLibrary, type Source } from '../cogita/store';
import type { KindDef } from '../cogita/schema';
import { seenOf } from '../cogita/boards/proposal';
import { boardNames, readBoard } from '../cogita/boards/boardModel';
import type { PassageLook } from './sermons/passages/passageCheck';
import type { Me } from '../core/me';
import { t } from '../core/i18n';
import { WorkspaceError } from '../core/session';
import { libraryKindOf, loadLibraries, openLibraries } from '../library/library';
import { storeOf, type Entry, type LibraryStore } from '../library/libraryStore';

/** Die Linse: liest Nauka und die Bibliotheken, legt nichts an. */
export class ScriptoriumLens extends CogitaLibrary {
  /* Keine „eigenen" Rodzaje — so bietet kein Wähler an, hier einen Eintrag von Nauka anzulegen (`creatorFor`). */
  override get kinds(): readonly KindDef[] { return []; }

  override async saveEntity(): Promise<Entry> {
    throw new WorkspaceError(t('scriptorium.lens.noCreate'));
  }
}

/** Die Linse eines Skryptorium — alle lesbaren Bazy wiedzy und Bibliotheken als Quellen; `null`, solange sie lädt. */
export function useLens(me: Me, store: LibraryStore): ScriptoriumLens | null {
  const [lens, setLens] = useState<ScriptoriumLens | null>(null);
  const [, setTick] = useState(0);
  useEffect(() => {
    let alive = true;
    const offs: (() => void)[] = [];
    void (async () => {
      const rows = await openLibraries(me.ring, (await loadLibraries()).libraries);
      const sources: Source[] = [];
      for (const row of rows) {
        const kind = libraryKindOf(row);
        if (row.libraryId === store.libraryId || kind === 'writing') continue;
        const one = storeOf(me.ring, row);
        await one.sync().catch(() => undefined);
        if (!one.loaded) continue;
        sources.push({ store: one, kind, name: row.name });
        offs.push(one.subscribe(() => setTick((n) => n + 1)));
      }
      /* Wurde der Effekt während des Ladens beendet, hat sein Aufräumen die späteren Abos noch nicht gesehen. */
      if (!alive) { offs.forEach((off) => off()); return; }
      const made = new ScriptoriumLens(store, false);
      made.setSources(sources);
      setLens(made);
    })().catch(() => { if (alive) setLens(new ScriptoriumLens(store, false)); });
    return () => { alive = false; offs.forEach((off) => off()); };
  }, [me.ring, store]);
  return lens;
}

/** Die Ziele eines Verweisfeldes in einem Rodzaj tekstu: die Rodzaje von Nauka (mit ihrer Baza) und die Quellen der Bibliothek. */
export function lensTargets(lens: CogitaLibrary): { id: string; name: string }[] {
  const bases = new Map(lens.sourceList().filter((s) => s.kind === 'knowledge').map((s) => [s.store.libraryId, s.name]));
  const out: { id: string; name: string }[] = [];
  for (const kind of lens.refKinds) {
    if (['work', 'quote', 'person'].includes(kind.id)) { out.push({ id: kind.id, name: `${kind.name} (Biblioteka)` }); continue; }
    if (kind.system !== undefined || ['text', 'delivery', 'project'].includes(kind.id)) continue;
    const from = lens.origin(kind.id);
    const base = from === undefined ? undefined : bases.get(from.libraryId);
    out.push({ id: kind.id, name: base === undefined ? kind.name : `${kind.name} (${base})` });
  }
  return out;
}

/** Ein Rodzaj von Nauka beim Namen (ohne Rücksicht auf Gross/klein) oder bei der Kennung — für den Import. */
export function kindRefIn(lens: CogitaLibrary | null): ((token: string) => string | null) | undefined {
  if (lens === null) return undefined;
  return (token) => {
    const wanted = token.trim().toLowerCase();
    const found = lens.refKinds.filter((k) => k.id === token || k.name.trim().toLowerCase() === wanted);
    return found.length === 1 ? found[0].id : null;
  };
}

/** 2026-12-27 — the boards of the open bases, for the check of an import (`sermons/passages/passageCheck.ts`). */
export function passageLookIn(lens: CogitaLibrary | null): PassageLook | undefined {
  if (lens === null || !lens.sourceList().some((s) => s.kind === 'knowledge')) return undefined;
  const find = entryRefIn(lens)!;
  const at = (token: string) => lens.entry(token) ?? find(token) ?? lens.sourceList().map((s) => seenOf(s.store).refused.get(token)).find((e) => e !== undefined);
  return {
    idOf: (token) => at(token)?.id ?? token.replace(/^@/, '').toLowerCase(),
    view: (id) => { const e = at(id); return e === undefined || e.kind !== 'board' ? undefined : readBoard(e.id, e.data); },
    board: (token) => { const e = at(token); return e === undefined || e.kind !== 'board' ? null : boardNames(readBoard(e.id, e.data), e.data); }
  };
}

/** Ein Eintrag von Nauka beim Namen, unter den Einträgen dieser Rodzaje — eindeutig, sonst keiner. */
export function entryByNameIn(lens: CogitaLibrary | null): ((name: string, kinds: readonly string[]) => string | null) | undefined {
  if (lens === null) return undefined;
  return (name, kinds) => {
    const wanted = name.trim().toLowerCase();
    const found = lens.search(name, kinds.length === 0 ? undefined : kinds, true).filter((e) => lens.label(e).trim().toLowerCase() === wanted);
    return found.length === 1 ? found[0].id : null;
  };
}

/**
 * 2026-11-15 — EIN EINTRAG VON NAUKA BEIM BLEIBENDEN NAMEN („@anna", wie ein Import ihn vergibt — `_ref`/`_refs`)
 * oder beim Namen: für Verweise eines Werks (Marken an Knoten, Regeln zu einem Eintrag) im JSON des Skryptorium.
 */
export function entryRefIn(lens: CogitaLibrary | null): ((token: string) => Entry | undefined) | undefined {
  if (lens === null) return undefined;
  return (token) => {
    const wanted = token.replace(/^@/, '').trim().toLowerCase();
    if (wanted === '') return undefined;
    for (const source of lens.sourceList()) {
      if (source.kind !== 'knowledge') continue;
      /* 2026-12-27 — also what waits as a proposal: a sermon names the boards that came with it. */
      for (const e of [...seenOf(source.store).list, ...seenOf(source.store).refused.values()]) {
        const refs = [e.data._ref, ...(Array.isArray(e.data._refs) ? e.data._refs : [])];
        if (refs.some((r) => typeof r === 'string' && r.toLowerCase() === wanted)) return e;
      }
    }
    const byName = lens.search(token, undefined, true).filter((e) => lens.label(e).trim().toLowerCase() === wanted);
    return byName.length === 1 ? lens.entry(byName[0].id) : undefined;
  };
}
