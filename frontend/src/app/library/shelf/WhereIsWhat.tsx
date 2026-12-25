/**
 * „GDZIE CO JEST" (2026-12-25, common goal package 8) — the help page, from the one table of what belongs where
 * (`library/belongs.ts`, the same that the import formats and the MCP instructions read). Address `library/polka/gdzie`.
 */

import { useT } from '../../core/i18n';
import { viewPath } from '../../routes';
import { BELONGS, homeLabel, type Home } from '../belongs';

export const WHERE = 'gdzie';

/** Where a home can be opened — `null` where it is not one place (Recreatio, my notes). */
const HREF: Readonly<Record<Home, string | null>> = {
  recreatio: null, notes: null,
  scriptorium: viewPath('scriptorium'), shelf: viewPath('library', 'polka'), library: viewPath('library'), liturgy: viewPath('library'), cogita: viewPath('knowledge')
};

export function WhereIsWhat() {
  const t = useT();
  return (
    <section className="shelf-where" data-shelf-where="">
      <h1 className="wk-h1">{t('libraryData.belongs.title')}</h1>
      <p className="wk-lede">{t('libraryData.belongs.ask')}</p>
      <ul className="lib-list">
        {BELONGS.map((b) => {
          const href = HREF[b.home];
          return (
            <li key={b.what} className="shelf-where-row" data-where-home={b.home}>
              <h2 className="sh-sub">{t(b.what)}</h2>
              <p className="lib-row-meta">{href === null ? homeLabel(b.home) : <a className="wk-link" href={href}>{homeLabel(b.home)}</a>}</p>
              <p>{t(b.how)}</p>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
