/**
 * 2026-12-11 — STÜCKE, DIE LAUF UND DRUCK TEILEN (die Zwecke der Phasen mit ihrer Farbe, der Kopf einer Phase, die gemeinsamen Daten).
 * 2026-12-13 hierher gezogen (aus `WorksheetRun.tsx`, das sie weiter ausführt): der Arbeitsraum braucht sie in mehreren Reitern, ohne
 * dass ein Reiter den Lauf einbindet, der ihn einbindet.
 */

import { useT } from '../../../core/i18n';
import { TexText } from '../../../ui/tex/Tex';
import type { Phase, SharedValue } from '../../layers/layers';
import { Markup } from '../../ui';
import { PURPOSE_ORDER, sharedValueText } from '../worksheetModel';

/** Die drei Zwecke mit ihrer Farbe (wie im Druck). */
export function PurposeLegend() {
  const t = useT();
  return (
    <ul className="ws-legend" aria-label={t('cogitaWorksheet.purpose.legend')}>
      {PURPOSE_ORDER.map((p) => <li key={p} className={`ws-purpose-${p}`}><span className="ws-swatch" aria-hidden="true" />{t(`cogitaWorksheet.purpose.${p}`)}</li>)}
    </ul>
  );
}

export function PhaseHead({ phase }: { phase: Phase }) {
  const t = useT();
  return (
    <header className="ws-phase-head">
      <span className="ws-chip">{t(`cogitaWorksheet.purpose.${phase.purpose}`)}</span>
      <h3>{phase.name}</h3>
      {phase.intro !== undefined && <div className="ws-intro"><Markup text={phase.intro} /></div>}
    </header>
  );
}

/** Die gemeinsamen Daten des ganzen Arkusz (Stałe i dane): im Lauf aufklappbar, im Druck eine Tabelle. */
export function SharedData({ data, open = false }: { data: readonly SharedValue[]; open?: boolean }) {
  const t = useT();
  if (data.length === 0) return null;
  const table = (
    <table className="ws-data">
      <tbody>
        {data.map((v, i) => (
          <tr key={`${v.symbol}:${i}`}>
            <th scope="row"><TexText text={v.symbol} /></th>
            <td>{v.name}</td>
            <td className="ws-data-value">{sharedValueText(v)}</td>
            {v.note !== undefined && <td className="cg-muted">{v.note}</td>}
          </tr>
        ))}
      </tbody>
    </table>
  );
  return (
    <details className="ws-data-box" open={open} data-worksheet-data={data.length}>
      <summary>{t('cogitaWorksheet.data.title', { count: data.length })}</summary>
      {table}
    </details>
  );
}
