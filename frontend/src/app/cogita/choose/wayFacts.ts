/**
 * 2026-12-13 — „WYBÓR NAUKI": WAS JEDER WEG IST UND WAS ER DEM LERNENDEN GAB, nur aus dem, was schon gespeichert ist (keine eigene
 * Ablage): die Stellen (`episode:<id>`, `worksheet:<id>`, die Stelle des Ablaufs eines Odcinek) und die Antworten (Kenntnis je Karte,
 * eine Gruppe zählt einmal — `variants.ts`; gebundene Antworten zählen für ihre Gruppe).
 *
 * <code>
 *   world      Türme = die Orte der Weltkarte (`worldInputOf` → `readWorld`, wie die Karte selbst); Ring = Anteil gekonnter Fragen;
 *              ein Turm „gekonnt", wenn sein Anteil gekonnter Fragen die Schwelle der Welt erreicht (`knownShare`, Vorgabe alle)
 *   episode    Türme = genannte Türme + die Türme („about") der Fragen der verlinkten Gruppen (Segmente, Marken, Schritte des Ablaufs);
 *              Ring = gegangen/gehört (wie in der Liste „Odcinki"); offen = Gruppen, die ein Haltepunkt noch fragen will
 *   worksheet  Türme und Gruppen der Aufgaben und Methoden + die der Fragen des Raums (`questionRefsOf`: Inhalt, alte Stufen, Befunde,
 *              Ergebnis); Ring = erledigte Aufgaben (+ das Ergebnis, wenn es eines gibt)
 *   session    (2026-12-21) Türme und Gruppen der Fragen, aus denen sie schöpft (`poolOf`, vom Aufrufer gerechnet); Ring = Anteil gekonnter
 *   Kenntnis   je Weg: Anteil gekonnter Einheiten seiner Gruppen (sonst seiner Türme) — der dritte Stern, „gotowe do zastosowania"
 * </code>
 */

import type { Card } from '../cardBasics';
import { durationIn, episodeFacts, episodeFlowOf, episodesOf, mediaOf, walkModelOf, type EpisodeFacts } from '../episode/episodeLib';
import { bareGroup, groupLookup, heardShare, pending, positionRef, readState, readWalk, timelineOf, walkPending, walkShare } from '../episode/episodeModel';
import { levelOf, type Mark, type Spacing } from '../knowness';
import { EPISODE_POSITION } from '../layers/layers';
import { groupKey } from '../layers/contextAsk';
import { positionFor, type FlowPosition } from '../learn';
import type { CardSet, CogitaLibrary } from '../store';
import { isFlowEpisode } from '../story/storyCore';
import { oneEach, groupMarks } from '../variants';
import { readView } from '../views';
import { WORKSHEET_POSITION, sheetGroups, sheetTowers } from '../worksheet/worksheetModel';
import { DELIVERABLE, questionRefsOf, readWorkspace, tasksOf } from '../workspace/workspace';
import { readWorld } from '../worldmap/wmGraph';
import { placeKindsOf, worldInputOf } from '../worldmap/wmInput';
import { effectiveWorld, ownWorld } from '../worldmap/wmRuns';
import { MASTERED, starsOf, type Way, type WayProgress, type WayTopics } from './chooseModel';

/** Was von einem Lernenden gebraucht wird (`Learner` hat es; Prüfungen reichen ein kleines Objekt). */
export interface LearnerView {
  readonly progress: { readonly positions: ReadonlyMap<string, FlowPosition>; readonly values?: Readonly<Record<string, number>> };
  marks(key: string, fingerprint?: string): readonly Mark[];
  readonly spacing?: Spacing;
}

/** Wie gross ein Weg ist — für „was erwartet mich" im Info-Fenster. */
export interface WaySize {
  /** Karte: Türme; Odcinek/Arkusz: berührte Türme. */
  readonly towers: number;
  /** Fragen (Einheiten: eine Gruppe einmal) — Karte: alle; Odcinek/Arkusz: der berührten Themen. */
  readonly questions: number;
  /** Odcinek auf einem Ablauf: Schritte; sonst Segmente. */
  readonly steps?: number;
  readonly segments?: number;
  /** Odcinek: Dauer in Sekunden, wenn bekannt. */
  readonly seconds?: number;
  /** Odcinek: Fragen unterwegs (Schritte mit Frage, Fragen auf der Zeitleiste). */
  readonly asks?: number;
  readonly checkpoints?: number;
  /** Arkusz. */
  readonly phases?: number;
  readonly tasks?: number;
}

/** Alles über einen Weg für die Seite und das ganze Fenster. */
export interface WayFact {
  readonly way: Way;
  readonly topics: WayTopics;
  readonly progress: WayProgress;
  readonly stars: 0 | 1 | 2 | 3;
  readonly size: WaySize;
  /** Karte: gekonnte Türme. */
  readonly towersKnown?: number;
  /** Odcinek: Gruppen, die ein Haltepunkt noch fragen will. */
  readonly open?: number;
  /** Odcinek: auf einem Ablauf (sonst eine Zeitleiste). */
  readonly flow?: boolean;
  /** Odcinek: was es voraussetzt, was es einführt, ob es unterwegs fragt. */
  readonly story?: EpisodeFacts;
  /** Arkusz: gelöste Aufgaben. */
  readonly tasksDone?: number;
}

const NONE: WayTopics = { towers: new Set(), groups: new Set() };

/** Ein Turm aus einem Verweis (`@name` oder Kennung) — unbekannt: wie er dasteht. */
function entityId(lib: CogitaLibrary, r: string): string {
  const s = r.trim();
  if (s === '') return '';
  if (!s.startsWith('@') && lib.entity(s) !== undefined) return s;
  return lib.byImportRef(s.replace(/^@/, ''), 'entity')?.id ?? s;
}

/** Worüber eine Karte fragt (wie die Karte selbst: Vorlage → ihr Eintrag; Frage → „about" ohne sich selbst). */
const cardTowers = (c: Card): readonly string[] => (c.template !== undefined ? (c.entity === undefined ? [] : [c.entity]) : (c.about ?? []).filter((a) => a !== c.entity && a !== c.question));

/** Die Karten der Baza nach Turm, Gruppe und Eintrag — und das Band jeder Einheit für diesen Lernenden. */
class KnowIndex {
  readonly byTower = new Map<string, Card[]>();
  readonly byGroup = new Map<string, Card[]>();
  readonly byEntity = new Map<string, Card[]>();
  readonly byKey = new Map<string, Card>();
  private readonly levels = new Map<string, boolean>();
  private readonly seen = new Map<string, boolean>();
  private readonly marks: (key: string) => readonly Mark[];
  private readonly spacing: Spacing | undefined;

  constructor(readonly base: readonly Card[], context: readonly Card[], learner: LearnerView | null, private readonly now: number) {
    const push = (m: Map<string, Card[]>, k: string, c: Card) => { const l = m.get(k); if (l === undefined) m.set(k, [c]); else l.push(c); };
    for (const c of base) {
      this.byKey.set(c.key, c);
      for (const t of cardTowers(c)) push(this.byTower, t, c);
      if (c.group !== undefined) push(this.byGroup, c.group, c);
    }
    for (const c of [...base, ...context]) if (c.entity !== undefined) push(this.byEntity, c.entity, c);
    const fp = new Map(base.map((c) => [c.key, c.fingerprint] as const));
    this.marks = learner === null ? () => [] : groupMarks(base, (key) => learner.marks(key, fp.get(key)));
    this.spacing = learner?.spacing;
  }

  /** Sitzt die Einheit dieser Karte (Band „gekonnt")? */
  known(c: Card): boolean {
    const u = c.group ?? c.key;
    let v = this.levels.get(u);
    if (v === undefined) { v = levelOf(this.marks(c.key), this.now, this.spacing) === 'known'; this.levels.set(u, v); }
    return v;
  }

  /** Wurde die Einheit dieser Karte schon gefragt? */
  asked(c: Card): boolean {
    const u = c.group ?? c.key;
    let v = this.seen.get(u);
    if (v === undefined) { v = this.marks(c.key).length > 0; this.seen.set(u, v); }
    return v;
  }

  /** Der Anteil gekonnter Einheiten dieser Karten (`null`: keine). */
  share(cards: readonly Card[]): number | null {
    const units = oneEach(cards);
    if (units.length === 0) return null;
    return units.filter((c) => this.known(c)).length / units.length;
  }

  /** Die Karten zu Türmen und Gruppen (ohne Doppelte). */
  cardsOf(topics: WayTopics, prefer: 'groups' | 'both' = 'both'): Card[] {
    const out = new Map<string, Card>();
    for (const g of topics.groups) for (const c of this.byGroup.get(g) ?? []) out.set(c.key, c);
    if (prefer === 'groups' && out.size > 0) return [...out.values()];
    for (const t of topics.towers) for (const c of this.byTower.get(t) ?? []) out.set(c.key, c);
    return [...out.values()];
  }
}

/** Die Gruppen und Türme einer Liste von Verweisen (`Links`). */
function addLinks(lib: CogitaLibrary, towers: Set<string>, groups: Set<string>, links: { readonly towers: readonly string[]; readonly groups: readonly string[] }): void {
  for (const t of links.towers) { const id = entityId(lib, t); if (id !== '') towers.add(id); }
  for (const g of links.groups) { const b = bareGroup(g).trim(); if (b !== '') groups.add(groupKey(b)); }
}

/** Was eine Gruppe an Türmen mitbringt: worüber ihre Fragen sind. */
function towersOfGroups(index: KnowIndex, towers: Set<string>, groups: ReadonlySet<string>): void {
  for (const g of groups) for (const c of index.byGroup.get(g) ?? []) for (const t of cardTowers(c)) towers.add(t);
}

function worldFact(lib: CogitaLibrary, way: Way, index: KnowIndex, values: Readonly<Record<string, number>> | undefined): WayFact {
  const doc = lib.docs('view').find((d) => d.id === way.id);
  const view = doc === undefined ? null : readView(doc.data);
  const input = worldInputOf(lib, index.base, view === null ? {} : { placeKinds: placeKindsOf(view) });
  const world = readWorld(input);
  const threshold = effectiveWorld(lib.settings().levelsSetup, ownWorld(values)).knownShare;
  const towers = new Set(world.places.keys());
  const groups = new Set<string>();
  const all = new Map<string, Card>();
  let towersKnown = 0;
  let started = false;
  for (const place of world.places.values()) {
    const cards = place.cards.map((k) => index.byKey.get(k)).filter((c): c is Card => c !== undefined);
    for (const c of cards) { all.set(c.key, c); if (c.group !== undefined) groups.add(c.group); if (!started && index.asked(c)) started = true; }
    const s = index.share(cards);
    if (s !== null && s >= threshold - 1e-9) towersKnown += 1;
  }
  const units = oneEach([...all.values()]);
  const share = index.share(units) ?? 0;
  const done = towers.size > 0 && towersKnown === towers.size;
  const progress: WayProgress = { started, done, share: done ? 1 : share, at: 0, know: units.length === 0 ? null : share };
  return { way, topics: { towers, groups }, progress, stars: starsOf('world', progress), size: { towers: towers.size, questions: units.length }, towersKnown };
}

function sessionFact(way: Way, index: KnowIndex, pool: SessionPool | undefined): WayFact {
  const cards = (pool?.cards ?? []).map((c) => index.byKey.get(c.key)).filter((c): c is Card => c !== undefined);
  const towers = new Set(cards.flatMap(cardTowers));
  const groups = new Set(cards.flatMap((c) => (c.group === undefined ? [] : [c.group])));
  const share = index.share(cards) ?? 0;
  const done = cards.length > 0 && share >= MASTERED;
  const progress: WayProgress = { started: cards.some((c) => index.asked(c)), done, share, at: 0, know: cards.length === 0 ? null : share };
  return { way, topics: { towers, groups }, progress, stars: starsOf('session', progress), size: { towers: towers.size, questions: Math.min(pool?.count ?? 0, oneEach(cards).length) } };
}

/** Woraus eine Sitzung schöpft und wie viele Fragen eine Runde hat. */
export interface SessionPool { readonly cards: readonly Card[]; readonly count: number }

/**
 * DIE TATSACHEN JEDES WEGES. `cardSet` null: noch nicht geladen — dann ohne Themen und Kenntnis (die Stellen gelten schon).
 * `sessions`: je Weg „Sitzung" (sein `key`) ihre Fragen — fehlt er, lädt er noch.
 * Eine Karte wird je Baza-Stand einmal gebaut (der Aufrufer merkt sich das Ergebnis).
 */
export function factsOf(lib: CogitaLibrary, ways: readonly Way[], cardSet: Pick<CardSet, 'cards' | 'context'> | null, learner: LearnerView | null, now = Date.now(), sessions: ReadonlyMap<string, SessionPool> = new Map()): WayFact[] {
  const index = new KnowIndex(cardSet?.cards ?? [], cardSet?.context ?? [], learner, now);
  const positions = learner?.progress.positions;
  const needsEpisodes = ways.some((w) => w.kind === 'episode');
  const episodes = needsEpisodes ? new Map(episodesOf(lib).map((e) => [e.id, e] as const)) : new Map();
  const media = needsEpisodes ? mediaOf(lib) : new Map();
  const groupOf = groupLookup([...(cardSet?.context ?? []), ...(cardSet?.cards ?? [])]);

  return ways.map((way): WayFact => {
    if (way.kind === 'world') return worldFact(lib, way, index, learner?.progress.values);
    if (way.kind === 'session') return sessionFact(way, index, sessions.get(way.key));

    if (way.kind === 'episode') {
      const e = episodes.get(way.id);
      if (e === undefined) return { way, topics: NONE, progress: { started: false, done: false, share: 0, at: 0, know: null }, stars: 0, size: { towers: 0, questions: 0 } };
      const towers = new Set<string>();
      const groups = new Set<string>();
      for (const t of [...e.towers, ...(e.introduces ?? [])]) { const id = entityId(lib, t); if (id !== '') towers.add(id); }
      for (const s of e.segments) addLinks(lib, towers, groups, s.links);
      for (const m of e.markers) addLinks(lib, towers, groups, m.links);
      for (const cp of e.checkpoints) for (const g of cp.groups ?? []) { const b = bareGroup(g).trim(); if (b !== '') groups.add(groupKey(b)); }
      for (const q of e.questions) for (const c of index.byEntity.get(entityId(lib, q.question)) ?? []) if (c.group !== undefined) groups.add(c.group);
      const flow = isFlowEpisode(e) ? episodeFlowOf(lib, e) : null;
      const model = flow === null ? null : walkModelOf(lib, e, flow);
      if (model !== null) for (const s of model.steps) addLinks(lib, towers, groups, model.linksOf(s));
      towersOfGroups(index, towers, groups);
      const topics: WayTopics = { towers, groups };
      const pos = positionFor(positions, { id: EPISODE_POSITION(e.id), ...(e.ref === undefined ? {} : { ref: positionRef(e.ref) }) });
      const tl = timelineOf(e, durationIn(media));
      let share: number;
      let done: boolean;
      let open: number;
      if (model !== null && flow !== null) {
        const fpos = positionFor(positions, { id: flow.id, ...(flow.ref === undefined ? {} : { ref: flow.ref }) });
        const w = readWalk(model, pos, fpos);
        share = walkShare(model, w);
        done = w.done;
        open = walkPending(model, w).length;
      } else {
        const s = readState(tl, pos);
        share = heardShare(tl, s);
        done = s.done;
        open = cardSet === null ? 0 : pending(tl, s, groupOf).length;
      }
      const cards = index.cardsOf(topics, 'groups');
      const progress: WayProgress = { started: pos !== undefined, done, share: done ? 1 : share, at: pos?.at ?? 0, know: index.share(cards) };
      return {
        way, topics, progress, stars: starsOf('episode', progress), open, flow: model !== null, story: episodeFacts(lib, e, flow),
        size: {
          towers: towers.size, questions: oneEach(cards).length,
          ...(model !== null && flow !== null ? { steps: flow.graph.nodes.length, asks: model.asking.size } : { segments: e.segments.length, asks: e.questions.length }),
          ...(tl.total !== null && tl.total > 0 && model === null ? { seconds: tl.total } : {}),
          checkpoints: e.checkpoints.length
        }
      };
    }

    const doc = lib.docs('worksheet').find((d) => d.id === way.id);
    if (doc === undefined) return { way, topics: NONE, progress: { started: false, done: false, share: 0, at: 0, know: null }, stars: 0, size: { towers: 0, questions: 0 } };
    /* 2026-12-13 (Arbeitsräume, P7-2) — als Arbeitsraum: Methoden-Türme (`sheetTowers`), alle Fragen des Raums, das Ergebnis im Ring. */
    const sheet = readWorkspace(doc.id, doc.data);
    const towers = new Set<string>();
    const groups = new Set<string>();
    addLinks(lib, towers, groups, { towers: sheetTowers(sheet), groups: sheetGroups(sheet) });
    for (const ref of questionRefsOf(sheet)) {
      if (ref === '') continue;
      for (const c of index.byEntity.get(entityId(lib, ref)) ?? []) {
        if (c.group !== undefined) groups.add(c.group);
        for (const t of cardTowers(c)) towers.add(t);
      }
    }
    towersOfGroups(index, towers, groups);
    const topics: WayTopics = { towers, groups };
    const tasks = tasksOf(sheet).map((k) => k.id);
    const nodes = sheet.deliverable === null ? tasks : [...tasks, DELIVERABLE];
    const pos = positions?.get(WORKSHEET_POSITION(sheet.id));
    const visited = new Set(pos?.visited ?? []);
    const tasksDone = tasks.filter((id) => visited.has(id)).length;
    const nodesDone = nodes.filter((id) => visited.has(id)).length;
    const done = pos?.done === true;
    const cards = index.cardsOf(topics, 'groups');
    const progress: WayProgress = { started: pos !== undefined, done, share: done ? 1 : nodes.length === 0 ? 0 : nodesDone / nodes.length, at: pos?.at ?? 0, know: index.share(cards) };
    return { way, topics, progress, stars: starsOf('worksheet', progress), tasksDone, size: { towers: towers.size, questions: oneEach(cards).length, phases: sheet.phases.length, tasks: tasks.length } };
  });
}

/** Über alle Wege des Bausteins: wie gut ihre Themen zusammen sitzen, wie viele es sind, wie viele Sterne. */
export interface WaysSummary {
  /** Anteil gekonnter Fragen über die Themen aller Wege (`null`: keine Themen mit Fragen). */
  readonly know: number | null;
  readonly towers: number;
  readonly stars: number;
  readonly maxStars: number;
  /** Wege mit drei Sternen. */
  readonly complete: number;
}

export function summaryOf(facts: readonly WayFact[], cardSet: Pick<CardSet, 'cards' | 'context'> | null, learner: LearnerView | null, now = Date.now()): WaysSummary {
  const towers = new Set<string>();
  const groups = new Set<string>();
  for (const f of facts) { for (const t of f.topics.towers) towers.add(t); for (const g of f.topics.groups) groups.add(g); }
  const index = new KnowIndex(cardSet?.cards ?? [], cardSet?.context ?? [], learner, now);
  return {
    know: index.share(index.cardsOf({ towers, groups })),
    towers: towers.size,
    stars: facts.reduce((n, f) => n + f.stars, 0),
    maxStars: facts.length * 3,
    complete: facts.filter((f) => f.stars === 3).length
  };
}
