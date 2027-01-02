/** The speed of every recording on this device, as one button that shows it: a press takes the next one, after the last the first again. */

import { useT } from '../../core/i18n';
import { mediaRate, nextRate, useRate } from './rate';

export function SpeedButton({ className = 'wk-btn wk-btn-quiet wk-btn-small' }: { readonly className?: string }) {
  const t = useT();
  const [rate, setRate] = useRate();
  const words = (r: number): string => t('cogitaMedia.player.rateValue', { rate: r.toLocaleString(t.locale) });
  const label = `${t('cogitaMedia.player.rate')}: ${words(rate)}`;
  return <button type="button" className={className} onClick={() => setRate(nextRate(mediaRate()))} aria-label={label} title={label} data-speed={rate}>{words(rate)}</button>;
}
