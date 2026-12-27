/**
 * 2026-12-27 — LISTEN AND CHOOSE (documentation/LIBRARY.md „Voices of a recording"): the finished voices of a recording together, on the page of
 * the song. A row per written voice; a press chooses who sings it, „together" lets several singers of one voice sound at once, „off" silences
 * it. Everything, without my voice (to practise), only my voice (to learn). The choice changes while it plays and keeps the place; the words
 * and the notes of the voice move along where the sheet music can be read. Without an account it is the same player with the voices of the
 * public area only (`lines.ts`).
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { Karaoke } from '../../cantorium/ui/record/Karaoke';
import { fmtDate, useT, type T } from '../../core/i18n';
import type { Score } from '../../music/score/score';
import { toast } from '../../ui/dialogs';
import { Icon } from '../../ui/icons';
import { Segment } from '../../ui/Segment';
import { useWakeLock } from '../../ui/wakeLock';
import { additionsTo } from '../additions';
import { CircleMark, readableNow, useCircles, useShowAs } from '../CircleUi';
import type { LibEntry } from '../libraryKinds';
import { loadedStores } from '../libraryStore';
import { addedLines, audible, choiceOf, choiceText, choose, firstChoice, linesOf, rowsOf, type Choice, type Mode, type VoiceLine, type VoiceRow } from './lines';
import { notesOf, scoreOfRecording, wordLines } from './songScore';
import { VoiceShelf } from './voiceAudio';
import { VOICE_RATE, VoiceEngine, type ReadyVoice } from './voiceEngine';
import './voices.css';

const MINE = 'recreatio:voices:mine';
const kept = (): string | null => { try { return localStorage.getItem(MINE); } catch { return null; } };
const keep = (voice: string): void => { try { localStorage.setItem(MINE, voice); } catch { /* only for this visit */ } };

export const clock = (s: number): string => { const n = Math.max(0, Math.floor(s)); return `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`; };

/** Who sings a line, and where it lies: „Anna", „Michał, an octave lower", „Singer 2". */
export function lineName(line: Pick<VoiceLine, 'singer' | 'transpose'>, at: number, t: T): string {
  const who = line.singer === '' ? t('voices.singer', { n: at + 1 }) : line.singer, n = line.transpose;
  if (n === 0) return who;
  const key = n === -12 ? 'voices.where.lower' : n === 12 ? 'voices.where.higher' : n < 0 ? 'voices.where.below' : 'voices.where.above';
  return t(key, { who, count: Math.abs(n) });
}

/** The voices of a recording for this reader: its own and those the circles add. */
export function useVoiceRows(recording: LibEntry, home: string): readonly VoiceRow[] {
  const sets = useCircles(null), show = useShowAs();
  const stamp = loadedStores().map((s) => `${s.libraryId}:${s.revision}`).join('|');
  return useMemo(() => {
    const reads = readableNow(sets, home, show);
    return rowsOf([...linesOf(recording, home), ...additionsTo(recording.id, loadedStores()).filter((a) => reads(a.libraryId)).flatMap((a) => addedLines(a.entry, a.libraryId))]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recording, home, stamp, sets, show]);
}

type Phase = 'still' | 'loading' | 'playing';
interface View { readonly phase: Phase; readonly loaded: number; readonly wanted: number; readonly missing: ReadonlySet<string> }

/** The sound behind the player: loads what is chosen, starts it together, changes it while it plays. */
function useSound(rows: readonly VoiceRow[], sounding: readonly VoiceLine[], from: number) {
  const parts = useRef<{ shelf: VoiceShelf; engine: VoiceEngine | null; at: number; want: readonly VoiceLine[]; on: boolean; turn: number } | null>(null);
  parts.current ??= { shelf: new VoiceShelf(), engine: null, at: from, want: [], on: false, turn: 0 };
  const p = parts.current;
  const [view, setView] = useState<View>({ phase: 'still', loaded: 0, wanted: 0, missing: new Set() });
  const rowOf = useMemo(() => new Map(rows.flatMap((r) => r.lines.map((l) => [l.id, r.key] as const))), [rows]);
  const length = Math.max(1, ...rows.flatMap((r) => r.lines.map((l) => l.seconds - l.lead)), ...sounding.map((l) => { const v = p.shelf.ready(l); return v === null ? 0 : v.buffer.duration - v.lead - v.skip / VOICE_RATE; }));

  /* What is chosen is loaded one after another; a row changes when all its new voices are there, so nothing falls silent meanwhile. */
  const bring = useCallback(async (want: readonly VoiceLine[]): Promise<void> => {
    const turn = ++p.turn, missing = new Set<string>(), ready = new Map<string, ReadyVoice>();
    for (const l of want) { const v = p.shelf.ready(l); if (v !== null) ready.set(l.id, v); }
    const tell = () => setView((v) => ({ phase: v.phase, loaded: ready.size + missing.size, wanted: want.length, missing: new Set(missing) }));
    const before = p.want;
    const now = (): ReadyVoice[] => {
      const waiting = new Set(want.filter((l) => !ready.has(l.id) && !missing.has(l.id)).map((l) => rowOf.get(l.id)));
      const still = before.filter((l) => waiting.has(rowOf.get(l.id)) && !ready.has(l.id)).flatMap((l) => p.shelf.ready(l) ?? []);
      return [...want.flatMap((l) => (waiting.has(rowOf.get(l.id)) && !before.some((b) => b.id === l.id) ? [] : ready.get(l.id) ?? [])), ...still];
    };
    tell();
    p.engine?.set(now());
    for (const l of want) {
      if (ready.has(l.id)) continue;
      try { ready.set(l.id, await p.shelf.load(l)); } catch { missing.add(l.id); }
      if (turn !== p.turn) return;
      tell();
      p.engine?.set(now());
    }
    p.want = want;
    p.shelf.tidy(want);
  }, [p, rowOf]);

  const readyNow = useCallback((want: readonly VoiceLine[]) => want.flatMap((l) => p.shelf.ready(l) ?? []), [p]);

  const play = useCallback(async () => {
    p.on = true;
    if (p.engine === null) {
      let ctx: AudioContext;
      try { ctx = new AudioContext({ sampleRate: VOICE_RATE, latencyHint: 'playback' }); } catch { ctx = new AudioContext(); }
      p.engine = new VoiceEngine(ctx);
    }
    const ctx = p.engine.ctx as AudioContext;
    void ctx.resume();
    setView((v) => ({ ...v, phase: 'loading' }));
    await bring(p.want.length === 0 || sounding.length > 0 ? sounding : p.want);
    if (!p.on) return;
    await ctx.resume();
    if (p.at >= length - 0.05) p.at = 0;
    p.engine.play(readyNow(p.want), p.at);
    setView((v) => ({ ...v, phase: 'playing' }));
  }, [p, bring, sounding, length, readyNow]);

  const pause = useCallback(() => { p.on = false; if (p.engine?.playing === true) p.at = p.engine.pause(); setView((v) => ({ ...v, phase: 'still' })); }, [p]);
  const seek = useCallback((s: number) => { p.at = Math.max(0, Math.min(length, s)); if (p.engine?.playing === true) p.engine.seek(readyNow(p.want), p.at); }, [p, length, readyNow]);
  const heard = useCallback(() => (p.engine?.playing === true ? p.engine.heard : p.at), [p]);
  const level = useCallback((id: string, scratch: Float32Array<ArrayBuffer>) => p.engine?.level(id, scratch) ?? 0, [p]);

  /* The choice changed: before the first press nothing is loaded. */
  const key = sounding.map((l) => l.id).join('|');
  useEffect(() => { if (p.on) void bring(sounding); else p.want = [];
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  useEffect(() => () => { p.turn += 1; p.on = false; const e = p.engine; p.engine = null; e?.close(); void (e?.ctx as AudioContext | undefined)?.close(); }, [p]);
  return { view, length, play, pause, seek, heard, level };
}

export function VoicePlayer({ recording, home, link, everyone = true, start }: {
  recording: LibEntry;
  /** The collection the recording lies in. */
  home: string;
  /** The address a choice is passed on with (without the choice); none: it cannot be passed on. */
  link?: string;
  /** Everybody may open that address (the area is public). */
  everyone?: boolean;
  /** The choice of the link somebody came with. */
  start?: URLSearchParams;
}) {
  const t = useT(), rows = useVoiceRows(recording, home);
  const given = useMemo(() => (start === undefined ? null : choiceOf(rows, start)), [rows, start]);
  const [picked, setPicked] = useState<Choice | null>(null);
  const [together, setTogether] = useState<ReadonlySet<string>>(new Set());
  const [score, setScore] = useState<Score | null>(null);
  const mineKept = useMemo(kept, []);
  const choice: Choice = picked ?? given?.choice ?? { lines: firstChoice(rows), mode: 'all', mine: rows.some((r) => r.key === mineKept) ? mineKept : null };
  const lines = audible(rows, choice);
  const sound = useSound(rows, lines, given?.seconds ?? 0);
  const { view, length, heard } = sound, playing = view.phase === 'playing';
  useWakeLock(playing);

  useEffect(() => {
    let on = true;
    scoreOfRecording(recording, home).then((s) => { if (on) setScore(s); }, () => undefined);
    return () => { on = false; };
  }, [recording, home]);

  /* The voice whose words and notes are shown: mine, else the first that sounds. */
  const shown = rows.find((r) => r.key === choice.mine) ?? rows.find((r) => r.lines.some((l) => lines.includes(l))) ?? rows[0];
  const notes = useMemo(() => (score === null || shown === undefined ? [] : notesOf(score, shown)), [score, shown]);
  const words = useMemo(() => wordLines(notes), [notes]);

  /* Place, words and levels are written straight into the page in animation frames. */
  const box = useRef<HTMLElement | null>(null);
  const [lineAt, setLineAt] = useState(-1);
  useEffect(() => {
    let frame = 0, last = 0;
    const scratch = new Float32Array(1024) as Float32Array<ArrayBuffer>;
    const draw = (at: number) => {
      const s = heard(), el = box.current;
      if (el !== null) {
        const time = el.querySelector('[data-vp-time]'), slider = el.querySelector<HTMLInputElement>('[data-vp-slider]');
        if (time !== null) time.textContent = clock(s);
        if (slider !== null && document.activeElement !== slider) slider.value = String(s);
        if (at - last > 60) {
          last = at;
          for (const m of el.querySelectorAll<HTMLElement>('[data-vp-level]')) m.dataset.level = String(Math.round(Math.max(0, ...(m.dataset.vpLevel ?? '').split(' ').map((id) => sound.level(id, scratch))) * 5));
          const i = words.findIndex((l) => l[l.length - 1]!.to > s);
          setLineAt(i < 0 ? words.length - 1 : i);
          for (const w of el.querySelectorAll<HTMLElement>('[data-vp-word]')) { const [a, b] = (w.dataset.vpWord ?? '').split(' ').map(Number); w.classList.toggle('is-now', s >= a! - 0.05 && s < b!); }
        }
        if (playing && s >= length) { sound.pause(); sound.seek(0); }
      }
      if (playing) frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [playing, words, length, heard, sound]);

  if (rows.length === 0) return null;
  const change = (next: Partial<Choice>) => setPicked({ ...choice, ...next });
  const press = (row: VoiceRow, line: string | null) => change({ lines: choose(rows, choice.lines, row.key, line, together.has(row.key)) });
  const mode = (m: Mode) => change({ mode: m, mine: choice.mine ?? rows.find((r) => r.key === mineKept)?.key ?? rows[0]!.key });
  const share = () => {
    const text = `${link}?${choiceText(rows, choice, heard())}`, hidden = rows.some((r) => r.lines.some((l) => l.circle !== null && choice.lines.has(l.id)));
    void navigator.clipboard.writeText(text).then(() => toast(!everyone ? t('voices.link.copiedMembers') : hidden ? t('voices.link.copiedWithout') : t('voices.link.copied')), () => toast(text));
  };
  const around = lineAt < 0 ? [] : [words[lineAt], words[lineAt + 1]];
  const waiting = view.phase === 'loading' || (playing && view.loaded < view.wanted);
  return (
    <section className="vp" ref={box} data-vp={recording.id} data-phase={view.phase} aria-label={t('voices.title')}>
      <div className="vp-bar">
        <button type="button" className="wk-btn vp-play" onClick={() => { if (view.phase === 'still') void sound.play(); else sound.pause(); }} data-vp-play="">
          <Icon name={view.phase === 'still' ? 'play' : 'pause'} />{view.phase === 'still' ? t('voices.play') : t('voices.pause')}
        </button>
        <input type="range" className="vp-scrub" min={0} max={length} step={0.1} defaultValue={given?.seconds ?? 0} aria-label={t('voices.place')} onChange={(e) => sound.seek(Number(e.target.value))} data-vp-slider="" />
        <span className="vp-time"><span data-vp-time="">{clock(given?.seconds ?? 0)}</span> / {clock(length)}</span>
      </div>
      <div className="vp-modes">
        <Segment<Mode> now={choice.mode} busy={false} onPick={mode} options={[{ value: 'all', label: t('voices.mode.all') }, { value: 'without', label: t('voices.mode.without') }, { value: 'only', label: t('voices.mode.only') }]} />
        {choice.mode !== 'all' && (
          <label className="vp-mine"><span>{t('voices.mine')}</span>
            <select value={choice.mine ?? ''} onChange={(e) => { keep(e.target.value); change({ mine: e.target.value }); }} data-vp-mine="">
              {rows.map((r) => <option key={r.key} value={r.key}>{r.name}</option>)}
            </select>
          </label>
        )}
        {link !== undefined && <button type="button" className="wk-btn wk-btn-quiet" onClick={share} data-vp-link=""><Icon name="link" />{t('voices.link.copy')}</button>}
      </div>
      <p className="vp-note" role="status">{waiting ? t('voices.loading', { n: Math.min(view.wanted, view.loaded + 1), total: view.wanted }) : view.missing.size > 0 ? t('voices.missing', { count: view.missing.size }) : ''}</p>
      <ul className="vp-rows">
        {rows.map((row) => {
          const many = together.has(row.key), on = row.lines.filter((l) => choice.lines.has(l.id));
          return (
            <li key={row.key} className="vp-row" role="group" aria-label={row.name} data-vp-row={row.key}>
              <span className="vp-name">{row.name}</span>
              <span className="vp-chips">
                {row.lines.map((l, i) => (
                  <button key={l.id} type="button" className="ui-filter" aria-pressed={choice.lines.has(l.id)} onClick={() => press(row, l.id)} data-vp-line={l.id}
                    {...(l.date === '' ? {} : { title: t('voices.from', { date: fmtDate(new Date(l.date), { day: 'numeric', month: 'long', year: 'numeric' }, t.lang) }) })}>
                    {lineName(l, i, t)}{l.circle !== null && <> <CircleMark libraryId={l.circle} /></>}
                  </button>
                ))}
                <button type="button" className="ui-filter" aria-pressed={on.length === 0} onClick={() => press(row, null)} data-vp-off="">{t('voices.off')}</button>
                {row.lines.length > 1 && (
                  <button type="button" className="ui-filter" aria-pressed={many} data-vp-together=""
                    onClick={() => { setTogether((was) => { const next = new Set(was); if (many) next.delete(row.key); else next.add(row.key); return next; }); if (many && on.length > 1) change({ lines: choose(rows, choice.lines, row.key, on[0]!.id, false) }); }}>
                    {t('voices.together')}
                  </button>
                )}
              </span>
              <span className="vp-level" data-vp-level={row.lines.map((l) => l.id).join(' ')} data-level="0" aria-hidden="true"><i /><i /><i /><i /><i /></span>
            </li>
          );
        })}
      </ul>
      {words.length > 0 && (
        <p className="vp-words" data-vp-words="">
          {around.map((l, i) => l !== undefined && <span key={`${lineAt + i}`} className={i === 0 ? 'vp-line' : 'vp-line vp-next'}>{l.map((w) => <span key={w.from} data-vp-word={`${w.from} ${w.to}`}>{w.text} </span>)}</span>)}
        </p>
      )}
      {notes.length > 0 && shown !== undefined && <div className="vp-notes"><Karaoke notes={notes} now={heard} line={NO_LINE} voiceClass="vp-voice" label={t('voices.notes', { voice: shown.name })} /></div>}
    </section>
  );
}

const NO_LINE = { points: [] };
