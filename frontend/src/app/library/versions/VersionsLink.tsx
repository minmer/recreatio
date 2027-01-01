/** VERSIONS — the small way from a quotation, a psalm, a song or an own text to the page of its text. Only while the new sources are tried out. */
import { useTrial } from '../../core/trials';
import { useT } from '../../core/i18n';
import { entryTextPath } from './address';

export function VersionsLink({ entryId, lyrics = false }: { entryId: string; lyrics?: boolean }) {
  const t = useT(), on = useTrial('sources');
  return on ? <p className="lib-rel-where"><a href={entryTextPath(entryId, lyrics)}>{t('versions.link')}</a></p> : null;
}
