/**
 * 2026-12-22 — THE TEXT AS AN OBJECT OF THE WORKBENCH (order §6.5, §6.6, §8, §4.3; ledger G1–G4, G6–G8, K9). A `BenchObject`
 * (`bench/benchTypes.ts`) over a `TextRun`: the bench knows nothing of texts; this says which steps of the alphabet a text performs,
 * what kinds of things stand at a place, which tools are offered on them (from the kits, never from a component), and draws itself
 * (`TextView.tsx`).
 *
 * PLACES (`Address.at`, plain JSON, stored with the bench):
 *   { t, a, b }                   words a–b of text t (from 0, in the whole text): a word, a phrase, a verse
 *   { mark, g?, w?, t?, a?, b? }  a piece (a mark of group g; w: the word touched in it; t/a/b: where it lies, for the verdicts)
 *   { link, from? }               a link (from: the piece whose number was touched)
 *   { group }                     all pieces of a group (a group removed from the bench)
 *
 * STEPS it performs: mark (into a group, with the mark's fields) · connect (a link of a kind) · remove (a mark, a link, words out of
 * the groups, a whole group) · write (a note) · set (`a.split` = the word to split before, `a.join` = one with the piece of its group
 * right beside it, `a.words` = [first, last], `a.from`,
 * `a.to`, `a.note`, `a.group`, any other name = a field of the mark) · find (an expression over a word `it`, or plain words) · show.
 *
 * Several objects may stand over ONE run (one per text: Luke above, Isaiah below): links go across them, `onFollow` brings the
 * other one to the other end. Their snapshots are the same state. What the bench reads for a verdict comes once across them: a piece
 * from the first object that shows its text (`members`), a link from the one that shows its first end (`links`, WB-FRAME-24).
 */

import { t } from '../../../core/i18n';
import { isExprError, isList, isRecord, makeRecord, newEnv, toNum, truth, type Env, type Val, type ValRecord } from '../expr';
import { wordForm, wordsOf } from '../../../library/words';
import type { Address, BenchGroup, BenchMember, BenchObject, BenchView, MarkKind, Step, StepName } from '../bench/benchTypes';
import { segmentAddress, verseOf, wordAt, type TextSource, type TextThing } from './textModel';
import { clampScale, readLook, START_LOOK, ZOOM, type TableLook } from './textTable';
import { textStateOf, type TextRun, type TextSeg, type TextState } from './textRun';

export type TextAt =
  | { readonly kind: 'range'; readonly t: string; readonly a: number; readonly b: number }
  | { readonly kind: 'mark'; readonly mark: string; readonly g: string | null; readonly w: number | null }
  | { readonly kind: 'link'; readonly link: string; readonly from: string | null }
  | { readonly kind: 'group'; readonly group: string };

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const int = (v: unknown): number | null => (typeof v === 'number' && Number.isInteger(v) ? v : null);

/** An address of a text, read (null: not one of a text). */
export function readTextAt(at: unknown): TextAt | null {
  if (!isObj(at)) return null;
  if (typeof at.mark === 'string') return { kind: 'mark', mark: at.mark, g: typeof at.g === 'string' ? at.g : null, w: int(at.w) };
  if (typeof at.link === 'string') return { kind: 'link', link: at.link, from: typeof at.from === 'string' ? at.from : null };
  if (typeof at.group === 'string') return { kind: 'group', group: at.group };
  const a = int(at.a); const b = int(at.b);
  if (typeof at.t === 'string' && a !== null && b !== null && b >= a) return { kind: 'range', t: at.t, a, b };
  return null;
}

/**
 * The objects that stand over one run, and which texts each shows (links go across them). The first of them KEEPS the run in its
 * snapshot; the others' snapshots only say who keeps it (`{ keptBy }`), so a bench stores the run once, not once per object.
 */
const FAMILY = new WeakMap<TextRun, Map<string, readonly string[]>>();

/** Objects made together over a run start a family of their own: those of an earlier making (not on any bench now) keep nothing. */
export function startFamily(run: TextRun): void { FAMILY.delete(run); }

/** The snapshot of an object whose run another object keeps: who keeps it (`null`: it is no such snapshot). */
const keptBy = (v: unknown): string | null => (isObj(v) && typeof v.keptBy === 'string' && Object.keys(v).length === 1 ? v.keptBy : null);

export interface TextObjectOptions {
  readonly id: string;
  readonly run: TextRun;
  /** The texts of the run this object shows (default: all of them). */
  readonly texts?: readonly string[];
  readonly name?: string;
  /** The bench's groups (for names, letters, kinds); without it, those the view last brought. */
  readonly groups?: () => readonly BenchGroup[];
  /** The kinds of marks of the bench's kits (whether a group's pieces may overlap, its options). */
  readonly marks?: ReadonlyMap<string, MarkKind>;
}

type Names = Readonly<Record<string, readonly Address[] | number | string>>;

/** The part of the object its view needs (`TextView.tsx`). */
export interface TextHost {
  readonly id: string;
  readonly run: TextRun;
  readonly texts: readonly TextSource[];
  /** The groups as the bench names them now (the view's, or the registry). */
  groups(): readonly BenchGroup[];
  learn(groups: readonly BenchGroup[]): void;
  onReveal(hear: (at: TextAt) => void): () => void;
  /** Which object of the family shows this text. */
  objectFor(text: string): string | null;
  /** A piece longer or shorter (its handles). */
  resize(segId: string, a: number, b: number): boolean;
  /** 2026-12-25 — a piece cut in two before word `w` (the scissors between two of its words). */
  split(segId: string, w: number): boolean;
  /** 2026-12-25 — two pieces of one group right next to each other made one (the sign between them). */
  join(first: string, second: string): boolean;
  /** 2026-12-25 — what the bench's message line says while a tool that marks words is in the hand (null: its usual sentence). */
  toolHint(text: string | null): void;
  /** Is this address one of this run's (this object's or another over the same run)? */
  ownsAddress(a: Address): boolean;
  /** 2026-12-24 (SCREEN §9) — what the view asks the learner now (a lifted handle: "tap the word…"); the bench says it (`notice`). */
  tell(text: string | null): void;
  /** 2026-12-26 — how the learner laid the texts on the table and how large the letters are (`textTable.ts`): a view, never the work. */
  look(): TableLook;
  setLook(next: TableLook): void;
  onLook(hear: () => void): () => void;
  /** − and + of the bench: the view makes the step (around the middle of what is seen). */
  onZoomStep(hear: (step: 1 | -1) => void): () => void;
  /** 2026-12-24 (SCREEN §7) — the view says where a thing stands (`rectOf`). */
  onRect(answer: (at: TextAt) => { readonly x: number; readonly y: number; readonly w: number; readonly h: number } | null): () => void;
}

export class TextObject implements BenchObject, TextHost {
  readonly id: string;
  readonly name: string;
  readonly run: TextRun;
  readonly texts: readonly TextSource[];
  readonly steps: ReadonlySet<StepName> = new Set<StepName>(['mark', 'connect', 'remove', 'write', 'set', 'find', 'show']);
  readonly runs = false;
  View!: BenchObject['View'];
  private readonly given: (() => readonly BenchGroup[]) | null;
  private readonly marks: ReadonlyMap<string, MarkKind>;
  private seen: readonly BenchGroup[] = [];
  /** Every group of the registry a view has shown (SCREEN §6: one left out of a later view is another task's). */
  private readonly everSeen = new Set<string>();
  private readonly reveals = new Set<(at: TextAt) => void>();
  private readonly rects = new Set<(at: TextAt) => { readonly x: number; readonly y: number; readonly w: number; readonly h: number } | null>();
  /** Its entry in the family (the texts it shows): leaving, it takes out only this one. */
  private readonly entry: readonly string[];

  constructor(o: TextObjectOptions) {
    this.id = o.id;
    this.run = o.run;
    const want = o.texts === undefined || o.texts.length === 0 ? null : new Set(o.texts);
    this.texts = o.run.world.texts.filter((x) => want === null || want.has(x.id));
    this.name = o.name ?? this.texts.map((x) => x.label).join(' · ');
    this.given = o.groups ?? null;
    this.marks = o.marks ?? new Map();
    let family = FAMILY.get(o.run);
    if (family === undefined) { family = new Map(); FAMILY.set(o.run, family); }
    this.entry = this.texts.map((x) => x.id);
    family.set(this.id, this.entry);
    /* a group of the bench lies over others as its kind of mark says; the kit's own categories as the kit says */
    o.run.setOverlap((cat) => this.overlapOf(cat));
    o.run.setGroups(() => this.groupsKnown());
  }

  /* -- groups -------------------------------------------------------------------------------------------------------------- */

  groups(): readonly BenchGroup[] { return this.given?.() ?? this.seen; }
  learn(groups: readonly BenchGroup[]): void { this.seen = groups; }
  /** The kit's categories as prepared groups (the author's; matched by content like any other). */
  prepared(): BenchGroup[] {
    return this.run.world.kit.categories.map((c) => ({ id: c.id, kind: '', name: c.label, color: c.color, letter: c.letter, prepared: true }));
  }
  private markKindOf(cat: string): MarkKind | undefined {
    const g = this.groups().find((x) => x.id === cat);
    return g === undefined ? undefined : this.marks.get(g.kind) ?? [...this.marks.values()].find((m) => m.id === g.kind || `${m.ref}#${m.id}` === g.kind);
  }
  private overlapOf(cat: string | null): boolean {
    const kit = this.run.world.kit;
    if (cat === null || kit.categories.some((c) => c.id === cat)) return kit.overlap;
    /* a group made on the bench: as its kind of mark says (a learner's groups may overlap unless the kind says no) */
    return this.markKindOf(cat)?.overlap ?? true;
  }
  private groupsKnown() {
    const own = this.groups();
    const cats = this.run.world.kit.categories.filter((c) => !own.some((g) => g.id === c.id)).map((c) => ({ id: c.id, name: c.label, letter: c.letter, kind: '' }));
    return [...own.map((g) => ({ id: g.id, name: g.name, letter: g.letter, kind: g.kind })), ...cats];
  }
  private groupName(cat: string | null): string {
    if (cat === null) return '';
    return this.groups().find((g) => g.id === cat)?.name ?? this.run.world.kit.categories.find((c) => c.id === cat)?.label ?? cat;
  }

  /* -- places -------------------------------------------------------------------------------------------------------------- */

  private family(): Map<string, readonly string[]> { return FAMILY.get(this.run) ?? new Map([[this.id, this.texts.map((x) => x.id)]]); }
  /** Is this address one of this run's (this object's or a sibling's)? */
  private owns(a: Address): boolean { return this.family().has(a.object); }
  ownsAddress(a: Address): boolean { return this.owns(a); }
  private shows(text: string): boolean { return this.texts.some((x) => x.id === text); }
  objectFor(text: string): string | null {
    if (this.shows(text)) return this.id;
    return this.ownerOf(text);
  }
  /** The object of the family that hands a text's pieces and links to the bench (the first that shows it): each one once, however
   *  many objects stand over the run (`benchGiven` reads them all). */
  private ownerOf(text: string): string | null {
    for (const [id, texts] of this.family()) if (texts.includes(text)) return id;
    return null;
  }
  /** A piece as an address of the object that shows it, with where it lies (`t`, `a`, `b`: what a verdict reads). */
  private pieceAddress(g: TextSeg): Address | null {
    const object = this.ownerOf(g.t);
    return object === null ? null : { object, at: { mark: g.id, g: g.cat, t: g.t, a: g.a, b: g.b } };
  }
  private placesOf(v: Names[string] | undefined): TextAt[] {
    if (!Array.isArray(v)) return [];
    return (v as readonly Address[]).flatMap((a) => { if (!isObj(a) || !this.owns(a)) return []; const x = readTextAt(a.at); return x === null ? [] : [x]; });
  }
  private textOf(id: string): TextSource | undefined { return this.run.text(id); }
  /** A range of a whole verse (or verses)? */
  private wholeVerses(t: string, a: number, b: number): boolean {
    const text = this.textOf(t);
    if (text === undefined) return false;
    const v1 = text.verses[verseOf(text, a)]!; const v2 = text.verses[verseOf(text, b)]!;
    return a === v1.start && b === v2.start + v2.spans.length - 1;
  }

  kindsAt(at: Address): readonly string[] {
    const x = readTextAt(at.at);
    if (x === null) return [];
    if (x.kind === 'mark') {
      const g = this.run.seg(x.mark);
      if (g === undefined) return [];
      const kind = g.cat === null ? undefined : this.groups().find((y) => y.id === g.cat)?.kind;
      return ['mark', ...(kind === undefined || kind === '' ? [] : [kind])];
    }
    if (x.kind === 'link') { const l = this.run.state().links.find((y) => y.id === x.link); return l === undefined ? [] : ['link', l.kind]; }
    if (x.kind === 'group') return ['group'];
    const text = this.textOf(x.t);
    if (text === undefined || x.b >= text.words) return [];
    const whole = this.wholeVerses(x.t, x.a, x.b);
    if (x.a === x.b) return whole ? ['word', 'verse'] : ['word'];
    return whole ? ['verse', 'phrase'] : ['phrase'];
  }

  options(at: Address): readonly string[] {
    const x = readTextAt(at.at);
    const kit = this.run.world.kit;
    if (x === null || x.kind === 'group') return [];
    if (x.kind === 'mark') {
      const g = this.run.seg(x.mark);
      if (g === undefined) return [];
      const cat = g.cat === null ? undefined : kit.categories.find((c) => c.id === g.cat);
      const kind = g.cat === null ? undefined : this.markKindOf(g.cat);
      return kind?.options ?? cat?.options ?? kit.options.mark;
    }
    if (x.kind === 'link') {
      const l = this.run.state().links.find((y) => y.id === x.link);
      return (l === undefined ? null : kit.linkKinds.find((k) => k.id === l.kind)?.options) ?? kit.options.link;
    }
    const first = this.kindsAt(at)[0] as TextThing | undefined;
    return first === undefined ? [] : kit.options[first] ?? [];
  }

  /** A piece in a few words: „Łk 4,28: all were filled…". */
  private excerpt(t: string, a: number, b: number, most = 6): string {
    const text = this.textOf(t);
    if (text === undefined) return '';
    const words: string[] = [];
    for (let w = a; w <= b && words.length < most; w += 1) words.push(wordAt(text, w));
    return `${words.join(' ')}${b - a + 1 > most ? ' …' : ''}`;
  }
  private locOf(t: string, a: number, b: number): string { const text = this.textOf(t); return text === undefined ? '' : segmentAddress(text, a, b).loc; }

  words(at: Address): string {
    const x = readTextAt(at.at);
    if (x === null || x.kind === 'group') return x === null ? '' : this.groupName(x.group);
    if (x.kind === 'range') return `${this.locOf(x.t, x.a, x.b)}: ${this.excerpt(x.t, x.a, x.b)}`;
    if (x.kind === 'mark') { const g = this.run.seg(x.mark); return g === undefined ? '' : `${this.locOf(g.t, g.a, g.b)}: ${this.excerpt(g.t, g.a, g.b)}`; }
    const l = this.run.state().links.find((y) => y.id === x.link);
    const sa = l === undefined ? undefined : this.run.seg(l.a);
    const sb = l === undefined ? undefined : this.run.seg(l.b);
    if (l === undefined || sa === undefined || sb === undefined) return '';
    const said = (g: TextSeg) => this.excerpt(g.t, g.a, g.b, 3);
    /* 2026-12-26 — what rests on what, in words (the arrow of the drawing) */
    const carrier = this.run.carrier(l);
    if (carrier === null) return `${l.n}: ${said(sa)} ↔ ${said(sb)}`;
    return `${l.n}: ${t('textLab.restsOn', carrier === sb.id ? { a: said(sa), b: said(sb) } : { a: said(sb), b: said(sa) })}`;
  }

  properties(at: Address): readonly { readonly label: string; readonly value: string }[] {
    const x = readTextAt(at.at);
    if (x === null) return [];
    if (x.kind === 'group') return [{ label: this.groupName(x.group), value: t('textLab.prop.pieces', { count: this.run.state().segs.filter((g) => g.cat === x.group).length }) }];
    if (x.kind === 'range') return [
      { label: this.excerpt(x.t, x.a, x.b, 3), value: this.locOf(x.t, x.a, x.b) },
      { label: t('textLab.prop.words'), value: t('textLab.words', { count: x.b - x.a + 1 }) }
    ];
    if (x.kind === 'mark') {
      const g = this.run.seg(x.mark);
      if (g === undefined) return [];
      const out = [
        { label: g.cat === null ? this.excerpt(g.t, g.a, g.b, 3) : this.groupName(g.cat), value: this.locOf(g.t, g.a, g.b) },
        { label: t('textLab.prop.words'), value: this.excerpt(g.t, g.a, g.b, 12) }
      ];
      if (g.note !== '') out.push({ label: t('textLab.note'), value: g.note });
      for (const [k, v] of Object.entries(g.fields ?? {})) out.push({ label: k, value: v });
      const links = this.run.state().links.filter((l) => l.a === g.id || l.b === g.id);
      if (links.length > 0) out.push({ label: t('textLab.links'), value: links.map((l) => String(l.n)).join(', ') });
      return out;
    }
    const l = this.run.state().links.find((y) => y.id === x.link);
    if (l === undefined) return [];
    const kind = this.run.world.kit.linkKinds.find((k) => k.id === l.kind);
    return [
      { label: kind?.label ?? l.kind, value: String(l.n) },
      { label: t('textLab.prop.ends'), value: this.words(at).replace(/^\d+: /, '') },
      { label: t('textLab.prop.shared'), value: t('textLab.shared', { count: this.run.sharedOf(l.id) }) }
    ];
  }

  /* -- values for expressions ---------------------------------------------------------------------------------------------- */

  /** A thing as a record of the language (`a` in a tool's expressions, `it` in a find). */
  recordAt(at: Address | TextAt): ValRecord | null {
    const x = 'kind' in at && typeof at.kind === 'string' && !('object' in at) ? at as TextAt : readTextAt((at as Address).at);
    if (x === null) return null;
    if (x.kind === 'range') return this.run.rangeRecord(x.t, x.a, x.b);
    if (x.kind === 'link') return this.run.linkRecord(x.link);
    if (x.kind === 'group') {
      const of = this.run.state().segs.filter((g) => g.cat === x.group);
      return makeRecord({ id: x.group, name: this.groupName(x.group), members: of.length, words: of.reduce((n, g) => n + g.b - g.a + 1, 0) });
    }
    const r = this.run.markRecord(x.mark);
    return r === null ? null : x.w === null ? r : makeRecord({ ...r.fields, at: x.w });
  }

  valuesAt(at: Address): Readonly<Record<string, number | string>> {
    const r = this.recordAt(at);
    const out: Record<string, number | string> = {};
    if (r !== null) for (const [k, v] of Object.entries(r.fields)) if (typeof v === 'number' || typeof v === 'string') out[k] = v;
    return out;
  }

  /** The names of an expression of a tool: places become records (one place) or lists of records, numbers and words stay. */
  private envOf(names: Names | undefined): Env {
    const env = newEnv();
    this.run.publish(env);
    for (const [k, v] of Object.entries(names ?? {})) {
      if (typeof v === 'number' || typeof v === 'string') { env[k] = v; continue; }
      const recs = this.placesOf(v).flatMap((x) => { const r = this.recordAt(x); return r === null ? [] : [r]; });
      env[k] = (k === 'a' || k === 'b') && recs.length > 0 ? recs[0]! : recs;
    }
    return env;
  }

  /** A value of a `set` or a field: a name of places → the first word of the first place; else an expression over the names. */
  private valueOf(source: string, names: Names): Val {
    const own = names[source];
    if (Array.isArray(own)) {
      const x = this.placesOf(own)[0];
      if (x === undefined) return '';
      if (x.kind === 'range') return x.a;
      if (x.kind === 'mark') return x.w ?? this.run.seg(x.mark)?.a ?? '';
      return '';
    }
    if (typeof own === 'number' || typeof own === 'string') return own;
    const e = this.run.compileOver(source);
    return isExprError(e) ? source : e.run(this.envOf(names));
  }
  private nameValue(name: string | undefined, names: Names): string | null {
    if (name === undefined) return null;
    const v = names[name];
    return typeof v === 'string' ? v : typeof v === 'number' ? String(v) : Array.isArray(v) ? null : name;
  }

  /* -- the steps ------------------------------------------------------------------------------------------------------------ */

  perform(step: Step, names: Names): boolean {
    const run = this.run;
    if ('mark' in step) {
      const group = this.nameValue(step.in, names);
      if (group === null || group === '') return false;
      const fields = step.fields === undefined ? null : Object.fromEntries(Object.entries(step.fields).map(([k, src]) => [k, String(this.valueOf(src, names))]));
      let ok = false;
      for (const x of this.placesOf(names[step.mark])) {
        const g = x.kind === 'mark' ? run.seg(x.mark) : undefined;
        const id = x.kind === 'range' ? run.mark(x.t, x.a, x.b, group) : g !== undefined ? run.mark(g.t, g.a, g.b, group) : null;
        if (id === null) continue;
        ok = true;
        if (fields !== null) run.setFields(id, fields);
      }
      return ok;
    }
    if ('connect' in step) {
      const [ax, bx] = [this.placesOf(names[step.connect[0]])[0], this.placesOf(names[step.connect[1]])[0]];
      if (ax === undefined || bx === undefined) return false;
      const kinds = this.run.world.kit.linkKinds.filter((k) => run.offered('linkKinds', k.id));
      const kind = this.nameValue(step.as, names) ?? kinds[0]?.id ?? '';
      const ea = this.endOf(ax);
      const eb = this.endOf(bx);
      /* both pieces and the link in ONE step (SCREEN §10.2): nothing changes when it cannot be made */
      return ea !== null && eb !== null && run.connect(ea, eb, kind) !== null;
    }
    if ('remove' in step) {
      let ok = false;
      for (const x of this.placesOf(names[step.remove])) ok = this.removeOne(x) || ok;
      return ok;
    }
    if ('write' in step) {
      const text = this.nameValue(step.text, names) ?? '';
      let ok = false;
      for (const x of this.placesOf(names[step.write])) {
        const id = x.kind === 'mark' ? x.mark : x.kind === 'range' ? run.mark(x.t, x.a, x.b, null) : null;
        if (id === null) continue;
        ok = run.note(id, text) || ok;
        run.sweep();
      }
      return ok;
    }
    if ('set' in step) {
      let ok = false;
      for (const [key, src] of Object.entries(step.set)) {
        const dot = key.indexOf('.');
        const who = dot < 0 ? 'a' : key.slice(0, dot);
        const prop = dot < 0 ? key : key.slice(dot + 1);
        const value = this.valueOf(src, names);
        for (const x of this.placesOf(names[who])) ok = this.setOne(x, prop, value) || ok;
      }
      return ok;
    }
    /* find binds through `find`; show is the bench's (a view): both are fine here */
    return 'find' in step || 'show' in step;
  }

  /** What a place stands for as a link's end: a mark itself (its id), or the words (a piece of no group is made on them). */
  private endOf(x: TextAt): string | { readonly t: string; readonly a: number; readonly b: number } | null {
    if (x.kind === 'mark') return this.run.seg(x.mark) === undefined ? null : x.mark;
    if (x.kind === 'range') return { t: x.t, a: x.a, b: x.b };
    return null;
  }

  private removeOne(x: TextAt): boolean {
    const run = this.run;
    if (x.kind === 'link') return run.unlink(x.link);
    if (x.kind === 'group') return run.dropGroup(x.group);
    if (x.kind === 'range') return run.cut(x.t, x.a, x.b);
    const g = run.seg(x.mark);
    if (g === undefined) return false;
    /* given away meanwhile (a tool that marks it elsewhere first): it is no longer that group's — nothing more to take away */
    if (x.g !== null && g.cat !== x.g) return true;
    if (g.cat === null) return run.removeSeg(g.id);
    /* what the mark held (links, a note, stones) goes over to a piece on exactly the same words, if there is one */
    const twin = run.state().segs.find((y) => y.id !== g.id && y.t === g.t && y.a === g.a && y.b === g.b && y.cat !== null);
    return twin !== undefined ? run.handOver(g.id, twin.id) : run.colour(g.id, null);
  }

  private setOne(x: TextAt, prop: string, value: Val): boolean {
    const run = this.run;
    if (x.kind !== 'mark') return false;
    const g = run.seg(x.mark);
    if (g === undefined) return false;
    const n = (v: Val): number => (typeof v === 'number' ? v : isRecord(v) ? toNum(v.fields.w ?? v.fields.from ?? NaN) : toNum(v));
    switch (prop) {
      case 'split': { const w = n(value); return Number.isInteger(w) && run.split(g.id, w); }
      case 'words': {
        const pair = isList(value) ? value.map(n) : [];
        return pair.length === 2 && pair.every(Number.isInteger) && run.resize(g.id, Math.min(pair[0]!, pair[1]!), Math.max(pair[0]!, pair[1]!));
      }
      case 'from': { const w = n(value); return Number.isInteger(w) && w <= g.b && run.resize(g.id, w, g.b); }
      case 'to': { const w = n(value); return Number.isInteger(w) && w >= g.a && run.resize(g.id, g.a, w); }
      /* 2026-12-25 — the piece of the same group right after it (else right before it) becomes one with it */
      case 'join': { const h = besideOf(run, g); return h !== null && run.join(g.id, h.id); }
      case 'note': return run.note(g.id, typeof value === 'string' ? value : String(value));
      case 'group': return typeof value === 'string' && value !== '' && run.colour(g.id, value);
      default: return /^[\p{L}_][\p{L}\p{N}_-]*$/u.test(prop) && run.setFields(g.id, { [prop]: typeof value === 'string' ? value : String(value) });
    }
  }

  resize(segId: string, a: number, b: number): boolean { return this.run.resize(segId, a, b); }
  split(segId: string, w: number): boolean { return this.run.split(segId, w); }
  join(first: string, second: string): boolean { return this.run.join(first, second); }
  /** 2026-12-25 — the sentence for the message line while a marking tool is held (`Workbench.tsx` asks `toolLine`). */
  private hint: string | null = null;
  toolHint(text: string | null): void {
    if (text === this.hint) return;
    this.hint = text;
    for (const f of [...this.hearers]) f();
  }
  toolLine(): string | null { return this.hint; }

  /* -- find ------------------------------------------------------------------------------------------------------------------- */

  /**
   * FIND: an expression over a word (`it.form == a.form`, `contains(lower(it.word), lower(q))`) gives the words for which it holds; what
   * is no such expression (a word typed into the find field: "book", "stood up") is looked for as words — by form or headword, a single
   * word also by its beginning.
   */
  find(query: string, names?: Names): readonly Address[] {
    const q = query.trim();
    if (q === '') return [];
    const records = this.run.wordRecords();
    const e = this.run.compileOver(q);
    const known = new Set(['it', 'i', ...Object.keys(names ?? {}), ...this.run.names()]);
    const out: Address[] = [];
    if (!isExprError(e) && e.reads.every((n) => known.has(n))) {
      const env = this.envOf(names);
      for (const text of this.texts) (records.get(text.id) ?? []).forEach((it, w) => {
        const one = Object.create(env) as Env;
        one.it = it;
        if (truth(e.run(one))) out.push({ object: this.id, at: { t: text.id, a: w, b: w } });
      });
      return out;
    }
    const said = wordsOf(q).map((w) => wordForm(w)).filter((w) => w !== '');
    if (said.length === 0) return [];
    const heads = said.map((f) => this.run.world.kit.forms.get(f) ?? f);
    for (const text of this.texts) {
      const recs = records.get(text.id) ?? [];
      const hit = (r: ValRecord, k: number): boolean => {
        const form = String(r.fields.form ?? ''); const lemma = String(r.fields.lemma ?? '');
        return form === said[k] || lemma === heads[k] || (said.length === 1 && said[0]!.length >= 3 && form.startsWith(said[0]!));
      };
      for (let w = 0; w + said.length <= recs.length; w += 1) {
        if (said.every((_, k) => hit(recs[w + k]!, k))) out.push({ object: this.id, at: { t: text.id, a: w, b: w + said.length - 1 } });
      }
    }
    return out;
  }

  reveal(at: Address): void {
    if (!this.owns(at)) return;
    const x = readTextAt(at.at);
    if (x !== null) for (const hear of [...this.reveals]) hear(x);
  }
  onReveal(hear: (at: TextAt) => void): () => void { this.reveals.add(hear); return () => { this.reveals.delete(hear); }; }

  stock() { return []; }
  linkKinds() { return this.run.world.kit.linkKinds.filter((k) => this.run.offered('linkKinds', k.id)).map((k) => ({ id: k.id, label: k.label })); }
  layers() { return this.run.world.kit.layers.filter((l) => this.run.offered('layers', l.id)).map((l) => ({ id: l.id, label: l.label })); }

  /** The pieces of the groups in this object's texts (a text two objects show: given by the first of them). */
  members(): readonly BenchMember[] {
    return this.run.state().segs.filter((g) => g.cat !== null && this.ownerOf(g.t) === this.id).map((g) => ({
      group: g.cat!, at: { object: this.id, at: { mark: g.id, g: g.cat, t: g.t, a: g.a, b: g.b } }, ...(g.fields === undefined ? {} : { fields: g.fields })
    }));
  }

  /** 2026-12-26 — what the learner marked without a group (not the author's own pieces that never had one: nobody marked them). */
  loose(): readonly Address[] {
    const given = new Set(this.run.world.segments.filter((g) => g.cat === null).map((g) => g.id));
    return this.run.state().segs.flatMap((g) => {
      const at = g.cat !== null || given.has(g.id) || this.ownerOf(g.t) !== this.id ? null : this.pieceAddress(g);
      return at === null ? [] : [at];
    });
  }

  /**
   * THE LINKS THE LEARNER DREW (WB-FRAME-24), both ends as addresses — in this object or across, in the object that shows each end — for
   * a verdict's `linked(a, b, kind)` and the bench's answer (`benchGiven`). Each link once across the objects over this run: the object
   * that shows its first end gives it. An end in a text no object shows cannot be addressed: such a link is not given.
   */
  links(): readonly { readonly kind: string; readonly a: Address; readonly b: Address; readonly at: Address }[] {
    const out: { kind: string; a: Address; b: Address; at: Address }[] = [];
    for (const l of this.run.state().links) {
      const ga = this.run.seg(l.a);
      const gb = this.run.seg(l.b);
      const a = ga === undefined ? null : this.pieceAddress(ga);
      const b = gb === undefined ? null : this.pieceAddress(gb);
      /* 2026-12-24 (SCREEN §8) — `at`: the link's own address (each link its own, also several at one word) */
      if (a !== null && b !== null && a.object === this.id) out.push({ kind: l.kind, a, b, at: { object: this.id, at: { link: l.id } } });
    }
    return out;
  }

  /**
   * 2026-12-24 (SCREEN §7) — WHERE A THING STANDS on the screen (viewport px): words, a mark, a link (its line, or its number). The view
   * that draws this object answers (`onRect`); null: not drawn now (no view, the overview, the verse not shown).
   */
  rectOf(at: Address): { readonly x: number; readonly y: number; readonly w: number; readonly h: number } | null {
    if (at.object !== this.id) return null;
    const x = readTextAt(at.at);
    if (x === null) return null;
    for (const ask of [...this.rects]) { const r = ask(x); if (r !== null) return r; }
    return null;
  }
  onRect(answer: (at: TextAt) => { readonly x: number; readonly y: number; readonly w: number; readonly h: number } | null): () => void {
    this.rects.add(answer);
    return () => { this.rects.delete(answer); };
  }

  env(view: Pick<BenchView, 'groups' | 'members'>): { readonly names: Readonly<Record<string, unknown>>; readonly functions: ReadonlyMap<string, unknown> } {
    if (view.groups.length > 0) this.seen = view.groups;
    /* SCREEN §6: a group of the registry that this view leaves out (another task's) is not seen by the text's own functions either */
    const shown = new Set(view.groups.map((g) => g.id));
    for (const id of shown) this.everSeen.add(id);
    const hidden = shown.size === 0 ? new Set<string>() : new Set([...this.everSeen].filter((id) => !shown.has(id)));
    const names = newEnv();
    this.run.publish(names);
    return { names, functions: this.run.functions(hidden) };
  }

  /** Which object of the family keeps the run in its snapshot (the first). */
  private keeper(): string { const first = this.family().keys().next(); return first.done === true ? this.id : first.value; }
  /** The whole state — kept by the first object of the family; the others say who keeps it. */
  snapshot(): unknown {
    const keeper = this.keeper();
    return keeper === this.id ? JSON.parse(JSON.stringify(this.run.state())) as TextState : { keptBy: keeper };
  }
  /**
   * A stored state back: the state (also one every object of a family kept before WB-TEXT-12), an old shot of a text lab (version 1,
   * `{ things, text }`: its text), or a reference to the object that keeps the run (nothing to do here: that one loads it). What is no
   * state at all gives the author's start, never an empty text.
   */
  load(state: unknown): void {
    if (keptBy(state) !== null) return;
    this.run.load(textStateOf(state));
  }
  /* -- 2026-12-26 — the view: the table and the letters, for the session --------------------------------------------------------- */

  private table: TableLook = START_LOOK;
  private tableKey: string | null = null;
  private readonly lookers = new Set<() => void>();
  private readonly zoomers = new Set<(step: 1 | -1) => void>();
  readonly zooms = {
    by: (step: 1 | -1): void => { for (const f of [...this.zoomers]) f(step); },
    can: (step: 1 | -1): boolean => clampScale(this.table.scale) !== (step > 0 ? ZOOM.max : ZOOM.min),
    subscribe: (listener: () => void): (() => void) => this.onLook(listener)
  };
  keepView(key: string): void {
    this.tableKey = key;
    try { const kept = sessionStorage.getItem(key); if (kept !== null) this.table = readLook(JSON.parse(kept)); } catch { /* as it opens */ }
  }
  look(): TableLook { return this.table; }
  setLook(next: TableLook): void {
    this.table = next;
    if (this.tableKey !== null) try { sessionStorage.setItem(this.tableKey, JSON.stringify(next)); } catch { /* only for now */ }
    for (const f of [...this.lookers]) f();
  }
  onLook(hear: () => void): () => void { this.lookers.add(hear); return () => { this.lookers.delete(hear); }; }
  onZoomStep(hear: (step: 1 | -1) => void): () => void { this.zoomers.add(hear); return () => { this.zoomers.delete(hear); }; }

  /** 2026-12-24 (SCREEN §9) — what it asks now (a handle lifted: the next word tapped takes it there), never drawn over itself. */
  private told: string | null = null;
  private readonly hearers = new Set<() => void>();
  notice(): { readonly text: string; readonly danger: boolean } | null { return this.told === null ? null : { text: this.told, danger: false }; }
  tell(text: string | null): void {
    if (text === this.told) return;
    this.told = text;
    for (const f of [...this.hearers]) f();
  }
  subscribe(listener: () => void): () => void {
    const off = this.run.subscribe(listener);
    this.hearers.add(listener);
    return () => { off(); this.hearers.delete(listener); };
  }
  dispose(): void {
    this.reveals.clear();
    this.rects.clear();
    /* only its own entry: an object made again under the same id (or in a family started since) stays where it is */
    const family = FAMILY.get(this.run);
    if (family?.get(this.id) === this.entry) family.delete(this.id);
  }
}

/** The pieces of a word, for the view: those of a group first. */
export const piecesAt = (run: TextRun, t: string, w: number): TextSeg[] => run.segsAt(t, w).sort((x, y) => Number(x.cat === null) - Number(y.cat === null));

/**
 * 2026-12-25 — THE PIECES OF THE SAME GROUP RIGHT NEXT TO A PIECE (the word after its last, the word before its first), which a join
 * makes one with it: what the sign between two pieces offers and a `join` does. Nothing when the kit does not let pieces be split and
 * joined (`split: false`), and nothing for a piece of no group.
 */
export function besidePieces(run: TextRun, g: TextSeg): { readonly before: TextSeg | null; readonly after: TextSeg | null } {
  if (!run.world.kit.split || g.cat === null) return { before: null, after: null };
  const same = run.state().segs.filter((h) => h.id !== g.id && h.t === g.t && h.cat === g.cat);
  return { before: same.find((h) => h.b === g.a - 1) ?? null, after: same.find((h) => h.a === g.b + 1) ?? null };
}
/** The one a `join` takes: the piece right after, else the one right before (null: none). */
export function besideOf(run: TextRun, g: TextSeg): TextSeg | null {
  const { before, after } = besidePieces(run, g);
  return after ?? before;
}

const RANGE_KINDS = ['word', 'phrase', 'verse'];
/** Does a tool taking these kinds of things mark ranges of words (a drag sideways marks)? */
export const takesWords = (takes: readonly string[]): boolean => takes.some((k) => k === '*' || RANGE_KINDS.includes(k));

/**
 * WHAT A TAP ON A WORD TAKES (ledger G1), as a pure decision:
 *  - a tool in hand: with a group in hand, a word already in a piece of that group chooses that piece (its options and handles);
 *    a tool that takes marks (and not words) takes the piece of a group there; otherwise the word (the verse, when the kit's unit is
 *    the verse) — the tool is applied;
 *  - nothing in hand: the thing is chosen (thing first) — the piece there, a tap again the next one, then the word itself.
 *  - 2026-12-25 — a tap on ANOTHER word of the piece that is chosen keeps that piece and moves the word touched in it (the scissors
 *    stand beside the word touched); a tap on the same word again goes on to the next thing, as before.
 */
export function tapAt(run: TextRun, object: string, t: string, w: number,
  o: { readonly takes: readonly string[] | null; readonly group: string | null; readonly selected: readonly Address[] }): { readonly act: 'apply' | 'select'; readonly at: Address } {
  const [a, b] = run.unitAt(t, w);
  const word: Address = { object, at: { t, a, b } };
  const pieces = piecesAt(run, t, w);
  const markOf = (g: TextSeg): Address => ({ object, at: { mark: g.id, g: g.cat, w } });
  if (o.takes !== null) {
    const own = o.group === null ? undefined : pieces.find((g) => g.cat === o.group);
    if (own !== undefined) return { act: 'select', at: markOf(own) };
    const marked = pieces.find((g) => g.cat !== null);
    const marks = o.takes.some((k) => k !== 'link' && !RANGE_KINDS.includes(k) && k !== '*');
    if (marked !== undefined && marks && !takesWords(o.takes)) return { act: 'apply', at: markOf(marked) };
    return { act: 'apply', at: word };
  }
  const ring: Address[] = [...pieces.map(markOf), word];
  const now = o.selected.length === 1 ? readTextAt(o.selected[0]!.at) : null;
  if (now?.kind === 'mark' && now.w !== null && now.w !== w) {
    const same = pieces.find((g) => g.id === now.mark);
    if (same !== undefined) return { act: 'select', at: markOf(same) };
  }
  const k = now === null ? -1 : ring.findIndex((x) => {
    const y = readTextAt(x.at);
    return y !== null && ((y.kind === 'mark' && now.kind === 'mark' && y.mark === now.mark) || (y.kind === 'range' && now.kind === 'range' && y.t === now.t && y.a === now.a && y.b === now.b));
  });
  return { act: 'select', at: ring[(k + 1) % ring.length]! };
}

/** The verse of a word as a place (a tap on its number). */
export function verseAt(text: TextSource, vi: number, object: string): Address {
  const v = text.verses[vi]!;
  return { object, at: { t: text.id, a: v.start, b: v.start + Math.max(0, v.spans.length - 1) } };
}

/** The address of the other end of a link, from the piece whose number was touched (`onFollow`). */
export function otherEnd(host: Pick<TextHost, 'run' | 'objectFor'>, link: string, from: string): Address | null {
  const l = host.run.state().links.find((x) => x.id === link);
  if (l === undefined) return null;
  const other = host.run.seg(l.a === from ? l.b : l.a);
  const object = other === undefined ? null : host.objectFor(other.t);
  return other === undefined || object === null ? null : { object, at: { mark: other.id, g: other.cat, t: other.t, a: other.a, b: other.b } };
}
