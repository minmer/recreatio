/**
 * 2026-12-21 — WHAT THE LINES BETWEEN THE DEVICES MAKE VISIBLE (`contestNet.ts`): the pause that waits until every device knows of it, and the note
 * that an answer which came late was counted after all. Shared by the panel, the main screen, the group of a prepared session and the
 * participants' devices.
 */

import { useT } from '../../core/i18n';
import { Icon } from '../../ui/icons';
import { holdOf } from './contestNet';
import { RejoinButton } from './RejoinQr';
import { activeEntrants, type ContestState } from './contestModel';

type HostAct = (kind: 'pause' | 'resume' | 'hold', plain?: Record<string, unknown>) => Promise<void>;

interface PauseProps {
  readonly state: ContestState;
  readonly busy: boolean;
  readonly run: (todo: () => Promise<unknown>) => Promise<void>;
  readonly host: HostAct;
}

/** The button: pause (first asks every device), pause at once while they are being asked, go on. */
export function PauseButtons({ state: s, busy, run, host }: PauseProps) {
  const t = useT();
  if (s.paused) return <button type="button" className="wk-btn" disabled={busy} onClick={() => void run(() => host('resume'))} data-contest-resume=""><Icon name="play" /> {t('contest.pause.resume')}</button>;
  if (s.hold === null) return <button type="button" className="wk-btn wk-btn-line" disabled={busy} onClick={() => void run(() => host('hold', { on: true }))} data-contest-pause=""><Icon name="pause" /> {t('contest.pause.pause')}</button>;
  return (
    <>
      <button type="button" className="wk-btn" disabled={busy} onClick={() => void run(() => host('pause'))} data-contest-pause-now=""><Icon name="pause" /> {t('contest.pause.now')}</button>
      <button type="button" className="wk-link-btn" disabled={busy} onClick={() => void run(() => host('hold', { on: false }))} data-contest-pause-cancel="">{t('contest.pause.cancel')}</button>
    </>
  );
}

/** While the devices are being asked: how many know, who is missing — and after a few seconds the question whether to wait on. */
export function PauseWait({ state: s, now, present }: { state: ContestState; now: number; present: ReadonlyMap<string, number> }) {
  const t = useT();
  const hold = holdOf(s, now);
  if (hold === null || s.paused) return null;
  const missing = activeEntrants(s).filter((p) => hold.missing.includes(p.id));
  const cut = (id: string) => (present.get(id) ?? Infinity) > 15_000;
  const names = missing.map((p) => {
    const name = p.name || t('contest.someone');
    return cut(p.id) ? t('contest.pause.noLink', { name }) : name;
  });
  /* 2026-12-23 — wer keine Verbindung hat: gleich hier der QR, mit dem ein anderes Gerät für ihn weiterspielt. */
  const lost = missing.filter((p) => cut(p.id));
  return (
    <p className={hold.long ? 'wk-warn' : 'wk-note'} role="status" data-contest-hold={`${hold.ready}/${hold.of}`}>
      {t('contest.pause.waiting', { ready: hold.ready, of: hold.of })}{names.length > 0 && <> {t('contest.pause.missing', { names: names.join(', ') })}</>}{hold.long && <> <strong>{t('contest.pause.ask')}</strong></>}
      {lost.map((p) => <span key={p.id} className="cg-ct-rejoin-inline"> <RejoinButton participant={p.id} name={p.name || t('contest.someone')} label={t('contest.rejoin.buttonFor', { name: p.name || t('contest.someone') })} /></span>)}
    </p>
  );
}

/** So long a correction stays on the screen (ms) — at the end of the game longer: there it may change the podium. */
const SHOWN = 15_000, SHOWN_AT_END = 60_000;

/** „Counted after all": whose answers to which questions came late (on the person's own device: theirs). */
export function Corrected({ state: s, now, me }: { state: ContestState; now: number; me?: string | null }) {
  const t = useT();
  const fresh = s.corrections.filter((c) => now - c.at < (s.final ? SHOWN_AT_END : SHOWN));
  if (fresh.length === 0) return null;
  const nameOf = (id: string): string => s.entrants.get(id)?.name || s.scores.find((x) => x.participant === id)?.name || t('contest.someone');
  return (
    <p className="ct-corrected" role="status" data-contest-corrected={fresh.length}>
      <Icon name="clock" /> {fresh.map((c) => (me != null && c.participants.includes(me)
        ? t('contest.corrected.mine', { n: c.index + 1 })
        : t('contest.corrected.names', { n: c.index + 1, names: c.participants.map(nameOf).join(', ') }))).join(' ')}
    </p>
  );
}
