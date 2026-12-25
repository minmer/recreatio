/**
 * 2026-12-25 (Auftrag, Paket 1) — DAS FENSTER EINER GRUPPE ÖFFNEN, von dort, wo die Gruppe steht: die Seite des
 * Bereichs, die Liste der Bereiche, die Einheiten einer Wspólnota. Ein Knopf, kein Link: das Fenster liegt über der
 * Seite, die offen bleibt (`personStore.openGroup`). Ein Gespräch zu zweit und „Tylko ja" sind keine Gruppe —
 * dort steht der Knopf nicht (wer ihn setzt, prüft das).
 */

import { useT } from '../core/i18n';
import { Icon } from '../ui/icons';
import { openGroup } from './personStore';

export function GroupButton({ areaId, name, compact = false, className }: {
  areaId: string | null | undefined;
  name?: string | null;
  /** Nur das Zeichen (in einer Zeile der Liste); die Beschriftung liest der Bildschirmleser. */
  compact?: boolean;
  className?: string;
}) {
  const t = useT();
  if (areaId === null || areaId === undefined || areaId === '') return null;
  const label = name ? t('people.group.openNamed', { name }) : t('people.group.openTitle');
  return compact ? (
    <button type="button" className={`wk-icon-btn${className ? ` ${className}` : ''}`} title={label} aria-label={label}
      data-group-open={areaId} onClick={(e) => { e.stopPropagation(); openGroup(areaId, name); }}>
      <Icon name="users" />
    </button>
  ) : (
    <button type="button" className={className ?? 'wk-btn wk-btn-line'} title={label}
      data-group-open={areaId} onClick={(e) => { e.stopPropagation(); openGroup(areaId, name); }}>
      <Icon name="users" /> {t('people.group.window')}
    </button>
  );
}
