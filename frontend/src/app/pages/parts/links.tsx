/**
 * Verweise: Seiten des Hauses — und (2026-12-29) ganze Adressen, `https://…`, `mailto:`, `tel:`. Vorher wurde aus einer
 * fremden Adresse eine Seite des Hauses, die es nicht gibt (`linkTo`).
 *
 * <b>Eine kaputte Zeile fällt still heraus</b> und nimmt die übrigen nicht mit.
 */

import { t } from '../../core/i18n';
import { definePart, lines, readLink, text, type RawConfig } from '../part';
import { linkTo } from '../linkTo';

interface Config {
  readonly title: string;
  readonly links: readonly { readonly label: string; readonly path: string }[];
}

const read = (raw: RawConfig): Config => ({
  title: text(raw, 'title'),
  links: lines(raw, 'body')
    .map(readLink)
    .filter((one): one is { label: string; path: string } => one !== null)
});

export const linksPart = definePart<Config>({
  kind: 'links',

  /* 0064 — ein ausgefülltes Beispiel, für die Beschreibung des JSON. */
  example: { title: 'Zobacz też', body: 'Zapisy — parafia/bierzmowanie\nOgłoszenia — https://example.pl/ogloszenia' }, // i18n-ignore
  label: 'moduleContent.links.label',
  use: 'moduleContent.links.use',
  box: { colSpan: 2, rowSpan: 3 },

  fields: [
    { key: 'title', label: 'moduleContent.links.title', kind: 'line', hint: 'moduleContent.links.titleHint' },
    {
      key: 'body', label: 'moduleContent.links.body', kind: 'text',
      hint: 'moduleContent.links.bodyHint'
    }
  ],

  read,
  hasContent: (c) => c.links.length > 0,

  /*
   * Im Streifen hintereinander, schmal als Liste — und breit als Kacheln
   * nebeneinander, die man trifft, ohne zu zielen: eine breite Kachel voller
   * kurzer Zeilen links und leerer Fläche rechts sähe aus wie ein Versehen.
   */
  shows: (_config, size) =>
    size.height === 'strip' ? t('moduleContent.links.showsStrip')
    : size.width === 'wide' || size.width === 'full' ? t('moduleContent.links.showsWide')
    : t('moduleContent.links.showsList'),

  View: ({ config }) => (
    <>
      {config.title !== '' && <h2 className="wk-card-title">{config.title}</h2>}
      <ul className="wk-card-lines wk-links">
        {config.links.map((one, i) => {
          const to = linkTo(one.path);
          return <li key={i}><a className="wk-link" href={to.href} {...(to.away ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>{one.label}</a></li>;
        })}
      </ul>
    </>
  )
});
