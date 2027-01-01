/**
 * 2026-12-31 (0171, DECISIONS.md R31) — PEOPLE WHO WERE ENTERED BY HAND AND NEVER HAD A LINK: one for each of them, at once, to print and hand over. Each
 * link is made for that one person and shown this one time, as when it is made one by one (`FormLinks.tsx`); on paper stands who it is for. Who they are the
 * service says (`neverLinked`): nobody whose link was ever opened, who made their own or whose account holds the place.
 */

import { useRef, useState } from 'react';

import { useT } from '../core/i18n';
import { WorkspaceError } from '../core/session';
import { onPaper } from '../links/LinkShare';
import type { CheckAnswer } from '../seats/seatCheck';
import { askText } from '../ui/dialogs';
import { Modal } from '../ui/Modal';
import { QrCode } from '../ui/QrCode';

export interface HandTo { readonly seatId: string; readonly name: string; readonly check: readonly CheckAnswer[] }
interface Made { readonly seatId: string; readonly name: string; readonly url: string }

export default function HandLinks({ people, hand, onDone, onClose }: {
  people: readonly HandTo[];
  /** Makes one link and keeps nothing of it. */
  hand: (seatId: string, check: readonly CheckAnswer[]) => Promise<string>;
  /** Some were made: the list is old. */
  onDone: () => void;
  onClose: () => void;
}) {
  const t = useT();
  /* Who it is for is fixed when it begins: the list behind changes with every link. */
  const [all] = useState(people);
  const [made, setMade] = useState<readonly Made[]>([]);
  const [missed, setMissed] = useState<readonly { readonly name: string; readonly why: string }[]>([]);
  const [busy, setBusy] = useState(false);
  const [taken, setTaken] = useState(false);
  const stop = useRef(false);
  const sheet = useRef<HTMLUListElement | null>(null);

  const make = async () => {
    setBusy(true);
    setMissed([]);
    stop.current = false;
    const had = new Set(made.map((one) => one.seatId));
    for (const one of all) {
      if (stop.current) break;
      if (had.has(one.seatId)) continue;
      try { const url = await hand(one.seatId, one.check); setMade((was) => [...was, { seatId: one.seatId, name: one.name, url }]); }
      catch (e) { setMissed((was) => [...was, { name: one.name, why: e instanceof WorkspaceError ? e.message : t('forms.links.renewFailed') }]); }
    }
    setBusy(false);
    onDone();
  };
  const close = async () => {
    stop.current = true;
    if (made.length > 0 && !taken && !(await askText(t('forms.links.many.closeAsk')))) return;
    onClose();
  };
  const print = () => {
    const cards = [...(sheet.current?.querySelectorAll('li') ?? [])];
    onPaper(t('forms.links.many.title'), 'margin:1cm;font-family:system-ui,sans-serif;color:#000', (paper) => {
      for (const card of cards) {
        const code = card.querySelector('svg'), box = paper.createElement('div'), name = paper.createElement('h2'), says = paper.createElement('p');
        box.style.cssText = 'display:inline-block;width:8cm;margin:0.4cm;padding:0.4cm;border:1px dashed #000;text-align:center;break-inside:avoid;vertical-align:top';
        name.style.cssText = 'margin:0 0 0.2cm;font-size:14pt';
        says.style.cssText = 'margin:0.2cm 0 0;font-size:9pt';
        name.textContent = card.dataset.name ?? '';
        says.textContent = t('forms.links.many.paper');
        box.append(name);
        if (code !== null) { const drawn = paper.importNode(code, true); drawn.setAttribute('width', '5cm'); drawn.setAttribute('height', '5cm'); box.append(drawn); }
        box.append(says);
        paper.body.append(box);
      }
    });
    setTaken(true);
  };
  const copy = () => { void navigator.clipboard?.writeText(made.map((one) => `${one.name}\t${one.url}`).join('\n')).then(() => setTaken(true), () => undefined); };

  return (
    <Modal title={t('forms.links.many.title')} onClose={() => void close()} wide>
      <div className="wk-own-link" data-hand-links={`${made.length}/${all.length}`}>
        {made.length === 0 && !busy && (
          <>
            <p>{t('forms.links.many.says', { count: all.length })}</p>
            <p>{t('forms.links.many.sent')}</p>
          </>
        )}
        {busy && <p role="status">{t('forms.links.many.making', { done: made.length, count: all.length })}</p>}
        {!busy && made.length > 0 && <p className="wk-note">{t('forms.links.many.once')}</p>}
        {missed.length > 0 && (
          <div className="wk-error" role="alert">
            <p>{t('forms.links.many.missed')}</p>
            <ul>{missed.map((one) => <li key={one.name}>{one.name}: {one.why}</li>)}</ul>
          </div>
        )}
        <div className="wk-actions">
          {made.length < all.length && <button type="button" className="wk-btn" disabled={busy} onClick={() => void make()} data-hand-make="">{made.length === 0 ? t('forms.links.many.make', { count: all.length }) : t('forms.links.many.rest')}</button>}
          {!busy && made.length > 0 && <button type="button" className="wk-btn" onClick={print} data-hand-print="">{t('forms.links.many.print')}</button>}
          {!busy && made.length > 0 && <button type="button" className="wk-btn wk-btn-line" onClick={copy} data-hand-copy="">{t('forms.links.many.copy')}</button>}
        </div>
        <ul className="wk-list" ref={sheet}>
          {made.map((one) => (
            <li className="wk-row" key={one.seatId} data-name={one.name} data-hand-one={one.seatId}>
              <strong>{one.name}</strong>
              <span className="wk-link-qr"><QrCode value={one.url} size={112} marginSize={2} title={one.name} /></span>
            </li>
          ))}
        </ul>
      </div>
    </Modal>
  );
}
