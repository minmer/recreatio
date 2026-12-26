/**
 * 2026-12-26 (documentation/COGITA-ORDER.md §D5) — WHAT DO I KNOW? One line per region of the world: how many of its questions are firm, to
 * repeat, not known — the three numbers of the circle at a tower on the map, from the same model (`learnNext/regionsNow.ts`), each question
 * once. A tap shows the region on the map. In a base of facts (no regions) nothing: the page begins with its statistics as before.
 */

import { useMemo } from 'react';

import { useT } from '../../core/i18n';
import type { Card } from '../cardBasics';
import type { Learner } from '../learn';
import { followNoted } from '../learnNext/NextStepCard';
import { nextNames } from '../learnNext/nextWords';
import { knownRegions, type KnownRegion } from '../learnNext/regionsNow';
import { useNextStep } from '../learnNext/useNextStep';
import { withGo } from '../learnNext/worldGo';
import { useCtx } from '../ui';
import { ROOT } from '../worldmap/model';
import './reviews.css';

/** Three parts of one line: firm, to repeat, and what is left. */
function KnownBar({ r, label }: { readonly r: KnownRegion; readonly label: string }) {
  const all = r.firm + r.due + r.unknown;
  return (
    <svg className="cg-known-bar" viewBox={`0 0 ${all} 1`} preserveAspectRatio="none" role="img" aria-label={label}>
      <rect className="is-unknown" width={all} height="1" />
      <rect className="is-due" width={r.firm + r.due} height="1" />
      <rect className="is-firm" width={r.firm} height="1" />
    </svg>
  );
}

export function RegionLines({ learner, cards }: { readonly learner: Learner | null; readonly cards: readonly Card[] | null }) {
  const t = useT();
  const { lib, me, href, name } = useCtx();
  const { next } = useNextStep({ lib, me, href, baseName: name, learner, cards });
  const lines = useMemo(() => (next === null ? [] : knownRegions(next)), [next]);
  if (next === null || lines.length === 0) return null;
  const names = nextNames(next.still, { baseName: name, t });
  return (
    <section className="cg-rev-part" data-known-regions={lines.length}>
      <h3 className="cg-rev-h">{t('cogitaNext.regions.title')}</h3>
      <ul className="cg-rev-list">
        {lines.map((r) => {
          const said = [t('cogitaRegions.know.firm', { count: r.firm }), t('cogitaRegions.know.due', { count: r.due }), t('cogitaRegions.know.unknown', { count: r.unknown })].join(' · ');
          return (
            <li key={r.key} className="cg-known-row" data-known-region={r.key} data-known={`${r.firm} ${r.due} ${r.unknown}`}>
              <a className="cg-known-go" href={r.key === ROOT ? href('swiat') : withGo(href('swiat'), { what: 'region', id: r.key })} onClick={(e) => followNoted(e)} title={t('cogitaNext.regions.show')}>
                <strong className="cg-known-name">{names.region(r.key)}</strong>
                <KnownBar r={r} label={said} />
                <span className="cg-muted cg-known-says" aria-hidden="true">{said}</span>
              </a>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
