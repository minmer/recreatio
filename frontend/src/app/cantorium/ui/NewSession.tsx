/**
 * 2026-12-25 — A NEW SESSION (documentation/CANTORIUM.md "Data model", order §7 "Studio · Sessions"): title, work and number (the
 * studio home groups by them), score or free singing. A score comes from a MusicXML file (.musicxml / .mxl / .xml, read by
 * `music/score/mxl.ts`) or from a `score` work of the Library (its current file preselected; `libraryScores.ts`): sheet
 * music of the base stays there and is only named, everything else becomes a sealed copy of the session (`store/score.ts`). The
 * tracks start one per voice with a role from the voice's name (`sessionDraft.ts`), every one editable; doubles, vocal percussion and
 * harmonies are added by hand. The mix starts with the defaults per role (`dsp/mix/chain.ts` `defaultChain` / `defaultBus`).
 *
 * Made in this order: the session with its tracks and mix in one write → the doubles' guides → the score. When the score
 * fails the session is removed again (a session that says "score" without a file would be a half thing). A double's guide starts
 * at tightness 0.6 with endings and consonants aligned (the editor changes it).
 */

import { useEffect, useMemo, useState } from 'react';
import { useT } from '../../core/i18n';
import type { Me } from '../../core/me';
import { readScoreFile } from '../../music/score/mxl';
import type { Score } from '../../music/score/score';
import { MenuButton } from '../../ui/Menu';
import { Loading } from '../../ui/Loading';
import { Modal } from '../../ui/Modal';
import { Segment } from '../../ui/Segment';
import { WorkButton } from '../../ui/WorkButton';
import { Icon } from '../../ui/icons';
import type { TrackRole } from '../dsp/types';
import { DEFAULT_SETTINGS } from '../store/model';
import { attachScore } from '../store/score';
import { createSession, deleteSession, updateTrack } from '../store/sessions';
import type { OpenStudio } from '../store/studio';
import { errorWords } from './errors';
import { chooseScore, libraryScoreFiles, scoreFileOf, type ScoreFileChoice } from './libraryScores';
import { draftKey, isScoreName, orderedTracks, titleFrom, tracksFromScore, type DraftTrack } from './sessionDraft';
import { DEFAULT_FREE, METERS, withFreeMeter, type FreeMeter } from './session/sessionScore';
import { ROLES, slotColor, voiceClass, voiceSlot } from './voices';

type Mode = 'score' | 'free';
type From = 'file' | 'library';

interface Chosen {
  readonly file: File;
  readonly score: Score;
  readonly library?: ScoreFileChoice;
}

type LibraryList = { readonly state: 'idle' } | { readonly state: 'loading' } | { readonly state: 'ready'; readonly list: readonly ScoreFileChoice[] } | { readonly state: 'failed'; readonly error: unknown };

const GUIDE = { tightness: 0.6, endings: true, consonants: true } as const;

const choiceKey = (c: ScoreFileChoice): string => `${c.libraryId}~${c.entryId}~${c.itemId}`;

export function NewSession({ me, studio, onClose, onMade, preset }: {
  me: Me;
  studio: OpenStudio;
  onClose: () => void;
  onMade: (sessionId: string) => void;
  /** A Library score chosen before the dialog opens (`?nuty=`). */
  preset?: ScoreFileChoice;
}) {
  const t = useT();
  const [title, setTitle] = useState('');
  const [work, setWork] = useState('');
  const [number, setNumber] = useState('');
  const [mode, setMode] = useState<Mode>('score');
  const [from, setFrom] = useState<From>(preset === undefined ? 'file' : 'library');
  const [free, setFree] = useState<FreeMeter>(DEFAULT_FREE);
  const [chosen, setChosen] = useState<Chosen | null>(null);
  const [reading, setReading] = useState(false);
  const [readFailed, setReadFailed] = useState<string | null>(null);
  const [library, setLibrary] = useState<LibraryList>({ state: 'idle' });
  const [drafts, setDrafts] = useState<readonly DraftTrack[]>([]);
  const [failed, setFailed] = useState<string | null>(null);

  const freeTracks = (): DraftTrack[] => [{ key: draftKey(), name: t('cantorium.newSession.nameLead'), role: 'lead' }];

  const take = (file: File, score: Score, choice?: ScoreFileChoice) => {
    setChosen({ file, score, ...(choice === undefined ? {} : { library: choice }) });
    setDrafts(tracksFromScore(score));
    setTitle((now) => (now.trim() === '' ? titleFrom(score, choice?.title ?? file.name) : now));
  };

  const read = async (load: () => Promise<File>, choice?: ScoreFileChoice) => {
    setReading(true);
    setReadFailed(null);
    try {
      const file = await load();
      const score = await readScoreFile(new Uint8Array(await file.arrayBuffer()), file.name);
      take(file, score, choice);
    } catch (e) {
      setChosen(null);
      setDrafts([]);
      setReadFailed(errorWords(e, t));
    } finally {
      setReading(false);
    }
  };

  /* The Library's score works of this studio's area (then of every area I read), loaded when that source is chosen. */
  useEffect(() => {
    if (mode !== 'score' || from !== 'library' || library.state !== 'idle') return;
    setLibrary({ state: 'loading' });
    (async () => {
      const own = await libraryScoreFiles(me.ring, studio.library.areaId);
      return own.length > 0 ? own : libraryScoreFiles(me.ring);
    })().then(
      (list) => setLibrary({ state: 'ready', list: preset === undefined || list.some((c) => choiceKey(c) === choiceKey(preset)) ? list : [preset, ...list] }),
      (error: unknown) => setLibrary({ state: 'failed', error })
    );
  }, [mode, from, library.state, me.ring, studio.library.areaId, preset]);

  useEffect(() => {
    if (preset !== undefined) void read(() => scoreFileOf(me.ring, preset), preset);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pickMode = (next: Mode) => {
    setMode(next);
    setFailed(null);
    if (next === 'free') setDrafts((now) => (chosen === null && now.length > 0 ? now : freeTracks()));
    else setDrafts(chosen === null ? [] : tracksFromScore(chosen.score));
  };

  const patch = (key: string, change: Partial<DraftTrack>) => setDrafts((now) => now.map((d) => (d.key === key ? { ...d, ...change } as DraftTrack : d)));
  const remove = (key: string) => setDrafts((now) => now.filter((d) => d.key !== key).map((d) => (d.doubleOf === key ? withoutDouble(d) : d)));
  const add = (track: Omit<DraftTrack, 'key'>) => setDrafts((now) => [...now, { key: draftKey(), ...track }]);
  const harmonies = drafts.filter((d) => d.role === 'harmony').length;

  const addItems = [
    ...drafts.filter((d) => d.role !== 'double' && d.role !== 'vp').map((d) => ({
      label: t('cantorium.newSession.addDouble', { name: d.name }), icon: 'layers' as const,
      onSelect: () => add({ name: t('cantorium.newSession.nameDouble', { name: d.name }), role: 'double', doubleOf: d.key, ...(d.part === undefined ? {} : { part: d.part }) })
    })),
    { label: t('cantorium.newSession.addVp'), icon: 'radio' as const, onSelect: () => add({ name: t('cantorium.newSession.nameVp'), role: 'vp' }) },
    { label: t('cantorium.newSession.addHarmony'), icon: 'music' as const, onSelect: () => add({ name: t('cantorium.newSession.nameHarmony', { n: harmonies + 1 }), role: 'harmony' }) },
    { label: t('cantorium.newSession.addLead'), icon: 'mic' as const, onSelect: () => add({ name: t('cantorium.newSession.nameLead'), role: 'lead' }) }
  ];

  const problem = useMemo((): string | null => {
    if (title.trim() === '') return t('cantorium.newSession.needTitle');
    if (mode === 'score' && chosen === null) return t('cantorium.newSession.needScore');
    if (drafts.length === 0) return t('cantorium.newSession.needTrack');
    if (drafts.some((d) => d.name.trim() === '')) return t('cantorium.newSession.needNames');
    return null;
  }, [title, mode, chosen, drafts, t]);

  const create = async () => {
    setFailed(null);
    const store = studio.store;
    let made: string | null = null;
    try {
      const { defaultChain, defaultBus } = await import('../dsp/mix/chain');
      const ordered = orderedTracks(drafts);
      const result = await createSession(store, {
        title: title.trim(), work, number, mode,
        ...(mode === 'free' ? { settings: withFreeMeter(DEFAULT_SETTINGS, free) } : {}),
        tracks: ordered.map(({ track }, i) => ({
          name: track.name.trim(), role: track.role, color: slotColor(i), ...(mode === 'score' && track.part !== undefined ? { part: track.part } : {})
        })),
        mix: (tracks) => ({ tracks: Object.fromEntries(tracks.map((x) => [x.id, defaultChain(x.role)])), bus: defaultBus() })
      });
      made = result.id;
      for (const [i, o] of ordered.entries()) {
        const id = result.tracks[i];
        const guide = o.guide === null ? undefined : result.tracks[o.guide];
        if (id !== undefined && guide !== undefined) await updateTrack(store, id, { guide: { track: guide, ...GUIDE } });
      }
      if (mode === 'score' && chosen !== null) {
        await (chosen.library === undefined ? attachScore(store, result.id, chosen.file, { from: 'import' }) : chooseScore(studio, result.id, chosen.file, chosen.library));
      }
      onMade(result.id);
    } catch (e) {
      if (made !== null) await deleteSession(store, made).catch(() => undefined);
      setFailed(errorWords(e, t));
      throw e;
    }
  };

  const libraryPart = () => {
    if (library.state === 'idle' || library.state === 'loading') return <Loading shape="list" rows={2} label={t('cantorium.newSession.libraryLoading')} />;
    if (library.state === 'failed') return <p className="wk-error" role="alert">{errorWords(library.error, t)}</p>;
    if (library.list.length === 0) return <p className="wk-note">{t('cantorium.newSession.libraryNone')}</p>;
    const now = chosen?.library === undefined ? '' : choiceKey(chosen.library);
    return (
      <label className="wk-field">
        <span>{t('cantorium.newSession.libraryPick')}</span>
        <select
          value={now} data-ct="library-score"
          onChange={(e) => {
            const c = library.list.find((x) => choiceKey(x) === e.target.value);
            if (c !== undefined) void read(() => scoreFileOf(me.ring, c), c);
          }}
        >
          <option value="" disabled>{t('common.choose')}</option>
          {library.list.map((c) => (
            <option key={choiceKey(c)} value={choiceKey(c)}>
              {t(c.current ? 'cantorium.newSession.libraryOptionCurrent' : 'cantorium.newSession.libraryOption', { title: c.title, label: c.label || c.fileName, library: c.libraryName })}
            </option>
          ))}
        </select>
        <span className="wk-note">{t('cantorium.newSession.libraryNote')}</span>
      </label>
    );
  };

  return (
    <Modal title={t('cantorium.newSession.title')} onClose={onClose} wide>
      <form className="wk-form ct-new-session" data-ct="new-session-dialog" onSubmit={(e) => e.preventDefault()}>
        <div className="ct-form-row">
          <label className="wk-field ct-grow">
            <span>{t('cantorium.newSession.sessionTitle')}</span>
            <input value={title} onChange={(e) => setTitle(e.target.value)} data-ct="session-title" />
          </label>
        </div>
        <div className="ct-form-row">
          <label className="wk-field ct-grow">
            <span>{t('cantorium.newSession.work')}</span>
            <input value={work} onChange={(e) => setWork(e.target.value)} placeholder={t('cantorium.newSession.workExample')} />
          </label>
          <label className="wk-field ct-narrow">
            <span>{t('cantorium.newSession.number')}</span>
            <input value={number} onChange={(e) => setNumber(e.target.value)} placeholder={t('cantorium.newSession.numberExample')} />
          </label>
        </div>
        <p className="wk-note">{t('cantorium.newSession.groupNote')}</p>

        <Segment<Mode>
          now={mode} busy={reading} onPick={pickMode}
          options={[{ value: 'score', label: t('cantorium.newSession.modeScore') }, { value: 'free', label: t('cantorium.newSession.modeFree') }]}
        />

        {mode === 'score' && (
          <section className="ct-score-source">
            <Segment<From>
              now={from} busy={reading} onPick={setFrom}
              options={[{ value: 'file', label: t('cantorium.newSession.fromFile') }, { value: 'library', label: t('cantorium.newSession.fromLibrary') }]}
            />
            {from === 'file' && (
              <label className="wk-field">
                <span>{t('cantorium.newSession.pickFile')}</span>
                <input
                  type="file" accept=".musicxml,.mxl,.xml,application/vnd.recordare.musicxml+xml,application/vnd.recordare.musicxml" data-ct="score-file"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file === undefined) return;
                    if (!isScoreName(file.name)) { setReadFailed(t('cantoriumStore.scoreErrors.notMusicXml')); return; }
                    void read(async () => file);
                  }}
                />
              </label>
            )}
            {from === 'library' && libraryPart()}
            {reading && <Loading shape="list" rows={3} label={t('cantorium.newSession.reading')} />}
            {readFailed !== null && <p className="wk-error" role="alert">{readFailed}</p>}
            {chosen !== null && !reading && (
              <p className="wk-note" data-ct="score-read">
                <Icon name="music" /> {t('cantorium.newSession.scoreRead', { name: chosen.score.title || chosen.file.name, count: tracksFromScore(chosen.score).length })}
              </p>
            )}
          </section>
        )}

        {mode === 'free' && (
          <div className="ct-form-row">
            <label className="wk-field ct-narrow">
              <span>{t('cantorium.newSession.tempo')}</span>
              <input type="number" min={30} max={300} step={1} value={free.bpm} onChange={(e) => setFree({ ...free, bpm: Math.max(30, Math.min(300, Number(e.target.value) || DEFAULT_FREE.bpm)) })} />
            </label>
            <label className="wk-field ct-narrow">
              <span>{t('cantorium.newSession.meter')}</span>
              <select value={`${free.beats}/${free.beatType}`} onChange={(e) => { const [b, bt] = e.target.value.split('/').map(Number); setFree({ ...free, beats: b ?? 4, beatType: bt ?? 4 }); }}>
                {METERS.map(([b, bt]) => <option key={`${b}/${bt}`} value={`${b}/${bt}`}>{`${b}/${bt}`}</option>)}
              </select>
            </label>
          </div>
        )}

        {(mode === 'free' || chosen !== null) && (
          <section className="ct-draft-tracks" aria-label={t('cantorium.newSession.tracks')}>
            <div className="ct-headrow">
              <h3 className="wk-h3">{t('cantorium.newSession.tracks')}</h3>
              <MenuButton label={t('cantorium.newSession.addTrack')} icon="plus" text={t('cantorium.newSession.addTrack')} items={addItems} />
            </div>
            <p className="wk-note">{t(mode === 'score' ? 'cantorium.newSession.tracksLede' : 'cantorium.newSession.tracksLedeFree')}</p>
            <ol className="ct-draft-list" data-ct="draft-tracks">
              {drafts.map((d, i) => (
                <li key={d.key} className={`ct-draft ${voiceClass(voiceSlot({ color: slotColor(i) }, i))}`} data-ct="draft-track">
                  <span className="ct-swatch" aria-hidden="true" />
                  <input className="ct-draft-name" value={d.name} aria-label={t('cantorium.newSession.trackName')} onChange={(e) => patch(d.key, { name: e.target.value })} />
                  <select value={d.role} aria-label={t('cantorium.newSession.role')} onChange={(e) => patch(d.key, roleChange(d, e.target.value as TrackRole, drafts))}>
                    {ROLES.map((r) => <option key={r} value={r}>{t(`cantorium.roles.${r}`)}</option>)}
                  </select>
                  {d.role === 'double' ? (
                    <select value={d.doubleOf ?? ''} aria-label={t('cantorium.newSession.doubles')} onChange={(e) => patch(d.key, { doubleOf: e.target.value === '' ? undefined : e.target.value })}>
                      <option value="">{t('cantorium.newSession.doublesNone')}</option>
                      {drafts.filter((x) => x.key !== d.key && x.role !== 'double').map((x) => <option key={x.key} value={x.key}>{t('cantorium.newSession.doublesOf', { name: x.name })}</option>)}
                    </select>
                  ) : (
                    <span className="ct-quiet ct-draft-voice">{mode === 'score' && d.part !== undefined ? t('cantorium.newSession.scoreVoice') : t('cantorium.newSession.noVoice')}</span>
                  )}
                  <button type="button" className="wk-icon-btn" aria-label={t('cantorium.newSession.removeTrack', { name: d.name })} title={t('cantorium.newSession.removeTrack', { name: d.name })} onClick={() => remove(d.key)}>
                    <Icon name="trash" />
                  </button>
                </li>
              ))}
            </ol>
          </section>
        )}

        {failed !== null && <p className="wk-error" role="alert">{failed}</p>}
        {problem !== null && !reading && <p className="wk-note" data-ct="new-session-problem">{problem}</p>}
        <div className="wk-actions">
          <button type="button" className="wk-btn wk-btn-quiet" onClick={onClose}>{t('common.cancel')}</button>
          <WorkButton label={t('cantorium.newSession.create')} icon="check" run={create} disabled={problem !== null || reading} attrs={{ 'data-ct': 'create-session' }} />
        </div>
      </form>
    </Modal>
  );
}

function withoutDouble(d: DraftTrack): DraftTrack {
  const { doubleOf: _gone, ...rest } = d;
  return rest;
}

/** A role change; a new double doubles the first track that is not one. */
function roleChange(d: DraftTrack, role: TrackRole, all: readonly DraftTrack[]): Partial<DraftTrack> {
  if (role !== 'double') return { ...withoutDouble(d), role };
  const first = all.find((x) => x.key !== d.key && x.role !== 'double');
  return { role, ...(first === undefined ? {} : { doubleOf: first.key }) };
}
