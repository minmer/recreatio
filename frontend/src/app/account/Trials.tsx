/** The switches of `core/trials.ts`, on the account page. Only the operator of the service sees them (the same answer that shows them the reports). */

import { useSyncExternalStore } from 'react';

import { setTrial, TRIALS, useTrial, type Trial } from '../core/trials';
import { useT } from '../core/i18n';
import { current, subscribe } from '../notify/notify';

function Line({ name, first }: { readonly name: Trial; readonly first: boolean }) {
  const t = useT();
  const on = useTrial(name);
  return (
    <label className={`wk-line${first ? ' wk-line-first' : ''}`} data-trial={name}>
      <span className="wk-line-ic"><input type="checkbox" checked={on} onChange={(e) => { setTrial(name, e.target.checked); }} /></span>
      <span className="wk-line-text">
        <span className="wk-line-title">{t(`account.trials.${name}.title`)}</span>
        <span className="wk-line-sub">{t(`account.trials.${name}.says`)}</span>
      </span>
    </label>
  );
}

export function Trials() {
  const t = useT();
  const operator = useSyncExternalStore(subscribe, () => current().digest?.duties?.reports.isOperator === true);
  if (!operator) return null;
  return (
    <section className="wk-box" aria-labelledby="account-trials" data-account-trials="">
      <h2 className="wk-h2" id="account-trials">{t('account.trials.title')}</h2>
      <p className="wk-note">{t('account.trials.says')}</p>
      {TRIALS.map((name, i) => <Line key={name} name={name} first={i === 0} />)}
    </section>
  );
}
