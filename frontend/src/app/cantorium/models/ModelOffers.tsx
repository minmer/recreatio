/**
 * 2026-12-25 — THE FIRST DOWNLOAD OF A LARGE MODEL, ASKED (documentation/CANTORIUM.md "Models and licences"): a part of the Cantorium
 * wanted a model whose first download is above about 20 MB (`fetching.ts` `ASK_ABOVE`) and went on without it; this line in the
 * Cantorium's shell names the model, the size and where it would come from — "Load" (kept as a yes on this device) or "Not now".
 * Running downloads show here with their size and progress. Nothing shows when there is nothing to say. No movement of its own.
 */

import { useState, useSyncExternalStore } from 'react';
import { useT } from '../../core/i18n';
import { allowFetch, ensureLocal, fetchingNow, laterFetch, runtimeBuild, subscribeFetching } from './fetching';
import { errorText, mb } from './ModelsAccount';
import { modelById, type ModelId } from './registry';

export function ModelOffers() {
  const t = useT();
  const now = useSyncExternalStore(subscribeFetching, fetchingNow, fetchingNow);
  const [error, setError] = useState<string | null>(null);
  if (now.offers.length === 0 && now.running.length === 0 && error === null) return null;

  const load = async (id: ModelId): Promise<void> => {
    setError(null);
    allowFetch(id);
    try { await ensureLocal(id, await runtimeBuild(), undefined, true); } catch (e) { setError(errorText(e, t)); }
  };

  return (
    <section className="wk-box" aria-live="polite" data-cantorium-offers="">
      {now.offers.map((o) => (
        <p key={o.model} className="wk-row" data-cantorium-offer={o.model}>
          <span>
            {t('cantoriumModels.offers.ask', {
              model: modelById(o.model).name, size: mb(o.bytes, t),
              from: t(o.from === 'account' ? 'cantoriumModels.offers.fromAccount' : 'cantoriumModels.offers.fromOrigin')
            })}
          </span>
          <span className="wk-row-side wk-actions">
            <button type="button" className="wk-btn" onClick={() => void load(o.model)}>{t('cantoriumModels.offers.load', { size: mb(o.bytes, t) })}</button>
            <button type="button" className="wk-btn wk-btn-quiet" onClick={() => laterFetch(o.model)}>{t('cantoriumModels.offers.later')}</button>
          </span>
        </p>
      ))}
      {now.running.map((r) => (
        <p key={r.file} role="status" data-cantorium-running={r.file}>
          <progress className="wk-progress" value={r.loaded} max={Math.max(1, r.total)} aria-label={t('cantoriumModels.loader.progressBar')} />
          <span>
            {t('cantoriumModels.offers.running', {
              name: r.model === 'runtime' ? t('cantoriumModels.runtime.name') : modelById(r.model).name,
              file: r.file, loaded: mb(r.loaded, t), total: mb(r.total, t)
            })}
          </span>
        </p>
      ))}
      {error !== null && <p className="wk-error" role="alert">{error} <button type="button" className="wk-link-btn" onClick={() => setError(null)}>{t('cantoriumModels.offers.close')}</button></p>}
    </section>
  );
}
