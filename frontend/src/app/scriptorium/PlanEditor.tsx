/**
 * DER PLAN EINES TEXTES, GESCHRIEBEN (2026-10-21) — wie eine Gliederung,
 * die man tippt, nicht klickt:
 *
 * <code>
 *   Enter              ein neuer Punkt darunter (am Cursor geteilt)
 *   Shift+Enter        eine neue Zeile im Punkt
 *   Tab / Shift+Tab    tiefer / höher (Esc, dann Tab: weiter zum nächsten Feld)
 *   Alt+↑ / Alt+↓      den Punkt verschieben
 *   ↑ / ↓              am Anfang / am Ende: in den Punkt davor / danach
 *   Backspace          in einem leeren Punkt: er geht weg
 * </code>
 *
 * Ein Zitat aus der Bibliothek wird ein eigener Punkt (`![@klucz]`), eine
 * Quelle steht im Punkt (`[@klucz, s. 12]`) — dieselben Wähler wie in der
 * Treść. Jeder Punkt behält seine Kennung, wohin er auch wandert: die
 * Wygłoszenia sagen über sie, was gesagt wurde und was nicht.
 *
 * 2026-12-23 — building blocks (`sermons/blockPage/PlanBlocks.tsx`, model `sermons/blockUsage.ts`): an include point takes a
 * block — each of its points taken or left out, its top points in this sermon's order —, „use a block" inserts one after the
 * point in focus (a cycle is refused), „select points" + „make a block" move a run of points into a new block and leave an
 * include in their place (coverage, notes and board move with them), `short` labels a point for the board, and the repeat
 * warning stands under the include it concerns.
 */

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';

import { useT } from '../core/i18n';
import { newId } from '../core/ids';
import { WorkspaceError } from '../core/session';
import { toast } from '../ui/dialogs';
import { JsonPanel } from '../ui/JsonPanel';
/* 2026-12-23 — building blocks: include points, „use a block", „make a block from this", the repeat warning. */
import { changeInclude, cycleWith, includersOfText, insertInclude, listenersOfText, makeBlock, makeBlockSaves, pickRun, repeatsFor } from './sermons/blockUsage';
import { BlockPicker, IncludeBox, MakeBlockPanel, ShortField } from './sermons/blockPage/PlanBlocks';
import { stationsIn } from './sermons/stations';
import { patchFromDoc } from '../library/libraryJson';
import { exportScriptorium, SCRIPTORIUM_SPEC } from './scriptoriumJson';
import { POINT_KINDS, refTarget, str, type EntryData, type LibEntry } from '../library/libraryKinds';
import type { LibraryStore } from '../library/libraryStore';
import { QuoteFigure } from '../library/LibraryText';
import { CitePicker } from './WritingTools';
import { embedOf, newPointId, planFromText, planOf, planPrompt, pointData, pointLine, pointNumbers, type PlanPoint } from './sermon';
import { BasePicker } from '../library/BasePicker';
import { PassagePick } from '../library/pick/PickButton';
import { useTrial } from '../core/trials';

/** Ein Punkt — das Feld wächst mit seinem Text. */
function PointText({ point, readOnly, register, onFocus, onChange, onKey, hint }: {
  point: PlanPoint;
  /** 2026-12-23 — another placeholder (an include point: its own heading, else the block's title). */
  hint?: string;
  readOnly: boolean;
  register: (el: HTMLTextAreaElement | null) => void;
  onFocus: () => void;
  onChange: (text: string) => void;
  onKey: (e: KeyboardEvent<HTMLTextAreaElement>) => void;
}) {
  const t = useT();
  const own = useRef<HTMLTextAreaElement | null>(null);
  useLayoutEffect(() => {
    const el = own.current;
    if (el === null) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight + 2}px`;
  }, [point.text]);
  return (
    <textarea
      ref={(el) => { own.current = el; register(el); }}
      className="lib-plan-text"
      rows={1}
      value={point.text}
      readOnly={readOnly}
      spellCheck
      lang="pl"
      aria-label={t('scriptorium.plan.point')}
      placeholder={hint ?? (point.depth === 0 ? t('scriptorium.plan.mainPlaceholder') : t('scriptorium.plan.subPlaceholder'))}
      onFocus={onFocus}
      onChange={(e) => onChange(e.target.value)}
      onKeyDown={onKey}
    />
  );
}

export function PlanEditor({ store, text, data, set, readOnly }: {
  store: LibraryStore;
  /** Der Text, wie er gerade im Editor steht — für das Polecenie (seine Kennung, seine Treść). */
  text: LibEntry;
  data: EntryData;
  set: (patch: EntryData) => void;
  readOnly: boolean;
}) {
  const t = useT();
  const points = planOf(data, { keepEmpty: true });
  const numbers = pointNumbers(points);
  const areas = useRef(new Map<string, HTMLTextAreaElement>());
  const [focused, setFocused] = useState<string | null>(null);
  const [caret, setCaret] = useState<{ id: string; at: number } | null>(null);
  const [picker, setPicker] = useState<'cite' | 'embed' | 'base' | 'passage' | null>(null), onePicker = useTrial('sources');
  const [paste, setPaste] = useState('');
  /* 2026-12-23 — blocks: the picker (a new include, or another block for an include), the chosen points, making a block */
  const [blockPick, setBlockPick] = useState<{ readonly change: string | null } | null>(null);
  const [selecting, setSelecting] = useState(false);
  const [picked, setPicked] = useState<readonly string[]>([]);
  const [making, setMaking] = useState(false);
  const [busy, setBusy] = useState(false);

  const write = (next: readonly PlanPoint[]) => set({ plan: next.map(pointData) });

  /* the repeat warning: blocks this text takes, already said to the same listeners (recomputed when the includes change) */
  const includeSig = JSON.stringify(points.filter((p) => p.include !== undefined).map((p) => [p.id, p.include, p.skip, p.order]));
  const revision = store.revision;
  const repeats = useMemo(() => {
    if (includeSig === '[]') return [];
    const live = { ...text, data };
    const stations = stationsIn(store);
    return repeatsFor(live, listenersOfText(live, store, stations, new Date().toISOString().slice(0, 10)), store, { stations });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [includeSig, revision, text.id]);
  const freshId = (also: ReadonlySet<string> = new Set()) => newPointId((id) => also.has(id) || points.some((p) => p.id === id));

  /* Punkte ohne Kennung (aus einem alten Import) bekommen einmal eine echte. */
  const unnamed = points.some((p) => p.id.startsWith('#'));
  useEffect(() => {
    if (readOnly || !unnamed) return;
    const used = new Set(points.map((p) => p.id));
    write(points.map((p) => {
      if (!p.id.startsWith('#')) return p;
      const id = newPointId((x) => used.has(x));
      used.add(id);
      return { ...p, id };
    }));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unnamed, readOnly]);

  /* Der Cursor geht dorthin, wo gerade etwas entstanden ist. */
  useEffect(() => {
    if (caret === null) return;
    const el = areas.current.get(caret.id);
    if (el !== undefined) {
      el.focus();
      const at = Math.min(caret.at, el.value.length);
      el.setSelectionRange(at, at);
    }
    setCaret(null);
  }, [caret]);

  const index = focused === null ? -1 : points.findIndex((p) => p.id === focused);
  const update = (id: string, patch: Partial<PlanPoint>) => write(points.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  const maxDepth = (at: number): number => (at <= 0 ? 0 : Math.min(2, points[at - 1].depth + 1));

  const insertAt = (at: number, list: readonly Omit<PlanPoint, 'id'>[]) => {
    const used = new Set<string>();
    const made = list.map((p) => { const id = freshId(used); used.add(id); return { ...p, id }; });
    const next = [...points];
    next.splice(at, 0, ...made);
    write(next);
    if (made.length > 0) setCaret({ id: made[made.length - 1].id, at: made[made.length - 1].text.length });
  };

  const shift = (at: number, delta: -1 | 1) => {
    const p = points[at];
    const depth = Math.max(0, Math.min(maxDepth(at), p.depth + delta)) as 0 | 1 | 2;
    if (depth !== p.depth) update(p.id, { depth });
  };

  const move = (at: number, delta: -1 | 1) => {
    const to = at + delta;
    if (to < 0 || to >= points.length) return;
    const next = [...points];
    [next[at], next[to]] = [next[to], next[at]];
    write(next);
    setCaret({ id: points[at].id, at: areas.current.get(points[at].id)?.selectionStart ?? 0 });
  };

  const remove = (at: number) => {
    const before = points[at - 1];
    write(points.filter((_, i) => i !== at));
    if (before !== undefined) setCaret({ id: before.id, at: before.text.length });
  };

  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>, at: number) => {
    if (readOnly) return;
    const p = points[at];
    const el = e.currentTarget;
    const start = el.selectionStart;
    const end = el.selectionEnd;
    if (e.key === 'Enter' && !e.shiftKey && !e.altKey && !e.ctrlKey && !e.metaKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      const id = freshId();
      const next = [...points];
      next[at] = { ...p, text: p.text.slice(0, start) };
      next.splice(at + 1, 0, { id, text: p.text.slice(end).replace(/^\s+/, ''), depth: p.depth, kind: 'thought', note: '' });
      write(next);
      setCaret({ id, at: 0 });
    } else if (e.key === 'Tab' && !e.ctrlKey && !e.altKey && !e.metaKey) {
      e.preventDefault();
      shift(at, e.shiftKey ? -1 : 1);
    } else if (e.key === 'Escape') {
      el.blur();
    } else if (e.key === 'Backspace' && p.text === '' && p.include === undefined && points.length > 1) {
      e.preventDefault();
      remove(at);
    } else if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
      e.preventDefault();
      move(at, e.key === 'ArrowUp' ? -1 : 1);
    } else if (e.key === 'ArrowUp' && start === 0 && end === 0 && at > 0) {
      e.preventDefault();
      setCaret({ id: points[at - 1].id, at: points[at - 1].text.length });
    } else if (e.key === 'ArrowDown' && start === p.text.length && end === start && at < points.length - 1) {
      e.preventDefault();
      setCaret({ id: points[at + 1].id, at: 0 });
    }
  };

  /* Die Wähler der Treść, auf den Punkt gerichtet, in dem der Cursor steht (sonst: ans Ende). */
  const selection = (): string => {
    const el = focused === null ? undefined : areas.current.get(focused);
    return el === undefined ? '' : el.value.slice(el.selectionStart, el.selectionEnd);
  };

  const cite = (key: string, locator: string) => putMark(locator === '' ? `[@${key}]` : `[@${key}, ${locator}]`);
  const putMark = (mark: string) => {
    const p = index < 0 ? undefined : points[index];
    if (p === undefined) { insertAt(points.length, [{ text: mark, depth: 0, kind: 'thought', note: '' }]); return; }
    const el = areas.current.get(p.id);
    const at = el?.selectionEnd ?? p.text.length;
    const before = p.text.slice(0, at).replace(/\s+$/, '');
    const textNext = `${before}${before === '' ? '' : ' '}${mark}${p.text.slice(at)}`;
    update(p.id, { text: textNext });
    setCaret({ id: p.id, at: before.length + mark.length + (before === '' ? 0 : 1) });
  };

  /* 2026-10-22 (Schritt 11) — ein Link auf einen Eintrag einer Baza (ein Słowo) in den Punkt, in dem der Cursor steht. */
  const link = (id: string, name: string) => {
    const words = (selection().trim() || name).replace(/[[\]|]/g, ' ').replace(/\s+/g, ' ').trim();
    const mark = `[[${words}|@${id}]]`;
    const p = index < 0 ? undefined : points[index];
    if (p === undefined) { insertAt(points.length, [{ text: mark, depth: 0, kind: 'thought', note: '' }]); return; }
    const el = areas.current.get(p.id);
    const from = el?.selectionStart ?? p.text.length;
    const to = el?.selectionEnd ?? p.text.length;
    update(p.id, { text: `${p.text.slice(0, from)}${mark}${p.text.slice(to)}` }); // i18n-ignore
    setCaret({ id: p.id, at: from + mark.length });
  };

  /* … und ein Widok als eigener Punkt darunter: er zeigt, was er jetzt wählt. */
  const embedBelow = (key: string, kind: PlanPoint['kind']) => embedText(`![@${key}]`, kind);
  const embedText = (text: string, kind: PlanPoint['kind']) => {
    const p = index < 0 ? undefined : points[index];
    const depth = p === undefined ? 0 : (Math.min(2, p.depth + (p.depth === 0 ? 1 : 0)) as 0 | 1 | 2);
    insertAt(p === undefined ? points.length : index + 1, [{ text, depth, kind, note: '' }]);
  };

  const embedView = (id: string) => embedBelow(id, 'thought');

  const embed = (key: string, replaceSelection: boolean) => {
    const p = index < 0 ? undefined : points[index];
    if (p !== undefined && replaceSelection && selection().trim() === p.text.trim()) {
      update(p.id, { text: `![@${key}]`, kind: 'quote' });
      return;
    }
    embedBelow(key, 'quote');
  };

  /* 2026-12-23 — „use a block": an include after the point in focus (and the points below it), or another block for an include */
  const pickBlock = (block: LibEntry) => {
    const change = blockPick?.change ?? null;
    const next = change === null
      ? insertInclude(points, index, block.id, freshId())
      : changeInclude(points, change, block.id, freshId());
    if (cycleWith(text.id, next, store) !== null) { toast(t('sermonBlocks.plan.cycle'), { kind: 'error' }); return; }
    write(next);
    setBlockPick(null);
  };

  /* „make a block from this": the chosen points (or the one in focus, with the points below it) */
  const chosen = picked.length > 0 ? picked : focused === null ? [] : [focused];
  const run = pickRun(points, chosen);
  const runPoints = typeof run === 'string' ? [] : points.slice(run.from, run.to + 1);
  /* never on a draft that was never saved (the deliveries and the block must name a text that exists), nor on a block others take */
  const makeProblem = typeof run === 'string' ? run : store.get(text.id) === undefined ? 'unsaved' as const : includersOfText(text.id, store).length > 0 ? 'used' as const : null;
  const makeIt = async (title: string) => {
    const blockId = newId();
    const live = { ...text, data };
    const made = makeBlock(live, chosen, blockId, store, { title });
    if (typeof made === 'string' || store.get(text.id) === undefined) return;
    setBusy(true);
    try {
      /* the block, the text with its new plan and the moved deliveries in ONE save; then the draft follows */
      await store.saveAll(makeBlockSaves(live, made, blockId));
      set(made.textPatch);
      setMaking(false);
      setSelecting(false);
      setPicked([]);
      toast(t('sermonBlocks.make.done', { count: made.deliveries.length }), { kind: 'ok' });
    } catch (e) {
      toast(e instanceof WorkspaceError ? e.message : t('sermonBlocks.make.failed'), { kind: 'error' });
    } finally {
      setBusy(false);
    }
  };
  const togglePick = (id: string) => setPicked(picked.includes(id) ? picked.filter((x) => x !== id) : [...picked, id]);

  const pasted = planFromText(paste);

  return (
    <div className="lib-plan-edit">
      {!readOnly && (
        <div className="lib-tools" role="toolbar" aria-label={t('scriptorium.plan.toolbar')}>
          {onePicker ? <button type="button" className={picker === 'passage' ? 'is-on' : ''} data-pick-open="" onMouseDown={(e) => e.preventDefault()} onClick={() => setPicker(picker === 'passage' ? null : 'passage')}>{t('passagePick.button')}</button> : <>
          <button type="button" className={picker === 'cite' ? 'is-on' : ''} onMouseDown={(e) => e.preventDefault()} onClick={() => setPicker(picker === 'cite' ? null : 'cite')}>{t('scriptorium.plan.source')}</button>
          <button type="button" className={picker === 'embed' ? 'is-on' : ''} onMouseDown={(e) => e.preventDefault()} onClick={() => setPicker(picker === 'embed' ? null : 'embed')}>{t('scriptorium.plan.quote')}</button></>}
          {/* 2026-10-22 (Schritt 11) — ein Słowo verlinken, einen Widok als eigenen Punkt einbetten (er lebt mit der Baza). */}
          <button type="button" className={picker === 'base' ? 'is-on' : ''} onMouseDown={(e) => e.preventDefault()} onClick={() => setPicker(picker === 'base' ? null : 'base')}>{t('scriptorium.plan.fromBase')}</button>
          {/* 2026-12-23 — building blocks */}
          <button type="button" className={blockPick !== null && blockPick.change === null ? 'is-on' : ''} data-use-block="" onMouseDown={(e) => e.preventDefault()}
            onClick={() => { setBlockPick(blockPick === null ? { change: null } : null); setMaking(false); }}>{t('sermonBlocks.plan.use')}</button>
          {points.length > 0 && (
            <button type="button" className={selecting ? 'is-on' : ''} aria-pressed={selecting} data-select-points="" onMouseDown={(e) => e.preventDefault()}
              onClick={() => { setSelecting(!selecting); setPicked([]); }}>{t('sermonBlocks.plan.select')}</button>
          )}
          {chosen.length > 0 && (
            <button type="button" className={making ? 'is-on' : ''} data-make-block-open="" onMouseDown={(e) => e.preventDefault()}
              onClick={() => { setMaking(!making); setBlockPick(null); }}>{picked.length > 0 ? t('sermonBlocks.plan.makeFrom', { count: runPoints.length }) : t('sermonBlocks.plan.make')}</button>
          )}
          {index >= 0 && (
            <>
              <button type="button" title={t('scriptorium.plan.upTitle')} aria-label={t('scriptorium.plan.up')} onMouseDown={(e) => e.preventDefault()} onClick={() => shift(index, -1)}>←</button>
              <button type="button" title={t('scriptorium.plan.downTitle')} aria-label={t('scriptorium.plan.down')} onMouseDown={(e) => e.preventDefault()} onClick={() => shift(index, 1)}>→</button>
              <button type="button" title={t('scriptorium.plan.moveUpTitle')} aria-label={t('scriptorium.plan.moveUp')} onMouseDown={(e) => e.preventDefault()} onClick={() => move(index, -1)}>↑</button>
              <button type="button" title={t('scriptorium.plan.moveDownTitle')} aria-label={t('scriptorium.plan.moveDown')} onMouseDown={(e) => e.preventDefault()} onClick={() => move(index, 1)}>↓</button>
              <button type="button" title={t('scriptorium.plan.remove')} aria-label={t('scriptorium.plan.remove')} onMouseDown={(e) => e.preventDefault()} onClick={() => remove(index)}>×</button>
            </>
          )}
        </div>
      )}
      {picker === 'base' && (
        <BasePicker
          onClose={() => setPicker(null)}
          onLink={(id, name) => { link(id, name); setPicker(null); }}
          onEmbed={(id) => { embedView(id); setPicker(null); }}
        />
      )}
      {blockPick !== null && !readOnly && (
        <BlockPicker store={store} text={text} after={blockPick.change === null ? index : -1}
          plan={blockPick.change === null ? points : points.filter((p) => p.id !== blockPick.change)}
          onPick={pickBlock} onClose={() => setBlockPick(null)} />
      )}
      {making && !readOnly && chosen.length > 0 && (
        <MakeBlockPanel key={chosen.join(' ')} count={runPoints.length} first={runPoints[0] === undefined ? '' : pointLine(runPoints[0].text, store, 120)}
          problem={makeProblem} busy={busy} onMake={(title) => void makeIt(title)} onClose={() => setMaking(false)} />
      )}
      {picker === 'passage' && !readOnly && (
        <PassagePick store={store} marked={selection().trim()} oneLine onClose={() => setPicker(null)} {...(selection().trim().length > 10 ? { onKeep: () => setPicker('embed') } : {})}
          onMarkup={(mark, block) => { if (block) embedText(mark, 'quote'); else putMark(mark); setPicker(null); }} />
      )}
      {picker !== null && picker !== 'base' && picker !== 'passage' && (
        <CitePicker
          store={store} mode={picker} selection={selection()}
          onClose={() => setPicker(null)}
          onCite={(key, locator) => { cite(key, locator); setPicker(null); }}
          onEmbed={(key, replace) => { embed(key, replace); setPicker(null); }}
        />
      )}

      {points.length === 0 ? (
        <div className="lib-plan-empty">
          <p>{t('scriptorium.plan.emptyLead')}</p>
          {!readOnly && <button type="button" className="wk-btn" onClick={() => insertAt(0, [{ text: '', depth: 0, kind: 'thought', note: '' }])}>{t('scriptorium.plan.first')}</button>}
        </div>
      ) : (
        <ol className="lib-plan-edit-list">
          {points.map((p, at) => {
            const quote = embedOf(p.text);
            const quoteEntry = quote === null ? undefined : refTarget(store, quote);
            const inPick = selecting && runPoints.includes(p);
            return (
              <li key={p.id} className={`lib-plan-edit-row is-d${p.depth}${focused === p.id ? ' is-focus' : ''}`} data-plan-point={p.id}
                data-include={p.include === undefined ? undefined : p.include} data-picked={inPick ? '' : undefined}>
                {selecting ? (
                  <label className="lib-point-no sb-pick">
                    <input type="checkbox" checked={inPick} disabled={inPick && !picked.includes(p.id)} onChange={() => togglePick(p.id)} aria-label={t('sermonBlocks.plan.pick', { no: numbers.get(p.id) ?? '' })} />
                    {numbers.get(p.id)}
                  </label>
                ) : <span className="lib-point-no">{numbers.get(p.id)}</span>}
                {p.include !== undefined
                  ? <span className="lib-plan-kind sb-include-kind">{t('sermonBlocks.plan.blockKind')}</span>
                  : (
                    <select className="lib-plan-kind" value={p.kind} disabled={readOnly} aria-label={t('scriptorium.plan.kind')} onChange={(e) => update(p.id, { kind: e.target.value as PlanPoint['kind'] })}>
                      {POINT_KINDS.map((k) => <option key={k.value} value={k.value}>{k.label}</option>)}
                    </select>
                  )}
                <div className="lib-plan-edit-body">
                  <PointText
                    point={p} readOnly={readOnly} hint={p.include === undefined ? undefined : t('sermonBlocks.plan.ownHeading')}
                    register={(el) => { if (el === null) areas.current.delete(p.id); else areas.current.set(p.id, el); }}
                    onFocus={() => setFocused(p.id)}
                    onChange={(value) => update(p.id, { text: value })}
                    onKey={(e) => onKey(e, at)}
                  />
                  {/* 2026-12-23 — a short label (≤ 4 words) for the board, shown on the point in focus or once set */}
                  {(focused === p.id || (p.short ?? '') !== '') && (
                    <ShortField value={p.short ?? ''} readOnly={readOnly} onFocus={() => setFocused(p.id)} onChange={(short) => update(p.id, { short })} />
                  )}
                  {p.include !== undefined && (
                    <IncludeBox point={p} store={store} readOnly={readOnly} update={(patch) => update(p.id, patch)}
                      onChange={() => { setFocused(p.id); setBlockPick({ change: p.id }); setMaking(false); }}
                      repeats={repeats.filter((r) => r.via === p.id || r.via.startsWith(`${p.id}/`))} />
                  )}
                  {quoteEntry !== undefined && quoteEntry.kind === 'quote' && <QuoteFigure entry={quoteEntry} look={store} />}
                  {quote !== null && quoteEntry === undefined && <p className="lib-missing">{t('scriptorium.plan.missingQuote', { key: quote })}</p>}
                </div>
              </li>
            );
          })}
        </ol>
      )}

      {!readOnly && points.length > 0 && (
        <div className="wk-actions">
          <button type="button" className="wk-link-btn" onClick={() => insertAt(points.length, [{ text: '', depth: 0, kind: 'thought', note: '' }])}>{t('scriptorium.plan.add')}</button>
          <span className="lib-plan-keys">{t('scriptorium.plan.keys')}</span>
        </div>
      )}

      {!readOnly && (
        <details className="wk-fold" open={points.length === 0}>
          <summary>{t('scriptorium.plan.paste')}</summary>
          <textarea className="lib-plan-paste" rows={6} value={paste} placeholder={t('scriptorium.plan.pastePlaceholder')} onChange={(e) => setPaste(e.target.value)} />
          {pasted.length > 0 && (
            <div className="wk-actions">
              <button type="button" className="wk-btn" onClick={() => { insertAt(index < 0 ? points.length : index + 1, pasted.map((p) => ({ ...p, note: '' }))); setPaste(''); }}>
                {t('scriptorium.plan.addPasted', { count: pasted.length })}
              </button>
            </div>
          )}
        </details>
      )}

      {!readOnly && str(data, 'body').trim() !== '' && (
        <JsonPanel
          summary={t('scriptorium.plan.ai.summary')}
          lead={points.length > 0 ? t('scriptorium.plan.ai.leadReplace') : t('scriptorium.plan.ai.lead')}
          fileName={`plan-${text.key ?? text.id.slice(0, 8)}.json`}
          exportDoc={() => exportScriptorium('plan', [{ ...text, data: { plan: points.map(pointData) } }], store)}
          description={() => planPrompt(text)}
          preview={(doc) => {
            const found = patchFromDoc(doc, { id: text.id, kind: 'text' }, store, SCRIPTORIUM_SPEC);
            if ('error' in found) return found;
            const plan = planOf({ plan: found.patch.plan });
            return plan.length === 0 ? { error: t('scriptorium.plan.ai.noPlan') } : { lines: [t('scriptorium.plan.ai.found', { count: plan.length, main: plan.filter((p) => p.depth === 0).length })], warnings: found.warnings };
          }}
          importLabel={t('scriptorium.plan.ai.import')}
          onImport={async (doc) => {
            const found = patchFromDoc(doc, { id: text.id, kind: 'text' }, store, SCRIPTORIUM_SPEC);
            if ('error' in found) throw new Error(found.error);
            set({ plan: found.patch.plan ?? [] });
            return { lines: [t('scriptorium.plan.ai.imported')], warnings: found.warnings };
          }}
        />
      )}
    </div>
  );
}
