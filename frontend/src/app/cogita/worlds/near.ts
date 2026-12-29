/**
 * 2026-12-26 — WAS DIE NACHBARN SAGEN (documentation/COGITA-WORLDS.md): von einer anderen Welt vier kleine Arten von Dokumenten — ihre
 * Ustawienia (Name, welche Welten sie kennt, Gruppen, woher sie kommt), ihr Zuhause (`circle`), ihre Klassensitzungen (was dort geantwortet
 * wurde, ist eine Abstimmung, kein Beweis) und ihre Höhenkarte. Die Welt selbst wird dafür nie geladen.
 *
 * <code>
 *   nearOf(who, id)      vom Dienst (je Tab eine Weile gemerkt); ohne Netz, was dieses Gerät zuletzt sah; null: für diesen Halter nicht lesbar
 *   nearKept(me, id)     sofort, nur was auf diesem Gerät liegt
 *   nearNow(id)          was der Tab schon weiss, ohne zu warten — `onNear` sagt, wenn etwas dazukam
 *   allNears(me)         alle lesbaren Welten (die Karte der Gruppe); `nearAhead(me)`: dasselbe einmal am Tag, wenn niemand wartet
 *   heightHere(lib, …)   die Höhenkarte der Welt, die hier ganz geladen ist: die abgelegte, sonst gerechnet und auf diesem Gerät behalten
 * </code>
 * Wer angemeldet ist, sieht seine lesbaren Bazy. Ohne Konto nur die Welten, die die offene selbst nennt (`settings.worlds`), auf dem Weg
 * der Seite (öffentlich, Link, Platz). Was ein Halter nicht mehr lesen darf, geht auch vom Gerät.
 */

import { forgetOnLeaving } from '../../core/leaving';
import { ahead } from '../../core/ahead';
import { wasCopy } from '../../core/copies';
import { trimmed } from '../../core/jsonKit';
import type { Me } from '../../core/me';
import { CIRCLE_KIND, statementOf } from '../../library/circles';
import { loadLibraries, openLibraries, type OpenLibrary } from '../../library/library';
import { asideStore, forgetPeeks, onLibrariesForgotten, wholeStore, type Entry } from '../../library/libraryStore';
import { readHandle, readWorlds, type CogitaLibrary, type WorldRef } from '../store';
import { isPublicBase } from '../visibility';
import { stampOf } from '../worldIndex';
import { readBefore, readFrom } from './cut/before';
import { readGroups } from './groups';
import { readHeightMap } from './heightRead';
import { HEIGHT_KIND, type HeightMap, type WorldGroup } from './types';

export const NEAR_KINDS: readonly string[] = ['settings', CIRCLE_KIND, 'classsession', HEIGHT_KIND];
/** Die Plätze auf dem Gerät (`LibraryStore.peek` slot): was der Dienst sagte — und eine Höhenkarte, die dieses Gerät selbst gerechnet hat. */
const SLOT = 'near', MADE = 'height';
/** So lange gilt eine Antwort im Tab. */
const FRESH_MS = 5 * 60_000;

/** Woher eine Welt stammt (4d: geschnitten oder zusammengelegt): die andere, seit wann, neue Kennung → alte. `whole`: die ganze ging hierher. `apart`: seit wann beide getrennt waren (`cut/from.ts`). */
export interface CameFrom { readonly id: string; readonly at: string; readonly was: Readonly<Record<string, string>>; readonly whole?: true; readonly apart?: string; readonly side?: 'a' | 'b' }

export interface Near {
  readonly libraryId: string;
  readonly areaId: string;
  readonly name: string;
  /** Jeder liest sie (öffentliche Welten stehen auf der Karte der Gruppe zuerst). */
  readonly open: boolean;
  /** Der Dienst (oder dieses Gerät) hat etwas über sie gesagt; `false`: lesbar, aber noch nichts bekannt (ohne Netz). */
  readonly known: boolean;
  readonly handle?: string;
  /** Welche Welten sie nennt — damit lösen sich IHRE Bezüge auf (`outerRefs.ts` targetWorld). */
  readonly worlds: readonly WorldRef[];
  readonly groups: readonly WorldGroup[];
  /** Wo Antworten und Bilder dieser Welt liegen (`settings.storageAreaId`); fehlt: nichts Besonderes gesagt. */
  readonly storageAreaId?: string;
  /** Eine Ergänzung: die Welt, zu der sie gehört. */
  readonly home?: string;
  readonly from: readonly CameFrom[];
  /** Wohin Teile von ihr gegangen sind. */
  readonly movedTo: readonly string[];
  /** Ihre Klassensitzungen (Kennungen): Antworten mit diesem `via` beweisen nichts. */
  readonly sessions: ReadonlySet<string>;
  readonly map: HeightMap | null;
}

/** Wer fragt. Ohne Konto: die Welten, die die offene nennt. */
export interface Who { readonly me: Pick<Me, 'ring'> | null; readonly worlds?: readonly WorldRef[] }

/* -- Lesen --------------------------------------------------------------------------------------------------------------------- */

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const rows = (v: unknown): unknown[] => (Array.isArray(v) ? v : v === undefined || v === null ? [] : [v]);
const idIn = (v: unknown): string => (typeof v === 'string' ? v.trim() : isObject(v) && typeof v.id === 'string' ? v.id.trim() : '');

/** Die neuere zweier Höhenkarten einer Welt (`at`, dann mehr Einträge). */
export const newerMap = (a: HeightMap | null, b: HeightMap | null): HeightMap | null =>
  a === null ? b : b === null ? a : b.at > a.at || (b.at === a.at && b.count > a.count) ? b : a;

/** Aus den Einträgen dieser vier Arten, was eine Welt über sich sagt (rein; die Prüfung ruft es so). */
export function readNear(row: { readonly libraryId: string; readonly areaId: string; readonly name: string; readonly open: boolean }, entries: readonly Pick<Entry, 'id' | 'kind' | 'data' | 'updatedAt'>[], made: HeightMap | null = null): Near {
  const s: Readonly<Record<string, unknown>> = entries.find((e) => e.kind === 'settings')?.data ?? {};
  const handle = readHandle(s.handle);
  const home = statementOf({ libraryId: row.libraryId, all: () => entries as readonly Entry[] as Entry[] })?.wider[0];
  let map = made;
  for (const e of entries) if (e.kind === HEIGHT_KIND) map = newerMap(map, readHeightMap(e.data));
  return {
    libraryId: row.libraryId, areaId: row.areaId, name: row.name, open: row.open, known: true,
    ...(handle === undefined ? {} : { handle }), worlds: readWorlds(s.worlds), groups: readGroups(s.groups), ...(trimmed(s.storageAreaId) === '' ? {} : { storageAreaId: trimmed(s.storageAreaId) }), ...(home === undefined ? {} : { home }),
    from: readFrom(s),
    movedTo: [...new Set(rows(s.movedTo).map(idIn).filter((x) => x !== ''))],
    sessions: new Set([...entries.filter((e) => e.kind === 'classsession').map((e) => e.id), ...readBefore(s)?.votes ?? []]), map
  };
}

/* -- Welche Welten dieses Konto liest ------------------------------------------------------------------------------------------------- */

let basesNow: { readonly ring: Me['ring']; readonly rows: Promise<readonly OpenLibrary[]> } | null = null;

/** Die Bazy wiedzy, die dieses Konto lesen kann — einmal je Tab (`fresh`: neu gefragt), ohne Netz die Liste vom letzten Mal. */
export function basesOf(me: Pick<Me, 'ring'>, fresh = false): Promise<readonly OpenLibrary[]> {
  if (basesNow === null || basesNow.ring !== me.ring || fresh) {
    if (basesNow !== null && basesNow.ring !== me.ring) forgetNear();
    const made = (async () => {
      let copy = false;
      const list = await loadLibraries().catch((e: unknown) => { copy = true; return loadLibraries('kept').catch(() => { throw e; }); });
      copy ||= wasCopy('/workspace/libraries');
      const all = (await openLibraries(me.ring, list.libraries)).filter((x) => x.kind === 'knowledge');
      /* Nur was der Dienst JETZT sagt, sagt auch, was fort ist: davon bleibt nichts, weder im Tab noch auf dem Gerät. */
      if (!copy) {
        const ids = new Set(all.map((x) => x.libraryId.toLowerCase()));
        for (const id of [...asked.keys()]) if (!ids.has(id.toLowerCase())) { asked.delete(id); now.delete(id); }
        for (const slot of [SLOT, MADE]) void forgetPeeks(slot, ids).catch(() => undefined);
      }
      return all;
    })();
    basesNow = { ring: me.ring, rows: made };
    made.catch(() => { if (basesNow?.rows === made) basesNow = null; });
  }
  return basesNow.rows;
}

/* -- Fragen ------------------------------------------------------------------------------------------------------------------- */

const asked = new Map<string, { readonly at: number; readonly near: Promise<Near | null> }>();
const now = new Map<string, Near>();
const listeners = new Set<() => void>();

/** Jede neue Auskunft über eine Welt — für eine Ansicht, die nicht wartet. */
export const onNear = (listener: () => void): (() => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
/** Was der Tab über eine Welt schon weiss (`undefined`: noch nicht gefragt, oder nicht lesbar). */
export const nearNow = (libraryId: string): Near | undefined => now.get(libraryId);
/** Alles, was der Tab jetzt weiss (`home.ts` additionsKnown). */
export const nearsNow = (): Iterable<Near> => now.values();

function tell(near: Near): Near {
  now.set(near.libraryId, near);
  for (const l of [...listeners]) l();
  return near;
}

/** Alles vergessen (Abmeldung, ein anderes Konto). */
export function forgetNear(): void { asked.clear(); now.clear(); basesNow = null; }
onLibrariesForgotten(forgetNear);

const rowOf = (row: OpenLibrary) => ({ libraryId: row.libraryId, areaId: row.areaId, name: row.name, open: isPublicBase(row) });

/** Eine Höhenkarte, die dieses Gerät selbst gerechnet hat. */
async function madeHere(me: Pick<Me, 'ring'>, row: OpenLibrary): Promise<HeightMap | null> {
  const kept = await asideStore(me.ring, row).peekKept([HEIGHT_KIND], MADE).catch(() => null);
  return readHeightMap(kept?.[0]?.data);
}

/** Was dieses Gerät über eine Welt weiss, ohne den Dienst zu fragen — `null`: nichts. */
export async function nearKept(me: Pick<Me, 'ring'>, libraryId: string): Promise<Near | null> {
  const row = (await basesOf(me)).find((x) => x.libraryId === libraryId);
  if (row === undefined) return null;
  const kept = await asideStore(me.ring, row).peekKept(NEAR_KINDS, SLOT).catch(() => null);
  return kept === null ? null : readNear(rowOf(row), kept, await madeHere(me, row));
}

async function ask(who: Who, libraryId: string): Promise<Near | null> {
  if (who.me === null) {
    const named = who.worlds?.find((w) => w.id === libraryId);
    if (named === undefined) return null;
    const { peekLibrary } = await import('../../library/libraryOpen');
    const got = await peekLibrary(libraryId, NEAR_KINDS, SLOT);
    return got === null ? null : readNear({ libraryId, areaId: got.areaId, name: named.name, open: got.open }, got.entries, now.get(libraryId)?.map ?? null);
  }
  const me = who.me;
  const row = (await basesOf(me)).find((x) => x.libraryId === libraryId);
  if (row === undefined) return null;
  const [entries, made] = await Promise.all([
    (wholeStore(libraryId) ?? asideStore(me.ring, row)).peek(NEAR_KINDS, SLOT).then((r) => r.entries, () => null),
    madeHere(me, row)
  ]);
  if (entries !== null) return readNear(rowOf(row), entries, made);
  return (await nearKept(me, libraryId)) ?? { ...readNear(rowOf(row), [], made), known: false };
}

/**
 * WAS EINE WELT ÜBER SICH SAGT. `null`: dieser Halter kann sie nicht lesen — dann wird von ihr nichts gezeigt. Eine Antwort gilt im Tab
 * fünf Minuten; `fresh` fragt neu.
 */
export function nearOf(who: Who, libraryId: string, fresh = false): Promise<Near | null> {
  const had = asked.get(libraryId);
  if (had !== undefined && !fresh && Date.now() - had.at < FRESH_MS) return had.near;
  const near = ask(who, libraryId).then((n) => {
    if (asked.get(libraryId)?.near !== near) return n;
    if (n === null) now.delete(libraryId); else tell(n);
    /* Nichts bekannt (ohne Netz): die nächste Frage fragt wieder. */
    if (n?.known === false) asked.delete(libraryId);
    return n;
  });
  asked.set(libraryId, { at: Date.now(), near });
  near.catch(() => { if (asked.get(libraryId)?.near === near) asked.delete(libraryId); });
  return near;
}

/** Alle lesbaren Welten, einige zugleich — was nicht antwortet, fehlt. */
export async function allNears(me: Pick<Me, 'ring'>): Promise<Near[]> {
  const list = await basesOf(me);
  const out: (Near | null)[] = new Array<Near | null>(list.length).fill(null);
  let next = 0;
  await Promise.all(Array.from({ length: 4 }, async () => { while (next < list.length) { const i = next++; out[i] = await nearOf({ me }, list[i]!.libraryId).catch(() => null); } }));
  return out.filter((n): n is Near => n !== null);
}

/** EINMAL AM TAG alle lesbaren Welten, eine nach der anderen, wenn niemand wartet (`core/ahead.ts`; ein Schlüssel gilt dort nur einmal, darum der Tag darin). */
export async function nearAhead(me: Pick<Me, 'ring'>): Promise<void> {
  const day = new Date().toISOString().slice(0, 10);
  ahead((await basesOf(me)).map((row) => ({ key: `near:${day}:${row.libraryId}`, kind: 'data' as const, when: 'auto' as const, run: () => nearOf({ me }, row.libraryId) })));
}

/* -- Die eigene Höhenkarte ----------------------------------------------------------------------------------------------------------- */

/**
 * DIE HÖHENKARTE DER WELT, DIE HIER GANZ GELADEN IST: die abgelegte, wenn sie zum Stand der Baza passt; sonst rechnet `make` sie, und sie
 * bleibt auf diesem Gerät, versiegelt (ein Schreibender legt später seine ab, `worldIndexKeeper.ts`). `null`: ein Teil einer Welt (dann gilt
 * die abgelegte), oder keine Türme.
 */
export async function heightHere(lib: CogitaLibrary, make: () => HeightMap | null | Promise<HeightMap | null>): Promise<HeightMap | null> {
  const { store } = lib;
  let had: HeightMap | null = null;
  for (const e of store.all()) if (e.kind === HEIGHT_KIND) had = newerMap(had, readHeightMap(e.data));
  if (store.partial) return had;
  const stamp = stampOf(store.all());
  const fits = (m: HeightMap | null | undefined): m is HeightMap => m !== null && m !== undefined && m.at === stamp.at && m.count === stamp.count;
  if (fits(had)) return had;
  const before = now.get(lib.libraryId);
  if (fits(before?.map)) return before!.map;
  const kept = readHeightMap((await store.peekKept([HEIGHT_KIND], MADE).catch(() => null))?.[0]?.data);
  const map = fits(kept) ? kept : await make();
  if (map === null) return had;
  if (map !== kept) await store.keepMade(MADE, HEIGHT_KIND, { ...map }, map.at).catch(() => false);
  if (before !== undefined) tell({ ...before, map });
  return map;
}

/* Leaving the account (core/leaving.ts). */
forgetOnLeaving(() => {
  basesNow = null; asked.clear(); now.clear();
});
