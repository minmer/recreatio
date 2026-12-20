/**
 * RIGHT, WRONG, NOT YET — for every place, field, part, connection and the order of a scene, from its state (never from
 * pixels). What is right says the scene itself:
 *
 * <code>
 *   a thing     "accept": ["wisdom", "knowledge"]     what may lie in this place (id, words, "key" of the card, or its kind);
 *                                                     []: the place must stay empty; a place for several: all of them
 *               "check": "sameday(date, …)"           a condition of this place or part ('' = not yet)
 *               "fields": { "date": { "accept": ["25 March"], "check": "…", "tolerance": 0.5 } }
 *   a kind      "check", "fields": [{ "check" }]      the same for every thing of the kind — the rule of a kit
 *   the world   "wanted": [{ "a": "x.out", "b": "y" }]   the connections there should be; others the learner drew are wrong
 *               "order": ["a", "b", "c"]              the order of the elements ("cyclic": a ring may begin anywhere)
 *               "callouts": [{ "blank": true, "accept": ["k1"] }]
 * </code>
 *
 * When they are shown says `marks`: at once (`live`), after „Check" (`check` — until the thing is changed), with the answer of
 * a question (`submit`), never (`off`).
 */

import { truth, type Env, type Expr } from '../expr';
import type { Thing } from '../liveThings';
import { sameDay, readDate } from './dates';
import type { SceneRun } from './run';
import type { FieldType, MarkMode, WantedSpec } from './unitModel';

export type MarkStatus = 'right' | 'wrong' | 'open';

export interface Mark {
  readonly key: string;
  readonly item: 'place' | 'field' | 'part' | 'link' | 'missing' | 'order' | 'callout';
  /** The thing (for `missing`: the port the connection should start at). */
  readonly id: string;
  /** The field, or the other end of a missing connection. */
  readonly name: string;
  readonly status: MarkStatus;
  /** What „Check" says when nothing has been done here: a place that must stay empty is then right. */
  readonly done: MarkStatus;
  /** What is in it now — as long as that does not change, a mark stays. */
  readonly sign: string;
}

export interface MarkCounts { readonly right: number; readonly wrong: number; readonly open: number; readonly all: number }

/** Two texts are the same words: without capitals, accents, signs at the end, double spaces. */
export const sameWords = (a: string, b: string): boolean => wordsOf(a) === wordsOf(b);
const wordsOf = (s: string): string => s.normalize('NFD').replace(/[\u0300-\u036f\u0591-\u05c7]/g, '').toLowerCase().replace(/\u0142/g, 'l')
  .replace(/[\s\u00a0]+/g, ' ').replace(/[\u2013\u2014\u2212]/g, '-').replace(/^[\s"'\u201e\u201c\u201d]+|[\s"'\u201e\u201c\u201d.,;:!?]+$/g, '');

/** What somebody wrote as a number („1,5", „1 200", „−3") — NaN: none. */
export function readNumber(s: string): number {
  const own = s.trim().replace(/[\s\u00a0]/g, '').replace(/\u2212/g, '-').replace(',', '.');
  return /^[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?$/i.test(own) ? Number(own) : NaN;
}

/** Is what was written one of the accepted answers? */
export function writtenFits(type: FieldType, value: string, accept: readonly string[], tolerance: number): boolean {
  return accept.some((want) => {
    if (type === 'number') { const a = readNumber(value); const b = readNumber(want); return Math.abs(a - b) <= tolerance + 1e-9 * Math.abs(b); }
    if (type === 'date') { const a = readDate(value); const b = readDate(want); return a !== '' && b !== '' ? sameDay(a, b) : sameWords(value, want); }
    return sameWords(value, want);
  });
}

const three = (e: Expr, env: Env): MarkStatus => { const v = e.run(env); return v === '' ? 'open' : truth(v) ? 'right' : 'wrong'; };
const both = (a: MarkStatus | null, b: MarkStatus | null): MarkStatus => (a === 'wrong' || b === 'wrong' ? 'wrong' : a === 'open' || b === 'open' ? 'open' : 'right');

type Compile = (source: string, where: string, back?: () => readonly Env[]) => Expr | null;

export class SceneMarks {
  /** Something was built or written since they were worked out. */
  stale = true;
  mode: MarkMode;
  list: readonly Mark[] = [];
  counts: MarkCounts = { right: 0, wrong: 0, open: 0, all: 0 };
  /** Is there anything here that can be right or wrong? */
  readonly any: boolean;
  private readonly checks = new Map<string, Expr>();
  private readonly start: string;
  private readonly initial: ReadonlySet<string>;
  /** After „Check": what was said then. */
  private said: Map<string, { status: MarkStatus; sign: string }> | null = null;

  constructor(private readonly scene: SceneRun, compile: Compile) {
    const { spec } = scene;
    const { things, kinds } = scene.world.spec;
    this.mode = spec.marks ?? 'check';
    for (const t of things) {
      const env = () => { const own = scene.world.get(t.id); return own === undefined ? [] : [own.env]; };
      const put = (key: string, source: string | null | undefined, where: string) => { if (source != null) { const e = compile(source, `world.things „${t.id}".${where}`, env); if (e !== null) this.checks.set(key, e); } };
      put(t.id, t.scene?.check, 'check');
      for (const [name, f] of Object.entries(t.scene?.fields ?? {})) put(`${t.id}.${name}`, f.check, `fields „${name}".check`);
    }
    this.initial = new Set(things.filter((t) => t.ends !== null).map((t) => t.id));
    this.start = things.filter((t) => t.ends === null).map((t) => t.id).join('|');
    this.any = this.checks.size > 0 || spec.wanted.length > 0 || spec.order.length > 0 || spec.callouts.some((c) => c.accept.length > 0)
      || things.some((t) => t.scene !== null && (t.scene.accept !== null || Object.values(t.scene.fields).some((f) => f.accept !== null)))
      || kinds.some((k) => k.scene !== null && (k.scene.check !== null || k.scene.fields.some((f) => f.check !== null)) && (things.some((t) => t.kind === k.name) || spec.parts.some((p) => p.kind === k.name)));
  }

  private place(t: Thing): Mark | null {
    const own = this.scene.specOf(t.id)?.scene ?? null;
    const check = this.checks.get(t.id) ?? t.kind.check;
    const accept = own?.accept ?? null;
    if (accept === null && check === null) return null;
    const { contents } = t;
    const sign = contents.map((c) => c.id).join(',');
    const key = `place:${t.id}`;
    if (contents.length === 0) {
      const empty = accept !== null && accept.length === 0;
      return { key, item: 'place', id: t.id, name: '', status: 'open', done: empty ? 'right' : 'open', sign };
    }
    let fits: MarkStatus | null = null;
    if (accept !== null) {
      const free = [...accept];
      const several = (t.kind.spec.scene?.slot?.max ?? 1) > 1 && accept.length > 1;
      const all = contents.every((c) => { const i = free.findIndex((want) => this.isCalled(c, want)); if (i < 0) return false; if (several) free.splice(i, 1); return true; });
      fits = !all ? 'wrong' : several && free.length > 0 ? 'open' : 'right';
    }
    const status = both(fits, check === null ? null : three(check, t.env));
    return { key, item: 'place', id: t.id, name: '', status, done: status, sign };
  }

  /** Is a card meant by this word: its id, its `key`, what is written on it, its kind? */
  private isCalled(c: Thing, want: string): boolean {
    return c.id === want || c.data.key === want || c.kind.spec.name === want || sameWords(this.scene.textOf(c), want);
  }

  private fields(t: Thing): Mark[] {
    const own = this.scene.specOf(t.id)?.scene ?? null;
    return (t.kind.spec.scene?.fields ?? []).flatMap((f, i): Mark[] => {
      const said = own?.fields[f.name];
      const check = this.checks.get(`${t.id}.${f.name}`) ?? t.kind.fieldChecks[i] ?? null;
      const accept = said?.accept ?? null;
      if (said?.given === true || (accept === null && check === null)) return [];
      const value = t.written[f.name] ?? '';
      const key = `field:${t.id}.${f.name}`;
      if (value.trim() === '') return [{ key, item: 'field', id: t.id, name: f.name, status: 'open', done: 'open', sign: value }];
      const status = both(accept === null ? null : writtenFits(f.type, value, accept, said?.tolerance ?? 0) ? 'right' : 'wrong', check === null ? null : three(check, t.env));
      return [{ key, item: 'field', id: t.id, name: f.name, status, done: status, sign: value }];
    });
  }

  private links(): Mark[] {
    const { wanted } = this.scene.spec;
    if (wanted.length === 0) return [];
    const free = this.scene.links();
    const fits = (w: WantedSpec, l: Thing): boolean => {
      const sort = l.kind.spec.scene?.link?.sort ?? 'wire';
      const [a, b] = l.ends!;
      const directed = sort !== 'wire' && sort !== 'pipe' && sort !== 'bond';
      return ((w.a === a && w.b === b) || (!directed && w.a === b && w.b === a)) && (w.kind === null || w.kind === l.kind.spec.name) && (w.sort === null || w.sort === sort);
    };
    const out = wanted.map((w): Mark => {
      const at = free.findIndex((l) => fits(w, l));
      if (at < 0) return { key: `missing:${w.a}>${w.b}`, item: 'missing', id: w.a, name: w.b, status: 'open', done: 'open', sign: '' };
      const [l] = free.splice(at, 1);
      return { key: `link:${l!.id}`, item: 'link', id: l!.id, name: '', status: 'right', done: 'right', sign: '' };
    });
    for (const l of free) if (!this.initial.has(l.id)) out.push({ key: `link:${l.id}`, item: 'link', id: l.id, name: '', status: 'wrong', done: 'wrong', sign: '' });
    return out;
  }

  private order(): Mark[] {
    const { order: want, cyclic } = this.scene.spec;
    if (want.length === 0) return [];
    const elements = this.scene.elements().map((t) => t.id);
    const untouched = elements.join('|') === this.start && !want.every((id, i) => elements.filter((e) => want.includes(e))[i] === id);
    const have = elements.filter((id) => want.includes(id));
    let best = want;
    let most = -1;
    (cyclic ? want.map((_x, i) => [...want.slice(i), ...want.slice(0, i)]) : [want]).forEach((o) => { const n = o.filter((id, i) => have[i] === id).length; if (n > most) { most = n; best = o; } });
    return have.map((id, i): Mark => {
      const status: MarkStatus = best[i] === id ? 'right' : 'wrong';
      return { key: `order:${id}`, item: 'order', id, name: '', status: untouched ? 'open' : status, done: status, sign: String(i) };
    });
  }

  /** Everything again (after a change, or a step of time). Gives whether anything is different. */
  update(): boolean {
    this.stale = false;
    if (!this.any) return false;
    const { scene } = this;
    const out: Mark[] = [];
    for (const t of scene.world.ordered()) {
      if (t.tray) continue;
      if (t.kind.spec.scene?.slot != null) { const m = this.place(t); if (m !== null) out.push(m); }
      else {
        const check = this.checks.get(t.id) ?? t.kind.check;
        if (check !== null) { const status = three(check, t.env); out.push({ key: `part:${t.id}`, item: 'part', id: t.id, name: '', status, done: status, sign: status }); }
      }
      out.push(...this.fields(t));
    }
    for (const c of scene.spec.callouts) {
      if (!c.blank || c.accept.length === 0) continue;
      const card = scene.cards.get(c.id) ?? '';
      const status: MarkStatus = card === '' ? 'open' : c.accept.includes(card) ? 'right' : 'wrong';
      out.push({ key: `callout:${c.id}`, item: 'callout', id: c.id, name: '', status, done: status, sign: card });
    }
    out.push(...this.links(), ...this.order());
    const same = out.length === this.list.length && out.every((m, i) => { const was = this.list[i]!; return was.key === m.key && was.status === m.status && was.sign === m.sign; });
    if (same) return false;
    this.list = out;
    const n = (s: MarkStatus) => out.filter((m) => m.status === s).length;
    this.counts = { right: n('right'), wrong: n('wrong'), open: n('open'), all: out.length };
    return true;
  }

  /** What „Check" says of the whole: a place that should stay empty and is, is right. */
  total(): MarkCounts {
    const n = (s: MarkStatus) => this.list.filter((m) => m.done === s).length;
    return { right: n('right'), wrong: n('wrong'), open: n('open'), all: this.list.length };
  }

  /** „Check": say it now, for everything as it stands. */
  check(): MarkCounts {
    this.update();
    this.said = new Map(this.list.map((m) => [m.key, { status: m.done, sign: m.sign }]));
    return this.total();
  }

  /** Forget what „Check" said (the beginning again). */
  clear(): void { this.said = null; this.stale = true; }

  get checked(): boolean { return this.said !== null; }

  private at: { readonly list: readonly Mark[]; readonly said: unknown; readonly mode: MarkMode; readonly by: ReadonlyMap<string, MarkStatus> } | null = null;

  /** The status to be seen at one place ("place:n1", "field:n1.date", "link:w3", "part:…", "order:…", "callout:…") — `null`: none. */
  seen(key: string): MarkStatus | null {
    if (this.at === null || this.at.list !== this.list || this.at.said !== this.said || this.at.mode !== this.mode) {
      this.at = { list: this.list, said: this.said, mode: this.mode, by: new Map(this.shown().map((m) => [m.key, m.status])) };
    }
    return this.at.by.get(key) ?? null;
  }

  /** What is to be seen now: the status of every mark that may show. */
  shown(): Mark[] {
    if (this.mode === 'off') return [];
    if (this.mode === 'live' && this.said === null) return this.list.filter((m) => m.status !== 'open');
    if (this.said === null) return [];
    return this.list.flatMap((m): Mark[] => {
      const was = this.said!.get(m.key);
      if (was === undefined || was.sign !== m.sign) return this.mode === 'live' && m.status !== 'open' ? [m] : [];
      return [m.status === was.status ? m : { ...m, status: this.mode === 'live' ? m.status : was.status }];
    });
  }
}
