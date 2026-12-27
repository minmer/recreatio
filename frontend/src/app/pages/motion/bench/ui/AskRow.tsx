/**
 * 2026-12-22 — THE ONE DRAWER OF EVERY CHOICE (order §4.2 `ask`, §6.4; ledger T7, T8): whatever a tool asks, it is drawn here, always the
 * same way, in the place of the tray — few entries as chips, many as a list with a search, a number with its unit, its steps and its
 * series (`E12`), a text field, a place to tap, yes/no. One tap finishes it; there is never a dialog. The author only says what is up
 * for choice. A number has the calculator beside it (package CALC, `useCalcField`): its result goes into the field, and Enter in its
 * answer slot sets the value. While the calculator is open, the asked number IS its answer slot (order §10.4: the question shrinks to
 * its answer field directly above the strip) — the frame folds this row away until the calculator closes (WB-FRAME-25).
 */

import { useEffect, useMemo, useRef, useState } from 'react';

import { useCalcHub } from '../../../../cogita/calc/calcBits';
import { calcHub } from '../../../../cogita/calc/calcHub';
import { useCalcField } from '../../../../cogita/calc/calcHost';
import { fmtDecimal, useT, type Lang } from '../../../../core/i18n';
import { Icon } from '../../../../ui/icons';
import type { Ask, BenchGroup, ToolSpec } from '../benchTypes';
import type { AskView } from '../toolRun';
import type { BenchController } from '../useBench';
import { Swatch } from './bits';
import { fold } from './trayModel';

/** From how many entries a choice is a list with a search instead of chips. */
const LIST_FROM = 9;

type Choice = { readonly id: string; readonly label: string; readonly group?: BenchGroup; readonly left?: number | null };

/** The entries of a choice: the bench's groups, the link kinds, the stock, the shelf, or a written list. */
export function choicesOf(bench: BenchController, ask: Ask): Choice[] {
  const all = bench.shown.map((id) => bench.objects.get(id)).filter((x) => x !== undefined);
  const c = ask.choose;
  if (c === undefined) return [];
  if (c === 'groups') return bench.groups.map((g) => ({ id: g.id, label: g.name, group: g }));
  if (c === 'linkKinds') return dedupe(all.flatMap((x) => x.linkKinds()));
  if (c === 'stock') return dedupe(all.flatMap((x) => x.stock().map((s) => ({ id: s.id, label: s.label, left: s.left }))));
  if (c === 'shelf') return [...[...bench.objects.values()].filter((x) => !bench.shown.includes(x.id)).map((x) => ({ id: x.id, label: x.name })), ...bench.shelf.map((s) => ({ id: s.id, label: s.label }))];
  return c.map((x) => ({ id: x.id, label: x.label }));
}

const dedupe = <T extends { readonly id: string }>(list: readonly T[]): T[] => { const s = new Set<string>(); return list.filter((x) => (s.has(x.id) ? false : (s.add(x.id), true))); };

/** Prefixes of a value with a unit (`18 kΩ`), and back. */
const PREFIX: readonly [number, string][] = [[1e9, 'G'], [1e6, 'M'], [1e3, 'k'], [1, ''], [1e-3, 'm'], [1e-6, 'µ'], [1e-9, 'n'], [1e-12, 'p']];
export function withUnit(v: number, unit: string, lang: Lang): string {
  if (unit === '' || v === 0 || !Number.isFinite(v)) return `${fmtDecimal(v, lang)}${unit === '' ? '' : ` ${unit}`}`;
  const [f, p] = PREFIX.find(([x]) => Math.abs(v) >= x * 0.9999) ?? PREFIX[PREFIX.length - 1]!;
  return `${fmtDecimal(Number((v / f).toPrecision(6)), lang)} ${p}${unit}`;
}
/**
 * A typed number: a comma or a point, and an SI prefix (`18k`, `4,7 µ`). The unit is taken off first, so a unit that looks like a
 * prefix is never read as one (`5 m` with the unit `m` is 5, `5 mm` is 0.005).
 */
export function readNumber(text: string, unit = ''): number | null {
  let s = text.replace(/\u00a0|\u202f/g, '').trim();
  if (unit !== '' && s.endsWith(unit)) s = s.slice(0, -unit.length).trim();
  const m = /^([-+]?\d+(?:[.,]\d+)?(?:e[-+]?\d+)?)\s*([GMkmµunp]?)$/i.exec(s);
  if (m === null) return null;
  const n = Number(m[1]!.replace(',', '.'));
  const p = m[2] === 'u' ? 'µ' : m[2] ?? '';
  const f = PREFIX.find(([, mark]) => mark === p)?.[0] ?? (p === 'K' ? 1e3 : 1);
  return Number.isFinite(n) ? n * f : null;
}

/** The calculator's key of an asked number: the frame finds by it whether the open calculator serves this ask. */
export const askFieldKey = (tool: ToolSpec, ask: Ask): string => `${tool.id}#${ask.name}`;

/** Is this ask a number (what `AskBody` draws as one)? */
export const asksNumber = (ask: Ask): boolean => ask.choose === undefined && ask.number === true;

/** The next value of a series over its decades (`E12`: 1.0 1.2 1.5 … 8.2 per decade). */
export function stepSeries(series: readonly number[], v: number, by: -1 | 1): number {
  const base = [...new Set(series.map((x) => x / 10 ** Math.floor(Math.log10(x))))].sort((a, b) => a - b);
  if (base.length === 0 || !(v > 0)) return v;
  const decade = Math.floor(Math.log10(v) + 1e-9);
  const all = [-1, 0, 1].flatMap((k) => base.map((b) => Number((b * 10 ** (decade + k)).toPrecision(6))));
  return by > 0 ? all.find((x) => x > v * 1.0001) ?? v : [...all].reverse().find((x) => x < v * 0.9999) ?? v;
}

export function AskRow({ bench }: { readonly bench: BenchController }) {
  const t = useT();
  const a = bench.asking;
  if (a === null) return null;
  return (
    <section className="bn-ask" aria-label={a.tool.label} data-bn-ask={a.ask.name}>
      <div className="bn-ask-head">
        <span className="bn-ask-title">{a.ask.label === '' ? a.tool.label : a.ask.label}</span>
        {a.of > 1 && <span className="bn-ask-n">{t('bench.ask.step', { n: a.index + 1, count: a.of })}</span>}
        <button type="button" className="bn-icon" onClick={() => bench.back()} aria-label={t('bench.ask.cancel')} title={t('bench.ask.cancel')} data-bn-ask-cancel=""><Icon name="x" /></button>
      </div>
      <AskBody key={`${a.tool.id}:${a.index}`} bench={bench} tool={a.tool} ask={a.ask} view={a.view} />
    </section>
  );
}

function AskBody({ bench, tool, ask, view }: { readonly bench: BenchController; readonly tool: ToolSpec; readonly ask: Ask; readonly view: AskView | null }) {
  const t = useT();
  if (ask.choose !== undefined) return <ChooseBody bench={bench} ask={ask} />;
  if (asksNumber(ask)) return <NumberBody bench={bench} tool={tool} ask={ask} view={view?.number ?? null} />;
  if (ask.text === true) return <TextBody onDone={(v) => bench.answer(v)} label={ask.label} />;
  if (ask.place === true) return <p className="bn-ask-place" role="status" data-bn-ask-place="">{t('bench.say.place')}</p>;
  if (ask.yes === true) {
    return (
      <div className="bn-ask-row">
        <button type="button" className="bn-chip" onClick={() => bench.answer(true)} data-bn-yes="">{t('bench.ask.yes')}</button>
        <button type="button" className="bn-chip" onClick={() => bench.answer(false)} data-bn-no="">{t('bench.ask.no')}</button>
      </div>
    );
  }
  return <TextBody onDone={(v) => bench.answer(v)} label={ask.label} />;
}

function ChooseBody({ bench, ask }: { readonly bench: BenchController; readonly ask: Ask }) {
  const t = useT();
  const [query, setQuery] = useState('');
  const [making, setMaking] = useState(false);
  const list = choicesOf(bench, ask);
  const many = list.length >= LIST_FROM;
  const shown = query.trim() === '' ? list : list.filter((c) => fold(c.label).includes(fold(query)));
  const kind = useMemo(() => [...bench.kits.marks.keys()][0] ?? '', [bench.kits.marks]);
  if (making) {
    return <TextBody label={t('bench.groups.name')} onDone={(name) => {
      const mark = bench.groups[0]?.kind ?? kind;
      const g = bench.newGroup(mark, name, '');
      if (g !== null) bench.answer(g.id);
    }} />;
  }
  return (
    <div className={many ? 'bn-ask-list' : 'bn-ask-row'} data-bn-choices={list.length}>
      {many && <input className="bn-search" type="search" value={query} onChange={(e) => setQuery(e.currentTarget.value)} aria-label={t('bench.tray.search')} placeholder={t('bench.tray.search')} />}
      {shown.map((c) => (
        <button key={c.id} type="button" className="bn-chip" disabled={c.left === 0} onClick={() => bench.answer(c.id)} data-bn-choice={c.id}>
          {c.group !== undefined && <Swatch color={c.group.color} letter={c.group.letter} />}
          <span className="bn-chip-word">{c.label}</span>
          {c.left !== undefined && c.left !== null && <span className="bn-chip-left">{t('bench.tray.left', { count: c.left })}</span>}
        </button>
      ))}
      {ask.new === true && ask.choose === 'groups' && (
        <button type="button" className="bn-chip is-new" onClick={() => setMaking(true)} data-bn-choice-new=""><Icon name="plus" /><span className="bn-chip-word">{t('bench.groups.new')}</span></button>
      )}
      {list.length === 0 && ask.new !== true && <p className="bn-tray-empty">{t('bench.tray.empty')}</p>}
    </div>
  );
}

/** A number with its steps, Set and the calculator. `onSet`: where the number goes (default: the pending ask; the box of a chosen thing
 *  sets a value of it, SCREEN §7). */
export function NumberBody({ bench, tool, ask, view, onSet }: { readonly bench: BenchController; readonly tool: ToolSpec; readonly ask: Ask; readonly view: AskView['number']; readonly onSet?: (v: number) => void }) {
  const t = useT();
  const done = (v: number) => { if (onSet !== undefined) onSet(v); else bench.answer(v); };
  /* the kits' view first (its limits and first value may be expressions over the touched thing), else what the ask writes */
  const unit = view?.unit ?? ask.unit ?? '';
  const series = view?.series ?? (ask.from === undefined ? undefined : bench.kits.series?.get(ask.from));
  const lim = (x: number | string | undefined): number | null => (typeof x === 'number' ? x : typeof x === 'string' && x.trim() !== '' && Number.isFinite(Number(x)) ? Number(x) : null);
  const min = view !== null && Number.isFinite(view.min) ? view.min : lim(ask.min);
  const max = view !== null && Number.isFinite(view.max) ? view.max : lim(ask.max);
  const first = view?.value ?? lim(ask.value) ?? min ?? 0;
  const by = view?.step ?? ask.step ?? 1;
  const [value, setValue] = useState(first);
  const [text, setTextNow] = useState(() => withUnit(first, unit, t.lang));
  const textNow = useRef(text);
  const put = (s: string) => {
    textNow.current = s;
    setTextNow(s);
    const v = readNumber(s, unit);
    if (v !== null) setValue(v);
  };
  const within = (v: number | null): v is number => v !== null && (min === null || v >= min) && (max === null || v <= max);
  /* the calculator beside the field: what it hands over is written here; Enter in its answer slot sets the value (the field's text
   *  carries its unit, so the calculator is given none to write after it). Its action says what this row says, "Set" (`submitLabel`
   *  of the calculator's answer slot, package CALC). */
  const field = {
    key: askFieldKey(tool, ask), name: ask.label === '' ? tool.label : ask.label, asks: true, lang: t.lang, text, setText: put, locked: false,
    submit: () => { const v = readNumber(textNow.current, unit); if (within(v)) done(v); },
    submitLabel: t('bench.ask.set'), slot: true
  };
  const calc = useCalcField(field);
  /* the calculator open while a number is asked: the asked number is its answer slot — when the ask comes, and when it opens */
  const hubOpen = useCalcHub().open;
  const fieldId = calc.input['data-field'];
  useEffect(() => { if (hubOpen && fieldId !== undefined) calcHub.activate(fieldId); }, [hubOpen, fieldId]);
  const clamp = (v: number) => Math.min(max ?? Infinity, Math.max(min ?? -Infinity, v));
  const step = (dir: -1 | 1) => {
    const next = clamp(series !== undefined && series !== null && series.length > 0 ? stepSeries(series, value, dir) : value + dir * by);
    calc.cut();
    put(withUnit(next, unit, t.lang));
  };
  const typed = readNumber(text, unit);
  const ok = within(typed);
  return (
    <>
    <div className="bn-ask-row bn-ask-number">
      <button type="button" className="bn-icon" onClick={() => step(-1)} aria-label={t('bench.ask.less')} title={t('bench.ask.less')} data-bn-less=""><Icon name="minus" /></button>
      <input className="bn-number" inputMode="decimal" {...calc.input} value={text} onChange={(e) => { calc.cut(); put(e.currentTarget.value); }}
        onKeyDown={(e) => { if (e.key === 'Enter' && ok && typed !== null) done(typed); }}
        aria-label={ask.label} aria-invalid={!ok} data-bn-number="" />
      <button type="button" className="bn-icon" onClick={() => step(1)} aria-label={t('bench.ask.more')} title={t('bench.ask.more')} data-bn-more=""><Icon name="plus" /></button>
      <button type="button" className="bn-chip is-go" disabled={!ok} onClick={() => { if (ok && typed !== null) done(typed); }} data-bn-number-ok="">
        <Icon name="check" /><span className="bn-chip-word">{t('bench.ask.set')}</span>
      </button>
      {calc.button}
    </div>
    {!ok && <p className="bn-ask-why" role="status" data-bn-ask-why="">{min !== null && max !== null ? t('bench.ask.between', { min: withUnit(min, unit, t.lang), max: withUnit(max, unit, t.lang) }) : t('bench.ask.aNumber')}</p>}
    </>
  );
}

function TextBody({ label, onDone }: { readonly label: string; readonly onDone: (v: string) => void }) {
  const t = useT();
  const [text, setText] = useState('');
  const field = useRef<HTMLInputElement | null>(null);
  useEffect(() => { field.current?.focus({ preventScroll: true }); }, []);
  const go = () => { if (text.trim() !== '') onDone(text.trim()); };
  return (
    <div className="bn-ask-row bn-ask-text">
      <input ref={field} className="bn-text" value={text} onChange={(e) => setText(e.currentTarget.value)} onKeyDown={(e) => { if (e.key === 'Enter') go(); }}
        aria-label={label} placeholder={label} enterKeyHint="done" data-bn-text="" />
      <button type="button" className="bn-chip is-go" disabled={text.trim() === ''} onClick={go} data-bn-text-ok=""><Icon name="check" /><span className="bn-chip-word">{t('bench.ask.ok')}</span></button>
    </div>
  );
}

export { TextBody };
