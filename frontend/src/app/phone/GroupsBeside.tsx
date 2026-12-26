/**
 * Die Gruppen eines Menschen neben seinem Namen in der Liste (2026-12-26). Passt nicht jeder Name in die Zeile, sagt die
 * Zahl davor, wie viele es sind; alle stehen im Kopf des Gesprächs (`Connections.tsx`).
 */

import { Icon } from '../chat/ChatKit';
import { useT } from '../core/i18n';
import type { NumberGroup } from './numberGroups';

export function GroupsBeside({ groups }: { groups: readonly NumberGroup[] }) {
  const t = useT();
  if (groups.length === 0) return null;
  const names = groups.map((g) => g.name).join(', ');
  return (
    <span className="ph-item-groups" title={t('phoneSend.linked.inGroups', { names })}>
      <Icon name="users" />{groups.length > 1 && <b>{groups.length}</b>}<span>{names}</span>
    </span>
  );
}
