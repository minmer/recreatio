/**
 * 2026-12-21 — EINE GRUPPE SPIELT (Baustein `cogita-play`), geführt von dem Browser, der sie einlud — ohne Konto (`contest/temporary.ts`):
 * die Leinwand der Zawody (QR und Code, die Frage, der Stand), darunter die Steuerung. Dieser Browser entscheidet (`useDecider`);
 * wer führt, kann auf demselben Gerät mitspielen — seine Antworten gehen denselben Weg wie die der anderen.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { useT } from '../../core/i18n';
import { askText } from '../../ui/dialogs';
import { Icon } from '../../ui/icons';
import { Loading } from '../../ui/Loading';
import { Segment } from '../../ui/Segment';
import type { Card } from '../cardBasics';
import { serverNow, useServerClock, useTick } from '../contest/clock';
import { PeopleTab, ScreenBody, useHostWith, useWakeLock } from '../contest/ContestHost';
import { activeEntrants, phaseOf, startCall } from '../contest/contestModel';
import { ContestPlay } from '../contest/ContestPlay';
import { keysOf, secondsLeftOf, type TemporaryGame } from '../contest/temporary';
import { joinSecretOfKey, type Credentials } from '../live';
import { useBusy } from '../ui';

type Side = 'screen' | 'mine' | 'people';

export const spanOf = (seconds: number): string => `${Math.floor(seconds / 3600)}:${String(Math.floor((seconds % 3600) / 60)).padStart(2, '0')}`;

export function GroupPlay({ game, pool, making, onNew, onEnd }: {
  game: TemporaryGame;
  /** Alle Fragen des Bausteins, mit dem Samen dieses Spiels (`null`: werden geladen). */
  pool: readonly Card[] | null;
  /** Eine neue Sitzung entsteht gerade. */
  making: boolean;
  /** Ein neues Spiel mit neuem Code — dieses ist damit gelöscht. */
  onNew: () => void;
  /** Beenden und löschen. */
  onEnd: () => Promise<void>;
}) {
  const t = useT();
  const G = 'pagePlay.group';
  useServerClock();
  useTick(250);
  useWakeLock();
  const keys = useMemo(() => keysOf(game), [game]);
  const { stream, deck, cardOf, decider, command, host, link } = useHostWith(game.row, keys, pool, 'screen', game.host);
  const { busy, failed, run } = useBusy();
  const [side, setSide] = useState<Side>('screen');
  const [joining, setJoining] = useState(false);
  const [join, setJoin] = useState<string | null>(null);
  useEffect(() => { void joinSecretOfKey(keys.get(game.row.epoch)!, game.row.sessionId).then(setJoin); }, [keys, game]);
  const mine = useMemo<Credentials | null>(() => (join === null ? null : { join }), [join]);
  const s = stream.state;

  /* Die Leinwand meldet sich beim Öffnen — einmal. */
  const claimed = useRef(false);
  useEffect(() => {
    if (claimed.current || s.config === null || pool === null) return;
    claimed.current = true;
    if (!decider.deciding) void decider.claim();
  }, [s.config, pool]); // eslint-disable-line react-hooks/exhaustive-deps

  const present = useMemo(() => new Map((stream.pulse?.pulse?.present ?? []).map((p) => [p.participant, p.ago] as const)), [stream.pulse]);
  const hostAct = useCallback((kind: 'kick' | 'readmit' | 'alias', plain: Record<string, unknown>) => host(kind, plain), [host]);
  const now = serverNow();
  const left = secondsLeftOf(game, now);
  const phase = phaseOf(s, now);
  const over = stream.gone || stream.session?.state === 'closed' || left === 0;

  if (over && phase !== 'finished') {
    return (
      <div className="cg cg-quiz cg-quiz-end" data-group-over="">
        <h3>{t(`${G}.overTitle`)}</h3>
        <p>{t(`${G}.overSays`)}</p>
        <div className="wk-actions"><button type="button" className="wk-btn" disabled={making} onClick={onNew} data-group-new="">{making ? t('pagePlay.view.creating') : t(`${G}.new`)}</button></div>
      </div>
    );
  }
  if (s.config === null || pool === null) return stream.failing !== null ? <p className="wk-error" role="alert">{stream.failing}</p> : <Loading label={t('contest.panel.opening')} />;

  const people = activeEntrants(s);
  const q = s.current;
  const call = startCall(s);
  const live = s.config.mode === 'live';
  const theme = s.config.theme;
  const fresh = async () => { if (phase === 'finished' || people.length === 0 || await askText(t(`${G}.newAsk`))) onNew(); };

  return (
    <div className="cg-quiz-group" data-group-play={phase} data-group-decides={decider.deciding}>
      <div className="cg-quiz-frame"><div className="cg-quiz-stage ct-theme" data-ct-theme={theme}>
        <div className="ct-screen cg-quiz-screen" hidden={side !== 'screen'}>
          <ScreenBody state={s} deck={deck} link={link} code={game.row.joinCode} cardOf={cardOf} />
        </div>
        {/* Einmal geöffnet bleibt das eigene Gerät stehen (seine Zeiten laufen weiter), auch wenn gerade die Leinwand zu sehen ist. */}
        {joining && mine !== null && <div className="cg-quiz-mine" hidden={side !== 'mine'}><ContestPlay sessionId={game.row.sessionId} cred={mine} initialKeys={keys} /></div>}
        {side === 'people' && <div className="cg cg-ct-sheet cg-quiz-people"><PeopleTab state={s} present={present} busy={busy} run={run} host={hostAct} /></div>}
      </div></div>
      <footer className="cg cg-quiz-control" data-group-control="">
        <Segment<Side> now={side} busy={false} onPick={(v) => { if (v === 'mine') setJoining(true); setSide(v); }} options={[
          { value: 'screen', label: t(`${G}.screen`) }, { value: 'mine', label: t(`${G}.mine`) }, { value: 'people', label: t(`${G}.people`, { count: people.length }) }
        ]} />
        <div className="cg-quiz-buttons">
          {phase === 'lobby' && <button type="button" className="wk-btn" disabled={busy || deck.length === 0 || people.length === 0 || !decider.deciding} onClick={() => void run(() => command('start'))} data-group-cmd="start">{call.waiting ? t('contest.call.now') : t('contest.panel.start')}</button>}
          {live && phase === 'question' && <button type="button" className="wk-btn" disabled={busy} onClick={() => void run(() => command('reveal'))} data-group-cmd="reveal">{t('contest.panel.reveal')}</button>}
          {live && phase === 'reveal' && <button type="button" className="wk-btn" disabled={busy} onClick={() => void run(() => command('next'))} data-group-cmd="next">{q !== null && q.index + 1 >= q.total ? t('contest.panel.finish') : t('contest.panel.next')}</button>}
          {phase !== 'lobby' && phase !== 'finished' && (s.paused
            ? <button type="button" className="wk-btn" disabled={busy} onClick={() => void run(() => host('resume'))} data-group-resume=""><Icon name="play" /> {t('contest.pause.resume')}</button>
            : <button type="button" className="wk-btn wk-btn-line" disabled={busy} onClick={() => void run(() => host('pause'))} data-group-pause=""><Icon name="pause" /> {t('contest.pause.pause')}</button>)}
          {phase !== 'lobby' && phase !== 'finished' && <button type="button" className={`wk-btn ${s.qr ? '' : 'wk-btn-line'}`} aria-pressed={s.qr} disabled={busy} onClick={() => void run(() => host('qr', { show: !s.qr }))}><Icon name="grid" /> {s.qr ? t('contest.panel.qrHide') : t('contest.panel.qrShow')}</button>}
          {phase === 'lobby' && link !== null && <button type="button" className="wk-btn wk-btn-line" onClick={() => void navigator.clipboard?.writeText(link)} data-group-copy={link}><Icon name="copy" /> {t('contest.panel.copyLink')}</button>}
          {phase !== 'lobby' && phase !== 'finished' && <button type="button" className="wk-link-btn" disabled={busy} onClick={async () => { if (await askText(t('contest.panel.endAsk'))) void run(() => command('end')); }} data-group-cmd="end">{t(`${G}.finish`)}</button>}
          <button type="button" className={phase === 'finished' ? 'wk-btn' : 'wk-link-btn'} disabled={busy || making} onClick={() => void fresh()} data-group-new="">{making ? t('pagePlay.view.creating') : t(`${G}.new`)}</button>
          <button type="button" className="wk-link-btn" disabled={busy || making} onClick={async () => { if (await askText(t(`${G}.endAsk`))) void run(onEnd); }} data-group-end="">{t(`${G}.end`)}</button>
        </div>
        <p className="cg-quiz-status cg-muted" role="status">
          {phase === 'lobby' && people.length === 0 && <span>{t(`${G}.waiting`)}</span>}
          {!decider.deciding && <span>{t(`${G}.elsewhere`)} <button type="button" className="wk-link-btn" onClick={() => void run(decider.claim)} data-group-take="">{t('contest.screen.takeOver')}</button></span>}
          {over ? null : <span data-group-left={left}>{t(`${G}.left`, { time: spanOf(left) })}</span>}
        </p>
        {deck.length < s.config.cards.length && <p className="wk-warn">{t('contest.panel.missingCards', { count: s.config.cards.length - deck.length })}</p>}
        {(failed ?? decider.problem ?? (over ? null : stream.failing)) !== null && <p className="wk-error" role="alert">{failed ?? decider.problem ?? stream.failing}</p>}
      </footer>
    </div>
  );
}
