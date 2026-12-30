/**
 * TRANSFER INTO ORBIS — READING AN EARLIER WORLD (a knowledge base with towers) as plain data. It uses the readers the earlier world itself
 * uses (map, paths, slides, pictures), changes nothing and decides nothing: what becomes of it stands in `map.ts`.
 *
 * What Orbis cannot hold inside a text (links into the knowledge base, passages, sources) is written out in words here, because only here the
 * names are known; every such place is counted in `Earlier.worded`.
 */

import { choiceAsk, type Flow } from '../../cogita/flow';
import type { GraphNode } from '../../cogita/graph';
import { contentLangOf } from '../../cogita/lang';
import { readUse } from '../../cogita/modeWords';
import { publicEntity } from '../../cogita/publish';
import { questionWithKits, resolveQuestionGraphic } from '../../cogita/questionGraphic';
import { fieldsOf, labelOf as writtenLabel, type Entity, type MediaRef } from '../../cogita/schema';
import { slideDrawingText } from '../../cogita/SlideDrawing';
import { slideGraphicOf } from '../../cogita/slideGraphics';
import { slideText } from '../../cogita/slideText';
import type { CogitaLibrary } from '../../cogita/store';
import type { AreaSpacing } from '../../cogita/spacing';
import { isImageMime, mediaDocOf, readStepMedia, shownSlideOf } from '../../cogita/story/storyCore';
import { baseWorldViewOf } from '../../cogita/classes/subWorld';
import { readView } from '../../cogita/views';
import { inputOnce, worldOnce } from '../../cogita/worldmap/mapCore';
import { crossText } from '../../cogita/worlds/outerRefs';
import { shownEntries } from '../../cogita/worldmap/wmGraph';
import { flowsOf, placeKindsOf } from '../../cogita/worldmap/wmInput';
import type { World } from '../../cogita/worldmap/wmTypes';
import { rgInputOf } from '../../cogita/worldmap/regions/rgBuild';
import { readMapHints, type RegionHint } from '../../cogita/worldmap/regions/rgHints';
import { isObject, str, trimmed } from '../../core/jsonKit';
import { mapRefTokens, plainText } from '../../library/libraryMarkup';
import { pointOf } from '../../library/placeLink';
import { calmly, type Told } from './calm';

/* -- What is read --------------------------------------------------------------------------------------------------- */

export interface EarlierPicture { readonly key: string; readonly ref: MediaRef; readonly mime: string; readonly alt: string }
export type LeftMedia = 'audio' | 'music' | 'video' | 'file' | 'pictureWithoutFile' | 'board' | 'pagePicture';

export interface EarlierSlide {
  /** The entry of the slide; `''`: the step wrote its words itself. */
  readonly id: string;
  readonly title: string;
  readonly text: string;
  readonly drawing?: Readonly<Record<string, unknown>>;
  readonly pictures: readonly EarlierPicture[];
  readonly left: readonly LeftMedia[];
  /** The tower this slide itself points to. */
  readonly tower?: string;
}

export type StopWhy = 'story' | 'laboratory' | 'lesson' | null;
export interface EarlierQuestion {
  readonly id: string;
  readonly ref: string;
  readonly label: string;
  /** Its fields, words written out, pictures composed. */
  readonly data: Readonly<Record<string, unknown>>;
  readonly towers: readonly string[];
  readonly group: string;
  /** Questions a right answer to this one proves: written by the author, or because it asks for the same facts and more. */
  readonly covers: readonly string[];
  readonly facts: readonly string[];
  /** Questions and towers that come before it. */
  readonly needs: readonly string[];
  readonly explain: readonly string[];
  /** Not asked in the towers: it belongs to a story, a laboratory, a lesson. */
  readonly bound: StopWhy;
}

export interface EarlierTower {
  readonly id: string;
  readonly ref: string;
  readonly title: string;
  readonly needs: readonly string[];
  /** Needs that lie in another world. */
  readonly outer: readonly string[];
  /** The areas around it, the nearest first. */
  readonly areas: readonly string[];
  /** What the entry itself says, as a slide. */
  readonly own: EarlierSlide | null;
}

export interface EarlierRegion { readonly key: string; readonly title: string; readonly question: string; readonly parent: string | null; readonly towers: readonly string[] }

export type WayItem =
  | { readonly slide: EarlierSlide }
  | { readonly question: string }
  /** What another path explains on the way (a detour). */
  | { readonly aside: string; readonly slides: readonly EarlierSlide[] };
export interface EarlierWay {
  readonly id: string;
  readonly ref: string;
  readonly name: string;
  /** What the unit of this path requires. */
  readonly needs: readonly string[];
  /** The tower the path as a whole belongs to, if it says one. */
  readonly tower?: string;
  readonly items: readonly WayItem[];
}
/** What a path shows after a wrong answer. `tag`: only after this mistake. */
export interface EarlierHelp { readonly question: string; readonly tag: string; readonly slides: readonly EarlierSlide[] }

export type StayCode =
  | 'stories' | 'laboratories' | 'lessons' | 'boards' | 'templates' | 'lessonPaths' | 'presentations' | 'roads' | 'conditions' | 'rewards' | 'views' | 'tests';
export interface Named { readonly id: string; readonly name: string }

export interface Earlier {
  readonly library: string;
  readonly handle: string;
  readonly title: string;
  readonly language: string;
  readonly audience: string;
  /** What the author chose for everybody: the same in the new world, else what is known there would fade at another pace. */
  readonly spacing?: AreaSpacing;
  /** The foundations first. */
  readonly towers: readonly EarlierTower[];
  /** Regions the author named, the outer ones first; empty: none are named, the areas of the towers count. */
  readonly regions: readonly EarlierRegion[];
  readonly areaTitles: Readonly<Record<string, string>>;
  readonly questions: readonly EarlierQuestion[];
  readonly ways: readonly EarlierWay[];
  readonly help: readonly EarlierHelp[];
  /** Slides by entry, for questions that name what explains them. */
  readonly slides: Readonly<Record<string, EarlierSlide>>;
  /** Circles of needs in the earlier world, by tower ids. */
  readonly circles: readonly (readonly string[])[];
  readonly stays: Readonly<Partial<Record<StayCode, readonly Named[]>>>;
  /** Definitions and terms, which belong into a Lexicon. */
  readonly terms: readonly Named[];
  /** Where a link, a source or a passage became plain words. */
  readonly worded: readonly { readonly id: string; readonly name: string; readonly kind: 'link' | 'source' | 'passage' }[];
  /** Where something that looks like a reference stayed as it is written: it leads to no entry, or it stands in an answer. */
  readonly unresolved: readonly { readonly id: string; readonly name: string; readonly signs: readonly string[] }[];
}

/* -- Small readers -------------------------------------------------------------------------------------------------- */

/** One path is never read as more than this many ways. */
export const WAYS_MAX = 6;
const STEPS_MAX = 2000;
const DEPTH_MAX = 3;

const strings = (v: unknown): string[] => (Array.isArray(v) ? v : [v]).map((x) => trimmed(isObject(x) ? x.value : x)).filter((x) => x !== '');
const uniq = <X>(xs: readonly X[]): X[] => [...new Set(xs)];
/** Texts a learner only reads: here a reference may become words. */
const TOLD_FIELDS = new Set(['prompt', 'feedback', 'hints', 'explanation', 'leftLabel', 'rightLabel', 'goal', 'task']);
/** What is compared with an answer, letter by letter: never touched. */
const ANSWER_FIELDS = new Set(['answers', 'options', 'correct', 'left', 'right', 'items', 'extra', 'alternatives', 'back', 'choices']);

/**
 * The text with every reference into the earlier world as words. Code and formulas stay as they are, and so does `[@…]` that leads to no entry
 * (`a[@id]`, `[@Component]`): `open` hears of it.
 */
function wordsFor(lib: CogitaLibrary, noted: (kind: 'link' | 'source' | 'passage') => void, open: (sign: string) => void): (text: string) => string {
  const entityOf = (token: string): Entity | undefined => { const id = lib.resolve(token); return id === undefined ? undefined : lib.entity(id); };
  const nameOf = (token: string): string => { const e = entityOf(token); return e === undefined ? token.replace(/^@+/, '') : writtenLabel(e, lib.look); };
  const items = (inside: string): string => inside.split(';').map((one) => {
    const m = /@([^\s,;\]]+)\s*(?:,\s*(.*))?$/s.exec(one.trim());
    return m === null ? one.trim() : [nameOf(m[1]!), (m[2] ?? '').trim()].filter((x) => x !== '').join(', ');
  }).join('; ');
  /** Every name in it is an entry. */
  const leads = (inside: string): boolean => {
    const tokens: string[] = [];
    mapRefTokens(`[${inside}]`, (token) => { tokens.push(token); return token; });
    return tokens.length > 0 && tokens.every((token) => entityOf(token) !== undefined);
  };
  const line = (text: string): string => {
    let out = text;
    /* A place named by an entry: its coordinates, else only the word. */
    out = out.replace(/\[\[([^\]|]+)\|map:@([^\]\s]+)\]\]/g, (_all, word: string, token: string) => {
      const e = entityOf(token), at = e === undefined ? null : pointOf(e.data);
      noted('link');
      return at === null ? word : `[[${word}|map:${at[0]},${at[1]}]]`;
    });
    out = out.replace(/\[\[([^\]]+?)\|@{1,2}[^\]]+\]\]/g, (_all, word: string) => { noted('link'); return word; });
    out = out.replace(/!\[(@[^\]]+)\]/g, (all, inside: string) => {
      if (!leads(inside)) { open(all); return all; }
      noted('passage');
      const m = /^@([^\s,;\]]+)/.exec(inside), e = m === null ? undefined : entityOf(m[1]!);
      const said = e === undefined ? '' : plainText(str(e.data.text) || str(e.data.body), false).trim();
      return said === '' ? items(inside) : `> ${said.split('\n').join('\n> ')}\n>\n> ${items(inside)}`;
    });
    /* Not after "!", "^", "\\" or inside a gap ("[[@Input]]"). */
    return out.replace(/\[(@[^\]]+)\](?!\()/g, (all, inside: string, at: number, whole: string) => {
      if (at > 0 && '!^\\['.includes(whole[at - 1]!)) return all;
      if (!leads(inside)) { open(all); return all; }
      noted('source');
      return `^[${items(inside)}]`;
    });
  };
  return (text) => {
    if (!text.includes('@') && !text.includes('|')) return text;
    return text.split(/(^(?:```|~~~)[\s\S]*?^(?:```|~~~)[^\n]*$|\$\$[\s\S]*?\$\$|\$[^$\n]+\$|`[^`\n]+`)/m).map((part, i) => (i % 2 === 1 ? part : line(part))).join('');
  };
}

/* -- The reading --------------------------------------------------------------------------------------------------- */

/** READ AN EARLIER WORLD, in short pieces. `name`: what the collection is called. Reads only; everything it returns is plain data. */
export async function readEarlier(lib: CogitaLibrary, name: string, told?: Told): Promise<Earlier> {
  const pause = calmly(told);
  const { cards } = await lib.cards();
  await pause(0.05);
  const viewId = baseWorldViewOf(lib);
  const view = viewId === null ? undefined : lib.docs('view').find((d) => d.id === viewId);
  const input = inputOnce(lib, cards, view === undefined ? [] : placeKindsOf(readView(view.data)));
  await pause(0.1);
  const world: World = worldOnce(input);
  await pause(0.15);
  const settings = lib.settingsEntry()?.data ?? {};
  const hints = readMapHints(settings.mapHints);
  const refOf = (id: string): string => str(lib.entry(id)?.data._ref);
  const isTower = (id: string): boolean => world.places.has(id);
  const labelOf = (id: string): string => { const e = lib.entity(id); return e === undefined ? world.entries.get(id)?.label ?? id : writtenLabel(e, lib.look); };

  const worded = new Map<string, { id: string; name: string; kind: 'link' | 'source' | 'passage' }>();
  const open = new Map<string, { id: string; name: string; signs: Set<string> }>();
  const leave = (id: string, label: string, sign: string): void => { const had = open.get(id); if (had === undefined) open.set(id, { id, name: label, signs: new Set([sign]) }); else had.signs.add(sign); };
  const say = (id: string, label: string) => wordsFor(lib, (kind) => { if (!worded.has(`${kind} ${id}`)) worded.set(`${kind} ${id}`, { id, name: label, kind }); }, (sign) => leave(id, label, sign));
  /** An answer in which today's app would see a reference to an entry: it stays, and is named. */
  const refersIn = (text: string): boolean => { let found = false; wordsFor(lib, () => { found = true; }, () => undefined)(text); return found; };

  /* Slides. */
  const lookup = (ref: string) => lib.namedGraphic(ref);
  const slideOf = (id: string, config: Readonly<Record<string, unknown>>): EarlierSlide | null => {
    const entity = id === '' ? undefined : lib.entity(lib.resolve(id) ?? id);
    const open = entity === undefined ? null : publicEntity(lib, entity);
    const title = open?.label ?? trimmed(config.title);
    const shown = open === null ? null : slideText(open, lib);
    const own = trimmed(config.text);
    const raw = [shown?.text ?? open?.fields.filter((f) => f.text.trim() !== '' && f.text.trim() !== title.trim() && f.type !== 'ref').map((f) => `**${f.label}:** ${f.text}`).join('\n\n') ?? '', own].filter((x) => x.trim() !== '').join('\n\n');
    const left: LeftMedia[] = [];
    const pictures: EarlierPicture[] = [];
    const media = readStepMedia(config, entity?.data ?? null);
    if (media.audio !== undefined || media.sync !== undefined) left.push('audio');
    if (typeof media.music === 'string') left.push('music');
    if (media.video !== undefined) left.push('video');
    const picture = (ref: MediaRef, mime: string, alt: string): void => { if (!pictures.some((p) => p.key === ref.file)) pictures.push({ key: ref.file, ref, mime, alt }); };
    if (media.image !== undefined) {
      const doc = mediaDocOf(lib, media.image);
      if (doc?.file === undefined || !isImageMime(doc.mime)) left.push('pictureWithoutFile');
      else picture(doc.file as unknown as MediaRef, doc.mime, media.alt ?? doc.name);
    }
    for (const one of shown?.blocks === true ? [] : open?.media ?? []) {
      const mime = one.mime ?? '';
      if (one.type === 'image' || isImageMime(mime)) picture(one, mime === '' ? 'image/jpeg' : mime, one.name ?? title);
      else left.push(one.type === 'audio' ? 'audio' : one.type === 'video' ? 'video' : 'file');
    }
    const value = config.drawing;
    const graphic = value === undefined ? null : slideGraphicOf(value, lookup, () => slideDrawingText(value, open), (d) => lib.withKits(d));
    let drawing = graphic?.raw as Record<string, unknown> | undefined;
    if (drawing !== undefined && isObject(drawing.scene)) { left.push('board'); drawing = undefined; }
    if (drawing !== undefined && JSON.stringify(drawing).includes('page-image:')) left.push('pagePicture');
    if (raw.trim() === '' && drawing === undefined && pictures.length === 0 && left.length === 0) return null;
    const about = entity === undefined ? [] : uniq((world.entries.get(entity.id)?.refs ?? []).filter((r) => r.prerequisite === undefined && r.part === undefined && isTower(r.to)).map((r) => r.to));
    const tower = entity !== undefined && isTower(entity.id) ? entity.id : about.length === 1 ? about[0] : undefined;
    return {
      id: entity?.id ?? '', title, text: say(entity?.id ?? id, title)(raw).trim(), pictures, left: uniq(left),
      ...(drawing === undefined ? {} : { drawing }), ...(tower === undefined ? {} : { tower })
    };
  };
  const slides: Record<string, EarlierSlide> = {};
  const keep = (id: string): void => { const real = lib.resolve(id) ?? id; if (slides[real] === undefined) { const s = slideOf(real, {}); if (s !== null) slides[real] = s; } };

  /* Questions. */
  const cardsOf = new Map<string, typeof cards[number][]>();
  for (const c of cards) if (c.template === undefined) { const q = c.question.split(':')[0]!; const had = cardsOf.get(q); if (had === undefined) cardsOf.set(q, [c]); else had.push(c); }
  const isQuestion = (e: Entity): boolean => e.kinds.some((k) => k === 'question' || lib.kind(k)?.system === 'question');
  const questions: EarlierQuestion[] = [];
  const mine = (id: string): boolean => lib.isOwn(id);
  const all = lib.learningEntities();
  for (const [i, e] of all.entries()) {
    await pause(0.15 + 0.4 * i / all.length);
    if (!isQuestion(e) || !mine(e.id)) continue;
    const refs = world.entries.get(e.id)?.refs ?? [];
    const named = (field: string): string[] => uniq(refs.filter((r) => r.field === field && !r.to.startsWith('@@')).map((r) => r.to));
    const asked = cardsOf.get(e.id) ?? [];
    const about = named('about');
    const places = uniq([...about.filter(isTower), ...asked.flatMap((c) => world.cardPlaces.get(c.key) ?? [])]);
    const scope = str(e.data.scope);
    const bound: StopWhy = scope === 'narrative' ? 'story' : scope === 'worksheet' ? 'laboratory' : scope === 'class' || readUse(e.data.use) === 'lesson' ? 'lesson' : null;
    const drawn = questionWithKits(resolveQuestionGraphic(e.data, lookup), (d) => lib.withKits(d));
    const label = writtenLabel(e, lib.look), words = say(e.id, label);
    const write = (v: unknown): unknown => (typeof v === 'string' ? words(v) : Array.isArray(v) ? v.map(write) : v);
    const look = (v: unknown): void => { if (typeof v === 'string') { if (refersIn(v)) leave(e.id, label, v); } else if (Array.isArray(v)) v.forEach(look); };
    for (const [k, v] of Object.entries(drawn)) if (ANSWER_FIELDS.has(k)) look(v);
    const data = Object.fromEntries(Object.entries(drawn).filter(([k]) => !k.startsWith('_')).map(([k, v]) => [k, TOLD_FIELDS.has(k) ? write(v) : v]));
    const explain = named('explain');
    explain.forEach(keep);
    questions.push({
      id: e.id, ref: refOf(e.id), label, data, towers: places, group: trimmed(e.data.group), covers: named('covers'),
      facts: uniq(asked.flatMap((c) => [...(c.facts ?? [])])), needs: named('needs'), explain, bound
    });
  }

  /* Towers. */
  const outerNames = (id: string): string[] => (world.places.get(id)?.outer ?? []).map(crossText);
  const areaTitles: Record<string, string> = {};
  const rgTowers = new Map(rgInputOf(world, (id) => str(lib.entry(id)?.data._part) || undefined, hints).towers.map((x) => [x.id, x] as const));
  const towers: EarlierTower[] = [];
  for (const [i, id] of world.order.entries()) {
    if (lib.entity(id) === undefined) continue;
    await pause(0.55 + 0.15 * i / world.order.length);
    const areas = rgTowers.get(id)?.areas ?? [];
    for (const a of areas) areaTitles[a] = labelOf(a);
    /* As the author wrote them: the map itself leaves out needs that close a circle. */
    const needs = uniq([...world.places.get(id)!.needs, ...world.requires(id).filter((n) => n !== id && isTower(n))]);
    towers.push({ id, ref: refOf(id), title: labelOf(id), needs, outer: outerNames(id), areas, own: slideOf(id, {}) });
  }

  /* Regions the author drew. */
  const regions: EarlierRegion[] = [];
  const region = (h: RegionHint, parent: string | null): void => {
    const key = `r${regions.length + 1}`;
    const named = new Set(h.towers.map((r) => lib.resolve(r) ?? r)), of = new Set(h.areas.map((a) => lib.resolve(a) ?? a));
    const inside = towers.filter((x) => { const part = rgTowers.get(x.id)?.part; return named.has(x.id) || x.areas.some((a) => of.has(a)) || (part !== undefined && of.has(part)); });
    regions.push({ key, title: h.name, question: h.question ?? '', parent, towers: inside.map((x) => x.id) });
    for (const one of h.regions) region(one, key);
  };
  for (const h of hints.regions) region(h, null);

  /* Paths. */
  const stays: Partial<Record<StayCode, Named[]>> = {};
  const stayed = new Set<string>();
  const stay = (code: StayCode, id: string, label: string): void => { const once = `${code} ${id} ${label}`; if (stayed.has(once)) return; stayed.add(once); (stays[code] ??= []).push({ id, name: label }); };
  const flows = flowsOf(lib);
  const byId = new Map(flows.map((f) => [f.id, f] as const));
  const firstTowerOf = new Map(questions.map((q) => [q.id, q.towers[0]] as const));
  const flowOf = (ref: unknown): Flow | undefined => { const r = trimmed(ref); return byId.get(r) ?? flows.find((f) => f.ref !== undefined && f.ref === r.replace(/^@/, '')) ?? byId.get(lib.byImportRef(r.replace(/^@/, ''), 'flow')?.id ?? ''); };
  const help = new Map<string, EarlierHelp>();
  const useOf = (id: string): string | null => readUse(lib.entity(id)?.data.use) ?? null;

  const towerOf = (f: Flow): string | undefined => {
    const unit = f.unit === undefined ? undefined : lib.resolve(f.unit) ?? f.unit;
    if (unit === undefined) return undefined;
    if (isTower(unit)) return unit;
    const to = uniq((world.entries.get(unit)?.refs ?? []).filter((r) => r.prerequisite === undefined && isTower(r.to)).map((r) => r.to));
    return to.length === 1 ? to[0] : undefined;
  };

  /** Every way through a path from its start, in the order a learner meets things; the right answer leads on. */
  const walk = (flow: Flow, from: string | null, seen: ReadonlySet<string>, depth: number, room: { left: number; steps: number }): WayItem[][] => {
    const items: WayItem[] = [];
    let at = from;
    const been = new Set(seen);
    const go = (id: string, ...outs: string[]): string | null => { for (const out of outs) { const to = flow.graph.edges.find((e) => e.from === id && e.out === out)?.to; if (to !== undefined) return to; } return null; };
    while (at !== null) {
      const node = flow.graph.nodes.find((n) => n.id === at);
      if (node === undefined || been.has(node.id) || room.steps <= 0) break;
      been.add(node.id);
      room.steps -= 1;
      const c = node.config;
      const entry = shownSlideOf(node) ?? shownEntries(node)[0] ?? '';
      const lessonOnly = readUse(c.use) === 'lesson' || (entry !== '' && useOf(entry) === 'lesson');
      if (lessonOnly) { stay('lessonPaths', node.id, flow.name); at = go(node.id, 'next', 'right', 'skip', 'done'); continue; }
      const show = (): void => { const s = slideOf(entry, c); if (s !== null) items.push({ slide: s }); };
      if (node.type === 'choice') {
        show();
        const ask = choiceAsk(c);
        const outs = (Array.isArray(c.options) ? c.options : []).flatMap((o, i) => { const to = go(node.id, `o${i}`); return to === null ? [] : [{ to, label: trimmed(isObject(o) ? o.label : o) }]; });
        if (outs.length === 0) { at = go(node.id, 'next'); continue; }
        if (typeof ask === 'string') stay('conditions', node.id, `${flow.name}: ${ask}`);
        const out: WayItem[][] = [];
        for (const one of outs) {
          if (out.length > 0 && room.left <= 0) { stay('roads', `${flow.id}:${one.to}`, `${flow.name}: ${one.label}`); continue; }
          if (out.length > 0) room.left -= 1;
          for (const rest of walk(flow, one.to, been, depth, room)) out.push([...items, ...rest]);
        }
        return out;
      }
      switch (node.type) {
        case 'question': {
          const q = lib.resolve(str(c.of) || str(c.card)) ?? str(c.of);
          if (c.remedial !== true) items.push({ question: q });
          for (const one of helpOf(flow, node, q)) help.set(`${one.question}:${one.tag}`, help.get(`${one.question}:${one.tag}`) ?? one);
          at = go(node.id, 'right', 'next', 'wrong');
          break;
        }
        case 'scene': {
          show();
          if (c.question === true) for (const q of strings(c.asks)) items.push({ question: lib.resolve(q) ?? q });
          at = go(node.id, ...(c.question === true ? ['right'] : []), 'next');
          break;
        }
        case 'condition': {
          const what = isObject(c.condition) ? c.condition : {};
          const teacher = what.type === 'mode' && JSON.stringify(what).includes('lesson');
          const alone = what.type === 'mode' && !teacher;
          if (what.type !== 'mode') stay('conditions', node.id, flow.name);
          at = alone ? go(node.id, 'yes', 'no') : go(node.id, 'no', 'yes');
          break;
        }
        case 'subflow': case 'each': {
          const other = flowOf(c.flow);
          const inner = other === undefined || depth >= DEPTH_MAX ? [] : walk(other, other.start, new Set(), depth + 1, { left: 0, steps: room.steps })[0] ?? [];
          items.push(...inner);
          at = go(node.id, 'next', 'done');
          break;
        }
        case 'detour': {
          const other = flowOf(c.flow);
          const inner = other === undefined || depth >= DEPTH_MAX ? [] : walk(other, other.start, new Set(), depth + 1, { left: 0, steps: room.steps })[0] ?? [];
          const told = inner.flatMap((i) => ('slide' in i ? [i.slide] : []));
          const about = other === undefined ? undefined : towerOf(other) ?? inner.map((i) => ('question' in i ? firstTowerOf.get(i.question) : 'slide' in i ? i.slide.tower : undefined)).find((x) => x !== undefined);
          if (told.length > 0 && about !== undefined) items.push({ aside: about, slides: told });
          at = go(node.id, 'done', 'skip', 'next');
          break;
        }
        case 'chapters': {
          (Array.isArray(c.chapters) ? c.chapters : []).forEach((_x, i) => { const to = go(node.id, `c${i}`); if (to !== null) items.push(...(walk(flow, to, been, depth, { left: 0, steps: room.steps })[0] ?? [])); });
          at = go(node.id, 'done');
          break;
        }
        case 'show': case 'line': case 'opening': case 'expand': show(); at = go(node.id, 'next'); break;
        case 'end': case 'return': case 'chapterEnd': case 'restart': case 'handoff': at = null; break;
        case 'explore': stay('tests', node.id, flow.name); at = go(node.id, 'done', 'next'); break;
        case 'review': stay('tests', node.id, flow.name); at = go(node.id, 'passed', 'notyet'); break;
        default: at = go(node.id, 'next', 'done');
      }
    }
    return [items];
  };
  /** The slides after a wrong answer, up to where the path goes on. */
  const helpOf = (flow: Flow, node: GraphNode, q: string): EarlierHelp[] => {
    const back = isObject(node.config._retry) ? node.config._retry : null;
    const starts: [string, string][] = flow.graph.edges.filter((e) => e.from === node.id && (e.out === 'wrong' || e.out.startsWith('wrong:'))).map((e) => [e.out === 'wrong' ? '' : e.out.slice(6), e.to]);
    if (back !== null && typeof back.to === 'string') starts.push(['', back.to]);
    if (back !== null && isObject(back.byTag)) for (const [tag, to] of Object.entries(back.byTag)) if (typeof to === 'string') starts.push([tag, to]);
    const on = flow.graph.edges.find((e) => e.from === node.id && e.out === 'right')?.to;
    const out: EarlierHelp[] = [];
    for (const [tag, start] of starts) {
      const told: EarlierSlide[] = [];
      let at: string | undefined = start;
      for (let n = 0; n < 12 && at !== undefined && at !== node.id && at !== on; n += 1) {
        const step = flow.graph.nodes.find((x) => x.id === at);
        const shown = step === undefined ? null : shownSlideOf(step);
        /* A help slide leads back; a road of its own is no help. */
        if (step === undefined || shown === null || step.type === 'choice') break;
        const s = slideOf(shown, step.config);
        if (s !== null) told.push(s);
        at = flow.graph.edges.find((e) => e.from === at && e.out === 'next')?.to;
      }
      if (told.length > 0 && !out.some((o) => o.tag === tag)) out.push({ question: q, tag, slides: told });
    }
    return out;
  };

  const ways: EarlierWay[] = [];
  for (const [i, f] of flows.entries()) {
    await pause(0.7 + 0.3 * i / flows.length);
    if (!mine(f.id)) continue;
    if (f.use === 'lesson') { stay('lessonPaths', f.id, f.name); continue; }
    const unit = f.unit === undefined ? undefined : lib.resolve(f.unit) ?? f.unit;
    const tower = towerOf(f);
    const needs = unit === undefined ? [] : uniq(world.requires(unit).filter(isTower));
    const found = walk(f, f.start, new Set(), 0, { left: WAYS_MAX - 1, steps: STEPS_MAX });
    found.forEach((items, i) => { if (items.length > 0) ways.push({ id: found.length === 1 ? f.id : `${f.id}#${i + 1}`, ref: f.ref ?? '', name: f.name, needs, ...(tower === undefined ? {} : { tower }), items }); });
  }

  /* What Orbis has no place for. */
  const docName = (d: { readonly id: string; readonly data: Record<string, unknown> }): string => trimmed(d.data.name) || trimmed(d.data.title) || d.id;
  const own = <K extends Parameters<CogitaLibrary['docs']>[0]>(kind: K) => lib.docs(kind).filter((d) => mine(d.id));
  for (const d of own('episode')) stay('stories', d.id, docName(d));
  for (const d of own('worksheet')) stay('laboratories', d.id, docName(d));
  for (const d of own('classsession')) stay('lessons', d.id, docName(d));
  for (const d of own('board')) stay('boards', d.id, docName(d));
  for (const d of own('reward')) stay('rewards', d.id, docName(d));
  for (const d of own('view')) if (d.id !== viewId) stay('views', d.id, docName(d));
  for (const d of own('flow')) if (trimmed(d.data.presentation) !== '' && !byId.has(d.id)) stay('presentations', d.id, docName(d));
  const built = new Set(cards.filter((c) => c.template !== undefined).map((c) => c.template!));
  for (const id of built) { const d = lib.docs('template').find((x) => x.id === id); stay('templates', id, d === undefined ? id : docName(d)); }

  const terms: Named[] = [];
  for (const e of all) {
    await pause(1);
    if (!mine(e.id) || isQuestion(e)) continue;
    const fields = fieldsOf(e, lib.look);
    const meaning = fields.some((f) => (f.role === 'definition' || f.glossary === 'meaning') && strings(e.data[f.key]).length > 0);
    if (meaning) terms.push({ id: e.id, name: writtenLabel(e, lib.look) });
  }

  return {
    library: lib.libraryId, handle: lib.settings().handle ?? '', title: name, language: contentLangOf(lib), audience: lib.settings().audience ?? '', ...(lib.settings().spacing === undefined ? {} : { spacing: lib.settings().spacing! }),
    towers, regions, areaTitles, questions, ways, help: [...help.values()], slides, circles: world.groups.map((g) => [...g]), stays, terms, worded: [...worded.values()],
    unresolved: [...open.values()].map((x) => ({ ...x, signs: [...x.signs] }))
  };
}
