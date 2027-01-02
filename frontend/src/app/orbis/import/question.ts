/**
 * ORBIS IMPORT — ONE QUESTION: from JSON (percent, names, wrong answers as an author writes them) to what is stored (0 to 1, ids, answer
 * keys) and back.
 */

import { isObject } from '../../core/jsonKit';
import type { QuestionContent, Sound } from '../content/content';
import { evenShare } from '../core/covers';
import type { GroupId, TowerId } from '../core/types';
import { mistakeKey } from '../questions/answerKey';
import { faultsOf } from '../questions/card';
import { keyed } from './findings';
import { GONE } from './names';
import type { DocQuestion, Say } from './shape';

export type FindGroup = (ref: string, here: TowerId, path: string) => Promise<GroupId | null>;

const share = (percent: number): number => evenShare(percent / 100);
/** The shortest number of percent that gives this share again. */
export function percentOf(value: number): number {
  for (const digits of [0, 1, 2, 4, 8]) {
    const percent = Number((value * 100).toFixed(digits));
    if (share(percent) === value) return percent;
  }
  return value * 100;
}

type Mistakes = QuestionContent['mistakes'];

/** The wrong answer as an author would write it, from its key (the other way round of `questions/answerKey.ts` `mistakeKey`). */
export function authoredAnswer(key: string, form: unknown): unknown {
  const colon = key.indexOf(':');
  let value: unknown;
  try { value = JSON.parse(key.slice(colon + 1)); } catch { return key; }
  const [a, b] = Array.isArray(value) ? value as unknown[] : [];
  switch (key.slice(0, colon)) {
    case 'text': return Array.isArray(value) && value.length === 1 ? a : value;
    case 'gap': return { gap: a, answer: Array.isArray(b) && b.length === 1 ? b[0] : b };
    case 'has': return form === 'build' ? { uses: value } : value;
    case 'miss': return { missed: value };
    case 'before': return { first: a, then: b };
    case 'pair': return { left: a, right: b };
    case 'point': return { lat: a, lon: b };
    default: return value;
  }
}

export class Questions {
  constructor(private readonly say: Say, private readonly find: FindGroup, private readonly nameOf: (id: GroupId, here: TowerId) => Promise<string>, private readonly language: string) {}

  /** `old`: as it was; fields not named stay. `null`: it cannot be made, and why is said. */
  async make(d: DocQuestion, old: QuestionContent | undefined, n: number, here: TowerId): Promise<QuestionContent | null> {
    const { say } = this;
    let { direct = [] } = old ?? {};
    if (d.groups !== undefined) direct = await this.direct(d.groups, old, `${d.at}.groups`, here);
    if (d.groups === undefined && old === undefined) say.error(`${d.at}.groups`, 'missing', { field: 'groups' });
    else if (d.groups?.length === 0) say.error(`${d.at}.groups`, 'noGroups');

    const covers = d.covers === undefined ? old?.covers ?? [] : await this.covers(d.covers, direct, old, `${d.at}.covers`, here);
    for (const [g] of d.covers === undefined ? covers : []) if (direct.includes(g)) say.error(`${d.at}.groups`, 'coverOwn', { group: await this.nameOf(g, here) });

    const ask = d.ask ?? old?.ask;
    if (ask === undefined) { say.error(`${d.at}.ask`, 'missing', { field: 'ask' }); return null; }
    const problems = d.ask === undefined ? [] : faultsOf(ask);
    for (const problem of problems) say.error(`${d.at}.ask`, 'question', { problem });

    /* A question that is broken has no wrong answers yet: said once is enough. */
    const mistakes = problems.length > 0 ? [] : d.mistakes === undefined ? this.kept(old, d, ask, direct) : await this.mistakes(d, ask, direct, old, here);
    return direct.length === 0 ? null : { n, name: d.name, direct, covers, mistakes, ask, ...(old?.audio === undefined ? {} : { audio: old.audio }) };
  }

  /** The id of a group; what an export called gone stays as it is if it stood here before. */
  private async group(ref: string, here: TowerId, path: string, had: readonly GroupId[]): Promise<GroupId | null> {
    if (ref.startsWith(GONE) && had.includes(ref.slice(GONE.length))) { this.say.warn(path, 'goneKept', { ref }); return ref.slice(GONE.length); }
    return this.find(ref, here, path);
  }

  private async direct(refs: readonly string[], old: QuestionContent | undefined, path: string, here: TowerId): Promise<GroupId[]> {
    const out: GroupId[] = [];
    for (const [i, ref] of refs.entries()) {
      const id = await this.group(ref, here, `${path}[${i}]`, old?.direct ?? []);
      if (id !== null && out.includes(id)) this.say.error(`${path}[${i}]`, 'groupTwice', { group: ref }); else if (id !== null) out.push(id);
    }
    return out;
  }

  private async covers(said: Readonly<Record<string, number>>, direct: readonly GroupId[], old: QuestionContent | undefined, path: string, here: TowerId): Promise<QuestionContent['covers']> {
    const out: (readonly [GroupId, number])[] = [];
    for (const [ref, percent] of Object.entries(said)) {
      const at = keyed(path, ref);
      const id = await this.group(ref, here, at, (old?.covers ?? []).map(([g]) => g));
      if (id === null) continue;
      if (direct.includes(id)) this.say.error(at, 'coverOwn', { group: ref });
      else if (out.some(([g]) => g === id)) this.say.error(at, 'groupTwice', { group: ref });
      else out.push([id, share(percent)]);
    }
    return out;
  }

  private async mistakes(d: DocQuestion, ask: QuestionContent['ask'], direct: readonly GroupId[], old: QuestionContent | undefined, here: TowerId): Promise<Mistakes> {
    const out: { answer: string; loss: Record<GroupId, number> }[] = [];
    for (const m of d.mistakes!) {
      const loss: Record<GroupId, number> = {};
      for (const [ref, percent] of Object.entries(m.loses)) {
        const at = keyed(`${m.at}.loses`, ref);
        const id = await this.group(ref, here, at, old?.direct ?? []);
        if (id === null) continue;
        if (!direct.includes(id)) this.say.error(at, 'lossNotDirect', { group: ref });
        else if (percent > 0) loss[id] = share(percent);
      }
      const key = mistakeKey(ask, m.answer, this.language);
      if ('fault' in key) this.say.error(`${m.at}.answer`, 'mistake', { problem: key.fault, answer: shown(m.answer) });
      else if (out.some((x) => x.answer === key.key)) this.say.error(`${m.at}.answer`, 'mistakeTwice', { answer: shown(m.answer) });
      else out.push({ answer: key.key, loss });
    }
    return out;
  }

  /** The table of before, with another question or other groups beside it. */
  private kept(old: QuestionContent | undefined, d: DocQuestion, ask: QuestionContent['ask'], direct: readonly GroupId[]): Mistakes {
    const had = old?.mistakes ?? [];
    if (d.ask !== undefined) for (const m of had) {
      const answer = authoredAnswer(m.answer, ask.form);
      const key = mistakeKey(ask, answer, this.language);
      if ('fault' in key || key.key !== m.answer) this.say.error(`${d.at}.ask`, 'mistakeStale', { answer: shown(answer) });
    }
    if (d.groups === undefined || !had.some((m) => Object.keys(m.loss).some((g) => !direct.includes(g)))) return had;
    this.say.warn(`${d.at}.groups`, 'lossDropped');
    return had.map((m) => ({ answer: m.answer, loss: Object.fromEntries(Object.entries(m.loss).filter(([g]) => direct.includes(g))) }));
  }

}

export const soundJson = (s: Sound): Record<string, unknown> => ({ package: s.package, ...(s.words === undefined ? {} : { words: s.words }) });
export const shown = (answer: unknown): string => (typeof answer === 'string' ? answer : isObject(answer) || Array.isArray(answer) ? JSON.stringify(answer) : String(answer));

/** Back to JSON. `sound`: what is written for its sound. */
export async function questionJson(q: QuestionContent, nameOf: (id: GroupId) => Promise<string>, sound: (s: Sound) => Record<string, unknown> = soundJson): Promise<Record<string, unknown>> {
  const shares = async (list: Iterable<readonly [GroupId, number]>): Promise<Record<string, number>> => {
    const out: Record<string, number> = {};
    for (const [g, s] of list) out[await nameOf(g)] = percentOf(s);
    return out;
  };
  const groups: string[] = [];
  for (const g of q.direct) groups.push(await nameOf(g));
  const mistakes: Record<string, unknown>[] = [];
  for (const m of q.mistakes) mistakes.push({ answer: authoredAnswer(m.answer, q.ask.form), loses: await shares(Object.entries(m.loss)) });
  return {
    name: q.name, groups, ...(q.covers.length === 0 ? {} : { covers: await shares(q.covers) }), ask: q.ask, ...(q.audio === undefined ? {} : { audio: { ...sound(q.audio), ...(q.audio.aloud === true ? { needed: false } : {}) } }), ...(mistakes.length === 0 ? {} : { mistakes })
  };
}
