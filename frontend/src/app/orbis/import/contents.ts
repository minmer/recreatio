/**
 * ORBIS IMPORT — WHAT STANDS IN THE TOWERS the documents speak of: slides, entrances, questions, bridges, what a tower rests on. Everything named
 * has its number by now (`apply.ts`), so references are looked up here, each missing one at its place.
 */

import type { BridgeContent, EntranceContent, QuestionContent, Slide, TowerContent } from '../content/content';
import { towerOf } from '../core/ids';
import type { RegionId, TowerId } from '../core/types';
import { mergeRegion, partsOf } from '../world/stack';
import type { WorldTowerContent } from '../world/world';
import type { Apply } from './apply';
import { arrange, pair } from './arrange';
import { GONE } from './names';
import { Questions } from './question';
import type { DocSlide, DocTower, InTower } from './shape';
import { hiddenFrom } from './state';

interface Numbered { readonly n: number; readonly name: string }
type NamedDoc = { readonly name: string; readonly was?: string; readonly at: string };

export class Contents {
  /** Regions beneath, opened once each. */
  private readonly beneath = new Map<RegionId, Promise<ReadonlyMap<TowerId, WorldTowerContent>>>();

  constructor(private readonly a: Apply) {}

  async run(): Promise<void> {
    for (const [id, { doc, d }] of this.a.towers) await this.tower(id, doc, d);
    if (this.a.unseen !== null) await this.finishMadeUp();
  }

  /** What was only made up for checking has to look like a tower, or the rest of the world would fall away with it. */
  private async finishMadeUp(): Promise<void> {
    const { model, madeUp, partial } = this.a;
    for (const id of [...madeUp, ...partial]) {
      const row = model.rows.get(id);
      if (row === undefined) continue;
      const content = await model.content(id);
      model.rows.set(id, { ...row, ways: row.ways.length === 0 ? [[model.newInner()]] : row.ways, groups: content.groups.map((g) => g.n) });
      if (partial.has(id)) continue;
      model.contents.set(id, { ...content, questions: content.groups.map((g): QuestionContent => ({ n: g.n, name: g.name, direct: [`${id}#${g.n}`], covers: [], mistakes: [], ask: {} })) });
    }
  }

  /** What the lower layers say about a tower. */
  private async below(id: TowerId): Promise<WorldTowerContent | null> {
    const { world, L, state } = this.a.model;
    const t = world.towers.get(id);
    if (t === undefined || this.a.model.isOwn(id)) return null;
    let region = this.beneath.get(t.region);
    if (region === undefined) this.beneath.set(t.region, region = (async () => mergeRegion(world, t.region, await Promise.all(partsOf(world, t.region).filter((p) => p.layer !== L).map(async ({ layer, entry }) =>
      ({ layer, packs: await Promise.all(entry.packs.map((ref) => state.file(layer, ref, 'pack'))) })))).towers)());
    return (await region).get(id) ?? null;
  }

  private async tower(id: TowerId, doc: number, d: DocTower): Promise<void> {
    const { a } = this;
    const { model, report } = a;
    const say = a.say(doc);
    const had = await model.content(id);
    const below = await this.below(id);
    const path = (key: InTower): string => `${d.remove?.at ?? ''}.${key}`;

    /** One list of the document laid onto the one stored. */
    const lay = async <D extends NamedDoc, X extends Numbered>(key: InTower, old: readonly X[], said: readonly D[] | undefined, lower: readonly { readonly name: string }[], make: (one: D, before: X | undefined, n: number) => Promise<X | null>): Promise<readonly X[]> => {
      const out = d.remove?.[key] ?? [];
      const byName = new Map(old.map((x) => [x.name, x]));
      out.forEach((name, i) => {
        if (byName.has(name)) return;
        if (lower.some((x) => x.name === name)) say.error(`${path(key)}[${i}]`, 'baseRemove', { name });
        else if (a.unseen === null) say.warn(`${path(key)}[${i}]`, 'nothingToRemove', { name }); else a.unseen.add(name);
      });
      const items = (said ?? []).filter((one) => {
        if (out.includes(one.name)) say.error(one.at, 'bothWays', { name: one.name });
        if (byName.has(one.name) || !lower.some((x) => x.name === one.name)) return true;
        say.error(one.at, 'baseItem', { name: one.name, tower: d.name });
        return false;
      });
      const before = pair(byName, items.map((one) => ({ doc, d: one })), report);
      const made: X[] = [];
      for (const [i, one] of items.entries()) { const x = await make(one, before[i], before[i]?.n ?? model.newInner()); if (x !== null) made.push(x); else if (before[i] !== undefined) made.push(before[i]!); }
      return arrange(old.filter((x) => !out.includes(x.name)), made, (x) => x.n);
    };

    /* -- Slides: a name stands once in a tower, whether at its core, in an entrance or on a bridge. ---------- */
    const slidesHad: Slide[] = [...had.slides, ...had.entrances.flatMap((e) => e.slides), ...had.bridges.flatMap((b) => b.slides)];
    const slidesSaid: DocSlide[] = [...(d.slides ?? []), ...(d.entrances ?? []).flatMap((e) => e.slides ?? []), ...(d.bridges ?? []).flatMap((b) => b.slides ?? [])];
    const slidesBelow = below === null ? [] : [...below.slides, ...below.entrances.flatMap((e) => e.slides), ...below.bridges.flatMap((b) => b.slides)];
    const firstAt = new Map<string, string>();
    for (const s of slidesSaid) { const first = firstAt.get(s.name); if (first !== undefined && first !== s.at) say.error(s.at, 'twice', { name: s.name, first }); else firstAt.set(s.name, s.at); }
    const made = new Map<string, Slide>();
    const all = await lay('slides', slidesHad, slidesSaid.filter((s) => firstAt.get(s.name) === s.at), slidesBelow, async (s, old, n) => { const slide = await this.slide(s, old, n, doc, id); made.set(s.at, slide); return slide; });
    const left = new Set(all.map((s) => s.n));
    const claimed = new Set([...made.values()].map((s) => s.n));
    const slidesOf = (old: readonly Slide[], said: readonly DocSlide[] | undefined): readonly Slide[] => {
      const named = (said ?? []).flatMap((s) => made.get(s.at) ?? []);
      return arrange(old.filter((s) => left.has(s.n) && (!claimed.has(s.n) || named.some((x) => x.n === s.n))), named, (s) => s.n);
    };

    const entrances = await lay('entrances', had.entrances, d.entrances, below?.entrances ?? [], async (e, old, n): Promise<EntranceContent> => {
      const needs = e.needs === undefined ? old?.needs ?? [] : await this.needs(e.needs, `${e.at}.needs`, doc, old?.needs ?? []);
      const title = e.title === null ? undefined : e.title ?? old?.title;
      a.places.set(`${id} entrance ${n}`, { doc, path: e.at });
      return { n, name: e.name, ...(title === undefined ? {} : { title }), needs, slides: slidesOf(old?.slides ?? [], e.slides) };
    });
    const bridges = await lay('bridges', had.bridges, d.bridges, below?.bridges ?? [], async (b, old, n): Promise<BridgeContent | null> => {
      if (b.to === undefined && old === undefined) say.error(`${b.at}.to`, 'missing', { field: 'to' });
      const to = b.to === undefined ? old?.to ?? null : b.to === `${GONE}${old?.to}` ? old!.to : a.tower(doc, b.to, `${b.at}.to`);
      return to === null ? null : { n, name: b.name, to, slides: slidesOf(old?.slides ?? [], b.slides) };
    });
    const maker = new Questions(say, (ref, here, at) => a.group(doc, ref, here, at), (g, here) => a.names.groupName(g, here), a.world.language);
    const questions = await lay('questions', had.questions, d.questions, below?.questions ?? [], async (q, old, n): Promise<QuestionContent | null> => {
      a.places.set(model.isOwn(id) ? `${id}?${n}` : `${id}?${model.L}:${n}`, { doc, path: q.at });
      return maker.make(q, old, n, id);
    });

    const rests = d.rests === undefined ? had.rests : d.rests.map((r) => { this.shelf(r.on, `${r.at}.on`, doc, 'error'); return { on: r.on, ...(r.place ? { place: r.place } : {}), ...(r.role ? { role: r.role } : {}) }; });
    /* Asked again: while references were looked up, groups may have been made up for checking. */
    const { groups } = await model.content(id);
    const content: TowerContent = {
      id, slides: slidesOf(had.slides, d.slides), entrances: entrances.map((e) => (d.entrances?.some((x) => x.name === e.name) ? e : { ...e, slides: slidesOf(e.slides, undefined) })), groups, questions,
      bridges: bridges.map((b) => (d.bridges?.some((x) => x.name === b.name) ? b : { ...b, slides: slidesOf(b.slides, undefined) })), ...(rests === undefined || rests.length === 0 ? {} : { rests })
    };
    model.contents.set(id, content);
    const ways = entrances.map((e): readonly [number, ...TowerId[]] => [e.n, ...e.needs]);
    const row = model.rows.get(id);
    if (row !== undefined) model.rows.set(id, { ...row, ways, groups: groups.map((g) => g.n) });
    else if (ways.length > 0 || groups.length > 0) model.rows.set(id, { id, name: '', title: '', ways, groups: groups.map((g) => g.n), x: 0, y: 0, height: model.world.towers.get(id)?.height ?? 0, minutes: 0 });

    this.check(id, doc, d, content, (below?.slides.length ?? 0) + content.slides.length);
  }

  /** What a tower needs to be one (order 4.1, 4.2). */
  private check(id: TowerId, doc: number, d: DocTower, content: TowerContent, core: number): void {
    const { report, partial, model } = this.a;
    if (partial.has(id)) return;
    if (model.isOwn(id)) {
      if (content.entrances.length === 0 && !report.has(doc, `${d.at}.entrances`)) report.error(doc, `${d.at}.entrances`, 'noEntrance', { name: d.name });
      if (content.groups.length === 0 && !report.has(doc, `${d.at}.groups`)) report.error(doc, `${d.at}.groups`, 'noGroup', { name: d.name });
    }
    if (core > 0) return;
    for (const e of content.entrances) if (e.slides.length === 0) report.error(doc, d.entrances?.find((x) => x.name === e.name)?.at ?? d.at, 'entranceEmpty', { name: e.name });
  }

  private async needs(refs: readonly string[], path: string, doc: number, had: readonly TowerId[]): Promise<TowerId[]> {
    const out: TowerId[] = [];
    for (const [i, ref] of refs.entries()) {
      const kept = ref.startsWith(GONE) && had.includes(ref.slice(GONE.length)) ? ref.slice(GONE.length) : null;
      if (kept !== null) this.a.report.warn(doc, `${path}[${i}]`, 'goneKept', { ref });
      const id = kept ?? this.a.tower(doc, ref, `${path}[${i}]`);
      if (id !== null && !out.includes(id)) out.push(id);
    }
    return out;
  }

  private async slide(s: DocSlide, old: Slide | undefined, n: number, doc: number, here: TowerId): Promise<Slide> {
    let groups = s.groups === undefined ? old?.groups ?? [] : [];
    for (const [i, ref] of (s.groups ?? []).entries()) {
      const kept = ref.startsWith(GONE) ? old?.groups?.find((g) => g === ref.slice(GONE.length)) : undefined;
      if (kept !== undefined) { this.a.report.warn(doc, `${s.at}.groups[${i}]`, 'goneKept', { ref }); groups = [...groups, kept]; continue; }
      const id = await this.a.group(doc, ref, here, `${s.at}.groups[${i}]`);
      if (id !== null && towerOf(id) !== here) this.a.report.error(doc, `${s.at}.groups[${i}]`, 'missingGroup', { name: ref }); else if (id !== null && !groups.includes(id)) groups = [...groups, id];
    }
    const text = s.text ?? old?.text ?? '';
    const drawing = s.drawing === undefined ? old?.drawing : s.drawing ?? undefined;
    let image = s.image === null ? undefined : old?.image;
    if (s.image != null) { if (image === undefined) this.a.report.warn(doc, `${s.at}.image`, 'pictureMissing', { name: s.name }); else if (s.image.alt !== undefined) image = { ...image, alt: s.image.alt }; }
    if (old === undefined && s.text === undefined && drawing === undefined) this.a.report.error(doc, `${s.at}.text`, 'missing', { field: 'text' });
    for (const words of typeof text === 'string' ? [text] : Object.values(text)) {
      for (const [, on] of words.matchAll(/!?\[\[?[^\]|\n]*\|([a-z0-9-]+:(?!\/\/)[^\],|\s]+)/g)) this.shelf(on!, `${s.at}.text`, doc, 'warn');
    }
    return { n, name: s.name, text, ...(groups.length === 0 ? {} : { groups }), ...(drawing === undefined ? {} : { drawing }), ...(image === undefined ? {} : { image }) };
  }

  /** `lex:term` names a shelf of this world or of one beneath it. */
  private shelf(on: string, path: string, doc: number, level: 'error' | 'warn'): void {
    const { world, model, report, unseen } = this.a;
    /* The own shelf first, then those of the nearest layer beneath. */
    const shelves = [...world.shelves, ...[...model.world.layers].reverse().filter((l) => l.id !== model.L).flatMap((l) => l.world.shelves)];
    const known = [...new Set(shelves.map((s) => s.name))];
    const at = on.indexOf(':');
    const shelf = at < 0 ? '' : on.slice(0, at);
    if (known.includes(shelf) && on.length > at + 1) {
      if (!this.a.hiddenShelves.has(shelf) && hiddenFrom(model.state, shelves.find((s) => s.name === shelf)!.library)) report.error(doc, path, 'hiddenReference', { on, name: shelf });
      return;
    }
    if (unseen !== null && at > 0 && on.length > at + 1) { unseen.add(`${shelf}:`); return; }
    if (level === 'error') report.error(doc, path, 'noShelf', { on, known: known.join(', ') || '—' }); else report.warn(doc, path, 'shelfUnknown', { on, known: known.join(', ') || '—' });
  }
}
