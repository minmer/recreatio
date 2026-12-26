/**
 * 2026-12-26 — THE END OF A STACK OF CARDS (documentation/CANTORIUM.md "Control room"): what is done, and the one next step from here.
 */

import { useT } from '../../../core/i18n';
import type { ScreenProps } from './RegieMode';

export function Finished({ view, go, words }: Pick<ScreenProps, 'view' | 'go'> & { words: string }) {
  const t = useT();
  const { kind, count } = view.step, here = kind === 'marks' || kind === 'questions' || kind === 'retakes';
  return (
    <section className="wk-box ct-rg-card" data-ct="rg-finished" role="status">
      <h2 className="ct-rg-words">{words}</h2>
      {here && <button type="button" className="wk-btn ct-rg-big mo-press" onClick={() => go(kind)} data-ct="rg-next">{t(`cantoriumRegie.next.${kind}`, { count })}</button>}
      <button type="button" className={here ? 'wk-btn wk-btn-quiet' : 'wk-btn ct-rg-big mo-press'} onClick={() => go('home')} data-ct="rg-finished-map">{t('cantoriumRegie.toMap')}</button>
    </section>
  );
}
