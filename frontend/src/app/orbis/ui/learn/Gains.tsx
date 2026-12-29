/** ORBIS — the quiet line after an answer: what has become better. Said once, never as blame; nothing when nothing did. */

import { useT } from '../../../core/i18n';
import type { Outcome, Session } from '../../run/session';
import { levelWord } from '../map/Panel';
import { useNames } from './common';

export function gainsOf(outcome: Pick<Outcome, 'groups'>): { readonly secure: number; readonly stronger: number } {
  const secure = outcome.groups.filter((g) => g.before < 1 && g.after >= 1).length;
  return { secure, stronger: outcome.groups.filter((g) => g.after > g.before && g.after < 1).length };
}

export function Gains({ session, outcome }: { readonly session: Session; readonly outcome: Outcome | null }) {
  const t = useT();
  const names = useNames(session);
  const { secure, stronger } = outcome === null ? { secure: 0, stronger: 0 } : gainsOf(outcome);
  const said = [
    ...(outcome?.won ?? []).map((w) => t('orbisLearn.gains.won', { tower: names.tower(w.tower), level: levelWord(w.level, t) })),
    ...(secure > 0 ? [t('orbisLearn.gains.secure', { count: secure })] : []),
    ...(stronger > 0 ? [t('orbisLearn.gains.stronger', { count: stronger })] : [])
  ];
  return <p className="orl-gains" role="status" data-orl-gains="">{said.join(' · ')}</p>;
}
