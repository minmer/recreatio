/**
 * 2026-12-25, per voice since 2026-12-27 — VOICES FOR OTHERS (documentation/CANTORIUM.md "Publishing"): the finished tracks of a session, and
 * the Library they go to. Every track says where its voice stands now; ticking it sends it out, renews it, or moves it into the other circle
 * („show this voice to …"). In a public area every singer is asked once. From the mixer a ready mix may stand beside the voices.
 */

import { useEffect, useMemo, useState } from 'react';
import { fmtDate, useT } from '../../../core/i18n';
import type { Me } from '../../../core/me';
import { itemsOf, str } from '../../../library/libraryKinds';
import { songLink } from '../../../library/voices/link';
import { isVoiceItem } from '../../../library/voices/lines';
import { voicesOf } from '../../../music/score/tempo';
import { viewPath } from '../../../routes';
import { ask, toast } from '../../../ui/dialogs';
import { Loading } from '../../../ui/Loading';
import { Modal } from '../../../ui/Modal';
import { Switch } from '../../../ui/Switch';
import { WorkButton } from '../../../ui/WorkButton';
import { sessionScore } from '../../analysis/client';
import type { Doc } from '../../store/docs';
import { finishedState } from '../../store/finished';
import type { SessionDoc, TrackDoc } from '../../store/model';
import { lineOf, notAgreed, publishVoices, singersOf, standings, takeOut } from '../../store/publish';
import type { OpenStudio } from '../../store/studio';
import { errorWords } from '../errors';
import type { Mixer } from '../mix/useMixer';
import { useStudioIndex } from '../modeProps';
import { rowName, singerName } from '../rowNames';
import { FinishedLine } from '../session/FinishedLine';
import { recordingsOfSong, useSongPlaces, widerOf } from '../session/songPlaces';
import { ConsentCard, NameSinger } from './ConsentCard';
import './exports.css';

const NEW = '+';
const low = (s: string): string => s.toLowerCase();

export default function PublishDialog({ me, studio, session, tracks, mixer, first, onClose }: {
  me: Me;
  studio: OpenStudio;
  session: Doc<SessionDoc>;
  tracks: readonly Doc<TrackDoc>[];
  /** The mixer, when a ready mix can go along. */
  mixer?: Mixer;
  /** The voice the question began with. */
  first?: string;
  onClose: () => void;
}) {
  const t = useT(), index = useStudioIndex(studio.store), now = index.sessions.get(session.id)?.doc ?? session.doc;
  const [picked, setPicked] = useState('');
  const { libraries, places, failed } = useSongPlaces(me, studio, now, picked === '' ? '-' : picked);
  const [error, setError] = useState<string | null>(null);
  const [chosen, setChosen] = useState<ReadonlySet<string> | null>(first === undefined ? null : new Set([first]));
  const [into, setInto] = useState<string | null>(null);
  const [title, setTitle] = useState(now.title);
  const [withMix, setWithMix] = useState(false);
  const [dropOld, setDropOld] = useState(false);
  const [names, setNames] = useState<ReadonlyMap<string, string>>(new Map());
  const [done, setDone] = useState<{ readonly library: string; readonly entry: string; readonly recording: string } | null>(null);

  const writable = useMemo(() => (libraries ?? []).filter((l) => l.writes), [libraries]);
  useEffect(() => {
    if (picked !== '' || writable.length === 0) return;
    const known = [...(now.published ?? [])].reverse().find((r) => writable.some((l) => low(l.libraryId) === low(r.libraryId)))?.libraryId ?? now.score?.library?.libraryId ?? '';
    setPicked((writable.find((l) => low(l.libraryId) === low(known)) ?? writable[0]!).libraryId);
  }, [picked, writable, now]);
  /* The written voices by the names of the score. */
  useEffect(() => {
    let on = true;
    void sessionScore(studio.store, now).then((s) => { if (on && s !== null) setNames(new Map(voicesOf(s).map((v) => [`${v.partId}/${v.voice}`, v.name]))); }, () => undefined);
    return () => { on = false; };
  }, [studio.store, now]);

  const to = places.find((p) => low(p.store.libraryId) === low(picked)), nameOf = (id: string): string => libraries?.find((l) => low(l.libraryId) === low(id))?.name ?? '';
  const wider = widerOf(places);
  const mine = to === undefined ? undefined : standings(now, places).find((s) => s.place === to);
  /* Recordings of the song it may stand in: here, or in a wider circle (then as an addition of this one). */
  const bases = to === undefined || (mine !== undefined && mine.row.lines !== undefined) ? [] : recordingsOfSong(now, places).filter((r) => r.place === to || wider(r.place.store, to.store));
  const base = into === NEW ? undefined : bases.find((b) => b.id === into) ?? bases[0];
  const narrower = mine === undefined && base === undefined && to !== undefined && standings(now, places).some((s) => s.row.lines !== undefined && s.row.of === undefined && wider(to.store, s.place.store));
  const entry = mine === undefined ? undefined : to!.store.own(mine.row.entryId);
  const old = entry === undefined ? [] : itemsOf(entry.data, 'tracks').filter((i) => !isVoiceItem(i) && str(i, 'id') !== mine?.row.mix);

  const rows = tracks.map((tr) => {
    const state = finishedState(index, tr.id), ready = state.kind === 'finished' || state.kind === 'changed', line = lineOf(now, places, tr.id);
    const said = singersOf(index, tr.id).filter((v) => v !== undefined && index.voices.get(v)?.doc.consent?.yes === false).map((v) => singerName(index, v));
    return { track: tr, state, ready, line, barred: to?.everyone === true ? said : [] };
  });
  const ticked = rows.filter((r) => r.ready && r.barred.length === 0 && (chosen === null ? r.line === null : chosen.has(r.track.id)));
  const asked = to?.everyone !== true ? [] : notAgreed(index, [...ticked.map((r) => r.track.id), ...(withMix ? tracks.map((x) => x.id) : [])]);
  const nobody = asked.includes(undefined) ? [...ticked, ...(withMix ? rows : [])].filter((r) => singersOf(index, r.track.id).includes(undefined)) : [];
  /* Who was asked already, to change or take back an answer. */
  const known = [...new Set(tracks.flatMap((x) => singersOf(index, x.id)))].filter((v): v is string => v !== undefined && !asked.includes(v) && index.voices.get(v)?.doc.consent !== undefined);
  const day = (iso: string): string => fmtDate(new Date(iso), { dateStyle: 'medium' }, t.lang);

  const toggle = (id: string) => setChosen(() => { const next = new Set(ticked.map((r) => r.track.id)); if (next.has(id)) next.delete(id); else next.add(id); return next; });

  const go = async (report: (n: number, total: number) => void) => {
    if (to === undefined) return;
    setError(null);
    const replaced = ticked.filter((r) => r.line !== null && r.line.at.place === to);
    if (replaced.length > 0 && !(await ask({
      title: t('cantoriumOut.replace.title', { count: replaced.length, name: rowName(t, index, replaced[0]!.track.id) }), list: replaced.map((r) => t('cantoriumOut.replace.line', { name: rowName(t, index, r.track.id), day: day(str(r.line!.item, 'date')) })),
      confirm: t('cantoriumOut.replace.yes')
    }))) return;
    /* What sounds in the mix: my tracks, and the voices of the base in it. */
    const sounds = new Set(mixer === undefined ? [] : mixer.order().filter((m) => m.chain.mute !== true).map((m) => m.track)), heard = tracks.filter((x) => sounds.has(x.id)).map((x) => x.id);
    const guests = (mixer?.guests ?? []).filter((g) => sounds.has(g.track.id) && mixer!.states[g.track.id] === 'raw' && g.now.file !== null).map((g) => ({ file: g.now.file!, name: g.track.doc.name, ...(g.now.state === 'here' ? {} : { old: true }) }));
    const mix = !withMix || mixer === undefined ? undefined : await mixer.client.mix(mixer.bus, mixer.order(), { target: mixer.bus.target });
    const r = await publishVoices(studio.store, to, places, wider, {
      session: session.id, tracks: ticked.map((x) => x.track.id), title, unnamed: t('cantoriumOut.voice'),
      voiceName: (d) => (d.part === undefined ? undefined : names.get(`${d.part.partId}/${d.part.voice}`)) ?? d.name,
      ...(base === undefined ? {} : { base: { place: base.place, recording: base.id } }), onProgress: report,
      ...(mix === undefined ? {} : { mix: { channels: [mix.left, mix.right], sr: mix.sr, label: t('cantoriumOut.mix.label'), tracks: heard, voices: guests } }),
      ...(dropOld ? { dropOld: old.map((i) => str(i, 'id')) } : {})
    });
    setDone({ library: to.store.libraryId, entry: r.entryId, recording: r.recording });
  };

  const back = async (id: string, name: string, where: string) => {
    if (!(await ask({ title: t('cantoriumOut.out.title', { name }), body: t('cantoriumOut.out.body', { library: where }), confirm: t('cantoriumOut.out.yes'), danger: true }))) return;
    try { await takeOut(studio.store, session.id, places, id); toast(t('cantoriumOut.out.done')); } catch (e) { setError(errorWords(e, t)); }
  };

  const moves = ticked.length > 0 && ticked.every((r) => r.line !== null && r.line.at.place !== to), count = ticked.length + (withMix ? 1 : 0);
  const press = t(to?.everyone === true ? 'cantoriumOut.go.everyone' : moves ? 'cantoriumOut.go.move' : 'cantoriumOut.go.area', { library: nameOf(picked) });
  const home = done === null ? undefined : places.find((p) => p.store.own(done.recording) !== undefined);
  return (
    <Modal title={t('cantoriumOut.title')} onClose={onClose}>
      <div className="ct-ex ct-out" data-ct-publish="">
        {(error !== null || failed !== null) && <p className="wk-error" role="alert">{error ?? errorWords(failed, t)}</p>}
        {done !== null ? (
          <div className="ct-ex-done" data-ct-published={done.entry}>
            <p>{t(to?.everyone === true ? 'cantoriumOut.done.everyone' : 'cantoriumOut.done.area', { library: nameOf(done.library) })}</p>
            <p className="wk-actions">
              {home !== undefined && <a className="wk-btn" href={songLink(home.store.libraryId, done.recording)}>{t('cantoriumOut.done.listen')}</a>}
              <a className="wk-btn wk-btn-line" href={viewPath('library', done.library, done.entry)}>{t('cantoriumOut.done.open')}</a>
              <button type="button" className="wk-btn wk-btn-quiet" onClick={onClose}>{t('common.close')}</button>
            </p>
          </div>
        ) : libraries === null ? <Loading shape="lines" lines={4} /> : writable.length === 0 ? (
          <p className="wk-note">{t('cantoriumOut.noLibrary')}</p>
        ) : (
          <>
            <label className="wk-field">
              <span>{t('cantoriumOut.to')}</span>
              <select value={picked} onChange={(e) => { setPicked(e.target.value); setInto(null); }} data-ct-publish-library="">
                {writable.map((l) => <option key={l.libraryId} value={l.libraryId}>{t(l.areaPublic === true ? 'cantoriumOut.toEveryone' : 'cantoriumOut.toArea', { library: l.name })}</option>)}
              </select>
            </label>
            {to === undefined ? <Loading shape="lines" lines={3} /> : (
              <>
                <ul className="ct-out-list" aria-label={t('cantoriumOut.voices')}>
                  {rows.map(({ track, ready, line, barred }) => {
                    const name = rowName(t, index, track.id), at = line?.at.place, where = at === undefined ? '' : nameOf(at.store.libraryId), on = ticked.some((r) => r.track.id === track.id);
                    const fresh = line !== null && track.doc.finished !== undefined && str(line.item, 'date') < track.doc.finished.at.slice(0, 10);
                    return (
                      <li key={track.id} className="ct-out-row" data-ct-out={track.id} data-in={at?.store.libraryId ?? ''}>
                        <label className="wk-check">
                          <input type="checkbox" checked={on} disabled={!ready || barred.length > 0} onChange={() => toggle(track.id)} data-ct-out-pick="" />
                          <span className="ct-out-name">{name}</span>
                        </label>
                        {!ready || finishedState(index, track.id).kind === 'changed' ? <FinishedLine store={studio.store} trackId={track.id} canWrite /> : null}
                        {barred.length > 0 && <p className="ct-out-note" data-ct-out-no="">{t('cantoriumOut.saidNo', { name: barred.join(', ') })}</p>}
                        {line !== null && (
                          <p className="ct-out-note">
                            {t(on && at !== to ? 'cantoriumOut.stands.moves' : fresh ? 'cantoriumOut.stands.older' : 'cantoriumOut.stands.here', { library: where, day: day(str(line.item, 'date')), to: nameOf(picked) })}
                            {at?.writes === true && <> <button type="button" className="wk-link-btn" onClick={() => void back(track.id, name, where)} data-ct-out-back="">{t('cantoriumOut.out.press')}</button></>}
                          </p>
                        )}
                      </li>
                    );
                  })}
                </ul>
                {mixer !== undefined && <Switch on={withMix} onChange={setWithMix} label={t('cantoriumOut.mix.switch')} note={t(`cantoriumMix.publish.targetNote.${mixer.bus.target}`)} attrs={{ 'data-ct-publish-mix': '' }} />}
                {old.length > 0 && <Switch on={dropOld} onChange={setDropOld} label={t('cantoriumOut.old.switch', { count: old.length })} note={t('cantoriumOut.old.note', { list: old.map((i) => str(i, 'label')).join(', ') })} attrs={{ 'data-ct-publish-old': '' }} />}

                {bases.length > 0 ? (
                  <label className="wk-field">
                    <span>{t('cantoriumOut.into')}</span>
                    <select value={base?.id ?? NEW} onChange={(e) => setInto(e.target.value)} data-ct-publish-into="">
                      {bases.map((b) => <option key={b.id} value={b.id}>{b.place === to ? b.title : t('cantoriumOut.intoWider', { title: b.title, library: nameOf(b.place.store.libraryId) })}</option>)}
                      <option value={NEW}>{t('cantoriumOut.intoNew')}</option>
                    </select>
                  </label>
                ) : (
                  <>
                    {mine !== undefined && <p className="ct-out-note">{t('cantoriumOut.intoOwn', { title: str(entry?.data ?? {}, 'title') || now.title })}</p>}
                    {narrower && <p className="ct-out-note">{t('cantoriumOut.opens', { library: nameOf(picked) })}</p>}
                  </>
                )}
                {mine === undefined && base === undefined && !narrower && (
                  <label className="wk-field"><span>{t('cantoriumOut.recordingTitle')}</span><input value={title} onChange={(e) => setTitle(e.target.value)} /></label>
                )}

                {nobody.map((r) => <NameSinger key={r.track.id} store={studio.store} track={r.track} name={rowName(t, index, r.track.id)} />)}
                {asked.flatMap((v) => (v === undefined ? [] : [<ConsentCard key={v} studio={studio} places={places} voice={v} />]))}
                {to.everyone && known.length > 0 && (
                  <details className="wk-fold" data-ct-singers="">
                    <summary>{t('cantoriumOut.consent.who', { names: known.map((v) => singerName(index, v)).join(', ') })}</summary>
                    {known.map((v) => <ConsentCard key={v} studio={studio} places={places} voice={v} />)}
                  </details>
                )}
                <p className="wk-actions">
                  <WorkButton label={press} counts={count * 3 + 1} disabled={count === 0 || asked.length > 0} run={go} onError={(e) => setError(errorWords(e, t))} attrs={{ 'data-ct-publish-go': '' }} />
                </p>
              </>
            )}
          </>
        )}
      </div>
    </Modal>
  );
}
