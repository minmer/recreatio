/**
 * 2026-12-22 — THE PROGRAM ON THE BENCH (order §8.1, story 2.3): lines under each other, indented by their blocks; a tap on a line
 * chooses it (or applies the tool in hand), a tap on a value place hands its choice to the bench (`onAsk`: the one ask row, the kits'
 * runner, one entry of undo) — without a bench (the program on its own, `ProgramEditor`) the choice opens right under the line (chips,
 * or a number with its unit and steps — nobody types code). The working line of the playback is marked (▶ and a band, never colour alone); a program
 * that never waits says so in a sentence above the lines. Groups show as letter badges in their colour, notes as a mark, links as
 * numbers (a tap brings the other end into view). The values the program sets stand above the lines — the small table, or the
 * scene's parts as the program sees them.
 *
 * It fills the size it is given and scrolls by itself; it never asks the window.
 */

import { useEffect, useLayoutEffect, useReducer, useRef, useState } from 'react';

import { appLang, useT, type T } from '../../../core/i18n';
import type { Address, BenchGroup, ObjectViewProps } from '../bench/benchTypes';
import type { ProgramBenchObject } from '../bench/objects/programObject';
import { choicesOf, numberLimits, piecesOf, type ProgramLine, type StatementPlace } from './programModel';
import type { RunReport } from './programRun';
import './program.css';

const fmtNum = (n: number): string => {
  const s = Number.isInteger(n) ? String(n) : String(Math.round(n * 1000) / 1000);
  return appLang() === 'en' ? s : s.replace('.', ',');
};

/** Sets a colour as a custom property (no inline style). */
function useColor<E extends HTMLElement>(color: string): (el: E | null) => void {
  return (el) => { if (el !== null) el.style.setProperty('--pg-c', color); };
}

function Badge({ group }: { group: BenchGroup }) {
  const set = useColor<HTMLSpanElement>(group.color);
  return <span ref={set} className="pg-badge" title={group.name}><span aria-hidden>{group.letter}</span><span className="pg-sr">{group.name}</span></span>;
}

/** The sentence of a stopped run. */
export function stopWords(r: RunReport | null, t: T): string | null {
  if (r === null || r.stopped === null) return null;
  return r.stopped.kind === 'noWait'
    ? t('program.run.noWait', { line: r.stopped.line + 1, loop: r.stopped.loop + 1 })
    : t('program.run.steps', { count: r.stopped.steps, line: r.stopped.line + 1 });
}

/** The choice of one place: chips (few), a list (many), or a number with − / + and its unit. */
function PlaceChoice({ object, line, place, onDone }: { object: ProgramBenchObject; line: ProgramLine; place: StatementPlace; onDone: () => void }) {
  const t = useT();
  const choices = choicesOf(place, line, object.targets, object.conditions);
  const limits = numberLimits(place, line, object.targets);
  const current = line.v[place.name];
  const [text, setText] = useState(typeof current === 'number' ? fmtNum(current) : '');
  const self = useRef<HTMLDivElement>(null);
  useEffect(() => { (self.current?.closest('.pg-line') ?? self.current)?.scrollIntoView({ block: 'nearest' }); }, []);
  const addr: Address = { object: object.id, at: { line: line.id } };
  const put = (v: number | string): void => { object.perform({ set: { [`a.${place.name}`]: 'v' } }, { a: [addr], v }); };
  if (choices !== null) {
    return (
      <div ref={self} className="pg-choice" role="group" aria-label={place.label} data-pg-choice={place.name}>
        {choices.map((c) => (
          <button key={String(c.id)} type="button" className={`pg-chip${c.id === current ? ' is-on' : ''}${c.color === undefined ? '' : ` pg-c-${c.color}`}`}
            aria-pressed={c.id === current} onClick={() => { put(c.id); onDone(); }}>
            {c.color !== undefined && <span className="pg-dot" aria-hidden />}{c.label}
          </button>
        ))}
      </div>
    );
  }
  const stepBy = limits.step ?? 1;
  const n = typeof current === 'number' ? current : 0;
  const nudge = (d: number) => {
    const v = Math.round((n + d) * 1e6) / 1e6;
    put(v);
    const now = object.state().lines.find((l) => l.id === line.id)?.v[place.name];
    setText(fmtNum(typeof now === 'number' ? now : v));
  };
  return (
    <div ref={self} className="pg-choice" role="group" aria-label={place.label} data-pg-choice={place.name}>
      <button type="button" className="pg-chip" aria-label={t('program.choice.less', { step: fmtNum(stepBy) })} onClick={() => nudge(-stepBy)}>−</button>
      <input className="pg-number" inputMode="decimal" value={text} aria-label={place.label} onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter') { put(text); onDone(); } if (e.key === 'Escape') onDone(); }} />
      {limits.unit !== '' && <span className="pg-unit">{limits.unit}</span>}
      <button type="button" className="pg-chip" aria-label={t('program.choice.more', { step: fmtNum(stepBy) })} onClick={() => nudge(stepBy)}>+</button>
      <button type="button" className="pg-chip is-on" onClick={() => { put(text); onDone(); }}>{t('program.choice.done')}</button>
    </div>
  );
}

export function ProgramView({ object: raw, view, hand, selected, locked, onApply, onSelect, onAsk, size }: ObjectViewProps) {
  const t = useT();
  const object = raw as ProgramBenchObject;
  const [, redraw] = useReducer((x: number) => x + 1, 0);
  useEffect(() => object.subscribe(redraw), [object]);
  const [open, setOpen] = useState<{ line: string; place: string } | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const state = object.state();
  const shape = object.shape();
  const report = object.report();
  const play = object.playback();
  const working = play.entry?.line ?? -1;
  const chosen = new Set(selected.filter((a) => a.object === object.id).map((a) => a.at.line));
  const found = new Set([...view.found, ...object.found()].filter((a) => a.object === object.id).map((a) => a.at.line));
  const focus = object.focus();

  useLayoutEffect(() => { box.current?.style.setProperty('--pg-h', `${Math.max(120, size.height)}px`); }, [size.height]);
  useEffect(() => {
    if (focus === null) return;
    box.current?.querySelector(`[data-pg-line="${CSS.escape(focus)}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [focus, state]);
  useEffect(() => {
    if (working < 0) return;
    box.current?.querySelector('.pg-line.is-working')?.scrollIntoView({ block: 'nearest' });
  }, [working]);

  const addr = (line: string): Address => ({ object: object.id, at: { line } });
  const tap = (line: string, add: boolean) => {
    if (locked) return;
    if (hand !== null) onApply(addr(line)); else onSelect(chosen.has(line) && !add ? null : addr(line), add);
  };
  /* a value place: the bench asks it (one entry of its undo); on its own the program opens the choice under the line */
  const askPlace = (line: string, place: string) => {
    if (locked) return;
    if (onAsk !== undefined) { const tool = object.placeTool(line, place); if (tool !== null) onAsk(addr(line), tool); return; }
    setOpen(open?.line === line && open.place === place ? null : { line, place });
    if (!chosen.has(line)) onSelect(addr(line));
  };
  const values = play.entry?.values ?? report?.end ?? Object.fromEntries(object.targets.map((x) => [x.id, x.start]));
  const stop = stopWords(report, t);
  const groupsOf = (line: string) => view.members.filter((m) => m.at.object === object.id && m.at.at.line === line).map((m) => view.groups.find((g) => g.id === m.group)).filter((g): g is BenchGroup => g !== undefined);
  const only = view.only;

  return (
    <div ref={box} className="pg-object" data-pg-object={object.id} data-pg-playing={play.playing ? 'true' : 'false'}>
      {object.targets.length > 0 && (
        <div className="pg-values" role="group" aria-label={t('program.values')} data-pg-values="">
          {object.targets.map((x) => {
            const v = values[x.id] ?? x.start;
            const named = x.values.find((n) => n.value === v);
            return (
              <span key={x.id} className={`pg-value${named?.color ? ` pg-c-${named.color}` : ''}`} data-pg-value={x.id}>
                {named?.color && <span className="pg-dot" aria-hidden />}
                <span className="pg-value-name">{x.label}</span>
                <span className="pg-value-now">{named?.label ?? `${fmtNum(v)}${x.unit === '' ? '' : ` ${x.unit}`}`}</span>
              </span>
            );
          })}
          {report !== null && <span className="pg-clock" aria-live="off">{t('program.clock', { t: fmtNum(Math.round(play.clock * 10) / 10) })}</span>}
        </div>
      )}
      {stop !== null && <p className="pg-stopped" role="status" data-pg-stopped={report?.stopped?.kind}>{stop}</p>}
      {state.lines.length === 0 && <p className="pg-empty">{t('program.empty')}</p>}
      <ol className="pg-lines" aria-label={object.name}>
        {state.lines.map((line, i) => {
          const st = object.statements.get(line.st);
          const sh = shape[i];
          const groups = groupsOf(line.id);
          const pale = only !== null && !groups.some((g) => g.id === only);
          const links = state.links.filter((k) => k.a === line.id || k.b === line.id);
          const cls = ['pg-line', `pg-d${Math.min(8, sh?.depth ?? 0)}`, chosen.has(line.id) ? 'is-chosen' : '', i === working ? 'is-working' : '', found.has(line.id) ? 'is-found' : '', pale ? 'is-pale' : '', sh?.problem ? 'has-problem' : ''].filter(Boolean).join(' ');
          return (
            <li key={line.id} className={cls} data-pg-line={line.id} aria-current={i === working ? 'step' : undefined} onClick={(e) => { if ((e.target as HTMLElement).closest('button, input') === null) tap(line.id, e.shiftKey); }}>
              <div className="pg-row">
                <button type="button" className="pg-num" aria-pressed={chosen.has(line.id)} aria-label={t('program.line.choose', { n: i + 1, words: object.lineWords(line) })} onClick={(e) => tap(line.id, e.shiftKey)}>
                  {i === working ? <span className="pg-run" aria-hidden>▶</span> : i + 1}
                </button>
                <span className="pg-words">
                  {st === undefined ? <span className="pg-text">{t('program.line.unknown', { name: line.st })}</span> : piecesOf(line, st, object.targets, object.conditions, fmtNum).map((x, k) => ('text' in x
                    ? <span key={k} className="pg-text">{x.text}</span>
                    : <button key={k} type="button" className={`pg-place${open?.line === line.id && open.place === x.place.name ? ' is-open' : ''}`} disabled={locked}
                      aria-expanded={onAsk === undefined ? open?.line === line.id && open.place === x.place.name : undefined} aria-label={t('program.place', { place: x.place.label, value: x.shown })}
                      data-pg-place={x.place.name}
                      onClick={() => askPlace(line.id, x.place.name)}>{x.shown}</button>))}
                </span>
                {groups.map((g) => <Badge key={g.id} group={g} />)}
                {line.note !== undefined && <span className="pg-note" title={line.note} aria-label={t('program.line.noteSays', { note: line.note })}>✎</span>}
                {links.map((k) => {
                  const other = k.a === line.id ? k.b : k.a;
                  return <button key={k.id} type="button" className="pg-link" aria-label={t('program.line.link', { n: state.links.indexOf(k) + 1 })} onClick={() => object.reveal(addr(other))}>{state.links.indexOf(k) + 1}</button>;
                })}
              </div>
              {sh?.problem && <span className="pg-problem">{t(`program.problem.${sh.problem}`)}</span>}
              {report?.skipped.includes(i) === true && sh?.problem == null && <span className="pg-problem">{t('program.problem.skipped')}</span>}
              {open?.line === line.id && st !== undefined && st.places.some((p) => p.name === open.place) && (
                <PlaceChoice object={object} line={line} place={st.places.find((p) => p.name === open.place)!} onDone={() => setOpen(null)} />
              )}
            </li>
          );
        })}
      </ol>
      <span className="pg-sr" aria-live="polite">{working >= 0 && play.playing ? t('program.working', { n: working + 1 }) : ''}</span>
    </div>
  );
}
