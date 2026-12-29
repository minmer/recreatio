/**
 * REFERENCES — THE QUIET LINE BESIDE A REFERENCE of a public collection that leads into one not everybody can read (decision D70). It only
 * says so: saving stays possible, except for the new kinds of the Lexicon (`guard.ts`).
 */

import { useT } from '../core/i18n';
import { loadedStores } from '../library/libraryStore';
import { hiddenNames } from './guard';

/** `value`: what stands in this one field. */
export function HiddenNote({ libraryId, kind = 'entity', field, value, resolve }: {
  readonly libraryId: string; readonly kind?: string; readonly field: string; readonly value: unknown; readonly resolve: (token: string) => string | undefined;
}) {
  const t = useT();
  if (value === undefined || value === null || value === '') return null;
  const names = hiddenNames(libraryId, kind, { [field]: value }, resolve, loadedStores());
  return names.length === 0 ? null : <small className="cg-muted" data-hidden-note="">{t('refs.public.note', { names: names.join(', ') })}</small>;
}
