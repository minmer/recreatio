/**
 * 2026-12-03 — DIE RANGLISTE ALS SPIEL: Plätze, die sich bewegen (FLIP), Punkte, die hochzählen, ▲/▼ seit der Runde davor, wer
 * geantwortet hat (ein Zeichen), wer zuerst war (Blitz), wer in Serie ist (Flamme mit Länge), die Punkte einer Runde in ihren
 * Teilen, Abzeichen, Auszeichnungen am Ende, die Uhr als Ring. Aussehen: das Thema des Spiels (`contest.css`, `.ct-theme`).
 *
 * Bewegung folgt der Wahl des Geräts (`ui/motion.ts`): „wyłączone" — alles steht sofort; „ograniczone" — nichts wandert.
 */

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';

import { useT } from '../../core/i18n';
import { Icon } from '../../ui/icons';
import { motionLevel } from '../../ui/motion';
import type { Points } from '../rules';
import type { Award, BadgeId, NowState, Standing } from './contestStandings';
import type { ContestTheme } from './contestModel';

/* -- Zeichen ------------------------------------------------------------------------------------------------------------- */

/** Die Form eines Antwortfelds (▲ ◆ ● ■) — damit nie nur die Farbe unterscheidet. */
export function Shape({ at }: { at: number }) {
  const k = at % 4;
  return (
    <svg className="ct-shape" viewBox="0 0 20 20" aria-hidden="true">
      {k === 0 && <path d="M10 2.5 18 17H2z" />}
      {k === 1 && <path d="M10 1.8 18.2 10 10 18.2 1.8 10z" />}
      {k === 2 && <circle cx="10" cy="10" r="8" />}
      {k === 3 && <rect x="2.5" y="2.5" width="15" height="15" rx="1.5" />}
    </svg>
  );
}

export function Flame() {
  return (
    <svg className="ct-flame" viewBox="0 0 16 16" aria-hidden="true">
      <path fillRule="evenodd" d="M8 .8c1 2.2 4.5 4.2 4.5 8.5C12.5 12.4 10.4 15 8 15s-4.5-2.1-4.5-4.9c0-2.2 1.3-3.5 2.1-4.5.2 1.4.8 2.3 1.6 2.7C6.8 5.6 7.2 3 8 .8zm0 8.4c.8 1.1 1.9 1.8 1.9 3.2 0 1.1-.9 1.8-1.9 1.8s-1.9-.7-1.9-1.8c0-1.1 1.1-2 1.9-3.2z" />
    </svg>
  );
}

function Crown() {
  return (
    <svg className="ct-glyph" viewBox="0 0 16 16" aria-hidden="true"><path d="M2 12.5h12l1-8-4 3-3-5-3 5-4-3z" /></svg>
  );
}

function badgeIcon(id: BadgeId): ReactNode {
  if (id === 'first') return <Crown />;
  if (id === 'flawless') return <Icon name="star" />;
  if (id === 'lightning') return <Icon name="bolt" />;
  if (id === 'climber') return <Icon name="up" />;
  return <Flame />;
}

/* -- Zahlen, die laufen -------------------------------------------------------------------------------------------------- */

/** Eine Zahl, die vom alten zum neuen Wert hochzählt (⅞ s, langsamer am Ende). */
export function CountUp({ value, from: start0 }: { value: number; from?: number }) {
  const [shown, setShown] = useState(start0 ?? value);
  const from = useRef(start0 ?? value);
  useEffect(() => {
    if (from.current === value || motionLevel() === 'off') { from.current = value; setShown(value); return; }
    const start = performance.now();
    const a = from.current;
    let raf = 0;
    const step = (now: number) => {
      const k = Math.min(1, (now - start) / 900);
      setShown(Math.round(a + (value - a) * (1 - (1 - k) ** 3)));
      if (k < 1) raf = requestAnimationFrame(step); else from.current = value;
    };
    raf = requestAnimationFrame(step);
    return () => { cancelAnimationFrame(raf); from.current = value; };
  }, [value]);
  return <>{shown}</>;
}

/** Plätze, die wandern: jede Zeile `data-flip=<id>` gleitet von ihrer alten an die neue Stelle. */
function useFlip(order: string): RefObject<HTMLOListElement> {
  const box = useRef<HTMLOListElement>(null);
  const was = useRef(new Map<string, { x: number; y: number }>());
  useLayoutEffect(() => {
    const el = box.current;
    if (el === null) return;
    const move = motionLevel() === 'full';
    for (const item of el.querySelectorAll<HTMLElement>('[data-flip]')) {
      const id = item.dataset.flip ?? '';
      const now = { x: item.offsetLeft, y: item.offsetTop };
      const before = was.current.get(id);
      if (move && before !== undefined && (before.x !== now.x || before.y !== now.y) && typeof item.animate === 'function') {
        /* 2026-12-04 — wer steigt, gleitet sichtbar ÜBER die anderen (sonst verdeckt ihn die Zeile, an der er vorbeizieht). */
        const mark = before.y > now.y ? 'is-rising' : 'is-falling';
        item.classList.add(mark);
        const run = item.animate([{ transform: `translate(${before.x - now.x}px, ${before.y - now.y}px)` }, { transform: 'none' }], { duration: 750, easing: 'cubic-bezier(.2,.8,.2,1)' });
        run.onfinish = () => item.classList.remove(mark);
        run.oncancel = () => item.classList.remove(mark);
      }
      was.current.set(id, now);
    }
  }, [order]);
  return box;
}

/* -- Die Rangliste ------------------------------------------------------------------------------------------------------- */

function NowMark({ now }: { now: NowState | null }) {
  const t = useT();
  if (now === null) return <span className="ct-now" />;
  const icon = now === 'answered' || now === 'right' ? <Icon name="check" /> : now === 'wrong' ? <Icon name="x" /> : now === 'late' ? <Icon name="clock" /> : now === 'none' ? <Icon name="minus" /> : <span className="ct-wait" />;
  return <span className={`ct-now is-${now}`} title={t(`contest.now.${now}`)} aria-label={t(`contest.now.${now}`)} role="img">{icon}</span>;
}

export function Move({ place, prev }: { place: number; prev: number | null }) {
  const t = useT();
  if (prev === null || prev === place) return <span className="ct-move" />;
  const up = prev > place;
  return (
    <span className={`ct-move ${up ? 'is-up' : 'is-down'}`} title={t(up ? 'contest.board.up' : 'contest.board.down', { count: Math.abs(prev - place) })}>
      <Icon name={up ? 'up' : 'down'} />{Math.abs(prev - place)}
    </span>
  );
}

export function Streak({ count }: { count: number }) {
  const t = useT();
  if (count < 2) return null;
  return <span className={`ct-streak${count >= 3 ? ' is-hot' : ''}${count >= 5 ? ' is-blaze' : ''}`} title={t('contest.board.streak', { count })}><Flame />{count}</span>;
}

/**
 * DIE RANGLISTE. `variant`: `screen` (Leinwand: groß, bei mehr als 15 in zwei Spalten), `device` (das eigene Gerät: die eigene
 * Zeile hervorgehoben), `compact` (die ersten paar). `round`: die Nummer der Runde — die Punkte der Runde springen dann neu auf.
 */
export function LiveBoard({ rows, me = null, variant, round = null, limit }: { rows: readonly Standing[]; me?: string | null; variant: 'screen' | 'device' | 'compact'; round?: number | null; limit?: number }) {
  const t = useT();
  const shown = limit === undefined ? rows : rows.slice(0, limit);
  const box = useFlip(shown.map((r) => r.participant).join('|'));
  if (shown.length === 0) return <p className="ct-muted">{t('contest.board.empty')}</p>;
  return (
    <ol ref={box} className={`ct-board is-${variant}${variant === 'screen' && shown.length > 15 ? ' is-two' : ''}`} data-contest-board={rows.length}>
      {shown.map((r) => (
        <li key={r.participant} data-flip={r.participant} className={`ct-row${r.participant === me ? ' is-me' : ''}${r.place <= 3 ? ` is-top is-p${r.place}` : ''}`} data-contest-row={r.participant}>
          <span className="ct-place">{r.place}</span>
          <Move place={r.place} prev={r.prevPlace} />
          <span className="ct-who">
            <span className="ct-name">{r.name || t('contest.someone')}</span>
            {r.team !== null && <span className="ct-team">{r.team}</span>}
          </span>
          <span className="ct-marks">
            <NowMark now={r.now} />
            {r.firstNow && <span className="ct-first" title={t('contest.board.first')} aria-label={t('contest.board.first')} role="img"><Icon name="bolt" /></span>}
            <Streak count={r.streak} />
          </span>
          {round !== null && r.last !== null && r.last.total !== 0
            ? <span key={`d${round}`} className={`ct-delta ${r.last.total > 0 ? 'is-up' : 'is-down'}`}>{r.last.total > 0 ? `+${r.last.total}` : r.last.total}</span>
            : <span className="ct-delta" />}
          <strong className="ct-points"><CountUp value={r.total} /></strong>
        </li>
      ))}
    </ol>
  );
}

/** Was die Zeichen der Rangliste heissen (unter der Liste der Leinwand). */
export function BoardLegend() {
  const t = useT();
  return (
    <p className="ct-legend">
      <span><span className="ct-now is-answered"><Icon name="check" /></span>{t('contest.board.legendAnswered')}</span>
      <span><span className="ct-first"><Icon name="bolt" /></span>{t('contest.board.legendFirst')}</span>
      <span><span className="ct-streak is-hot"><Flame /></span>{t('contest.board.legendStreak')}</span>
    </p>
  );
}

/* -- Eine Runde, ein Abzeichen, das Ende --------------------------------------------------------------------------------- */

/** Die Punkte einer Runde in ihren Teilen — erscheinen nacheinander. */
export function PointsParts({ points }: { points: Points }) {
  const t = useT();
  const parts: { key: string; value: number }[] = [
    { key: 'base', value: points.base }, { key: 'first', value: points.first }, { key: 'speed', value: points.speed }, { key: 'streak', value: points.streak },
    { key: 'wrong', value: -Math.abs(points.wrong) }, { key: 'firstWrong', value: -Math.abs(points.firstWrong) }, { key: 'wrongStreak', value: -Math.abs(points.wrongStreak) }
  ].filter((p) => p.value !== 0);
  if (parts.length === 0) return null;
  return (
    <ul className="ct-parts">
      {parts.map((p) => <li key={p.key} className={p.value > 0 ? 'is-up' : 'is-down'}><span>{t(`contest.points.${p.key}`)}</span><strong>{p.value > 0 ? `+${p.value}` : p.value}</strong></li>)}
    </ul>
  );
}

export function BadgeChip({ id, fresh = false, locked = false }: { id: BadgeId; fresh?: boolean; locked?: boolean }) {
  const t = useT();
  return <span className={`ct-badge is-${id}${fresh ? ' is-fresh' : ''}${locked ? ' is-locked' : ''}`} title={t(`contest.badgeSays.${id}`)} data-contest-badge={locked ? 'locked' : id}>{badgeIcon(id)}<span>{t(`contest.badge.${id}`)}</span></span>;
}

function awardIcon(id: Award['id']): ReactNode {
  if (id === 'fastest') return <Icon name="bolt" />;
  if (id === 'streak') return <Flame />;
  if (id === 'firsts') return <Crown />;
  return <Icon name="star" />;
}

export function Awards({ list, me = null }: { list: readonly Award[]; me?: string | null }) {
  const t = useT();
  if (list.length === 0) return null;
  const value = (a: Award) => (a.id === 'fastest' ? t('contest.award.seconds', { s: (a.value / 1000).toFixed(1) }) : a.id === 'accurate' ? t('contest.award.percent', { n: a.value }) : a.id === 'streak' ? t('contest.award.times', { n: a.value }) : String(a.value));
  return (
    <ul className="ct-awards" data-contest-awards={list.length}>
      {list.map((a) => (
        <li key={a.id} className={`ct-award ct-panel${a.ties.some((x) => x.participant === me) ? ' is-me' : ''}`} data-contest-award-ties={a.ties.length}>
          <span className="ct-award-icon">{awardIcon(a.id)}</span>
          <span className="ct-award-title">{t(`contest.award.${a.id}`)}</span>
          <strong className="ct-award-name">{a.ties.map((x) => x.name || t('contest.someone')).join(', ')}</strong>
          <span className="ct-award-value">{value(a)}</span>
        </li>
      ))}
    </ul>
  );
}

/** Das Podest: steigt auf (3, 2, 1), dann die anderen. */
export function Podium({ rows, me = null }: { rows: readonly Standing[]; me?: string | null }) {
  const t = useT();
  const top = rows.slice(0, 3);
  return (
    <div className="ct-podium" data-contest-podium="">
      {[1, 0, 2].map((i) => top[i] === undefined ? null : (
        <div key={top[i]!.participant} className={`ct-step is-${i + 1}${top[i]!.participant === me ? ' is-me' : ''}`}>
          {i === 0 && <span className="ct-step-crown"><Crown /></span>}
          <span className="ct-step-name">{top[i]!.name || t('contest.someone')}</span>
          <span className="ct-step-points"><CountUp value={top[i]!.total} /></span>
          <span className="ct-step-block">{top[i]!.place}</span>
        </div>
      ))}
    </div>
  );
}

/** Die Uhr als Ring: wie viel von `span` (ms) bis `end` noch bleibt, die Sekunden in der Mitte. */
export function TimerRing({ end, span, now }: { end: number; span: number; now: number }) {
  const left = Math.max(0, end - now);
  const share = span <= 0 ? 0 : Math.min(1, left / span);
  const c = 2 * Math.PI * 44;
  return (
    <span className={`ct-ring${left <= 5000 ? ' is-low' : ''}`} role="timer" aria-live="off">
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <circle className="ct-ring-track" cx="50" cy="50" r="44" />
        <circle className="ct-ring-left" cx="50" cy="50" r="44" strokeDasharray={c} strokeDashoffset={c * (1 - share)} />
      </svg>
      <strong>{Math.ceil(left / 1000)}</strong>
    </span>
  );
}

/** Ein Muster des Themas (für die Wahl im Fenster der Einstellungen). */
export function ThemeSample({ theme }: { theme: ContestTheme }) {
  return (
    <span className="ct-theme ct-sample" data-ct-theme={theme} aria-hidden="true">
      <span className="ct-sample-q ct-panel"><span className="ct-sample-line" /><span className="ct-sample-line is-short" /></span>
      <span className="ct-sample-opts">{[0, 1, 2, 3].map((i) => <span key={i} className={`ct-choice is-c${i}`}><Shape at={i} /></span>)}</span>
      <span className="ct-sample-row ct-panel"><span className="ct-place">1</span><span className="ct-sample-line" /><span className="ct-streak is-hot"><Flame />3</span></span>
    </span>
  );
}
