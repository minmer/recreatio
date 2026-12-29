/**
 * MORE TOOLS (`#/workspace/account/narzedzia`): what few people need and only now and then. The old addresses of these
 * places keep working; only the way to them is here now.
 */

import { useEffect, useState } from 'react';

import { useT } from '../core/i18n';
import type { Who } from '../core/session';
import { usePhoneShown } from '../phone/here';
import { viewPath } from '../routes';
import { useCrumbs } from '../shell/crumbTrail';
import { Icon, type IconName } from '../ui/icons';
import { PageHeader } from '../ui/PageHeader';
import { leadsNoPage } from '../workspace/desk';
import { DESK_EVENT, deskNow, useKept } from '../workspace/viewData';
import { TRANSFER } from './TransferPage';

export function MoreTools({ who }: { who: Who }) {
  const t = useT();
  useCrumbs([{ label: t('connected.tools.title'), href: null }]);
  const phone = usePhoneShown();
  const [stamp, setStamp] = useState(0);
  useEffect(() => {
    const again = () => setStamp((n) => n + 1);
    window.addEventListener(DESK_EVENT, again);
    return () => window.removeEventListener(DESK_EVENT, again);
  }, []);
  const desk = useKept(deskNow, [stamp]);
  /* Who leads no page has nothing to build (as in the menu before). */
  const builds = desk === undefined || desk === null || !leadsNoPage(desk);

  const line = (id: string, icon: IconName, title: string, sub: string, href: string) => (
    <a key={id} className="wk-line" href={href} data-tool={id}>
      <span className="wk-line-ic"><Icon name={icon} /></span>
      <span className="wk-line-text"><span className="wk-line-title">{title}</span><span className="wk-line-sub">{sub}</span></span>
      <span className="wk-line-end"><Icon name="next" /></span>
    </a>
  );

  const learnOnly = () => {
    void import('../cogita/classes/shellChoice').then((m) => m.chooseShell(who.accountId, 'learn')).then(() => { window.location.hash = viewPath('learn').slice(1); });
  };

  return (
    <div className="wk-narrow ui-page">
      <PageHeader title={t('connected.tools.title')} meta={t('connected.tools.intro')} />
      <section className="wk-box" aria-label={t('connected.tools.title')}>
        {builds && line('modules', 'blocks', t('app.view.modules'), t('connected.tools.modules'), viewPath('modules'))}
        {builds && line('addresses', 'at', t('app.view.addresses'), t('connected.tools.addresses'), viewPath('addresses'))}
        {phone && line('lamps', 'bulb', t('app.view.lamps'), t('connected.tools.lamps'), viewPath('lamps'))}
        {line('sprawy', 'shield', t('app.view.sprawy'), t('connected.tools.sprawy'), viewPath('sprawy'))}
        {line('transfer', 'refresh', t('shell.account.transfer'), t('connected.tools.transfer'), viewPath('account', TRANSFER))}
        <button type="button" className="wk-line" onClick={learnOnly} data-tool="learnOnly">
          <span className="wk-line-ic"><Icon name="cap" /></span>
          <span className="wk-line-text"><span className="wk-line-title">{t('cogitaClass.shell.onlyLearn')}</span><span className="wk-line-sub">{t('connected.tools.learnOnly')}</span></span>
        </button>
      </section>
    </div>
  );
}

export default MoreTools;
