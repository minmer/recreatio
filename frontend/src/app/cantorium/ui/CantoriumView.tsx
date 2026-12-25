/**
 * 2026-12-25 — THE CANTORIUM (documentation/CANTORIUM.md): the recording studio of an area. This file is the entry of the lazy
 * bundle; the screens are built in this folder.
 */
import type { Who } from '../../core/session';
import { useT } from '../../core/i18n';

export function CantoriumView({ who, trail }: { who: Who; trail: readonly string[] }) {
  const t = useT();
  void who; void trail;
  return <p className="wk-note">{t('cantorium.view.building')}</p>;
}
