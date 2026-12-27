import { t } from '../../core/i18n';

/** Die Überschrift eines Platzes: seine Übersetzung, sonst sein Name aus der Vorlage. */
export const slotTitle = (label: string, tr: (key: string) => string = t): string => {
  const key = `liturgy.slots.${label.replace(/\./g, '_')}`, named = tr(key);
  return named === key ? label : named;
};
