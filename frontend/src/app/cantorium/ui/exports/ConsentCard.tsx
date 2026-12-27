/**
 * 2026-12-27 — A VOICE IS A PERSON (documentation/CANTORIUM.md "Publishing"): asked once per singer — may this voice be heard by everybody, and
 * which name may stand there. A child's voice never has a name outside. The answer can be changed, and one button takes every voice of the
 * singer out of the public area again, files included.
 */
import { useState } from 'react';
import { useT } from '../../../core/i18n';
import type { LibraryStore } from '../../../library/libraryStore';
import { ask, toast } from '../../../ui/dialogs';
import { Segment } from '../../../ui/Segment';
import { WorkButton } from '../../../ui/WorkButton';
import type { Doc } from '../../store/docs';
import type { TrackDoc, VoiceDoc } from '../../store/model';
import { publicOf, renamePublic, shownName, withdrawSinger, type Place } from '../../store/publish';
import { saveVoice, studioVoices, updateTrack } from '../../store/sessions';
import type { OpenStudio } from '../../store/studio';
import { errorWords } from '../errors';
import { useStudioIndex } from '../modeProps';
import { SingerDialog } from '../record/SingerDialog';

type Name = NonNullable<VoiceDoc['consent']>['name'];

export function ConsentCard({ studio, places, voice }: { studio: OpenStudio; places: readonly Place[]; voice: string }) {
  const t = useT(), index = useStudioIndex(studio.store), profile = index.voices.get(voice)?.doc;
  const [name, setName] = useState<Name | null>(null), [busy, setBusy] = useState(false);
  if (profile === undefined) return null;
  const who = profile.name.trim() || t('cantorium.row.noSinger'), child = profile.child === true, now: Name | null = child ? 'none' : name ?? profile.consent?.name ?? null;
  const out = publicOf(studio.store, places, voice), pieces = out.reduce((n, o) => n + o.count, 0), yes = profile.consent?.yes === true;
  const answer = async (agrees: boolean, as: Name) => {
    setBusy(true);
    try { await saveVoice(studio.store, { ...profile, consent: { yes: agrees, name: as, at: new Date().toISOString() } }, voice); if (agrees) await renamePublic(studio.store, places, voice); }
    catch (e) { toast(errorWords(e, t), { kind: 'error' }); } finally { setBusy(false); }
  };
  const shown = shownName({ ...profile, consent: { yes: true, name: now ?? 'none', at: '' } }, { everyone: true, home: false });
  return (
    <section className="ct-out-ask" data-ct-consent={voice} data-yes={profile.consent === undefined ? '' : yes ? 'yes' : 'no'}>
      <h3 className="wk-h3">{t('cantoriumOut.consent.title', { name: who })}</h3>
      <p className="ct-out-note">{child ? t('cantoriumOut.consent.child') : t('cantoriumOut.consent.name')}</p>
      {!child && (
        <Segment<string>
          now={now ?? ''} busy={busy} onPick={(v) => { setName(v as Name); if (yes) void answer(true, v as Name); }}
          options={[...(who.includes(' ') ? [{ value: 'full', label: t('cantoriumOut.consent.full', { name: who }) }] : []), { value: 'first', label: who.split(/\s+/)[0]! }, { value: 'none', label: t('cantoriumOut.consent.none') }]}
        />
      )}
      {now !== null && <p className="ct-out-note">{shown === '' ? t('cantoriumOut.consent.showsNone') : t('cantoriumOut.consent.shows', { name: shown })}</p>}
      <p className="wk-actions">
        {!yes && <button type="button" className="wk-btn" disabled={busy || now === null} onClick={() => void answer(true, now!)} data-ct-consent-yes="">{t('cantoriumOut.consent.yes', { name: who })}</button>}
        {!yes && profile.consent === undefined && <button type="button" className="wk-btn wk-btn-quiet" disabled={busy} onClick={() => void answer(false, 'none')} data-ct-consent-no="">{t('cantoriumOut.consent.no')}</button>}
        {pieces > 0 && (
          <WorkButton
            className="wk-btn wk-btn-line" label={t('cantoriumOut.consent.withdraw', { name: who })} attrs={{ 'data-ct-withdraw': '' }} onError={(e) => toast(errorWords(e, t), { kind: 'error' })}
            run={async () => {
              if (!(await ask({ title: t('cantoriumOut.consent.withdrawTitle', { name: who }), body: t('cantoriumOut.consent.withdrawBody', { count: pieces }), list: out.map((o) => o.title), confirm: t('cantoriumOut.consent.withdrawYes'), danger: true }))) return;
              await withdrawSinger(studio.store, places, voice);
              toast(t('cantoriumOut.consent.withdrawn'));
            }}
          />
        )}
      </p>
    </section>
  );
}

/** A voice for everybody needs somebody who said yes: first who it is. */
export function NameSinger({ store, track, name }: { store: LibraryStore; track: Doc<TrackDoc>; name: string }) {
  const t = useT(), [making, setMaking] = useState(false), singers = studioVoices(store).filter((v) => v.doc.name.trim() !== '');
  const give = (voice: string) => updateTrack(store, track.id, { voice }).then(() => undefined, (e: unknown) => toast(errorWords(e, t), { kind: 'error' }));
  return (
    <section className="ct-out-ask" data-ct-who={track.id}>
      <h3 className="wk-h3">{t('cantoriumOut.who.title', { name })}</h3>
      <p className="wk-actions">
        {singers.map((v) => <button key={v.id} type="button" className="wk-btn wk-btn-line" onClick={() => void give(v.id)}>{v.doc.name}</button>)}
        <button type="button" className="wk-btn wk-btn-line" onClick={() => setMaking(true)}>{t('cantorium.row.newSinger')}</button>
      </p>
      {making && <SingerDialog store={store} onSaved={give} onClose={() => setMaking(false)} />}
    </section>
  );
}
