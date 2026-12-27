/**
 * 2026-12-27 — A MIX OF MINE AND THEIRS (documentation/CANTORIUM.md "A song of a wider circle"): the finished voices of the base in this mix. The
 * mix points at them and copies nothing. A voice that was replaced says so and offers the new one; one that is gone says so and is silent. A mix
 * never changes by itself.
 */
import { useId } from 'react';
import { useT } from '../../../core/i18n';
import { MenuButton } from '../../../ui/Menu';
import type { Doc } from '../../store/docs';
import type { TrackDoc } from '../../store/model';
import { baseWho } from '../record/BaseRows';
import { useBase, type BaseVoice } from '../session/baseVoices';
import { roleOfVoice } from '../sessionDraft';
import type { Guest, Mixer } from './useMixer';

export const baseName = (t: ReturnType<typeof useT>, v: BaseVoice): string => [v.name, baseWho(t, v)].filter((x) => x !== '').join(' · ');

export function MixGuests({ mixer, tracks, canWrite }: { mixer: Mixer; tracks: readonly Doc<TrackDoc>[]; canWrite: boolean }) {
  const t = useT(), base = useBase(), titleId = useId();
  const more = base.voices.filter((v) => !mixer.guests.some((g) => g.track.id === v.id));
  if (mixer.guests.length === 0 && more.length === 0) return null;
  /* It sits where my own track of the same written voice would sit. */
  const roleOf = (v: BaseVoice) => tracks.find((x) => v.part !== undefined && x.doc.part?.partId === v.part.partId && x.doc.part.voice === v.part.voice)?.doc.role ?? roleOfVoice(v.name);
  const news = (g: Guest): string => {
    const silent = mixer.states[g.track.id] === 'empty';
    if (g.now.state === 'gone') return t('cantoriumMix.guests.gone');
    if (g.now.state === 'replaced') return t(silent ? 'cantoriumMix.guests.replacedSilent' : 'cantoriumMix.guests.replaced');
    return silent ? t('cantoriumMix.guests.unread') : '';
  };
  return (
    <section className="ct-base" aria-labelledby={titleId} data-ct-mx-guests={mixer.guests.length}>
      <h2 className="wk-h3" id={titleId}>{t('cantoriumMix.guests.title')}</h2>
      {mixer.guests.length > 0 && (
        <ul className="ct-base-list">
          {mixer.guests.map((g) => {
            const v = g.now.voice, name = v === undefined ? g.track.doc.name : baseName(t, v), said = news(g);
            return (
              <li key={g.track.id} className="ct-base-row" data-ct-mx-guest={g.track.id} data-state={g.now.state}>
                <span className="ct-base-name"><b>{name}</b>{v !== undefined && <span className="wk-tag">{v.circle}</span>}</span>
                {canWrite && g.now.state === 'replaced' && v !== undefined && <button type="button" className="wk-btn wk-btn-line" onClick={() => mixer.addGuest(v, g.track.doc.role)} data-ct-mx-take="">{t('cantoriumMix.guests.take')}</button>}
                {canWrite && <button type="button" className="wk-btn wk-btn-quiet" aria-label={t('cantoriumMix.guests.dropName', { name })} onClick={() => mixer.dropGuest(g.track.id)} data-ct-mx-drop="">{t('cantoriumMix.guests.drop')}</button>}
                {said !== '' && <p className="ct-base-news" role="status">{said}</p>}
              </li>
            );
          })}
        </ul>
      )}
      {canWrite && more.length > 0 && (
        <div data-ct-mx-add="">
          <MenuButton label={t('cantoriumMix.guests.add')} text={t('cantoriumMix.guests.add')} icon="plus" items={more.map((v) => ({ label: t('cantoriumMix.guests.addOne', { name: baseName(t, v), circle: v.circle }), onSelect: () => mixer.addGuest(v, roleOf(v)) }))} />
        </div>
      )}
    </section>
  );
}
