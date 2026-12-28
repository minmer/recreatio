/**
 * 2026-12-27 — ON THE SCREEN (documentation/LITURGY.md): one view for every text — a song, an hour, a reading — read or sung from a distance.
 * What stands where is worked out in `fit.ts` before it is drawn; here it is only drawn, row by row.
 *
 * <code>
 *   no controls on the screen: arrows, space, page keys (a presenter's remote), a tap on the right or left half go on and back
 *   a tap at the very top, or „s"   the settings of THIS screen (kept on the device): farther/nearer, whole text, dark or light
 *   „b" or „."                      dark for a moment
 *   „m"                             between the words and the sheet music, where there are both (`SheetView.tsx`)
 *   `place`                         the screen follows somebody („Together"): it goes where the place goes, `mark` shows the line
 * </code>
 */
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';

import { useT } from '../../../core/i18n';
import { holdFullPage } from '../../../ui/fullPage';
import { Icon } from '../../../ui/icons';
import { usePortal } from '../../../ui/Modal';
import { Segment } from '../../../ui/Segment';
import { Switch } from '../../../ui/Switch';
import { useWakeLock } from '../../../ui/wakeLock';
import { slotTitle } from '../slotTitle';
import { farPages, GAP, HANG, nearView, ROW, type Block, type Box, type Labels, type Measure, type Row } from './fit';
import { SheetStage, sheetName, stopsOf, useSheet } from './SheetView';
import type { SheetBook } from './sheetBook';
import { firstWordsOf, placeIn, samePlace, START, stepAfter, type Place, type SheetPlace, type ShowDoc, type ShowPart, type ShowStep } from './steps';
import './show.css';

/* -- The settings of this screen -------------------------------------------------------------------- */

/** The height of a row as a part of the screen: 1/14 to begin with; „farther" makes the letters larger. */
const DISTANCES = [28, 24, 20, 17, 14, 12, 10, 8.5, 7] as const;
const BEGIN = 4;
interface ScreenSettings { readonly distance: number; readonly whole: boolean; readonly dark: boolean }
const KEY = 'recreatio.show';
const usual: ScreenSettings = { distance: BEGIN, whole: true, dark: true };
function readSettings(): ScreenSettings {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<ScreenSettings>;
    return { distance: typeof s.distance === 'number' && DISTANCES[s.distance] !== undefined ? s.distance : BEGIN, whole: s.whole !== false, dark: s.dark !== false };
  } catch { return usual; }
}
function useScreenSettings(): [ScreenSettings, (next: Partial<ScreenSettings>) => void] {
  const [settings, set] = useState(readSettings);
  return [settings, (next) => set((was) => { const now = { ...was, ...next }; try { localStorage.setItem(KEY, JSON.stringify(now)); } catch { /* this time only */ } return now; })];
}

/* -- Measuring --------------------------------------------------------------------------------------- */

const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';
let ruler: CanvasRenderingContext2D | null = null;
const widths = new Map<string, number>();
const measure: Measure = (text, style) => {
  const key = `${style ?? ''}\n${text}`, known = widths.get(key);
  if (known !== undefined) return known;
  ruler ??= document.createElement('canvas').getContext('2d');
  if (ruler === null) return text.length * 0.56;
  ruler.font = `${style === 'italic' ? 'italic ' : ''}${style === 'bold' ? 800 : 600} 100px ${FONT}`; // i18n-ignore — a font for the canvas
  const width = ruler.measureText(text).width / 100;
  if (widths.size > 20000) widths.clear();
  widths.set(key, width);
  return width;
};

/** Lengths worked out in `fit.ts`, given to the style sheet. */
const vars = (all: Readonly<Record<`--${string}`, string | number>>) => all as CSSProperties;
export const partTitle = (p: ShowPart, t: (key: string) => string): string => [p.number, p.slot === undefined ? p.title : slotTitle(p.slot, t)].filter((x) => x !== undefined && x !== '').join('  ');

function useSize(el: HTMLElement | null): { width: number; height: number } {
  const [size, setSize] = useState({ width: 0, height: 0 });
  useLayoutEffect(() => {
    if (el === null) return undefined;
    const say = () => setSize((was) => (was.width === el.clientWidth && was.height === el.clientHeight ? was : { width: el.clientWidth, height: el.clientHeight }));
    say();
    const watch = new ResizeObserver(say);
    watch.observe(el);
    return () => watch.disconnect();
  }, [el]);
  return size;
}

/* -- The view ---------------------------------------------------------------------------------------- */

interface At { readonly place: Place; /** The picture of the far view, where one step has several. */ readonly page?: number; /** Sheet music is shown instead of the words; `stop`: which part of it, where the page is shown in slices. */ readonly sheet?: SheetPlace | null; readonly stop?: number }
/** Where a part begins: with its words, or, where it has none, with its sheet music. `last`: from behind (the screen that knows the pages takes the last one). */
const sheetOf = (doc: ShowDoc, part: number, last = false): SheetPlace | null => { const s = doc.parts[part]?.sheets?.[0]; return s === undefined ? null : { sheet: s, page: last ? 9999 : 0 }; };
const beginOf = (doc: ShowDoc, place: Place, sheet?: SheetPlace | null): At => ({ place, sheet: sheet ?? (doc.parts[place.part]?.steps.length === 0 || (sheet === undefined && doc.first === 'sheet') ? sheetOf(doc, place.part) : null) });
export function ShowScreen({ doc, place, onPlace, mark = false, paused = false, onClose, begin = START, book = null, sheet, beginSheet }: {
  doc: ShowDoc;
  /** The sheet music of the document. */
  book?: SheetBook | null;
  /** Followed: the page of the sheet music the leader is on. */
  sheet?: SheetPlace | null;
  /** Begin with this page; null: with the words. Without it the document decides. */
  beginSheet?: SheetPlace | null;
  /** Followed: the place comes from outside, this screen does not go anywhere by itself. */
  place?: Place;
  /** Told where this screen went (the leader's own screen). */
  onPlace?: (p: Place) => void;
  mark?: boolean; paused?: boolean;
  onClose?: () => void; begin?: Place;
}) {
  const t = useT();
  const host = usePortal(true);
  const [frame, setFrame] = useState<HTMLElement | null>(null);
  const size = useSize(frame);
  const [settings, setSettings] = useScreenSettings();
  const [open, setOpen] = useState(false), [dark, setDark] = useState(false), [hint, setHint] = useState(true);
  const [own, setOwn] = useState<At>(() => beginOf(doc, placeIn(doc, begin), beginSheet));
  useWakeLock();
  useEffect(() => holdFullPage(), []);
  useEffect(() => { const timer = window.setTimeout(() => setHint(false), 5000); return () => window.clearTimeout(timer); }, []);
  const at: At = place === undefined ? { ...own, place: placeIn(doc, own.place) } : { place: placeIn(doc, place), sheet };
  const part = doc.parts[at.place.part];

  const short = Math.min(size.width, size.height), strip = Math.round(short * 0.062), side = Math.round(size.width * 0.045);
  const box: Box = { width: size.width - 2 * side, height: size.height - 2 * strip - Math.round(short * 0.04) };
  const least = short / DISTANCES[settings.distance] / ROW;
  const labels = useMemo<Labels>(() => ({ of: (s) => (s.refrain ? s.label ?? t('liturgy.show.refrain') : s.antiphon ? t('liturgy.view.ant') : s.label), role: (r) => t(`liturgy.roles.${r}`) }), [t]);
  const notes = book === null ? null : at.sheet ?? null, here = useSheet(book, notes?.sheet);
  const paper = { width: size.width - Math.round(side * 0.6), height: size.height - 2 * strip };
  const stops = useMemo(() => (here.info === null || here.info.raw || paper.width < 50 || paper.height < 50 ? [] : stopsOf(here.info.pages, paper.width, paper.height, place === undefined)), [here.info, paper.width, paper.height, place === undefined]);
  const stop = notes === null ? 0 : at.stop !== undefined && stops[at.stop]?.pages.includes(notes.page) ? at.stop : Math.max(0, notes.page === 9999 ? stops.length - 1 : stops.findIndex((s) => s.pages.includes(notes.page)));
  const view = useMemo(() => {
    if (part === undefined || part.steps.length === 0 || box.width < 50 || box.height < 50) return null;
    const near = settings.whole ? nearView(part, box, least, measure, labels) : null;
    return near !== null ? { near } : { far: farPages(part, box, least, measure, labels) };
  }, [part, box.width, box.height, least, settings.whole, labels]);
  const pages = view !== null && 'far' in view ? view.far : undefined;
  const pageOf = (p: Place): number => {
    if (pages === undefined) return 0;
    const here = pages.map((one, i) => ({ i, blocks: one.blocks.filter((b) => b.step === p.step) })).filter((x) => x.blocks.length > 0);
    return (here.find((x) => x.blocks.some((b) => b.rows[b.rows.length - 1].line >= p.line)) ?? here[0])?.i ?? 0;
  };
  const page = pages === undefined ? 0 : at.page !== undefined && pages[at.page]?.blocks.some((b) => b.step === at.place.step) ? at.page : pageOf(at.place);

  const go = (by: 1 | -1) => {
    if (place !== undefined && onPlace === undefined) return;
    let next: At | null = null;
    if (notes !== null) {
      if (stops[stop + by] !== undefined) { setOwn({ place: at.place, sheet: { sheet: notes.sheet, page: stops[stop + by].pages[0] }, stop: stop + by }); return; }
      const to = at.place.part + by;
      if (doc.parts[to] === undefined) return;
      setOwn({ place: { part: to, step: 0, line: 0 }, sheet: sheetOf(doc, to, by === -1) });
      return;
    }
    if (pages !== undefined && pages[page + by] !== undefined) {
      const b = pages[page + by].blocks[0];
      next = { place: { part: at.place.part, step: b.step, line: b.rows[0].line }, page: page + by };
    } else {
      const from = pages === undefined ? at.place : { ...at.place, step: by === 1 ? (part?.steps.length ?? 1) - 1 : 0 };
      const to = stepAfter(doc, from, by);
      next = to === null ? null : beginOf(doc, to);
    }
    if (next === null) return;
    setOwn(next);
    if (!samePlace(next.place, at.place)) onPlace?.(next.place);
  };
  const goRef = useRef(go);
  goRef.current = go;
  /* Between the words and the sheet music of this part. */
  const both = book !== null && place === undefined && (part?.sheets?.length ?? 0) > 0 && (part?.steps.length ?? 0) > 0;
  const change = (sheets: boolean) => setOwn({ place: at.place, sheet: sheets ? sheetOf(doc, at.place.part) : null });
  const changeRef = useRef(() => undefined as void);
  changeRef.current = () => { if (both) change(notes === null); };
  const openRef = useRef(open);
  openRef.current = open;
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (openRef.current && e.key !== 'Escape') return;
      const k = e.key;
      if (k === 'ArrowRight' || k === 'ArrowDown' || k === ' ' || k === 'PageDown' || k === 'Enter') goRef.current(1);
      else if (k === 'ArrowLeft' || k === 'ArrowUp' || k === 'PageUp' || k === 'Backspace') goRef.current(-1);
      else if (k === '+' || k === '=') setSettings({ distance: Math.min(DISTANCES.length - 1, readSettings().distance + 1) });
      else if (k === '-') setSettings({ distance: Math.max(0, readSettings().distance - 1) });
      else if (k === 'b' || k === '.') setDark((d) => !d);
      else if (k === 's') setOpen(true);
      else if (k === 'm') changeRef.current();
      else if (k === 'Escape') { if (openRef.current) setOpen(false); else onClose?.(); }
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [onClose]);
  const tap = (e: React.MouseEvent) => {
    if (document.fullscreenElement === null) void document.documentElement.requestFullscreen?.().catch(() => undefined);
    setHint(false);
    if (open) { setOpen(false); return; }
    if (e.clientY < Math.max(strip, 48)) { setOpen(true); return; }
    go(e.clientX >= size.width / 2 ? 1 : -1);
  };
  /* Leaving the view leaves the full screen of the browser it took. */
  useEffect(() => () => { if (document.fullscreenElement !== null) void document.exitFullscreen?.().catch(() => undefined); }, []);

  if (host === null) return null;
  const next = part === undefined ? null : nextWords(doc, at.place, pages === undefined ? null : { pages, page }, labels, t);
  const off = paused || dark;
  const letters = view === null ? 0 : view.near?.size ?? view.far![page]?.size ?? 0;
  const drawn = (b: Block, i: number, quiet: boolean) => <Step key={`${b.step}-${i}`} block={b} step={part.steps[b.step]} labels={labels} last={b.step === part.steps.length - 1 && b.ends} quiet={quiet} line={mark && b.step === at.place.step && !quiet ? at.place.line : null} />;
  const current = part?.steps[at.place.step]?.again ?? at.place.step;
  return createPortal(
    <div ref={setFrame} className={`lit-show${settings.dark ? '' : ' is-light'}`} lang={doc.language} onClick={tap} data-show={notes !== null ? 'sheet' : view === null ? '' : view.near ? 'near' : 'far'} data-show-stop={notes === null ? undefined : `${stop + 1}/${stops.length}`} data-off={off ? '1' : undefined}
      style={vars({ '--show-strip': `${strip}px`, '--show-side': `${side}px`, '--show-size': `${letters}px`, '--show-row': ROW, '--show-gap': GAP, '--show-hang': HANG, '--show-label': view === null ? 0 : view.near?.label ?? view.far![page]?.label ?? 0 })}>
      {off ? null : <>
        <div className="lit-show-top" data-show-quiet="">{part === undefined ? doc.title : partTitle(part, t)}{part?.steps[at.place.step]?.notes?.map((n, i) => <span key={i}> · {n}</span>)}</div>
        <div className="lit-show-body" aria-live="polite">
          {notes !== null && book !== null && size.width > 0 && <SheetStage book={book} sheet={notes.sheet} info={here.info} stop={stops[stop]} width={paper.width} height={paper.height} onFailed={here.again} />}
          {notes === null && view?.near !== undefined && <div className="lit-show-columns">{view.near.columns.map((c, i) => <div key={i} className="lit-show-column">{c.map((b, k) => drawn(b, k, b.step !== current))}</div>)}</div>}
          {notes === null && pages?.[page] !== undefined && <div className="lit-show-column">{pages[page].blocks.map((b, k) => drawn(b, k, false))}</div>}
        </div>
        <div className="lit-show-foot" data-show-quiet="">{hint && place === undefined ? t(both ? 'liturgy.show.hintSheets' : 'liturgy.show.hint') : notes !== null ? [stops.length > 1 && here.info?.raw === false ? t('liturgy.sheet.page', { page: (stops[stop]?.pages[0] ?? 0) + 1, of: here.info.pages.length }) : '', stop === stops.length - 1 && doc.parts[at.place.part + 1] !== undefined ? t('liturgy.show.next', { title: partTitle(doc.parts[at.place.part + 1], t) }) : ''].filter((x) => x !== '').join(' · ') : next}</div>
      </>}
      {open && <Settings settings={settings} set={setSettings} onClose={onClose} sheets={place !== undefined || book === null || part?.sheets === undefined ? undefined : { names: part.sheets.map((s) => ({ sheet: s, name: sheetName(book, s) })), now: notes?.sheet ?? null, both, change, pick: (s) => setOwn({ place: at.place, sheet: { sheet: s, page: 0 } }) }} />}
    </div>, host);
}

/** What comes next, quietly at the foot: its number and first words. */
function nextWords(doc: ShowDoc, at: Place, far: { pages: ReturnType<typeof farPages>; page: number } | null, labels: Labels, t: ReturnType<typeof useT>): string {
  const part = doc.parts[at.part];
  const say = (s: ShowStep, half = false) => [labels.of(s) ?? (s.lines[0]?.role === undefined ? undefined : labels.role(s.lines[0].role)), half ? undefined : firstWordsOf(s)].filter((x) => x !== undefined).join('  ');
  if (far !== null) {
    const next = far.pages[far.page + 1]?.blocks[0];
    if (next !== undefined) return next.half !== undefined && next.half[0] > 1 ? `${say(part.steps[next.step], true)}  ${next.half[0]}/${next.half[1]}`.trim() : say(part.steps[next.step]);
  } else if (part.steps[at.step + 1] !== undefined) return say(part.steps[at.step + 1]);
  const after = doc.parts[at.part + 1];
  return after === undefined ? '' : t('liturgy.show.next', { title: partTitle(after, t) });
}

function Step({ block, step, labels, last, quiet, line }: { block: Block; step: ShowStep; labels: Labels; last: boolean; quiet: boolean; line: number | null }) {
  const label = labels.of(step);
  const rows = block.rows;
  return (
    <div className={`lit-show-step${step.refrain ? ' is-refrain' : ''}${quiet ? ' is-quiet' : ''}`} data-show-step={block.step} data-show-half={block.half?.join('/')} style={vars({ '--show-roles': block.roles })}>
      {(label !== undefined || block.half !== undefined) && <span className="lit-show-label">{label}{block.half !== undefined && <small>{block.half[0]}/{block.half[1]}</small>}</span>}
      <div className="lit-show-rows">
        {rows.map((r, i) => <RowView key={i} row={r} role={r.role === undefined ? undefined : labels.role(r.role)} end={i === rows.length - 1 && block.ends ? (last ? 'last' : 'step') : null} marked={line === r.line} />)}
      </div>
    </div>
  );
}
function RowView({ row, role, end, marked }: { row: Row; role?: string; end: 'last' | 'step' | null; marked: boolean }) {
  return (
    <div className={`lit-show-row${row.hang ? ' is-hang' : ''}${row.second ? ' is-second' : ''}${marked ? ' is-marked' : ''}`} data-show-line={row.line}>
      {role !== undefined && <b className="lit-show-role">{role}</b>}
      {row.tokens.map((w, i) => <span key={i} className={w.style === undefined ? undefined : `is-${w.style}`}>{i > 0 ? ' ' : ''}{w.cross && <span className="lit-show-mark">{'✠ '}</span>}{w.text}{w.mark !== undefined && <span className="lit-show-mark">{'\u00a0'}{w.mark}</span>}</span>)}
      {end !== null && <i className={`lit-show-end is-${end}`} aria-hidden="true" />}
    </div>
  );
}

interface SheetChoice { readonly names: readonly { readonly sheet: number; readonly name: string }[]; readonly now: number | null; readonly both: boolean; readonly change: (sheets: boolean) => void; readonly pick: (sheet: number) => void }
function Settings({ settings, set, onClose, sheets }: { settings: ScreenSettings; set: (next: Partial<ScreenSettings>) => void; onClose?: () => void; sheets?: SheetChoice }) {
  const t = useT();
  const step = (by: number) => set({ distance: Math.max(0, Math.min(DISTANCES.length - 1, settings.distance + by)) });
  return (
    <div className="lit-show-settings" role="dialog" aria-label={t('liturgy.show.settings')} onClick={(e) => e.stopPropagation()}>
      {sheets !== undefined && sheets.both && <Segment now={sheets.now === null ? 'words' : 'sheet'} busy={false} options={[{ value: 'words', label: t('liturgy.sheet.words') }, { value: 'sheet', label: t('liturgy.sheet.sheet') }]} onPick={(v) => sheets.change(v === 'sheet')} />}
      {sheets !== undefined && sheets.now !== null && sheets.names.length > 1 && <label className="wk-field"><span>{t('liturgy.sheet.which')}</span><select value={sheets.now} onChange={(e) => sheets.pick(Number(e.target.value))}>{sheets.names.map((n) => <option key={n.sheet} value={n.sheet}>{n.name}</option>)}</select></label>}
      <div className="lit-show-distance" role="group" aria-label={t('liturgy.show.distance')}>
        <button type="button" className="wk-btn wk-btn-quiet" disabled={settings.distance === 0} onClick={() => step(-1)}><Icon name="minus" /> {t('liturgy.show.nearer')}</button>
        <button type="button" className="wk-btn wk-btn-quiet" disabled={settings.distance === DISTANCES.length - 1} onClick={() => step(1)}><Icon name="plus" /> {t('liturgy.show.farther')}</button>
      </div>
      <Switch on={settings.whole} onChange={(whole) => set({ whole })} label={t('liturgy.show.whole')} note={t('liturgy.show.wholeNote')} />
      <Switch on={settings.dark} onChange={(dark) => set({ dark })} label={t('liturgy.show.dark')} />
      {onClose !== undefined && <button type="button" className="wk-btn" onClick={onClose}>{t('liturgy.show.close')}</button>}
    </div>
  );
}
