/**
 * 2026-12-26 — WHAT THE CONTROL ROOM KEEPS (documentation/CANTORIUM.md "Control room"): one sealed entry of kind `review` per track —
 * the marks of the listening pass, the questions with their answers, the locks, the places to sing again —, and what was learned
 * from the singer in their voice profile (`VoiceDoc.learned`).
 *
 * EVERY step of the control room goes through `commitReview`: the track's comp, the edits of its takes (with the editor's own undo
 * history, so Ctrl+Z there stays right), the review and the profile change in ONE write, and the step keeps what was there before.
 * `undoReview` puts exactly that back, across cards, sessions and devices. A comp or an edit list the singer changed elsewhere since
 * is theirs: it stays, and the caller is told. Writes to one track run one after the other. Browser glue around pure parts.
 */

import type { LibraryStore, SaveInput } from '../../library/libraryStore';
import { newId } from '../../core/ids';
import { record, undo } from '../dsp/editList';
import type { EditList } from '../dsp/types';
import { REGIE } from '../dsp/regie/constants';
import type { Learned } from '../dsp/regie/types';
import { mustGet, saveOf, studioIndex, type Doc } from './docs';
import { canonicalJson, encodeHistory, loadHistory } from './history';
import {
  HISTORY, REVIEW, TAKE, TRACK, VOICE,
  type Comp, type ReviewDoc, type ReviewLists, type ReviewStep, type TrackDoc, type VoiceDoc
} from './model';

export const LISTS = ['marks', 'answers', 'locks', 'retakes'] as const;

/** The review of a track; an empty one when there is none yet. */
export function reviewOf(store: LibraryStore, trackId: string): ReviewDoc {
  const index = studioIndex(store);
  return index.reviews.get(trackId)?.doc ?? emptyReview(mustGet(index.tracks, trackId).doc.session, trackId);
}

export const emptyReview = (session: string, track: string): ReviewDoc => ({ v: 1, session, track, marks: {}, answers: {}, locks: {}, retakes: {}, undo: [] });

/** The profile that learns for this track: the track's own, else the studio's one profile of its singer (made on the first answer). */
export function learningVoice(store: LibraryStore, trackId: string): Doc<VoiceDoc> | null {
  const index = studioIndex(store);
  const own = index.tracks.get(trackId)?.doc.voice;
  const named = own === undefined ? undefined : index.voices.get(own);
  return named ?? [...index.voices.values()].filter((v) => v.doc.singer === true).sort((a, b) => (a.entry.createdAt < b.entry.createdAt ? -1 : 1))[0] ?? null;
}

const NOTHING: Learned = { comparisons: [], reactions: [] };
export const learnedOf = (store: LibraryStore, trackId: string): Learned => learningVoice(store, trackId)?.doc.learned ?? NOTHING;

type ListPatch = { readonly [K in keyof ReviewLists]?: { readonly [id: string]: ReviewLists[K][string] | null } };

/** One step: only what is named changes. */
export interface ReviewChange extends ListPatch {
  /** The step's name for the Undo button (a key under `cantoriumRegie.step`). */
  readonly label: string;
  /** What the track plays from now on (written by the control room, so not counted as a choice made by hand elsewhere). */
  readonly comp?: Comp;
  /** New edit lists of takes. */
  readonly edits?: Readonly<Record<string, EditList>>;
  /** Whole takes moved: their new session time (a take matched to the wrong place, or late as a whole). */
  readonly at?: Readonly<Record<string, number>>;
  /** Added to what was learned. */
  readonly learn?: { readonly comparisons?: Learned['comparisons']; readonly reactions?: Learned['reactions'] };
  readonly set?: Partial<Pick<ReviewDoc, 'skipped' | 'pace' | 'heard' | 'known' | 'summary'>>;
  /** Not a step of its own: nothing to undo (the pace, the summary). */
  readonly quiet?: boolean;
}

const same = (a: unknown, b: unknown): boolean => canonicalJson(a ?? null) === canonicalJson(b ?? null);

/** A short print of a value: whether it is still what a step left behind. */
export function printOf(value: unknown): string {
  const s = canonicalJson(value ?? null);
  let a = 0x811c9dc5, b = 0x9e3779b9;
  for (let i = 0; i < s.length; i += 1) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 0x01000193); b = Math.imul(b + c, 0x85ebca6b) ^ (b >>> 13); }
  return `${(a >>> 0).toString(16)}${(b >>> 0).toString(16)}:${s.length}`;
}

function patched<T>(list: Readonly<Record<string, T>>, patch: Readonly<Record<string, T | null>> | undefined): { readonly next: Record<string, T>; readonly was: Record<string, T | null> } {
  const next = { ...list }, was: Record<string, T | null> = {};
  for (const [id, v] of Object.entries(patch ?? {})) {
    if (same(next[id], v)) continue;
    was[id] = next[id] ?? null;
    if (v === null) delete next[id]; else next[id] = v;
  }
  return { next, was };
}

const running = new WeakMap<LibraryStore, Map<string, Promise<unknown>>>();
/** One write to a track's review after the other (marks come while the sound plays on). */
function inTurn<T>(store: LibraryStore, trackId: string, job: () => Promise<T>): Promise<T> {
  let mine = running.get(store);
  if (mine === undefined) { mine = new Map(); running.set(store, mine); }
  const next = (mine.get(trackId) ?? Promise.resolve()).catch(() => undefined).then(job);
  mine.set(trackId, next);
  return next;
}

/** The saves that move a take, or give it new edits with one step in the editor's history (taking a step back: that step undone). */
function takeSaves(store: LibraryStore, takeId: string, edits: EditList | undefined, at: number | undefined, back = false): SaveInput[] {
  const index = studioIndex(store);
  const take = mustGet(index.takes, takeId).doc;
  const moved = at === undefined ? take : { ...take, at };
  if (edits === undefined) return [saveOf(takeId, TAKE, moved)];
  const h = loadHistory(store, takeId);
  const stack = { past: h.past, future: h.future };
  const undone = back ? undo(stack, h.present) : null;
  const history = undone !== null && same(undone.edits, edits) ? undone.history : record(stack, h.present);
  return [
    saveOf(takeId, TAKE, { ...moved, edits }),
    saveOf(index.histories.get(takeId) ?? newId(), HISTORY, encodeHistory(takeId, take.session, edits, history))
  ];
}

const FRESH_VOICE: VoiceDoc = { v: 1, name: '', singer: true, tendencies: [], strengths: { center: 0.7, drift: 0.5, timing: 0.6, leveling: 0.4 }, takes: 0 };

/** ONE STEP OF THE CONTROL ROOM, written at once (see the header). `mend`: entries put right along with it, asked when its turn comes
 *  (another step may have been written meanwhile); what the step itself says about an entry wins. */
export function commitReview(store: LibraryStore, trackId: string, change: ReviewChange, mend?: (now: ReviewDoc) => ListPatch | null): Promise<ReviewDoc> {
  return inTurn(store, trackId, async () => {
    const track = mustGet(studioIndex(store).tracks, trackId).doc;
    const now = reviewOf(store, trackId), mended = mend?.(now) ?? {};
    const saves: SaveInput[] = [];
    const lists: Record<string, unknown> = {}, was: Record<string, unknown> = {};
    for (const k of LISTS) {
      const p = patched(now[k] as Record<string, unknown>, { ...mended[k], ...change[k] } as Record<string, unknown>);
      lists[k] = p.next;
      if (Object.keys(p.was).length > 0) was[k] = p.was;
    }
    let step: ReviewStep = { id: newId(), label: change.label, made: new Date().toISOString(), ...(Object.keys(was).length === 0 ? {} : { lists: was as ReviewStep['lists'] }) };
    let applied = now.applied;
    if (change.comp !== undefined && !same(change.comp, track.comp)) {
      saves.push(saveOf(trackId, TRACK, { ...track, comp: change.comp } satisfies TrackDoc));
      step = { ...step, comp: { was: track.comp ?? null, applied: now.applied ?? null, left: printOf(change.comp) } };
    }
    if (change.comp !== undefined) applied = change.comp.segments;
    const takes: Record<string, { readonly was?: EditList; readonly left?: string; readonly at?: readonly [number, number] }> = {};
    for (const id of new Set([...Object.keys(change.edits ?? {}), ...Object.keys(change.at ?? {})])) {
      const before = mustGet(studioIndex(store).takes, id).doc;
      const edits = change.edits?.[id] !== undefined && !same(before.edits, change.edits[id]) ? change.edits[id] : undefined;
      const at = change.at?.[id] !== undefined && change.at[id] !== before.at ? change.at[id] : undefined;
      if (edits === undefined && at === undefined) continue;
      saves.push(...takeSaves(store, id, edits, at));
      takes[id] = { ...(edits === undefined ? {} : { was: before.edits, left: printOf(edits) }), ...(at === undefined ? {} : { at: [before.at, at] as const }) };
    }
    if (Object.keys(takes).length > 0) step = { ...step, takes };
    const more = change.learn;
    if (more !== undefined && ((more.comparisons?.length ?? 0) > 0 || (more.reactions?.length ?? 0) > 0)) {
      const voice = learningVoice(store, trackId);
      const have = voice?.doc.learned ?? NOTHING;
      const learned: Learned = {
        comparisons: [...have.comparisons, ...(more.comparisons ?? [])].slice(-REGIE.answersKept),
        reactions: [...have.reactions, ...(more.reactions ?? [])].slice(-REGIE.reactionsKept)
      };
      saves.push(saveOf(voice?.id ?? newId(), VOICE, { ...(voice?.doc ?? FRESH_VOICE), learned } satisfies VoiceDoc));
      step = { ...step, learned: [...(more.comparisons ?? []), ...(more.reactions ?? [])].map((x) => x.id) };
    }
    const kept = change.set ?? {};
    if ('skipped' in kept) step = { ...step, skipped: now.skipped ?? [] };
    if ('heard' in kept) step = { ...step, heard: now.heard ?? null };
    if ('known' in kept) step = { ...step, known: now.known ?? null };
    const { applied: _a, ...rest } = now;
    void _a;
    const doc: ReviewDoc = {
      ...rest, ...lists, ...kept, ...(applied === undefined ? {} : { applied }),
      undo: change.quiet === true ? now.undo : [...now.undo, step].slice(-REGIE.undo)
    };
    saves.push(saveOf(studioIndex(store).reviews.get(trackId)?.id ?? newId(), REVIEW, doc));
    await store.saveAll(saves);
    return doc;
  });
}

export interface Undone {
  readonly label: string;
  /** What the singer changed elsewhere since, and therefore stays. */
  readonly kept: readonly ('comp' | 'edits')[];
}

/** TAKE THE LAST STEP BACK, exactly (see the header). Null: nothing to undo. */
export function undoReview(store: LibraryStore, trackId: string): Promise<Undone | null> {
  return inTurn(store, trackId, async () => {
    const track = mustGet(studioIndex(store).tracks, trackId).doc;
    const now = reviewOf(store, trackId);
    const step = now.undo[now.undo.length - 1];
    if (step === undefined) return null;
    const saves: SaveInput[] = [], kept: ('comp' | 'edits')[] = [];
    const next: Record<string, unknown> = { ...now, undo: now.undo.slice(0, -1) };
    for (const k of LISTS) next[k] = patched(now[k] as Record<string, unknown>, step.lists?.[k] as Record<string, unknown> | undefined).next;
    if (step.comp !== undefined) {
      if (printOf(track.comp) === step.comp.left) {
        const { comp: _c, ...rest } = track;
        void _c;
        saves.push(saveOf(trackId, TRACK, step.comp.was === null ? rest : { ...rest, comp: step.comp.was }));
        if (step.comp.applied === null) delete next.applied; else next.applied = step.comp.applied;
      } else kept.push('comp');
    }
    for (const [id, t] of Object.entries(step.takes ?? {})) {
      const take = studioIndex(store).takes.get(id)?.doc;
      if (take === undefined) continue;
      const mine = t.was !== undefined && printOf(take.edits) === t.left;
      const at = t.at !== undefined && take.at === t.at[1] ? t.at[0] : undefined;
      if (mine || at !== undefined) saves.push(...takeSaves(store, id, mine ? t.was : undefined, at, true));
      if (!mine && t.was !== undefined && !kept.includes('edits')) kept.push('edits');
    }
    if (step.learned !== undefined) {
      const voice = learningVoice(store, trackId), gone = new Set(step.learned);
      if (voice?.doc.learned !== undefined) {
        const have = voice.doc.learned;
        saves.push(saveOf(voice.id, VOICE, { ...voice.doc, learned: { comparisons: have.comparisons.filter((x) => !gone.has(x.id)), reactions: have.reactions.filter((x) => !gone.has(x.id)) } }));
      }
    }
    if (step.skipped !== undefined) { if (step.skipped.length === 0) delete next.skipped; else next.skipped = step.skipped; }
    if (step.known !== undefined) { if (step.known === null) delete next.known; else next.known = step.known; }
    if (step.heard !== undefined) { if (step.heard === null) delete next.heard; else next.heard = step.heard; }
    saves.push(saveOf(studioIndex(store).reviews.get(trackId)!.id, REVIEW, next));
    await store.saveAll(saves);
    return { label: step.label, kept };
  });
}

/** FORGET what was learned from the singer (the choices made stay as they are). */
export async function forgetLearned(store: LibraryStore, trackId: string): Promise<void> {
  const voice = learningVoice(store, trackId);
  if (voice === null || voice.doc.learned === undefined) return;
  const { learned: _l, ...rest } = voice.doc;
  void _l;
  await store.save(saveOf(voice.id, VOICE, rest));
}

/** A review without a take: marks on it lose their note, answers, comps and steps that name it go. Pure. */
export function reviewWithoutTake(doc: ReviewDoc, takeId: string): ReviewDoc {
  const keep = <T>(list: Readonly<Record<string, T>>, ok: (x: T) => boolean): Record<string, T> => Object.fromEntries(Object.entries(list).filter(([, x]) => ok(x)));
  const marks = Object.fromEntries(Object.entries(doc.marks).map(([id, m]) => {
    if (m.take !== takeId) return [id, m];
    const { take: _t, note: _n, ...rest } = m;
    void _t; void _n;
    return [id, rest];
  }));
  const applied = doc.applied?.filter((s) => s.take !== takeId);
  const { applied: _a, summary: _s, ...rest } = doc;
  void _a; void _s;
  return {
    ...rest, marks, answers: keep(doc.answers, (a) => a.a.take !== takeId && a.b.take !== takeId),
    ...(applied === undefined || applied.length === 0 ? {} : { applied }),
    ...(doc.known === undefined ? {} : { known: doc.known.filter((id) => id !== takeId) }),
    /* Steps before the deletion would bring the take back into the comp. */
    undo: doc.undo.filter((s) => !JSON.stringify(s).includes(takeId))
  };
}

/** A review with its ids renamed (export and import); what names an unknown take is left out. The undo steps stay behind. Pure. */
export function reviewRenamed(doc: ReviewDoc, session: string, track: string, nameOf: (take: string) => string | undefined): ReviewDoc {
  let clean = doc;
  const used = new Set<string>([
    ...(doc.applied ?? []).map((s) => s.take), ...Object.values(doc.marks).flatMap((m) => (m.take === undefined ? [] : [m.take])),
    ...Object.values(doc.answers).flatMap((a) => [a.a.take, a.b.take])
  ]);
  for (const id of used) if (nameOf(id) === undefined) clean = reviewWithoutTake(clean, id);
  const map = <T>(list: Readonly<Record<string, T>>, f: (x: T) => T): Record<string, T> => Object.fromEntries(Object.entries(list).map(([k, x]) => [k, f(x)]));
  const { summary: _s, applied, known, ...rest } = clean;
  void _s;
  return {
    ...rest, session, track, undo: [],
    marks: map(clean.marks, (m) => (m.take === undefined ? m : { ...m, take: nameOf(m.take)! })),
    answers: map(clean.answers, (a) => ({ ...a, a: { ...a.a, take: nameOf(a.a.take)! }, b: { ...a.b, take: nameOf(a.b.take)! } })),
    ...(known === undefined ? {} : { known: known.map(nameOf).filter((x): x is string => x !== undefined) }),
    ...(applied === undefined ? {} : { applied: applied.map((s) => ({ ...s, take: nameOf(s.take)! })) })
  };
}
