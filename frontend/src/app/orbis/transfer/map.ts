/**
 * TRANSFER INTO ORBIS — FROM AN EARLIER WORLD TO THE DOCUMENTS OF THE IMPORT (documentation/orbis/FORMAT.md): the world, one document per region
 * with its towers, the way from every old id to its new name, and a report. Pure and always the same for the same world. Nothing is invented:
 * what only a person can decide is proposed, marked in the document (`//…`) and named in the report.
 */

import { hashOf } from '../../cogita/cardBasics';
import { choicesOf, pairsOf, QUESTION_TYPES, showOf } from '../../cogita/questionTypes';
import { readGroup } from '../../cogita/variants';
import { t } from '../../core/i18n';
import { isObject, trimmed } from '../../core/jsonKit';
import { plainText } from '../../library/libraryMarkup';
import { ASK_ELSEWHERE, ASK_SHARED, NAME, ORBIS_PART, ORBIS_VERSION, REGION_FORMAT, WORLD_FORMAT } from '../import/formats';
import { stable } from '../import/same';
import { nameFrom } from '../import/shape';
import { mistakeKey } from '../questions/answerKey';
import { faultsOf } from '../questions/card';
import { atOnce, inPieces, type Told } from './calm';
import type { Earlier, EarlierPicture, EarlierQuestion, EarlierSlide, EarlierTower } from './read';
import { ReportBook, type Report } from './report';

type Json = Record<string, unknown>;

/** Where an old thing stands now, by name: `tower`, `tower/group`, `tower/question`, `tower/slide`. */
export interface Mapping {
  readonly towers: Readonly<Record<string, string>>;
  readonly regions: Readonly<Record<string, string>>;
  /** By old tower and old group: `<tower id>/<group>`; a question without a group: `<tower id>/~<question id>`. */
  readonly groups: Readonly<Record<string, string>>;
  readonly questions: Readonly<Record<string, string>>;
  readonly slides: Readonly<Record<string, readonly string[]>>;
}
/** What an old thing was like when it was read: to see later what changed in the earlier world. By old id. */
export interface Print { readonly kind: 'tower' | 'question'; readonly name: string; readonly sign: string }

export interface WantedPicture { readonly tower: string; readonly slide: string; readonly picture: EarlierPicture }

export interface Draft {
  readonly from: string;
  readonly handle: string;
  readonly title: string;
  readonly language: string;
  /** Made with `onlyComplete`. */
  readonly complete: boolean;
  /** The world first, then the regions: together ONE import. */
  readonly documents: readonly Json[];
  readonly mapping: Mapping;
  readonly prints: Readonly<Record<string, Print>>;
  /** Lasting names of the earlier world → its ids: old links name either. */
  readonly refs: Readonly<Record<string, string>>;
  readonly pictures: readonly WantedPicture[];
  readonly report: Report;
}

export interface DraftOptions {
  /** Leave out towers that lack slides or questions; what was built on them stands on what they stood on. */
  readonly onlyComplete?: boolean;
}

/** Proposed shares, in percent: what a question proves by its author's word, and what it only comes after. */
export const PROVES_SHARE = 60;
export const NEEDS_SHARE = 30;
/** The rule for unknown mistakes (order 4.2): twice an even share of the loss, never more than everything. */
export const unknownLoss = (groups: number): number => Math.round(Math.min(100, 200 / Math.max(1, groups)));

const NAME_MAX = 48;
const TITLE_MAX = 90;
const uniq = <X>(xs: readonly X[]): X[] => [...new Set(xs)];
const short = (text: string, max = TITLE_MAX): string => { const plain = plainText(text, false).replace(/\s+/g, ' ').trim(); return plain.length <= max ? plain : `${plain.slice(0, max - 1).trimEnd()}…`; };

/** Names inside one circle: never the same twice. */
class Taken {
  private readonly names = new Set<string>();
  /** The last part of a lasting name says more than a label; else the words. */
  give(ref: string, words: string, fallback: string): string {
    const last = ref.split('/').pop() ?? '';
    const from = [last, words].map((x) => (x.trim() === '' ? '' : nameFrom(x))).find((x) => x !== '' && x !== 'name') ?? fallback;
    const base = (from.length <= NAME_MAX ? from : from.slice(0, NAME_MAX).replace(/-[^-]*$/, '')).replace(/-+$/, '') || fallback;
    let name = base;
    for (let n = 2; this.names.has(name); n += 1) name = `${base}-${n}`;
    this.names.add(name);
    return name;
  }
}

/** A graph that takes an edge only when it closes no circle. */
class Acyclic {
  private readonly to = new Map<string, Set<string>>();
  private reaches(from: string, goal: string): boolean {
    const seen = new Set<string>(), open = [from];
    while (open.length > 0) {
      const at = open.pop()!;
      if (at === goal) return true;
      if (seen.has(at)) continue;
      seen.add(at);
      open.push(...this.to.get(at) ?? []);
    }
    return false;
  }
  add(from: string, to: string): boolean {
    if (from === to || this.reaches(to, from)) return false;
    const list = this.to.get(from) ?? new Set<string>();
    list.add(to);
    this.to.set(from, list);
    return true;
  }
}

const factor = (v: unknown): number => (typeof v === 'number' && v > 0 ? v : 1);
const slideKey = (s: EarlierSlide): string => `${s.id}|${hashOf(stable([s.text, s.drawing ?? null, s.pictures.map((p) => p.key)]))}`;
const empty = (v: unknown): boolean => v === undefined || v === null || v === '' || (Array.isArray(v) && v.length === 0);

/** What lies under the same key, in its order. */
function under<X>(list: readonly X[], keyOf: (x: X) => string | undefined): Map<string, X[]> {
  const out = new Map<string, X[]>();
  for (const x of list) { const key = keyOf(x); if (key === undefined) continue; const had = out.get(key); if (had === undefined) out.set(key, [x]); else had.push(x); }
  return out;
}

/** THE DRAFT of a whole earlier world. */
export const draft = (world: Earlier, options: DraftOptions = {}): Draft => atOnce(drafting(world, options));
/** The same, in short pieces with the browser's turns between them. */
export const draftCalmly = (world: Earlier, options: DraftOptions = {}, told?: Told): Promise<Draft> => inPieces(drafting(world, options), told);

function* drafting(world: Earlier, options: DraftOptions): Generator<number, Draft, void> {
  const book = new ReportBook();
  const towers = new Map(world.towers.map((x) => [x.id, x] as const));
  const questions = new Map(world.questions.map((q) => [q.id, q] as const));
  const titleOf = (id: string): string => towers.get(id)?.title ?? id;

  /* -- Which questions come along, and where each stands ------------------------------------------------------------ */
  const asks = new Map<string, Json>();
  for (const [i, q] of world.questions.entries()) {
    yield 0.4 * i / world.questions.length;
    if (q.bound !== null) { book.stays('boundQuestions', { id: q.id, what: q.label, why: t(`orbisTransfer.bound.${q.bound}`) }); continue; }
    if (!q.towers.some((x) => towers.has(x))) { book.stays('questionsWithoutTower', { id: q.id, what: q.label }); continue; }
    const { ask, lost, shown } = askOf(q);
    const faults = faultsOf(ask);
    if (faults.length > 0) { book.stays('questions', { id: q.id, what: q.label, why: faults.join(' ') }); continue; }
    const gone = [...marksOf(q), ...lost];
    if (gone.length > 0) book.stays('questionFields', { id: q.id, what: q.label, why: gone.join('; ') });
    if (shown !== null) book.decide('shownAll', { id: q.id, what: q.label, why: t('orbisTransfer.why.shownAll', { shown: shown.now, all: shown.all }) });
    asks.set(q.id, ask);
  }
  const home = new Map<string, string>();
  const count = new Map<string, number>();
  const settle = (q: string, tower: string): void => { home.set(q, tower); count.set(tower, (count.get(tower) ?? 0) + 1); };
  const placesOf = (q: EarlierQuestion): string[] => q.towers.filter((x) => towers.has(x));
  for (const id of asks.keys()) { const at = placesOf(questions.get(id)!); if (at.length === 1) settle(id, at[0]!); }
  for (const id of asks.keys()) { const at = placesOf(questions.get(id)!); if (at.length > 1) settle(id, at.find((x) => !count.has(x)) ?? at[0]!); }
  /** By tower, in the order of the earlier world. */
  const askedAt = under(world.questions, (q) => home.get(q.id));

  /* -- The ways to each tower ------------------------------------------------------------------------------------------ */
  interface Way { readonly name: string; readonly slides: EarlierSlide[]; readonly after: string | null; readonly needs: readonly string[] }
  const waysTo = new Map<string, Way[]>();
  const asides = new Map<string, Map<string, EarlierSlide[]>>();
  for (const w of world.ways) {
    yield 0.4;
    const parts: { tower: string; slides: EarlierSlide[] }[] = [];
    let waiting: EarlierSlide[] = [];
    let beside: { readonly to: string; readonly slides: readonly EarlierSlide[] }[] = [];
    const at = (tower: string): void => {
      let part = parts.find((p) => p.tower === tower);
      if (part === undefined) parts.push(part = { tower, slides: [] });
      part.slides.push(...waiting);
      waiting = [];
      for (const b of beside) if (b.to !== tower) { const of = asides.get(tower) ?? new Map<string, EarlierSlide[]>(); asides.set(tower, of); of.set(b.to, [...(of.get(b.to) ?? []), ...b.slides]); }
      beside = [];
    };
    for (const item of w.items) {
      if ('aside' in item) { if (towers.has(item.aside)) beside.push({ to: item.aside, slides: item.slides }); continue; }
      if ('slide' in item) { waiting.push(item.slide); if (w.tower === undefined && item.slide.tower !== undefined && towers.has(item.slide.tower)) at(item.slide.tower); continue; }
      const q = questions.get(item.question);
      const tower = home.get(item.question) ?? (q === undefined ? undefined : placesOf(q)[0]);
      if (w.tower === undefined && tower !== undefined) at(tower);
    }
    if (w.tower !== undefined && towers.has(w.tower)) at(w.tower);
    else if (waiting.length > 0 && parts.length > 0) at(parts[parts.length - 1]!.tower);
    if (parts.length === 0) { book.stays('pathsWithoutTower', { id: w.id, what: w.name }); continue; }
    parts.forEach((p, i) => { if (p.slides.length > 0) waysTo.set(p.tower, [...(waysTo.get(p.tower) ?? []), { name: w.name, slides: unrepeated(p.slides), after: i === 0 ? null : parts[i - 1]!.tower, needs: i === 0 ? w.needs : [] }]); });
  }
  const slidesFor = (tower: EarlierTower): Way[] => {
    const ways = waysTo.get(tower.id);
    if (ways !== undefined) return ways;
    const told = uniq((askedAt.get(tower.id) ?? []).flatMap((q) => q.explain)).flatMap((id) => world.slides[id] ?? []);
    const slides = told.length > 0 ? told : tower.own === null || !says(tower.own) ? [] : [tower.own];
    if (slides.length === 0) return [];
    book.decide(told.length > 0 ? 'slidesFromExplanations' : 'slidesFromText', { id: tower.id, what: tower.title });
    return [{ name: '', slides, after: null, needs: [] }];
  };

  /* -- Which towers come along ------------------------------------------------------------------------------------------ */
  const ways = new Map<string, readonly Way[]>();
  const left = new Set<string>();
  for (const one of world.towers) {
    const mine = slidesFor(one);
    ways.set(one.id, mine);
    const lacks = [...(mine.length === 0 ? ['noSlides'] : []), ...((count.get(one.id) ?? 0) === 0 ? ['noQuestions'] : [])];
    if (lacks.length === 0) continue;
    if (options.onlyComplete === true) { left.add(one.id); book.stays('towers', { id: one.id, what: one.title, why: lacks.map((x) => t(`orbisTransfer.lacks.${x}`)).join(' ') }); } else for (const x of lacks) book.blocks(x as 'noSlides' | 'noQuestions', { id: one.id, what: one.title });
  }
  const kept = world.towers.filter((x) => !left.has(x.id));
  const comes = (id: string): boolean => towers.has(id) && !left.has(id);
  for (const [q, tower] of home) if (left.has(tower)) { book.stays('towerQuestions', { id: q, what: questions.get(q)!.label, why: titleOf(tower) }); home.delete(q); asks.delete(q); }

  const names = new Taken();
  const nameOf = new Map(kept.map((x) => [x.id, names.give(x.ref, x.title, 'tower')] as const));

  /* A tower that stays behind hands on what it stood on. */
  const through = (id: string, seen: ReadonlySet<string> = new Set()): string[] =>
    (comes(id) ? [id] : seen.has(id) || !towers.has(id) ? [] : uniq(towers.get(id)!.needs.flatMap((n) => through(n, new Set([...seen, id])))));

  /* -- Regions ------------------------------------------------------------------------------------------------------------ */
  const regionNames = new Taken();
  const regions = new Map<string, { readonly name: string; readonly doc: Json }>();
  const regionOf = new Map<string, string>();
  const newRegion = (key: string, title: string, question: string, parent: string | null): void => {
    const name = regionNames.give('', title, 'region');
    regions.set(key, { name, doc: { name, in: parent === null ? null : regions.get(parent)!.name, title, question } });
    if (question === '') book.decide('regionQuestions', { id: key, what: title });
  };
  if (world.regions.length > 0) {
    for (const r of world.regions) newRegion(r.key, r.title, r.question, r.parent);
    const parents = new Map(world.regions.map((r) => [r.key, r.parent] as const));
    const above = (key: string): string[] => { const out: string[] = []; for (let at = parents.get(key) ?? null; at !== null; at = parents.get(at) ?? null) out.push(at); return out; };
    const around = new Map<string, typeof world.regions[number][]>();
    for (const r of world.regions) for (const id of new Set(r.towers)) { const had = around.get(id); if (had === undefined) around.set(id, [r]); else had.push(r); }
    for (const one of kept) {
      const all = around.get(one.id) ?? [];
      const outer = new Set(all.flatMap((r) => above(r.key)));
      const inner = all.filter((r) => !outer.has(r.key));
      if (inner.length === 0) continue;
      regionOf.set(one.id, inner[0]!.key);
      if (inner.length > 1) book.decide('severalRegions', { id: one.id, what: one.title, why: t('orbisTransfer.why.severalRegions', { taken: inner[0]!.title, others: inner.slice(1).map((r) => r.title).join(', ') }) });
    }
  } else {
    const made = (areas: readonly string[]): string | null => {
      if (areas.length === 0) return null;
      const [key, ...outer] = areas as [string, ...string[]];
      if (!regions.has(key)) { const parent = made(outer); if (!regions.has(key)) newRegion(key, world.areaTitles[key] ?? key, '', parent); }
      return key;
    };
    for (const one of kept) { const key = made(one.areas); if (key !== null) regionOf.set(one.id, key); }
  }
  const homeless = kept.filter((x) => !regionOf.has(x.id));
  if (homeless.length > 0) {
    newRegion('*', world.title, '', null);
    for (const one of homeless) { regionOf.set(one.id, '*'); if (regions.size > 1) book.decide('noRegion', { id: one.id, what: one.title }); }
  }

  /* -- Needs without a circle ---------------------------------------------------------------------------------------------- */
  const order = new Acyclic();
  const needsOf = (tower: string, wanted: readonly string[]): string[] => uniq(wanted.flatMap((n) => through(n))).filter((n) => {
    if (n === tower) return false;
    if (order.add(tower, n)) return true;
    book.decide('circles', { id: `${tower}>${n}`, what: titleOf(tower), why: t('orbisTransfer.why.circle', { need: titleOf(n) }) });
    return false;
  });
  const basic = new Map<string, readonly string[]>();
  for (const x of kept) { yield 0.45; basic.set(x.id, needsOf(x.id, x.needs)); }
  for (const x of kept) if (x.outer.length > 0) book.decide('outerNeeds', { id: x.id, what: x.title, why: x.outer.join(', ') });

  /* -- Groups ----------------------------------------------------------------------------------------------------------------- */
  const groupKey = (tower: string, q: EarlierQuestion): string => `${tower}/${q.group === '' ? `~${q.id}` : q.group}`;
  const groups = new Map<string, { readonly tower: string; readonly name: string; readonly title: string }>();
  const groupNames = new Map<string, Taken>();
  const homeGroup = new Map<string, string>();
  /** Groups with a question that stands in one tower only. */
  const independent = new Set<string>();
  for (const one of kept) {
    const taken = new Taken();
    groupNames.set(one.id, taken);
    yield 0.5;
    for (const q of askedAt.get(one.id) ?? []) {
      const key = groupKey(one.id, q);
      if (!groups.has(key)) {
        const words = q.group === '' ? short(q.label) : titleFrom(q.group);
        groups.set(key, { tower: one.id, name: taken.give(q.group === '' ? q.ref : q.group, words, 'group'), title: words });
        book.decide('groupTitles', { id: key, what: words, why: one.title });
      }
      homeGroup.set(q.id, key);
      if (placesOf(q).filter(comes).length === 1) independent.add(key);
    }
  }
  const direct = new Map<string, string[]>();
  for (const [q, key] of homeGroup) {
    yield 0.55;
    const one = questions.get(q)!, own = home.get(q)!;
    const others = placesOf(one).filter((x) => x !== own && comes(x));
    const joined = independent.has(key) && one.group !== '' ? others.map((x) => groupKey(x, one)).filter((g) => groups.has(g) && independent.has(g)) : [];
    direct.set(q, [key, ...joined]);
    const open = others.filter((x) => !joined.some((g) => groups.get(g)!.tower === x));
    if (open.length > 0) book.decide('severalTowers', { id: q, what: one.label, why: t('orbisTransfer.why.severalTowers', { home: titleOf(own), others: open.map(titleOf).join(', ') }) });
  }

  /* -- What a question proves, as a proposal ------------------------------------------------------------------------------------- */
  const proofs = new Acyclic();
  const refOfGroup = (key: string): string => { const g = groups.get(key)!; return `${nameOf.get(g.tower)!}/${g.name}`; };
  const covers = new Map<string, Record<string, number>>();
  const byFact = new Map<string, string[]>();
  for (const q of asks.keys()) for (const f of questions.get(q)!.facts) { const had = byFact.get(f); if (had === undefined) byFact.set(f, [q]); else had.push(q); }
  /* Where the author said that an answer is no proof (one version of a group says it for all), none is proposed. */
  const noProof = new Set(world.questions.filter((q) => isNo(q.data.evidence)).map((q) => readGroup(q.data.group)));
  for (const id of homeGroup.keys()) {
    yield 0.6;
    const q = questions.get(id)!, group = readGroup(q.data.group);
    if (isNo(q.data.evidence) || (group !== undefined && noProof.has(group))) continue;
    const facts = new Set(q.facts);
    const sameAndLess = uniq(q.facts.flatMap((f) => byFact.get(f) ?? [])).filter((o) => o !== id && questions.get(o)!.facts.length < facts.size && questions.get(o)!.facts.every((f) => facts.has(f)));
    const share = new Map<string, number>();
    for (const [list, value] of [[[...q.covers, ...sameAndLess], PROVES_SHARE], [q.needs, NEEDS_SHARE]] as const) for (const o of list) { const g = homeGroup.get(o); if (g !== undefined) share.set(g, Math.max(share.get(g) ?? 0, value)); }
    const mine = direct.get(id)!;
    const out: Record<string, number> = {};
    for (const [g, value] of share) {
      if (mine.includes(g)) continue;
      if (mine.every((d) => proofs.add(d, g))) out[refOfGroup(g)] = value;
      else book.decide('coverCircles', { id: `${id}>${g}`, what: q.label, why: refOfGroup(g) });
    }
    if (Object.keys(out).length === 0) continue;
    covers.set(id, out);
    book.decide('covers', { id, what: q.label, why: Object.entries(out).map(([g, v]) => `${g} ${v} %`).join(', ') });
  }

  /* -- The towers ------------------------------------------------------------------------------------------------------------------ */
  const mapping = { towers: {} as Record<string, string>, regions: {} as Record<string, string>, groups: {} as Record<string, string>, questions: {} as Record<string, string>, slides: {} as Record<string, string[]> };
  const pictures: WantedPicture[] = [];
  const prints: Record<string, Print> = {};
  for (const [key, g] of groups) mapping.groups[key] = `${nameOf.get(g.tower)!}/${g.name}`;
  for (const [key, r] of regions) mapping.regions[key] = r.name;
  const usedSlides = new Set<string>();
  const groupsAt = under([...groups], ([, g]) => g.tower);
  const helpFor = under(world.help, (h) => h.question);

  const towerDoc = (one: EarlierTower): Json => {
    const name = nameOf.get(one.id)!;
    mapping.towers[one.id] = name;
    const taken = new Taken();
    const slideDocs = (list: readonly EarlierSlide[]): Json[] => list.flatMap((s) => {
      const own = taken.give('', s.title === '' ? s.text.slice(0, 40) : s.title, 'slide');
      if (s.id !== '') { usedSlides.add(s.id); mapping.slides[s.id] = uniq([...(mapping.slides[s.id] ?? []), `${name}/${own}`]); }
      for (const l of s.left) book.stays('media', { id: `${s.id}:${l}`, what: s.title === '' ? own : s.title, why: t(`orbisTransfer.media.${l}`) });
      if (s.drawing !== undefined) book.goes('drawings');
      book.goes('slides');
      const text = withTitle(s);
      const doc: Json = { name: own, text, ...(s.drawing === undefined ? {} : { drawing: s.drawing }) };
      const more: Json[] = [];
      s.pictures.forEach((p, i) => {
        const at = i === 0 ? doc : { name: taken.give('', `${own}-${i + 1}`, 'slide'), text: '' } as Json;
        at.image = { alt: p.alt };
        pictures.push({ tower: name, slide: String(at.name), picture: p });
        book.goes('pictures');
        if (i > 0) more.push(at);
      });
      return [doc, ...more];
    });

    const list = ways.get(one.id)!;
    /* What every way tells is the tower's own; what only one tells stands at its entrance. */
    const keys = list.map((w) => new Set(w.slides.map(slideKey)));
    const core = (list[0]?.slides ?? []).filter((s) => keys.every((k) => k.has(slideKey(s))));
    const coreKeys = new Set(core.map(slideKey));
    const coreDocs = slideDocs(core);
    const entranceNames = new Taken();
    const doors: Json[] = [];
    const seen = new Set<string>();
    for (const w of list) {
      const own = w.slides.filter((s) => !coreKeys.has(slideKey(s)));
      const needs = uniq([...basic.get(one.id)!, ...needsOf(one.id, [...w.needs, ...(w.after === null ? [] : [w.after])])]).map((n) => nameOf.get(n)!);
      const sign = stable([own.map(slideKey), [...needs].sort()]);
      if (seen.has(sign)) continue;
      seen.add(sign);
      doors.push({ name: entranceNames.give('', w.name, 'start'), ...(w.name === '' ? {} : { title: w.name }), needs, ...(own.length === 0 ? {} : { slides: slideDocs(own) }) });
      book.goes('entrances');
    }
    if (doors.length === 0) doors.push({ name: 'start', needs: basic.get(one.id)!.map((n) => nameOf.get(n)!) });
    if (waysTo.has(one.id) && one.own !== null && says(one.own)) book.stays('towerTexts', { id: one.id, what: one.title });

    const bridgeNames = new Taken();
    const bridges = [...(asides.get(one.id) ?? new Map<string, EarlierSlide[]>())].filter(([to]) => comes(to) && to !== one.id).map(([to, told]): Json => { book.goes('bridges'); return { name: bridgeNames.give('', `to-${nameOf.get(to)!}`, 'bridge'), to: nameOf.get(to)!, slides: slideDocs(unrepeated(told)) }; });

    const mine = groupsAt.get(one.id) ?? [];
    const questionNames = new Taken();
    const asked = askedAt.get(one.id) ?? [];
    let halfMinutes = 0;
    const questionDocs = asked.map((q): Json => {
      const own = questionNames.give(q.ref, q.label, 'question');
      mapping.questions[q.id] = `${name}/${own}`;
      book.goes('questions');
      const ask = { ...asks.get(q.id)! };
      explained(q, ask, coreKeys);
      const groupsOf = direct.get(q.id)!;
      const told = groupsOf.map((g) => (groups.get(g)!.tower === one.id ? groups.get(g)!.name : refOfGroup(g)));
      const table = mistakesOf(ask, told);
      const doc: Json = {
        name: own, groups: told,
        ...(covers.has(q.id) ? { '//covers': t('orbisTransfer.mark.covers'), covers: covers.get(q.id)! } : {}), ask,
        ...(table.length === 0 ? {} : { '//mistakes': t('orbisTransfer.mark.mistakes'), mistakes: table })
      };
      if (table.length > 0) book.decide('mistakes', { id: q.id, what: q.label });
      prints[q.id] = { kind: 'question', name: q.label, sign: sign(doc) };
      return doc;
    });
    for (const [key] of mine) { const inside = asked.filter((q) => homeGroup.get(q.id) === key); halfMinutes += inside.reduce((sum, q) => sum + factor(q.data.time) * factor(q.data.difficulty), 0) / Math.max(1, inside.length); }
    book.goes('towers');
    book.goes('groups', mine.length);
    const doc: Json = {
      name, title: one.title, minutes: Math.max(1, Math.round(halfMinutes / 2)), slides: coreDocs, entrances: doors,
      groups: mine.map(([, g]) => ({ name: g.name, title: g.title })), questions: questionDocs, ...(bridges.length === 0 ? {} : { bridges })
    };
    prints[one.id] = { kind: 'tower', name: one.title, sign: sign({ ...doc, questions: [], pictures: list.flatMap((w) => w.slides.flatMap((s) => s.pictures.map((p) => p.key))) }) };
    return doc;
  };

  /** Without words of its own after the answer, a question takes those of the slide that helped after a wrong one, or that explained it. */
  function explained(q: EarlierQuestion, ask: Json, told: ReadonlySet<string>): void {
    const helps = helpFor.get(q.id) ?? [];
    const generic = helps.find((h) => h.tag === '');
    const extra = q.explain.flatMap((id) => world.slides[id] ?? []).filter((s) => !told.has(slideKey(s)) && s.text !== '');
    const from = (generic?.slides ?? []).filter((s) => s.text !== '');
    const taken = empty(ask.explanation) ? (from.length > 0 ? from : extra) : [];
    if (taken.length > 0) { ask.explanation = taken.map((s) => s.text).join('\n\n'); book.decide('explanations', { id: q.id, what: q.label }); for (const s of taken) usedSlides.add(s.id); }
    for (const h of helps) if (h.tag !== '' || taken !== from) book.stays('help', { id: `${q.id}:${h.tag}`, what: q.label, why: h.slides.map((s) => s.title).filter((x) => x !== '').join(', ') });
  }
  /** Only an option the author gave a sentence of its own is named; its loss stays at the rule for unknown mistakes. */
  function mistakesOf(ask: Json, told: readonly string[]): Json[] {
    if (ask.form !== 'one' && ask.form !== 'many') return [];
    const { options, correct, feedback } = choicesOf(ask);
    return options.flatMap((answer, i): Json[] => {
      if (correct.includes(i) || (feedback[i] ?? '') === '' || 'fault' in mistakeKey(ask, answer, world.language)) return [];
      return [{ answer, loses: Object.fromEntries(told.map((g) => [g, unknownLoss(told.length)])) }];
    });
  }

  const docs = new Map<string, Json>();
  for (const [i, one] of kept.entries()) { yield 0.65 + 0.35 * i / kept.length; docs.set(one.id, towerDoc(one)); }
  const head = (format: string): Json => ({ format, version: ORBIS_VERSION, part: ORBIS_PART, collection: handle });
  const handle = NAME.test(world.handle) ? world.handle : nameFrom(world.title);
  const insideOf = under(kept, (x) => regionOf.get(x.id));
  const documents: Json[] = [
    { ...head(WORLD_FORMAT), world: { title: world.title, language: world.language, audience: world.audience, viewpoint: '', ...(world.spacing === undefined ? {} : { spacing: { ...world.spacing, first: world.spacing.first / 60_000 } }) }, regions: [...regions.values()].map((r) => r.doc) },
    ...[...regions].flatMap(([key, r]) => { const inside = insideOf.get(key) ?? []; return inside.length === 0 ? [] : [{ ...head(REGION_FORMAT), region: { name: r.name }, towers: inside.map((x) => docs.get(x.id)!) }]; })
  ];
  book.goes('regions', regions.size);

  /* -- What stays, what to look at ------------------------------------------------------------------------------------------------- */
  for (const [code, list] of Object.entries(world.stays)) for (const one of list) {
    if (code === 'roads' || code === 'conditions') book.decide(code, { id: one.id, what: one.name }); else book.stays(code as 'stories', { id: one.id, what: one.name });
  }
  for (const [id, s] of Object.entries(world.slides)) if (!usedSlides.has(id)) book.stays('slides', { id, what: s.title });
  for (const u of world.unresolved) book.decide('unresolved', { id: u.id, what: u.name, why: u.signs.join('  ') });
  for (const w of world.worded) book.decide('worded', { id: `${w.id}:${w.kind}`, what: w.name, why: t(`orbisTransfer.worded.${w.kind}`) });
  book.decide('viewpoint', { id: 'viewpoint', what: world.title });
  if (world.audience === '') book.decide('audience', { id: 'audience', what: world.title });
  for (const x of world.terms) book.lexicon({ id: x.id, what: x.name });

  const refs = Object.fromEntries([...world.towers, ...world.questions].filter((x) => x.ref !== '').map((x) => [x.ref, x.id]));
  return { from: world.library, handle, title: world.title, language: world.language, complete: options.onlyComplete === true, documents, mapping, prints, refs, pictures, report: book.done() };
}

/* -- Small pieces ------------------------------------------------------------------------------------------------------------------- */

const says = (s: EarlierSlide): boolean => s.text.trim() !== '' || s.drawing !== undefined || s.pictures.length > 0;
function unrepeated(list: readonly EarlierSlide[]): EarlierSlide[] {
  const seen = new Set<string>();
  return list.filter((s) => { const key = slideKey(s); if (seen.has(key)) return false; seen.add(key); return true; });
}

/** The title stood above the slide; here it is its first line. */
function withTitle(s: EarlierSlide): string {
  const first = plainText(s.text.split('\n')[0] ?? '', true).trim();
  if (s.title.trim() === '' || first === plainText(s.title, false).trim()) return s.text;
  return `## ${s.title.trim()}\n\n${s.text}`.trim();
}

/** `gravity/first-law` → "First law". */
function titleFrom(group: string): string {
  const last = (group.split('/').pop() ?? group).replace(/[-_]+/g, ' ').trim() || group;
  return last.charAt(0).toLocaleUpperCase() + last.slice(1);
}

/** The signs of a document without its marks for the author, so that words of the app never count as a change. */
const sign = (doc: unknown): string => {
  const plain = (v: unknown): unknown => (Array.isArray(v) ? v.map(plain) : isObject(v) ? Object.fromEntries(Object.entries(v).filter(([k]) => !k.startsWith('//')).map(([k, x]) => [k, plain(x)])) : v);
  const text = stable(plain(doc));
  return `${hashOf(text)}${hashOf(`${text.length}|${text}`)}`;
};

/** What belongs to other places of the format, or is told in words by `marksOf` and `shown`. */
const SILENT = new Set([...Object.keys(ASK_ELSEWHERE), 'fact', 'share', 'use', 'scope', 'owner', 'core', 'evidence', 'alwaysAsk', 'show']);
const isNo = (v: unknown): boolean => v === false || v === 'false';
const isYes = (v: unknown): boolean => v === true || v === 'true';

/** What the author said about a question that Orbis has no place for, in words. */
function marksOf(q: EarlierQuestion): string[] {
  const { data } = q, out: string[] = [];
  if (isNo(data.evidence)) out.push(t('orbisTransfer.field.evidence'));
  if (isYes(data.core)) out.push(t('orbisTransfer.field.core'));
  if (isYes(data.alwaysAsk)) out.push(t('orbisTransfer.field.alwaysAsk'));
  if (trimmed(data.share) !== '') out.push(t('orbisTransfer.field.share', { name: trimmed(data.share) }));
  if (trimmed(data.fact) !== '') out.push(t('orbisTransfer.field.fact', { name: trimmed(data.fact) }));
  const tags = uniq((Array.isArray(data.tags) ? data.tags : [data.tags]).map((x) => trimmed(isObject(x) ? x.value : x)).filter((x) => x !== ''));
  if (tags.length > 0) out.push(t('orbisTransfer.field.tags', { names: tags.join(', ') }));
  return out;
}

/** The question as Orbis asks it, and the fields it has no place for. `shown`: today only `now` of `all` pairs or options stand on one card. */
export function askOf(q: Pick<EarlierQuestion, 'data'>): { readonly ask: Json; readonly lost: readonly string[]; readonly shown: { readonly now: number; readonly all: number } | null } {
  const form = trimmed(q.data.form) || 'text';
  const known = new Set([...ASK_SHARED, ...(QUESTION_TYPES.find((x) => x.form === form)?.fields ?? []).filter((f) => f !== 'tags')]);
  const ask: Json = { form };
  const lost: string[] = [];
  for (const [key, value] of Object.entries(q.data)) {
    if (key === 'form' || empty(value) || SILENT.has(key)) continue;
    if (known.has(key)) ask[key] = value; else if (!QUESTION_TYPES.some((x) => (x.fields as readonly string[]).includes(key))) lost.push(key);
  }
  /* A drawing kept as text is one here as well, only readable. */
  if (typeof ask.drawing === 'string' && ask.drawing.trim().startsWith('{')) { try { ask.drawing = JSON.parse(ask.drawing) as unknown; } catch { /* `faultsOf` says it. */ } }
  const all = form === 'match' ? pairsOf(q.data).length : form === 'many' ? choicesOf(q.data).options.length : 0;
  const now = all < 3 ? null : showOf(q.data, all);
  return { ask, lost, shown: now === null ? null : { now, all } };
}

/* -- Again, later ---------------------------------------------------------------------------------------------------------------------- */

export interface Difference { readonly id: string; readonly kind: Print['kind']; readonly name: string; readonly what: 'added' | 'changed' | 'gone' }
/** What is different in the earlier world since `before` was taken. */
export function compare(before: Readonly<Record<string, Print>>, now: Readonly<Record<string, Print>>): Difference[] {
  const out: Difference[] = [];
  for (const [id, p] of Object.entries(now)) { const was = before[id]; if (was === undefined || was.sign !== p.sign) out.push({ id, kind: p.kind, name: p.name, what: was === undefined ? 'added' : 'changed' }); }
  for (const [id, p] of Object.entries(before)) if (now[id] === undefined) out.push({ id, kind: p.kind, name: p.name, what: 'gone' });
  return out;
}
