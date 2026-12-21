/**
 * 2026-12-21 — THE OTHERS' BENCHES (`benchShare.ts`): in the debrief of a lab worksheet with "compare" — small pictures of what others
 * built, a tap lays one beside one's own; the learner's own „show mine, without my name" and „take it back". (What the
 * authors see of it: `OfferedBenches.tsx`.)
 */

import { useMemo, useState } from 'react';

import { useT } from '../../../core/i18n';
import { later } from '../../../ui/later';
import type { Drawing } from '../../../pages/motion/drawing';
import type { WorldShot } from '../../../pages/motion/liveThings';
import { offerPosition, othersOn, ownOffer } from '../../benchShare';
import { drawingOfText } from '../../interactive';
import { benchName, benchOf, shortKey } from '../../InteractiveAnswer';
import { sendReport, type Learner } from '../../learn';
import { useBusy, useCtx } from '../../ui';
import './workspace.css';

const Live = later(() => import('../../../pages/motion/LiveDrawing').then((m) => m.LiveDrawing));

/** A state as a small still picture (the drawing at its own size, made smaller as a whole). */
export function Thumb({ drawing, shot, identity }: { drawing: Drawing; shot: WorldShot; identity: string }) {
  return <span className="wsp-thumb" aria-hidden="true" ref={(el) => el?.setAttribute('inert', '')}><span className="wsp-thumb-in"><Live drawing={drawing} identity={identity} replay={shot} still locked graded /></span></span>;
}

function State({ drawing, shot, identity, label }: { drawing: Drawing; shot: WorldShot; identity: string; label: string }) {
  return (
    <figure className="cg-scene-side">
      <figcaption>{label}</figcaption>
      <Live drawing={drawing} identity={identity} replay={shot} start locked graded />
    </figure>
  );
}

/** In the debrief: the others, and one's own yes. `mine`: what this learner built (`null`: nothing to show). */
export function BenchOthers({ text, mine, scope, learner }: { text: string; mine: WorldShot | null; scope: string; learner: Learner | null }) {
  const t = useT();
  const { lib, seat } = useCtx();
  const { busy, failed, run } = useBusy();
  const [note, setNote] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [, again] = useState(0);
  const drawing = useMemo(() => drawingOfText(text), [text]);
  const { sign } = benchOf(text);
  const own = learner === null ? null : ownOffer(learner.progress.positions, scope);
  const others = useMemo(() => othersOn(lib, scope, sign, own?.token ?? null), [lib, lib.revision, scope, sign, own?.token]); // eslint-disable-line react-hooks/exhaustive-deps
  const of = useMemo(() => (mine === null ? '' : shortKey(JSON.stringify(mine))), [mine]);
  const send = (show: boolean) => void run(async () => {
    if (learner === null || (show && mine === null)) return;
    const token = own?.token ?? Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('');
    const sent = await sendReport(lib.libraryId, lib.areaId, 'bench', show ? { token, worksheet: scope, bench: benchName(text), sign, shot: mine } : { token, worksheet: scope, withdrawn: true }, seat);
    if (sent) await learner.keepPosition(offerPosition(learner.progress.positions, scope, show ? { token, of } : null));
    setNote(t(!sent ? 'cogitaWorkspace.others.closed' : show ? 'cogitaWorkspace.others.sent' : 'cogitaWorkspace.others.taken'));
    again((n) => n + 1);
  });
  const canOffer = learner !== null && learner.holder.kind !== 'local' && mine !== null;
  if (drawing === null || (others.length === 0 && !canOffer && own === null)) return null;
  const shown = others.find((x) => x.token === open) ?? null;
  return (
    <div className="wsp-others" data-wsp-others={others.length}>
      {others.length > 0 && (
        <>
          <h3>{t('cogitaWorkspace.others.title')}</h3>
          <p>{t('cogitaWorkspace.others.says')}</p>
          <ul className="wsp-thumbs">
            {others.map((x, i) => (
              <li key={x.token}>
                <button type="button" className="wsp-thumb-btn" aria-pressed={open === x.token} aria-label={t('cogitaWorkspace.others.one', { n: i + 1 })} onClick={() => setOpen(open === x.token ? null : x.token)} data-wsp-other={i + 1}>
                  <Thumb drawing={drawing} shot={x.shot} identity={`other|${x.token}`} />
                  <span>{i + 1}</span>
                </button>
              </li>
            ))}
          </ul>
          {shown !== null && (
            <div className="cg-scene-pair" data-wsp-beside="">
              {mine !== null && <State drawing={drawing} shot={mine} identity={`beside|mine|${shown.token}`} label={t('cogitaScene.mine')} />}
              <State drawing={drawing} shot={shown.shot} identity={`beside|${shown.token}`} label={t('cogitaWorkspace.others.one', { n: others.indexOf(shown) + 1 })} />
            </div>
          )}
        </>
      )}
      {(canOffer || own !== null) && (
        <div className="wsp-offer">
          <p>{t(own === null ? 'cogitaWorkspace.others.ask' : 'cogitaWorkspace.others.given')}</p>
          <div className="wk-actions">
            {canOffer && (own === null || own.of !== of) && <button type="button" className="wk-btn wk-btn-line" disabled={busy} onClick={() => send(true)} data-wsp-offer="">{t(own === null ? 'cogitaWorkspace.others.offer' : 'cogitaWorkspace.others.newer')}</button>}
            {own !== null && <button type="button" className="wk-btn wk-btn-line" disabled={busy} onClick={() => send(false)} data-wsp-withdraw="">{t('cogitaWorkspace.others.withdraw')}</button>}
          </div>
        </div>
      )}
      {note !== null && <p role="status">{note}</p>}
      {failed !== null && <p className="wk-error" role="alert">{failed}</p>}
    </div>
  );
}
