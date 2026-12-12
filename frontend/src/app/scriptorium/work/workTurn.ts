/**
 * WER IST DRAN (2026-12-06) — der Satz über dem Durchsicht-Schirm eines Werks: der Autor (entscheiden, lesen) oder die
 * KI (vorschlagen, überarbeiten, beschreiben, schreiben) — und für die KI die fertige Bitte zum Kopieren.
 *
 * Der Weg (WORK.md): die KI schlägt eine Ebene vor → der Autor geht sie Stück für Stück durch und entscheidet → ist
 * alles entschieden, bereitet die KI die nächste Ebene vor → wieder. Ein Bereich (`scope`) ist das Ganze (seine Teile
 * der obersten Ebene) oder ein Knoten (seine Kinder auf dem Weg).
 *
 * Ein Stück WARTET auf den Autor, wenn es beschrieben ist und kein Urteil trägt, seit der Annahme geändert ist, oder
 * zu überarbeiten / „nicht zufrieden" ist und die KI geantwortet hat (die letzte offene Notiz ist von der KI, oder die
 * Beschreibung hat sich seit dem Urteil geändert: beim Urteil steht die Gestalt in `acceptedSig` — ein Import lässt
 * `review` und `acceptedSig` stehen). Ohne Antwort ist die KI dran.
 *
 * Linear in der Zahl der Knoten: ein Gang über den Weg, je Knoten ein Satz von Merkmalen.
 */

import { newId } from '../../core/ids';
import { t as appT } from '../../core/i18n';
import { itemsOf, str, type EntryData, type LibEntry } from '../../library/libraryKinds';
import type { SaveInput } from '../../library/libraryStore';
import {
  describeSig, levelOf, linear, pathOf, patchNode, readReview, readThread,
  type ReviewState, type ThreadNote, type WorkLook, type WorkModel, type WorkNode
} from './workModel';
import { textSig } from './workProgress';

/* -- Der Stand eines Stücks ------------------------------------------------------------------------------- */

/**
 * waiting   beschrieben, wartet auf das Urteil des Autors
 * revise    der Autor will eine Überarbeitung (oder ist nicht zufrieden) — die KI hat noch nicht geantwortet
 * blank     nur ein Titel (oder gar nichts): die KI beschreibt es
 * accepted  angenommen
 * remove    der Autor will es streichen
 */
export type ItemStatus = 'waiting' | 'revise' | 'blank' | 'accepted' | 'remove';

/** Was der Autor entschieden hat (auch „überarbeiten" ist eine Entscheidung — dann ist die KI dran). */
export const isDecided = (s: ItemStatus): boolean => s === 'accepted' || s === 'remove' || s === 'revise';

export interface ScopeItem {
  readonly node: WorkNode;
  readonly number: string;
  readonly status: ItemStatus;
  /** Hat Prosa, und ist sie in dieser Fassung gelesen? */
  readonly hasText: boolean;
  readonly read: boolean;
}

const NODE_DESCRIBE = (n: WorkNode): boolean => n.purpose !== '' || n.synopsis !== '' || n.why !== '' || n.brings !== '' || n.marks.length > 0;
const WHOLE_FIELDS = ['description', 'audience', 'purpose', 'synopsis', 'approach'] as const;

/** Hat die KI auf das Urteil geantwortet? Die letzte offene Notiz ist von ihr, oder die Beschreibung ist seit dem Urteil anders. */
export function answered(thread: readonly ThreadNote[], verdictSig: string, data: EntryData): boolean {
  const open = thread.filter((n) => !n.done);
  const last = open[open.length - 1];
  if (last !== undefined && last.by === 'ai') return true;
  return verdictSig !== '' && verdictSig !== describeSig(data);
}

/** Der Stand eines Urteils mit seiner Beschreibung — für Knoten und das Ganze gleich. */
function statusOf(review: ReviewState, sig: string, data: EntryData, thread: readonly ThreadNote[], described: boolean): ItemStatus {
  if (review === 'remove') return 'remove';
  if (review === 'accepted') return sig !== '' && sig !== describeSig(data) ? 'waiting' : 'accepted';
  if (review === 'revise' || review === 'again') return answered(thread, sig, data) ? 'waiting' : 'revise';
  return described ? 'waiting' : 'blank';
}

export function nodeStatus(node: WorkNode, look: WorkLook): ItemStatus {
  const entry = node.virtual ? undefined : look.get(node.id);
  return statusOf(node.review, node.acceptedSig, entry?.data ?? {}, node.thread, NODE_DESCRIBE(node));
}

export function wholeStatus(model: WorkModel): ItemStatus {
  const d = model.project.data;
  const described = WHOLE_FIELDS.some((k) => str(d, k).trim() !== '') || model.wholeMarks.length > 0;
  return statusOf(readReview(d), str(d, 'acceptedSig'), d, readThread(d), described);
}

function textState(node: WorkNode, look: WorkLook): { hasText: boolean; read: boolean } {
  const text = node.text === null ? undefined : look.get(node.text);
  const body = text !== undefined && text.kind === 'text' ? str(text.data, 'body') : '';
  const hasText = body.trim() !== '';
  return { hasText, read: hasText && node.readSig !== '' && node.readSig === textSig(body) };
}

/** Liegt die Ebene `depth` zuunterst? Ohne erklärte Ebenen ist jedes Blatt eine Einheit. */
export const atLowest = (model: WorkModel, depth: number): boolean => model.levels.length === 0 || depth >= model.levels.length - 1;

/* -- Der Weg, einmal gelesen ------------------------------------------------------------------------------ */

interface Walk {
  readonly number: ReadonlyMap<string, string>;
  readonly pos: ReadonlyMap<string, number>;
  readonly order: readonly WorkNode[];
}

function walkOf(model: WorkModel, pathKey: string): Walk {
  const placed = linear(model, pathOf(model, pathKey));
  return { number: new Map(placed.map((p) => [p.node.id, p.number])), pos: new Map(placed.map((p) => [p.node.id, p.pos])), order: placed.map((p) => p.node) };
}

function itemsIn(model: WorkModel, look: WorkLook, walk: Walk, scope: WorkNode | null): ScopeItem[] {
  const list = scope === null ? model.roots : scope.children;
  return list.filter((n) => walk.pos.has(n.id)).map((node) => ({ node, number: walk.number.get(node.id) ?? '', status: nodeStatus(node, look), ...textState(node, look) }));
}

/** Die Stücke eines Bereichs in Lesereihenfolge — so stehen sie auch in der Durchsicht (2026-12-13: nicht mehr wartende zuerst). */
export function scopeItems(model: WorkModel, look: WorkLook, scopeId: string | null, pathKey: string): ScopeItem[] {
  const walk = walkOf(model, pathKey);
  const scope = scopeId === null ? null : model.nodes.get(scopeId) ?? null;
  return itemsIn(model, look, walk, scope);
}


/* -- Wer dran ist ----------------------------------------------------------------------------------------- */

export type TurnOwner = 'author' | 'ai' | 'none';
export type TurnKind =
  | 'decideWhole' | 'decide' | 'decideSelf' | 'read'
  | 'describeWhole' | 'reviseWhole' | 'propose' | 'revise' | 'proposeBelow' | 'write'
  | 'deeper' | 'done';

export interface Turn {
  readonly owner: TurnOwner;
  readonly kind: TurnKind;
  /** Wie viele (wartend, zu überarbeiten, zu schreiben, ungelesen …). */
  readonly count: number;
  /** Die Stücke des Bereichs und wie viele davon entschieden sind. */
  readonly total: number;
  readonly decided: number;
  /** Der Name der Ebene der Stücke und der darunter (für „die KI bereitet … vor"). */
  readonly levelName: string;
  readonly nextLevelName: string;
  readonly scopeId: string | null;
  readonly scopeTitle: string;
  readonly scopeNumber: string;
  /** Die Stücke, um die es geht (Kennungen), in Lesereihenfolge. */
  readonly items: readonly string[];
  /** Der Satz in der Sprache der Oberfläche. */
  readonly sentence: string;
  /** Die Bitte an die KI ('' wenn der Autor dran ist). */
  readonly request: string;
}

type Tr = (key: string, params?: Record<string, string | number>) => string;

interface Bare {
  readonly owner: TurnOwner;
  readonly kind: TurnKind;
  readonly count: number;
  readonly items: readonly WorkNode[];
}

/** Der Kern: was in einem Bereich ansteht (ohne Sätze). */
function bareTurn(model: WorkModel, look: WorkLook, walk: Walk, scope: WorkNode | null, items: readonly ScopeItem[]): Bare {
  const of = (s: ItemStatus) => items.filter((i) => i.status === s);
  const waiting = of('waiting');
  const revise = of('revise');
  const blank = of('blank');
  const unread = items.filter((i) => i.hasText && !i.read && i.status !== 'remove');
  if (scope === null) {
    const whole = wholeStatus(model);
    if (whole === 'waiting') return { owner: 'author', kind: 'decideWhole', count: 1, items: [] };
    if (waiting.length > 0) return { owner: 'author', kind: 'decide', count: waiting.length, items: waiting.map((i) => i.node) };
    if (whole === 'blank') return { owner: 'ai', kind: 'describeWhole', count: 1, items: [] };
    if (whole === 'revise') return { owner: 'ai', kind: 'reviseWhole', count: 1, items: [] };
  } else if (items.length === 0) {
    const st = nodeStatus(scope, look);
    const tx = textState(scope, look);
    if (st === 'waiting') return { owner: 'author', kind: 'decideSelf', count: 1, items: [scope] };
    if (tx.hasText && !tx.read) return { owner: 'author', kind: 'read', count: 1, items: [scope] };
    if (st === 'revise' || st === 'blank') return { owner: 'ai', kind: st === 'revise' ? 'revise' : 'propose', count: 1, items: [scope] };
    if (st === 'accepted' && !tx.hasText) {
      return atLowest(model, scope.depth) ? { owner: 'ai', kind: 'write', count: 1, items: [scope] } : { owner: 'ai', kind: 'propose', count: 0, items: [] };
    }
    return { owner: 'none', kind: 'done', count: 0, items: [] };
  }
  if (waiting.length > 0) return { owner: 'author', kind: 'decide', count: waiting.length, items: waiting.map((i) => i.node) };
  if (unread.length > 0) return { owner: 'author', kind: 'read', count: unread.length, items: unread.map((i) => i.node) };
  if (revise.length > 0) return { owner: 'ai', kind: 'revise', count: revise.length, items: revise.map((i) => i.node) };
  if (items.length === 0 || blank.length > 0) return { owner: 'ai', kind: 'propose', count: blank.length, items: blank.map((i) => i.node) };
  /* Alles entschieden: darunter planen oder schreiben. */
  const accepted = of('accepted');
  const toWrite = accepted.filter((i) => i.node.children.length === 0 && atLowest(model, i.node.depth) && !i.hasText);
  if (toWrite.length > 0) return { owner: 'ai', kind: 'write', count: toWrite.length, items: toWrite.map((i) => i.node) };
  const toPlan = accepted.filter((i) => !atLowest(model, i.node.depth) && !i.node.children.some((c) => walk.pos.has(c.id)) && !i.hasText);
  if (toPlan.length > 0) return { owner: 'ai', kind: 'proposeBelow', count: toPlan.length, items: toPlan.map((i) => i.node) };
  if (accepted.some((i) => i.node.children.length > 0)) return { owner: 'none', kind: 'deeper', count: 0, items: [] };
  return { owner: 'none', kind: 'done', count: 0, items: [] };
}

const ref = (n: { id: string; key?: string }): string => (n.key === undefined || n.key === '' ? n.id : `@${n.key}`);

function levelLabel(model: WorkModel, depth: number, tr: Tr): string {
  return levelOf(model, depth).name || tr('workReview.levelN', { n: depth + 1 });
}

/**
 * WER IST DRAN in einem Bereich (`scopeId`: ein Knoten, null: das Ganze). `tr`: die Übersetzung (die Oberfläche gibt
 * ihre; ohne: die Sprache der Anwendung).
 */
export function turnOf(model: WorkModel, look: WorkLook, scopeId: string | null, pathKey: string, tr: Tr = appT): Turn {
  const walk = walkOf(model, pathKey);
  return turnIn(model, look, walk, scopeId, tr);
}

function turnIn(model: WorkModel, look: WorkLook, walk: Walk, scopeId: string | null, tr: Tr): Turn {
  const scope = scopeId === null ? null : model.nodes.get(scopeId) ?? null;
  const items = itemsIn(model, look, walk, scope);
  const bare = bareTurn(model, look, walk, scope, items);
  const depth = scope === null ? 0 : items.length === 0 ? scope.depth : scope.depth + 1;
  const levelName = levelLabel(model, depth, tr);
  const nextLevelName = levelLabel(model, bare.kind === 'propose' && scope !== null && items.length === 0 ? scope.depth + 1 : depth + 1, tr);
  const scopeTitle = scope === null ? str(model.project.data, 'title') : scope.title;
  const scopeNumber = scope === null ? '' : walk.number.get(scope.id) ?? '';
  const scopeName = scope === null ? tr('workReview.theWhole') : tr('workReview.scopeName', { number: scopeNumber, title: scope.title || tr('workReview.untitled') }).trim();
  const decided = items.filter((i) => isDecided(i.status)).length;
  const first = bare.items[0];
  const firstName = first === undefined ? '' : `${walk.number.get(first.id) ?? ''} ${first.title || tr('workReview.untitled')}`.trim();
  const params = { scope: scopeName, level: bare.kind === 'propose' && scope !== null && items.length === 0 ? nextLevelName : levelName, next: nextLevelName, count: bare.count, total: items.length, first: firstName };
  const sentence = tr(`workReview.turn.${bare.kind}`, params);
  const request = bare.owner === 'ai' ? requestText(model, walk, scope, bare, params, tr) : '';
  return {
    owner: bare.owner, kind: bare.kind, count: bare.count, total: items.length, decided, levelName, nextLevelName,
    scopeId: scope?.id ?? null, scopeTitle, scopeNumber, items: bare.items.map((n) => n.id), sentence, request
  };
}

/** Die Bitte an die KI — kurz, in der Sprache der Oberfläche, mit allem, was sie zum Finden braucht. */
function requestText(model: WorkModel, walk: Walk, scope: WorkNode | null, bare: Bare, params: Record<string, string | number>, tr: Tr): string {
  const p = model.project;
  const title = str(p.data, 'title') || tr('workReview.untitled');
  const projectRef = p.key === undefined || p.key === '' ? p.id : `${p.id} / @${p.key}`;
  const lines: string[] = [tr('workReview.request.work', { title, project: projectRef })];
  lines.push(scope === null ? tr('workReview.request.scopeWhole') : tr('workReview.request.scopeNode', { number: walk.number.get(scope.id) ?? '', title: scope.title || tr('workReview.untitled'), ref: ref(scope) }));
  lines.push(tr(`workReview.request.job.${bare.kind}`, params));
  const item = (n: WorkNode) => tr(n.review === 'again' ? 'workReview.request.itemAgain' : n.review === 'revise' ? 'workReview.request.itemRevise' : 'workReview.request.item', {
    number: walk.number.get(n.id) ?? '', title: n.title || tr('workReview.untitled'), ref: ref(n)
  });
  if (bare.kind === 'revise' || bare.kind === 'write' || bare.kind === 'proposeBelow') for (const n of bare.items.slice(0, 40)) lines.push(item(n));
  if (bare.items.length > 40) lines.push(tr('workReview.request.more', { count: bare.items.length - 40 }));
  /* Was der Autor streichen will, geht mit. */
  if (bare.kind === 'revise') {
    const gone = (scope === null ? model.roots : scope.children).filter((c) => c.review === 'remove' && walk.pos.has(c.id));
    if (gone.length > 0) { lines.push(tr('workReview.request.remove')); for (const n of gone) lines.push(item(n)); }
  }
  lines.push('');
  lines.push(tr('workReview.request.how1', { target: scope === null ? tr('workReview.request.targetWhole') : tr('workReview.request.targetNode', { ref: scope.id }), project: p.id }));
  lines.push(tr('workReview.request.how2'));
  lines.push(tr('workReview.request.how3'));
  lines.push(tr('workReview.request.how4'));
  return lines.join('\n');
}

/**
 * WO DER AUTOR ZUERST GEBRAUCHT WIRD: der erste Bereich in Lesereihenfolge (das Ganze zuerst), in dem er dran ist;
 * sonst der erste, in dem die KI dran ist; sonst das Ganze (null). Ein Gang: jeder Bereich zählt nur seine Kinder.
 */
export function focusScope(model: WorkModel, look: WorkLook, pathKey: string): string | null {
  const walk = walkOf(model, pathKey);
  /* Ein Teil ohne Kinder ist kein eigener Bereich: planen darunter oder schreiben meldet sein Eltern. */
  const scopes: (WorkNode | null)[] = [null, ...walk.order.filter((n) => n.children.some((c) => walk.pos.has(c.id)))];
  let ai: string | null | undefined;
  for (const s of scopes) {
    const items = itemsIn(model, look, walk, s);
    const bare = bareTurn(model, look, walk, s, items);
    if (bare.owner === 'author') return s?.id ?? null;
    if (bare.owner === 'ai' && ai === undefined) ai = s?.id ?? null;
  }
  return ai ?? null;
}

/* -- Entscheiden (was die Tasten und Knöpfe rufen) --------------------------------------------------------- */

export type Verdict = 'accepted' | 'revise' | 'again' | 'remove' | 'comment';

/** Wie eine Notiz gespeichert steht (`para` beginnt bei 1). */
export const storedNote = (n: ThreadNote): Record<string, unknown> => ({
  id: n.id, by: n.by, text: n.text, at: n.at,
  ...(n.reply === undefined ? {} : { reply: n.reply }),
  ...(n.para === undefined ? {} : { para: n.para + 1 }),
  ...(n.done ? { done: 'yes' } : {})
});

/**
 * WAS EINE ENTSCHEIDUNG SPEICHERT. Dasselbe Urteil noch einmal: zurückgenommen. Annehmen: Urteil + Gestalt
 * (`acceptPatch`) und die offenen Notizen als erledigt. Überarbeiten / nicht zufrieden: das Urteil und die Gestalt in
 * diesem Augenblick (so sieht man, wann die KI geantwortet hat). Kommentar: nur die Notiz. Ein Text kommt als Notiz
 * des Autors ins Gespräch.
 */
export function decidePatch(data: EntryData, verdict: Verdict, note = '', now: string = new Date().toISOString(), id: string = `n${newId().replace(/-/g, '').slice(-8)}`): EntryData {
  const review = readReview(data);
  let thread = readThread(data);
  const patch: EntryData = {};
  const sig = describeSig(data);
  if (verdict !== 'comment') {
    /* 2026-12-13 — jedes Urteil ist eine Prüfung: die Marke „von der KI verbessert, nicht geprüft" fällt weg. */
    if (verdict === review && note.trim() === '') return { review: '', acceptedSig: '', ...CHECKED };
    Object.assign(patch, CHECKED);
    patch.review = verdict;
    patch.acceptedSig = sig;
    if (verdict === 'accepted') {
      const open = thread.some((n) => !n.done);
      if (open) { thread = thread.map((n) => (n.done ? n : { ...n, done: true })); patch.thread = thread.map(storedNote); }
    }
  }
  const body = note.trim();
  if (body !== '') {
    thread = [...thread, { id, by: 'author', text: body, at: now, done: false }];
    patch.thread = thread.map(storedNote);
  }
  return patch;
}

/**
 * 2026-12-13 — EINE OFFENE FRAGE BEANTWORTEN (aus dem Abschnitt „Fragen und Entscheidungen" der Durchsicht): die
 * Antwort geht als Notiz des Autors ins Gespräch (die KI liest sie wie jeden Kommentar), die Frage ist erledigt.
 * Ohne Antwort nur erledigt.
 */
export function answerPatch(data: EntryData, question: string, note: string, now: string = new Date().toISOString(), id?: string): EntryData {
  let hit = false;
  const questions = itemsOf(data, 'questions').map((q) => {
    if (hit || str(q, 'text').trim() !== question.trim() || str(q, 'done') === 'yes') return q;
    hit = true;
    return { ...q, done: 'yes' };
  });
  const patch = note.trim() === '' ? {} : decidePatch(data, 'comment', note, now, id);
  return hit ? { ...patch, questions } : patch;
}

/** 2026-12-13 — „Geprüft": löscht die Marke der KI (`patchNode` entfernt leere Werte). */
export const CHECKED: EntryData = { aiUnchecked: '', aiFields: '' };

/** Setzt oder löscht die Marke „von der KI verbessert, nicht geprüft" von Hand. */
export async function markAi(store: DecideStore, node: Pick<WorkNode, 'id' | 'virtual'>, on: boolean): Promise<boolean> {
  const entry = node.virtual ? undefined : store.get(node.id);
  if (entry === undefined) return false;
  await store.save(patchNode(entry, on ? { aiUnchecked: 'yes' } : CHECKED));
  return true;
}

/** Was ein Speicher dafür braucht (der LibraryStore — oder einer in einer Prüfung). */
export interface DecideStore {
  get(id: string): LibEntry | undefined;
  save(input: SaveInput): Promise<unknown>;
}

/** Entscheidet über einen Knoten und speichert. */
export async function decide(store: DecideStore, node: Pick<WorkNode, 'id' | 'virtual'>, verdict: Verdict, note = ''): Promise<boolean> {
  const entry = store.get(node.id);
  if (entry === undefined || node.virtual) return false;
  await store.save(patchNode(entry, decidePatch(entry.data, verdict, note)));
  return true;
}

/** Zählt die offenen Notizen, für die Zeile einer Karte. */
export const openCount = (data: EntryData): number => itemsOf(data, 'thread').filter((n) => str(n, 'done') !== 'yes').length;
