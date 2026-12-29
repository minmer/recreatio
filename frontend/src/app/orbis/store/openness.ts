/**
 * ORBIS STORE — WHO READS A COLLECTION, as the account's last list of collections says: what everybody reads must not lead into what
 * they cannot (D70). `undefined`: the list does not name it, so nobody can say, and nothing is refused.
 */

import { t } from '../../core/i18n';
import type { AreaRow } from '../../areas/area';
import { listedLibraryRow } from '../../library/library';
import { readByAll } from '../../refs/publicOnly';
import type { LayerId } from '../core/types';

export const readByEverybody = (library: string): boolean | undefined => readByAll(listedLibraryRow(library));

/** Is what is made in this area read by everybody at once? */
export const openArea = (area: AreaRow | undefined): boolean => area !== undefined && area.publicLevel !== 'none';

/** Why a new world in this area cannot lie on that base; `null`: it can. */
export const baseRefused = (area: AreaRow | undefined, base: LayerId, name: string): string | null =>
  (openArea(area) && readByEverybody(base) === false ? `${t('orbisImport.finding.hiddenBase.says', { name })} ${t('orbisImport.finding.hiddenBase.do', { name })}` : null);
