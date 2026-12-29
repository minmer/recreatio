/**
 * 2026-12-13 — „WYBÓR NAUKI" OHNE BROWSER (Seitenbaustein `cogita-choose`, `pages/parts/choose.tsx`): WELCHE WEGE DES LERNENS der
 * Baustein zeigt, in welcher Reihenfolge — rein, ohne die Baza zu laden (die Zahlen je Weg rechnet `wayFacts.ts`).
 *
 * Eigentümer (2026-12-13, zweite Fassung): „ein Baustein, in den ich eine Karte, eine Episode und ein Arbeitsblatt setze, oder
 * mehrere davon, in einer Reihenfolge — und dem Lernenden ist klar: hier der eine Weg zu lernen, hier der zweite, hier der dritte".
 *
 * <code>
 *   Weg          world (eine Weltkarte, ein Widok) · episode (eine Opowieść/ein Odcinek) · worksheet (eine Karta pracy/ein Arkusz) ·
 *                session (2026-12-21, eine vorbereitete Live-Sitzung: allein oder mit einer Gruppe — kein Eintrag der Baza, ihre
 *                Einstellungen stehen im Weg selbst: {"item": "session", "settings": {…}}, dieselben wie im Baustein `cogita-play`)
 *   items        die Wege des Besitzers, geordnet (JSON-Liste): "world:@kurs/mapa", "episode:@kurs/sowa", "worksheet:<id>" — oder
 *                {"item": "episode:@kurs/sowa", "title": …, "text": …, "role": …}; "world" allein = die Weltkarte der Baza,
 *                "episode:*" / "worksheet:*" = alle dieser Art (in der Reihenfolge der Baza)
 *   alt          die Kacheln der ersten Fassung (`tiles`, `view`, `worldTitle` …) gelten beim Lesen als diese Liste (`waysFromOld`)
 *   fehlt        ein Weg, den es in der Baza nicht (mehr) gibt, fällt für Leser weg; wer die Baza schreibt, sieht ihn gemeldet
 * </code>
 */

import { storyFits, storyUse, type StoryLib, type StoryUse } from '../story/storyMode';

/* == Die Wege, wie der Besitzer sie einstellt ======================================================================================= */

export * from './wayItems';
import { staysOpen, str, type BaseWay, type WayKind, type WaySetting } from './wayItems';

/* == Was die Baza hat ============================================================================================================== */

/** Ein Eintrag der Baza, der ein Weg sein kann. */
export interface CatalogItem {
  readonly kind: BaseWay;
  readonly id: string;
  /** 2026-12-26 (D6) — a story that is not for both: for whom it is (`story/storyMode.ts`). */
  readonly use?: StoryUse;
  /** Der bleibende Name (ohne „@"), wenn er einen hat. */
  readonly ref?: string;
  readonly name: string;
  /** Bei `world`: eine Weltkarte (sonst ein anderer Krajobraz). */
  readonly isWorld?: boolean;
  /** Bei `world`: die Teilwelt einer Klasse (nie von selbst gewählt). */
  readonly forClass?: boolean;
  /** 2026-12-14 — das Bild des Weges selbst: einer Geschichte ("image") oder eines Arbeitsraums ("brief.image"). */
  readonly cover?: WayCover;
}

export interface WayCover { readonly ref: string; readonly alt?: string }

const coverOf = (o: unknown): { cover?: WayCover } => {
  if (typeof o !== 'object' || o === null) return {};
  const d = o as Record<string, unknown>;
  const ref = str(d.image);
  return ref === '' ? {} : { cover: { ref, ...(str(d.alt) === '' ? {} : { alt: str(d.alt) }) } };
};

export type Catalog = Readonly<Record<BaseWay, readonly CatalogItem[]>>;

/** Ist dieser Widok eine Weltkarte (wie `isWorldView` in `worldmap/WorldScreen.tsx`, ohne die Karte zu laden)? Keine Teilwelt einer Klasse. */
export const isWorldData = (data: unknown): boolean => {
  if (typeof data !== 'object' || data === null) return false;
  const d = data as { landscape?: { style?: unknown }; forClass?: unknown };
  return d.landscape?.style === 'world' && (typeof d.forClass !== 'string' || d.forClass === '');
};

const useOf = (use: StoryUse): { use?: StoryUse } => (use === 'both' ? {} : { use });

interface DocSource {
  docs(kind: 'view' | 'episode' | 'worksheet' | 'flow'): readonly { readonly id: string; readonly data: Readonly<Record<string, unknown>> }[];
  byImportRef?(name: string, kind: 'flow'): { readonly id: string } | undefined;
}

const nameOf = (d: { readonly id: string; readonly data: Readonly<Record<string, unknown>> }): string => str(d.data.name) || d.id;
const refOfDoc = (d: { readonly data: Readonly<Record<string, unknown>> }): { ref?: string } => (str(d.data._ref) === '' ? {} : { ref: str(d.data._ref) });

/** Was eine Baza an Wegen anbietet: Widoki eines Krajobrazu (Weltkarten zuerst), Odcinki, Arkusze — je in der Reihenfolge der Baza. */
export function catalogOf(lib: DocSource): Catalog {
  const flows: StoryLib = { docs: () => lib.docs('flow'), byImportRef: (name, kind) => lib.byImportRef?.(name, kind) };
  const views = lib.docs('view').filter((d) => d.data.mode === 'landscape' || isWorldData(d.data) || (typeof d.data.landscape === 'object' && d.data.landscape !== null));
  const world = views.map((d): CatalogItem => ({
    kind: 'world', id: d.id, ...refOfDoc(d), name: nameOf(d), isWorld: isWorldData(d.data),
    ...(typeof d.data.forClass === 'string' && d.data.forClass !== '' ? { forClass: true } : {})
  }));
  return {
    world: [...world.filter((w) => w.isWorld === true), ...world.filter((w) => w.isWorld !== true)],
    episode: lib.docs('episode').map((d): CatalogItem => ({ kind: 'episode', id: d.id, ...refOfDoc(d), name: nameOf(d), ...coverOf(d.data), ...useOf(storyUse(flows, { id: d.id, flow: str(d.data.flow) })) })),
    worksheet: lib.docs('worksheet').map((d): CatalogItem => ({ kind: 'worksheet', id: d.id, ...refOfDoc(d), name: nameOf(d), ...coverOf(d.data.brief) }))
  };
}

/** Wie der Editor einen Eintrag speichert: mit bleibendem Namen, wenn er einen hat (so geht ein Export ohne Kennungen hinaus). */
export const refFor = (item: CatalogItem): string => (item.ref === undefined ? item.id : `@${item.ref}`);

/** Der Eintrag zu einem Verweis (`@name`, Kennung, auch ein Name ohne „@"); '' bei `world`: die erste Weltkarte (keine Teilwelt). */
export function findItem(catalog: Catalog, kind: BaseWay, ref: string): CatalogItem | undefined {
  const list = catalog[kind];
  if (ref === '') return kind === 'world' ? list.find((w) => w.isWorld === true && w.forClass !== true) : undefined;
  const bare = ref.replace(/^@/, '').toLowerCase();
  return list.find((x) => x.id === ref) ?? list.find((x) => x.ref !== undefined && x.ref.toLowerCase() === bare) ?? list.find((x) => x.id.toLowerCase() === bare);
}

/* == Die Wege, die ein Leser sieht ================================================================================================= */

/** Ein Weg, wie er auf der Seite steht — mit dem Eintrag der Baza. */
export interface Way {
  /** `<art>:<kennung>` — eindeutig im Baustein (eine Sitzung: `session:<ihr Name im Baustein>`). */
  readonly key: string;
  readonly kind: WayKind;
  readonly id: string;
  /** Der Name in der Baza ('' bei einer Sitzung). */
  readonly name: string;
  readonly setting: WaySetting;
  /** 2026-12-14 — das Bild auf der Karte des Weges. */
  readonly cover?: WayCover;
  /** 2026-12-26 (D6) — a story told together with a teacher (shown only in teacher mode, with the sign). */
  readonly withTeacher?: boolean;
}

/** Ein Weg der Einstellungen, der nichts findet: es gibt ihn nicht (mehr) (`gone`) oder die Baza hat keinen dieser Art (`none`). */
export interface MissingWay {
  readonly setting: WaySetting;
  /** Die Stelle in den Einstellungen (ab 0). */
  readonly at: number;
  readonly reason: 'gone' | 'none';
}

export const wayKey = (kind: WayKind, id: string): string => `${kind}:${id}`;

/**
 * Die Wege in der Reihenfolge des Besitzers: „alle dieser Art" aufgefaltet, Doppelte (derselbe Eintrag zweimal) nur das erste Mal,
 * was nichts findet, in `missing` (der Leser sieht es nie).
 */
export function resolveWays(settings: readonly WaySetting[], catalog: Catalog, teaching?: boolean): { readonly ways: readonly Way[]; readonly missing: readonly MissingWay[] } {
  const ways: Way[] = [];
  const missing: MissingWay[] = [];
  const taken = new Set<string>();
  const add = (item: CatalogItem, setting: WaySetting) => {
    const key = wayKey(item.kind, item.id);
    if (taken.has(key)) return;
    /* 2026-12-26 (D6) — a story of the other mode is no way here (and is not missing either). */
    if (teaching !== undefined && item.use !== undefined && !storyFits(item.use, teaching)) return;
    taken.add(key);
    ways.push({ key, kind: item.kind, id: item.id, name: item.name, setting, ...(item.cover === undefined ? {} : { cover: item.cover }), ...(item.use === 'lesson' ? { withTeacher: true } : {}) });
  };
  settings.forEach((setting, at) => {
    if (setting.kind === 'session') {
      const key = wayKey('session', setting.ref);
      if (!taken.has(key)) { taken.add(key); ways.push({ key, kind: 'session', id: setting.ref, name: '', setting }); }
      return;
    }
    if (setting.ref === '*') {
      const { kind } = setting;
      const all = catalog[kind].filter((x) => x.forClass !== true && (kind !== 'world' || x.isWorld === true));
      if (all.length === 0) missing.push({ setting, at, reason: 'none' });
      for (const item of all) add(item, setting);
      return;
    }
    const item = findItem(catalog, setting.kind, setting.ref);
    if (item === undefined) missing.push({ setting, at, reason: setting.ref === '' ? 'none' : 'gone' });
    else add(item, setting);
  });
  return { ways, missing };
}

/* == Der Stand je Weg, die Sterne und der nächste Weg ================================================================================ */

/** Was ein Weg dem Lernenden bisher gab — gerechnet in `wayFacts.ts`. */
export interface WayProgress {
  /** Schon begonnen (eine Stelle, eine Antwort). */
  readonly started: boolean;
  /** Zu Ende: der Odcinek gegangen, der Arkusz gelöst, auf der Karte jeder Turm gekonnt. */
  readonly done: boolean;
  /** Der Ring, 0…1: gegangen / gelöst / auf der Karte der Anteil gekonnter Fragen. */
  readonly share: number;
  /** Wann zuletzt (ms; 0: nie). */
  readonly at: number;
  /** Wie gut die Themen dieses Weges sitzen, 0…1 (`null`: der Weg nennt keine Themen mit Fragen). */
  readonly know: number | null;
}

/**
 * DIE STERNE EINES WEGES (0–3), nur aus dem, was schon da ist: ★ begonnen · ★★ zu Ende (Karte und Sitzung: die Hälfte der Fragen gekonnt) ·
 * ★★★ dazu sitzen seine Themen (≥ 80 % gekonnt; die Karte: jeder Turm gekonnt). Ein Weg ohne Themen mit Fragen: der dritte mit dem zweiten.
 */
export function starsOf(kind: WayKind, p: WayProgress): 0 | 1 | 2 | 3 {
  if (!p.started) return 0;
  if (kind === 'world' || kind === 'session') return p.done ? 3 : p.share >= 0.5 ? 2 : 1;
  if (!p.done) return 1;
  return p.know === null || p.know >= MASTERED ? 3 : 2;
}

/** Ab diesem Anteil gekonnter Fragen „sitzen" die Themen eines Weges (dritter Stern). */
export const MASTERED = 0.8;
/** Ab diesem Anteil ist ein Arkusz „dran": seine Themen sind gut genug bekannt, um sie anzuwenden. */
export const READY = 0.5;

/** Warum der nächste Weg vorgeschlagen wird. */
export type NextWhy = 'continue' | 'start' | 'apply' | 'prepare' | 'review' | 'improve';

/**
 * DER NÄCHSTE WEG — ein Vorschlag, nie ein Zwang:
 * <code>
 *   continue   ein Odcinek oder Arkusz, der begonnen und nicht zu Ende ist (der zuletzt berührte)
 *   start      der erste noch nicht begonnene Weg in der Reihenfolge des Besitzers (ein Arkusz nur, wenn seine Themen sitzen: apply)
 *   apply      eine Sitzung, deren Fragen zur Hälfte sitzen; vorher kommt alles andere, sie zuletzt (sie prüft, was man schon lernte)
 *   prepare    ein Arkusz, dessen Themen noch nicht sitzen, und es gibt eine Karte: erst auf der Karte (der Vorschlag ist die Karte)
 *   review     die Karte, solange nicht jeder Turm gekonnt ist (nach allem anderen)
 *   improve    ein Weg mit weniger als drei Sternen
 * </code>
 * `null`: alles hat drei Sterne.
 */
export function nextWay(ways: readonly { readonly kind: WayKind; readonly progress: WayProgress }[], skip = -1): { readonly index: number; readonly why: NextWhy } | null {
  const idx = ways.map((_, i) => i).filter((i) => i !== skip);
  const open = idx.filter((i) => staysOpen(ways[i]!.kind) && ways[i]!.progress.started && !ways[i]!.progress.done)
    .sort((a, b) => ways[b]!.progress.at - ways[a]!.progress.at);
  if (open.length > 0) return { index: open[0]!, why: 'continue' };
  const world = idx.find((i) => ways[i]!.kind === 'world' && !ways[i]!.progress.done);
  let waiting: number | null = null;
  let later: number | null = null;
  for (const i of idx) {
    const w = ways[i]!;
    if (w.progress.started) continue;
    if (w.kind === 'worksheet') {
      const ready = w.progress.know === null || w.progress.know >= READY;
      if (ready) return { index: i, why: w.progress.know === null ? 'start' : 'apply' };
      if (waiting === null) waiting = i;
      continue;
    }
    if (w.kind === 'session') {
      if ((w.progress.know ?? 0) >= READY) return { index: i, why: 'apply' };
      if (later === null) later = i;
      continue;
    }
    return { index: i, why: 'start' };
  }
  if (waiting !== null) return world !== undefined ? { index: world, why: 'prepare' } : { index: waiting, why: 'start' };
  if (world !== undefined) return { index: world, why: 'review' };
  if (later !== null) return { index: later, why: 'start' };
  const better = idx.find((i) => starsOf(ways[i]!.kind, ways[i]!.progress) < 3);
  return better === undefined ? null : { index: better, why: 'improve' };
}

/* == Beziehungen zwischen den Wegen ================================================================================================= */

/** Was ein Weg berührt: Türme (Einträge, über die gefragt wird) und Gruppen von Fragen. */
export interface WayTopics {
  readonly towers: ReadonlySet<string>;
  readonly groups: ReadonlySet<string>;
}

/** Wie ein Weg zu einem anderen steht: gemeinsame Türme (oder, wo einer keine nennt, gemeinsame Gruppen). */
export interface Relation {
  /** Der andere Weg (Stelle in der Liste). */
  readonly other: number;
  readonly by: 'towers' | 'groups';
  readonly shared: number;
  /** Wie viele Türme die Karte hat — bei einer Beziehung zu oder von einer Karte (sonst 0). */
  readonly total: number;
}

const common = (a: ReadonlySet<string>, b: ReadonlySet<string>): number => { let n = 0; for (const x of a) if (b.has(x)) n += 1; return n; };

/**
 * DIE BEZIEHUNGEN EINES WEGES zu jedem anderen des Bausteins, aus den Daten: die gemeinsamen Türme — der Bezug ist die Karte (ihre Türme,
 * `total`). Nennt einer der beiden keine Türme, die gemeinsamen Gruppen; nennt auch das einer nicht, keine Beziehung (nichts zu sagen).
 */
export function relationsOf(topics: readonly WayTopics[], kinds: readonly WayKind[], i: number): Relation[] {
  const me = topics[i];
  if (me === undefined) return [];
  const out: Relation[] = [];
  topics.forEach((other, j) => {
    if (j === i) return;
    const map = kinds[i] === 'world' ? me : kinds[j] === 'world' ? other : null;
    if (me.towers.size > 0 && other.towers.size > 0) out.push({ other: j, by: 'towers', shared: common(me.towers, other.towers), total: map?.towers.size ?? 0 });
    else if (me.groups.size > 0 && other.groups.size > 0) out.push({ other: j, by: 'groups', shared: common(me.groups, other.groups), total: 0 });
  });
  return out;
}

/* == Was im ganzen Fenster offen ist ================================================================================================ */

/** Der offene Weg: welcher (`key`), ob als Powtórka (ein beendeter Odcinek), und ob er gerade das ganze Fenster hat. */
export interface Active {
  readonly key: string;
  readonly revision?: boolean;
}

/** Wie viele Wege eine Grösse nebeneinander zeigt, bevor sie umbricht (nur für die Wahl der Gestalt). */
export const MANY = 4;
