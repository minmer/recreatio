/* i18n-ignore-file — a test fixture: two small fake objects for the frame of the bench (scripts/app-bench-frame-check.mjs). */
/**
 * 2026-12-22 — TWO SMALL FAKE OBJECTS for the frame's harness: a text of numbered paragraphs (words, marks, links, notes) and a board of
 * places where blocks from a box are put. They implement `BenchObject` honestly but minimally; the real objects are packages TEXT,
 * SCENE and PROGRAM. Synthetic, neutral content only.
 */
import { useEffect, useRef } from 'react';

import type { Address, BenchGroup, BenchMember, BenchObject, BenchView, ObjectViewProps, Step, StepName, ToolSpec } from '../../../src/app/pages/motion/bench/benchTypes';
import { cssColor } from '../../../src/app/pages/motion/bench/ui/bits';

type Names = Readonly<Record<string, readonly Address[] | number | string>>;
const addrs = (v: unknown): Address[] => (Array.isArray(v) ? (v as Address[]) : []);
/* a group's colour as the frame draws it (its tokens `--vz-1` … on `.bn`): the same group looks the same in every object (G5) */
const colorOf = (c: string) => cssColor(c);

class Base {
  listeners = new Set<() => void>();
  subscribe(l: () => void) { this.listeners.add(l); return () => { this.listeners.delete(l); }; }
  tell() { for (const l of this.listeners) l(); }
}

/* -- a text --------------------------------------------------------------------------------------------------------------------------- */

export interface Seg { id: string; group: string; a: number; b: number; note?: string }
export interface Link { id: string; kind: string; a: Address; b: Address; n: number }

export class DemoText extends Base implements BenchObject {
  readonly steps: ReadonlySet<StepName> = new Set<StepName>(['mark', 'connect', 'remove', 'write', 'set']);
  readonly runs = false;
  readonly tokens: string[];
  readonly paraStart: number[];
  segs: Seg[] = [];
  drawn: Link[] = [];
  notes: Record<string, string> = {};
  n = 0;
  /** Groups the author prepared (the frame seeds its registry with them). */
  preparedGroups: BenchGroup[] = [];
  prepared(): readonly BenchGroup[] { return this.preparedGroups; }
  constructor(readonly id: string, readonly name: string, paragraphs: readonly string[], readonly markOptions: readonly string[], readonly linkWords: { id: string; label: string }[], readonly layerWords: { id: string; label: string }[]) {
    super();
    this.tokens = [];
    this.paraStart = [];
    for (const p of paragraphs) { this.paraStart.push(this.tokens.length); this.tokens.push(...p.split(/\s+/).filter(Boolean)); }
  }
  seg(id: string) { return this.segs.find((s) => s.id === id); }
  range(at: Address): [number, number] | null {
    const r = at.at as Record<string, unknown>;
    if (typeof r.mark === 'string') { const s = this.seg(r.mark); return s === undefined ? null : [s.a, s.b]; }
    if (typeof r.a === 'number' && typeof r.b === 'number') return [r.a, r.b];
    return null;
  }
  perform(step: Step, names: Names): boolean {
    if ('mark' in step) {
      const group = names[step.in];
      if (typeof group !== 'string') return false;
      for (const at of addrs(names[step.mark])) {
        const r = this.range(at);
        if (r === null) continue;
        this.segs.push({ id: `s${++this.n}`, group, a: r[0], b: r[1] });
      }
      this.tell(); return true;
    }
    if ('remove' in step) {
      for (const at of addrs(names[step.remove])) {
        const r = at.at as Record<string, unknown>;
        if (typeof r.mark === 'string') this.segs = this.segs.filter((s) => s.id !== r.mark);
        else if (typeof r.link === 'string') this.drawn = this.drawn.filter((l) => l.id !== r.link);
        /* with `group`: only that group's mark there (the frame removes a group's marks so) */
        else if (typeof r.a === 'number') this.segs = this.segs.filter((s) => !(s.a === r.a && s.b === r.b && (typeof r.group !== 'string' || s.group === r.group)));
      }
      this.tell(); return true;
    }
    if ('write' in step) {
      const text = names[step.text];
      for (const at of addrs(names[step.write])) this.notes[JSON.stringify(at.at)] = String(text ?? '');
      this.tell(); return true;
    }
    if ('connect' in step) {
      const a = addrs(names[step.connect[0]])[0];
      const b = addrs(names[step.connect[1]])[0];
      const kind = step.as === undefined ? '' : String(names[step.as] ?? step.as);
      if (a === undefined || b === undefined) return false;
      this.drawn.push({ id: `l${++this.n}`, kind, a, b, n: this.drawn.length + 1 });
      this.tell(); return true;
    }
    if ('set' in step) return true;
    return false;
  }
  kindsAt(at: Address): readonly string[] {
    const r = at.at as Record<string, unknown>;
    if (typeof r.mark === 'string') return this.seg(r.mark) === undefined ? [] : ['mark'];
    if (typeof r.link === 'string') return ['link'];
    if (typeof r.a === 'number' && typeof r.b === 'number') return r.a === r.b ? ['word'] : this.paraStart.includes(r.a) ? ['phrase', 'verse'] : ['phrase'];
    return [];
  }
  options(at: Address): readonly string[] { return this.kindsAt(at).includes('mark') ? this.markOptions : []; }
  properties(at: Address) {
    const r = this.range(at);
    if (r === null) return [];
    return [{ label: '§', value: String(this.paraOf(r[0]) + 1) }, { label: 'words', value: String(r[1] - r[0] + 1) }];
  }
  paraOf(i: number) { let p = 0; this.paraStart.forEach((s, k) => { if (i >= s) p = k; }); return p; }
  find(_query: string, names?: Names): readonly Address[] {
    const a = addrs(names?.a)[0];
    const r = a === undefined ? null : this.range(a);
    const q = _query.includes('a.form') && r !== null ? (this.tokens[r[0]] ?? '').toLowerCase() : String(names?.q ?? '').toLowerCase();
    return this.tokens.flatMap((w, i) => (q === '' || (_query.includes('a.form') ? w.toLowerCase() === q : w.toLowerCase().includes(q)) ? [{ object: this.id, at: { t: this.id, a: i, b: i } }] : []));
  }
  valuesAt(at: Address) { const r = this.range(at); return r === null ? {} : { words: r[1] - r[0] + 1, form: this.tokens[r[0]]!.toLowerCase() }; }
  reveal(at: Address) {
    const r = this.range(at);
    if (r === null) return;
    document.querySelector(`[data-demo="${this.id}"] [data-w="${r[0]}"]`)?.scrollIntoView({ block: 'center' });
  }
  /* where a thing stands on the screen (as the real text says it, textBench.ts): its first word to its last */
  rectOf(at: Address) {
    const r = at.object === this.id ? this.range(at) : null;
    const a = r === null ? null : document.querySelector(`[data-demo="${this.id}"] [data-w="${r[0]}"]`);
    const b = r === null ? null : document.querySelector(`[data-demo="${this.id}"] [data-w="${r[1]}"]`) ?? a;
    if (a === null || b === null) return null;
    const x = a.getBoundingClientRect(), y = b.getBoundingClientRect();
    const l = Math.min(x.left, y.left), t = Math.min(x.top, y.top);
    return { x: l, y: t, w: Math.max(x.right, y.right) - l, h: Math.max(x.bottom, y.bottom) - t };
  }
  stock() { return []; }
  linkKinds() { return this.linkWords; }
  layers() { return this.layerWords; }
  /* as the real text gives them (textBench.ts): the mark by its id, and where it lies */
  members(): readonly BenchMember[] { return this.segs.map((s) => ({ group: s.group, at: { object: this.id, at: { mark: s.id, t: this.id, a: s.a, b: s.b } } })); }
  words(at: Address): string {
    const r = this.range(at);
    if (r === null) return '';
    const text = this.tokens.slice(r[0], Math.min(r[1] + 1, r[0] + 3)).join(' ');
    return `§${this.paraOf(r[0]) + 1}: ${text}${r[1] - r[0] >= 3 ? '…' : ''}`;
  }
  env() { return { names: { words: this.tokens.length }, functions: new Map() }; }
  /** The check makes its snapshot fail (WB-FRAME-27: what was stored of it stays). */
  failSnapshot = false;
  snapshot() {
    if (this.failSnapshot) throw new Error('the snapshot fails');
    return { segs: this.segs, links: this.drawn, notes: this.notes, n: this.n };
  }
  /** The links drawn, for a verdict's `linked()` and the answer. */
  links() { return this.drawn.map((l) => ({ kind: l.kind, a: l.a, b: l.b })); }
  load(s: unknown) {
    /* a snapshot of a newer version of this object: it cannot be opened here (WB-FRAME-27) */
    if (typeof s === 'object' && s !== null && (s as { format?: unknown }).format === 'future') throw new Error('a newer format');
    const x = (s ?? {}) as { segs?: Seg[]; links?: Link[]; notes?: Record<string, string>; n?: number };
    this.segs = [...(x.segs ?? [])]; this.drawn = [...(x.links ?? [])]; this.notes = { ...(x.notes ?? {}) }; this.n = x.n ?? 0;
    this.tell();
  }
  readonly View = (p: ObjectViewProps) => <TextView {...p} />;
}

function TextView({ object, view, hand, selected, onApply, onSelect, onFollow, onZoom, size }: ObjectViewProps) {
  const o = object as DemoText;
  const box = useRef<HTMLDivElement | null>(null);
  const fontPx = [15, 18, 23][view.zoom] ?? 18;
  useEffect(() => { box.current?.style.setProperty('--demo-fs', `${fontPx}px`); }, [fontPx]);
  const groupOf = (id: string) => view.groups.find((g) => g.id === id);
  const selMark = new Set(selected.map((a) => (a.at as { mark?: string }).mark).filter(Boolean));
  const tap = (i: number) => {
    const seg = o.segs.find((s) => i >= s.a && i <= s.b);
    if (hand !== null) { onApply({ object: o.id, at: { t: o.id, a: i, b: i } }); return; }
    if (seg !== undefined) onSelect({ object: o.id, at: { mark: seg.id } });
    else onSelect({ object: o.id, at: { t: o.id, a: i, b: i } });
  };
  const paras = o.paraStart.map((s, k) => [s, o.paraStart[k + 1] ?? o.tokens.length] as const);
  return (
    <div ref={box} className="demo-text" data-demo={o.id} data-demo-w={size.width} data-demo-h={size.height}
      onWheel={(e) => { if (e.ctrlKey && onZoom !== undefined) onZoom((e.deltaY < 0 ? Math.min(2, view.zoom + 1) : Math.max(0, view.zoom - 1)) as 0 | 1 | 2); }}>
      {paras.map(([s, e], k) => (
        <p key={k} className="demo-p">
          <sup className="demo-n">{k + 1}</sup>
          {o.tokens.slice(s, e).map((w, j) => {
            const i = s + j;
            const segs = o.segs.filter((x) => i >= x.a && i <= x.b);
            const seg = segs[0];
            const g = seg === undefined ? undefined : groupOf(seg.group);
            const pale = view.only !== null && !(seg !== undefined && seg.group === view.only);
            const found = view.found.some((a) => (a.at as { a?: number }).a === i);
            const link = o.drawn.find((l) => (l.a.at as { a?: number }).a === i || (l.b.at as { a?: number }).a === i);
            return (
              <span key={i}>
                <span data-w={i} className={`demo-w${g ? ' is-marked' : ''}${pale ? ' is-pale' : ''}${found ? ' is-found' : ''}${seg && selMark.has(seg.id) ? ' is-sel' : ''}`}
                  style={g ? { background: `color-mix(in srgb, ${colorOf(g.color)} 28%, transparent)`, borderBottom: `3px solid ${colorOf(g.color)}` } : undefined}
                  onClick={() => tap(i)}>
                  {seg !== undefined && seg.a === i && g && <b className="demo-letter" style={{ background: colorOf(g.color) }}>{g.letter}</b>}
                  {w}
                </span>
                {link !== undefined && <button type="button" className="demo-link" onClick={() => onFollow?.((link.a.at as { a?: number }).a === i ? link.b : link.a)}>{link.n}</button>}
                {' '}
              </span>
            );
          })}
        </p>
      ))}
    </div>
  );
}

/* -- a board of places for blocks ------------------------------------------------------------------------------------------------------ */

export interface Part { id: string; kind: string; slot: number; value: number }

export class DemoBoard extends Base implements BenchObject {
  readonly steps: ReadonlySet<StepName> = new Set<StepName>(['insert', 'remove', 'mark', 'write', 'set', 'run', 'connect', 'move']);
  readonly runs = true;
  /** A board opens at its overview (as a circuit does: everything), a text at reading. */
  readonly zoomStart = 0 as const;
  /** The words of its own tools (the page gives them in its language). */
  words_ = { value: 'Value from the box', valueAsk: 'Value', move: 'Move', where: 'Where to?' };
  made: Address | null = null;
  lastMade(): Address | null { return this.made; }
  /** Tools read from its own data (as a scene reads its kit): a value chosen from the box, a move to a place — and one name the kits
   *  already have (theirs must stay). */
  tools(): readonly ToolSpec[] {
    const base = { icon: 'value', with: null, when: null, why: '', keep: false, say: '', kit: 'demo-board' } as const;
    return [
      { ...base, id: 'demo-board#value.r.value', label: this.words_.value, on: ['r'], ask: [{ name: 'v', label: this.words_.valueAsk, choose: [10, 22, 47].map((v) => ({ id: String(v), label: `${v} u` })), value: 'a.value' }], do: [{ set: { 'a.value': 'v' } }] },
      { ...base, id: 'demo-board#move', label: this.words_.move, icon: 'move', on: ['part'], ask: [{ name: 'p', label: this.words_.where, place: true }], do: [{ move: 'a', to: 'p' }] },
      { ...base, id: 'bench-base#remove', label: 'NOT THE KITS', icon: 'remove', on: ['part'], ask: [], do: [{ remove: 'a' }] }
    ];
  }
  parts: Part[] = [];
  groups: Record<string, string> = {};
  running_ = false;
  timer: ReturnType<typeof setTimeout> | null = null;
  n = 0;
  /** It runs for 400 ms and then stops by itself (the header must show ▶ again). */
  running() { return this.running_; }
  constructor(readonly id: string, readonly name: string, readonly kinds: { id: string; label: string; count: number }[], readonly partOptions: readonly string[], readonly slots = 12) { super(); }
  part(id: string) { return this.parts.find((p) => p.id === id); }
  perform(step: Step, names: Names): boolean {
    if ('insert' in step) {
      const kind = String(names[step.insert] ?? '');
      const at = addrs(names[step.at ?? 'a'])[0];
      const slot = (at?.at as { slot?: number } | undefined)?.slot;
      if (typeof slot !== 'number' || this.parts.some((p) => p.slot === slot)) return false;
      if (this.left(kind) <= 0) return false;
      const id = `p${++this.n}`;
      this.parts.push({ id, kind, slot, value: 10 });
      this.made = { object: this.id, at: { part: id } };
      this.tell(); return true;
    }
    if ('move' in step) {
      const slot = (addrs(names[step.to])[0]?.at as { slot?: number } | undefined)?.slot;
      if (typeof slot !== 'number' || this.parts.some((p) => p.slot === slot)) return false;
      const moving = addrs(names[step.move]).map((a) => this.part((a.at as { part?: string }).part ?? '')).filter((p): p is Part => p !== undefined);
      for (const p of moving) p.slot = slot;
      if (moving.length > 0) this.tell();
      return moving.length > 0;
    }
    if ('remove' in step) {
      const all = addrs(names[step.remove]).map((a) => a.at as { part?: string; group?: string });
      /* an address with `group` takes only the part's membership, never the part (as a scene and a program do) */
      for (const x of all) if (typeof x.group === 'string' && x.part !== undefined && this.groups[x.part] === x.group) delete this.groups[x.part];
      const ids = all.filter((x) => typeof x.group !== 'string').map((x) => x.part);
      this.parts = this.parts.filter((p) => !ids.includes(p.id));
      for (const id of ids) if (id !== undefined) delete this.groups[id];
      this.tell(); return true;
    }
    if ('mark' in step) { for (const a of addrs(names[step.mark])) { const id = (a.at as { part?: string }).part; if (id) this.groups[id] = String(names[step.in]); } this.tell(); return true; }
    if ('run' in step) {
      if (this.timer !== null) clearTimeout(this.timer);
      this.running_ = step.run === 'start';
      if (this.running_) this.timer = setTimeout(() => { this.running_ = false; this.timer = null; this.tell(); }, 400);
      this.tell(); return true;
    }
    if ('set' in step) {
      let any = false;
      for (const [key, source] of Object.entries(step.set)) {
        const [who, field] = key.includes('.') ? key.split('.') : ['a', key];
        const v = Number(names[source as string] ?? source);
        if (field !== 'value' || !Number.isFinite(v)) continue;
        for (const a of addrs(names[who!])) { const p = this.part((a.at as { part?: string }).part ?? ''); if (p !== undefined) { p.value = v; any = true; } }
      }
      if (any) this.tell();
      return any;
    }
    if ('write' in step || 'connect' in step) return true;
    return false;
  }
  left(kind: string) { return (this.kinds.find((k) => k.id === kind)?.count ?? 0) - this.parts.filter((p) => p.kind === kind).length; }
  kindsAt(at: Address): readonly string[] {
    const r = at.at as { part?: string; slot?: number };
    if (r.part !== undefined) { const p = this.part(r.part); return p === undefined ? [] : ['part', p.kind]; }
    return typeof r.slot === 'number' ? ['place'] : [];
  }
  options(at: Address) { return this.kindsAt(at).includes('part') ? this.partOptions : []; }
  properties(at: Address) { const p = this.part((at.at as { part?: string }).part ?? ''); return p === undefined ? [] : [{ label: 'value', value: `${p.value} u` }, { label: 'place', value: String(p.slot + 1) }]; }
  find() { return this.parts.map((p) => ({ object: this.id, at: { part: p.id } })); }
  valuesAt(at: Address) { const p = this.part((at.at as { part?: string }).part ?? ''); return p === undefined ? {} : { value: p.value }; }
  reveal() { /* all in view */ }
  rectOf(at: Address) {
    const r = at.at as { part?: string; slot?: number };
    const slot = r.part !== undefined ? this.part(r.part)?.slot : r.slot;
    const el = at.object !== this.id || slot === undefined ? null : document.querySelector(`[data-demo="${this.id}"] [data-slot="${slot}"]`);
    if (el === null) return null;
    const b = el.getBoundingClientRect();
    return { x: b.left, y: b.top, w: b.width, h: b.height };
  }
  stock() { return this.kinds.map((k) => ({ id: k.id, label: k.label, left: this.left(k.id) })); }
  linkKinds() { return [{ id: 'wire', label: 'wire' }]; }
  layers() { return [{ id: 'level', label: 'Level' }, { id: 'time', label: 'Time' }]; }
  members(): readonly BenchMember[] { return Object.entries(this.groups).map(([part, group]) => ({ group, at: { object: this.id, at: { part } } })); }
  words(at: Address) { const p = this.part((at.at as { part?: string }).part ?? ''); return p === undefined ? `#${((at.at as { slot?: number }).slot ?? 0) + 1}` : `${p.kind.toUpperCase()}${p.id.slice(1)}`; }
  /** Its names for a goal line: how many parts lie on it (and the first object's name wins: the text has no `parts`). */
  env() { return { names: { parts: this.parts.length, words: -1 }, functions: new Map() }; }
  snapshot() { return { parts: this.parts, groups: this.groups, n: this.n }; }
  load(s: unknown) { const x = (s ?? {}) as { parts?: Part[]; groups?: Record<string, string>; n?: number }; this.parts = [...(x.parts ?? [])]; this.groups = { ...(x.groups ?? {}) }; this.n = x.n ?? 0; this.tell(); }
  readonly View = (p: ObjectViewProps) => <BoardView {...p} />;
}

function BoardView({ object, view, hand, selected, onApply, onSelect }: ObjectViewProps) {
  const o = object as DemoBoard;
  const sel = new Set(selected.map((a) => (a.at as { part?: string }).part));
  const cols = view.zoom === 0 ? 6 : view.zoom === 1 ? 4 : 3;
  return (
    <div className={`demo-board is-cols-${cols}${o.running() ? ' is-running' : ''}`} data-demo={o.id} data-demo-choices={hand?.choices === undefined ? '' : Object.values(hand.choices).join(',')}>
      {Array.from({ length: o.slots }, (_, slot) => {
        const p = o.parts.find((x) => x.slot === slot);
        const g = p === undefined ? undefined : view.groups.find((x) => x.id === o.groups[p.id]);
        return (
          <button key={slot} type="button" className={`demo-slot${p ? ' has-part' : ''}${hand !== null && !p ? ' is-lit' : ''}${p && sel.has(p.id) ? ' is-sel' : ''}`} data-slot={slot}
            style={g ? { outline: `3px solid ${colorOf(g.color)}` } : undefined}
            onClick={() => {
              const at: Address = p ? { object: o.id, at: { part: p.id } } : { object: o.id, at: { slot } };
              if (hand !== null) onApply(at); else onSelect(p ? at : null);
            }}>
            {p ? `${p.kind.toUpperCase()}${p.id.slice(1)} · ${p.value}` : ''}
            {g && <b className="demo-letter" style={{ background: colorOf(g.color) }}>{g.letter}</b>}
          </button>
        );
      })}
    </div>
  );
}

export const demoView = (v: BenchView) => v;
