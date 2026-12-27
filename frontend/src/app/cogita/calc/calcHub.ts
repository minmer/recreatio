/**
 * 2026-12-22 — THE ONE CALCULATOR OF THE APP, its state and what can be done with it (WORKBENCH-ORDER.md §10). One hub for the whole
 * page: the strip (kept per scope), the line being written, which field it serves, which fields follow which line. The screen
 * (`Calculator.tsx`) draws it; every number field reaches it through `useCalcField` (`calcHost.tsx`) — the ONE link between a field
 * and the strip.
 *
 * <code>
 *   a field          registers itself while the calculator is there for it (the rule, `calcRule.ts`); the last one focused or opened
 *                    is the one served: its question names the lines written now, its answer is the slot above the strip
 *   a result put     into the line being written or an older line (linked; refused with one sentence when it would make a circle),
 *                    onto a number or a result (replaces it), into an answer field (it follows its line until it is checked; typing
 *                    into it cuts the link), into anything that took `useCalcDrop` (the notebook, a part on the bench)
 *   a change         every line is computed again; the values that changed show their old value crossed out for a moment
 *   kept             at once on the device and with the learner's progress (`calcStore.ts`) — of the innermost keeper mounted; a
 *                    checked answer keeps its way; a younger strip kept elsewhere replaces one nothing was changed in yet
 *   a new question   2026-12-27 (owner) — starts with an empty calculator: no line, no history, nothing half written; only the ways to
 *                    the answers stay. One strip for all its work has only a laboratory (`lab:…`), whose tasks belong together
 * </code>
 */

import { appLang } from '../../core/i18n';
import {
  addLine, answerText, circleIn, computeDraft, computeStrip, deleteLine, emptyStrip, fmtValue, insertLink, isRefused, keepNumber, putNumber,
  renameLine, replaceWithLink, sameToks, setLine, wayTo, type CalcLang, type CalcStrip, type CalcTok, type LineResult, type Refused
} from './calcModel';
import { backspace, draftOf, EMPTY_DRAFT, keyInput, keyTok, setCursor, typeDecimal, typeDigit, typeOp, typeTok, type CalcKey, type Draft, type EditContext } from './calcEdit';
import type { CalcKeySet } from './calcRule';
import { deviceCalc, type CalcStore } from './calcStore';

/** A field the calculator may serve (kept up to date by `useCalcField` on every drawing). */
export interface CalcFieldReg {
  readonly id: string;
  /** The question's key (the lines written for it, its way). */
  readonly key: string;
  readonly name: string;
  readonly keys: CalcKeySet;
  readonly scope: string;
  readonly lang: CalcLang;
  readonly text: string;
  readonly locked: boolean;
  readonly unit: string;
  readonly setText: (text: string) => void;
  readonly submit: (() => void) | null;
  /** 2026-12-23 — the word of the answer slot's action, as the field's own row says it ("Set" for a value on the bench); none: "Check". */
  readonly submitLabel?: string;
  /** A field without an answer slot of its own (a task's button on the bench). */
  readonly bare: boolean;
  /** 2026-12-27 — its own row folds away while the calculator is open (a number asked on the bench): only then the calculator draws an
   *  answer slot. Everywhere else the field on the card is the one and only input. */
  readonly slot?: boolean;
}

/** The question of a field: its key without the number of the gap (`<key>#<n>`). */
const questionOf = (key: string): string => key.replace(/#\d+$/, '');
/** 2026-12-27 — is the strip of this scope emptied with every new question? Not a laboratory's: its tasks belong together. */
const perQuestion = (scope: string): boolean => !scope.startsWith('lab:');

/** A pressed key of the calculator's own keys. */
export type PadKey =
  | { readonly digit: string } | { readonly decimal: true } | { readonly op: '+' | '-' | '*' | '/' | '(' | ')' | ';' }
  | { readonly key: CalcKey } | { readonly constant: string } | { readonly back: true } | { readonly enter: true } | { readonly clear: true };

/** What is dragged or tapped: a result (linked) or a number from somewhere else. */
export type CalcPayload = { readonly line: string } | { readonly value: number; readonly text?: string };

/** A target outside the calculator (the notebook, a part on the bench): what arrives — the number, as shown, and its line. */
export type CalcDropHandler = (value: number, text: string, line: { readonly id: string; readonly n: number } | null) => void;

export interface HubView {
  readonly open: boolean;
  readonly keysShown: boolean;
  readonly strip: CalcStrip;
  readonly results: ReadonlyMap<string, LineResult>;
  readonly draft: Draft;
  /** The line being written anew (its id), or null: a new line. */
  readonly editing: string | null;
  readonly preview: { readonly value: number | null; readonly error: LineResult['error'] };
  /** Where a tapped result goes: the line being written, or the answer slot. */
  readonly cursorIn: 'draft' | 'answer';
  /** The line chosen with the arrow keys (its index), or null. */
  readonly pick: number | null;
  readonly active: CalcFieldReg | null;
  /** Old values, crossed out for a moment (line id → as shown). */
  readonly flash: Readonly<Record<string, string>>;
  /** One sentence (a refused circle) — its key in `calculator.json`. */
  readonly say: string | null;
  /** Field id → the line it follows. */
  readonly links: ReadonlyMap<string, string>;
  readonly canUndo: boolean;
  readonly canRedo: boolean;
  /** Which registrant draws the dock (the stage's slot first, else the first field). */
  readonly owner: string | null;
  readonly dragging: boolean;
  /** 2026-12-23 — a strip of a later format is kept for this scope (a newer app wrote it): it cannot be read here, and what is written now
   *  stays in this window (the calculator says so). */
  readonly newer: boolean;
}

/** A keeper mounted now (`CalcKeeper`): its store, how many keepers are around it, when it came. */
interface Keeping { readonly store: CalcStore; readonly depth: number; readonly seq: number }

/**
 * The line being written, carried into another strip: a reference to a line that is not the same line there becomes its value (a plain
 * number in full, as when a line is deleted), or goes when it has none.
 */
function carried(d: Draft, same: (id: string) => boolean, results: ReadonlyMap<string, LineResult>): Draft {
  if (d.toks.every((x) => x.t !== 'r' || same(x.id))) return d;
  const toks: CalcTok[] = [];
  let at = d.at;
  d.toks.forEach((x, i) => {
    if (x.t !== 'r' || same(x.id)) { toks.push(x); return; }
    const v = results.get(x.id)?.value;
    if (v != null) toks.push({ t: 'n', s: String(v) });
    else if (i < d.at) at -= 1;
  });
  return { toks, at };
}

const FLASH_MS = 2600;
const HISTORY = 60;

export class CalcHub {
  private listeners = new Set<() => void>();
  private fields = new Map<string, CalcFieldReg>();
  private order: string[] = [];
  private slots: string[] = [];
  private externals = new Map<Element, CalcDropHandler>();
  /** Where the strips go without a keeper: this device, for nobody in particular. */
  private readonly alone: CalcStore = deviceCalc('');
  private store: CalcStore = this.alone;
  private keepers: Keeping[] = [];
  private keeperSeq = 0;
  private unwatch: (() => void) | null = null;
  /** Something was changed here since the strip was read: a younger copy kept elsewhere no longer replaces it. */
  private touched = false;
  private scope = 'session';
  private past: CalcStrip[] = [];
  private future: CalcStrip[] = [];
  private flashTimer: ReturnType<typeof setTimeout> | null = null;
  /** Per scope the question asked now: since when, and whether it was answered (asked once more it is a new one). */
  private asked = new Map<string, { readonly key: string; readonly at: number; done: boolean }>();
  private v: HubView;

  constructor() {
    const strip = emptyStrip();
    this.v = {
      open: false, keysShown: true, strip, results: new Map(), draft: EMPTY_DRAFT, editing: null, preview: { value: null, error: null }, cursorIn: 'draft',
      pick: null, active: null, flash: {}, say: null, links: new Map(), canUndo: false, canRedo: false, owner: null, dragging: false, newer: false
    };
  }

  /* -- the React side ------------------------------------------------------------------------------------------------------- */

  subscribe = (fn: () => void): (() => void) => { this.listeners.add(fn); return () => { this.listeners.delete(fn); }; };
  view = (): HubView => this.v;
  private set(patch: Partial<HubView>): void {
    this.v = { ...this.v, ...patch };
    for (const fn of [...this.listeners]) fn();
  }
  private lang(): CalcLang { return this.v.active?.lang ?? appLang(); }

  /* -- where it is kept ------------------------------------------------------------------------------------------------------ */

  /**
   * 2026-12-23 (WB-CALC-18) — A KEEPER IS MOUNTED (`CalcKeeper`): its store keeps the strips. Keepers form a stack: the INNERMOST one
   * mounted counts (`depth`: how many keepers are around it — passive effects run child-first, so the order they come in says
   * nothing), of the same depth the latest; when it goes, the one around it counts again. Without any: this device, for nobody.
   */
  useStore(store: CalcStore, depth = 0): () => void {
    this.keeperSeq += 1;
    const keeping: Keeping = { store, depth, seq: this.keeperSeq };
    this.keepers.push(keeping);
    this.storeNow();
    return () => { this.keepers = this.keepers.filter((k) => k !== keeping); this.storeNow(); };
  }

  private storeNow(): void {
    let top: Keeping | null = null;
    for (const k of this.keepers) if (top === null || k.depth > top.depth || (k.depth === top.depth && k.seq > top.seq)) top = k;
    const store = top?.store ?? this.alone;
    if (store === this.store) return;
    this.store.flush();
    this.unwatch?.();
    this.store = store;
    this.unwatch = store.watch?.(() => this.refresh()) ?? null;
    this.load(this.scope, true);
  }

  /** The strip of `scope`, read from the store now (another scope, another store). What is being written stays (WB-CALC-20). */
  private load(scope: string, force = false): void {
    if (scope === this.scope && !force) return;
    const again = scope === this.scope;
    this.scope = scope;
    this.touched = false;
    const newer = this.store.newer?.(scope) ?? false;
    const strip = this.kept(scope) ?? emptyStrip();
    /* the same strip once more (a keeper came or went, the copy is the same): nothing changes, not even what can be undone */
    if (again && strip.at === this.v.strip.at && JSON.stringify(strip.lines) === JSON.stringify(this.v.strip.lines)) {
      if (newer !== this.v.newer) this.set({ newer });
      return;
    }
    this.past = [];
    this.future = [];
    this.take(strip, newer);
  }

  /**
   * Another strip in the place of this one. The line being written stays (a reference in it to a line that is not the same line there
   * becomes its value); a line being written anew, and a field following a line, only while it is the same line there.
   */
  private take(strip: CalcStrip, newer: boolean): void {
    const was = new Map(this.v.strip.lines.map((l) => [l.id, l]));
    const same = (id: string): boolean => {
      const a = was.get(id);
      const b = strip.lines.find((l) => l.id === id);
      return a !== undefined && b !== undefined && sameToks(a.toks, b.toks);
    };
    const results = computeStrip(strip, this.lang());
    const draft = carried(this.v.draft, same, this.v.results);
    const editing = this.v.editing !== null && same(this.v.editing) ? this.v.editing : null;
    const links = new Map([...this.v.links].filter(([, line]) => same(line)));
    this.set({
      strip, results, draft, editing, preview: this.previewOf(draft, results, strip), pick: null, flash: {}, say: null, links,
      canUndo: this.past.length > 0, canRedo: this.future.length > 0, newer
    });
    this.follow();
  }

  /**
   * 2026-12-23 (WB-CALC-20) — SOMETHING KEPT CHANGED ELSEWHERE (the learner's progress came from the service, another tab wrote): while
   * nothing was changed here since the strip was read, a younger strip kept there replaces it — a strip read from a stale copy is never
   * the base of a change that would then win over the newer one.
   */
  private refresh(): void {
    const newer = this.store.newer?.(this.scope) ?? false;
    if (newer !== this.v.newer) this.set({ newer });
    if (this.touched) return;
    const strip = this.kept(this.scope);
    if (strip === null || strip.at <= this.v.strip.at) return;
    this.take(strip, newer);
  }

  /** What the store keeps for `scope` — without the lines of earlier questions (they stay stored until something new is written). */
  private kept(scope: string): CalcStrip | null {
    const strip = this.store.read(scope);
    const now = this.asked.get(scope);
    if (strip === null || now === undefined || !perQuestion(scope)) return strip;
    const old = strip.at <= now.at || strip.lines.some((l) => l.q !== undefined && questionOf(l.q) !== now.key);
    return old && strip.lines.length > 0 ? { ...strip, lines: [], at: Math.max(strip.at, now.at) } : strip;
  }

  /**
   * 2026-12-27 — DOES A NEW QUESTION BEGIN WITH THIS FIELD? Another question than the one asked in its scope, or the same one asked
   * again after its answer; never while the one before is still open on the page (two questions side by side share the strip), never in
   * a laboratory, never for a value asked on the bench.
   */
  private begins(reg: CalcFieldReg): boolean {
    if (!perQuestion(reg.scope) || reg.slot === true || reg.locked) return false;
    const key = questionOf(reg.key);
    const cur = this.asked.get(reg.scope);
    if (cur !== undefined) {
      if (cur.key === key && !cur.done) return false;
      for (const f of this.fields.values()) if (f.id !== reg.id && f.scope === reg.scope && !f.locked && f.slot !== true && questionOf(f.key) === cur.key) return false;
    }
    this.asked.set(reg.scope, { key, at: Math.max(Date.now(), reg.scope === this.scope ? this.v.strip.at : 0, this.store.read(reg.scope)?.at ?? 0), done: false });
    return true;
  }

  /** The empty calculator of a new question (the ways to the answers stay; nothing is written before something is calculated). */
  private clear(): void {
    this.past = [];
    this.future = [];
    this.touched = false;
    if (this.flashTimer !== null) { clearTimeout(this.flashTimer); this.flashTimer = null; }
    this.set({
      strip: { ...this.v.strip, lines: [], at: this.asked.get(this.scope)?.at ?? this.v.strip.at }, results: new Map(), draft: EMPTY_DRAFT, editing: null,
      preview: { value: null, error: null }, cursorIn: 'draft', pick: null, flash: {}, say: null, links: new Map(), canUndo: false, canRedo: false
    });
  }

  /** What changed goes to the store — never over a strip of a later format (WB-CALC-22): then one sentence says it is not kept. */
  private save(strip: CalcStrip, now = false): void {
    this.touched = true;
    if (this.v.newer) { this.set({ say: 'calculator.say.notKept' }); return; }
    this.store.write(this.scope, strip, now);
  }

  flush(): void { this.store.flush(); }

  /* -- fields and owners ----------------------------------------------------------------------------------------------------- */

  register(reg: CalcFieldReg): () => void {
    this.fields.set(reg.id, reg);
    if (!this.order.includes(reg.id)) this.order.push(reg.id);
    const fresh = this.begins(reg);
    const was = this.v.active;
    const active = was === null || !this.fields.has(was.id) || (fresh && (was.scope === reg.scope || was.locked)) ? reg : was;
    if (active.id === reg.id) this.load(reg.scope);
    if (fresh && this.scope === reg.scope) this.clear();
    this.set({ owner: this.ownerNow(), active: this.fields.get(active.id) ?? reg });
    return () => {
      this.fields.delete(reg.id);
      this.order = this.order.filter((x) => x !== reg.id);
      const links = new Map(this.v.links);
      links.delete(reg.id);
      const next = this.v.active?.id === reg.id ? (this.order.length > 0 ? this.fields.get(this.order[this.order.length - 1]!) ?? null : null) : this.v.active;
      if (next !== null && next.id !== this.v.active?.id) this.load(next.scope);
      this.set({ owner: this.ownerNow(), active: next, links, cursorIn: next === null ? 'draft' : this.v.cursorIn });
    };
  }

  /** A field drew again: what it says now (its text, locked or not). When it was linked and now is checked, its way is kept. */
  update(reg: CalcFieldReg): void {
    const had = this.fields.get(reg.id);
    this.fields.set(reg.id, reg);
    if (had !== undefined && !had.locked && reg.locked) this.checked(reg);
    const cur = this.asked.get(reg.scope);
    if (reg.locked && cur?.key === questionOf(reg.key)) cur.done = true;
    /* another question in the same place (or one that waited on the page and is the next now) */
    if (this.begins(reg) && this.scope === reg.scope) { this.clear(); this.set({ active: reg }); }
    if (this.v.active?.id === reg.id && (this.v.active.text !== reg.text || this.v.active.locked !== reg.locked || this.v.active.keys !== reg.keys || this.v.active.name !== reg.name
      || this.v.active.submitLabel !== reg.submitLabel)) this.set({ active: reg });
  }

  /** The field is used now (focused, or its button pressed). */
  activate(id: string): void {
    const reg = this.fields.get(id);
    if (reg === undefined) return;
    this.load(reg.scope);
    this.set({ active: reg });
  }

  /** The stage's slot for what belongs to the learner (W15): while it is there, the dock is drawn in it. */
  slot(id: string): () => void {
    this.slots.push(id);
    this.set({ owner: this.ownerNow() });
    return () => { this.slots = this.slots.filter((x) => x !== id); this.set({ owner: this.ownerNow() }); };
  }

  private ownerNow(): string | null { return this.slots[this.slots.length - 1] ?? this.order[0] ?? null; }

  /* -- opening ---------------------------------------------------------------------------------------------------------------- */

  open(fieldId?: string): void {
    if (fieldId !== undefined) this.activate(fieldId);
    this.set({ open: true, say: null, cursorIn: 'draft' });
  }
  close(): void {
    this.commitIfEditing();
    this.set({ open: false, pick: null, say: null, cursorIn: 'draft' });
    this.store.flush();
  }
  toggleKeys(): void { this.set({ keysShown: !this.v.keysShown }); }
  setDeg(deg: boolean): void { this.change({ ...this.v.strip, deg }); }
  cursorTo(where: 'draft' | 'answer'): void { this.set({ cursorIn: where, pick: null }); }
  silence(): void { if (this.v.say !== null) this.set({ say: null }); }

  /* -- changing the strip ---------------------------------------------------------------------------------------------------- */

  private now(): number { return Math.max(Date.now(), (this.asked.get(this.scope)?.at ?? -1) + 1); }

  private change(strip: CalcStrip, extra: Partial<HubView> = {}, keepNow = false): void {
    const before = this.v.results;
    const results = computeStrip(strip, this.lang());
    const lang = this.lang();
    const flash: Record<string, string> = {};
    for (const [id, r] of results) {
      const was = before.get(id);
      if (was !== undefined && was.value !== null && r.value !== was.value) flash[id] = fmtValue(was.value, lang);
    }
    this.past = [...this.past.slice(-(HISTORY - 1)), this.v.strip];
    this.future = [];
    this.apply(strip, results, flash, extra);
    this.save(strip, keepNow);
  }

  private apply(strip: CalcStrip, results: ReadonlyMap<string, LineResult>, flash: Record<string, string>, extra: Partial<HubView>): void {
    if (this.flashTimer !== null) clearTimeout(this.flashTimer);
    if (Object.keys(flash).length > 0) this.flashTimer = setTimeout(() => { this.flashTimer = null; this.set({ flash: {} }); }, FLASH_MS);
    this.set({ strip, results, flash, canUndo: this.past.length > 0, canRedo: this.future.length > 0, preview: this.previewOf(extra.draft ?? this.v.draft, results, strip), ...extra });
    this.follow();
  }

  /** Every linked field that is not yet checked shows its line's value (as displayed). */
  private follow(): void {
    for (const [fieldId, lineId] of this.v.links) {
      const reg = this.fields.get(fieldId);
      const v = this.v.results.get(lineId)?.value;
      if (reg === undefined || reg.locked || v == null) continue;
      const text = answerText(v, reg.lang);
      if (text !== reg.text) reg.setText(text);
    }
  }

  undo(): void {
    const prev = this.past[this.past.length - 1];
    if (prev === undefined) return;
    this.past = this.past.slice(0, -1);
    this.future = [this.v.strip, ...this.future].slice(0, HISTORY);
    const strip = { ...prev, at: Math.max(this.now(), this.v.strip.at + 1) };
    this.apply(strip, computeStrip(strip, this.lang()), {}, { editing: null, draft: EMPTY_DRAFT });
    this.save(strip);
  }
  redo(): void {
    const next = this.future[0];
    if (next === undefined) return;
    this.future = this.future.slice(1);
    this.past = [...this.past, this.v.strip];
    const strip = { ...next, at: Math.max(this.now(), this.v.strip.at + 1) };
    this.apply(strip, computeStrip(strip, this.lang()), {}, { editing: null, draft: EMPTY_DRAFT });
    this.save(strip);
  }

  private refusedOr(result: CalcStrip | Refused, extra: Partial<HubView> = {}): boolean {
    if (isRefused(result)) { this.set({ say: result.refused === 'self' ? 'calculator.say.self' : 'calculator.say.circle' }); return false; }
    this.change(result, { say: null, ...extra });
    return true;
  }

  /* -- the line being written ------------------------------------------------------------------------------------------------ */

  editContext(): EditContext {
    const keys = this.v.active?.keys;
    return {
      keys: keys?.keys ?? new Set(), constants: keys?.constants ?? [], lang: this.lang(),
      lineOf: (n) => this.v.strip.lines[n - 1]?.id ?? null
    };
  }

  private previewOf(draft: Draft, results: ReadonlyMap<string, LineResult>, strip: CalcStrip): HubView['preview'] {
    if (draft.toks.length === 0) return { value: null, error: null };
    return computeDraft(draft.toks, strip.deg, results);
  }

  private setDraft(draft: Draft): void {
    this.set({ draft, preview: this.previewOf(draft, this.v.results, this.v.strip), pick: null, say: null });
  }

  /** A key of the calculator's own keypad (into the answer slot when the cursor is there). */
  pad(k: PadKey): void {
    if (this.v.cursorIn === 'answer' && this.v.active !== null && !this.v.active.locked) { this.padAnswer(k); return; }
    const ctx = this.editContext();
    const d = this.v.draft;
    if ('enter' in k) { this.enter(); return; }
    if ('clear' in k) { this.setDraft(EMPTY_DRAFT); this.set({ editing: null }); return; }
    if ('back' in k) { this.setDraft(backspace(d)); return; }
    if ('digit' in k) { this.setDraft(typeDigit(d, k.digit, ctx)); return; }
    if ('decimal' in k) { this.setDraft(typeDecimal(d, ctx)); return; }
    if ('op' in k) { this.setDraft(typeOp(d, k.op, ctx)); return; }
    if ('key' in k) { const tok = keyTok(k.key); this.setDraft(tok.t === 'o' ? typeOp(d, tok.o, ctx) : typeTok(d, tok, ctx)); return; }
    const c = ctx.constants.find((x) => x.name === k.constant);
    if (c !== undefined) this.setDraft(typeTok(d, { t: 'c', c: c.name, v: c.value, ...(c.unit === undefined ? {} : { u: c.unit }) }, ctx));
  }

  /** The keypad writes into the answer slot: digits, the decimal sign, minus, ⌫; Enter checks. Typing cuts the link. */
  private padAnswer(k: PadKey): void {
    const reg = this.v.active!;
    const dec = reg.lang === 'en' ? '.' : ',';
    if ('enter' in k) { reg.submit?.(); return; }
    /* 2026-12-27 — where the caret of the field stands (its own input has the focus), else at the end */
    const el = typeof document === 'undefined' ? null : document.activeElement;
    const field = typeof HTMLInputElement !== 'undefined' && el instanceof HTMLInputElement && el.dataset.field === reg.id ? el : null;
    const from = field?.selectionStart ?? reg.text.length;
    const to = field?.selectionEnd ?? from;
    let head = reg.text.slice(0, from);
    let tail = reg.text.slice(to);
    if ('digit' in k) head += k.digit;
    else if ('decimal' in k) head += /[.,]/.test(head + tail) ? '' : head === '' || head === '-' ? `0${dec}` : dec;
    else if ('op' in k && k.op === '-') { if (head.startsWith('-')) head = head.slice(1); else if (head === '' && tail.startsWith('-')) tail = tail.slice(1); else head = `-${head}`; }
    else if ('back' in k) { if (from === to) head = head.slice(0, -1); }
    else if ('clear' in k) { head = ''; tail = ''; }
    else return;
    this.cut(reg.id);
    reg.setText(head + tail);
    if (field !== null) requestAnimationFrame(() => { if (document.activeElement === field) field.setSelectionRange(head.length, head.length); });
  }

  /** A key of a real keyboard while the strip has the focus: true when it was the calculator's. */
  keyboard(key: string, mod: { readonly ctrl: boolean; readonly shift: boolean }): boolean {
    if (mod.ctrl) {
      if (key.toLowerCase() === 'z') { if (mod.shift) this.redo(); else this.undo(); return true; }
      if (key.toLowerCase() === 'y') { this.redo(); return true; }
      return false;
    }
    if (key === 'ArrowUp') { const n = this.v.strip.lines.length; if (n === 0) return true; this.set({ pick: this.v.pick === null ? n - 1 : Math.max(0, this.v.pick - 1) }); return true; }
    if (key === 'ArrowDown') { if (this.v.pick === null) return true; this.set({ pick: this.v.pick + 1 >= this.v.strip.lines.length ? null : this.v.pick + 1 }); return true; }
    if (key === 'Enter' && this.v.pick !== null) { const line = this.v.strip.lines[this.v.pick]; if (line !== undefined) this.tap({ line: line.id }); this.set({ pick: null }); return true; }
    if (key === 'Escape') {
      if (this.v.pick !== null) { this.set({ pick: null }); return true; }
      if (this.v.editing !== null) { this.set({ editing: null, draft: EMPTY_DRAFT, preview: { value: null, error: null } }); return true; }
      this.close();
      return true;
    }
    const next = keyInput(this.v.draft, key, this.editContext());
    if (next === null) return false;
    if (next === 'enter') { this.enter(); return true; }
    this.setDraft(next);
    return true;
  }

  /** Enter: the line being written stays as a line (or the line edited is written anew). */
  enter(): void {
    const d = this.v.draft;
    if (d.toks.length === 0) { if (this.v.editing !== null) this.set({ editing: null }); return; }
    const editing = this.v.editing;
    if (editing !== null && this.v.strip.lines.some((l) => l.id === editing)) {
      this.refusedOr(setLine(this.v.strip, editing, d.toks, this.now()), { editing: null, draft: EMPTY_DRAFT });
      return;
    }
    const reg = this.v.active;
    const made = addLine(this.v.strip, d.toks, this.now(), reg === null || reg.key === '' ? undefined : { key: reg.key, name: reg.name });
    this.change(made.strip, { editing: null, draft: EMPTY_DRAFT, say: null });
  }

  private commitIfEditing(): void { if (this.v.editing !== null && this.v.draft.toks.length > 0) this.enter(); }

  /** A line tapped: it is written anew in the place of the line being written (the cursor at its end, or after token `k`). */
  edit(id: string, k?: number): void {
    const line = this.v.strip.lines.find((l) => l.id === id);
    if (line === undefined) return;
    if (this.v.editing !== null && this.v.editing !== id) this.commitIfEditing();
    const draft = k === undefined ? draftOf(line.toks) : setCursor(draftOf(line.toks), k + 1);
    this.set({ editing: id, draft, preview: this.previewOf(draft, this.v.results, this.v.strip), cursorIn: 'draft', pick: null, say: null });
  }

  /** The cursor put after token `k` of the line being written. */
  cursorAt(k: number): void { this.setDraft(setCursor(this.v.draft, k)); this.set({ cursorIn: 'draft' }); }

  remove(id: string): void {
    if (this.v.editing === id) this.set({ editing: null, draft: EMPTY_DRAFT });
    const links = new Map([...this.v.links].filter(([, l]) => l !== id));
    this.change(deleteLine(this.v.strip, id, this.now(), this.v.results), { links });
  }
  rename(id: string, name: string): void { this.change(renameLine(this.v.strip, id, name, this.now())); }
  keep(id: string, k: number): void { this.change(keepNumber(this.v.strip, id, k, this.v.results, this.now())); }

  /* -- taking results ------------------------------------------------------------------------------------------------------- */

  /** A tap on a result (or a number from outside): it goes where the cursor is — the line being written, or the answer slot. */
  tap(what: CalcPayload): void {
    if (this.v.cursorIn === 'answer' && this.v.active !== null && !this.v.active.bare) { this.intoField(this.v.active.id, what); return; }
    this.intoDraft(what, this.v.draft.at, false);
  }

  private tokOf(what: CalcPayload): CalcTok { return 'line' in what ? { t: 'r', id: what.line } : { t: 'n', s: String(what.value) }; }

  /** Into the line being written, at a place (`replace`: onto the token there). */
  intoDraft(what: CalcPayload, at: number, replace: boolean): void {
    const tok = this.tokOf(what);
    const d = this.v.draft;
    const target = d.toks[at];
    const toks = replace && target !== undefined && (target.t === 'n' || target.t === 'r' || target.t === 'c')
      ? d.toks.map((x, i) => (i === at ? tok : x)) : [...d.toks.slice(0, at), tok, ...d.toks.slice(at)];
    /* a line being written anew cannot take its own result, nor one that already uses it: one sentence, nothing changes */
    const circle = 'line' in what ? circleIn(this.v.strip, this.v.editing, toks) : null;
    if (circle !== null) { this.set({ say: circle.refused === 'self' ? 'calculator.say.self' : 'calculator.say.circle' }); return; }
    this.setDraft({ toks, at: at + 1 });
    this.set({ cursorIn: 'draft' });
  }

  /** Into an older line: between two signs (inserted) or onto a value (replaced). */
  intoLine(lineId: string, k: number, replace: boolean, what: CalcPayload): void {
    if ('line' in what) {
      this.refusedOr(replace ? replaceWithLink(this.v.strip, lineId, k, what.line, this.now()) : insertLink(this.v.strip, lineId, k, what.line, this.now()));
      return;
    }
    this.change(putNumber(this.v.strip, lineId, k, what.value, replace, this.now()));
  }

  /** Into an answer field: a result is linked (the field follows it until it is checked); a number is only written. */
  intoField(fieldId: string, what: CalcPayload): void {
    const reg = this.fields.get(fieldId);
    if (reg === undefined || reg.locked) return;
    const links = new Map(this.v.links);
    if ('line' in what) {
      const v = this.v.results.get(what.line)?.value;
      if (v == null) return;
      links.set(fieldId, what.line);
      this.set({ links, say: null });
      reg.setText(answerText(v, reg.lang));
      return;
    }
    links.delete(fieldId);
    this.set({ links });
    reg.setText(answerText(what.value, reg.lang));
  }

  /** The learner typed into the field: it no longer follows its line. */
  cut(fieldId: string): void {
    if (!this.v.links.has(fieldId)) return;
    const links = new Map(this.v.links);
    links.delete(fieldId);
    this.set({ links });
  }

  /** A field was checked: what it shows is fixed; the lines that led to it are kept with the answer. */
  private checked(reg: CalcFieldReg): void {
    const lineId = this.v.links.get(reg.id);
    if (lineId === undefined) return;
    const links = new Map(this.v.links);
    links.delete(reg.id);
    const way = wayTo(this.v.strip, lineId, this.now(), reg.lang);
    if (way === null) { this.set({ links }); return; }
    const strip: CalcStrip = { ...this.v.strip, ways: { ...this.v.strip.ways, [reg.key]: way }, qs: { ...this.v.strip.qs, [reg.key]: reg.name }, at: Math.max(this.now(), this.v.strip.at + 1) };
    this.set({ links, strip });
    this.save(strip, true);
  }

  /* -- targets outside ------------------------------------------------------------------------------------------------------- */

  external(el: Element, handler: CalcDropHandler): () => void {
    this.externals.set(el, handler);
    return () => { this.externals.delete(el); };
  }

  setDragging(on: boolean): void { if (this.v.dragging !== on) this.set({ dragging: on }); }

  /** What lies under a point: the drop target (`[data-calc-drop]`) — handled here. True when something took it. */
  dropAt(x: number, y: number, what: CalcPayload): boolean {
    const hit = typeof document === 'undefined' ? null : document.elementFromPoint(x, y)?.closest('[data-calc-drop]') ?? null;
    if (hit === null) return false;
    return this.dropOn(hit, what);
  }

  dropOn(el: Element, what: CalcPayload): boolean {
    const kind = el.getAttribute('data-calc-drop');
    const num = (name: string): number => Number(el.getAttribute(name) ?? NaN);
    switch (kind) {
      case 'draft': this.intoDraft(what, Number.isNaN(num('data-k')) ? this.v.draft.toks.length : num('data-k'), el.hasAttribute('data-replace')); return true;
      case 'line': this.intoLine(el.getAttribute('data-line') ?? '', num('data-k'), el.hasAttribute('data-replace'), what); return true;
      case 'field': this.intoField(el.getAttribute('data-field') ?? '', what); return true;
      case 'answer': if (this.v.active !== null) this.intoField(this.v.active.id, what); return true;
      case 'dock': this.intoDraft(what, this.v.draft.toks.length, false); return true;
      case 'ext': {
        const handler = this.externals.get(el);
        if (handler === undefined) return false;
        const lang = this.lang();
        if ('line' in what) {
          const v = this.v.results.get(what.line)?.value;
          if (v == null) return false;
          handler(v, answerText(v, lang), { id: what.line, n: this.v.strip.lines.findIndex((l) => l.id === what.line) + 1 });
        } else handler(what.value, what.text ?? answerText(what.value, lang), null);
        return true;
      }
      default: return false;
    }
  }
}

/** The one hub of the page. */
export const calcHub = new CalcHub();

/**
 * 2026-12-23 (Z6, seen in the running app) — THE CALCULATOR STANDS OPEN: open, a field served and someone to draw it. Open with no field
 * left (the question of a story that has ended) draws nothing — then a bench keeps its toolbox and its brief, as if it were closed.
 */
export function calcShown(v: HubView): boolean {
  return v.open && v.active !== null && v.owner !== null;
}

/** 2026-12-27 — a new question comes while the calculator stands open for it: its strip has the focus, the answer field waits for a tap. */
export const calcTakesFocus = (): boolean => { const v = calcHub.view(); return calcShown(v) && v.active?.locked === false && v.active.slot !== true; };
