/**
 * 0170 — "NO NEW CONVERSATIONS" (`#/workspace/account/bez-nowych-rozmow`): everybody I do not want a new conversation with, in one list,
 * each to be lifted here. The names are sealed for me; one that does not open stands there without a name and can be lifted too.
 */

import { useEffect, useState } from 'react';

import { askLift } from '../chat/ContactRuleParts';
import { linesOf, loadRules, useContactRules } from '../chat/contactRules';
import { fmtDate, useT } from '../core/i18n';
import { WorkspaceError } from '../core/session';
import { useCrumbs } from '../shell/crumbTrail';
import { Icon } from '../ui/icons';
import { Loading } from '../ui/Loading';
import { PageHeader } from '../ui/PageHeader';

export function RulesPage() {
  const t = useT();
  useCrumbs([{ label: t('contactRules.title'), href: null }]);
  const rules = useContactRules();
  const [failed, setFailed] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  /* The list itself is asked for each time: another device may have added or lifted one. */
  useEffect(() => {
    let alive = true;
    void loadRules().then(() => { if (alive) setFailed(null); })
      .catch((e: unknown) => { if (alive) setFailed(e instanceof WorkspaceError ? e.message : t('contactRules.loadFailed')); });
    return () => { alive = false; };
  }, [t]);

  const lines = linesOf(rules?.rules ?? []);

  return (
    <div className="wk-narrow ui-page" data-rules-page="">
      <PageHeader title={t('contactRules.title')} />
      <p className="wk-lede">{t('contactRules.pageLead')}</p>
      <p>{t('contactRules.pageQuiet')}</p>
      {rules?.several === true && <p>{t('contactRules.several')}</p>}
      {failed !== null && <p className="wk-error" role="alert">{failed}</p>}
      {rules === null ? failed === null && <Loading lines={2} />
        : lines.length === 0 ? <p className="wk-empty">{t('contactRules.empty')}</p>
        : (
          <div className="wk-box">
            {lines.map((one, i) => (
              <div key={one.ids[0]} className={`wk-line${i === 0 ? ' wk-line-first' : ''}`} data-rule={one.ids[0]}>
                <span className="wk-line-ic"><Icon name="ban" /></span>
                <span className="wk-line-text">
                  <span className="wk-line-title">{one.name ?? t('contactRules.noName')}</span>
                  <span className="wk-line-sub">{t('contactRules.since', { date: fmtDate(new Date(one.createdAt), { day: 'numeric', month: 'long', year: 'numeric' }, t.lang) })}</span>
                </span>
                <button type="button" className="wk-btn wk-btn-line wk-btn-small" disabled={busy !== null} data-rule-lift=""
                  onClick={() => { setBusy(one.ids[0]!); void askLift(one.ids, one.name).finally(() => setBusy(null)); }}>
                  {busy === one.ids[0] ? t('contactRules.lifting') : t('contactRules.lift')}
                </button>
              </div>
            ))}
          </div>
        )}
      <p>{t('contactRules.pageHow')}</p>
    </div>
  );
}

export default RulesPage;
