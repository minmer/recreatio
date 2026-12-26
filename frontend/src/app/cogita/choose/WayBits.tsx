/**
 * 2026-12-13 — KLEINE TEILE DES BAUSTEINS „WYBÓR NAUKI" (auf der Seite und im ganzen Fenster): der Ring, die Sterne, die Worte eines
 * Weges (Rolle, Titel, Stand, Knopf).
 */

import { fmtNumber, t as tApp, useT, type T } from '../../core/i18n';
import type { Way } from './chooseModel';
import type { WayFact } from './wayFacts';

/** Ein Ring mit dem Anteil (Zahl in der Mitte bei `md`/`lg`). Bewegt sich nur, wenn Bewegung erlaubt ist (CSS, `data-motion`). */
export function WayRing({ share, size = 'md', label }: { share: number; size?: 'sm' | 'md' | 'lg'; label: string }) {
  const t = useT();
  const s = Math.max(0, Math.min(1, share));
  const R = 26;
  const C = 2 * Math.PI * R;
  const pct = fmtNumber(s, { style: 'percent', maximumFractionDigits: 0 }, t.lang);
  return (
    <span className={`cg-way-ring is-${size}`} role="img" aria-label={`${label}: ${pct}`} data-way-ring={Math.round(s * 100)}>
      <svg viewBox="0 0 64 64" aria-hidden="true">
        <circle className="cg-way-ring-track" cx={32} cy={32} r={R} />
        <circle className="cg-way-ring-bar" cx={32} cy={32} r={R} strokeDasharray={C.toFixed(2)} strokeDashoffset={(C * (1 - s)).toFixed(2)} transform="rotate(-90 32 32)" />
        {size !== 'sm' && <text className="cg-way-ring-pct" x={32} y={32} textAnchor="middle" dominantBaseline="central">{pct}</text>}
      </svg>
    </span>
  );
}

/** Drei Sterne; `from`: so viele waren es vorher — die neuen leuchten auf (nur mit Bewegung). */
export function Stars({ n, from }: { n: number; from?: number }) {
  const t = useT();
  return (
    <span className="cg-way-stars" role="img" aria-label={t('cogitaChoose.stars', { count: n })} data-way-stars={n}>
      {[0, 1, 2].map((i) => <span key={i} className={`cg-way-star${i < n ? ' is-on' : ''}${from !== undefined && i >= from && i < n ? ' is-new' : ''}`} aria-hidden="true">★</span>)}
    </span>
  );
}

/** „Weg 2" oder die Rolle des Besitzers. */
export const wayLabel = (t: T, way: Way, i: number): string => {
  const label = way.setting.role || t('cogitaChoose.way.n', { n: i + 1 });
  return way.withTeacher === true ? `${label} · ${t('cogitaEpisode.withTeacher.sign')}` : label;
};
/** Der Titel: der eigene des Besitzers, sonst der Name in der Baza (eine Sitzung hat keinen: das Wort der Art). */
export const wayTitle = (way: Way): string => way.setting.title || way.name || tApp(`cogitaChoose.kind.${way.kind}`);

/** Was gerade über den eigenen Stand zu sagen ist (eine Zeile). */
export function stateLine(t: T, f: WayFact): string {
  const p = f.progress;
  const percent = Math.round(p.share * 100);
  if (f.way.kind === 'world') {
    return !p.started ? t('cogitaChoose.state.worldNew', { count: f.size.towers }) : t('cogitaChoose.state.world', { known: f.towersKnown ?? 0, count: f.size.towers });
  }
  if (f.way.kind === 'session') return p.started ? t('cogitaChoose.state.session', { percent }) : t('cogitaChoose.state.sessionNew', { count: f.size.questions });
  if (f.way.kind === 'episode') {
    if (!p.started) return f.flow === true ? t('cogitaChoose.state.episodeNewFlow', { count: f.size.steps ?? 0 }) : t('cogitaChoose.state.episodeNew', { count: f.size.segments ?? 0 });
    if (p.done) return t('cogitaChoose.state.episodeDone');
    const walked = f.flow === true ? t('cogitaChoose.state.walked', { percent }) : t('cogitaChoose.state.heard', { percent });
    return (f.open ?? 0) > 0 ? t('cogitaChoose.state.withOpen', { what: walked, count: f.open ?? 0 }) : walked;
  }
  if (!p.started) return t('cogitaChoose.state.worksheetNew', { count: f.size.tasks ?? 0 });
  if (p.done) return t('cogitaChoose.state.worksheetDone');
  return t('cogitaChoose.state.worksheet', { done: f.tasksDone ?? 0, count: f.size.tasks ?? 0 });
}

/** Was der Knopf eines Weges sagt. */
export function goWord(t: T, f: WayFact): string {
  const p = f.progress;
  if (f.way.kind === 'world') return p.started ? t('cogitaChoose.go.worldOn') : t('cogitaChoose.go.world');
  if (f.way.kind === 'session') return t('cogitaChoose.go.session');
  return !p.started ? t('cogitaChoose.go.start') : p.done ? t('cogitaChoose.go.again') : t('cogitaChoose.go.continue');
}

