/**
 * „GALERIA KAZAŃ" (2026-12-28) — published sermons for whoever comes by and does not search: one large, with its picture and the recording at one
 * press, the others as a gallery (`scriptorium/sermons/showcase/Showcase.tsx`).
 *
 * <b>Why a module of its own</b> beside the Lektorium (`sermons`): that one is a reading room, it begins with a search field and a list. This one
 * begins with a sermon. Both read the same published things through the same way and open a sermon under the same address; they may stand on one page.
 */

import { t } from '../../core/i18n';
import { groupOf, countOf, type ShowGroup } from '../../scriptorium/sermons/showcase/showcaseSettings';
import { later } from '../../ui/later';
import { text, type RawConfig } from '../part';
import { textPart, texts, withTexts } from './partTexts';

const Showcase = later(() => import('../../scriptorium/sermons/showcase/Showcase').then((m) => m.Showcase));

interface ShowcaseConfig {
  readonly title: string;
  readonly scriptorium: string;
  /** The one that stands large; empty: the newest. */
  readonly sermon: string;
  readonly group: ShowGroup;
  readonly count: number;
  readonly kind: string;
  readonly audience: string;
  readonly topic: string;
  readonly series: string;
  readonly lang: string;
  readonly strand: string;
}

const line = (key: string, says: string) => withTexts({ key, shape: 'line' } as const, texts({ says }));

export const sermonShowcasePart = textPart<ShowcaseConfig>(texts({ label: 'sermonShowcase.label', use: 'sermonShowcase.use' }), {
  kind: 'sermon-showcase',
  box: { colSpan: 6, rowSpan: 5 },
  example: { title: 'Kazania', scriptorium: '<id-skryptorium-publicznego>', sermon: 'Światło w oknie', group: 'cykle', count: '9', kind: 'rekolekcje', audience: 'dorośli', topic: 'zaufanie', series: 'Droga przez most', lang: 'pl', strand: 'slowa-mszy' }, // i18n-ignore
  fields: [],
  extra: [
    line('title', 'sermonShowcase.says.title'), line('scriptorium', 'sermonShowcase.says.scriptorium'), line('sermon', 'sermonShowcase.says.sermon'),
    line('group', 'sermonShowcase.says.group'), line('count', 'sermonShowcase.says.count'),
    line('kind', 'sermonShowcase.says.kind'), line('audience', 'sermonShowcase.says.audience'), line('topic', 'sermonShowcase.says.topic'),
    line('series', 'sermonShowcase.says.series'), line('lang', 'sermonShowcase.says.lang'), line('strand', 'sermonShowcase.says.strand')
  ],
  Editor: later(() => import('./sermonShowcaseEditor').then((m) => m.SermonShowcaseEditor)),

  read: (raw: RawConfig): ShowcaseConfig => ({
    title: text(raw, 'title'), scriptorium: text(raw, 'scriptorium'), sermon: text(raw, 'sermon'), group: groupOf(text(raw, 'group')), count: countOf(text(raw, 'count')),
    kind: text(raw, 'kind'), audience: text(raw, 'audience'), topic: text(raw, 'topic'), series: text(raw, 'series'), lang: text(raw, 'lang'), strand: text(raw, 'strand')
  }),

  hasContent: (c) => c.scriptorium !== '',
  missing: (c) => (c.scriptorium === '' ? t('sermonShowcase.missing') : null),

  fullscreen: true,
  shows: (_c, size) => t(size.height === 'strip' ? 'sermonShowcase.shows.strip' : size.height === 'tall' ? 'sermonShowcase.shows.tall' : 'sermonShowcase.shows.block'),

  View: ({ config, ctx }) => (
    <Showcase library={config.scriptorium} title={config.title} sermon={config.sermon} group={config.group} count={config.count}
      preset={{ kind: config.kind, audience: config.audience, topic: config.topic, series: config.series, lang: config.lang, strand: config.strand }}
      size={ctx.size} whole={ctx.whole === true} prefix={`g${ctx.moduleId.slice(0, 8)}-`} />
  )
});
