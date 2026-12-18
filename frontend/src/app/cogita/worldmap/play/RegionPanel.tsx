/**
 * 2026-12-18 — THE PANEL OF A REGION (spec B5): name, rank, the three-part share with words, how many towers can be attacked now,
 * and EXACTLY two buttons — Trenuj and Atakuj — at every level. Presentational: the host passes a `RegionReading` (`useWorldModel`).
 */

import { useT } from '../../../core/i18n';
import { rankNameKey } from '../model';
import type { RegionReading } from './playModel';
import './play.css';

const pct = (x: number): number => Math.round(100 * x);

/** The rank's name: the world's own, else the default of the language. */
export function useRankName(): (rank: 1 | 2 | 3 | 4, own: string | null) => string {
  const t = useT();
  return (rank, own) => own ?? t(rankNameKey(rank));
}

/** The three-part share as a bar and as words (never colour alone: a hatched middle part, a legend with numbers). */
export function ShareBar({ parts, label }: { readonly parts: RegionReading['parts']; readonly label: string }) {
  const t = useT();
  /* The three whole percents always sum to 100: the middle part takes the rounding. */
  const a = pct(parts.conquered), c = Math.min(100 - a, pct(parts.never));
  const b = 100 - a - c;
  return (
    <div className="cg-play-share" data-play-share={`${a}/${b}/${c}`}>
      <svg className="cg-play-bar" viewBox="0 0 100 8" preserveAspectRatio="none" role="img" aria-label={label}>
        <defs>
          <pattern id="cg-play-hatch" width="3" height="3" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="3" height="3" className="cg-play-met" /><line x1="0" y1="0" x2="0" y2="3" className="cg-play-hatch-line" /></pattern>
        </defs>
        <rect className="cg-play-never" x="0" y="0" width="100" height="8" />
        <rect className="cg-play-won" x="0" y="0" width={a} height="8" />
        <rect className="cg-play-halfway" x={a} y="0" width={b} height="8" fill="url(#cg-play-hatch)" />
      </svg>
      <ul className="cg-play-legend">
        <li data-part="conquered"><i className="cg-play-key cg-play-key-won" aria-hidden="true" />{t('cogitaPlay.share.conquered')} <b>{a}%</b></li>
        <li data-part="met"><i className="cg-play-key cg-play-key-met" aria-hidden="true" />{t('cogitaPlay.share.met')} <b>{b}%</b></li>
        <li data-part="never"><i className="cg-play-key cg-play-key-never" aria-hidden="true" />{t('cogitaPlay.share.never')} <b>{c}%</b></li>
      </ul>
    </div>
  );
}

export interface RegionPanelProps {
  readonly reading: RegionReading;
  readonly name: string;
  /** Trenuj: the host starts the explanation paths of the training. */
  readonly onTrain: () => void;
  /** Atakuj: the host opens the attack (the self-rating first on the first entry). */
  readonly onAttack: () => void;
  /** Nothing left to train for (rank 4 / no towers): the button stays, disabled. */
  readonly canTrain?: boolean;
  /** Everything conquered: the button stays, disabled. */
  readonly canAttack?: boolean;
  /** The host already shows the name as its heading: leave it out here. */
  readonly hideName?: boolean;
  /** r8 Part 1 (the sheet at rest): only the badge and the two buttons; the share bar and the rest come when it is pulled up. */
  readonly peek?: boolean;
}

export function RegionPanel({ reading, name, onTrain, onAttack, canTrain = true, canAttack = true, hideName = false, peek = false }: RegionPanelProps) {
  const t = useT();
  const rankOf = useRankName();
  const rank = rankOf(reading.rank, reading.rankName);
  const day = reading.dropsAt === null ? '' : new Date(reading.dropsAt).toLocaleDateString(t.locale, { day: 'numeric', month: 'long' });
  const sharePct = pct(reading.share);
  return (
    <section className={`cg-play-panel${peek ? ' is-peek' : ''}`} data-play-region={reading.key} data-play-rank={reading.rank} aria-label={name}>
      {!hideName && <h3 className="cg-play-name">{name}</h3>}
      <p className="cg-play-rank" data-play-rank-line="">
        <span className="cg-play-rankno" aria-hidden="true">{reading.rank}</span>
        <span>{t('cogitaPlay.rank.is', { rank })}</span>
        <span className="cg-play-pct" data-play-pct={sharePct}>{`${sharePct}%`}</span>
      </p>
      <div className="cg-play-buttons">
        <button type="button" className="wk-btn wk-btn-line" onClick={onTrain} disabled={!canTrain} data-play="train">{t('cogitaPlay.train')}</button>
        <button type="button" className="wk-btn" onClick={onAttack} disabled={!canAttack} data-play="attack">{t('cogitaPlay.attack')}</button>
      </div>
      <div className="cg-play-details" hidden={peek}>
        {reading.wobbling && <p className="cg-play-note" data-play-wobble="">{t('cogitaPlay.rank.wobbles', { day })}</p>}
        <ShareBar parts={reading.parts} label={t('cogitaPlay.share.label', { name, pct: sharePct })} />
        <p className="cg-play-ready" data-play-attackable={reading.attackable}>
          {reading.attackable > 0 ? t('cogitaPlay.ready', { count: reading.attackable }) : t('cogitaPlay.readyNone')}
        </p>
      </div>
    </section>
  );
}
