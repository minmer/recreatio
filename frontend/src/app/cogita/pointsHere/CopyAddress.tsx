/**
 * 2026-12-25 — „COPY ADDRESS" (Cogita package 2): one small button in a tower's „More" that copies its lasting address
 * (`towerAddress.ts`); it says „Copied" for a moment. Where the browser does not let it copy, the address stands in a field to copy
 * by hand. No movement: only its words change.
 */

import { useEffect, useState } from 'react';

import { useT } from '../../core/i18n';
import { Icon } from '../../ui/icons';
import './pointsHere.css';

/** How long „Copied" stays on the button. */
const SAID_MS = 2500;

export function CopyAddress({ address }: { readonly address: string }) {
  const t = useT();
  const [state, setState] = useState<'ready' | 'copied' | 'manual'>('ready');
  useEffect(() => { setState('ready'); }, [address]);
  useEffect(() => {
    if (state !== 'copied') return undefined;
    const timer = window.setTimeout(() => setState('ready'), SAID_MS);
    return () => window.clearTimeout(timer);
  }, [state]);
  const copy = () => {
    const clip = typeof navigator === 'undefined' ? undefined : navigator.clipboard;
    if (clip === undefined || typeof clip.writeText !== 'function') { setState('manual'); return; }
    clip.writeText(address).then(() => setState('copied'), () => setState('manual'));
  };
  return (
    <div className="cg-ph-address" data-copy-address={address}>
      <button type="button" className="wk-btn wk-btn-line is-small" onClick={copy} title={t('cogitaPoints.address.says')} data-copy-address-btn={state}>
        <Icon name={state === 'copied' ? 'check' : 'link'} />
        <span>{state === 'copied' ? t('cogitaPoints.address.copied') : t('cogitaPoints.address.copy')}</span>
      </button>
      <span className="ui-sr" role="status" aria-live="polite">{state === 'copied' ? t('cogitaPoints.address.copied') : ''}</span>
      {state === 'manual' && (
        <label className="cg-ph-address-manual">
          <span className="cg-ph-quiet">{t('cogitaPoints.address.manual')}</span>
          <input className="cg-ph-address-field" readOnly value={address} onFocus={(e) => e.currentTarget.select()} data-copy-address-field="" />
        </label>
      )}
    </div>
  );
}
