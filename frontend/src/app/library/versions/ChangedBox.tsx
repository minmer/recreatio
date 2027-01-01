/** VERSIONS — the words somebody pointed at were corrected: the difference, and three answers (`repair.ts`). On the page of a text and in an arrangement. */
import { useEffect, useState } from 'react';

import { useT } from '../../core/i18n';
import { Loading } from '../../ui/Loading';
import { WorkButton } from '../../ui/WorkButton';
import { CompareView } from './CompareView';
import type { Ground } from './load';
import { earlierWords, wordsNow, type Answer, type Now } from './repair';
import type { Carrier } from './types';
import { historyHere } from './useWorld';

/** `onAnswer` is left out for whoever may not write here: they see the difference and no buttons. */
export function ChangedBox({ from, ground, onAnswer }: { from: Carrier; ground: Ground; onAnswer?: (how: Answer, old: string | null, now: Now) => Promise<void> }) {
  const t = useT(), [found, setFound] = useState<{ readonly old: string | null; readonly now: Now | null } | null>(null);
  useEffect(() => {
    let alive = true;
    void (async () => { const old = await earlierWords(from, ground, historyHere).catch(() => null); const now = await wordsNow(from, old, ground); if (alive) setFound({ old, now }); })();
    return () => { alive = false; };
  }, [from, ground]);
  const answer = (how: Answer) => () => onAnswer!(how, found!.old, found!.now!);
  return (
    <section className="lib-box ver-changed" data-ver="changed">
      <h2 className="lib-box-h">{t('versions.changed.title')}</h2>
      {found === null ? <Loading lines={2} label={t('versions.changed.looking')} /> : found.now === null ? <p>{t('versions.changed.gone')}</p> : (
        <>
          {found.old === null ? <><p>{t('versions.changed.noOld')}</p><p className="ver-plain">{found.now.text}</p></>
            : <CompareView a={{ text: found.old }} b={{ text: found.now.text }} nameA={t('versions.changed.before')} nameB={t('versions.changed.now')} />}
          {onAnswer !== undefined && <div className="wk-actions">
            <WorkButton label={t('versions.changed.take')} run={answer('take')} />
            {found.old !== null && <WorkButton className="wk-btn wk-btn-quiet" label={t('versions.changed.keep')} run={answer('keep')} />}
            {found.old !== null && from.in === 'source' && <WorkButton className="wk-btn wk-btn-quiet" label={t('versions.changed.print')} run={answer('print')} />}
          </div>}
        </>
      )}
    </section>
  );
}
