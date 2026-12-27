/**
 * 2026-12-25 — THE SESSION SCREEN (documentation/CANTORIUM.md "Where it lives", order §7): one frame for the modes of a
 * session — Nagrywanie (`record/RecordMode.tsx`), Reżyserka (`regie/RegieMode.tsx`, with its own player), Edycja (`edit/EditMode.tsx`) and Miks (`mix/MixMode.tsx`), each loaded lazily —
 * with the session's head (title, work · number, the score's file and version), a word when the Library holds a newer version of the
 * score, or the session's copy too (`libraryScores.ts` `scoreNews`, each with its choice), the tabs (the M4 marker),
 * the settings, and the transport bar every mode shares (`transport.ts`). On a phone the editor says calmly that it needs a
 * computer; recording rough takes, playing and mixing stay.
 */

import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { useT } from '../../../core/i18n';
import type { Me } from '../../../core/me';
import { ask, toast } from '../../../ui/dialogs';
import { Icon } from '../../../ui/icons';
import { Loading } from '../../../ui/Loading';
import { PageHeader } from '../../../ui/PageHeader';
import { Marker } from '../../../ui/useMarker';
import { detectCaps } from '../../engine/caps';
import type { SessionDoc } from '../../store/model';
import { studioIndex } from '../../store/docs';
import { sessionTracks, updateSession } from '../../store/sessions';
import type { OpenStudio } from '../../store/studio';
import { errorWords } from '../errors';
import { chooseScore, scoreFileOf, scoreNews, type ScoreFileChoice, type ScoreNews } from '../libraryScores';
import { useStudioIndex, type ModeProps } from '../modeProps';
import { useUndecided } from '../record/undecided';
import { MODES, modeOf, sessionPath, studioPath, type SessionMode } from '../paths';
import { BaseContext, useBaseVoices } from './baseVoices';
import { PassOnContext } from './passOn';
import { SessionSettingsDialog } from './SessionSettings';
import { scoreSeconds, timelineOf, useSessionScore } from './sessionScore';
import { TransportBar } from './TransportBar';
import { transportOf, useTransport } from './transport';

const RecordMode = lazy(() => import('../record/RecordMode').then((m) => ({ default: m.RecordMode })));
const RegieMode = lazy(() => import('../regie/RegieMode').then((m) => ({ default: m.RegieMode })));
const EditMode = lazy(() => import('../edit/EditMode').then((m) => ({ default: m.EditMode })));
const PublishDialog = lazy(() => import('../exports/PublishDialog'));
const MixMode = lazy(() => import('../mix/MixMode').then((m) => ({ default: m.MixMode })));

export function SessionScreen({ me, studio, sessionId, modeWord, trail, canWrite }: {
  me: Me;
  studio: OpenStudio;
  sessionId: string;
  modeWord: string | undefined;
  trail: readonly string[];
  canWrite: boolean;
}) {
  const t = useT();
  const index = useStudioIndex(studio.store);
  const session = index.sessions.get(sessionId)?.doc ?? null;
  /* Without a mode in the address: the control room once something was sung, else recording. */
  const sung = sessionTracks(studio.store, sessionId).some((x) => x.doc.takes.length > 0);
  const mode = modeWord === undefined && sung ? 'regie' : modeOf(modeWord);
  const load = useSessionScore(studio.store, session);
  const score = load.state === 'ready' ? load.score : null;
  const timeline = useMemo(() => (session === null ? null : timelineOf(session, score)), [session, score]);
  const tr = transportOf(sessionId);
  const ts = useTransport(tr);
  const [settings, setSettings] = useState(false);
  const [passed, setPassed] = useState<string | null>(null);
  const phone = useMemo(() => detectCaps().phone, []);
  const base = useBaseVoices(me, studio, sessionId, session);

  useEffect(() => {
    if (session === null || timeline === null) return;
    tr.setEnd(session.mode === 'free' || score === null ? Number.POSITIVE_INFINITY : scoreSeconds(timeline));
  }, [tr, session, timeline, score]);
  const clickOn = session?.settings.click.on ?? true;
  useEffect(() => { tr.setMetronome(clickOn); }, [tr, clickOn]);
  /* Leaving the session screen stops what plays. */
  useEffect(() => () => tr.stop(), [tr]);

  if (session === null || timeline === null) {
    return <p className="wk-empty">{t('cantorium.session.missing')} <a href={studioPath(studio.library.libraryId)}>{t('cantorium.session.toStudio')}</a></p>;
  }

  const onMetronome = (on: boolean) => {
    tr.setMetronome(on);
    if (canWrite) {
      void updateSession(studio.store, sessionId, { settings: { ...session.settings, click: { ...session.settings.click, on } } })
        .catch((e: unknown) => toast(errorWords(e, t), { kind: 'error' }));
    }
  };

  const props: ModeProps = { me, studio, sessionId, trail, canWrite };
  const fallback = <Loading shape="lab" />;
  const metaParts = [session.work, session.number].filter((x): x is string => x !== undefined && x.trim() !== '');

  return (
    <div className="ct-session" data-ct="session" data-mode={mode}>
      <PageHeader
        title={session.title || t('cantorium.session.untitled')}
        meta={<SessionMeta session={session} work={metaParts.join(' · ')} />}
        actions={(
          <button type="button" className="wk-btn wk-btn-quiet" onClick={() => setSettings(true)} data-ct="settings">
            <Icon name="settings" /> {t('cantorium.session.settings')}
          </button>
        )}
      />
      {session.score?.from === 'library' && <LibraryScoreNews me={me} studio={studio} sessionId={sessionId} session={session} canWrite={canWrite} />}
      {load.state === 'failed' && <p className="wk-error" role="alert">{t('cantorium.session.scoreFailed', { why: errorWords(load.error, t) })}</p>}

      <nav className="wk-tabs mo-bar ct-mode-tabs" aria-label={t('cantorium.session.modesLabel')} data-ct="mode-tabs">
        {MODES.map((m) => (
          <a
            key={m} className={m === mode ? 'wk-tab wk-tab-on' : 'wk-tab'} href={sessionPath(studio.library.libraryId, sessionId, m)}
            aria-current={m === mode ? 'page' : undefined} data-ct={`tab-${m}`}
          >
            {t(`cantorium.session.modes.${m}`)}
          </a>
        ))}
        <Marker on={mode} kind="tabs" />
      </nav>

      {mode !== 'regie' && <TransportBar tr={tr} timeline={timeline} onMetronome={onMetronome} busy={ts.recording} />}

      <div className="ct-mode" data-ct={`mode-${mode}`}>
        <Suspense fallback={fallback}>
          <BaseContext.Provider value={base}><PassOnContext.Provider value={setPassed}><ModeBody mode={mode} props={props} phone={phone} scoreLoading={load.state === 'loading'} /></PassOnContext.Provider></BaseContext.Provider>
          {passed !== null && <PublishDialog me={me} studio={studio} session={index.sessions.get(sessionId)!} tracks={sessionTracks(studio.store, sessionId)} first={passed} onClose={() => setPassed(null)} />}
        </Suspense>
      </div>

      {settings && <SessionSettingsDialog store={studio.store} sessionId={sessionId} session={session} canWrite={canWrite} onClose={() => setSettings(false)} />}
    </div>
  );
}

function ModeBody({ mode, props, phone, scoreLoading }: { mode: SessionMode; props: ModeProps; phone: boolean; scoreLoading: boolean }) {
  const t = useT();
  if (scoreLoading) return <Loading shape="lab" label={t('cantorium.session.scoreLoading')} />;
  if (mode === 'edit' && phone) return <p className="wk-note ct-calm" data-ct="needs-computer">{t('cantorium.session.editNeedsComputer')}</p>;
  if (mode === 'regie') return <RegieMode {...props} />;
  if (mode === 'edit') return <EditMode {...props} />;
  if (mode === 'mix') return <MixMode {...props} />;
  return <RecordMode {...props} />;
}

function SessionMeta({ session, work }: { session: SessionDoc; work: string }) {
  const t = useT();
  const src = session.score;
  const scoreWords = src === undefined
    ? t('cantorium.session.freeMode')
    : src.library?.version !== undefined && src.library.version !== ''
      ? t('cantorium.session.scoreVersion', { name: src.fileName, version: src.library.version })
      : src.fileName;
  return (
    <span className="ct-session-meta">
      {work !== '' && <span>{work}</span>}
      <span className="ct-quiet"><Icon name="music" /> {scoreWords}</span>
    </span>
  );
}

/** WHAT THE LIBRARY SAYS ABOUT THE SHEET MUSIC: a newer version, or that the session's own copy stands in the base too. Nothing changes by itself. */
function LibraryScoreNews({ me, studio, sessionId, session, canWrite }: { me: Me; studio: OpenStudio; sessionId: string; session: SessionDoc; canWrite: boolean }) {
  const t = useT(), waiting = useUndecided().some((u) => u.session === sessionId);
  const [news, setNews] = useState<ScoreNews | null>(null);
  const source = session.score;
  const key = source === undefined ? '' : `${source.sha256}:${source.file.file}:${source.library?.entryId ?? ''}`;

  useEffect(() => {
    if (source === undefined) return undefined;
    let alive = true;
    scoreNews(me.ring, studio, source).then((r) => { if (alive) setNews(r); }, () => { if (alive) setNews(null); });
    return () => { alive = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [me.ring, studio, key]);

  if (news === null || source === undefined || (news.newer === null && news.there === null)) return null;
  const { newer, there } = news, label = newer === null ? '' : newer.label || newer.fileName;
  const take = async (choice: ScoreFileChoice, words: Parameters<typeof ask>[0], done: (kept: number) => string) => {
    if (!(await ask(words))) return;
    try {
      await chooseScore(studio, sessionId, await scoreFileOf(me.ring, choice), choice);
      toast(done([...studioIndex(studio.store).takes.values()].filter((x) => x.doc.session === sessionId && x.doc.score !== undefined).length));
    } catch (e) {
      toast(errorWords(e, t), { kind: 'error' });
    }
  };
  const useNewer = (choice: ScoreFileChoice) => take(choice, {
    title: t('cantorium.session.useNewerTitle'), body: t('cantorium.session.useNewerBody', { label }), confirm: t('cantorium.session.useNewer')
  }, (kept) => (kept === 0 ? t('cantorium.session.usedNewer') : t('cantorium.session.usedNewerKept', { count: kept })));
  const useThere = (choice: ScoreFileChoice) => take(choice, {
    title: t('cantorium.session.useThereTitle'), confirm: t('cantorium.session.useThere'),
    list: [t('cantorium.session.useThereFile', { file: choice.fileName, title: choice.title, library: choice.libraryName }), t('cantorium.session.useThereCopy'), t('cantorium.session.useThereTakes')]
  }, () => t('cantorium.session.usedThere', { library: choice.libraryName }));
  return (
    <>
      {newer !== null && (
        <p className="wk-note ct-warn" role="status" data-ct="score-newer">
          <Icon name="alert" /> {t('cantorium.session.scoreNewer', { label })}
          {canWrite && !waiting && <> <button type="button" className="wk-link-btn" onClick={() => void useNewer(newer)} data-ct="score-use-newer">{t('cantorium.session.useNewer')}</button></>}
          {canWrite && waiting && <> {t('cantorium.session.decideFirst')}</>}
        </p>
      )}
      {newer === null && there !== null && canWrite && (
        <p className="wk-note" data-ct="score-there">
          <Icon name="info" /> {t('cantorium.session.scoreThere', { library: there.libraryName })} <button type="button" className="wk-link-btn" onClick={() => void useThere(there)} data-ct="score-use-there">{t('cantorium.session.useThere')}</button>
        </p>
      )}
    </>
  );
}
