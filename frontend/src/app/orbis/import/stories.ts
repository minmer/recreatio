/**
 * ORBIS IMPORT — THE STORIES OF THE DOCUMENTS (documentation/orbis/FORMAT.md, "Stories"), laid onto the stored ones. What is not named stays: a
 * story can come step by step, and its sounds later. `storyCheck.ts` says what is wrong with them.
 */

import { matchSync, parseVtt } from '../../cogita/story/sync';
import { newId } from '../../core/ids';
import { newFile } from '../content/change';
import { STORY_KIND, type FileRef, type StepType, type StoryEntry, type StoryFile, type StoryMedia, type StoryOption, type StoryStep, type StoryThings, type StoryWhen, type Words } from '../content/content';
import { SEEN } from '../content/story';
import { towerOf } from '../core/ids';
import type { Apply, Said } from './apply';
import { arrange, pair } from './arrange';
import { said, type Changes } from './changes';
import { Contents } from './contents';
import { goneIds, nameOf } from './filters';
import { isPath, kindAt, MEDIUM_MAX, mimeAt, pathOf } from './media';
import { GONE } from './names';
import { same } from './same';
import { nameFrom, WAYS, type Doc, type DocLinks, type DocMedium, type DocOption, type DocStep, type DocStory, type DocWhen } from './shape';
import { reviewStory } from './storyCheck';

const SEEN_FIELDS = ['title', 'text', 'speaker', 'drawing', 'image', 'alt', 'audio', 'piece', 'sync', 'music', 'video', 'rest'] as const;
/** What a step of each type may hold besides its name. */
export const FIELDS: Readonly<Record<StepType, readonly string[]>> = {
  show: [...SEEN_FIELDS, 'next'], line: [...SEEN_FIELDS, 'next'], question: [...SEEN_FIELDS, 'question', 'predict', 'next', 'right', 'wrong', 'partial'], choice: [...SEEN_FIELDS, 'options', 'once'],
  condition: ['when', 'yes', 'no', 'next'], set: ['set', 'add', 'next'], end: []
};
const SOUNDS = ['audio', 'music', 'video', 'image'] as const;
type What = 'region' | 'tower' | 'group' | 'question';
const empty = (w: Words | undefined): boolean => w === undefined || (typeof w === 'string' ? w.trim() === '' : Object.values(w).every((x) => x.trim() === ''));

/** A name given to a step is another one now: everything that leads there follows. */
function renamed(step: StoryStep, now: ReadonlyMap<string, string>): StoryStep {
  const to = (x: string | null): string | null => (x === null ? null : now.get(x) ?? x);
  const cond = (w: StoryWhen): StoryWhen => ('step' in w ? { ...w, step: to(w.step)! } : 'visited' in w ? { ...w, visited: to(w.visited)! } : 'any' in w ? { any: w.any.map(cond) } : 'not' in w ? { not: w.not.map(cond) } : w);
  return {
    ...step, ...Object.fromEntries(WAYS.filter((k) => step[k] !== undefined).map((k) => [k, to(step[k]!)])), ...(step.when === undefined ? {} : { when: step.when.map(cond) }),
    ...(step.options === undefined ? {} : { options: step.options.map((o) => ({ ...o, to: to(o.to), ...(o.when === undefined ? {} : { when: o.when.map(cond) }) })) })
  };
}

export class StoryDocs {
  /** The stories of the opened layer as they are to be, by the id of their entry. */
  readonly now = new Map<string, StoryEntry>();
  readonly said = new Map<string, Said<DocStory>>();
  /** The steps of those a document speaks of. */
  readonly files = new Map<string, StoryFile>();
  private readonly was: ReadonlyMap<string, { readonly data: StoryEntry }>;
  /** Steps with a new name, by story. */
  private readonly renames = new Map<string, ReadonlyMap<string, string>>();
  /** Files a document names and nobody gave. */
  readonly waits = new Map<string, string[]>();

  constructor(private readonly a: Apply, own: ReadonlyMap<string, { readonly data: StoryEntry }>) {
    this.was = own;
    for (const [id, { data }] of own) this.now.set(id, data);
  }

  async run(docs: readonly { readonly doc: number; readonly d: Doc }[]): Promise<void> {
    const { a, now } = this;
    const items: Said<DocStory>[] = [], first = new Map<string, string>(), out = new Map<string, { readonly doc: number; readonly path: string }>();
    for (const { doc, d } of docs) if (d.kind === 'story') {
      d.remove?.stories?.forEach((name, i) => out.set(name, { doc, path: `remove.stories[${i}]` }));
      for (const s of d.stories ?? []) {
        const at = first.get(s.name);
        if (at !== undefined) { a.report.error(doc, s.at, 'twice', { name: s.name, first: at }); continue; }
        first.set(s.name, s.at);
        items.push({ doc, d: s });
      }
    }
    const byName = new Map([...now].map(([id, s]) => [s.name, id]));
    for (const [name, { doc, path }] of out) {
      const id = byName.get(name);
      if (first.has(name)) a.report.error(doc, path, 'bothWays', { name });
      else if (id !== undefined) now.delete(id);
      else if (a.unseen === null) a.report.warn(doc, path, 'nothingToRemove', { name }); else a.unseen.add(name);
    }
    const at = Date.now(), old = pair(byName, items, a.report);
    for (const [i, one] of items.entries()) {
      const id = old[i] ?? newId(new Date(at + i));
      this.said.set(id, one);
      now.set(id, await this.lay(one, id, now.get(id)));
    }
    await this.tidy();
    const texts = new Contents(a);
    for (const { doc, d } of this.said.values()) for (const s of d.steps ?? []) if (s.text != null) texts.leads(s.text, `${s.at}.text`, doc);
    for (const [id, one] of this.said) reviewStory(a, one, this.now.get(id)!, this.files.get(id)!, this.waits.get(id) ?? []);
    const left = a.media.left;
    if (left.length > 0) a.report.warn(0, '', 'mediaUnused', { count: left.length, list: left.slice(0, 12).join(', ') + (left.length > 12 ? ' …' : '') });
  }

  /* -- One story ------------------------------------------------------------------------------------------------- */

  private async lay({ doc, d }: Said<DocStory>, id: string, old: StoryEntry | undefined): Promise<StoryEntry> {
    const { a } = this, say = a.say(doc);
    const before = old === undefined ? null : await a.model.state.file(a.model.L, old.content, 'story');
    if (d.title !== undefined ? empty(d.title) : old === undefined) { if (d.title === undefined && a.unseen !== null) a.unseen.add(d.name); else say.error(`${d.at}.title`, 'missing', { field: 'title' }); }

    const links = async (refs: readonly string[] | undefined, what: What, had: readonly string[], path: string): Promise<readonly string[]> => {
      if (refs === undefined) return had;
      const out: string[] = [];
      for (const [i, ref] of refs.entries()) { const one = await this.find(doc, what, ref, `${path}[${i}]`, had); if (one !== null && !out.includes(one)) out.push(one); }
      return out;
    };
    const things = async (x: DocLinks | undefined, had: StoryThings | undefined): Promise<StoryThings> => ({ towers: await links(x?.towers, 'tower', had?.towers ?? [], `${x?.at}.towers`), groups: await links(x?.groups, 'group', had?.groups ?? [], `${x?.at}.groups`) });

    const media = this.media(doc, d, old?.media ?? []);
    const steps = await this.steps(doc, d, before?.steps ?? [], media, id);
    const start = d.start ?? (before !== null && steps.some((s) => s.name === before.start) ? before.start : steps[0]?.name ?? '');
    const pause = d.pause ?? before?.pause;
    const file: StoryFile = { v: 1, start, ...(pause === undefined ? {} : { pause: Math.min(10, pause) }), steps };
    this.files.set(id, file);

    const uses = (s: StoryStep): string[] => SOUNDS.flatMap((k) => s[k] ?? []);
    const used = new Set(steps.flatMap(uses)), usedBefore = new Set((before?.steps ?? []).flatMap(uses)), named = new Set((d.media ?? []).map((m) => m.name));
    /* What only stopped being used goes; what somebody declares for later stays. */
    const kept = media.filter((m) => used.has(m.name) || named.has(m.name) || !usedBefore.has(m.name));
    return {
      v: 1, name: d.name, title: d.title ?? old?.title ?? '', says: d.says ?? old?.says ?? '', regions: await links(d.regions, 'region', old?.regions ?? [], `${d.at}.regions`), towers: await links(d.towers, 'tower', old?.towers ?? [], `${d.at}.towers`),
      groups: await links(d.groups, 'group', old?.groups ?? [], `${d.at}.groups`), needs: await things(d.needs, old?.needs), introduces: await things(d.introduces, old?.introduces), minutes: d.minutes ?? old?.minutes ?? 0,
      steps: steps.filter((s) => SEEN.has(s.type)).length, ...(steps.some((s) => s.audio !== undefined || s.video !== undefined || typeof s.music === 'string') ? { sound: true } : {}),
      questions: [...new Set(steps.flatMap((s) => s.question ?? []))], content: before !== null && same(before, file) ? old!.content : newFile(`story ${id}`), media: await this.bring(doc, d, kept, id)
    };
  }

  /** `null`: it is not there, and that is said. */
  private async find(doc: number, what: What, ref: string, path: string, had: readonly string[]): Promise<string | null> {
    const { a } = this, { names } = a;
    if (ref.startsWith(GONE) && had.includes(ref.slice(GONE.length))) { a.report.warn(doc, path, 'goneKept', { ref }); return ref.slice(GONE.length); }
    const inner = what === 'group' || what === 'question';
    const id = what === 'region' ? names.region(ref) : what === 'tower' ? names.tower(ref) : !ref.includes('/') ? null : what === 'group' ? await names.group(ref, '') : await names.question(ref, '');
    if (id !== null) return id;
    if (a.unseen !== null && (!inner || ref.includes('/'))) {
      const tower = inner ? names.tower(ref.slice(0, ref.indexOf('/'))) : null;
      if (tower === null || a.partial.has(tower) || a.madeUp.has(tower)) { a.unseen.add(ref); return null; }
    }
    a.missing(doc, path, ref, what === 'region' ? 'missingRegion' : what === 'tower' ? 'missingTower' : what === 'group' ? 'missingGroup' : 'missingQuestion');
    return null;
  }

  /* -- Steps ------------------------------------------------------------------------------------------------------- */

  private async steps(doc: number, d: DocStory, had: readonly StoryStep[], media: StoryMedia[], id: string): Promise<StoryStep[]> {
    const { a } = this, say = a.say(doc), out = d.remove?.steps ?? [], items = d.steps ?? [];
    const byName = new Map(had.map((s) => [s.name, s]));
    out.forEach((name, i) => { if (byName.has(name)) return; if (a.unseen === null) say.warn(`${d.remove!.at}.steps[${i}]`, 'nothingToRemove', { name }); else a.unseen.add(name); });
    for (const s of items) if (out.includes(s.name)) say.error(s.at, 'bothWays', { name: s.name });
    const before = pair(byName, items.map((s) => ({ doc, d: s })), a.report);
    const names = new Map(items.flatMap((s, i) => (before[i] !== undefined && before[i]!.name !== s.name ? [[before[i]!.name, s.name] as const] : [])));
    if (names.size > 0) this.renames.set(id, names);
    const made: StoryStep[] = [];
    for (const [i, s] of items.entries()) made.push(await this.step(doc, d, s, before[i] === undefined ? undefined : renamed(before[i]!, names), items[i + 1]?.name ?? null, media, id));
    const stay = had.filter((s) => !out.includes(s.name)).map((s) => { const now = renamed(s, names); return { ...now, name: names.get(s.name) ?? s.name }; });
    return arrange(stay, made, (s) => s.name);
  }

  private async step(doc: number, story: DocStory, d: DocStep, old: StoryStep | undefined, following: string | null, media: StoryMedia[], id: string): Promise<StoryStep> {
    const { a } = this, say = a.say(doc);
    const type: StepType = d.type ?? old?.type ?? (d.question !== undefined ? 'question' : d.options !== undefined ? 'choice' : d.when !== undefined ? 'condition' : (d.set !== undefined || d.add !== undefined) && d.text === undefined ? 'set' : 'show');
    const fits = new Set(FIELDS[type]), out: Record<string, unknown> = { name: d.name, type };
    for (const [key, value] of Object.entries(old ?? {})) if (fits.has(key)) out[key] = value;
    const put = (key: string, value: unknown): void => { if (value === null || value === undefined) delete out[key]; else out[key] = value; };
    for (const key of Object.keys(d)) {
      if (key === 'name' || key === 'was' || key === 'type' || key === 'at') continue;
      if (!fits.has(key === 'syncFile' ? 'sync' : key)) say.warn(`${d.at}.${key}`, 'storyIdle', { field: key, type });
    }
    for (const key of ['title', 'text', 'speaker', 'drawing', 'alt', 'piece', 'sync', 'rest'] as const) if (fits.has(key) && d[key] !== undefined) put(key, key === 'sync' && d.sync?.length === 0 ? null : d[key]);
    for (const key of SOUNDS) if (fits.has(key) && d[key] !== undefined) {
      if (d[key] === null) { if (key === 'music') out.music = null; else put(key, null); continue; }
      const name = this.medium(doc, story, key, d[key]!, `${d.at}.${key}`, media);
      if (name !== null) out[key] = name;
    }
    if (d.syncFile !== undefined && fits.has('sync')) await this.vtt(doc, d.syncFile, `${d.at}.syncFile`, id, (spans) => put('sync', spans));
    if (fits.has('question')) {
      const ref = d.question === undefined ? null : await this.find(doc, 'question', d.question, `${d.at}.question`, old?.question === undefined ? [] : [old.question]);
      if (ref !== null) out.question = ref;
      if (d.predict !== undefined) put('predict', d.predict || null);
    }
    if (fits.has('options')) {
      if (d.options !== undefined) out.options = await this.options(doc, d.options, old?.options ?? []);
      if (d.once !== undefined) put('once', d.once || null);
    }
    if (fits.has('when') && d.when !== undefined) out.when = await this.whens(doc, d.when, `${d.at}.when`, old?.when ?? []);
    if (type === 'set') for (const key of ['set', 'add'] as const) if (d[key] !== undefined) put(key, Object.keys(d[key]!).length === 0 ? null : d[key]);
    for (const key of WAYS) if (fits.has(key) && d[key] !== undefined) out[key] = d[key];
    /* Where nobody says it, a new step leads to the one that follows it in the document. */
    if (fits.has('next') && out.next === undefined) out.next = following;
    return out as unknown as StoryStep;
  }

  private async options(doc: number, list: readonly DocOption[], had: readonly StoryOption[]): Promise<StoryOption[]> {
    const taken = new Set(list.flatMap((o) => o.name ?? [])), out: StoryOption[] = [];
    for (const [i, o] of list.entries()) {
      let name = o.name;
      if (name === undefined) {
        /* Worded anew, it is still the same way: whoever took it keeps it. */
        const before = had.length === list.length && had[i]!.to === o.to ? had[i]!.name : nameFrom(said(o.text, this.a.world.language)).slice(0, 40).replace(/-+$/, '');
        name = before;
        for (let n = 2; taken.has(name); n += 1) name = `${before}-${n}`;
        taken.add(name);
      }
      out.push({ name, text: o.text, to: o.to, ...(o.when === undefined ? {} : { when: await this.whens(doc, o.when, `${o.at}.when`, had.flatMap((x) => x.when ?? [])) }), ...(o.set === undefined ? {} : { set: o.set }), ...(o.add === undefined ? {} : { add: o.add }) });
    }
    return out;
  }

  private async whens(doc: number, list: readonly DocWhen[], path: string, had: readonly StoryWhen[]): Promise<StoryWhen[]> {
    const named = (w: StoryWhen): string[] => ('group' in w ? [w.group] : 'tower' in w ? [w.tower] : 'any' in w ? w.any.flatMap(named) : 'not' in w ? w.not.flatMap(named) : []);
    const before = had.flatMap(named), share = (n: number | undefined, key: string) => (n === undefined ? {} : { [key]: n / 100 });
    const one = async (w: DocWhen, at: string): Promise<StoryWhen | null> => {
      if ('any' in w || 'not' in w) {
        const inner: StoryWhen[] = [];
        for (const x of 'any' in w ? w.any : w.not) { const c = await one(x, at); if (c !== null) inner.push(c); }
        return 'any' in w ? { any: inner } : { not: inner };
      }
      /* Percent in the document, 0 to 1 inside, as everywhere. */
      if ('group' in w) { const id = await this.find(doc, 'group', w.group, at, before); return id === null ? null : { group: id, ...share(w.atLeast, 'atLeast'), ...share(w.atMost, 'atMost') }; }
      if ('tower' in w) { const id = await this.find(doc, 'tower', w.tower, at, before); return id === null ? null : { tower: id, ...(w.won === false ? { won: false } : {}) }; }
      return w;
    };
    const out: StoryWhen[] = [];
    for (const w of list) { const c = await one(w, path); if (c !== null) out.push(c); }
    return out;
  }

  /* -- Sounds and pictures ------------------------------------------------------------------------------------------- */

  /** The list of media with what the document says of it; a path in a step adds to it (`medium`). */
  private media(doc: number, d: DocStory, had: readonly StoryMedia[]): StoryMedia[] {
    const say = this.a.say(doc), out = d.remove?.media ?? [];
    const byName = new Map(had.map((m) => [m.name, m]));
    out.forEach((name, i) => { if (!byName.has(name) && this.a.unseen === null) say.warn(`${d.remove!.at}.media[${i}]`, 'nothingToRemove', { name }); });
    const items = (d.media ?? []).filter((m) => { if (out.includes(m.name)) say.error(m.at, 'bothWays', { name: m.name }); return true; });
    const before = pair(byName, items.map((m) => ({ doc, d: m })), this.a.report);
    const made = items.flatMap((m: DocMedium, i): StoryMedia[] => {
      const old = before[i], path = m.package === undefined ? old?.package ?? '' : pathOf(m.package);
      const mime = m.mime ?? (m.package === undefined ? old?.mime : mimeAt(path) || old?.mime) ?? '';
      if (mime === '') { say.error(`${m.at}.mime`, 'missing', { field: path === '' ? 'package' : 'mime' }); return []; }
      return [{ ...old, name: m.name, package: path, mime, ...(m.title === undefined ? {} : { title: m.title }), ...(m.duration === undefined ? {} : { duration: m.duration }) }];
    });
    return arrange(had.filter((m) => !out.includes(m.name) && !before.some((b, i) => b === m && items[i]!.name !== m.name)), made, (m) => m.name);
  }

  /** The name of a medium a step means, by its name or its path. */
  private medium(doc: number, d: DocStory, use: (typeof SOUNDS)[number], ref: string, path: string, media: StoryMedia[]): string | null {
    const say = this.a.say(doc);
    let one = media.find((m) => m.name === ref) ?? (isPath(ref) ? media.find((m) => m.package === pathOf(ref)) : undefined);
    if (one === undefined) {
      const mime = mimeAt(ref);
      if (!isPath(ref) || mime === '') {
        if (this.a.unseen !== null && d.title === undefined) { this.a.unseen.add(ref); return null; }
        say.error(path, 'mediaMissing', { name: ref });
        return null;
      }
      const plain = nameFrom(pathOf(ref).replace(/^media\//, '').replace(/\.[^./]+$/, ''));
      let name = plain;
      for (let n = 2; media.some((m) => m.name === name); n += 1) name = `${plain}-${n}`;
      media.push(one = { name, package: pathOf(ref), mime });
    }
    const want = use === 'music' ? 'audio' : use;
    if (kindAt(one.mime) !== want) { say.error(path, 'mediaKind', { name: one.name, mime: one.mime, field: use }); return null; }
    return one.name;
  }

  /** The files themselves: new ones from the ZIP, else those that are stored. */
  private async bring(doc: number, d: DocStory, media: readonly StoryMedia[], id: string): Promise<StoryMedia[]> {
    const { a } = this, out: StoryMedia[] = [];
    for (const m of media) {
      const file = m.package === '' ? undefined : a.media.at(m.package);
      if (file !== undefined && file.size > MEDIUM_MAX) { a.report.error(doc, d.media?.find((x) => x.name === m.name)?.at ?? d.at, 'mediaTooBig', { name: m.package, mb: Math.round(MEDIUM_MAX / 1048576) }); out.push(m); continue; }
      const ref: FileRef | null = file === undefined ? null : await a.media.take(m.package);
      if (ref === null && m.file === undefined) this.waiting(id, m.package || m.name);
      out.push(ref === null ? m : { ...m, ...ref });
    }
    return out;
  }
  private waiting(id: string, path: string): void { this.waits.set(id, [...this.waits.get(id) ?? [], path]); }

  private async vtt(doc: number, path: string, at: string, id: string, put: (spans: StoryStep['sync']) => void): Promise<void> {
    const file = this.a.media.at(path);
    if (file === undefined) { this.waiting(id, path); return; }
    const { cues, errors } = parseVtt(await file.text());
    if (errors.length > 0 || cues.length === 0) this.a.report.error(doc, at, 'syncFile', { name: path, line: errors[0]?.line ?? 1 }); else put(cues);
  }

  /* -- What an import deletes ------------------------------------------------------------------------------------------- */

  private async tidy(): Promise<void> {
    const { a } = this, gone = await goneIds(a);
    if (gone.size === 0) return;
    const clean = (list: readonly string[]): readonly string[] => (list.some((x) => gone.has(x) || gone.has(towerOf(x))) ? list.filter((x) => !gone.has(x) && !gone.has(towerOf(x))) : list);
    const things = (x: StoryThings): StoryThings => ({ towers: clean(x.towers), groups: clean(x.groups) });
    for (const [id, s] of this.now) {
      const lost = s.questions.filter((q) => gone.has(q) || gone.has(towerOf(q)));
      if (lost.length > 0) {
        const at = this.said.get(id) ?? a.targets[0] ?? [...a.towers.values()].map(({ doc, d }) => ({ doc, path: d.at }))[0];
        const names: string[] = [];
        for (const q of lost) names.push(await this.questionWas(q));
        a.report.error(at?.doc ?? 0, at === undefined ? '' : 'd' in at ? at.d.at : at.path, 'storyAsks', { name: s.name, list: names.join(', ') });
      }
      const next: StoryEntry = { ...s, regions: clean(s.regions), towers: clean(s.towers), groups: clean(s.groups), needs: things(s.needs), introduces: things(s.introduces) };
      if (!same(next, s)) this.now.set(id, next);
    }
  }
  private async questionWas(id: string): Promise<string> {
    const { model } = this.a, tower = towerOf(id), n = Number(id.slice(id.lastIndexOf(':') + 1).replace(/^.*\?/, ''));
    const q = (await model.wasContent(tower))?.questions.find((x) => x.n === n || id === `${tower}?${x.n}`);
    return `${model.wasRows.get(tower)?.name ?? this.a.names.towerName(tower)}/${q?.name ?? id}`;
  }

  /* -- What changes ------------------------------------------------------------------------------------------------------- */

  async changes(to: Changes): Promise<void> {
    const { names, world, model } = this.a, { language } = world;
    const list = async (what: 'regions' | 'towers' | 'groups', ids: readonly string[]): Promise<string[]> => { const out: string[] = []; for (const id of ids.slice(0, 12)) out.push(await nameOf(names, what, id)); return out; };
    for (const [id, s] of this.now) {
      const title = said(s.title, language), old = this.was.get(id)?.data;
      if (old === undefined) { to.put('new', 'story', s.name, { title, holds: { steps: s.steps, questions: s.questions.length, media: s.media.length } }); continue; }
      if (s === old) continue;
      if (s.name !== old.name) to.put('renamed', 'story', s.name, { title, from: old.name });
      const fields: string[] = (['title', 'says', 'minutes'] as const).filter((k) => !same(s[k], old[k])).map((k) => (k === 'says' ? 'storySays' : k));
      const adds: Record<string, readonly string[]> = {}, removes: Record<string, readonly string[]> = {};
      const compare = async (field: string, what: 'regions' | 'towers' | 'groups', a: readonly string[], b: readonly string[]): Promise<void> => {
        const more = a.filter((x) => !b.includes(x)), less = b.filter((x) => !a.includes(x));
        if (more.length > 0) adds[field] = [...adds[field] ?? [], ...await list(what, more)];
        if (less.length > 0) removes[field] = [...removes[field] ?? [], ...await list(what, less)];
        if (more.length + less.length > 0 && !fields.includes(field)) fields.push(field);
      };
      for (const [key, field] of [['regions', 'theRegions'], ['towers', 'theTowers'], ['groups', 'theGroups']] as const) await compare(field, key, s[key], old[key]);
      for (const key of ['needs', 'introduces'] as const) for (const what of ['towers', 'groups'] as const) await compare(key === 'needs' ? 'storyNeeds' : key, what, s[key][what], old[key][what]);
      const file = this.files.get(id);
      if (file !== undefined && s.content !== old.content) {
        const was = await model.state.file(model.L, old.content, 'story'), names = this.renames.get(id) ?? new Map<string, string>(), by = new Map(was.steps.map((x) => { const now = { ...renamed(x, names), name: names.get(x.name) ?? x.name }; return [now.name, now]; }));
        for (const [from, name] of names) to.put('renamed', 'step', name, { within: s.name, from });
        if ((names.get(was.start) ?? was.start) !== file.start) fields.push('start');
        if (was.pause !== file.pause) fields.push('pause');
        for (const x of file.steps) {
          const o = by.get(x.name);
          if (o === undefined) to.put('new', 'step', x.name, { within: s.name, title: said(x.title, language) });
          else if (!same(o, x)) to.put('changed', 'step', x.name, { within: s.name, title: said(x.title, language), fields: [...new Set([...Object.keys(o), ...Object.keys(x)])].filter((k) => !same(o[k as keyof StoryStep] ?? null, x[k as keyof StoryStep] ?? null)).map(fieldOf) });
        }
        const left = new Set(file.steps.map((x) => x.name));
        for (const o of by.values()) if (!left.has(o.name)) to.put('deleted', 'step', o.name, { within: s.name, title: said(o.title, language) });
        if (!same(file.steps.filter((x) => by.has(x.name)).map((x) => x.name), [...by.keys()].filter((name) => left.has(name)))) fields.push('order');
      }
      const had = new Map(old.media.map((m) => [m.name, m]));
      for (const m of s.media) {
        const o = had.get(m.name);
        if (o === undefined) to.put('new', 'medium', m.name, { within: s.name }); else if (!same(o, m)) to.put('changed', 'medium', m.name, { within: s.name, fields: o.hash === m.hash ? [] : ['file'] });
      }
      for (const o of old.media) if (!s.media.some((m) => m.name === o.name)) to.put('deleted', 'medium', o.name, { within: s.name });
      if (fields.length > 0) to.put('changed', 'story', s.name, { title, fields, ...(Object.keys(adds).length === 0 ? {} : { adds }), ...(Object.keys(removes).length === 0 ? {} : { removes }) });
    }
    for (const [id, { data }] of this.was) if (!this.now.has(id)) to.put('deleted', 'story', data.name, { title: said(data.title, language), holds: { steps: data.steps, media: data.media.length } });
  }

  get entries(): { readonly id: string; readonly entry: StoryEntry }[] { return [...this.now].map(([id, entry]) => ({ id, entry })); }

  written(): { readonly write: { readonly kind: string; readonly id: string; readonly data: object }[]; readonly remove: string[]; readonly files: [string, string][] } {
    const write = [...this.now].filter(([id, s]) => !same(s, this.was.get(id)?.data));
    return {
      write: write.map(([id, data]) => ({ kind: STORY_KIND, id, data })), remove: [...this.was.keys()].filter((id) => !this.now.has(id)),
      files: write.filter(([id, s]) => s.content !== this.was.get(id)?.data.content).map(([id]) => [`story ${id}`, JSON.stringify(this.files.get(id))])
    };
  }
}
/** Ways are one field for a person, and a field that means something else elsewhere has a name of its own. */
const fieldOf = (key: string): string => ((WAYS as readonly string[]).includes(key) ? 'ways' : ['image', 'video', 'audio', 'music', 'sync', 'piece', 'alt'].includes(key) ? key : key === 'question' ? 'asked' : key === 'set' || key === 'add' ? 'values' : key);

/** The words a span of the sound could not be found in, by their number. */
export const unspoken = (text: string, sync: StoryStep['sync']): string[] => { const spans = sync ?? []; return matchSync(text, spans).unmatched.map((i) => spans[i]!.text); };
