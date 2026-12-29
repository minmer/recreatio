/**
 * 2026-12-26 — THE LISTENING PASS, „ODSŁUCH” (documentation/CANTORIUM.md "Control room"): the voice plays, and the singer reacts without
 * stopping. Space plays and pauses; Enter — or a tap anywhere on the big surface — says "something is wrong here"; B (or its button)
 * says "this is beautiful, keep it". Each press is written at once with the likeliest note behind it (`room.press`), playback goes
 * on, and nothing is asked before the end. Then the marks are gone through one by one (`MarkCards`).
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { useT } from '../../../core/i18n';
import { Icon } from '../../../ui/icons';
import { mainTake } from '../../dsp/takes';
import { useLasting, WaitNote } from './Card';
import { barWords, quoted } from './regieWords';
import type { ScreenProps } from './RegieMode';

const BACK_S = 5;

export function ListenPass({ room, sound, view, canWrite, go, fail }: ScreenProps) {
  const t = useT();
  const first = view.segments[0]?.from ?? 0, last = view.segments[view.segments.length - 1]?.to ?? 0;
  const at = useRef(Math.max(0, first));
  const surface = useRef<HTMLButtonElement | null>(null);
  const bar = useRef<HTMLProgressElement | null>(null);
  const where = useRef<HTMLSpanElement | null>(null);
  const words = useRef<HTMLSpanElement | null>(null);
  const [pressed, setPressed] = useState({ wrong: 0, beautiful: 0 });
  const [ended, setEnded] = useState(false);
  const waits = sound.what === 'pass' ? sound.waits : null, playing = sound.what === 'pass' && waits === null;
  const said = useLasting(waits !== null, 300) ? waits : null;

  const play = useCallback(() => {
    if (sound.what === 'pass') { at.current = sound.now() ?? at.current; sound.pressed('pass'); return; }
    if (at.current >= last - 0.2) at.current = Math.max(0, first);
    setEnded(false);
    sound.playVoice('pass', view.segments, at.current, null, false, () => {
      at.current = Math.max(0, first);
      setEnded(true);
      if (canWrite) room.heardThrough().catch(fail);
    }).catch(fail);
  }, [sound, view.segments, first, last, canWrite, room, fail]);

  const back = useCallback(() => {
    const now = Math.max(Math.max(0, first), (sound.now() ?? at.current) - BACK_S);
    at.current = now;
    if (sound.what === 'pass') { sound.stop(); play(); }
  }, [sound, first, play]);

  const press = useCallback((kind: 'wrong' | 'beautiful') => {
    const now = sound.what === 'pass' ? sound.now() : null;
    if (now === null || !canWrite) return;
    setPressed((p) => ({ ...p, [kind]: p[kind] + 1 }));
    room.press(now, kind).catch(fail);
  }, [sound, canWrite, room, fail]);

  /* The keys are the screen's: space and Enter also while the big surface has the focus (it is a button). */
  useEffect(() => {
    const mine = (e: KeyboardEvent): boolean => !(e.ctrlKey || e.metaKey || e.altKey) && !(e.target instanceof HTMLElement && e.target !== surface.current && e.target.closest('button, a, input, select, textarea, summary, dialog') !== null);
    const down = (e: KeyboardEvent) => {
      if (!mine(e)) return;
      const key = e.key.toLowerCase();
      if (![' ', 'enter', 'b', 'arrowleft'].includes(key)) return;
      e.preventDefault();
      if (e.repeat) return;
      if (key === ' ') play(); else if (key === 'enter') press('wrong'); else if (key === 'b') press('beautiful'); else back();
    };
    /* Firefox fires a button's click at key up. */
    const up = (e: KeyboardEvent) => { if (e.key === ' ' && mine(e)) e.preventDefault(); };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); };
  }, [play, press, back]);

  useEffect(() => { surface.current?.focus(); }, []);
  /* The finished sound of every take that plays, ahead of the first press of play. */
  useEffect(() => { sound.ready([...new Set(view.segments.map((s) => s.take))]); }, [sound, view.segments]);

  /* Where the music is: drawn past React. */
  useEffect(() => {
    let frame = 0;
    const draw = () => {
      const now = sound.what === 'pass' ? sound.now() ?? at.current : at.current;
      if (bar.current !== null) bar.current.value = Math.max(0, now - first);
      const i = view.places.findIndex((p) => now >= p.from - 0.4 && now < p.to + 0.3);
      if (where.current !== null) where.current.textContent = barWords(t, room, now);
      if (words.current !== null && i >= 0) words.current.textContent = quoted(t, room.words(i));
      if (sound.what === 'pass') frame = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(frame);
  }, [sound, playing, view.places, first, room, t]);

  const count = pressed.wrong, marks = view.marks.length;
  const names = [...new Set(view.places.map((p) => mainTake(view.segments, p.from, p.to)).filter((x) => x !== null))].length;
  const noteKey = names <= 1 ? 'cantoriumRegie.listen.note' : 'cantoriumRegie.listen.noteTakes';
  return (
    <section className="ct-rg-listen" data-ct="rg-listen">
      <button
        type="button" ref={surface} className="ct-rg-surface" data-ct="rg-wrong" disabled={!canWrite}
        onPointerDown={(e) => { if (e.button === 0) press('wrong'); }}
        onClick={(e) => { if (e.detail === 0) press('wrong'); }}
        aria-describedby="ct-rg-surface-note"
      >
        <span className="ct-rg-where"><span ref={where} /></span>
        <span className="ct-rg-words" ref={words} />
        <span className="ct-rg-surface-say"><Icon name="alert" /> {t('cantoriumRegie.listen.wrong')} <kbd className="ct-rg-key">{t('cantoriumRegie.key.enter')}</kbd></span>
        <span className="ct-rg-surface-count" data-ct="rg-count" aria-live="polite">{count === 0 ? t('cantoriumRegie.listen.none') : t('cantoriumRegie.listen.marked', { count })}</span>
      </button>
      <progress ref={bar} className="ct-progressbar" max={Math.max(0.1, last - first)} value={0} aria-label={t('cantoriumRegie.listen.position')} />
      <div className="ct-rg-answers ct-rg-listen-row">
        <button type="button" className="ct-rg-answer mo-press is-strong" onClick={play} aria-pressed={playing} aria-busy={waits !== null ? true : undefined} data-waits={waits ?? undefined} data-ct="rg-play">
          <span className="ct-rg-answer-label"><Icon name={playing ? 'pause' : 'play'} /> {t(said !== null ? `cantoriumRegie.waits.${said}` : playing ? 'cantoriumRegie.listen.pause' : 'cantoriumRegie.listen.play')} <kbd className="ct-rg-key">{t('cantoriumRegie.key.space')}</kbd></span>
        </button>
        <button type="button" className="ct-rg-answer mo-press" onPointerDown={(e) => { if (e.button === 0) press('beautiful'); }} onClick={(e) => { if (e.detail === 0) press('beautiful'); }} disabled={!playing || !canWrite} data-ct="rg-beautiful">
          <span className="ct-rg-answer-label"><Icon name="star" /> {t('cantoriumRegie.listen.beautiful')} <kbd className="ct-rg-key">B</kbd></span>
          {pressed.beautiful > 0 && <span className="ct-rg-answer-note">{t('cantoriumRegie.listen.kept', { count: pressed.beautiful })}</span>}
        </button>
        <button type="button" className="ct-rg-answer mo-press" onClick={back} data-ct="rg-back">
          <span className="ct-rg-answer-label"><Icon name="undo" /> {t('cantoriumRegie.listen.back', { s: BACK_S })} <kbd className="ct-rg-key">←</kbd></span>
        </button>
      </div>
      <WaitNote waits={waits} more={false} />
      <p className="ct-lede" id="ct-rg-surface-note">{t(noteKey, { count: Math.max(1, names) })}</p>
      {(ended || (!playing && waits === null && marks > 0)) && (
        <div className="wk-box ct-rg-card" role="status" data-ct="rg-listened">
          <p>{marks > 0 ? t('cantoriumRegie.listen.endMarks', { count: marks }) : t('cantoriumRegie.listen.endClean')}</p>
          <button type="button" className="wk-btn ct-rg-big mo-press" onClick={() => go(marks > 0 ? 'marks' : 'home')} data-ct="rg-listen-on">{marks > 0 ? t('cantoriumRegie.next.marks', { count: marks }) : t('cantoriumRegie.toMap')}</button>
        </div>
      )}
    </section>
  );
}
