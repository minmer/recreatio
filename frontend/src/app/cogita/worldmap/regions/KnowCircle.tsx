/**
 * 2026-12-26 (the owner: "the numbers stand in the tower's box; the levels 75 % and 90 % also") — THE KNOWLEDGE CIRCLE IN WORDS: the pie of
 * a won tower as it lies on its top (`map3d/m3Circle.ts`), beside it the numbers of its question groups — firm, due, not known — and
 * the world's levels with which of them the tower holds now. Every colour has its number and its word; an empty part is left out.
 *
 *   <KnowCircleSays circle={ts.circle} level={ts.level} rules={mdl.world.rules} dots={3} />     dots: his dots, where they are fewer than the
 *                                                                                               questions (several ask one fact)
 *   star   2026-12-26 (the owner: "there should be the information, whether it is fully conquered … the star as something not reached yet")
 *          — the star over its banner in words (`map3d/m3Banner.starOf`): gold, fully won; empty, what is still missing
 *   warns  2026-12-26 — a won tower that warns (`TowerState.warns`; the map says it by its colour only) says it in words: 'day' — it falls
 *          within 24 hours without a repetition, 'later' — its knowledge is low, but it holds longer
 */
import { useT } from '../../../core/i18n';
import type { LevelRuleIn } from '../model/rules';
import type { TowerStar } from '../map3d/m3Banner';
import { KNOW_PARTS, KNOW_R, knowSectors, knowTotal, type KnowCircle } from '../map3d/m3Circle';

const C = 12, R = 11.4 * KNOW_R;
const at = (a: number): string => `${(C + R * Math.sin(a)).toFixed(2)} ${(C - R * Math.cos(a)).toFixed(2)}`;

export function KnowCircleSays({ circle, level, rules, dots, star = null, warns = null }: { readonly circle: KnowCircle; readonly level: number; readonly rules: readonly LevelRuleIn[]; readonly dots?: number; readonly star?: TowerStar; readonly warns?: 'day' | 'later' | null }) {
  const t = useT();
  if (knowTotal(circle) === 0) return null;
  const sectors = knowSectors(circle);
  const says = (
    <div className="rg-know" data-rg-know={KNOW_PARTS.map((k) => circle[k]).join(',')} data-rg-know-level={`${level}/${rules.length}`}>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        {sectors.length === 1 ? <circle className={`is-${sectors[0].part}`} cx={C} cy={C} r={R} />
          : sectors.map((s) => <path key={s.part} className={`is-${s.part}`} d={`M${C} ${C}L${at(s.a0)}A${R} ${R} 0 ${s.a1 - s.a0 > Math.PI ? 1 : 0} 1 ${at(s.a1)}Z`} />)}
      </svg>
      <div>
        <p className="rg-know-parts">{sectors.map((s) => <span key={s.part} className={`is-${s.part}`}>{t(`cogitaRegions.know.${s.part}`, { count: s.n })}</span>)}</p>
        {rules.length > 0 && <p className="rg-know-levels">{t('cogitaRegions.know.levels')} {rules.map((r, i) => <span key={i} className={i < level ? 'is-held' : undefined}>{t(i < level ? 'cogitaRegions.know.held' : 'cogitaRegions.know.open', { pct: r.pct })}</span>)}</p>}
        {dots !== undefined && <p className="rg-know-levels" data-rg-know-dots={dots}>{t('cogitaRegions.know.sameFact', { count: knowTotal(circle), dots })}</p>}
      </div>
    </div>
  );
  const fades = warns === null ? null : <p className="rg-know-warns" data-rg-warns={warns}>{t(`cogitaRegions.know.warns.${warns}`)}</p>;
  return star === null ? <>{says}{fades}</> : <>{says}{fades}<p className={`rg-know-star is-${star}`} data-rg-star={star}><span aria-hidden="true">{star === 'full' ? '★' : '☆'}</span>{t(`cogitaRegions.know.star.${star}`)}</p></>;
}
