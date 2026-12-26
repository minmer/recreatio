/**
 * „LEKTORIUM KAZAŃ" (2026-12-20) — die veröffentlichten Kazania eines Skryptorium: hören, lesen, nach Kirchenjahr, Schrift,
 * Struktur, Hörern und Themen finden (`scriptorium/sermons/RoomCard.tsx`).
 *
 * <b>Warum ein eigener Baustein</b> und nicht „Archiwum tekstów" (`writings`): das Archiv zeigt gewöhnliche Texte eines
 * öffentlichen Bereichs nach den Feldern ihrer Rodzaje; hier stehen Veröffentlichungen — mit Nagranie, Berichtigungen,
 * Gemeinsamem und dem Weg durch eine Struktur. Beide bleiben; das Archiv liest keine Veröffentlichungen.
 *
 * <b>Je Grösse:</b> im Streifen das neueste; als Block die letzten; hoch und im Vollbild der ganze Raum mit Suche und Filtern.
 * Der Zustand steht in der Adresse (`?lo=…&lm=…&ld=…`, `room.ts`): ein Kazanie, ein Augenblick, eine Liste lassen sich verschicken.
 */

import { t } from '../../core/i18n';
import { definePart, text, type RawConfig } from '../part';
import { later } from '../../ui/later';

const RoomCard = later(() => import('../../scriptorium/sermons/RoomCard').then((m) => m.RoomCard));

interface SermonsConfig {
  readonly title: string;
  readonly scriptorium: string;
  /** Womit es beginnt: „nowe", „rok", „czytania", „cykle", „tematy"; der Besucher kann wechseln. */
  readonly view: string;
  readonly series: string;
  readonly kind: string;
  readonly audience: string;
  readonly topic: string;
  /** 2026-12-23 — only texts in this language (`de`); only the days written in this strand of a booklet. */
  readonly lang: string;
  readonly strand: string;
}

export const sermonsPart = definePart<SermonsConfig>({
  kind: 'sermons',
  example: { title: 'Kazania', scriptorium: '<id-skryptorium-publicznego>', view: 'rok', kind: 'rekolekcje', audience: 'dorośli', topic: 'zaufanie', series: 'Ty mnie znasz', lang: 'pl', strand: 'slowa-mszy' }, // i18n-ignore
  label: 'moduleContent.sermons.label',
  use: 'moduleContent.sermons.use',
  box: { colSpan: 6, rowSpan: 5 },

  fields: [
    { key: 'title', label: 'moduleContent.sermons.title', kind: 'line', hint: 'moduleContent.sermons.titleHint' },
    { key: 'scriptorium', label: 'moduleContent.sermons.scriptorium', kind: 'scriptorium' },
    { key: 'view', label: 'moduleContent.sermons.view', kind: 'line', hint: 'moduleContent.sermons.viewHint', optional: true },
    { key: 'kind', label: 'moduleContent.sermons.kind', kind: 'line', hint: 'moduleContent.sermons.kindHint', optional: true },
    { key: 'audience', label: 'moduleContent.sermons.audience', kind: 'line', hint: 'moduleContent.sermons.audienceHint', optional: true },
    { key: 'topic', label: 'moduleContent.sermons.topic', kind: 'line', hint: 'moduleContent.sermons.topicHint', optional: true },
    { key: 'series', label: 'moduleContent.sermons.series', kind: 'line', hint: 'moduleContent.sermons.seriesHint', optional: true },
    { key: 'lang', label: 'sermonArchive.part.lang', kind: 'line', hint: 'sermonArchive.part.langHint', optional: true },
    { key: 'strand', label: 'sermonArchive.part.strand', kind: 'line', hint: 'sermonArchive.part.strandHint', optional: true }
  ],

  read: (raw: RawConfig): SermonsConfig => ({
    title: text(raw, 'title'), scriptorium: text(raw, 'scriptorium'), view: text(raw, 'view'), series: text(raw, 'series'),
    kind: text(raw, 'kind'), audience: text(raw, 'audience'), topic: text(raw, 'topic'),
    lang: text(raw, 'lang'), strand: text(raw, 'strand')
  }),

  hasContent: (c) => c.scriptorium !== '',
  missing: (c) => (c.scriptorium === '' ? t('moduleContent.sermons.missing') : null),

  fullscreen: true,
  shows: (_c, size) => size.height === 'strip' ? t('moduleContent.sermons.showsStrip')
    : size.height === 'tall' ? t('moduleContent.sermons.showsTall')
    : t('moduleContent.sermons.showsBlock'),

  View: ({ config, ctx }) => (
    <RoomCard
      library={config.scriptorium} title={config.title} view={config.view}
      preset={{ kind: config.kind, audience: config.audience, topic: config.topic, series: config.series, lang: config.lang, strand: config.strand }}
      size={ctx.size} whole={ctx.whole === true} prefix={`s${ctx.moduleId.slice(0, 8)}-`}
    />
  )
});
