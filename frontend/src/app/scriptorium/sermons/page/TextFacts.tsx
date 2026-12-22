/**
 * WHOSE TEXT, WHICH LANGUAGE, HOW TRUE — drawn (2026-12-23): the labels readers are told under the title of any text of the archive
 * (`textFacts.ts`): „opracowanie" with its source, the fiction line („Francesco Romano jest postacią literacką"), the language.
 * A `quoted` text is only ever seen by its author (it is never published) and says so.
 */

import { useT } from '../../../core/i18n';
import { WORK_LANGS, type EntryData, type Lookup } from '../../../library/libraryKinds';
import { fictionOf, langOf, originOf } from '../textFacts';
import { Markup } from './SermonViews';

export const langName = (code: string): string => WORK_LANGS.find((l) => l.value === code)?.label ?? code.toUpperCase();

export function TextFactsLine({ data, look, prefix, fallbackLang = '', showLang = true }: { data: EntryData; look: Lookup; prefix: string; fallbackLang?: string; showLang?: boolean }) {
  const t = useT();
  const origin = originOf(data);
  const fiction = fictionOf(data);
  const lang = showLang ? langOf(data, fallbackLang) : '';
  const source = typeof data.source === 'string' ? data.source.trim() : '';
  if (origin === 'own' && fiction === null && lang === '') return null;
  return (
    <div className="sm-pg-facts" data-sermon-facts={origin}>
      {origin === 'adapted' && (
        <div className="sm-pg-fact is-adapted">
          <span className="sm-pg-fact-label">{t('sermonPage.facts.adapted')}</span>
          {source !== '' && <div className="sm-pg-fact-source"><span>{t('sermonPage.facts.source')}</span> <Markup source={source} look={look} prefix={`${prefix}src-`} /></div>}
        </div>
      )}
      {origin === 'quoted' && <p className="sm-pg-fact is-quoted"><span className="sm-pg-fact-label">{t('sermonPage.facts.quoted')}</span> {t('sermonPage.facts.quotedSays')}</p>}
      {fiction !== null && <p className="sm-pg-fact is-fiction" data-sermon-fiction={fiction.kind}><span className="sm-pg-fact-label">{t(`sermonPage.facts.fiction.${fiction.kind}`)}</span>{fiction.note !== '' && <> {fiction.note}</>}</p>}
      {lang !== '' && <p className="sm-pg-fact is-lang"><span className="sm-pg-fact-label">{t('sermonPage.facts.lang')}</span> {langName(lang)}</p>}
    </div>
  );
}
