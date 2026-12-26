/**
 * 2026-12-26 — THE CONTROL ROOM OF ONE VOICE (documentation/CANTORIUM.md "Control room"): everything the screens of „Reżyserka” read and
 * do, kept outside React. It opens the analyses of all takes, asks the worker for every phrase of every take (`Facts`), and from
 * these, the track's comp and its review makes the VIEW: the map, the open marks, the questions, the places to sing again, the one
 * next step and the minutes left. Every action is one step of `store/review.ts` (one write, one Undo). What the singer decided is
 * handed to every automatic step as locked, and an answer about one phrase leaves all others exactly as they are. Browser glue.
 */

import type { LibraryStore } from '../../../library/libraryStore';
import type { Score } from '../../../music/score/score';
import { newId } from '../../../core/ids';
import {
  analysisQueue, openAnalysis, patchFrom, recutNear, regieFacts, rematch, subscribeQueue, takeAudio, toneOfTake, trackTargets
} from '../../analysis/client';
import { thresholdsOf } from '../../analysis/inputs';
import { reloadForRender, renderFinal } from '../../analysis/renderClient';
import { isEmpty } from '../../dsp/editList';
import { REGIE } from '../../dsp/regie/constants';
import { gentleEdits, scaledNotes, sizeOf, withoutNotes } from '../../dsp/regie/edits';
import { heardBefore, phraseBefore, playedNotes, reactionOf, type Heard } from '../../dsp/regie/marks';
import { differenceOf, fitPreference, strengthOf, weightsOf } from '../../dsp/regie/prefs';
import { moreNatural, nextPair, questionId, questionsOf, type OtherCut, type Question } from '../../dsp/regie/questions';
import { remediesFor, type Remedy } from '../../dsp/regie/remedies';
import { reasonOf, retakesOf, type RetakePlace } from '../../dsp/regie/retakes';
import { lockedSpans, minutesLeft, nextStep, pacedWith, placesOf, sectionsOf, type NextStep, type PaceKind, type Place, type Section } from '../../dsp/regie/state';
import { toneDistance } from '../../dsp/regie/tone';
import type { Comparison, Facts, NoteFact, PhraseFact, Preference } from '../../dsp/regie/types';
import { around, assembled, matched, type TakeSamples } from '../../dsp/regie/versions';
import { phraseWords } from '../../dsp/regie/words';
import { mainTake } from '../../dsp/takes';
import { STACK_THRESHOLDS, type EditList, type TargetNote, type Thresholds } from '../../dsp/types';
import { studioIndex } from '../../store/docs';
import type { Chip, CompSegment, ReviewDoc, ReviewMark, ReviewSummary, TakeDoc, TrackDoc } from '../../store/model';
import { commitReview, forgetLearned, learnedOf, reviewOf, undoReview, type ReviewChange, type Undone } from '../../store/review';
import { takeNumbers } from '../record/recordPlan';
import { barBeatAt } from '../session/sessionScore';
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
}

/** Two versions ready to be heard: the same stretch, equally loud, from the same session time. */
export interface Pair {
  readonly a: Float32Array;
  readonly b: Float32Array;
  readonly sr: number;
  readonly from: number;
  readonly to: number;
  /** What each version makes of the voice when it is chosen. */
  readonly makes: readonly [Make, Make];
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
  readonly pair: Pair;
}

const SR = 48000;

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
  private pairs = new Map<string, Promise<Pair | null>>();
  private summaryTimer: ReturnType<typeof setTimeout> | null = null;
  private gone = false;
  failed: unknown = null;

  constructor(readonly store: LibraryStore, readonly sessionId: string, readonly trackId: string, readonly timeline: Score, readonly end: number, readonly canWrite: boolean) {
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
  private takeIds(): string[] { return (studioIndex(this.store).takesOf.get(this.trackId) ?? []).map((t) => t.id); }
  takeDoc(id: string): TakeDoc | null { return studioIndex(this.store).takes.get(id)?.doc ?? null; }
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
    const key = JSON.stringify([ids.map((id) => [id, this.takeDoc(id)?.at]), weights, this.thresholds()]);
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
    if ((track.comp?.segments.length ?? 0) > 0) return track.comp!.segments;
    const ids = this.takeIds(), id = track.active !== undefined && ids.includes(track.active) ? track.active : ids[ids.length - 1];
    const t = id === undefined ? null : this.takeDoc(id);
    return t === null || id === undefined ? [] : [{ take: id, from: t.at, to: t.at + t.samples / Math.max(1, t.sampleRate), fadeMs: 10 }];
  }

  /** The view (made again only when something it is made of changed); null while the analyses are opened. */
  view(): RoomView | null {
    const track = this.track(), facts = this.facts;
    if (track === null || facts === null) return null;
    const key = `${this.store.revision}:${this.factsKey}:${this.cutsKey}:${facts.takes.length}`;
    if (this.built.key === key && this.built.view !== null && this.built.view.facts === facts) return this.built.view;
    const review = reviewOf(this.store, this.trackId), segments = this.segmentsNow(track), pref = this.pref();
    const ids = this.takeIds();
    const isBuilt = (review.applied !== undefined || (track.comp !== undefined && track.comp.auto !== true)) && (review.known === undefined ? review.applied === undefined : ids.every((id) => review.known!.includes(id)));
    const base = { facts, comp: track.comp, segments, review };
    const first = placesOf(base);
    const questions = !isBuilt || !this.canWrite ? [] : questionsOf({ facts, places: first, review, pref, role: track.role, thresholds: this.thresholds(), editsOf: (t) => this.editsOf(t), cuts: this.cuts });
    const places = placesOf({ ...base, asked: new Set(questions.map((q) => q.index)) });
    const marks = Object.entries(review.marks).filter(([, m]) => m.kind === 'wrong' && m.state === 'open').map(([id, mark]) => ({ id, mark, place: this.placeAt(places, mark.from, mark.to) })).sort((a, b) => a.mark.at - b.mark.at);
    const retakes = retakesOf(facts, places, review, this.targets);
    const heard = review.heard !== undefined;
    const listenS = heard ? 0 : segments.reduce((s, x) => s + x.to - x.from, 0);
    const view: RoomView = {
      track, facts, targets: this.targets, review, segments, places, pref,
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

  /** The samples of a take as this version has it: its finished render, or as sung. */
  private async samples(take: string, make: Make): Promise<TakeSamples | null> {
    const doc = this.takeDoc(take);
    if (doc === null) return null;
    const edits = make.edits[take] ?? doc.edits;
    if (make.raw === true || isEmpty(edits)) { const a = await takeAudio(this.store, take); return { audio: a.audio, sr: a.sr, at: doc.at }; }
    const f = await renderFinal(this.store, take, { edits, keep: make.edits[take] === undefined });
    return { audio: f.audio, sr: f.sr, at: doc.at };
  }

  private async sound(make: Make, from: number, to: number): Promise<Float32Array> {
    const held = new Map<string, TakeSamples | null>();
    for (const s of make.segments) if (s.to > from - 0.1 && s.from < to + 0.1 && !held.has(s.take)) held.set(s.take, await this.samples(s.take, make));
    return assembled(make.segments, (id) => held.get(id) ?? null, from, to, SR);
  }

  private async pairOf(place: Place, a: Make, b: Make): Promise<Pair> {
    const [from, to] = around(place.from, place.to, this.barAt(place.from), this.end);
    const v = matched(await this.sound(a, from, to), await this.sound(b, from, to), SR);
    return { a: v.a, b: v.b, sr: SR, from, to, makes: [a, b] };
  }

  /** The voice with one phrase sung by another take; everything else exactly as it is. */
  private async withTake(view: RoomView, index: number, take: string): Promise<readonly CompSegment[]> {
    const p = view.places[index]!;
    if (p.take === take) return view.segments;
    const locked = lockedSpans(view.facts, view.places.map((x) => (x.index === index ? { ...x, take: null } : x)), view.segments, true);
    const f = await regieFacts(this.store, this.trackId, this.takeIds(), { weights: weightsOf(view.pref), locked, only: [{ from: p.from, to: p.to, take }] });
    return f.plan.segments;
  }

  /** The full correction of a phrase: what is on it, or the gentle one. */
  private fullEdits(view: RoomView, index: number): { readonly take: string; readonly ids: readonly string[]; readonly edits: EditList } {
    const p = view.places[index]!, take = p.take!, ids = p.fact?.notes.map((n) => n.id) ?? [], now = this.editsOf(take);
    return { take, ids, edits: sizeOf(now, ids) > 0 ? now : gentleEdits(now, p.fact?.notes ?? [], 1, this.thresholds()).edits };
  }

  /** The two versions of a question, prepared once (the next question is prepared while this one is answered). */
  versions(q: Question): Promise<Pair | null> {
    const key = `${this.factsKey}|${JSON.stringify(this.view()?.segments)}|${q.id}`;
    let p = this.pairs.get(key);
    if (p === undefined) {
      p = this.makeVersions(q);
      p.catch(() => this.pairs.delete(key));
      this.pairs.set(key, p);
      while (this.pairs.size > 4) this.pairs.delete(this.pairs.keys().next().value!);
    }
    return p;
  }

  private async makeVersions(q: Question): Promise<Pair | null> {
    const view = this.view(), place = view?.places[q.index];
    if (view === null || place === undefined) return null;
    if (q.kind === 'take') {
      const [a, b] = [await this.withTake(view, q.index, q.a.take), await this.withTake(view, q.index, q.b.take)];
      return this.pairOf(place, { segments: a, edits: {}, raw: true }, { segments: b, edits: {}, raw: true });
    }
    if (q.kind === 'cut') {
      const r = await recutNear(this.store, view.segments, q.a.cut!, q.a.cut! - 1.2, q.a.cut! + 1.2);
      return r === null ? null : this.pairOf(place, { segments: view.segments, edits: {} }, { segments: r.segments, edits: {} });
    }
    const full = this.fullEdits(view, q.index);
    const at = (s: number): EditList => (s === 0 ? withoutNotes(full.edits, full.ids) : s === 1 ? full.edits : scaledNotes(full.edits, full.ids, s));
    return this.pairOf(place, { segments: view.segments, edits: { [full.take]: at(q.a.strength ?? 0) } }, { segments: view.segments, edits: { [full.take]: at(q.b.strength ?? 0) } });
  }

  /* -- steps -------------------------------------------------------------------------------------------------------------------- */

  private commit(change: ReviewChange): Promise<ReviewDoc> { return commitReview(this.store, this.trackId, change); }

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

  /** A remedy made ready to be heard against what plays now; null: it cannot be done cleanly here. */
  async prepare(m: OpenMark, r: Remedy): Promise<Prepared | null> {
    const view = this.view(), place = view?.places[m.place];
    if (view === null || place === undefined || r.kind === 'again') return null;
    const now: Make = { segments: view.segments, edits: {} };
    let next: Make | null = null;
    if (r.kind === 'original' || r.kind === 'gentle') next = { segments: view.segments, edits: { [r.take]: r.edits } };
    else if (r.kind === 'take') next = { segments: await this.withTake(view, place.index, r.take), edits: {} };
    else if (r.kind === 'recut') { const c = await recutNear(this.store, view.segments, r.at, place.from - 0.6, place.to + 0.6); if (c !== null) next = { segments: c.segments, edits: {} }; }
    else { const s = await patchFrom(this.store, view.segments, r.take, r.from, r.to, place.from - 0.4, place.to + 0.4); if (s !== null) next = { segments: s, edits: {} }; }
    if (next === null || (next.segments === now.segments && Object.keys(next.edits).length === 0)) return null;
    return { remedy: r, pair: await this.pairOf(place, now, next) };
  }

  /** The reaction time a confirmed mark shows. */
  private reactionFrom(m: OpenMark): { readonly id: string; readonly s: number }[] {
    const h = this.about(m).heard;
    return h === null ? [] : [{ id: newId(), s: Math.round((m.mark.at - h.at) * 1000) / 1000 }];
  }

  /** The remedy is taken: it is what plays now, and stays. */
  async takeRemedy(m: OpenMark, p: Prepared, seconds: number): Promise<void> {
    const view = this.view()!, place = view.places[m.place]!, made = new Date().toISOString(), make = p.pair.makes[1], r = p.remedy;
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
      const make = pair.makes[won === 'a' ? 0 : 1];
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
    const now = reviewOf(this.store, this.trackId), made = new Date().toISOString();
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

  /** The question that compares a new take with what plays (a proposal, never put in place by itself). */
  proposal(index: number, take: string): Question | null {
    const view = this.view(), place = view?.places[index];
    if (view === null || place === undefined || place.take === null || place.take === take) return null;
    const takes = view.facts.phrases[index]!.takes, mine = takes.find((t) => t.take === place.take), theirs = takes.find((t) => t.take === take);
    if (theirs === undefined) return null;
    const of = (f: PhraseFact) => ({ pitch: f.aspects.pitch, timing: f.aspects.timing, stability: f.aspects.stability, noise: Math.min(f.aspects.noise, f.aspects.clipping), cuts: 0, edits: 0 });
    const a = { take: place.take }, b = { take }, id = questionId('take', place.from, a, b);
    if (view.review.answers[id] !== undefined) return null;
    return { id, index, from: place.from, to: place.to, kind: 'take', a, b, diff: mine === undefined ? differenceOf(of(theirs), of(theirs)) : differenceOf(of(mine), of(theirs)), chance: 0.5, gain: 1 };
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
