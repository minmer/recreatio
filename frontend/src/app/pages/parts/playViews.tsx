/** Ansicht des Bausteins „Vorbereitete Sitzung": allein spielen (lokal) oder eine Gruppe einladen (Zawody). */

import { useEffect, useMemo, useRef, useState } from 'react';

import { useT } from '../../core/i18n';
import { useMe, useWho } from '../../core/me';
import type { PartContext } from '../part';
import type { PlayConfig } from './play';
import type { Card } from '../../cogita/cardBasics';
import { checkCard } from '../../cogita/cards';
import { AnswerInput, Verdict } from '../../cogita/CardFace';
import { PromptText } from '../../cogita/contest/ContestBits';
import { PointsParts } from '../../cogita/contest/ContestBoard';
import { contestable } from '../../cogita/contest/contestModel';
import { createContest } from '../../cogita/contest/contestApi';
import { creditOf, DEFAULT_RULES, scoreRound, type LiveRules, type Points } from '../../cogita/rules';
import { draftFor } from '../../cogita/SessionForm';
import { areaOf } from '../../cogita/sessionDraft';
import { usePageBase } from '../../cogita/pageBase';
import { planFor } from '../../cogita/RevisionRun';
import { CogitaContext, useAsync } from '../../cogita/ui';
import { Loading } from '../../ui/Loading';
import '../../cogita/play.css';

const shuffled = <T,>(list: readonly T[]): T[] => {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j]!, a[i]!]; }
  return a;
};

interface Done { readonly card: Card; readonly given: unknown; readonly points: Points }

function Alone({ cards, config, rules, onExit }: { cards: readonly Card[]; config: PlayConfig; rules: LiveRules; onExit: () => void }) {
  const t = useT();
  const [at, setAt] = useState(0);
  const [done, setDone] = useState<readonly Done[]>([]);
  const [shown, setShown] = useState<Done | null>(null);
  const [left, setLeft] = useState(config.seconds);
  const started = useRef(Date.now());
  const card = cards[at];

  const answer = (given: unknown) => {
    if (card === undefined || shown !== null) return;
    const outcome = checkCard(card, given);
    const correctness = creditOf(card, given, outcome.correctness);
    const history = done.map((d) => d.points.correct).reverse();
    const points = scoreRound(rules, [{ participant: 'me', at: Date.now(), correctness }], started.current, () => history).get('me');
    if (points === undefined) return;
    setShown({ card, given, points });
  };
  const next = () => {
    if (shown !== null) setDone((d) => [...d, shown]);
    setShown(null);
    setAt((n) => n + 1);
  };

  /* Die Uhr: läuft sie ab, zählt die Frage als nicht beantwortet (falsch). */
  useEffect(() => {
    started.current = Date.now();
    setLeft(config.seconds);
    if (config.seconds <= 0 || card === undefined) return undefined;
    const id = window.setInterval(() => {
      const rest = Math.max(0, config.seconds - Math.floor((Date.now() - started.current) / 1000));
      setLeft(rest);
    }, 250);
    return () => window.clearInterval(id);
  }, [at, config.seconds, card?.key]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (config.seconds > 0 && left === 0 && card !== undefined && shown === null) answer(null);
  }, [left]); // eslint-disable-line react-hooks/exhaustive-deps

  const total = done.reduce((s, d) => s + d.points.total, 0) + (shown?.points.total ?? 0);

  if (card === undefined) {
    const right = done.filter((d) => d.points.correct).length;
    return (
      <div className="cg-play" data-play-result="">
        <p className="cg-play-total">{t('pagePlay.view.total', { points: total })}</p>
        <p>{t('pagePlay.view.rightOf', { right, all: done.length })}</p>
        <div className="wk-actions">
          <button type="button" className="wk-btn" onClick={() => { setAt(0); setDone([]); setShown(null); }} data-play-again="">{t('pagePlay.view.again')}</button>
          <button type="button" className="wk-btn wk-btn-line" onClick={onExit}>{t('pagePlay.view.back')}</button>
        </div>
      </div>
    );
  }
  return (
    <div className="cg-play" data-play-at={at}>
      <div className="cg-play-bar">
        <span>{t('pagePlay.view.of', { n: at + 1, all: cards.length })}</span>
        {config.seconds > 0 && shown === null && <span className={`cg-play-clock${left <= 5 ? ' is-low' : ''}`} data-play-clock="">{t('pagePlay.view.seconds', { count: left })}</span>}
        <span data-play-points="">{t('pagePlay.view.points', { points: total })}</span>
      </div>
      <div className="cg-prompt"><PromptText card={card} /></div>
      {shown === null ? (
        <AnswerInput key={card.key} card={card} onSubmit={answer} />
      ) : (
        <>
          <AnswerInput key={`${card.key}:r`} card={card} reveal={{ outcome: checkCard(card, shown.given), given: shown.given }} onSubmit={() => undefined} autoFocus={false} />
          <Verdict card={card} outcome={checkCard(card, shown.given)} given={shown.given} />
          <p data-play-gain="">{t('pagePlay.view.gain', { points: shown.points.total })}</p>
          <PointsParts points={shown.points} rules={rules} />
          <div className="wk-actions">
            <button type="button" className="wk-btn" onClick={next} data-play-next="">{at + 1 < cards.length ? t('pagePlay.view.next') : t('pagePlay.view.finish')}</button>
          </div>
        </>
      )}
    </div>
  );
}

export function PlayView({ config }: { config: PlayConfig; ctx: PartContext }) {
  const t = useT();
  const { lib, ctx: cg } = usePageBase(config.library);
  const who = useWho();
  const me = useMe(who) ?? null;
  const [mode, setMode] = useState<'choose' | 'alone'>('choose');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [round, setRound] = useState(0);
  const rules = useMemo<LiveRules>(() => ({ ...DEFAULT_RULES, scoring: { ...DEFAULT_RULES.scoring, wrongAnswerPenalty: config.penalty } }), [config.penalty]);
  const found = useAsync(lib == null ? null : async () => {
    const all = config.revision === '' ? (await lib.cards()).cards : ((await planFor(lib, config.revision, null, 'page')).plan?.cards ?? []);
    return all.filter(contestable);
  }, [lib, lib?.revision, config.revision]);
  const prepared = useMemo(() => {
    if (found == null) return [];
    return (config.order === 'shuffled' ? shuffled(found) : found.slice()).slice(0, config.count);
  }, [found, config.order, config.count, round]); // eslint-disable-line react-hooks/exhaustive-deps

  if (lib == null || cg === null) return <>{config.title !== '' && <h2 className="wk-card-title">{config.title}</h2>}{lib === undefined ? <Loading /> : <p className="wk-card-muted">{t('moduleDataCogita.v.closed')}</p>}</>;
  if (found === undefined || found === null) return <><h2 className="wk-card-title">{config.title}</h2><Loading /></>;

  const invite = async () => {
    if (me === null || prepared.length === 0 || busy) return;
    setBusy(true);
    setNote(null);
    try {
      const session = await createContest(lib, me, {
        areaId: areaOf(draftFor(lib, { kind: 'contest' })), title: config.title || t('pagePlay.view.defaultTitle'), mode: 'live', rules, theme: 'studio',
        viewKey: '', towers: [], cards: prepared.map((c) => c.key), order: config.order === 'shuffled' ? 'random' : 'tower',
        raceSeconds: 600
      });
      window.location.hash = cg.href('zawody', session.sessionId);
    } catch (e) {
      setNote(e instanceof Error ? e.message : t('pagePlay.view.failed'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <CogitaContext.Provider value={cg}>
      {config.title !== '' && <h2 className="wk-card-title">{config.title}</h2>}
      {mode === 'alone' ? (
        <Alone key={round} cards={prepared} config={config} rules={rules} onExit={() => { setMode('choose'); setRound((n) => n + 1); }} />
      ) : prepared.length === 0 ? (
        <p className="wk-card-muted">{t('pagePlay.view.none')}</p>
      ) : (
        <div className="cg-play">
          <p className="wk-card-muted">{t('pagePlay.view.summary', { count: prepared.length, seconds: config.seconds })}</p>
          <div className="wk-actions">
            {config.modes !== 'group' && <button type="button" className="wk-btn" onClick={() => setMode('alone')} data-play-alone="">{t('pagePlay.view.alone')}</button>}
            {config.modes !== 'alone' && me !== null && <button type="button" className="wk-btn wk-btn-line" disabled={busy} onClick={() => void invite()} data-play-group="">{busy ? t('pagePlay.view.creating') : t('pagePlay.view.group')}</button>}
          </div>
          {config.modes !== 'alone' && me === null && <p className="wk-card-muted" data-play-signin="">{t('pagePlay.view.needsSignIn')}</p>}
          {note !== null && <p className="wk-note" role="status">{note}</p>}
        </div>
      )}
    </CogitaContext.Provider>
  );
}
