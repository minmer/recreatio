/**
 * WO DAS WERK STEHT (2026-12-06) — der Zustand jedes Knotens, aktiv oder ruhend, die letzte Arbeit, die Balance je
 * Zweig und Ebene. Alles aus dem Gespeicherten abgeleitet (Stufe, Urteil, Gespräch, Text, Lesemarke, Zeiten);
 * „nicht zufrieden" setzt der Autor (Urteil `again`). Dieselben Zahlen liest die KI über MCP (`workBrief.ts`).
 *
 * CONTRACT (owned by the progress agent): the signatures below are what the UI and the brief use.
 *
 * Zustände, in dieser Reihenfolge entschieden (das Erste, was zutrifft):
 *   remove (Urteil „streichen") · again (Urteil „nicht zufrieden") · discussion (Urteil „überarbeiten" oder offene
 *   Notizen des Autors) · changed (seit der Annahme geändert) · read (gelesen in der jetzigen Fassung) · written (hat
 *   Prosa) · accepted · proposed (beschrieben, ohne Urteil) · notStarted (nichts beschrieben, keine Kinder, kein Text).
 * Ein ausdrückliches Urteil, das Arbeit verlangt, steht also vor dem Text: ein geschriebenes Kapitel, mit dem der
 * Autor nicht zufrieden ist, zählt als „in Arbeit", nicht als „fertig".
 *
 * Aktiv: die letzte Arbeit (Knoten, sein Text, die neueste Notiz) liegt höchstens 14 Tage zurück, oder es gibt offene
 * Notizen, oder die Stufe verlangt Arbeit (Besprechung, nicht zufrieden, geändert). Zeiten: `updatedAt` des Eintrags
 * im Speicher (die Einträge des Browsers tragen es), des Textes und `at` der Notizen.
 *
 * Alles in einem Durchgang über die Knoten (linear — auch Werke mit Tausenden von Knoten).
 */

import { str, wordCount, type EntryData, type LibEntry } from '../../library/libraryKinds';
import { allNodes, levelOf, readReview, readThread, stageOf, type ThreadNote, type WorkLook, type WorkModel, type WorkNode, type Stage } from './workModel';

/** Der Zustand eines Knotens, wie der Autor arbeitet. */
export const NODE_STATES = ['notStarted', 'proposed', 'discussion', 'again', 'accepted', 'changed', 'written', 'read', 'remove'] as const;
export type NodeState = (typeof NODE_STATES)[number];

/** Für die Balance: fertig, in Arbeit, offen. */
export type StateGroup = 'done' | 'working' | 'open';

export interface NodeProgress {
  readonly node: string;
  readonly state: NodeState;
  readonly stage: Stage;
  readonly hasText: boolean;
  readonly words: number;
  /** Gelesen in der jetzigen Fassung des Textes. */
  readonly read: boolean;
  readonly openNotes: number;
  /** Die letzte Arbeit an diesem Knoten (ISO) — am Knoten, seinem Text oder im Gespräch; '' unbekannt. */
  readonly lastAt: string;
  readonly lastWhat: 'node' | 'text' | 'note' | '';
  /** In Arbeit (kürzlich geändert, offene Notizen, Ebene in Besprechung) — sonst ruhend. */
  readonly active: boolean;
}

export interface Balance {
  readonly done: number;
  readonly working: number;
  readonly open: number;
  readonly total: number;
}

export interface WorkProgress {
  readonly nodes: ReadonlyMap<string, NodeProgress>;
  /** Je Knoten die Balance seines ganzen Zweigs (er selbst und alles darunter). */
  readonly branches: ReadonlyMap<string, Balance>;
  readonly levels: readonly { readonly depth: number; readonly name: string; readonly balance: Balance }[];
  readonly whole: { readonly state: NodeState; readonly stage: Stage; readonly balance: Balance; readonly active: boolean; readonly lastAt: string };
  /** Zuletzt bearbeitet, neueste zuerst (höchstens 12). */
  readonly recent: readonly { readonly node: string; readonly at: string; readonly what: 'node' | 'text' | 'note' }[];
  readonly counts: Readonly<Record<NodeState, number>>;
}

export const STATE_GROUP: Readonly<Record<NodeState, StateGroup>> = {
  notStarted: 'open', proposed: 'working', discussion: 'working', again: 'working', accepted: 'done', changed: 'working', written: 'done', read: 'done', remove: 'working'
};

/** Die Fassung eines Textes, wie sie beim Lesen festgehalten wird (`readSig`). */
export function textSig(body: string): string {
  const s = body.replace(/\s+/gu, ' ').trim();
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i += 1) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(36);
}

/** Wie lange etwas als „kürzlich" gilt. */
export const ACTIVE_DAYS = 14;
const RECENT_MAX = 12;

/** Die Zeit der letzten Änderung eines Eintrags — die Einträge des Speichers tragen sie (`updatedAt`). */
const updatedOf = (e: LibEntry | undefined): string => {
  const at = (e as { updatedAt?: unknown } | undefined)?.updatedAt;
  return typeof at === 'string' ? at : '';
};

/** Die neueste Zeit im Gespräch. */
const newestNote = (thread: readonly ThreadNote[]): string => thread.reduce((m, n) => (n.at > m ? n.at : m), '');

/** Offene Notizen des Autors (an die KI) — solange sie stehen, ist der Teil in der Besprechung. */
const openByAuthor = (thread: readonly ThreadNote[]): number => thread.filter((n) => !n.done && n.by === 'author').length;

/** Ist an diesem Teil etwas beschrieben? (Das Ganze nennt mehr Felder als ein Knoten.) */
const DESCRIBE_FIELDS = ['purpose', 'synopsis', 'description', 'audience', 'approach', 'why', 'brings'] as const;
const described = (d: EntryData): boolean => DESCRIBE_FIELDS.some((k) => str(d, k).trim() !== '');

interface StateInput {
  readonly stage: Stage;
  readonly review: string;
  readonly openAuthor: number;
  readonly hasText: boolean;
  readonly read: boolean;
  readonly described: boolean;
  readonly hasChildren: boolean;
}

/** DER ZUSTAND — das Erste, was zutrifft (siehe oben). */
export function stateOf(x: StateInput): NodeState {
  if (x.stage === 'remove') return 'remove';
  if (x.stage === 'again') return 'again';
  if (x.stage === 'discussion' || x.openAuthor > 0) return 'discussion';
  if (x.stage === 'changed') return 'changed';
  if (x.read) return 'read';
  if (x.hasText) return 'written';
  if (x.stage === 'accepted') return 'accepted';
  if (x.review === '' && !x.described && !x.hasChildren) return 'notStarted';
  return 'proposed';
}

const isActiveStage = (s: Stage): boolean => s === 'discussion' || s === 'again' || s === 'changed';

const later = (a: string, b: string): boolean => b !== '' && (a === '' || b > a);

interface Tally { done: number; working: number; open: number; total: number }
const tally = (): Tally => ({ done: 0, working: 0, open: 0, total: 0 });
const addTo = (t: Tally, g: StateGroup, n = 1) => { t[g] += n; t.total += n; };
const addAll = (t: Tally, o: Tally) => { t.done += o.done; t.working += o.working; t.open += o.open; t.total += o.total; };

/** Was ein einzelner Knoten ist — sein Zustand, Text, Zeiten. */
function nodeProgress(node: WorkNode, look: WorkLook, since: string): NodeProgress {
  const entry = node.virtual ? undefined : look.get(node.id);
  const stage: Stage = entry === undefined ? 'proposed' : stageOf(node.review, node.acceptedSig, entry.data);
  const text = node.text === null ? undefined : look.get(node.text);
  const body = text !== undefined && text.kind === 'text' ? str(text.data, 'body') : '';
  const hasText = body.trim() !== '';
  const read = hasText && node.readAt !== '' && node.readSig !== '' && node.readSig === textSig(body);
  const open = node.thread.filter((n) => !n.done).length;
  let lastAt = updatedOf(entry);
  let lastWhat: NodeProgress['lastWhat'] = lastAt === '' ? '' : 'node';
  const textAt = text === undefined ? '' : updatedOf(text);
  if (later(lastAt, textAt)) { lastAt = textAt; lastWhat = 'text'; }
  const noteAt = newestNote(node.thread);
  if (later(lastAt, noteAt)) { lastAt = noteAt; lastWhat = 'note'; }
  const state = stateOf({
    stage, review: node.review, openAuthor: openByAuthor(node.thread), hasText, read,
    described: node.purpose !== '' || node.synopsis !== '' || node.why !== '' || node.brings !== '' || node.marks.length > 0,
    hasChildren: node.children.length > 0
  });
  return {
    node: node.id, state, stage, hasText, words: hasText ? wordCount(body) : 0, read, openNotes: open, lastAt, lastWhat,
    active: (lastAt !== '' && lastAt >= since) || open > 0 || isActiveStage(stage)
  };
}

/**
 * DER STAND DES WERKS. `now`: wofür „kürzlich" gilt (die Prüfungen geben ein festes Datum). Ein Knoten, der auf keinem
 * Weg liegt, zählt trotzdem — die Balance ist die des ganzen Baums.
 */
export function workProgress(model: WorkModel, look: WorkLook, now: Date = new Date()): WorkProgress {
  const since = new Date(now.getTime() - ACTIVE_DAYS * 86_400_000).toISOString();
  const list = allNodes(model);
  const nodes = new Map<string, NodeProgress>();
  const counts = Object.fromEntries(NODE_STATES.map((s) => [s, 0])) as Record<NodeState, number>;
  const levels: Tally[] = [];
  const own = new Map<string, Tally>();
  for (const node of list) {
    const p = nodeProgress(node, look, since);
    nodes.set(node.id, p);
    counts[p.state] += 1;
    const g = STATE_GROUP[p.state];
    const lv = levels[node.depth] ?? (levels[node.depth] = tally());
    addTo(lv, g);
    const b = tally();
    addTo(b, g);
    own.set(node.id, b);
  }
  /* Zweige: rückwärts in Baumreihenfolge — jedes Kind steht hinter seinem Eltern, also ist es fertig gezählt, bevor es zum Eltern kommt. */
  for (let i = list.length - 1; i >= 0; i -= 1) {
    const n = list[i];
    if (n.parent === null) continue;
    const up = own.get(n.parent);
    if (up !== undefined) addAll(up, own.get(n.id)!);
  }
  const all = tally();
  for (const r of model.roots) addAll(all, own.get(r.id) ?? tally());

  /* Das Ganze: dieselben Zustände am Projekt (ohne eigenen Text). */
  const d = model.project.data;
  const review = readReview(d);
  const thread = readThread(d);
  const wholeStage = stageOf(review, str(d, 'acceptedSig'), d);
  const wholeState = stateOf({
    stage: wholeStage, review, openAuthor: openByAuthor(thread), hasText: false, read: false,
    described: described(d) || model.wholeMarks.length > 0, hasChildren: model.roots.length > 0
  });
  let wholeAt = updatedOf(look.get(model.project.id) ?? model.project);
  const wholeNote = newestNote(thread);
  if (later(wholeAt, wholeNote)) wholeAt = wholeNote;

  const recent: { node: string; at: string; what: 'node' | 'text' | 'note' }[] = [];
  let anyActive = false;
  for (const p of nodes.values()) {
    if (p.active) anyActive = true;
    if (later(wholeAt, p.lastAt)) wholeAt = p.lastAt;
    if (p.lastAt !== '' && p.lastWhat !== '') recent.push({ node: p.node, at: p.lastAt, what: p.lastWhat });
  }
  /* Nur die neuesten zwölf: sortieren reicht (n log n), auch bei Tausenden. */
  recent.sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0));
  const wholeActive = anyActive || thread.some((n) => !n.done) || isActiveStage(wholeStage) || (wholeAt !== '' && wholeAt >= since);

  return {
    nodes,
    branches: own,
    levels: levels.map((b, depth) => ({ depth, name: levelOf(model, depth).name, balance: b ?? tally() })).filter((l) => l.balance.total > 0),
    whole: { state: wholeState, stage: wholeStage, balance: all, active: wholeActive, lastAt: wholeAt },
    recent: recent.slice(0, RECENT_MAX),
    counts
  };
}
