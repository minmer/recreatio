/**
 * THE STEP BEFORE WRITING FOR THE FIRST TIME: the text of section F of documentation/recreatio/LEGAL-TEXTS.md and one button. It stands in a
 * root of its own beside the app, so it is there on every page, in the class, in a presentation and on a page's own domain.
 */
import { useEffect, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { LangHere, rich, useT } from '../core/i18n';
import { Modal } from '../ui/Modal';
import { LegalLink } from './LegalLinks';

export function AgreeDialog({ again, onDone }: { again: boolean; onDone: (yes: boolean) => void }) {
  const t = useT();
  const box = useRef<HTMLDivElement | null>(null);
  /* The text first: whoever sent with Enter must not press a button or a link with the same key. */
  useEffect(() => { box.current?.focus(); }, []);
  return (
    <Modal title={t('legal.agree.title')} onClose={() => onDone(false)}>
      <div className="wk-agree" ref={box} tabIndex={-1} data-agree="">
        {again && <p data-agree-again="">{t('legal.agree.again')}</p>}
        <p>{rich(t('legal.agree.body'), {
          terms: (s) => <LegalLink key="terms" page="terms">{s}</LegalLink>,
          privacy: (s) => <LegalLink key="privacy" page="privacy">{s}</LegalLink>
        })}</p>
        <div className="wk-actions">
          <button type="button" className="wk-btn" data-agree-yes="" onClick={() => onDone(true)}>{t('legal.agree.accept')}</button>
          <button type="button" className="wk-btn wk-btn-quiet" data-agree-later="" onClick={() => onDone(false)}>{t('legal.agree.later')}</button>
        </div>
      </div>
    </Modal>
  );
}

/** Shows it and waits for the answer. `again`: another version of the terms than the one agreed to before. */
export function askToAgree(again: boolean): Promise<boolean> {
  return new Promise((resolve) => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const root = createRoot(host);
    const done = (yes: boolean) => { root.unmount(); host.remove(); resolve(yes); };
    root.render(<LangHere><AgreeDialog again={again} onDone={done} /></LangHere>);
  });
}
