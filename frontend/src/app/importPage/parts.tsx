/** THE ONE IMPORT PAGE — small pieces both halves use. */

import { useT } from '../core/i18n';

/** A problem in the three things a person needs: where, why, what to do. */
export function Problem({ place, says, todo }: { readonly place: string; readonly says: string; readonly todo: string }) {
  const t = useT();
  return (
    <div className="imp-problem">
      <dl>
        <dt>{t('importPage.problem.place')}</dt><dd>{place}</dd>
        <dt>{t('importPage.problem.says')}</dt><dd>{says}</dd>
        <dt>{t('importPage.problem.todo')}</dt><dd>{todo}</dd>
      </dl>
    </div>
  );
}
