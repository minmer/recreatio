/**
 * ORBIS — MY CHOICE, the one place where it is found afterwards: what is in it, how far one is with each, and the way to change it. What is not in it
 * is not counted anywhere.
 */

import { useT } from '../../../core/i18n';
import { NOTHING_PICKED } from '../../run/chosen';
import type { Session } from '../../run/session';
import { Screen, useRevision } from '../learn/common';
import { sayings } from './said';
import './choice.css';

export default function ChoicePage({ session, onBack, onChange, toTower }: { readonly session: Session; readonly onBack: () => void; readonly onChange: () => void; readonly toTower: (id: string) => void }) {
  const t = useT();
  useRevision(session);
  const chosen = session.chosen!, now = chosen.now ?? NOTHING_PICKED, say = sayings(chosen, session.world, t);
  const { along } = session.region(null), waits = chosen.part ? chosen.waiting : 0;
  const singles = now.single.filter((id) => session.world.towers.has(id));
  const rows = [
    ...now.tracks.map((s) => ({ key: `${s.curriculum}/${s.subject}`, title: say.subject(s.subject), says: t('orbisChoice.upTo', { class: s.class }), ...chosen.progress(s) })),
    ...now.extras.flatMap((id) => { const title = say.extra(id); return title === null ? [] : [{ key: id, title, says: say.extraFor(id), ...chosen.progress(id) }]; }),
    ...(along !== undefined && along.towers > 0 ? [{ key: 'along', title: t('orbisChoice.mine.along'), says: t('orbisChoice.mine.alongWhy'), ...along }] : [])
  ].filter((r) => r.towers > 0);
  return (
    <Screen name="choice" back={t('orbisLearn.back.map')} onBack={onBack}>
      <div className="orb-mine" data-orb-mine={rows.length}>
        <h1 className="wk-h1">{t('orbisChoice.name.word')}</h1>
        <p className="orl-lede">{t(chosen.part ? 'orbisChoice.mine.lede' : 'orbisChoice.mine.whole')}</p>
        <div className="orl-actions"><button type="button" className="wk-btn orl-main" data-orb-change="" onClick={onChange}>{t(chosen.part ? 'orbisChoice.mine.change' : 'orbisChoice.mine.choose')}</button></div>
        {rows.length > 0 && (
          <ul className="orb-mine-list">
            {rows.map((r) => {
              const far = t('orbisMap.panel.won', { won: r.won, count: r.towers });
              return (
                <li key={r.key} data-orb-row={r.key}>
                  <div className="orb-mine-head"><strong>{r.title}</strong><span>{r.says}</span></div>
                  <progress className="orb-progress" value={r.won} max={r.towers} aria-hidden="true" />
                  <small>{far}</small>
                </li>
              );
            })}
          </ul>
        )}
        {singles.length > 0 && chosen.part && (
          <section>
            <h2 className="wk-h3">{t('orbisChoice.mine.single')}</h2>
            <ul className="orb-mine-list">
              {singles.map((id) => (
                <li key={id}>
                  <span className="orb-mine-single">
                    <button type="button" className="wk-link-btn" onClick={() => toTower(id)}>{say.tower(id)}</button>
                    <button type="button" className="wk-btn wk-btn-line" aria-label={t('orbisChoice.mine.dropOne', { tower: say.tower(id) })} onClick={() => chosen.set({ ...now, single: now.single.filter((x) => x !== id) })}>{t('orbisChoice.mine.drop')}</button>
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}
        {waits > 0 && <p className="orl-quiet">{t('orbisChoice.sum.waits', { count: waits })}</p>}

        <p className="orl-quiet">{t('orbisChoice.mine.safe')}</p>
      </div>
    </Screen>
  );
}
