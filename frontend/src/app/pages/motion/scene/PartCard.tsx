/**
 * 2026-12-21 (A2) — THE CARD OF A PART („?" in the box of parts and in the inspector), built only from its kit: its name and own
 * words, every value one may set (unit and range), its ports, its limits in plain words („zniszczony: Napięcie < −1 V lub
 * Napięcie > 25 V przez 0,5 s") with what the kit says then, what can be measured on it, and the sources of the kit — a source
 * that is not verified is marked as a teaching assumption.
 */

import { useT } from '../../../core/i18n';
import { Modal } from '../../../ui/Modal';
import { partCard } from './inspect';
import type { SceneRun } from './run';

export function PartCard({ scene, kind, onClose }: { scene: SceneRun; kind: string; onClose: () => void }) {
  const t = useT();
  const card = partCard(scene, kind, {
    or: t('scene.card.or'), and: t('scene.card.and'),
    not: (what) => t('scene.card.not', { what }), during: (seconds) => t('scene.card.during', { seconds })
  });
  if (card === null) return null;
  return (
    <Modal title={card.label} onClose={onClose}>
      <div className="sc-pcard" data-sc-part-card={kind}>
        {card.kit !== '' && <p className="sc-pcard-kit">{t('scene.card.kit', { kit: card.kit })}</p>}
        {card.about !== '' && <p className="sc-pcard-about">{card.about}</p>}
        {card.props.length > 0 && (
          <section>
            <h3 className="sc-pcard-h">{t('scene.card.props')}</h3>
            <dl className="sc-pcard-list">
              {card.props.map((p) => (
                <div key={p.label}><dt>{p.label}</dt><dd>{p.value}{p.range !== '' && <span className="sc-pcard-range">{t('scene.card.range', { range: p.range })}</span>}</dd></div>
              ))}
            </dl>
          </section>
        )}
        {card.ports.length > 0 && (
          <section>
            <h3 className="sc-pcard-h">{t('scene.card.ports')}</h3>
            <p className="sc-pcard-ports">{card.ports.join(' · ')}</p>
          </section>
        )}
        {card.limits.length > 0 && (
          <section>
            <h3 className="sc-pcard-h">{t('scene.card.limits')}</h3>
            <ul className="sc-pcard-limits">
              {card.limits.map((l) => (
                <li key={l.label} className={l.damage ? 'is-damage' : ''} data-sc-limit={l.assumed ? 'assumed' : ''}>
                  <strong>{l.label}</strong>: {l.when}
                  {l.assumed && <span className="sc-pcard-assumed">{t('scene.card.assumed')}</span>}
                  {l.say !== '' && <span className="sc-pcard-say">{l.say}</span>}
                </li>
              ))}
            </ul>
          </section>
        )}
        {card.readouts.length > 0 && (
          <section>
            <h3 className="sc-pcard-h">{t('scene.card.readouts')}</h3>
            <ul className="sc-pcard-readouts">{card.readouts.map((r) => <li key={r.label}>{r.label}{r.unit !== '' && ` (${r.unit})`}</li>)}</ul>
          </section>
        )}
        {card.sources.length > 0 && (
          <section>
            <h3 className="sc-pcard-h">{t('scene.card.sources')}</h3>
            <ul className="sc-pcard-sources">
              {card.sources.map((s, i) => (
                <li key={i} className={s.verified ? '' : 'is-assumed'} data-sc-source={s.verified ? 'verified' : 'assumed'}>
                  <span className="sc-pcard-what">{s.what}</span>
                  {s.value !== '' && <span className="sc-pcard-value">{s.value}</span>}
                  {!s.verified && <span className="sc-pcard-assumed">{t('scene.card.assumed')}</span>}
                  {s.source !== '' && (s.url !== '' ? <a href={s.url} target="_blank" rel="noreferrer noopener" className="sc-pcard-src">{s.source}</a> : <span className="sc-pcard-src">{s.source}</span>)}
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </Modal>
  );
}
