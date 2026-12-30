/** 0170 — the way to "No new conversations" in the account: small, because every place that shows a refusal takes it along. */

import { t as tNow, useT } from '../core/i18n';
import { viewPath } from '../routes';

/** The address of "No new conversations" in the account. */
export const RULES_PAGE = 'bez-nowych-rozmow';
export const rulesPath = (): string => viewPath('account', RULES_PAGE);

/** Behind a refusal that says I made the rule myself: the way to lift it. */
export function RuleWay({ text }: { text: string | null }) {
  const t = useT();
  if (text === null || !text.includes(tNow('core.session.contactRule'))) return null;
  return <> <a className="wk-link" href={rulesPath()} data-rule-way="">{t('contactRules.toList')}</a></>;
}
