/**
 * 2026-12-11 — DER ARKUSZ ZUM DRUCKEN (die erste Form, SPEC §6.1/§6.6, D20): A4, die Farbe des Zwecks je Phase, die gemeinsamen Daten
 * als Tabelle, je Aufgabe Zeilen für die Rechnung und die Antwort (mit Einheit) — und getrennt der Antwortschlüssel (Formeln,
 * Zwischenwerte, Endwerte, Musterlösungen). Gedruckt wird mit dem Browser („Drukuj" → als PDF speichern), wie der Mszy-Zettel und
 * der Export der Liturgia; `@page` und `@media print` stehen in `worksheet.css`.
 */

import { useT } from '../../core/i18n';
import { Loading } from '../../ui/Loading';
import { TexText } from '../../ui/tex/Tex';
import type { Worksheet } from '../layers/layers';
import { Markup, useCtx } from '../ui';
import { useSheetPlan } from './useSheet';
import { PhaseHead, PurposeLegend } from './WorksheetRun';
import { answerKey, printSheet, sharedValueText, type PrintLine, type PrintTask } from './worksheetModel';
import './worksheet.css';

export interface WorksheetPrintProps {
  readonly worksheet: Worksheet;
  /** `true`: der Antwortschlüssel statt des Blattes. */
  readonly answers: boolean;
  readonly onBack: () => void;
}

export function WorksheetPrint({ worksheet, answers, onBack }: WorksheetPrintProps) {
  const t = useT();
  const { href } = useCtx();
  const { plan } = useSheetPlan(worksheet);
  let body = <Loading />;
  if (plan !== null) body = answers ? <KeySheet worksheet={worksheet} keyPhases={answerKey(plan)} /> : <Sheet sheet={printSheet(plan)} />;
  return (
    <div className="ws-print-page" data-worksheet-print-view={answers ? 'key' : 'sheet'}>
      <div className="ws-print-tools">
        <button type="button" className="wk-link-btn" onClick={onBack}>← {worksheet.name}</button>
        <button type="button" className="wk-btn" onClick={() => window.print()} data-worksheet-print-now="">{t('cogitaWorksheet.print.print')}</button>
        <a className="wk-link-btn" href={answers ? href('arkusze', worksheet.id, 'druk') : href('arkusze', worksheet.id, 'druk', 'klucz')}>
          {answers ? t('cogitaWorksheet.print.openSheet') : t('cogitaWorksheet.print.openKey')}
        </a>
        <span className="cg-muted">{t('cogitaWorksheet.print.howPdf')}</span>
      </div>
      {body}
    </div>
  );
}

function Sheet({ sheet }: { sheet: ReturnType<typeof printSheet> }) {
  const t = useT();
  return (
    <article className="ws-paper" data-worksheet-paper="sheet">
      <header className="ws-paper-head">
        <h1>{sheet.name}</h1>
        {sheet.subject !== undefined && <p className="ws-subject">{sheet.subject}</p>}
        <p className="ws-who">{t('cogitaWorksheet.print.nameLine')}<span className="ws-fill" /> {t('cogitaWorksheet.print.dateLine')}<span className="ws-fill ws-fill-short" /></p>
      </header>
      {sheet.story !== undefined && <section className="ws-story"><Markup text={sheet.story} /></section>}
      {sheet.data.length > 0 && (
        <section className="ws-paper-data">
          <h2>{t('cogitaWorksheet.data.heading')}</h2>
          <table className="ws-data">
            <tbody>
              {sheet.data.map((v, i) => (
                <tr key={`${v.symbol}:${i}`}>
                  <th scope="row"><TexText text={v.symbol} /></th>
                  <td>{v.name}</td>
                  <td className="ws-data-value">{sharedValueText(v)}</td>
                  <td className="cg-muted">{v.note ?? ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
      <PurposeLegend />
      {sheet.phases.map((p) => (
        <section key={p.id} className={`ws-phase ws-purpose-${p.purpose}`} data-worksheet-phase={p.id} data-purpose={p.purpose}>
          <PhaseHead phase={{ id: p.id, name: p.name, purpose: p.purpose, ...(p.intro === undefined ? {} : { intro: p.intro }), tasks: [] }} />
          {p.tasks.map((task) => <PaperTask key={task.id} task={task} />)}
        </section>
      ))}
    </article>
  );
}

function PaperTask({ task }: { task: PrintTask }) {
  const t = useT();
  return (
    <section className="ws-paper-task" data-worksheet-task={task.id}>
      <h3><span className="ws-task-n">{task.n}</span> {task.title || t('cogitaWorksheet.taskN', { n: task.n })}</h3>
      {task.text !== '' && <Markup text={task.text} />}
      {task.hints.length > 0 && (
        <p className="ws-paper-hints">{t('cogitaWorksheet.print.hints')} {task.hints.map((h, i) => <span key={i}><TexText text={h} />{i + 1 < task.hints.length ? ' · ' : ''}</span>)}</p>
      )}
      {task.formula && <AnswerLine line={{ label: t('cogitaWorksheet.run.formula'), prompt: '', unit: '' }} />}
      {task.steps.map((s, i) => <AnswerLine key={i} line={{ ...s, label: s.label || t('cogitaWorksheet.run.stepN', { n: i + 1 }) }} />)}
      {task.space > 0 && <div className="ws-lines" data-lines={task.space}>{Array.from({ length: task.space }, (_, i) => <span key={i} className="ws-line" />)}</div>}
      {task.final !== null && <AnswerLine line={{ ...task.final, label: t('cogitaWorksheet.run.final') }} strong />}
    </section>
  );
}

/** Eine Zeile zum Ausfüllen: was, (die Frage klein), Platz, die Einheit dahinter. */
function AnswerLine({ line, strong = false }: { line: PrintLine; strong?: boolean }) {
  return (
    <p className={strong ? 'ws-answer is-final' : 'ws-answer'}>
      <span className="ws-answer-label">{line.label}{line.prompt !== '' && <small className="ws-answer-prompt"> — <TexText text={line.prompt} /></small>}</span>
      <span className="ws-fill" />
      {line.unit !== '' && <span className="ws-answer-unit">{line.unit}</span>}
    </p>
  );
}

function KeySheet({ worksheet, keyPhases }: { worksheet: Worksheet; keyPhases: ReturnType<typeof answerKey> }) {
  const t = useT();
  return (
    <article className="ws-paper ws-key" data-worksheet-paper="key">
      <header className="ws-paper-head">
        <h1>{t('cogitaWorksheet.print.keyTitle', { name: worksheet.name })}</h1>
        <p className="ws-subject">{t('cogitaWorksheet.print.keyNote')}</p>
      </header>
      {keyPhases.map((p) => (
        <section key={p.id} className={`ws-phase ws-purpose-${p.purpose}`} data-purpose={p.purpose}>
          <header className="ws-phase-head"><span className="ws-chip">{t(`cogitaWorksheet.purpose.${p.purpose}`)}</span><h3>{p.name}</h3></header>
          {p.tasks.map((k) => (
            <section key={k.id} className="ws-paper-task" data-worksheet-key-task={k.id}>
              <h3><span className="ws-task-n">{k.n}</span> {k.title || t('cogitaWorksheet.taskN', { n: k.n })}</h3>
              <dl className="ws-key-values">
                {k.formula !== '' && <div className="ws-key-row"><dt>{t('cogitaWorksheet.run.formula')}</dt><dd><TexText text={k.formula} /></dd></div>}
                {k.steps.map((s, i) => <div key={i} className="ws-key-row"><dt>{s.label || t('cogitaWorksheet.run.stepN', { n: i + 1 })}</dt><dd><TexText text={s.answer || '—'} /></dd></div>)}
                {k.final !== '' && <div className="ws-key-row"><dt>{t('cogitaWorksheet.run.final')}</dt><dd className="ws-key-final"><TexText text={k.final} /></dd></div>}
              </dl>
              {k.solution !== undefined && <div className="ws-key-solution"><Markup text={k.solution} /></div>}
            </section>
          ))}
        </section>
      ))}
    </article>
  );
}
