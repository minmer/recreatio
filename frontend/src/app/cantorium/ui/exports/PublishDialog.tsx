/**
 * 2026-12-25 — PUBLISH THE MIX TO THE LIBRARY (documentation/CANTORIUM.md "Links between the parts", order §7.4): the Library of an
 * area I may write in (the studio's own area first), the piece it records (a Library `work` of type `piece` in that Library; the
 * piece of the session's Library score stands first when it is there), the title, the performers (the singers' voice profiles by
 * default), the year, the voicing, the stems yes or no. The mix goes at the bus's target, the stems after fader and pan
 * (`store/publish.ts` `publishToLibrary` seals them as FLAC 24-bit into the chosen Library). Then a link to the new recording.
 */

import { useEffect, useMemo, useState } from 'react';
import { useT } from '../../../core/i18n';
import type { Me } from '../../../core/me';
import { libraryKindOf, loadLibraries, openLibraries, type OpenLibrary } from '../../../library/library';
import { storeOf, type LibraryStore } from '../../../library/libraryStore';
import { viewPath } from '../../../routes';
import { Loading } from '../../../ui/Loading';
import { Modal } from '../../../ui/Modal';
import { Switch } from '../../../ui/Switch';
import { WorkButton } from '../../../ui/WorkButton';
import type { Doc } from '../../store/docs';
import type { SessionDoc, TrackDoc } from '../../store/model';
import { publishToLibrary } from '../../store/publish';
import { studioVoices } from '../../store/sessions';
import type { OpenStudio } from '../../store/studio';
import { errorWords } from '../errors';
import { MIX_RATE } from '../mix/mixAudio';
import type { Mixer } from '../mix/useMixer';
import './exports.css';

interface Piece { readonly id: string; readonly title: string }

const str = (v: unknown): string => (typeof v === 'string' ? v : '');

/** The pieces of a Library (`work` entries of type `piece`), by title. */
function piecesOf(store: LibraryStore): Piece[] {
  return store.ofKind('work').filter((e) => e.data.workType === 'piece')
    .map((e) => ({ id: e.id, title: str(e.data.title).trim() || e.id }))
    .sort((a, b) => a.title.localeCompare(b.title));
}

export default function PublishDialog({ me, studio, session, tracks, mixer, onClose }: {
  me: Me;
  studio: OpenStudio;
  session: Doc<SessionDoc>;
  tracks: readonly Doc<TrackDoc>[];
  mixer: Mixer;
  onClose: () => void;
}) {
  const t = useT();
  const [libraries, setLibraries] = useState<readonly OpenLibrary[] | null>(null);
  const [libraryId, setLibraryId] = useState('');
  const [target, setTarget] = useState<LibraryStore | null>(null);
  const [piece, setPiece] = useState('');
  const [title, setTitle] = useState(session.doc.title);
  const voices = useMemo(() => {
    const byId = new Map(studioVoices(studio.store).map((v) => [v.id, v.doc.name]));
    return [...new Set(tracks.flatMap((tr) => (tr.doc.voice === undefined ? [] : [byId.get(tr.doc.voice) ?? ''])).filter((n) => n.trim() !== ''))];
  }, [studio.store, tracks]);
  const [performers, setPerformers] = useState(voices.join(', '));
  const [year, setYear] = useState(String(new Date().getFullYear()));
  const [voicing, setVoicing] = useState('');
  const [withStems, setWithStems] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ readonly libraryId: string; readonly entryId: string } | null>(null);

  useEffect(() => {
    let on = true;
    void (async () => {
      try {
        const listed = await loadLibraries();
        const rows = listed.libraries.filter((r) => libraryKindOf(r) === 'books' && r.writes);
        const opened = await openLibraries(me.ring, rows);
        const area = studio.library.areaId.toLowerCase();
        const sorted = [...opened].sort((a, b) => Number(b.areaId.toLowerCase() === area) - Number(a.areaId.toLowerCase() === area) || a.name.localeCompare(b.name));
        if (!on) return;
        setLibraries(sorted);
        const scoreLib = session.doc.score?.library?.libraryId;
        setLibraryId((sorted.find((l) => l.libraryId === scoreLib) ?? sorted[0])?.libraryId ?? '');
      } catch (e) {
        if (on) { setLibraries([]); setError(errorWords(e, t)); }
      }
    })();
    return () => { on = false; };
  }, [me.ring, studio.library.areaId, session.doc.score?.library?.libraryId, t]);

  useEffect(() => {
    const lib = libraries?.find((l) => l.libraryId === libraryId);
    if (lib === undefined) { setTarget(null); return undefined; }
    let on = true;
    setTarget(null);
    const store = storeOf(me.ring, lib);
    void store.sync().then(() => { if (on) setTarget(store); }, (e: unknown) => { if (on) setError(errorWords(e, t)); });
    return () => { on = false; };
  }, [libraries, libraryId, me.ring, t]);

  const pieces = useMemo(() => (target === null ? [] : piecesOf(target)), [target]);
  /* The piece of the session's Library score, when this Library reads it: chosen first; "No piece" stays a choice. */
  const scorePiece = useMemo(() => {
    const id = session.doc.score?.library?.entryId;
    const e = id === undefined || target === null ? undefined : target.get(id);
    if (e === undefined) return null;
    const pid = e.data.workType === 'piece' ? e.id : str(e.data.piece);
    return pid === '' ? null : pieces.find((p) => p.id === pid) ?? null;
  }, [session.doc.score?.library?.entryId, target, pieces]);
  useEffect(() => { setPiece(scorePiece?.id ?? ''); }, [scorePiece]);

  const publish = async (report: (done: number, total: number) => void) => {
    if (target === null) return;
    setError(null);
    const total = 2 + (withStems ? tracks.length : 0);
    report(0, total);
    const r = await mixer.client.mix(mixer.bus, mixer.order(), { target: mixer.bus.target });
    report(1, total);
    const chains = new Map(mixer.order().map((m) => [m.track, m.chain]));
    const stems: { track: string; audio: { channels: Float32Array[]; sr: number } }[] = [];
    if (withStems) {
      for (const tr of tracks) {
        const chain = chains.get(tr.id);
        if (chain !== undefined) {
          const ch = await mixer.client.stem(tr.id, { ...chain, mute: false, solo: false }).catch(() => []);
          if (ch.length > 0) stems.push({ track: tr.id, audio: { channels: ch, sr: MIX_RATE } });
        }
        report(1 + stems.length, total);
      }
    }
    const names = performers.split(/[,;\n]/).map((s) => s.trim()).filter((s) => s !== '');
    const entryId = await publishToLibrary(studio.store, target, {
      session: session.id, title: title.trim() || session.doc.title, mix: { channels: [r.left, r.right], sr: r.sr },
      stems, wholeLabel: t('cantoriumMix.publish.whole'),
      piece: piece === '' ? null : piece, ...(names.length === 0 ? {} : { performers: names }),
      ...(year.trim() === '' ? {} : { year: year.trim() }), ...(voicing.trim() === '' ? {} : { voicing: voicing.trim() }),
      onProgress: (d, n) => report(Math.min(total, 1 + Math.round(((total - 1) * d) / Math.max(1, n))), total)
    });
    setDone({ libraryId: target.libraryId, entryId });
  };

  return (
    <Modal title={t('cantoriumMix.publish.title')} onClose={onClose}>
      <div className="ct-ex" data-ct-publish="">
        {error !== null && <p className="wk-error" role="alert">{error}</p>}
        {done !== null ? (
          <div className="ct-ex-done" data-ct-published={done.entryId}>
            <p>{t('cantoriumMix.publish.done')}</p>
            <p className="wk-actions">
              <a className="wk-btn" href={viewPath('library', done.libraryId, done.entryId)}>{t('cantoriumMix.publish.open')}</a>
              <button type="button" className="wk-btn wk-btn-quiet" onClick={onClose}>{t('cantoriumMix.publish.close')}</button>
            </p>
          </div>
        ) : libraries === null ? <Loading shape="lines" lines={4} /> : libraries.length === 0 ? (
          <p className="wk-note">{t('cantoriumMix.publish.noLibrary')}</p>
        ) : (
          <>
            <label className="wk-field">
              <span>{t('cantoriumMix.publish.library')}</span>
              <select value={libraryId} onChange={(e) => setLibraryId(e.target.value)} data-ct-publish-library="">
                {libraries.map((l) => <option key={l.libraryId} value={l.libraryId}>{l.name}</option>)}
              </select>
            </label>
            <label className="wk-field">
              <span>{t('cantoriumMix.publish.piece')}</span>
              <select value={piece} onChange={(e) => setPiece(e.target.value)} disabled={target === null}>
                <option value="">{t('cantoriumMix.publish.noPiece')}</option>
                {pieces.map((p) => <option key={p.id} value={p.id}>{p.id === scorePiece?.id ? t('cantoriumMix.publish.scorePiece', { title: p.title }) : p.title}</option>)}
              </select>
            </label>
            <label className="wk-field">
              <span>{t('cantoriumMix.publish.recordingTitle')}</span>
              <input value={title} onChange={(e) => setTitle(e.target.value)} />
            </label>
            <label className="wk-field">
              <span>{t('cantoriumMix.publish.performers')}</span>
              <input value={performers} onChange={(e) => setPerformers(e.target.value)} placeholder={t('cantoriumMix.publish.performersHint')} />
            </label>
            <div className="ct-ex-pair">
              <label className="wk-field">
                <span>{t('cantoriumMix.publish.year')}</span>
                <input value={year} inputMode="numeric" onChange={(e) => setYear(e.target.value)} />
              </label>
              <label className="wk-field">
                <span>{t('cantoriumMix.publish.voicing')}</span>
                <input value={voicing} onChange={(e) => setVoicing(e.target.value)} placeholder={t('cantoriumMix.publish.voicingHint')} />
              </label>
            </div>
            <Switch on={withStems} onChange={setWithStems} label={t('cantoriumMix.publish.stems')} note={t('cantoriumMix.publish.stemsNote', { count: tracks.length })} />
            <p className="ct-mx-quiet">{t(`cantoriumMix.publish.targetNote.${mixer.bus.target}`)}</p>
            <p className="wk-actions">
              <WorkButton
                label={t('cantoriumMix.publish.go')} counts={2 + (withStems ? tracks.length : 0)} disabled={target === null}
                run={publish} onError={(e) => setError(errorWords(e, t))} attrs={{ 'data-ct-publish-go': '' }}
              />
            </p>
          </>
        )}
      </div>
    </Modal>
  );
}
