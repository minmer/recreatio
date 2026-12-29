/**
 * 2026-12-26 — THE CONTROL ROOM OF ONE VOICE (documentation/CANTORIUM.md "Control room"): everything the screens of „Reżyserka” read and
 * do, kept outside React. It opens the analyses of all takes, asks the worker for every phrase of every take (`Facts`), and from
 * these, the track's comp and its review makes the VIEW: the map, the open marks, the questions, the places to sing again, the one
 * next step and the minutes left. Every action is one step of `store/review.ts` (one write, one Undo). What the singer decided is
 * handed to every automatic step as locked, and an answer about one phrase leaves all others exactly as they are.
 * 2026-12-27 — Its phrases are the voice's places (`dsp/regie/places.ts`); a card is about one word of a place, and only the piece
 * around it (`dsp/regie/window.ts`) is rendered and heard. A place from another take reaches to the next clean cuts; the choice says how
 * far. A few words sung again are judged and put in by themselves. Browser glue.
 * 2026-12-29 — A piece made as sound is kept (`hear`): asked twice it is made once, it says what it waits for, and the card behind the
 * one on the screen is made ready ahead (`warm`). Its key is only what sounds there, so an answer elsewhere does not throw it away.
 */

import type { LibraryStore } from '../../../library/libraryStore';
import type { Score } from '../../../music/score/score';
import { newId } from '../../../core/ids';
import {
  analysisQueue, audioHere, openAnalysis, patchFrom, recutNear, regieFacts, rematch, subscribeQueue, takeAudio, toneOfTake, trackTargets
} from '../../analysis/client';
import { bordersOf, quartersOf, thresholdsOf } from '../../analysis/inputs';
import { reloadForRender, renderPart } from '../../analysis/renderClient';
import { isEmpty } from '../../dsp/editList';
import { REGIE } from '../../dsp/regie/constants';
import { gentleEdits, scaledNotes, sizeOf, withoutNotes } from '../../dsp/regie/edits';
import { heardBefore, phraseBefore, playedNotes, reactionOf, type Heard } from '../../dsp/regie/marks';
import { differenceOf, fitPreference, strengthOf, weightsOf } from '../../dsp/regie/prefs';
import { fittedTo, withFitted } from '../../dsp/regie/older';
import { toggled, type Border } from '../../dsp/regie/places';
import { moreNatural, nextPair, questionsOf, type OtherCut, type Question } from '../../dsp/regie/questions';
import { remediesFor, type Remedy } from '../../dsp/regie/remedies';
import { reasonOf, retakesOf, type RetakePlace } from '../../dsp/regie/retakes';
import { lockedSpans, minutesLeft, nextStep, pacedWith, placesOf, sectionsOf, type NextStep, type PaceKind, type Place, type Section } from '../../dsp/regie/state';
import { toneDistance } from '../../dsp/regie/tone';
import type { Comparison, Facts, NoteFact, PhraseFact, Preference } from '../../dsp/regie/types';
import { assembled, matched, type TakeSamples } from '../../dsp/regie/versions';
import { joinable, mostApart, pieceOf, sungSpan, wordIndex, wordsIn, type Piece, type Width } from '../../dsp/regie/window';
import { phraseWords, wordsOf, type Word } from '../../dsp/regie/words';
import { mainTake } from '../../dsp/takes';
import { STACK_THRESHOLDS, type EditList, type TargetNote, type Thresholds } from '../../dsp/types';
import { studioIndex } from '../../store/docs';
import { rowTakes, sungAs } from '../../store/sung';
import { isDraft, takeDocOf } from '../../store/drafts';
import type { Chip, CompSegment, ReviewDoc, ReviewMark, ReviewSummary, TakeDoc, TrackDoc } from '../../store/model';
import { commitReview, forgetLearned, learnedOf, reviewOf, undoReview, type ReviewChange, type Undone } from '../../store/review';
import { takeNumbers } from '../record/recordPlan';
import { updateSession } from '../../store/sessions';
import { barBeatAt } from '../session/sessionScore';
import type { Waits } from './roomSound';
import { countInSeconds } from '../../engine/headphoneMix';

export interface OpenMark { readonly id: string; readonly mark: ReviewMark; readonly place: number }

export interface RoomView {
  readonly track: TrackDoc;
  readonly facts: Facts;
  readonly targets: readonly TargetNote[];
  readonly review: ReviewDoc;
  readonly segments: readonly CompSegment[];
  readonly places: readonly Place[];
  readonly sections: readonly Section[];
  readonly marks: readonly OpenMark[];
  readonly questions: readonly Question[];
  readonly retakes: readonly RetakePlace[];
  readonly step: NextStep;
  readonly minutes: number;
  readonly pref: Preference;
  /** Takes that seem to lie in the wrong place: not judged. */
  readonly misplaced: readonly string[];
  readonly numbers: ReadonlyMap<string, number>;
  readonly end: number;
  /** The words of the voice (`dsp/regie/words.ts`), and the notes that sound now, in order. */
  readonly words: readonly Word[];
  readonly sung: readonly NoteFact[];
}

/** Two versions of the voice, and how far the change of the second reaches (session s) when that is more than its place. */
export interface Choice {
  readonly makes: readonly [Make, Make];
  readonly reach: { readonly from: number; readonly to: number } | null;
}

/** Two versions ready to be heard: the same piece, equally loud, from the same session time, a short pause behind it. */
export interface Pair {
  readonly a: Float32Array;
  readonly b: Float32Array;
  readonly sr: number;
  readonly from: number;
  /** Where the sound ends; the pause follows. */
  readonly to: number;
  readonly choice: Choice;
}

export interface Make {
  readonly segments: readonly CompSegment[];
  /** The edits that change with it. */
  readonly edits: Readonly<Record<string, EditList>>;
  /** Heard as sung, without any correction. */
  readonly raw?: boolean;
}

export interface Prepared {
  readonly remedy: Remedy;
  readonly choice: Choice;
}

/** Words of the voice sung again: by position, first and last. */
export type WordRange = readonly [number, number];

const SR = 48000;
/** Pieces kept as sound (a few seconds each). */
const MADE_KEPT = 16;
/** A piece begins and ends softly, s. */
const EDGE_S = 0.012;
/** A take that reaches this far (s) beyond its place is worth saying. */
const REACH_S = 0.8;

export class ControlRoom {
  private readonly listeners = new Set<() => void>();
  private readonly offs: (() => void)[] = [];
  private tick = 0;
  private facts: Facts | null = null;
  private targets: readonly TargetNote[] = [];
  private factsKey = '';
  private cuts: readonly OtherCut[] = [];
  private cutsKey = '';
  private built: { key: string; view: RoomView | null } = { key: '', view: null };
  private choices = new Map<string, Promise<Choice | null>>();
  private made = new Map<string, { readonly pair: Promise<Pair>; waits: Waits; readonly told: Set<(w: Waits) => void> }>();
  private summaryTimer: ReturnType<typeof setTimeout> | null = null;
  private gone = false;
  failed: unknown = null;

  constructor(readonly store: LibraryStore, readonly sessionId: string, readonly trackId: string, readonly timeline: Score, readonly end: number, readonly canWrite: boolean, readonly score: Score | null = null) {
    this.offs.push(store.subscribe(() => this.look()), subscribeQueue(() => { if (this.facts === null) this.emit(); }));
    this.look();
  }

  readonly subscribe = (fn: () => void): (() => void) => { this.listeners.add(fn); return () => { this.listeners.delete(fn); }; };
  readonly version = (): number => this.tick;
  private emit(): void { this.tick += 1; for (const fn of [...this.listeners]) fn(); }

  dispose(): void {
    this.gone = true;
    if (this.summaryTimer !== null) clearTimeout(this.summaryTimer);
    for (const off of this.offs) off();
    this.listeners.clear();
  }

  /* -- what is known ----------------------------------------------------------------------------------------------------------- */

  private track(): TrackDoc | null { return studioIndex(this.store).tracks.get(this.trackId)?.doc ?? null; }
  private takeIds(): string[] { return rowTakes(studioIndex(this.store), this.trackId).map((t) => t.id); }
  takeDoc(id: string): TakeDoc | null { return studioIndex(this.store).takes.get(id)?.doc ?? (isDraft(id) ? takeDocOf(this.store, id) : null); }
  editsOf(id: string): EditList { return this.takeDoc(id)?.edits ?? { v: 1, notes: {}, regions: [] }; }
  private thresholds(): Thresholds {
    const s = studioIndex(this.store).sessions.get(this.sessionId)?.doc;
    return (s === undefined ? undefined : thresholdsOf(s)) ?? STACK_THRESHOLDS;
  }
  pref(): Preference { return fitPreference(learnedOf(this.store, this.trackId).comparisons); }
  reaction(): number { return reactionOf(learnedOf(this.store, this.trackId).reactions); }

  /** How far the analyses are: takes ready of all, and the part of the one that runs. */
  progress(): { readonly done: number; readonly total: number } {
    const ids = this.takeIds(), q = analysisQueue();
    const waiting = ids.filter((id) => q.waiting.includes(id) || q.running?.takeId === id).length;
    const part = q.running !== null && ids.includes(q.running.takeId) ? q.running.fraction : 0;
    return { done: Math.max(0, ids.length - waiting) + part, total: ids.length };
  }

  /** The store changed: other takes, or a take moved, or something learned → ask the worker again; else only a new view. */
  private look(): void {
    const ids = this.takeIds();
    const weights = weightsOf(this.pref());
    const key = JSON.stringify([ids.map((id) => [id, this.takeDoc(id)?.at]), sungAs(this.track() ?? {}), weights, this.thresholds(), studioIndex(this.store).sessions.get(this.sessionId)?.doc.borders ?? []]);
    if (key !== this.factsKey) {
      this.factsKey = key;
      void this.load(key, ids, weights);
    }
    this.emit();
  }

  private async load(key: string, ids: readonly string[], weights: ReturnType<typeof weightsOf>): Promise<void> {
    try {
      const targets = await trackTargets(this.store, this.trackId);
      if (ids.length === 0) { if (key === this.factsKey) { this.targets = targets; this.facts = { phrases: [], takes: [], plan: { segments: [], base: null, choices: [] } }; this.failed = null; } this.emit(); return; }
      await Promise.all(ids.map((id) => openAnalysis(this.store, id)));
      const facts = await regieFacts(this.store, this.trackId, ids, { weights });
      if (key !== this.factsKey || this.gone) return;
      this.targets = targets;
      /* A take in the wrong place is not judged (unless there is no other). */
      const ok = new Set(facts.takes.filter((t) => t.match.ok).map((t) => t.id));
      this.facts = ok.size === 0 || ok.size === facts.takes.length ? facts : { ...facts, phrases: facts.phrases.map((p) => ({ ...p, takes: p.takes.filter((t) => ok.has(t.take)) })) };
      this.failed = null;
    } catch (e) {
      if (key !== this.factsKey || this.gone) return;
      this.failed = e;
    }
    this.emit();
  }

  again(): void { this.factsKey = ''; this.failed = null; this.look(); }

  /** What plays: the comp, or the one take that plays without one. */
  private segmentsNow(track: TrackDoc): readonly CompSegment[] {
    const ids = this.takeIds(), comp = (track.comp?.segments ?? []).filter((s) => ids.includes(s.take));
    if (comp.length > 0) return comp.length === track.comp!.segments.length ? track.comp!.segments : comp;
    const id = track.active !== undefined && ids.includes(track.active) ? track.active : ids[ids.length - 1];
    const t = id === undefined ? null : this.takeDoc(id);
    return t === null || id === undefined ? [] : [{ take: id, from: t.at, to: t.at + t.samples / Math.max(1, t.sampleRate), fadeMs: 10 }];
  }

  /** The review, with entries from before the lines at their own line (`dsp/regie/older.ts`): only read so, written by the next step. */
  private reviewNow(facts: Facts | null): ReviewDoc {
    const review = reviewOf(this.store, this.trackId);
    return facts === null ? review : withFitted(review, fittedTo(facts, review));
  }

  /** The view (made again only when something it is made of changed); null while the analyses are opened. */
  view(): RoomView | null {
    const track = this.track(), facts = this.facts;
    if (track === null || facts === null) return null;
    const key = `${this.store.revision}:${this.factsKey}:${this.cutsKey}:${facts.takes.length}`;
    if (this.built.key === key && this.built.view !== null && this.built.view.facts === facts) return this.built.view;
    const review = this.reviewNow(facts), segments = this.segmentsNow(track), pref = this.pref();
    const ids = this.takeIds();
    const isBuilt = (review.applied !== undefined || (track.comp !== undefined && track.comp.auto !== true)) && (review.known === undefined ? review.applied === undefined : ids.every((id) => review.known!.includes(id)));
    const base = { facts, comp: track.comp, segments, review };
    const first = placesOf(base);
    const questions = !isBuilt || !this.canWrite ? [] : questionsOf({ facts, places: first, review, pref, role: track.role, thresholds: this.thresholds(), editsOf: (t) => this.editsOf(t), cuts: this.cuts });
    const places = placesOf({ ...base, asked: new Set(questions.map((q) => q.index)) });
    const marks = Object.entries(review.marks).filter(([, m]) => m.kind === 'wrong' && m.state === 'open').map(([id, mark]) => ({ id, mark, place: this.placeAt(places, mark.from, mark.to) })).sort((a, b) => a.mark.at - b.mark.at);
    const retakes = retakesOf(facts, places, review, this.targets);
    const sung = playedNotes(facts, segments).map((n) => n.note);
    /* Free singing has no written words: every sung note stands for itself. */
    const words = this.targets.length > 0 ? wordsOf(this.targets) : sung.map((n) => ({ text: '', notes: [], from: n.start, to: n.end, midi: NaN }));
    const heard = review.heard !== undefined;
    const listenS = heard ? 0 : segments.reduce((s, x) => s + x.to - x.from, 0);
    const view: RoomView = {
      track, facts, targets: this.targets, review, segments, places, pref, words, sung,
      sections: sectionsOf(places, this.barAt(places[0]?.from ?? 0)), marks, questions, retakes,
      step: nextStep({ places, built: isBuilt, marks: marks.length, questions: questions.length, retakes: retakes.length, heard }),
      minutes: minutesLeft(review, { listenS, marks: marks.length, questions: Math.min(REGIE.sitting, questions.length), retakes: retakes.length }),
      misplaced: facts.takes.filter((t) => !t.match.ok).map((t) => t.id),
      numbers: takeNumbers(studioIndex(this.store).takesOf.get(this.trackId) ?? []), end: this.end
    };
    this.built = { key, view };
    this.lookAtCuts(view, isBuilt);
    this.keepSummary(view);
    return view;
  }

  private placeAt(places: readonly Place[], from: number, to: number): number {
    const mid = (from + to) / 2;
    const i = places.findIndex((p) => mid >= p.from - 0.01 && mid <= p.to + 0.01);
    return i >= 0 ? i : places.reduce((best, p, k) => (Math.abs((p.from + p.to) / 2 - mid) < Math.abs((places[best]!.from + places[best]!.to) / 2 - mid) ? k : best), 0);
  }

  barAt(t: number): number { return Math.max(0.5, countInSeconds(this.timeline, Math.max(0, t), 1)); }
  bar(t: number): string { return barBeatAt(this.timeline, Math.max(0, t) + 0.02).bar; }
  words(index: number): string { const p = this.facts?.phrases[index]; return p === undefined ? '' : phraseWords(this.targets, p.targets); }

  /** Cuts that may be heard, with another clean place for each (looked for once per comp). */
  private lookAtCuts(view: RoomView, built: boolean): void {
    const key = JSON.stringify(view.segments);
    if (key === this.cutsKey || !built || !this.canWrite) return;
    this.cutsKey = key;
    this.cuts = [];
    const borders = view.segments.slice(1).filter((s, i) => view.segments[i]!.take !== s.take).map((s) => s.from).slice(0, 24);
    void (async () => {
      const found: OtherCut[] = [];
      for (const at of borders) {
        const r = await recutNear(this.store, view.segments, at, at - 1.2, at + 1.2).catch(() => null);
        if (r !== null && r.was >= REGIE.cutPlace.noisy + 1 && r.cost <= r.was && Math.abs(r.to - at) > 0.03) found.push({ at, to: r.to, cost: r.cost });
      }
      if (this.gone || this.cutsKey !== key || found.length === 0) return;
      this.cuts = found;
      this.built = { key: '', view: null };
      this.emit();
    })();
  }

  /* -- versions as sound -------------------------------------------------------------------------------------------------------- */

  /** The samples of a take between two session times as this version has it: corrected there, or as sung. */
  private async samples(take: string, make: Make, from: number, to: number, told: (w: Waits) => void): Promise<TakeSamples | null> {
    const doc = this.takeDoc(take);
    if (doc === null) return null;
    const edits = make.edits[take] ?? doc.edits;
    if (!audioHere(this.store, take)) told('take');
    const a = await takeAudio(this.store, take);
    if (make.raw === true || isEmpty(edits)) return { audio: a.audio, sr: a.sr, at: doc.at };
    told('render');
    const f = await renderPart(this.store, take, edits, from - doc.at - 0.2, to - doc.at + 0.2);
    return { audio: f.audio, sr: f.sr, at: doc.at + f.at };
  }

  private async sound(make: Make, from: number, to: number, told: (w: Waits) => void): Promise<Float32Array> {
    const held = new Map<string, TakeSamples | null>();
    for (const s of make.segments) if (s.to > from - 0.1 && s.from < to + 0.1 && !held.has(s.take)) held.set(s.take, await this.samples(s.take, make, from, to, told));
    return assembled(make.segments, (id) => held.get(id) ?? null, from, to, SR);
  }

  /** What plays now, as a choice of its own (heard while a remedy is prepared). */
  asItIs(view: RoomView): Choice { const now: Make = { segments: view.segments, edits: {} }; return { makes: [now, now], reach: null }; }

  /** What makes a version sound as it does between two times, and nothing else. */
  private soundKey(make: Make, from: number, to: number): unknown {
    return make.segments.filter((s) => s.to > from - 0.1 && s.from < to + 0.1).map((s) => {
      const doc = this.takeDoc(s.take);
      return [s.take, doc?.at, Math.max(s.from, from - 0.1), Math.min(s.to, to + 0.1), s.fadeMs, make.raw === true ? null : make.edits[s.take] ?? doc?.edits];
    });
  }

  /** THE PIECE OF A CHOICE AS SOUND: both versions, only between these two times, equally loud, with the pause of a loop behind them. Made once;
   *  `told` hears what it is waiting for. */
  hear(choice: Choice, piece: Piece, told?: (w: Waits) => void): Promise<Pair> {
    const [x, y] = choice.makes, { from, to } = piece;
    const key = JSON.stringify([from, to, this.soundKey(x, from, to), x === y ? 0 : this.soundKey(y, from, to)]);
    let m = this.made.get(key);
    if (m === undefined) {
      const listeners = new Set<(w: Waits) => void>();
      const say = (w: Waits): void => { const mine = this.made.get(key); if (mine !== undefined && mine.told === listeners) mine.waits = w; for (const fn of listeners) fn(w); };
      const pair = Promise.resolve().then(() => this.makePair(choice, piece, say)).finally(() => listeners.clear());
      m = { pair, waits: 'take', told: listeners };
      this.made.set(key, m);
      /* What failed is tried again the next time. */
      pair.catch(() => { if (this.made.get(key)?.pair === pair) this.made.delete(key); });
      while (this.made.size > MADE_KEPT) this.made.delete(this.made.keys().next().value!);
    } else { this.made.delete(key); this.made.set(key, m); }
    if (told !== undefined) { m.told.add(told); told(m.waits); }
    return m.pair.then((p) => (p.choice === choice ? p : { ...p, choice }));
  }

  private async makePair(choice: Choice, piece: Piece, told: (w: Waits) => void): Promise<Pair> {
    const [x, y] = choice.makes, { from, to } = piece;
    const one = await this.sound(x, from, to, told), v = x === y ? { a: one, b: one } : matched(one, await this.sound(y, from, to, told), SR);
    const n = Math.round(EDGE_S * SR), pause = Math.round(REGIE.loopPauseS * SR);
    const shaped = (s: Float32Array): Float32Array => {
      const out = new Float32Array(s.length + pause);
      out.set(s);
      for (let i = 0; i < Math.min(n, s.length >> 1); i += 1) { const g = (i + 0.5) / n; out[i]! *= g; out[s.length - 1 - i]! *= g; }
      return out;
    };
    const a = shaped(v.a);
    return { a, b: v.a === v.b ? a : shaped(v.b), sr: SR, from, to, choice };
  }

  /** A mark as it sounds now, and with this choice. */
  hearMark(m: OpenMark, width: Width, choice: Choice, told?: (w: Waits) => void): Promise<Pair> { return this.hear(choice, this.piece(this.wordOfMark(m), width, choice.makes[1].segments), told); }

  /** The card that comes next, made ready while somebody listens to this one. What does not work here is said when it is on the screen. */
  async warm(m: OpenMark, width: Width): Promise<void> {
    try {
      const view = this.view();
      if (view === null || this.gone) return;
      await this.hearMark(m, width, this.asItIs(view));
      for (const r of this.remedies(m)) {
        if (this.gone || r.kind === 'again') return;
        const p = await this.prepare(m, r).catch(() => null);
        if (p !== null) { await this.hearMark(m, width, p.choice); return; }
      }
    } catch { /* later */ }
  }

  /** The piece around word `focus`, in what plays now, and wide enough for the other version's own consonants. */
  piece(focus: number, width: Width, other?: readonly CompSegment[]): Piece {
    const view = this.view()!, word = view.words[focus]!, place = view.places[this.placeAt(view.places, word.from, word.to)] ?? { from: word.from, to: word.to };
    const p = pieceOf(view.words, view.sung, focus, width, place);
    if (other === undefined || other === view.segments) return p;
    const [from, to] = sungSpan(view.words, playedNotes(view.facts, other).map((n) => n.note), p.first, p.last);
    return { ...p, from: Math.max(p.from - 0.12, Math.min(p.from, from)), to: Math.min(p.to + 0.12, Math.max(p.to, to)) };
  }

  /** The word a mark, a question or a place to sing again is about. */
  wordOf(note: number | null | undefined, at: number): number { return wordIndex(this.view()!.words, note, at); }
  wordOfMark(m: OpenMark): number { const a = this.about(m); return this.wordOf(a.note?.target, a.note === null ? m.mark.at - this.reaction() : (a.note.start + a.note.end) / 2); }
  wordOfQuestion(q: Question): number {
    const view = this.view()!, takes = view.facts.phrases[q.index]?.takes ?? [], of = (t: string): readonly NoteFact[] => takes.find((x) => x.take === t)?.notes ?? [];
    if (q.kind === 'cut') return this.wordOf(null, ((q.a.cut ?? q.from) + (q.b.cut ?? q.from)) / 2);
    const edits = q.kind === 'take' ? null : this.fullEdits(view, q.index).edits;
    const note = edits === null ? mostApart(of(q.a.take), of(q.b.take))
      : [...of(q.a.take)].sort((a, b) => Math.abs(edits.notes[b.id]?.centerOffsetCents ?? 0) + 10 * Math.abs(edits.notes[b.id]?.gainDb ?? 0) - Math.abs(edits.notes[a.id]?.centerOffsetCents ?? 0) - 10 * Math.abs(edits.notes[a.id]?.gainDb ?? 0))[0] ?? null;
    return this.wordOf(note?.target, note === null ? (q.from + q.to) / 2 : (note.start + note.end) / 2);
  }

  /** Where the takes around a place may be changed for it: up to what the singer decided. */
  private limits(view: RoomView, index: number): [number, number] {
    const kept = lockedSpans(view.facts, view.places.map((x) => (x.index === index ? { ...x, take: null } : x)), view.segments), p = view.places[index]!;
    return [Math.max(-Infinity, ...kept.filter((k) => k.to <= p.from + 0.3).map((k) => k.to)), Math.min(Infinity, ...kept.filter((k) => k.from >= p.to - 0.3).map((k) => k.from))];
  }

  /** The voice with one place sung by another take, from clean cut to clean cut; a note that take has not stays with the one that had it. */
  private async withTake(view: RoomView, index: number, take: string): Promise<{ readonly segments: readonly CompSegment[]; readonly reach: Choice['reach'] } | null> {
    const p = view.places[index]!;
    if (p.take === take) return { segments: view.segments, reach: null };
    const [lo, hi] = this.limits(view, index), r = await patchFrom(this.store, view.segments, take, p.from, p.to, lo, hi);
    if (r === null) return null;
    let segments = r.segments;
    for (const n of view.facts.phrases[index]!.takes.find((t) => t.take === take)?.missing ?? []) {
      const mine = p.fact?.notes.find((x) => x.target === n);
      if (mine === undefined || p.take === null) continue;
      segments = (await patchFrom(this.store, segments, p.take, mine.pre, mine.end, p.from - 0.4, p.to + 0.4))?.segments ?? segments;
    }
    return { segments, reach: r.from < p.from - REACH_S || r.to > p.to + REACH_S ? { from: r.from, to: r.to } : null };
  }

  /** The full correction of a phrase: what is on it, or the gentle one. */
  private fullEdits(view: RoomView, index: number): { readonly take: string; readonly ids: readonly string[]; readonly edits: EditList } {
    const p = view.places[index]!, take = p.take!, ids = p.fact?.notes.map((n) => n.id) ?? [], now = this.editsOf(take);
    return { take, ids, edits: sizeOf(now, ids) > 0 ? now : gentleEdits(now, p.fact?.notes ?? [], 1, this.thresholds()).edits };
  }

  /** The two versions of a question around its word, prepared once (the next question is prepared while this one is answered). */
  versions(q: Question, width: Width, told?: (w: Waits) => void): Promise<Pair | null> {
    const key = `${this.factsKey}|${JSON.stringify(this.view()?.segments)}|${q.id}`;
    let p = this.choices.get(key);
    if (p === undefined) {
      p = this.makeVersions(q);
      p.catch(() => this.choices.delete(key));
      this.choices.set(key, p);
      while (this.choices.size > 4) this.choices.delete(this.choices.keys().next().value!);
    }
    return p.then((c) => {
      if (c === null || this.gone) return null;
      return this.hear(c, this.piece(this.wordOfQuestion(q), width, c.makes[1].segments), told);
    });
  }

  private async makeVersions(q: Question): Promise<Choice | null> {
    const view = this.view(), place = view?.places[q.index];
    if (view === null || place === undefined) return null;
    if (q.kind === 'take') {
      const a = await this.withTake(view, q.index, q.a.take), b = await this.withTake(view, q.index, q.b.take);
      return a === null || b === null ? null : { makes: [{ segments: a.segments, edits: {}, raw: true }, { segments: b.segments, edits: {}, raw: true }], reach: b.reach ?? a.reach };
    }
    if (q.kind === 'cut') {
      const r = await recutNear(this.store, view.segments, q.a.cut!, q.a.cut! - 1.2, q.a.cut! + 1.2);
      return r === null ? null : { makes: [{ segments: view.segments, edits: {} }, { segments: r.segments, edits: {} }], reach: null };
    }
    const full = this.fullEdits(view, q.index);
    const at = (s: number): EditList => (s === 0 ? withoutNotes(full.edits, full.ids) : s === 1 ? full.edits : scaledNotes(full.edits, full.ids, s));
    return { makes: [{ segments: view.segments, edits: { [full.take]: at(q.a.strength ?? 0) } }, { segments: view.segments, edits: { [full.take]: at(q.b.strength ?? 0) } }], reach: null };
  }

  /* -- places ------------------------------------------------------------------------------------------------------------------- */

  borders(): readonly Border[] {
    const s = studioIndex(this.store).sessions.get(this.sessionId)?.doc;
    return s === undefined ? [] : bordersOf(s, this.score);
  }

  /** A tap between two words: a border there, or none (for every voice of the session). `word`: the word a place would begin with. */
  async toggleBorder(word: number): Promise<void> {
    const view = this.view(), s = studioIndex(this.store).sessions.get(this.sessionId)?.doc, w = view?.words[word];
    if (view === null || s === undefined || w === undefined || !this.canWrite) return;
    const there = view.places.some((p, i) => i > 0 && wordsIn(view.words, p.from, p.to)[0] === word);
    const borders = toggled(this.borders(), w.from, !there).map((b) => ({ at: quartersOf(s, this.score, b.at), on: b.on }));
    await updateSession(this.store, this.sessionId, { borders });
  }

  /* -- steps -------------------------------------------------------------------------------------------------------------------- */

  /** One step. Entries from before the lines are put right in the same write, so locks and marks stay together, and Undo takes both back. */
  private commit(change: ReviewChange): Promise<ReviewDoc> {
    const facts = this.facts;
    return commitReview(this.store, this.trackId, change, facts === null || change.quiet === true ? undefined : (now) => fittedTo(facts, now));
  }

  private paced(kind: PaceKind, seconds: number): ReviewChange['set'] {
    return { pace: pacedWith(reviewOf(this.store, this.trackId), kind, seconds) };
  }

  /** PUT THE BEST VERSION TOGETHER: the base take, patched where another is clearly better; what was decided stays; small corrections. */
  async build(): Promise<void> {
    const view = this.view();
    if (view === null || view.facts.phrases.length === 0 && view.segments.length === 0) return;
    const ids = this.takeIds();
    const locked = lockedSpans(view.facts, view.places, view.segments);
    const f = await regieFacts(this.store, this.trackId, ids, { weights: weightsOf(view.pref), locked });
    const segments = f.plan.segments, strength = strengthOf(view.pref), th = this.thresholds();
    const edits: Record<string, EditList> = {};
    for (const p of view.places) {
      if (p.lock !== null || p.byHand) continue;
      const phrase = view.facts.phrases[p.index]!, take = mainTake(segments, p.from, p.to), fact = phrase.takes.find((x) => x.take === take);
      if (take === null || fact === undefined || fact.value <= fact.score) continue;
      const was = edits[take] ?? this.editsOf(take), g = gentleEdits(was, fact.notes, strength, th);
      if (g.notes > 0) edits[take] = g.edits;
    }
    await this.commit({ label: 'build', comp: { segments, auto: true }, edits, set: { known: ids } });
  }

  /** A press of the listening pass, `at`: the session time heard. */
  async press(at: number, kind: 'wrong' | 'beautiful'): Promise<string | null> {
    const view = this.view();
    if (view === null || view.places.length === 0) return null;
    const heard = heardBefore(view.facts, view.segments, (t) => this.editsOf(t), at, this.reaction())[0];
    const index = heard?.phrase ?? phraseBefore(view.facts, at), place = view.places[index]!;
    const id = newId(), made = new Date().toISOString();
    const mark: ReviewMark = {
      kind, at, made, from: place.from, to: place.to, state: kind === 'wrong' ? 'open' : 'left',
      ...(kind === 'beautiful' || heard === undefined ? (place.take === null ? {} : { take: place.take }) : { take: heard.take, note: heard.note.id })
    };
    await this.commit({
      label: kind === 'wrong' ? 'mark' : 'keep', marks: { [id]: mark },
      ...(kind === 'beautiful' ? { locks: { [newId()]: { from: place.from, to: place.to, by: 'kept', made } } } : {})
    });
    return id;
  }

  /** The voice was heard to its end. */
  heardThrough(): Promise<ReviewDoc> { return this.commit({ label: 'listen', set: { heard: new Date().toISOString() }, quiet: true }); }

  /** What a mark is about now: its place, its note, and what the Cantorium itself did there. */
  about(m: OpenMark): { readonly place: Place; readonly fact: PhraseFact | null; readonly note: NoteFact | null; readonly heard: Heard | null } {
    const view = this.view()!, place = view.places[m.place]!;
    const takes = view.facts.phrases[place.index]!.takes, fact = takes.find((t) => t.take === (m.mark.take ?? place.take)) ?? place.fact;
    const note = fact?.notes.find((n) => n.id === m.mark.note) ?? null;
    const heard = heardBefore(view.facts, view.segments, (t) => this.editsOf(t), m.mark.at, this.reaction()).find((h) => h.note === note) ?? null;
    return { place, fact, note, heard };
  }

  remedies(m: OpenMark): Remedy[] {
    const view = this.view()!, a = this.about(m);
    if (a.place.take === null) return [{ kind: 'again' }];
    return remediesFor({
      takes: view.facts.phrases[a.place.index]!.takes, take: a.place.take, note: a.note !== null && a.fact?.take === a.place.take ? a.note : null,
      chips: m.mark.chips ?? [], cut: a.heard?.cut ?? null, edits: this.editsOf(a.place.take), strength: strengthOf(view.pref), thresholds: this.thresholds()
    });
  }

  /** A remedy made ready against what plays now; null: it cannot be done cleanly here. */
  async prepare(m: OpenMark, r: Remedy): Promise<Prepared | null> {
    const view = this.view(), place = view?.places[m.place];
    if (view === null || place === undefined || r.kind === 'again') return null;
    const now: Make = { segments: view.segments, edits: {} };
    let next: Make | null = null, reach: Choice['reach'] = null;
    if (r.kind === 'original' || r.kind === 'gentle') next = { segments: view.segments, edits: { [r.take]: r.edits } };
    else if (r.kind === 'take') { const t = await this.withTake(view, place.index, r.take); if (t !== null) { next = { segments: t.segments, edits: {} }; reach = t.reach; } }
    else if (r.kind === 'recut') { const c = await recutNear(this.store, view.segments, r.at, place.from - 0.6, place.to + 0.6); if (c !== null) next = { segments: c.segments, edits: {} }; }
    else { const s = await patchFrom(this.store, view.segments, r.take, r.from, r.to, place.from - 0.4, place.to + 0.4); if (s !== null) next = { segments: s.segments, edits: {} }; }
    if (next === null || (next.segments === now.segments && Object.keys(next.edits).length === 0)) return null;
    return { remedy: r, choice: { makes: [now, next], reach } };
  }

  /** The reaction time a confirmed mark shows. */
  private reactionFrom(m: OpenMark): { readonly id: string; readonly s: number }[] {
    const h = this.about(m).heard;
    return h === null ? [] : [{ id: newId(), s: Math.round((m.mark.at - h.at) * 1000) / 1000 }];
  }

  /** The remedy is taken: it is what plays now, and stays. */
  async takeRemedy(m: OpenMark, p: Prepared, seconds: number): Promise<void> {
    const view = this.view()!, place = view.places[m.place]!, made = new Date().toISOString(), make = p.choice.makes[1], r = p.remedy;
    const mine = place.fact, other = r.kind === 'take' ? view.facts.phrases[place.index]!.takes.find((t) => t.take === r.take) : undefined;
    const comparisons: Comparison[] = [];
    const of = (f: PhraseFact, edits: number, pitch = f.aspects.pitch) => ({ pitch, timing: f.aspects.timing, stability: f.aspects.stability, noise: Math.min(f.aspects.noise, f.aspects.clipping), cuts: 0, edits });
    if (mine !== null && other !== undefined) comparisons.push({ id: newId(), diff: differenceOf(of(other, 0), of(mine, 0)), won: 1 });
    if (mine !== null && r.kind === 'original') comparisons.push({ id: newId(), diff: differenceOf(of(mine, 0), of(mine, sizeOf(this.editsOf(r.take), mine.notes.map((n) => n.id)), mine.fixedPitch)), won: 1 });
    await this.commit({
      label: 'remedy', marks: { [m.id]: { ...m.mark, state: 'fixed' } }, locks: { [newId()]: { from: place.from, to: place.to, by: 'chosen', made } },
      ...(make.segments === view.segments ? {} : { comp: { segments: make.segments, auto: true } }), edits: make.edits,
      learn: { comparisons, reactions: this.reactionFrom(m) }, set: this.paced('mark', seconds)
    });
  }

  leaveMark(m: OpenMark, seconds: number): Promise<ReviewDoc> {
    const place = this.view()!.places[m.place]!;
    return this.commit({
      label: 'leave', marks: { [m.id]: { ...m.mark, state: 'left' } }, locks: { [newId()]: { from: place.from, to: place.to, by: 'chosen', made: new Date().toISOString() } },
      learn: { reactions: this.reactionFrom(m) }, set: this.paced('mark', seconds)
    });
  }

  /** Onto the retake list, with the reason all takes share at the marked note. */
  againMark(m: OpenMark, seconds: number): Promise<ReviewDoc> {
    const a = this.about(m);
    return this.commit({
      label: 'again', marks: { [m.id]: { ...m.mark, state: 'again' } }, retakes: { [newId()]: this.retakeOf(a.place, a.note?.target ?? undefined) },
      learn: { reactions: this.reactionFrom(m) }, set: this.paced('mark', seconds)
    });
  }

  private retakeOf(place: Place, note?: number) {
    const phrase = this.view()!.facts.phrases[place.index]!;
    return { from: place.from, to: place.to, by: 'me' as const, state: 'open' as const, reason: reasonOf(phrase.takes, phrase.targets, note), rounds: 0, made: new Date().toISOString() };
  }

  /** Wrong spot: the note before or after the marked one. */
  async moveMark(m: OpenMark, by: -1 | 1): Promise<void> {
    const view = this.view()!, notes = playedNotes(view.facts, view.segments);
    const i = notes.findIndex((n) => n.take === m.mark.take && n.note.id === m.mark.note);
    const next = notes[i < 0 ? Math.max(0, notes.findIndex((n) => n.phrase === m.place)) : Math.min(notes.length - 1, Math.max(0, i + by))];
    if (next === undefined) return;
    const p = view.places[next.phrase]!;
    await this.commit({ label: 'move', marks: { [m.id]: { ...m.mark, take: next.take, note: next.note.id, from: p.from, to: p.to } } });
  }

  async chip(m: OpenMark, chip: Chip): Promise<void> {
    const chips = m.mark.chips ?? [], next = chips.includes(chip) ? chips.filter((c) => c !== chip) : [...chips, chip];
    await this.commit({ label: 'chip', marks: { [m.id]: { ...m.mark, chips: next } }, quiet: true });
  }

  /** An answer. `both`: the pair as it was heard. */
  async answer(q: Question, pair: Pair, choice: 'a' | 'b' | 'same' | 'neither', context: 'alone' | 'choir', seconds: number, more: Partial<ReviewChange> = {}): Promise<void> {
    const view = this.view();
    if (view === null) return;
    const place = view.places[q.index]!, made = new Date().toISOString();
    const won = choice === 'same' ? moreNatural(q, place.take) : choice === 'neither' ? null : choice;
    const answer = { from: q.from, to: q.to, kind: q.kind, a: q.a, b: q.b, diff: q.diff, choice, context, made };
    const change: { -readonly [K in keyof ReviewChange]: ReviewChange[K] } = {
      label: 'answer', answers: { [q.id]: answer }, set: this.paced('question', seconds),
      learn: { comparisons: choice === 'neither' ? [] : [{ id: newId(), diff: q.diff, won: choice === 'a' ? 1 : choice === 'b' ? 0 : 0.5 }] }, ...more
    };
    if (won !== null) {
      const make = pair.choice.makes[won === 'a' ? 0 : 1];
      if (make.segments !== view.segments) change.comp = { segments: make.segments, auto: true };
      if (Object.keys(make.edits).length > 0) change.edits = make.edits;
      change.locks = { [newId()]: { from: place.from, to: place.to, by: 'chosen', made } };
    } else {
      const answers = [...Object.values(view.review.answers).filter((x) => x.from < place.to - 0.01 && x.to > place.from + 0.01), answer].sort((x, y) => (x.made < y.made ? -1 : 1));
      if (q.kind === 'take' && nextPair(view.facts.phrases[q.index]!.takes, place.take ?? '', answers) === 'again' && change.retakes === undefined) change.retakes = { [newId()]: this.retakeOf(place) };
    }
    await this.commit(change);
  }

  /** "Decide the rest yourself": what plays now stays, and these are not asked again. */
  decideRest(): Promise<ReviewDoc> {
    const view = this.view()!;
    return this.commit({ label: 'decide', set: { skipped: [...new Set([...(view.review.skipped ?? []), ...view.questions.map((q) => q.id)])] } });
  }

  /** One question that is not asked any more: what plays stays. */
  skip(id: string): Promise<ReviewDoc> { return this.commit({ label: 'decide', set: { skipped: [...new Set([...(reviewOf(this.store, this.trackId).skipped ?? []), id])] } }); }

  keep(index: number): Promise<ReviewDoc> {
    const p = this.view()!.places[index]!;
    return this.commit({ label: 'keep', locks: { [newId()]: { from: p.from, to: p.to, by: 'kept', made: new Date().toISOString() } } });
  }

  /** Give a phrase back to the Cantorium: its locks go. */
  release(index: number): Promise<ReviewDoc> {
    const view = this.view()!, p = view.places[index]!;
    const mine = Object.entries(view.review.locks).filter(([, l]) => l.from < p.to - 0.01 && l.to > p.from + 0.01);
    return this.commit({ label: 'release', locks: Object.fromEntries(mine.map(([id]) => [id, null])) });
  }

  askAgain(index: number): Promise<ReviewDoc> { return this.commit({ label: 'again', retakes: { [newId()]: this.retakeOf(this.view()!.places[index]!) } }); }

  /** Something is wrong with this phrase (from the map): a mark on its weakest note. */
  async markPlace(index: number): Promise<string | null> {
    const p = this.view()!.places[index]!, worst = [...(p.fact?.notes ?? [])].sort((a, b) => a.score - b.score)[0];
    if (p.take === null) return null;
    const id = newId();
    await this.commit({ label: 'mark', marks: { [id]: { kind: 'wrong', at: (worst?.start ?? p.from) + this.reaction(), made: new Date().toISOString(), from: p.from, to: p.to, take: p.take, ...(worst === undefined ? {} : { note: worst.id }), state: 'open' } } });
    return id;
  }

  /** A place that stays as it is, although every take is weak there. */
  dropRetake(r: RetakePlace): Promise<ReviewDoc> { return this.commit({ label: 'drop', retakes: this.retakesWith(r, 'dropped', 0) }); }
  countRounds(r: RetakePlace, rounds: number, seconds: number): Promise<ReviewDoc> { return this.commit({ label: 'rounds', retakes: this.retakesWith(r, 'open', rounds), set: this.paced('retake', seconds), quiet: true }); }
  pace(kind: PaceKind, seconds: number): ReviewChange['set'] { return this.paced(kind, seconds); }

  /** The entries of a place on the retake list, `done` or open, with these rounds more. */
  retakesWith(r: RetakePlace, state: 'open' | 'done' | 'dropped', rounds: number): NonNullable<ReviewChange['retakes']> {
    const now = this.reviewNow(this.facts), made = new Date().toISOString();
    const known = r.ids.map((id) => [id, now.retakes[id]] as const).filter((x): x is readonly [string, NonNullable<(typeof x)[1]>] => x[1] !== undefined);
    return known.length > 0
      ? Object.fromEntries(known.map(([id, x]) => [id, { ...x, state, rounds: x.rounds + rounds }]))
      : Object.fromEntries(r.phrases.map((i, k) => { const p = this.view()!.places[i]!; return [newId(), { from: p.from, to: p.to, by: r.by, state, reason: r.reasons[k] ?? { key: 'weak' }, rounds, made }]; }));
  }

  /** Resolves once a new take is analysed and judged. */
  judged(take: string): Promise<void> {
    return new Promise((resolve, reject) => {
      const seen = (): boolean => {
        if (this.failed !== null || this.gone) { off(); reject(this.failed ?? new Error('gone')); return true; }
        if (this.facts?.takes.some((t) => t.id === take) !== true) return false;
        off(); resolve();
        return true;
      };
      let off = (): void => undefined;
      if (!seen()) off = this.subscribe(seen);
    });
  }

  /** The new takes are known: they do not ask to put the whole voice together again. */
  known(): ReviewChange['set'] { return { known: this.takeIds() }; }
  quietly(set: ReviewChange['set']): Promise<ReviewDoc> { return this.commit({ label: 'known', ...(set === undefined ? {} : { set }), quiet: true }); }

  /** The words a place to sing again is about: the one its reason names, else the place; made wider until both ends can be joined. */
  rangeOf(r: RetakePlace): WordRange {
    const view = this.view()!, note = r.reasons[0]?.note, whole = wordsIn(view.words, r.from, r.to);
    if (note === undefined || r.reasons.length > 1) return this.joined(whole);
    const i = this.wordOf(note, r.from);
    return this.joined([i, i]);
  }
  /** These words, made wider until both ends can be joined, at most to the ends of the places they lie in. */
  joined(range: WordRange): WordRange {
    const view = this.view()!, at = (i: number): number => this.placeAt(view.places, view.words[i]!.from, view.words[i]!.to);
    const a = view.places[at(range[0])]!, b = view.places[at(range[1])]!;
    return joinable(view.words, view.sung, range, [wordsIn(view.words, a.from, a.to)[0], wordsIn(view.words, b.from, b.to)[1]]);
  }
  /** Where these words lie as they are written (what is recorded; the margins come with the round). */
  spanOfWords(range: WordRange): { readonly from: number; readonly to: number } {
    const words = this.view()!.words;
    return { from: words[range[0]]!.from, to: words[range[1]]!.to };
  }

  /** The words between two session times (where a round was sung for them). */
  wordsAt(from: number, to: number): WordRange { return wordsIn(this.view()!.words, from, to); }
  /** These words with one on either side, as they sound now: what a new recording of them is heard in. */
  around(range: WordRange): Piece {
    const view = this.view()!, first = Math.max(0, range[0] - 1), last = Math.min(view.words.length - 1, range[1] + 1), [from, to] = sungSpan(view.words, view.sung, first, last);
    return { from, to, first, last, focus: range[0] };
  }

  /** How well takes sing exactly these words, and the notes of each (`takes`: drafts too). */
  async judgeWords(range: WordRange, takes: readonly string[]): Promise<readonly PhraseFact[]> {
    const view = this.view()!, span = this.spanOfWords(range), notes = view.words.slice(range[0], range[1] + 1).flatMap((w) => w.notes);
    const f = await regieFacts(this.store, this.trackId, takes, { weights: weightsOf(view.pref) }, [{ ...span, targets: notes }]);
    return f.phrases[0]?.takes ?? [];
  }
  /** What sings these words now. */
  playsWords(range: WordRange): string | null { const v = this.view()!, s = this.spanOfWords(range); return mainTake(v.segments, s.from, s.to); }

  /** The voice with these words from another take; null: they cannot be joined cleanly. */
  async withWords(range: WordRange, take: string): Promise<Choice | null> {
    const view = this.view()!, span = this.spanOfWords(range), first = this.limits(view, this.placeAt(view.places, span.from, span.from + 0.05)), last = this.limits(view, this.placeAt(view.places, span.to - 0.05, span.to));
    const r = await patchFrom(this.store, view.segments, take, span.from, span.to, first[0], last[1]);
    return r === null ? null : { makes: [{ segments: view.segments, edits: {} }, { segments: r.segments, edits: {} }], reach: { from: r.from, to: r.to } };
  }

  /** A recording of these words by itself, when it cannot be joined: what was there, and it alone. */
  async alone(range: WordRange, take: string): Promise<Choice> {
    const view = this.view()!, span = this.spanOfWords(range), now: Make = { segments: view.segments, edits: {} };
    return { makes: [now, { segments: [{ take, from: span.from - REGIE.marginS, to: span.to + REGIE.marginS, fadeMs: 10 }], edits: {}, raw: true }], reach: null };
  }

  /** The place on the list that these words belong to, else one made of them. */
  retakeAt(range: WordRange): RetakePlace {
    const view = this.view()!, span = this.spanOfWords(range), there = view.retakes.find((r) => r.from < span.to - 0.01 && r.to > span.from + 0.01);
    if (there !== undefined) return there;
    const phrases = view.places.filter((p) => p.from < span.to - 0.01 && p.to > span.from + 0.01).map((p) => p.index);
    return { ids: [], from: span.from, to: span.to, phrases, reasons: phrases.map(() => ({ key: 'asked' })), by: 'me', rounds: 0, demand: 0.5 };
  }

  /** Words sung again are put in place: they play now and stay, and the place is off the list. */
  async putWords(r: RetakePlace, choice: Choice, rounds: number): Promise<void> {
    const view = this.view()!, made = new Date().toISOString();
    await this.commit({
      label: 'retake', comp: { segments: choice.makes[1].segments, auto: true }, retakes: this.retakesWith(r, 'done', rounds),
      locks: Object.fromEntries(r.phrases.map((i) => { const p = view.places[i]!; return [newId(), { from: p.from, to: p.to, by: 'chosen' as const, made }]; })), set: { known: this.takeIds() }
    });
  }

  /** How far a new take sounds from the voice as it was (tone, distance, room); null: cannot be said. */
  async apart(take: string, from: number, to: number): Promise<number | null> {
    const view = this.view(), old = view === null ? null : mainTake(view.segments, from, to);
    if (view === null || old === null || old === take) return null;
    const [a, b] = await Promise.all([toneOfTake(this.store, old, from, to), toneOfTake(this.store, take, from, to)]);
    return a === null || b === null ? null : toneDistance(a, b);
  }

  /** Match a take again that lies in the wrong place; false: no better place was found. */
  async matchAgain(take: string): Promise<boolean> {
    const shift = await rematch(this.store, take), doc = this.takeDoc(take);
    if (doc === null || Math.abs(shift) < 0.05) return false;
    await this.commit({ label: 'rematch', at: { [take]: Math.round((doc.at + shift) * 1e6) / 1e6 } });
    reloadForRender(take);
    return true;
  }

  undo(): Promise<Undone | null> { return undoReview(this.store, this.trackId); }
  forget(): Promise<void> { return forgetLearned(this.store, this.trackId); }

  /* -- for the assistant -------------------------------------------------------------------------------------------------------- */

  private summaryOf(view: RoomView): Omit<ReviewSummary, 'at'> {
    const n = (take: string | null): number | null => (take === null ? null : view.numbers.get(take) ?? null);
    const r2 = (x: number): number => Math.round(x * 100) / 100;
    return {
      phrases: view.places.map((p) => ({ from: r2(p.from), to: r2(p.to), words: this.words(p.index), state: p.state, take: n(p.take), score: p.fact === null ? null : Math.round(p.fact.value) })),
      questions: view.questions.map((q) => ({ from: r2(q.from), kind: q.kind, a: n(q.a.take) ?? 0, b: n(q.b.take) ?? 0 })), minutes: view.minutes
    };
  }

  /** The state of the voice is kept in its review a few seconds after the last change (`links/aiBrief.ts` reads it there). */
  private keepSummary(view: RoomView): void {
    if (!this.canWrite || view.places.length === 0) return;
    if (this.summaryTimer !== null) clearTimeout(this.summaryTimer);
    this.summaryTimer = setTimeout(() => {
      if (this.gone) return;
      const now = this.view();
      if (now === null) return;
      const next = this.summaryOf(now), { at: _at, ...was } = now.review.summary ?? { at: '' };
      void _at;
      if (JSON.stringify(was) !== JSON.stringify(next)) this.commit({ label: 'summary', set: { summary: { at: new Date().toISOString(), ...next } }, quiet: true }).catch(() => undefined);
    }, 4000);
  }
}
