/** TAKE INTO ORBIS — the report of a draft in plain words: counts first, the things themselves on demand. */

import { useT } from '../../../core/i18n';
import type { Draft } from '../../transfer/map';
import { detailLine, type Detail, type Line, type Report } from '../../transfer/report';

/** More of one kind stand in the copied report. */
const SHOWN = 200;

function Details({ list }: { readonly list: readonly Detail[] }) {
  return (
    <ul className="aut-list">
      {list.slice(0, SHOWN).map((d) => <li key={d.id}>{detailLine(d)}</li>)}
      {list.length > SHOWN && <li aria-hidden="true">…</li>}
    </ul>
  );
}

function Lines({ where, lines }: { readonly where: 'stays' | 'decide' | 'blocks'; readonly lines: readonly Line<string>[] }) {
  const t = useT();
  return <>{lines.map((l) => (
    /* What concerns the world as a whole says everything in one line. */
    l.count === 1 && l.details[0]!.id === l.code
      ? <p key={l.code} data-tr-line={l.code}>{t(`orbisTransfer.${where}.${l.code}`, { count: 1 })}</p>
      : <details key={l.code} data-tr-line={l.code}><summary>{t(`orbisTransfer.${where}.${l.code}`, { count: l.count })}</summary><Details list={l.details} /></details>
  ))}</>;
}

export function Goes({ report }: { readonly report: Report }) {
  const t = useT();
  return (
    <section className="wk-box aut-box" data-tr-part="goes">
      <h2 className="wk-h2">{t('orbisTransfer.part.goes')}</h2>
      <ul className="aut-list">{report.goes.map((g) => <li key={g.code}>{t(`orbisTransfer.goes.${g.code}`, { count: g.count })}</li>)}</ul>
    </section>
  );
}

export function Blocks({ report }: { readonly report: Report }) {
  return <Lines where="blocks" lines={report.blocks} />;
}

export function Rest({ draft }: { readonly draft: Draft }) {
  const t = useT();
  const { report } = draft;
  return (
    <>
      {report.decide.length > 0 && <section className="wk-box aut-box" data-tr-part="decide"><h2 className="wk-h2">{t('orbisTransfer.part.decide')}</h2><Lines where="decide" lines={report.decide} /></section>}
      {report.stays.length > 0 && <section className="wk-box aut-box" data-tr-part="stays"><h2 className="wk-h2">{t('orbisTransfer.part.stays')}</h2><Lines where="stays" lines={report.stays} /></section>}
      {report.lexicon.length > 0 && (
        <section className="wk-box aut-box" data-tr-part="lexicon">
          <h2 className="wk-h2">{t('orbisTransfer.part.lexicon')}</h2>
          <details><summary>{t('orbisTransfer.lexiconSays', { count: report.lexicon.length })}</summary><Details list={report.lexicon} /></details>
        </section>
      )}
    </>
  );
}
