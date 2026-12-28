/**
 * 2026-12-10 — EINE WELT IN TEILEN: DAS VERSIEGELTE VERZEICHNIS (COGITA.md §19).
 *
 * Eine grosse Welt (tausende Türme, bis 20 000 Einträge) lädt nicht ganz, wer nur einen Teil lernt. Woraus ein Teil besteht, weiss
 * nur der Browser — der Dienst sieht Kennungen, Arten im Klartext (`entity`, `flow` …) und Zeiten, nie Teile, Tags oder Namen. Darum
 * legt ein Schreibender EIN Dokument `worldindex` je Baza ab, versiegelt wie jeder Eintrag: je Turm sein Teil (der Wert `_part`, den
 * ein Import mit `"part": "<name>"` stempelt), seine unmittelbaren Voraussetzungen (Türme), seine Tags und alles, was zu ihm gehört
 * (Fragen und Folien über ihn, Erzählungen, die ihn erreichen, und was deren Schritte zeigen); dazu, was alle brauchen (Arten,
 * Vorlagen, Einstellungen, Widoki, die Lage der Karte, Tags, Wege …). Gerechnet, nie importiert, nie exportiert.
 *
 * <code>
 *   ein Turm         ein Ort der Weltkarte (`World.places`), der dieser Baza gehört
 *   sein Teil        `_part` des Turms; ohne: der Teil "" („ohne Teil")
 *   gehört zu ihm    ein Eintrag, der auf ihn zeigt (eine Frage mit „about", eine Folie); einer, auf den nur solche zeigen (eine
 *                    Hilfefolie unter „explain"); eine Erzählung, deren Schritte ihn oder seine Dinge nennen — und deren Schritte
 *   für alle         Dokumente ausser Erzählungen; Tags; was keinem Turm gehört; was zu mehr als SPREAD Türmen gehört
 * </code>
 *
 * Rein: kein React, kein Speicher — die Prüfung `app-world-index-check` rechnet damit.
 */

import type { LandscapeOnly } from './views';
import type { WmEntry } from './worldmap/wmTypes';
import { HEIGHT_KIND } from './worlds/types';

/** Die Art des Dokuments im Klartext (der Dienst kann danach filtern — `kinds=worldindex`). */
export const INDEX_KIND = 'worldindex';
/**
 * 2026-12-26 — was die App aus der Baza GERECHNET neben sie legt: das Verzeichnis und die Höhenkarte (`worlds/heightMap.ts`). Beide zählen
 * in keinem der beiden Stände mit — sonst machte jedes Dokument das andere alt, für immer.
 */
export const COMPUTED_KINDS: ReadonlySet<string> = new Set([INDEX_KIND, HEIGHT_KIND]);

/** Der Stand einer Baza: ihre jüngste Änderung (Zeit des Dienstes) und wie viele Einträge — ohne das Gerechnete. */
export function stampOf(own: Iterable<{ readonly kind: string; readonly updatedAt: string }>): { readonly at: string; readonly count: number } {
  let at = '', count = 0;
  for (const e of own) { if (COMPUTED_KINDS.has(e.kind)) continue; count += 1; if (e.updatedAt > at) at = e.updatedAt; }
  return { at, count };
}
/** Ab so vielen Türmen ist eine Welt gross (400): sie bekommt ein Verzeichnis, auch mit einem Teil. */
export const INDEX_TOWERS = 400;
/** Ab so vielen Einträgen ebenso (wenige Türme, aber sehr viele Fragen). */
export const INDEX_ENTRIES = 5000;
/** Gehört ein Ding zu mehr Türmen, ist es für alle da (statt in jeder Liste). */
export const SPREAD = 12;
/** Eine Erzählung über mehr Türme ist für alle da (eine Reise durch die ganze Welt). */
export const FLOW_SPREAD = 40;
/** Höchstens so viele Türme ausserhalb (Voraussetzungen der gewählten) werden mitgeladen — die nächsten zuerst. */
export const OUTSIDE_CAP = 2000;

/** Ein Eintrag dieser Baza, wie das Verzeichnis ihn braucht. */
export interface IndexEntry {
  readonly id: string;
  readonly kind: string;
  readonly data: Readonly<Record<string, unknown>>;
  readonly updatedAt: string;
}

export interface IndexInput {
  /** Die eigenen Einträge (ohne Quellen). */
  readonly own: readonly IndexEntry[];
  /** Die Welt: ihre Orte und ihre Einträge mit Verweisen (`readWorld`). */
  readonly world: { readonly places: ReadonlyMap<string, { readonly needs: readonly string[] }>; readonly entries: ReadonlyMap<string, WmEntry> };
}

export interface IndexTower {
  readonly part: string;
  /** Unmittelbare Voraussetzungen (Türme). */
  readonly needs: readonly string[];
  readonly tags: readonly string[];
  /** Was zu ihm gehört (ohne ihn selbst). */
  readonly attached: readonly string[];
}

/** Das gelesene Verzeichnis. Alle Kennungen klein geschrieben. */
export interface WorldIndex {
  /** Der Stand (die jüngste Änderung, die es kennt — Zeit des Dienstes). */
  readonly at: string;
  /** Wie viele Einträge es kennt. */
  readonly count: number;
  /** Die Teile in ihrer Reihenfolge ("" — ohne Teil — zuletzt), mit der Zahl ihrer Türme. */
  readonly parts: readonly { readonly key: string; readonly towers: number }[];
  readonly towers: ReadonlyMap<string, IndexTower>;
  readonly shared: readonly string[];
  /** Je Tag seine Obertags. */
  readonly tagUp: ReadonlyMap<string, readonly string[]>;
  /** Alles, was es kennt. */
  readonly known: ReadonlySet<string>;
}

/* -- Kennungen kurz: eine UUID als 22 Zeichen (Base64url ihrer 16 Bytes) --------------------------------------------------- */

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** 32 Hexziffern (128 Bit) → 22 Zeichen: je 3 Hexziffern (12 Bit) zwei Zeichen, die letzten 2 Hexziffern … */
export function shortUuid(id: string): string {
  const hex = id.replace(/-/g, '');
  let out = '';
  for (let i = 0; i < 30; i += 3) { const v = parseInt(hex.slice(i, i + 3), 16); out += B64[v >> 6] + B64[v & 63]; }
  const last = parseInt(hex.slice(30, 32), 16);
  return out + B64[last >> 4] + B64[last & 15];
}

export function longUuid(short: string): string {
  let hex = '';
  for (let i = 0; i < 20; i += 2) hex += ((B64.indexOf(short[i]!) << 6) | B64.indexOf(short[i + 1]!)).toString(16).padStart(3, '0');
  hex += ((B64.indexOf(short[20]!) << 4) | B64.indexOf(short[21]!)).toString(16).padStart(2, '0');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/* -- Bauen ------------------------------------------------------------------------------------------------------------------- */

const low = (s: string) => s.toLowerCase();

/** Alle Zeichenketten in einem Wert (ohne Schlüssel mit `_`). */
function stringsIn(v: unknown, into: string[]): string[] {
  if (typeof v === 'string') into.push(v);
  else if (Array.isArray(v)) for (const x of v) stringsIn(x, into);
  else if (typeof v === 'object' && v !== null) for (const [k, x] of Object.entries(v)) if (!k.startsWith('_')) stringsIn(x, into);
  return into;
}

/** Ist die Welt gross genug für ein Verzeichnis? (Oder hat sie Teile.) */
export function wantsIndex(towers: number, parts: number, entries: number): boolean {
  return parts >= 2 || towers >= INDEX_TOWERS || entries >= INDEX_ENTRIES;
}

/** Die Teile einer Baza (Werte `_part` ihrer Türme) — ohne zu bauen. */
export function partsOfTowers(input: IndexInput): Map<string, number> {
  const own = new Map(input.own.map((e) => [low(e.id), e] as const));
  const out = new Map<string, number>();
  for (const id of input.world.places.keys()) {
    const e = own.get(low(id));
    if (e === undefined) continue;
    const p = typeof e.data._part === 'string' ? e.data._part : '';
    out.set(p, (out.get(p) ?? 0) + 1);
  }
  return out;
}

/**
 * DAS VERZEICHNIS BAUEN — die Daten des Dokuments `worldindex` (kompakt: jede Kennung einmal, danach als Nummer).
 * `at`: die jüngste Änderung der eigenen Einträge (ohne das Gerechnete, `COMPUTED_KINDS`).
 */
export function buildWorldIndex(input: IndexInput): Record<string, unknown> {
  const own = new Map<string, IndexEntry>();
  for (const e of input.own) if (!COMPUTED_KINDS.has(e.kind)) own.set(low(e.id), e);
  /* Lasting names (`_ref` eines Imports) → Kennung: Erzählungen nennen Dinge auch so („@name"). */
  const byRef = new Map<string, string>();
  for (const [id, e] of own) { const r = e.data._ref; if (typeof r === 'string' && r !== '') byRef.set(low(r.replace(/^@/, '')), id); }
  const idOf = (s: string): string | undefined => { const t = low(s.trim()); if (own.has(t)) return t; return t.startsWith('@') ? byRef.get(t.slice(1)) : undefined; };

  const entries = new Map<string, WmEntry>();
  for (const [id, e] of input.world.entries) entries.set(low(id), e);
  const places = new Set<string>();
  const needsOf = new Map<string, string[]>();
  for (const [id, p] of input.world.places) { const l = low(id); if (!own.has(l)) continue; places.add(l); needsOf.set(l, p.needs.map(low)); }
  for (const [l, n] of needsOf) needsOf.set(l, n.filter((x) => places.has(x) && x !== l));

  /* Tags: Ziele eines Tag-Feldes — für alle da; je Tag seine Obertags. */
  const tagTargets = new Set<string>();
  const tagsOf = (e: WmEntry | undefined) => (e?.refs ?? []).filter((r) => r.tag === 'up').map((r) => low(r.to));
  for (const e of entries.values()) for (const t of tagsOf(e)) tagTargets.add(t);
  const tagUp = new Map<string, string[]>();
  for (const t of tagTargets) tagUp.set(t, tagsOf(entries.get(t)).filter((x) => x !== t));

  /* Wer auf wen zeigt (Verweisfelder der Welt). */
  const refsOf = (id: string) => (entries.get(id)?.refs ?? []).map((r) => low(r.to)).filter((x) => x !== id);
  const back = new Map<string, string[]>();
  for (const id of entries.keys()) for (const to of refsOf(id)) { const l = back.get(to); if (l === undefined) back.set(to, [id]); else l.push(id); }
  const direct = (id: string) => new Set(refsOf(id).filter((x) => places.has(x)));

  const attached = new Map<string, Set<string>>();
  for (const p of places) attached.set(p, new Set());
  const shared = new Set<string>();
  /* Der Turm (die Türme) eines Dings. */
  const ownerOf = new Map<string, ReadonlySet<string>>();
  for (const id of own.keys()) {
    if (places.has(id)) { ownerOf.set(id, new Set([id])); continue; }
    if (!entries.has(id) || tagTargets.has(id)) continue;
    let owners = direct(id);
    if (owners.size === 0) {
      owners = new Set<string>();
      for (const r of back.get(id) ?? []) { if (places.has(r)) owners.add(r); else for (const p of direct(r)) owners.add(p); }
    }
    if (owners.size > 0 && owners.size <= SPREAD) ownerOf.set(id, owners);
  }
  for (const [id, owners] of ownerOf) if (!places.has(id)) for (const p of owners) attached.get(p)!.add(id);

  /* Erzählungen: zu jedem Turm, den ihre Schritte erreichen — mit den Dingen und Erzählungen (eine Stufe), die sie nennen. */
  const flows = [...own.values()].filter((e) => e.kind === 'flow');
  const named = new Map<string, Set<string>>();
  for (const f of flows) {
    const set = new Set<string>();
    for (const s of stringsIn(f.data, [])) { const id = idOf(s); if (id !== undefined && id !== low(f.id)) set.add(id); }
    named.set(low(f.id), set);
  }
  const flowOwners = new Map<string, Set<string>>();
  for (const f of flows) {
    const fid = low(f.id);
    const owners = new Set<string>();
    for (const id of named.get(fid)!) for (const p of ownerOf.get(id) ?? []) owners.add(p);
    flowOwners.set(fid, owners);
  }
  for (const f of flows) {
    const fid = low(f.id);
    const owners = flowOwners.get(fid)!;
    if (owners.size === 0 || owners.size > FLOW_SPREAD) { shared.add(fid); continue; }
    /* Mit: Dinge, die Türmen gehören, und Erzählungen (eine Stufe tiefer) — was für alle da ist (Vorlagen, Grafiken, Tags), bleibt es. */
    const carryable = (id: string) => !places.has(id) && (ownerOf.has(id) || own.get(id)?.kind === 'flow');
    const carry = new Set<string>([fid]);
    for (const id of named.get(fid)!) {
      if (!carryable(id)) continue;
      carry.add(id);
      if (named.has(id)) for (const sub of named.get(id)!) if (carryable(sub)) carry.add(sub);
    }
    for (const p of owners) for (const id of carry) attached.get(p)!.add(id);
  }

  /* Alles andere: für alle. */
  const inSome = new Set<string>();
  for (const set of attached.values()) for (const id of set) inSome.add(id);
  /* 2026-12-27 — the boards of the base, their cards and issues come with their own page, not with a part of the world (`boards/`). */
  const boardKinds = new Set([...own].filter(([, e]) => e.kind === 'kind' && typeof e.data.boards === 'object' && e.data.boards !== null).map(([id]) => id));
  const ofBoards = (e: { readonly kind: string; readonly data: Readonly<Record<string, unknown>> }) => e.kind === 'board' || e.kind === 'proposal' || (boardKinds.size > 0 && Array.isArray(e.data._kinds) && typeof e.data._kinds[0] === 'string' && boardKinds.has(low(e.data._kinds[0])));
  for (const [id, e] of own) if (!places.has(id) && !inSome.has(id) && !ofBoards(e)) shared.add(id);

  /* Kompakt schreiben: eine Tabelle der Kennungen, kurze UUID zuerst, andere roh. */
  const all = [...own.keys()];
  const shortIds = all.filter((id) => UUID.test(id));
  const rawIds = all.filter((id) => !UUID.test(id));
  const table = [...shortIds, ...rawIds];
  const at = new Map(table.map((id, i) => [id, i] as const));
  const num = (id: string) => at.get(id)!;
  const partCount = new Map<string, number>();
  for (const p of places) { const k = typeof own.get(p)!.data._part === 'string' ? String(own.get(p)!.data._part) : ''; partCount.set(k, (partCount.get(k) ?? 0) + 1); }
  const partKeys = [...partCount.keys()].sort((a, b) => (a === '' ? 1 : b === '' ? -1 : a.localeCompare(b, undefined, { numeric: true })));
  const partNo = new Map(partKeys.map((k, i) => [k, i] as const));
  return {
    v: 1, at: stampOf(own.values()).at, count: own.size,
    n: shortIds.length, ids: shortIds.map(shortUuid).join(''), raw: rawIds,
    parts: partKeys.map((k) => [k, partCount.get(k)!]),
    towers: [...places].sort().map((p) => {
      const part = typeof own.get(p)!.data._part === 'string' ? String(own.get(p)!.data._part) : '';
      return [num(p), partNo.get(part)!, needsOf.get(p)!.map(num), tagsOf(entries.get(p)).filter((x) => own.has(x)).map(num), [...attached.get(p)!].map(num)];
    }),
    shared: [...shared].map(num),
    tags: [...tagUp].filter(([t]) => own.has(t)).map(([t, ups]) => [num(t), ups.filter((x) => own.has(x)).map(num)])
  };
}

/* -- Lesen ------------------------------------------------------------------------------------------------------------------- */

const nums = (v: unknown): number[] => (Array.isArray(v) ? v.filter((x): x is number => typeof x === 'number' && Number.isInteger(x) && x >= 0) : []);

/** Das Dokument lesen — `null`: kein Verzeichnis (oder eines in einer anderen Fassung). */
export function readWorldIndex(data: unknown): WorldIndex | null {
  if (typeof data !== 'object' || data === null) return null;
  const d = data as Record<string, unknown>;
  if (d.v !== 1 || typeof d.ids !== 'string' || typeof d.n !== 'number' || typeof d.at !== 'string') return null;
  const n = d.n;
  if (d.ids.length !== n * 22) return null;
  const table: string[] = [];
  for (let i = 0; i < n; i += 1) table.push(longUuid(d.ids.slice(i * 22, i * 22 + 22)));
  for (const r of Array.isArray(d.raw) ? d.raw : []) table.push(typeof r === 'string' ? low(r) : '');
  const idAt = (i: number): string | undefined => table[i];
  const ids = (v: unknown) => nums(v).map(idAt).filter((x): x is string => x !== undefined && x !== '');
  const parts = (Array.isArray(d.parts) ? d.parts : []).flatMap((p): { key: string; towers: number }[] =>
    Array.isArray(p) && typeof p[0] === 'string' && typeof p[1] === 'number' ? [{ key: p[0], towers: p[1] }] : []);
  const towers = new Map<string, IndexTower>();
  for (const row of Array.isArray(d.towers) ? d.towers : []) {
    if (!Array.isArray(row) || typeof row[0] !== 'number' || typeof row[1] !== 'number') continue;
    const id = idAt(row[0]);
    if (id === undefined) continue;
    towers.set(id, { part: parts[row[1]]?.key ?? '', needs: ids(row[2]), tags: ids(row[3]), attached: ids(row[4]) });
  }
  const tagUp = new Map<string, string[]>();
  for (const row of Array.isArray(d.tags) ? d.tags : []) {
    if (!Array.isArray(row) || typeof row[0] !== 'number') continue;
    const id = idAt(row[0]);
    if (id !== undefined) tagUp.set(id, ids(row[1]));
  }
  return {
    at: d.at, count: typeof d.count === 'number' ? d.count : table.length,
    parts, towers, shared: ids(d.shared), tagUp, known: new Set(table.filter((x) => x !== ''))
  };
}

/* -- Was geladen wird ------------------------------------------------------------------------------------------------------- */

/** Eine Wahl: drinnen (geladen ganz), ausserhalb (nur der Turm, grau), und welche Kennungen. */
export interface IndexScope {
  readonly inside: ReadonlySet<string>;
  readonly outside: ReadonlySet<string>;
  readonly ids: ReadonlySet<string>;
}

/** Die Türme der gewählten Teile. */
export function partTowers(index: WorldIndex, parts: readonly string[]): Set<string> {
  const want = new Set(parts);
  return new Set([...index.towers].filter(([, t]) => want.has(t.part)).map(([id]) => id));
}

/** Alles, was vor diesen Türmen kommt (ohne sie), die nächsten zuerst, höchstens `cap`. */
export function needsClosure(index: WorldIndex, inside: ReadonlySet<string>, cap = OUTSIDE_CAP): Set<string> {
  const out = new Set<string>();
  let wave = [...inside];
  while (wave.length > 0 && out.size < cap) {
    const next: string[] = [];
    for (const id of wave) {
      for (const n of index.towers.get(id)?.needs ?? []) {
        if (inside.has(n) || out.has(n) || !index.towers.has(n)) continue;
        if (out.size >= cap) break;
        out.add(n);
        next.push(n);
      }
    }
    wave = next;
  }
  return out;
}

/**
 * DIE KENNUNGEN EINER WAHL: was alle brauchen, die Türme drinnen mit allem, was zu ihnen gehört, und die Türme, die sie voraussetzen
 * (ausserhalb, nur sie selbst — sie stehen grau am Rand).
 */
export function scopeFor(index: WorldIndex, inside: ReadonlySet<string>, cap = OUTSIDE_CAP): IndexScope {
  const outside = needsClosure(index, inside, cap);
  const ids = new Set<string>(index.shared);
  for (const id of inside) { const t = index.towers.get(id); if (t === undefined) continue; ids.add(id); for (const a of t.attached) ids.add(a); }
  for (const id of outside) ids.add(id);
  return { inside, outside, ids };
}

/** Die Türme unter einem Tag (mit Untertags) — über die Tags der Türme und die Obertags im Verzeichnis. */
function towersUnderTag(index: WorldIndex, tag: string): Set<string> {
  const memo = new Map<string, boolean>();
  const under = (t: string, seen: Set<string>): boolean => {
    if (t === tag) return true;
    const had = memo.get(t);
    if (had !== undefined) return had;
    if (seen.has(t)) return false;
    seen.add(t);
    const r = (index.tagUp.get(t) ?? []).some((u) => under(u, seen));
    memo.set(t, r);
    return r;
  };
  const out = new Set<string>();
  for (const [id, t] of index.towers) if (id === tag || t.tags.some((g) => under(g, new Set()))) out.add(id);
  return out;
}

/**
 * DIE TÜRME DER TEILWELT EINER KLASSE (wie `subWorldPlaces`, aber aus dem Verzeichnis — bevor die Welt geladen ist). `null`: keine
 * Einschränkung (die ganze Welt).
 */
export function classTowers(index: WorldIndex, only: LandscapeOnly | null | undefined): Set<string> | null {
  if (only === null || only === undefined) return null;
  const has = (id: string) => index.towers.has(low(id));
  if (only.optIn === true) return new Set((only.showPlaces ?? []).map(low).filter(has));
  const hidden = new Set((only.hidePlaces ?? []).map(low));
  if (only.tags.length === 0 && only.places.length === 0) return hidden.size === 0 ? null : new Set([...index.towers.keys()].filter((id) => !hidden.has(id)));
  const chosen = new Set<string>();
  for (const tag of only.tags) for (const id of towersUnderTag(index, low(tag))) chosen.add(id);
  for (const id of only.places) if (has(id)) chosen.add(low(id));
  if (only.withBase) for (const id of needsClosure(index, chosen, Number.MAX_SAFE_INTEGER)) chosen.add(id);
  for (const id of hidden) chosen.delete(id);
  return chosen;
}

/** Soll vor dem Laden gefragt werden, welche Teile? Mindestens zwei Teile und eine grosse Welt. */
export function wantsPicker(index: WorldIndex): boolean {
  return index.parts.length >= 2 && (index.towers.size >= INDEX_TOWERS || index.count >= INDEX_ENTRIES);
}
