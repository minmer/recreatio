/**
 * 2026-12-25 — EXPORTS OF THE MIX (documentation/CANTORIUM.md "Mix", order §7.3), one window from the "Plik" menu: the mix as a demo
 * (−14 LUFS, −1 dBTP — WAV, MP3, FLAC) or a master (no limiting — WAV, FLAC, MP3), with what the file measured; the stems in a ZIP;
 * every take dry or processed, or all takes of a voice with the chosen version, aligned, to go on in another program; the MIDI of the corrected notes; the deviation report as CSV or on paper. WAV and FLAC are 24-bit,
 * 48 kHz. Each button shows its work (M6) and saves the file when done.
 */

import { lazy, Suspense, useState } from 'react';
import { useT } from '../../../core/i18n';
import { Modal } from '../../../ui/Modal';
import { Segment } from '../../../ui/Segment';
import { WorkButton } from '../../../ui/WorkButton';
import type { Doc } from '../../store/docs';
import type { SessionDoc, TakeDoc, TrackDoc } from '../../store/model';
import type { OpenStudio } from '../../store/studio';
import { exportName } from '../../store/studioJson';
import { reasonText } from '../../dsp/suggest/words';
import { errorWords } from '../errors';
import { targetWords } from '../rowNames';
import { playedTakes } from '../../store/finished';
import { takeInput } from '../mix/mixSources';
import type { Mixer } from '../mix/useMixer';
import { dbtpText, lufsText, timeText } from '../mix/mixWords';
import { saveFile } from './download';
import { midiFile, mixFile, reportTracks, stemsZip, takeFile, voiceZip, type AudioFormat } from './exportJobs';
import { reportCsv, reportRows, REPORT_COLUMNS, type ReportRow } from './report';
import './exports.css';

const ReportPrint = lazy(() => import('./ReportPrint'));

type Lossless = Exclude<AudioFormat, 'mp3'>;
type TrackRef = Doc<TrackDoc>;
type TakeRef = Doc<TakeDoc>;

export default function ExportsPanel({ studio, session, tracks, takes, mixer, onClose }: {
  studio: OpenStudio;
  session: Doc<SessionDoc>;
  tracks: readonly Doc<TrackDoc>[];
  takes: ReadonlyMap<string, Doc<TakeDoc>>;
  mixer: Mixer;
  onClose: () => void;
}) {
  const t = useT();
  const title = session.doc.title;
  const [format, setFormat] = useState<Lossless>('wav');
  const [made, setMade] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<readonly ReportRow[] | null>(null);
  const fail = (e: unknown) => setError(errorWords(e, t));
  const name = (word: string) => `${title} ${word}`;

  const mix = (target: 'demo' | 'master', f: AudioFormat) => async () => {
    setError(null);
    const r = await mixFile(mixer, target, f, name(t(`cantoriumMix.fileName.${target}`)));
    saveFile(r.blob, r.name);
    setMade(t('cantoriumMix.exports.made', { name: r.name, lufs: lufsText(t, r.lufs), tp: dbtpText(t, r.truePeakDb), length: timeText(r.seconds) }));
  };

  const take = (tr: TrackRef, tk: TakeRef, lane: number, processed: boolean) => async () => {
    setError(null);
    const { input } = await takeInput(studio.store, session.doc, tk, { render: mixer.renderer, roomTone: await mixer.roomTone() });
    const word = t(processed ? 'cantoriumMix.fileName.processed' : 'cantoriumMix.fileName.dry');
    const f = await takeFile(mixer, input, processed ? mixer.chainOf(tr) : null, format, name(`${tr.doc.name} ${t('cantoriumMix.fileName.take', { n: lane })} ${word}`));
    saveFile(f.blob, f.name);
    setMade(t('cantoriumMix.exports.madeFile', { name: f.name }));
  };

  const csv = async () => {
    setError(null);
    const rows = reportRows(await reportTracks(studio.store, tracks, takes));
    const text = reportCsv(rows, {
      header: REPORT_COLUMNS.map((c) => t(`cantoriumMix.report.col.${c}`)),
      decision: (d) => t(`cantoriumMix.report.decision.${d}`),
      suggestion: (s) => reasonText(s.reason, t.lang),
      yes: t('cantoriumMix.report.yes'), no: t('cantoriumMix.report.no'), noteNames: t('cantoriumMix.notes.names'), target: (note, written, by) => targetWords(t, note, written, by)
    });
    const fileName = exportName(name(t('cantoriumMix.fileName.report')), 'csv');
    saveFile(new Blob([text], { type: 'text/csv;charset=utf-8' }), fileName);
    setMade(t('cantoriumMix.exports.madeRows', { name: fileName, count: rows.length }));
  };

  return (
    <Modal title={t('cantoriumMix.exports.title')} onClose={onClose} wide>
      <div className="ct-ex" data-ct-ex="">
        {made !== null && <p className="ct-ex-made" role="status" data-ct-ex-made="">{made}</p>}
        {error !== null && <p className="wk-error" role="alert">{error}</p>}

        <section className="ct-ex-part">
          <h3 className="ct-ex-head">{t('cantoriumMix.exports.mix')}</h3>
          <div className="ct-ex-row">
            <span className="ct-ex-what">{t('cantoriumMix.exports.demo')}</span>
            <WorkButton label={t('cantoriumMix.exports.wav')} className="wk-btn wk-btn-line" run={mix('demo', 'wav')} onError={fail} attrs={{ 'data-ct-ex': 'demo-wav' }} />
            <WorkButton label={t('cantoriumMix.exports.mp3')} className="wk-btn wk-btn-line" run={mix('demo', 'mp3')} onError={fail} attrs={{ 'data-ct-ex': 'demo-mp3' }} />
            <WorkButton label={t('cantoriumMix.exports.flac')} className="wk-btn wk-btn-line" run={mix('demo', 'flac')} onError={fail} attrs={{ 'data-ct-ex': 'demo-flac' }} />
          </div>
          <div className="ct-ex-row">
            <span className="ct-ex-what">{t('cantoriumMix.exports.master')}</span>
            <WorkButton label={t('cantoriumMix.exports.wav')} className="wk-btn wk-btn-line" run={mix('master', 'wav')} onError={fail} attrs={{ 'data-ct-ex': 'master-wav' }} />
            <WorkButton label={t('cantoriumMix.exports.flac')} className="wk-btn wk-btn-line" run={mix('master', 'flac')} onError={fail} attrs={{ 'data-ct-ex': 'master-flac' }} />
            <WorkButton label={t('cantoriumMix.exports.mp3')} className="wk-btn wk-btn-line" run={mix('master', 'mp3')} onError={fail} attrs={{ 'data-ct-ex': 'master-mp3' }} />
          </div>
          <p className="ct-mx-quiet">{t('cantoriumMix.exports.mixNote')}</p>
        </section>

        <section className="ct-ex-part">
          <div className="ct-ex-head-row">
            <h3 className="ct-ex-head">{t('cantoriumMix.exports.tracks')}</h3>
            <Segment now={format} busy={false} onPick={setFormat} options={[{ value: 'wav', label: t('cantoriumMix.exports.wav') }, { value: 'flac', label: t('cantoriumMix.exports.flac') }]} />
          </div>
          <div className="ct-ex-row">
            <span className="ct-ex-what">{t('cantoriumMix.exports.stems')}</span>
            <WorkButton
              label={t('cantoriumMix.exports.stemsZip')} className="wk-btn wk-btn-line" counts={tracks.length} onError={fail} attrs={{ 'data-ct-ex': 'stems' }}
              run={async (rep) => {
                setError(null);
                const z = await stemsZip(mixer, tracks, format, name(t('cantoriumMix.fileName.stems')), rep);
                saveFile(z.blob, z.name);
                setMade(t('cantoriumMix.exports.madeFile', { name: z.name }));
              }}
            />
          </div>
          {tracks.map((tr) => {
            const played = new Set(playedTakes(tr.doc).map((s) => s.take));
            return (
              <div key={tr.id} className="ct-ex-track">
                <span className="ct-ex-track-name">{tr.doc.name}</span>
                {tr.doc.takes.length === 0 && <span className="ct-mx-quiet">{t('cantoriumMix.exports.noTakes')}</span>}
                {tr.doc.takes.length > 0 && (
                  <WorkButton
                    label={t('cantoriumMix.exports.voiceZip')} className="wk-btn wk-btn-line" counts={tr.doc.takes.length + 1} onError={fail} attrs={{ 'data-ct-ex': `voice-${tr.id}` }}
                    run={async (rep) => {
                      setError(null);
                      const z = await voiceZip(studio.store, mixer, tr, takes, {
                        name: name(`${tr.doc.name} ${t('cantoriumMix.fileName.takes')}`), take: (n) => `${tr.doc.name} ${t('cantoriumMix.fileName.take', { n })}`, chosen: `${tr.doc.name} ${t('cantoriumMix.fileName.chosen')}`
                      }, rep);
                      saveFile(z.blob, z.name);
                      setMade(t('cantoriumMix.exports.madeFile', { name: z.name }));
                    }}
                  />
                )}
                {tr.doc.takes.map((id, i) => {
                  const tk = takes.get(id);
                  if (tk === undefined) return null;
                  return (
                    <div key={id} className="ct-ex-row is-take">
                      <span className="ct-ex-what">{t(played.has(id) ? 'cantoriumMix.exports.takePlayed' : 'cantoriumMix.exports.take', { n: i + 1 })}</span>
                      <WorkButton label={t('cantoriumMix.exports.dry')} className="wk-btn wk-btn-quiet" run={take(tr, tk, i + 1, false)} onError={fail} attrs={{ 'data-ct-ex': `dry-${id}` }} />
                      <WorkButton label={t('cantoriumMix.exports.processed')} className="wk-btn wk-btn-quiet" run={take(tr, tk, i + 1, true)} onError={fail} attrs={{ 'data-ct-ex': `processed-${id}` }} />
                    </div>
                  );
                })}
              </div>
            );
          })}
          <p className="ct-mx-quiet">{t('cantoriumMix.exports.takesNote')}</p>
          <p className="ct-mx-quiet">{t('cantoriumMix.exports.voiceNote')}</p>
        </section>

        <section className="ct-ex-part">
          <h3 className="ct-ex-head">{t('cantoriumMix.exports.notes')}</h3>
          <div className="ct-ex-row">
            <WorkButton
              label={t('cantoriumMix.exports.midi')} className="wk-btn wk-btn-line" onError={fail} attrs={{ 'data-ct-ex': 'midi' }}
              run={async () => {
                setError(null);
                const f = await midiFile(studio.store, session.doc, tracks, takes, name(t('cantoriumMix.fileName.notes')));
                saveFile(f.blob, f.name);
                setMade(t('cantoriumMix.exports.madeFile', { name: f.name }));
              }}
            />
            <WorkButton label={t('cantoriumMix.exports.csv')} className="wk-btn wk-btn-line" run={csv} onError={fail} attrs={{ 'data-ct-ex': 'csv' }} />
            <WorkButton
              label={t('cantoriumMix.exports.paper')} className="wk-btn wk-btn-line" onError={fail} attrs={{ 'data-ct-ex': 'paper' }}
              run={async () => { setError(null); setReport(reportRows(await reportTracks(studio.store, tracks, takes))); }}
            />
          </div>
          <p className="ct-mx-quiet">{t('cantoriumMix.exports.notesNote')}</p>
        </section>
      </div>
      {report !== null && <Suspense fallback={null}><ReportPrint title={title} rows={report} onClose={() => setReport(null)} /></Suspense>}
    </Modal>
  );
}
