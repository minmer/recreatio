/**
 * 2026-12-22 — THE CALCULATOR ON THE SCREEN (WORKBENCH-ORDER.md §10.1, §10.4): a strip of paper and its own keys, rising from below —
 * never beside. Drawn once (`calcHost.tsx` says where).
 *
 * <code>
 *   answer slot   2026-12-27 (owner: one input, one "Check") — only for a value asked on the bench, whose own row folds away: its name,
 *                 the number, its unit, its action. Everywhere else the field on the card is the only one and nothing of the question
 *                 is repeated here; a result dropped or tapped into it follows its line until it is checked
 *   the paper     every line with its number ①, the line, = its result (a chip: drag it, or tap it — it goes where the cursor is),
 *                 errors in words at their line, the old value crossed out for a moment after a change, the per cent written out;
 *                 where one strip holds several questions (a laboratory) a thin line names the question between the calculations;
 *                 tap a line to write it anew
 *   the keys      what the question needs (the key set), the digits and the four signs; they fold away (only the paper remains);
 *                 the function keys always whole, what the row cannot hold on a further page behind ›
 *   a keyboard    typing works (`*`, `/`, `^`, `sqrt`); ↑ ↓ choose a line, Enter puts its result at the cursor; Esc steps back
 * </code>
 */

import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type ReactElement, type ReactNode } from 'react';
import { DndContext, DragOverlay, useDraggable } from '@dnd-kit/core';

import { useT } from '../../core/i18n';
import { TexText } from '../../ui/tex/Tex';
import { calcHub, type PadKey } from './calcHub';
import { errorWords, fmtValue, lineMark, numbersOf, tokText, type CalcLang, type CalcLine, type CalcTok } from './calcModel';
import { ANGLE_KEYS, fnPages, TWO_KEYS, type CalcKey } from './calcEdit';
import { keysInOrder } from './calcRule';
import { CalcIcon, useCalcDragEvents, useCalcHub, useCalcSensors } from './calcBits';

/** How a key is written on its face (math, the same in every language — except the functions, which `calculator.fn.*` name). */
const FACE: Readonly<Partial<Record<CalcKey, string>>> = { sq: 'x²', pow: 'xʸ', sqrt: '√', cbrt: '∛', root: 'ⁿ√', pct: '%', pi: 'π', e: 'e', fact: 'n!' };

/** Measured before the picture is painted; on a server (the checks draw it in node) after it. */
const useIsoLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

function ResultChip({ lineId, children }: { lineId: string; children: ReactNode }) {
  const t = useT();
  const { setNodeRef, listeners, attributes, isDragging } = useDraggable({ id: `line:${lineId}` });
  return (
    <button ref={setNodeRef} type="button" className={`calc-chip${isDragging ? ' is-lifted' : ''}`} data-calc-result={lineId} {...listeners} {...attributes}
      aria-label={t('calculator.takeResult')} onClick={() => calcHub.tap({ line: lineId })}>
      {children}
    </button>
  );
}

/** One token of a line (a link shows its line and its value). */
function Tok({ tok, lang, nums, value }: { tok: CalcTok; lang: CalcLang; nums: ReadonlyMap<string, number>; value: (id: string) => number | null }) {
  if (tok.t === 'r') return <span className="calc-ref" data-calc-ref={nums.get(tok.id) ?? 0}><span className="calc-n">{tokText(tok, lang, nums)}</span> {fmtValue(value(tok.id), lang)}</span>;
  if (tok.t === 'c' && tok.u !== undefined) return <span className="calc-const">{tokText(tok, lang, nums)}<small> {tok.u}</small></span>;
  if (tok.t === 'w') return <span className="calc-word">{tok.s}</span>;
  return <span className={tok.t === 'o' ? 'calc-op' : 'calc-num'}>{tokText(tok, lang, nums)}</span>;
}

const valueTok = (tok: CalcTok | undefined): boolean => tok !== undefined && (tok.t === 'n' || tok.t === 'r' || tok.t === 'c');

/** A committed line: its tokens with places to drop between them (insert) and on their values (replace). */
function LineRow({ line, n, editing, picked }: { line: CalcLine; n: number; editing: boolean; picked: boolean }) {
  const t = useT();
  const v = useCalcHub();
  const lang = t.lang;
  const nums = numbersOf(v.strip);
  const r = v.results.get(line.id);
  const [menu, setMenu] = useState(false);
  const [offer, setOffer] = useState<number | null>(null);
  const valueOf = (id: string) => v.results.get(id)?.value ?? null;
  const old = v.flash[line.id];
  return (
    <li className={`calc-line${editing ? ' is-editing' : ''}${picked ? ' is-picked' : ''}${r?.error != null ? ' is-error' : ''}`} data-calc-line={n} aria-current={picked || undefined}>
      <span className="calc-n" aria-hidden>{lineMark(n)}</span>
      <span className="calc-body">
      {line.name !== undefined && <span className="calc-name">{line.name}</span>}
      <span className="calc-expr" role="button" tabIndex={-1} aria-label={t('calculator.editLine', { n })} onClick={() => calcHub.edit(line.id)}>
        <span className="calc-gap" data-calc-drop="line" data-line={line.id} data-k={0} />
        {line.toks.map((tok, k) => (
          <span key={k} className="calc-tok-wrap">
            <span className="calc-tok" {...(valueTok(tok) ? { 'data-calc-drop': 'line', 'data-line': line.id, 'data-k': k, 'data-replace': '' } : {})}
              onClick={(e) => { e.stopPropagation(); if (tok.t === 'r') setOffer(offer === k ? null : k); else calcHub.edit(line.id, k); }}>
              <Tok tok={tok} lang={lang} nums={nums} value={valueOf} />
            </span>
            {offer === k && tok.t === 'r' && (
              <button type="button" className="calc-keep" onClick={(e) => { e.stopPropagation(); calcHub.keep(line.id, k); setOffer(null); }}>{t('calculator.keepNumber')}</button>
            )}
            <span className="calc-gap" data-calc-drop="line" data-line={line.id} data-k={k + 1} />
          </span>
        ))}
      </span>
      <span className="calc-eq" aria-hidden>=</span>
      {r?.value != null
        ? <ResultChip lineId={line.id}>{fmtValue(r.value, lang)}</ResultChip>
        : <span className="calc-error" role="note">{r?.error == null ? '–' : errorWords(r.error, lang)}</span>}
      {old !== undefined && <s className="calc-old" data-calc-old={n}>{old}</s>}
      </span>
      <button type="button" className="calc-more" aria-expanded={menu} aria-label={t('calculator.lineMenu', { n })} onClick={() => setMenu((x) => !x)}>⋯</button>
      {r?.reading != null && <span className="calc-reading" data-calc-reading={n}>{r.reading}</span>}
      {menu && (
        <span className="calc-menu">
          <input className="calc-name-field" defaultValue={line.name ?? ''} placeholder={t('calculator.namePlaceholder')} aria-label={t('calculator.name')}
            onBlur={(e) => calcHub.rename(line.id, e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { calcHub.rename(line.id, e.currentTarget.value); setMenu(false); } e.stopPropagation(); }} />
          <button type="button" className="wk-btn wk-btn-small" onClick={() => { calcHub.remove(line.id); setMenu(false); }}>{t('calculator.deleteLine')}</button>
        </span>
      )}
    </li>
  );
}

/** The line being written: its tokens with the cursor, places to drop, and its value while it is typed. */
function DraftRow() {
  const t = useT();
  const v = useCalcHub();
  const lang = t.lang;
  const nums = numbersOf(v.strip);
  const n = v.editing === null ? v.strip.lines.length + 1 : (nums.get(v.editing) ?? 0);
  const valueOf = (id: string) => v.results.get(id)?.value ?? null;
  const caret = <span className={`calc-caret${v.cursorIn === 'draft' ? '' : ' is-away'}`} aria-hidden />;
  return (
    <div className={`calc-draft${v.editing === null ? '' : ' is-editing'}`} data-calc-drop="draft" data-calc-draft="" onClick={() => calcHub.cursorTo('draft')}>
      <span className="calc-n" aria-hidden>{lineMark(n)}</span>
      <span className="calc-expr" aria-live="off">
        {v.draft.at === 0 && caret}
        {v.draft.toks.length === 0 && <span className="calc-placeholder">{v.editing === null ? t('calculator.typeHere') : ''}</span>}
        {v.draft.toks.map((tok, k) => (
          <span key={k} className="calc-tok-wrap">
            <span className="calc-tok" onClick={(e) => { e.stopPropagation(); calcHub.cursorAt(k + 1); }}
              {...(valueTok(tok) ? { 'data-calc-drop': 'draft', 'data-k': k, 'data-replace': '' } : { 'data-calc-drop': 'draft', 'data-k': k + 1 })}>
              <Tok tok={tok} lang={lang} nums={nums} value={valueOf} />
            </span>
            {v.draft.at === k + 1 && caret}
          </span>
        ))}
      </span>
      {v.draft.toks.length > 0 && (
        <span className="calc-preview" data-calc-preview="">{v.preview.value !== null ? `= ${fmtValue(v.preview.value, lang)}` : v.preview.error !== null && v.preview.error.code !== 'incomplete' && v.preview.error.code !== 'empty' ? errorWords(v.preview.error, lang) : ''}</span>
      )}
    </div>
  );
}

function Key({ label, aria, k, wide = false, tone }: { label: string; aria?: string; k: PadKey; wide?: boolean; tone?: 'op' | 'fn' | 'go' }) {
  return (
    <button type="button" className={`calc-key${wide ? ' is-wide' : ''}${tone === undefined ? '' : ` is-${tone}`}`} aria-label={aria ?? label} data-calc-key={label}
      onPointerDown={(e) => e.preventDefault()} onClick={() => calcHub.pad(k)}>
      {label}
    </button>
  );
}

/** A function key as its row lays it out: its face (measured) and the key. */
interface FnItem {
  readonly id: string;
  readonly face: string;
  readonly el: ReactElement;
}

/** ‹ and › of the function keys' row: the page before, the page after. */
function PageKey({ dir, onClick }: { dir: 'back' | 'more'; onClick: () => void }) {
  const t = useT();
  const word = dir === 'more' ? t('calculator.moreKeys') : t('calculator.prevKeys');
  return (
    <button type="button" className={`calc-key is-fn calc-fn-page is-${dir}`} aria-label={word} title={word} data-calc-fn-page={dir}
      onPointerDown={(e) => e.preventDefault()} onClick={onClick}>
      {dir === 'more' ? '›' : '‹'}
    </button>
  );
}

/**
 * 2026-12-23 — THE FUNCTION KEYS, WHOLE (WB-CALC-14): equal columns, each as wide as the widest face needs (at least `--calc-fn-min`),
 * as many as the row holds, in `--calc-fn-rows` rows; what does not fit waits on a further page behind › (‹ back). Never a key cut at
 * the edge, every key reachable.
 */
function FnRow({ fns }: { fns: readonly FnItem[] }) {
  const t = useT();
  const row = useRef<HTMLDivElement | null>(null);
  const probe = useRef<HTMLSpanElement | null>(null);
  const [slots, setSlots] = useState(fns.length);
  const [page, setPage] = useState(0);
  const sig = fns.map((f) => `${f.id}=${f.face}`).join('|');
  useIsoLayoutEffect(() => {
    const el = row.current;
    const pr = probe.current;
    if (el === null || pr === null) return undefined;
    let alive = true;
    const measure = () => {
      if (!alive) return;
      const cs = getComputedStyle(el);
      const gap = parseFloat(cs.columnGap) || 0;
      const width = el.clientWidth - (parseFloat(cs.paddingLeft) || 0) - (parseFloat(cs.paddingRight) || 0);
      const widest = Math.max(1, ...[...pr.children].map((c) => c.getBoundingClientRect().width));
      const per = Math.max(3, Math.floor((width + gap) / (widest + gap)));
      const rows = Math.max(1, parseInt(cs.getPropertyValue('--calc-fn-rows'), 10) || 1);
      el.style.setProperty('--calc-fn-per', String(per));
      setSlots(per * rows);
    };
    measure();
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    ro?.observe(el);
    ro?.observe(pr);
    void document.fonts?.ready.then(measure);
    return () => { alive = false; ro?.disconnect(); };
  }, [sig]);
  useEffect(() => setPage(0), [sig]);
  const pages = fnPages(fns.length, slots);
  const at = Math.min(page, pages.length - 1);
  return (
    <div ref={row} className="calc-fns" role="group" aria-label={t('calculator.functions')} data-calc-fns={`${at + 1}/${pages.length}`}>
      {at > 0 && <PageKey dir="back" onClick={() => setPage(at - 1)} />}
      {(pages[at] ?? []).map((i) => fns[i]!.el)}
      {at < pages.length - 1 && <PageKey dir="more" onClick={() => setPage(at + 1)} />}
      <span ref={probe} className="calc-fn-probe" aria-hidden>{fns.map((f) => <span key={f.id}>{f.face}</span>)}</span>
    </div>
  );
}

function Keypad() {
  const t = useT();
  const v = useCalcHub();
  const keys = v.active?.keys;
  const own = keysInOrder(keys?.keys ?? new Set());
  const dec = t.lang === 'en' ? '.' : ',';
  const sep = t.lang === 'en' ? ',' : ';';
  const two = own.some((k) => TWO_KEYS.has(k));
  const face = (k: CalcKey): string => FACE[k] ?? t(`calculator.fn.${k}`);
  const fns: FnItem[] = [
    ...own.map((k) => ({ id: k, face: face(k), el: <Key key={k} label={face(k)} aria={t(`calculator.keyName.${k}`)} k={{ key: k }} tone="fn" /> })),
    ...(two ? [{ id: 'sep', face: sep, el: <Key key="sep" label={sep} aria={t('calculator.keyName.sep')} k={{ op: ';' }} tone="fn" /> }] : []),
    ...(keys?.constants ?? []).map((c) => ({
      id: `c:${c.name}`, face: c.name,
      el: <Key key={`c:${c.name}`} label={c.name} aria={c.unit === undefined ? c.name : `${c.name} = ${fmtValue(c.value, t.lang)} ${c.unit}`} k={{ constant: c.name }} tone="fn" />
    }))
  ];
  return (
    <div className="calc-keys" data-calc-keys="">
      {fns.length > 0 && <FnRow fns={fns} />}
      <div className="calc-pad">
        {['7', '8', '9'].map((d) => <Key key={d} label={d} k={{ digit: d }} />)}
        <Key label="(" aria={t('calculator.keyName.open')} k={{ op: '(' }} tone="op" />
        <Key label=")" aria={t('calculator.keyName.close')} k={{ op: ')' }} tone="op" />
        {['4', '5', '6'].map((d) => <Key key={d} label={d} k={{ digit: d }} />)}
        <Key label="×" aria={t('calculator.keyName.times')} k={{ op: '*' }} tone="op" />
        <Key label="÷" aria={t('calculator.keyName.divide')} k={{ op: '/' }} tone="op" />
        {['1', '2', '3'].map((d) => <Key key={d} label={d} k={{ digit: d }} />)}
        <Key label="+" aria={t('calculator.keyName.plus')} k={{ op: '+' }} tone="op" />
        <Key label="−" aria={t('calculator.keyName.minus')} k={{ op: '-' }} tone="op" />
        <Key label="0" k={{ digit: '0' }} />
        <Key label={dec} aria={t('calculator.keyName.decimal')} k={{ decimal: true }} />
        <Key label="⌫" aria={t('calculator.keyName.back')} k={{ back: true }} tone="op" />
        <Key label="↵" aria={t('calculator.keyName.enter')} k={{ enter: true }} wide tone="go" />
      </div>
    </div>
  );
}

/**
 * 2026-12-23 — THE NAME OF THE FIELD SERVED, IN WHOLE WORDS (WB-CALC-15): it takes the room its whole name would (the field beside it
 * gives way first); what two lines of that room do not hold ends after the last whole word, with "…" — never "Sek…" or "rzuci…".
 */
function SlotName({ name }: { name: string }) {
  const box = useRef<HTMLSpanElement | null>(null);
  const probe = useRef<HTMLSpanElement | null>(null);
  const [shown, setShown] = useState(name);
  useIsoLayoutEffect(() => {
    const el = box.current;
    const pr = probe.current;
    if (el === null || pr === null) return undefined;
    const fit = () => {
      if (el.clientWidth <= 0) return;
      const most = 2 * (parseFloat(getComputedStyle(pr).lineHeight) || 18) + 1;
      const fits = (text: string): boolean => { pr.textContent = text; return pr.scrollHeight <= most; };
      const words = name.split(' ');
      let best = words.length;
      if (!fits(name)) {
        let lo = 1;
        let hi = words.length - 1;
        best = 1;
        while (lo <= hi) {
          const mid = (lo + hi) >> 1;
          if (fits(`${words.slice(0, mid).join(' ')}…`)) { best = mid; lo = mid + 1; } else hi = mid - 1;
        }
      }
      pr.textContent = '';
      setShown(best === words.length ? name : `${words.slice(0, best).join(' ').replace(/[\s,;:.!?–—-]+$/u, '')}…`);
    };
    fit();
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(fit);
    ro?.observe(el);
    return () => ro?.disconnect();
  }, [name]);
  return (
    <span ref={box} className="calc-q-box">
      <span className="calc-q-size" aria-hidden>{name}</span>
      <span className="calc-q" title={name}>{shown}</span>
      <span ref={probe} className="calc-q-probe" aria-hidden />
    </span>
  );
}

/** The answer field of a value asked on the bench, directly above the strip; no other field has one (the card's own is the one input). */
function AnswerSlot() {
  const t = useT();
  const v = useCalcHub();
  const a = v.active;
  if (a === null || a.slot !== true) return null;
  const linkedTo = v.links.get(a.id);
  const n = linkedTo === undefined ? 0 : v.strip.lines.findIndex((l) => l.id === linkedTo) + 1;
  return (
    <div className="calc-answer-row">
      <SlotName name={a.name} />
      <span className={`calc-answer${v.cursorIn === 'answer' ? ' is-cursor' : ''}${n > 0 ? ' is-linked' : ''}`} data-calc-drop="answer">
        {n > 0 && <span className="calc-n calc-link-mark" title={t('calculator.follows', { n: lineMark(n) })}>{lineMark(n)}</span>}
        <input value={a.text} disabled={a.locked} inputMode={v.keysShown ? 'none' : 'decimal'} aria-label={t('calculator.answer', { name: a.name })} data-calc-answer=""
          autoComplete="off" spellCheck={false} onFocus={() => calcHub.cursorTo('answer')}
          onChange={(e) => { calcHub.cut(a.id); a.setText(e.target.value); }}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); a.submit?.(); } else if (e.key === 'Escape') { e.preventDefault(); calcHub.cursorTo('draft'); } e.stopPropagation(); }} />
        {a.unit !== '' && <span className="calc-unit">{a.unit}</span>}
      </span>
      {a.submit !== null && !a.locked && (
        <button type="button" className="wk-btn wk-btn-small calc-check" onClick={() => a.submit?.()}>{a.submitLabel !== undefined && a.submitLabel !== '' ? a.submitLabel : t('calculator.checkAnswer')}</button>
      )}
    </div>
  );
}

export function CalcDock({ inSlot = false, column = false }: { inSlot?: boolean; column?: boolean }) {
  const t = useT();
  const v = useCalcHub();
  const paper = useRef<HTMLDivElement | null>(null);
  const root = useRef<HTMLElement | null>(null);
  const sensors = useCalcSensors();
  const events = useCalcDragEvents((id) => (id.startsWith('line:') ? { line: id.slice(5) } : null));
  const [lifted, setLifted] = useState<string | null>(null);
  const open = v.open && v.active !== null;
  const lines = v.strip.lines;

  /* the newest line stays in view; the strip takes the focus when it opens (a keyboard types into it at once) */
  /* (a strip of a later format: its note first, until something is written) */
  const noteFirst = v.newer && lines.length === 0 && v.draft.toks.length === 0;
  useEffect(() => { if (open) paper.current?.scrollTo({ top: noteFirst ? 0 : paper.current.scrollHeight }); }, [open, lines.length, v.draft.toks.length, noteFirst]);
  /* 2026-12-27 — with the next question too (`<key>#<gap>`: the same one), never out of a field that is being written in */
  const question = v.active?.key.replace(/#\d+$/, '');
  const wasOpen = useRef(false);
  useEffect(() => {
    const at = document.activeElement;
    if (open && (!wasOpen.current || !(at instanceof HTMLInputElement || at instanceof HTMLTextAreaElement))) paper.current?.focus({ preventScroll: true });
    wasOpen.current = open;
  }, [open, question]);
  /* what lies under it can scroll above it: the page knows its height while it is open */
  useEffect(() => {
    const el = root.current;
    if (!open || el === null || inSlot) return undefined;
    const doc = document.documentElement;
    const say = () => doc.style.setProperty('--calc-dock-h', `${Math.ceil(el.getBoundingClientRect().height)}px`);
    say();
    doc.setAttribute('data-calc-open', '');
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(say);
    ro?.observe(el);
    return () => { ro?.disconnect(); doc.removeAttribute('data-calc-open'); doc.style.removeProperty('--calc-dock-h'); };
  }, [open, inSlot]);
  useEffect(() => { if (v.say === null) return undefined; const timer = window.setTimeout(() => calcHub.silence(), 5000); return () => window.clearTimeout(timer); }, [v.say]);

  if (!open) return null;
  const hasAngle = [...(v.active?.keys.keys ?? [])].some((k) => ANGLE_KEYS.has(k));
  const onKey = (e: ReactKeyboardEvent) => {
    if ((e.target as HTMLElement).closest('input, textarea') !== null) return;
    if (calcHub.keyboard(e.key, { ctrl: e.ctrlKey || e.metaKey, shift: e.shiftKey })) e.preventDefault();
  };
  const several = new Set(lines.flatMap((l) => (l.q === undefined ? [] : [l.q.replace(/#\d+$/, '')]))).size > 1;
  let lastQ: string | undefined;
  const liftedLine = lifted === null ? null : lines.find((l) => l.id === lifted);
  return (
    <section ref={root} className={`calc-dock${inSlot ? ' is-slot' : ''}${column ? ' is-column' : ''}${v.keysShown ? '' : ' is-folded'}${v.dragging ? ' is-dragging' : ''}`} data-calc-dock="" aria-label={t('calculator.title')} onKeyDown={onKey}>
      <DndContext sensors={sensors} {...events} onDragStart={(e) => { setLifted(String(e.active.id).slice(5)); events.onDragStart(e); }}
        onDragEnd={(e) => { setLifted(null); events.onDragEnd(e); }} onDragCancel={() => { setLifted(null); events.onDragCancel(); }}>
        <AnswerSlot />
        <div ref={paper} className="calc-paper" tabIndex={0} data-calc-drop="dock" data-calc-paper="" role="application" aria-label={t('calculator.paper')}
          onFocus={(e) => { if (e.target === e.currentTarget && v.active?.slot !== true) calcHub.cursorTo('draft'); }}>
          {v.newer && <p className="calc-newer" role="note" data-calc-newer="">{t('calculator.newer')}</p>}
          <ol className="calc-lines">
            {lines.map((line, i) => {
              const sep = several && line.q !== undefined && line.q !== lastQ ? v.strip.qs[line.q] : undefined;
              lastQ = line.q ?? lastQ;
              return (
                <LineGroup key={line.id} sep={sep}>
                  <LineRow line={line} n={i + 1} editing={v.editing === line.id} picked={v.pick === i} />
                </LineGroup>
              );
            })}
          </ol>
          <DraftRow />
          {v.say !== null && <p className="calc-say" role="alert" data-calc-say="">{t(v.say)}</p>}
        </div>
        <div className="calc-tools">
          <button type="button" className="calc-tool" aria-expanded={v.keysShown} onClick={() => calcHub.toggleKeys()} data-calc-fold="">
            {v.keysShown ? t('calculator.foldKeys') : t('calculator.showKeys')}
          </button>
          {hasAngle && (
            <button type="button" className="calc-tool calc-angle" data-calc-angle={v.strip.deg ? 'deg' : 'rad'} title={t('calculator.angleSays')} onClick={() => calcHub.setDeg(!v.strip.deg)}>
              {v.strip.deg ? t('calculator.deg') : t('calculator.rad')}
            </button>
          )}
          <button type="button" className="calc-tool" disabled={!v.canUndo} onClick={() => calcHub.undo()} aria-label={t('calculator.undo')} title={t('calculator.undo')}>↶</button>
          <button type="button" className="calc-tool" disabled={!v.canRedo} onClick={() => calcHub.redo()} aria-label={t('calculator.redo')} title={t('calculator.redo')}>↷</button>
          <span className="calc-tools-gap" />
          <button type="button" className="calc-tool calc-close" onClick={() => calcHub.close()} aria-label={t('calculator.close')} title={t('calculator.close')}><CalcIcon />×</button>
        </div>
        {v.keysShown && <Keypad />}
        <DragOverlay dropAnimation={null} className="calc-overlay">
          {liftedLine != null ? <span className="calc-chip is-lifted">{fmtValue(v.results.get(liftedLine.id)?.value ?? null, t.lang)}</span> : null}
        </DragOverlay>
      </DndContext>
    </section>
  );
}

/** A line, and above it the thin line naming its question (when the question changes). */
function LineGroup({ sep, children }: { sep: string | undefined; children: ReactNode }) {
  return <>{sep !== undefined && <li className="calc-sep" data-calc-sep="" aria-hidden><span><TexText text={sep} /></span></li>}{children}</>;
}
