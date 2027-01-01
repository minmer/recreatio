/** VERSIONS — two wordings side by side; under 48rem one under the other, pair by pair, so that what belongs together stays together. */
import { useMemo } from 'react';

import { useT } from '../../core/i18n';
import { compareTexts, type Bit, type Side } from './compare';

const Bits = ({ bits }: { bits: readonly Bit[] }) => <>{bits.map((b, i) => (b.differs ? <mark key={i} className="ver-diff">{b.text}</mark> : <span key={i}>{b.text}</span>))}</>;

export function CompareView({ a, b, nameA, nameB, langA, langB }: { a: Side; b: Side; nameA: string; nameB: string; langA?: string; langB?: string }) {
  const t = useT(), got = useMemo(() => compareTexts(a, b), [a, b]);
  return (
    <div className="ver-compare" role="group" aria-label={t('versions.compare.title')}>
      <div className="ver-pair ver-pair-head" aria-hidden="true"><span>{nameA}</span><span>{nameB}</span></div>
      {got.rows.map((r, i) => (
        <div key={i} className="ver-pair">
          <p lang={langA || undefined} aria-label={i === 0 ? nameA : undefined}>{r.label !== undefined && <span className="ver-label">{r.label}</span>}<Bits bits={r.a} />{r.a.length === 0 && <span className="ver-fact">{t('versions.compare.missing')}</span>}</p>
          <p lang={langB || undefined} aria-label={i === 0 ? nameB : undefined}><Bits bits={r.b} />{r.b.length === 0 && <span className="ver-fact">{t('versions.compare.missing')}</span>}</p>
        </div>
      ))}
      <p className="ver-fact">{got.how === 'words' ? t('versions.compare.apart', { count: got.apart }) : t(`versions.compare.how.${got.how}`)}</p>
    </div>
  );
}
