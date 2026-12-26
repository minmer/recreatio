/**
 * 2026-12-26 (documentation/COGITA-ORDER.md B3) — "SET UP" OF A BASE (`ustawienia`): one line for each thing an author sets up once —
 * the kinds, the forms, the views, the review plans … (`SET_UP` in `menu.ts`) — and below the list the settings of the base
 * (`CogitaSettings.tsx`). The pages behind the lines keep their addresses; at their top stands "‹ Set up" (`SetUpHead`).
 */

import { useRef } from 'react';

import { useT } from '../core/i18n';
import { Icon } from '../ui/icons';
import { CogitaSettings } from './CogitaSettings';
import { SET_UP, setUpLineOf, type MenuFacts } from './menu';
import { useCtx } from './ui';

export function SetUpPage({ facts }: { facts: MenuFacts }) {
  const t = useT();
  const { href } = useCtx();
  const settings = useRef<HTMLHeadingElement | null>(null);
  const words = (key: string) => (
    <span className="wk-line-text">
      <span className="wk-line-title">{t(`cogitaMenu.setup.${key}`)}</span>
      <span className="wk-line-sub">{t(`cogitaMenu.setup.${key}Says`)}</span>
    </span>
  );
  return (
    <div className="cg cg-setup" data-setup="">
      <nav className="wk-box" aria-label={t('cogitaMenu.menu.setup')}>
        {SET_UP.filter((x) => x.when?.(facts) ?? true).map((x) => (x.slug === 'ustawienia' ? (
          /* The settings stand on this page: the line goes down to them. */
          <button key={x.key} type="button" className="wk-line is-wrap cg-setup-line" data-setup-line={x.key}
            onClick={() => { settings.current?.scrollIntoView({ block: 'start' }); settings.current?.focus({ preventScroll: true }); }}>
            {words(x.key)}<span className="wk-line-end"><Icon name="down" /></span>
          </button>
        ) : (
          <a key={x.key} className="wk-line is-wrap cg-setup-line" href={href(...x.slug.split('/'))} data-setup-line={x.key}>
            {words(x.key)}<span className="wk-line-end"><Icon name="next" /></span>
          </a>
        )))}
      </nav>
      <h2 ref={settings} tabIndex={-1} className="wk-h2 cg-setup-settings">{t('cogitaMenu.setup.settings')}</h2>
      <CogitaSettings />
    </div>
  );
}

/** At the top of a page behind a line of "Set up": the way back, and what this page is. */
export function SetUpHead({ trail }: { trail: readonly string[] }) {
  const t = useT();
  const { href } = useCtx();
  const line = setUpLineOf(trail);
  if (line === null || line.slug === 'ustawienia') return null;
  return (
    <div className="cg-setup-head" data-setup-head={line.key}>
      <a className="wk-link" href={href('ustawienia')}><Icon name="back" />{t('cogitaMenu.menu.setup')}</a>
      <h2 className="wk-h2">{t(`cogitaMenu.setup.${line.key}`)}</h2>
    </div>
  );
}
