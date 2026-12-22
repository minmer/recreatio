/**
 * 2026-12-23 (Eigentümer: „in solch einer Lage soll man den QR-Code öffnen können … damit man jemanden leicht wieder verbindet") —
 * DER QR ZUM WIEDEREINSTIEG EINER PERSON. Überall, wo das Pult eine Person ohne Verbindung zeigt (Personen, „Es fehlt noch" der Pause,
 * die Verbindung im Reiter Live; dasselbe in der Gruppe einer vorbereiteten Sitzung), öffnet ein Knopf einen QR nur für sie: das neue
 * Gerät scannt ihn und spielt ohne Formular als sie weiter, mit ihren Punkten (`contestModel.ts` `RejoinOffer`, `useDecider` 1c).
 * Er gilt einmal und 30 Minuten; ein neuer QR für dieselbe Person macht den vorigen ungültig.
 */

import { createContext, useContext, useEffect, useState } from 'react';

import { useT } from '../../core/i18n';
import { Icon } from '../../ui/icons';
import { Loading } from '../../ui/Loading';
import { Modal } from '../../ui/Modal';
import { QrCode } from '../../ui/QrCode';
import { REJOIN_FOR, type ContestState } from './contestModel';

export interface RejoinMade { readonly link: string; readonly hash: string }

interface RejoinTools {
  readonly state: ContestState;
  /** Ein neues Angebot für die Person — `null`: geht hier nicht (kein Schlüssel, kein Link). */
  readonly make: ((participant: string, name: string) => Promise<RejoinMade>) | null;
}

const RejoinContext = createContext<RejoinTools | null>(null);

/** Wer führt, legt dies um das Pult: darin zeigt jeder `RejoinButton` seinen QR. */
export const RejoinProvider = RejoinContext.Provider;

export function RejoinButton({ participant, name, strong = false, label }: { participant: string; name: string; strong?: boolean; label?: string }) {
  const t = useT();
  const tools = useContext(RejoinContext);
  const [open, setOpen] = useState(false);
  if (tools === null || tools.make === null) return null;
  return (
    <>
      <button type="button" className={strong ? 'wk-btn is-small wk-btn-line cg-ct-rejoin-btn' : 'wk-link-btn cg-ct-rejoin-btn'} onClick={() => setOpen(true)}
        title={t('contest.rejoin.hint', { name })} data-contest-rejoin={participant}>
        <Icon name="grid" /> {label ?? t('contest.rejoin.button')}
      </button>
      {open && <RejoinDialog tools={tools} participant={participant} name={name} onClose={() => setOpen(false)} />}
    </>
  );
}

function RejoinDialog({ tools, participant, name, onClose }: { tools: RejoinTools; participant: string; name: string; onClose: () => void }) {
  const t = useT();
  const [made, setMade] = useState<RejoinMade | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [round, setRound] = useState(0);
  useEffect(() => {
    let alive = true;
    setMade(null);
    setFailed(null);
    tools.make!(participant, name).then((m) => { if (alive) setMade(m); }, (e: unknown) => { if (alive) setFailed(e instanceof Error ? e.message : String(e)); });
    return () => { alive = false; };
  }, [round]); // eslint-disable-line react-hooks/exhaustive-deps
  const offer = tools.state.rejoins.get(participant);
  const back = made !== null && offer?.hash === made.hash && offer.used;

  return (
    <Modal title={t('contest.rejoin.title', { name })} onClose={onClose}>
      <div className="cg cg-ct-rejoin" data-contest-rejoin-dialog={back ? 'back' : made === null ? 'making' : 'open'}>
        {failed !== null && <p className="wk-error" role="alert">{failed}</p>}
        {back ? (
          <p className="wk-done cg-ct-rejoin-back" role="status"><Icon name="check" /> {t('contest.rejoin.back', { name })}</p>
        ) : made === null ? (failed === null && <Loading label={t('contest.rejoin.making')} />) : (
          <>
            <div className="cg-qr cg-ct-rejoin-qr"><QrCode value={made.link} size={240} title={t('contest.rejoin.title', { name })} data-contest-rejoin-qr={made.link} /></div>
            <p>{t('contest.rejoin.says', { name, minutes: Math.round(REJOIN_FOR / 60_000) })}</p>
            <div className="wk-actions">
              <button type="button" className="wk-btn wk-btn-line" onClick={() => void navigator.clipboard?.writeText(made.link)}><Icon name="copy" /> {t('contest.panel.copyLink')}</button>
              <button type="button" className="wk-link-btn" onClick={() => setRound((n) => n + 1)} data-contest-rejoin-again="">{t('contest.rejoin.again')}</button>
            </div>
          </>
        )}
        <div className="wk-actions"><button type="button" className={back ? 'wk-btn' : 'wk-link-btn'} onClick={onClose}>{t('common.close')}</button></div>
      </div>
    </Modal>
  );
}
