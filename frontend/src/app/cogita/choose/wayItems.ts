/**
 * The stored list of ways of the block "cogita-choose" (`items`) and the tiles of its first form. Apart from `chooseModel.ts`
 * so that a page reads its blocks without carrying what a way needs to be drawn (stories, the learner).
 */

import { readSettings, settingsJson, type SessionSettings } from '../play/sessionSettings';
import type { IconName } from '../../ui/icons';

/** Die Arten, die ein Eintrag der Baza sind. */
export type BaseWay = 'world' | 'episode' | 'worksheet';
export const WAY_KINDS = ['world', 'episode', 'worksheet', 'session'] as const;
export type WayKind = (typeof WAY_KINDS)[number];

/** Nach dem Verlassen des Fensters bleibt er offen (unten als Chip): ein Odcinek, ein Arkusz — nicht die Karte, nicht die Sitzung. */
export const staysOpen = (kind: WayKind): boolean => kind === 'episode' || kind === 'worksheet';

/** Das Zeichen jeder Art — überall dasselbe (Karte, Fenster, Editor). */
export const WAY_ICON: Readonly<Record<WayKind, IconName>> = { world: 'map', episode: 'book', worksheet: 'task', session: 'users' };

/** Andere Worte für dieselbe Art (auch die der ersten Fassung: `stories`, `worksheets`). */
const KIND_WORDS: Readonly<Record<string, WayKind>> = {
  world: 'world', map: 'world', view: 'world',
  episode: 'episode', episodes: 'episode', story: 'episode', stories: 'episode',
  worksheet: 'worksheet', worksheets: 'worksheet', sheet: 'worksheet',
  session: 'session', contest: 'session', live: 'session'
};

/** Ein Weg in den Einstellungen: welche Art, worauf er zeigt, und die eigenen Worte des Besitzers. */
export interface WaySetting {
  readonly kind: WayKind;
  /** `@name` (bleibender Name) oder Kennung; '' = bei `world` die Weltkarte der Baza; '*' = alle dieser Art. Bei `session`: nur, was sie von den anderen Sitzungen des Bausteins unterscheidet. */
  readonly ref: string;
  /** Eigener Titel (leer: der Name in der Baza). */
  readonly title: string;
  /** Eigener Satz (leer: der Satz der App zur Art). */
  readonly text: string;
  /** Eigene Rolle über dem Weg — „Erst hören", „Dann üben" (leer: „Weg 1", „Weg 2" …). */
  readonly role: string;
  /** Nur `session`: ihre Einstellungen (`pages/parts/play.tsx`, ohne Titel und Baza). */
  readonly settings?: SessionSettings;
}

export const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');

/** "episode:@kurs/sowa" → Art und Verweis; `null`: keine bekannte Art. */
function parseItem(said: string): { kind: WayKind; ref: string } | null {
  const s = said.trim();
  if (s === '') return null;
  const at = s.indexOf(':');
  const word = (at < 0 ? s : s.slice(0, at)).trim().toLowerCase();
  const kind = KIND_WORDS[word];
  if (kind === undefined) return null;
  const ref = at < 0 ? '' : s.slice(at + 1).trim();
  return { kind, ref: kind === 'session' && ref === '*' ? '' : ref };
}

/** Ein Eintrag der Liste `items`: eine Zeichenkette oder ein Objekt mit `item` (duldsam; Unbrauchbares: `null`). */
export function readWayItem(raw: unknown): WaySetting | null {
  if (typeof raw === 'string') {
    const p = parseItem(raw);
    return p === null ? null : { ...p, title: '', text: '', role: '' };
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null;
  const o = raw as Record<string, unknown>;
  const p = parseItem(str(o.item));
  if (p === null) return null;
  const settings = p.kind === 'session' ? readSettings(o.settings) : {};
  return { ...p, title: str(o.title), text: str(o.text), role: str(o.role), ...(Object.keys(settings).length === 0 ? {} : { settings }) };
}

/** Eine weitere Sitzung im selben Baustein: ihre Nummer (die erste heisst einfach `session`). */
export function sessionRef(ways: readonly Pick<WaySetting, 'kind' | 'ref'>[]): string {
  const used = new Set(ways.filter((w) => w.kind === 'session').map((w) => w.ref.toLowerCase()));
  if (!used.has('')) return '';
  let n = 2;
  while (used.has(String(n))) n += 1;
  return String(n);
}

/** Die gespeicherte Liste (`items`, JSON) — eine Zeile je Weg geht auch (von Hand eingetippt). Doppelte fallen weg — eine zweite Sitzung ist keine doppelte, sie bekommt ihre Nummer. */
export function readWays(stored: string): WaySetting[] {
  const s = stored.trim();
  if (s === '') return [];
  let list: unknown[];
  try {
    const parsed = JSON.parse(s) as unknown;
    list = Array.isArray(parsed) ? parsed : [parsed];
  } catch {
    list = s.split(/\r?\n|,/);
  }
  const out: WaySetting[] = [];
  const seen = new Set<string>();
  for (const one of list.slice(0, 40)) {
    let w = readWayItem(one);
    if (w === null) continue;
    if (w.kind === 'session' && seen.has(itemOf(w).toLowerCase())) w = { ...w, ref: sessionRef(out) };
    const key = itemOf(w).toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(w);
  }
  return out;
}

/** Wie ein Weg in `items` heisst: "episode:@kurs/sowa", "world" (die Weltkarte der Baza). */
export const itemOf = (w: Pick<WaySetting, 'kind' | 'ref'>): string => (w.ref === '' ? w.kind : `${w.kind}:${w.ref}`);

/** Ein Weg als Eintrag der Liste: nur die Zeichenkette, wenn er keine eigenen Worte hat. */
export function wayJson(w: WaySetting): string | Record<string, unknown> {
  const settings = settingsJson(w.settings ?? {});
  const plain = Object.keys(settings).length === 0;
  if (w.title === '' && w.text === '' && w.role === '' && plain) return itemOf(w);
  return { item: itemOf(w), ...(w.title === '' ? {} : { title: w.title }), ...(w.text === '' ? {} : { text: w.text }), ...(w.role === '' ? {} : { role: w.role }), ...(plain ? {} : { settings }) };
}

/** Die ganze Liste, wie sie gespeichert wird (`items`). */
export const waysStored = (ways: readonly WaySetting[]): string => (ways.length === 0 ? '' : JSON.stringify(ways.map(wayJson)));

/* == Die erste Fassung (drei Kacheln) ============================================================================================== */

export const TILES = ['world', 'stories', 'worksheets'] as const;
export type Tile = (typeof TILES)[number];

const isTile = (v: string): v is Tile => (TILES as readonly string[]).includes(v);

/** Die Reihenfolge der ersten Fassung aus `tiles` ("stories, world"): bekannte, ohne Doppelte; nichts Brauchbares — alle drei. */
export function readTiles(said: string): readonly Tile[] {
  const out: Tile[] = [];
  for (const one of said.split(/[\s,;]+/)) {
    const w = one.trim().toLowerCase();
    if (isTile(w) && !out.includes(w)) out.push(w);
  }
  return out.length === 0 ? TILES : out;
}

/** Was die erste Fassung gespeichert hat. */
export interface OldChoose {
  readonly tiles: string;
  readonly view: string;
  readonly own: Readonly<Record<Tile, { readonly title: string; readonly text: string }>>;
}

/** Die Schlüssel der ersten Fassung — der Editor leert sie, sobald er `items` schreibt. */
export const OLD_KEYS = ['tiles', 'view', 'worldTitle', 'worldText', 'storiesTitle', 'storiesText', 'worksheetsTitle', 'worksheetsText'] as const;

/**
 * Die Kacheln der ersten Fassung als Wege: die Welt (mit ihrem `view`, Titel und Satz) und „alle Opowieści" / „alle Karty pracy" —
 * deren eigener Titel wird die Rolle jedes ihrer Wege, ihr Satz der Satz. Leer: alle drei, wie bisher.
 */
export function waysFromOld(old: OldChoose): WaySetting[] {
  return readTiles(old.tiles).map((tile): WaySetting => tile === 'world'
    ? { kind: 'world', ref: old.view, title: old.own.world.title, text: old.own.world.text, role: '' }
    : { kind: tile === 'stories' ? 'episode' : 'worksheet', ref: '*', title: '', text: old.own[tile].text, role: old.own[tile].title });
}
