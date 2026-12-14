/**
 * 2026-12-11 — DER ARKUSZ ZUM DRUCKEN (die erste Form, SPEC §6.1/§6.6, D20): A4, die Farbe des Zwecks je Phase, die gemeinsamen Daten
 * als Tabelle, je Aufgabe Zeilen für die Rechnung und die Antwort (mit Einheit) — und getrennt der Antwortschlüssel (Formeln,
 * Zwischenwerte, Endwerte, Musterlösungen). Gedruckt wird mit dem Browser („Drukuj" → als PDF speichern), wie der Mszy-Zettel und
 * der Export der Liturgia; `@page` und `@media print` stehen in `worksheet.css`.
 *
 * 2026-12-13 (documentation/cogita-workspaces P4) — EIN ARBEITSRAUM auf Papier (`print/workspacePrint.ts`): Auftrag, Material, Methoden,
 * je Aufgabe „braucht"/„mit", ein leeres Heft der Befunde und das Ergebnis; der Schlüssel dazu mit Rückmeldungen, Schlüssen, Werten der
 * Befunde und der Musterlösung. Ein alter Arkusz (ohne die neuen Schlüssel) geht unverändert durch `Sheet` / `KeySheet` wie bisher.
 */

import { useMemo } from 'react';
import { useT } from '../../core/i18n';
import { Loading } from '../../ui/Loading';
import { TexText } from '../../ui/tex/Tex';
import { worksheetJson, type SharedValue, type Worksheet } from '../layers/layers';
import { Markup, useAsyncKeep, useCtx } from '../ui';
import { readWorkspace, type Workspace } from '../workspace/workspace';
import { planWorkspace } from '../workspace/workspacePlan';
import {
  workspaceKey, workspacePrint, type KeyCriteria, type KeyItem, type NameOf, type PaperItem, type PrintNeed, type WorkspaceKey, type WorkspacePrint, type WsPrintTask
} from './print/workspacePrint';
import { PhaseHead, PurposeLegend } from './WorksheetRun';
import { answerKey, cardLookup, planSheet, printSheet, sharedValueText, type PrintLine, type PrintTask } from './worksheetModel';
import { PictureView } from './run/LabBits';
import { cellText } from './run/ResourcesTab';
import './worksheet.css';
import './print/workspacePrint.css';

export interface WorksheetPrintProps {
  readonly worksheet: Worksheet;
  /** `true`: der Antwortschlüssel statt des Blattes. */
  readonly answers: boolean;
  readonly onBack: () => void;
}

/** Dieselbe Saat wie die Nauka und `useSheet.ts`: erzeugte Zahlen sind dieselben wie im Lauf. */
const SEED = 'learn';

/**
 * Die Pläne zum Drucken: der alte (`planSheet` — für einen alten Arkusz der unveränderte Druck) und der des Arbeitsraums, aus denselben
 * Karten wie `useSheetPlan`. Der Arbeitsraum kommt aus den gespeicherten Daten (die Liste reicht nur den alten `Worksheet` herein).
 */
function usePrintPlans(worksheet: Worksheet) {
  const { lib } = useCtx();
  const [cards] = useAsyncKeep(async () => {
    const [bound, set] = await Promise.all([lib.contextCards(worksheet.id, SEED), lib.cards(SEED)]);
    return { bound, base: set.cards };
  }, [lib, lib.revision, worksheet.id]);
  return useMemo(() => {
    if (cards == null) return null;
    const look = cardLookup(lib, cards.bound, cards.base);
    const stored = lib.docs('worksheet').find((e) => e.id === worksheet.id)?.data;
    const ws: Workspace = 'extended' in worksheet ? (worksheet as Workspace) : readWorkspace(worksheet.id, stored ?? worksheetJson(worksheet));
    return { sheet: planSheet(worksheet, look), ws: planWorkspace(ws, look) };
  }, [cards, lib, worksheet]);
}

/** Ein Verweis → ein Name: ein Eintrag (Folie, Turm) mit seiner Beschriftung, ein Dokument (Medium, Grafik, Ablauf) mit seinem Namen. */
function useNameOf(): NameOf {
  const { lib } = useCtx();
  return useMemo(() => (ref: string) => {
    const id = ref.replace(/^@/, '');
    const entity = lib.entity(id) ?? (() => { const e = lib.byImportRef(id, 'entity'); return e === undefined ? undefined : lib.entity(e.id); })();
    if (entity !== undefined) return lib.label(entity);
    for (const kind of ['media', 'graphic', 'flow'] as const) {
      const doc = lib.docs(kind).find((e) => e.id === id) ?? lib.byImportRef(id, kind);
      const name = doc?.data.name;
      if (typeof name === 'string' && name.trim() !== '') return name.trim();
    }
    return id;
  }, [lib, lib.revision]); // eslint-disable-line react-hooks/exhaustive-deps
}

export function WorksheetPrint({ worksheet, answers, onBack }: WorksheetPrintProps) {
  const t = useT();
  const { href } = useCtx();
  const plans = usePrintPlans(worksheet);
  const nameOf = useNameOf();
  let body = <Loading />;
  if (plans !== null) {
    if (answers) {
      const key = workspaceKey(plans.sheet, plans.ws);
      body = key.extended ? <WsKeySheet name={worksheet.name} keyDoc={key} /> : <KeySheet worksheet={worksheet} keyPhases={key.phases} />;
    } else {
      const paper = workspacePrint(plans.sheet, plans.ws, nameOf);
      body = paper.extended ? <WsSheet paper={paper} /> : <Sheet sheet={paper.sheet} />;
    }
  }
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

/* -- Der Arbeitsraum (2026-12-13) ------------------------------------------------------------------------------------------ */

type ExtendedPrint = Extract<WorkspacePrint, { extended: true }>;
type ExtendedKey = Extract<WorkspaceKey, { extended: true }>;

/** „Aufgabe 2 (Bürette), Volumen (aus Aufgabe 1)". */
function useNeedsText(): (needs: readonly PrintNeed[]) => string {
  const t = useT();
  return (needs) => needs.map((n) => (n.kind === 'task' ? t('cogitaWorkspacePrint.sheet.needTask', { n: n.n, title: n.title }) : t('cogitaWorkspacePrint.sheet.needFinding', { name: n.name, n: n.n }))).join(', ');
}

function ValuesTable({ values }: { values: readonly SharedValue[] }) {
  return (
    <table className="ws-data">
      <tbody>
        {values.map((v, i) => (
          <tr key={`${v.symbol}:${i}`}>
            <th scope="row"><TexText text={v.symbol} /></th>
            <td>{v.name}</td>
            <td className="ws-data-value">{sharedValueText(v)}</td>
            <td className="cg-muted">{v.note ?? ''}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Lines({ n }: { n: number }) {
  return <div className="ws-lines" data-lines={n}>{Array.from({ length: n }, (_, i) => <span key={i} className="ws-line" />)}</div>;
}

/** Eine Frage auf Papier: die Stufen wie im alten Druck beschriftet, eine Frage des Inhalts mit ihrer Beschriftung (sonst der Frage). */
function PaperLine({ item }: { item: Extract<PaperItem, { kind: 'line' }> }) {
  const t = useT();
  if (item.role === 'formula') return <AnswerLine line={{ label: t('cogitaWorksheet.run.formula'), prompt: '', unit: '' }} />;
  if (item.role === 'final') return <AnswerLine line={{ label: item.label || t('cogitaWorksheet.run.final'), prompt: item.prompt, unit: item.unit }} strong />;
  if (item.role === 'step') return <AnswerLine line={{ label: item.label || t('cogitaWorksheet.run.stepN', { n: item.index }), prompt: item.prompt, unit: item.unit }} />;
  return <AnswerLine line={item.label === '' ? { label: '', prompt: item.prompt, unit: item.unit } : item} />;
}

function PaperItems({ items }: { items: readonly PaperItem[] }) {
  const t = useT();
  return (
    <>
      {items.map((c, i) => {
        switch (c.kind) {
          case 'text': return <div key={i}>{c.image !== undefined && <PictureView picture={c.image} className="wsp-print-picture" />}{c.text !== '' && <Markup text={c.text} />}</div>;
          case 'line': return <PaperLine key={i} item={c} />;
          case 'resource': return <p key={i} className="wsp-pointer">{t('cogitaWorkspacePrint.sheet.resourceItem', { name: c.name })}</p>;
          case 'slides': return <p key={i} className="wsp-pointer">{t('cogitaWorkspacePrint.sheet.slideItem', { names: c.names.join(', ') })}</p>;
          case 'flow': return <p key={i} className="wsp-pointer">{t('cogitaWorkspacePrint.sheet.flowItem', { name: c.name })}</p>;
          default: return <Lines key={i} n={c.lines} />;
        }
      })}
    </>
  );
}

function WsPaperTask({ task }: { task: WsPrintTask }) {
  const t = useT();
  const needsText = useNeedsText();
  return (
    <section className="ws-paper-task" data-worksheet-task={task.id}>
      <h3><span className="ws-task-n">{task.n}</span> {task.title || t('cogitaWorksheet.taskN', { n: task.n })}</h3>
      {(task.needs.length > 0 || task.uses.length > 0 || task.methods.length > 0) && (
        <p className="wsp-meta">
          {task.needs.length > 0 && <span data-worksheet-needs="">{t('cogitaWorkspacePrint.sheet.needs', { list: needsText(task.needs) })}</span>}
          {task.uses.length > 0 && <span>{t('cogitaWorkspacePrint.sheet.uses', { list: task.uses.join(', ') })}</span>}
          {task.methods.length > 0 && <span>{t('cogitaWorkspacePrint.sheet.usesMethods', { list: task.methods.join(', ') })}</span>}
        </p>
      )}
      {task.image !== undefined && <PictureView picture={task.image} className="wsp-print-picture" />}
      {task.text !== '' && <Markup text={task.text} />}
      {task.orient !== undefined && (
        <dl className="wsp-print-orient" data-workspace-orient="">
          {(['known', 'discover', 'why'] as const).filter((k) => task.orient![k] !== undefined).map((k) => (
            <div key={k}><dt>{t(`cogitaWorkspace.lab.orient.${k}`)}</dt><dd><Markup text={task.orient![k]!} /></dd></div>
          ))}
        </dl>
      )}
      {task.hints.length > 0 && (
        <p className="ws-paper-hints">{t('cogitaWorksheet.print.hints')} {task.hints.map((h, i) => <span key={i}><TexText text={h} />{i + 1 < task.hints.length ? ' · ' : ''}</span>)}</p>
      )}
      <PaperItems items={task.items} />
    </section>
  );
}

function WsSheet({ paper }: { paper: ExtendedPrint }) {
  const t = useT();
  const needsText = useNeedsText();
  const b = paper.brief;
  return (
    <article className="ws-paper wsp-paper" data-worksheet-paper="sheet" data-workspace="">
      <header className="ws-paper-head">
        <h1>{paper.name}</h1>
        {paper.subject !== undefined && <p className="ws-subject">{paper.subject}</p>}
        <p className="ws-who">{t('cogitaWorksheet.print.nameLine')}<span className="ws-fill" /> {t('cogitaWorksheet.print.dateLine')}<span className="ws-fill ws-fill-short" /></p>
      </header>
      {b !== null && (
        <section className="ws-story wsp-brief" data-workspace-brief="">
          <h2>{t('cogitaWorkspacePrint.sheet.brief')}</h2>
          {b.image !== undefined && <PictureView picture={b.image} className="wsp-print-picture wsp-cover" />}
          {b.role !== undefined && <p><strong>{t('cogitaWorkspacePrint.sheet.role')}</strong> {b.role}</p>}
          {b.objective !== undefined && <p><strong>{t('cogitaWorkspacePrint.sheet.objective')}</strong> {b.objective}</p>}
          {b.context !== undefined && <Markup text={b.context} />}
          {b.constraints.length > 0 && <><h3>{t('cogitaWorkspacePrint.sheet.constraints')}</h3><ul>{b.constraints.map((c, i) => <li key={i}><TexText text={c} /></li>)}</ul></>}
          {b.success.length > 0 && <><h3>{t('cogitaWorkspacePrint.sheet.success')}</h3><ul>{b.success.map((c, i) => <li key={i}><TexText text={c} /></li>)}</ul></>}
        </section>
      )}
      {paper.data.length > 0 && (
        <section className="ws-paper-data">
          <h2>{t('cogitaWorksheet.data.heading')}</h2>
          <ValuesTable values={paper.data} />
        </section>
      )}
      {paper.resources.length > 0 && (
        <section className="wsp-resources">
          <h2>{t('cogitaWorkspacePrint.sheet.resources')}</h2>
          {paper.resources.map((r) => (
            <section key={r.id} className="wsp-resource" data-workspace-resource={r.id}>
              <h3>{r.name}</h3>
              {r.opensAfter.length > 0 && <p className="wsp-locked">{t('cogitaWorkspacePrint.sheet.opensAfter', { list: needsText(r.opensAfter) })}</p>}
              {r.text !== undefined && <Markup text={r.text} />}
              {r.values.length > 0 && <ValuesTable values={r.values} />}
              {r.table !== undefined && (
                <table className="ws-data wsp-table">
                  {r.table.columns.length > 0 && <thead><tr>{r.table.columns.map((c, i) => <th key={i} scope="col"><TexText text={c} /></th>)}</tr></thead>}
                  <tbody>{r.table.rows.map((row, i) => <tr key={i}>{row.map((x, j) => <td key={j} className={typeof x === 'number' ? 'ws-data-value' : undefined}>{cellText(x, t.lang)}</td>)}</tr>)}</tbody>
                </table>
              )}
              {r.passage !== undefined && <p className="wsp-pointer">{r.passage.locator === '' ? t('cogitaWorkspacePrint.sheet.passageNoLocator', { work: r.passage.work }) : t('cogitaWorkspacePrint.sheet.passage', { work: r.passage.work, locator: r.passage.locator })}</p>}
              {r.media !== undefined && <p className="wsp-pointer">{t('cogitaWorkspacePrint.sheet.media', { name: r.media })}</p>}
              {r.graphic !== undefined && <p className="wsp-pointer">{t('cogitaWorkspacePrint.sheet.graphic', { name: r.graphic })}</p>}
              {r.slides.length > 0 && <p className="wsp-pointer">{t('cogitaWorkspacePrint.sheet.slides', { names: r.slides.join(', ') })}</p>}
            </section>
          ))}
        </section>
      )}
      {paper.methods.length > 0 && (
        <section className="wsp-methods">
          <h2>{t('cogitaWorkspacePrint.sheet.methods')}</h2>
          {paper.methods.map((m) => (
            <section key={m.id} className="wsp-method" data-workspace-method={m.id}>
              <h3>{m.name}</h3>
              {m.text !== undefined && <Markup text={m.text} />}
              {m.images !== undefined && m.images.map((p, i) => <PictureView key={i} picture={p} className="wsp-print-picture" />)}
              {m.towers.length > 0 && <p className="wsp-pointer">{t('cogitaWorkspacePrint.sheet.towers', { names: m.towers.join(', ') })}</p>}
              {m.sources.length > 0 && <p className="wsp-pointer">{t('cogitaWorkspacePrint.sheet.sources', { list: m.sources.map((s) => (s.locator === '' ? s.work : `${s.work}, ${s.locator}`)).join('; ') })}</p>}
              {m.slides.length > 0 && <p className="wsp-pointer">{t('cogitaWorkspacePrint.sheet.slides', { names: m.slides.join(', ') })}</p>}
              {m.flows.length > 0 && <p className="wsp-pointer">{t('cogitaWorkspacePrint.sheet.flows', { names: m.flows.join(', ') })}</p>}
            </section>
          ))}
        </section>
      )}
      <PurposeLegend />
      {paper.phases.map((p) => (
        <section key={p.id} className={`ws-phase ws-purpose-${p.purpose}`} data-worksheet-phase={p.id} data-purpose={p.purpose}>
          <PhaseHead phase={{ id: p.id, name: p.name, purpose: p.purpose, ...(p.intro === undefined ? {} : { intro: p.intro }), tasks: [] }} />
          {p.tasks.map((task) => <WsPaperTask key={task.id} task={task} />)}
        </section>
      ))}
      {paper.notebook.length > 0 && (
        <section className="wsp-notebook" data-workspace-notebook="">
          <h2>{t('cogitaWorkspacePrint.sheet.notebook')}</h2>
          <p className="ws-paper-hints">{t('cogitaWorkspacePrint.sheet.notebookNote')}</p>
          <table className="ws-data wsp-notebook-table">
            <thead>
              <tr>
                <th scope="col">{t('cogitaWorkspacePrint.sheet.colTask')}</th><th scope="col">{t('cogitaWorkspacePrint.sheet.colFinding')}</th>
                <th scope="col">{t('cogitaWorkspacePrint.sheet.colValue')}</th><th scope="col">{t('cogitaWorkspacePrint.sheet.colUnit')}</th>
              </tr>
            </thead>
            <tbody>
              {paper.notebook.map((f) => (
                <tr key={f.id} data-workspace-finding={f.id}>
                  <td className="ws-data-value">{f.task > 0 ? f.task : ''}</td>
                  <td>{f.name}{f.status !== undefined && <small className="wsp-status" data-workspace-status={f.status}> · {t(`cogitaWorkspace.status.${f.status}`)}</small>}</td>
                  <td className="wsp-write">{f.given ?? ''}{f.statement !== undefined && <small className="wsp-print-statement" data-workspace-statement="">{f.statement}</small>}</td>
                  <td>{f.unit}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
      {paper.deliverable !== null && (
        <section className="wsp-deliverable" data-workspace-deliverable="">
          <h2>{t('cogitaWorkspacePrint.sheet.deliverableTitle', { title: paper.deliverable.title })}</h2>
          {paper.deliverable.needs.length > 0 && <p className="wsp-meta"><span>{t('cogitaWorkspacePrint.sheet.needs', { list: needsText(paper.deliverable.needs) })}</span></p>}
          {paper.deliverable.text !== undefined && <Markup text={paper.deliverable.text} />}
          {paper.deliverable.findings.length > 0 && <p className="wsp-pointer">{t('cogitaWorkspacePrint.sheet.assemble', { list: paper.deliverable.findings.join(', ') })}</p>}
          <PaperItems items={paper.deliverable.items} />
          {paper.deliverable.sections !== undefined && (
            <div className="wsp-sections" data-workspace-sections="">
              {(paper.deliverable.cards ?? []).length > 0 && <p className="wsp-pointer">{t('cogitaWorkspacePrint.sheet.cards', { list: paper.deliverable.cards!.join(', ') })}</p>}
              {paper.deliverable.sections.map((s) => (
                <section key={s.id} className="wsp-section" data-workspace-section={s.id}>
                  <h3>{s.title}</h3>
                  {s.text !== undefined && <Markup text={s.text} />}
                  {(s.min !== undefined || s.max !== undefined) && <p className="ws-paper-hints">{s.min !== undefined && s.max !== undefined ? t('cogitaWorkspacePrint.sheet.cardsBetween', { min: s.min, max: s.max }) : s.min !== undefined ? t('cogitaWorkspacePrint.sheet.cardsMin', { count: s.min }) : t('cogitaWorkspacePrint.sheet.cardsMax', { count: s.max ?? 0 })}</p>}
                  <Lines n={s.lines} />
                </section>
              ))}
            </div>
          )}
          {paper.deliverable.write > 0 && <><p className="ws-answer-label">{t('cogitaWorkspacePrint.sheet.ownText')}</p><Lines n={paper.deliverable.write} /></>}
        </section>
      )}
    </article>
  );
}

/** Eine Zeile des Schlüssels: die Antwort einer Frage, eine Rückmeldung, ein Schluss. */
function KeyItems({ items }: { items: readonly KeyItem[] }) {
  const t = useT();
  const label = (c: Extract<KeyItem, { kind: 'answer' }>) => {
    if (c.role === 'formula') return t('cogitaWorksheet.run.formula');
    if (c.role === 'final') return c.label || t('cogitaWorksheet.run.final');
    if (c.role === 'step') return c.label || t('cogitaWorksheet.run.stepN', { n: c.index });
    return c.label || c.prompt;
  };
  const answers = items.filter((c): c is Extract<KeyItem, { kind: 'answer' }> => c.kind === 'answer');
  const notes = items.filter((c): c is Exclude<KeyItem, { kind: 'answer' }> => c.kind !== 'answer');
  return (
    <>
      {answers.length > 0 && (
        <dl className="ws-key-values">
          {answers.map((c, i) => <div key={i} className="ws-key-row"><dt><TexText text={label(c)} /></dt><dd className={c.role === 'final' ? 'ws-key-final' : undefined}><TexText text={c.answer || '—'} /></dd></div>)}
        </dl>
      )}
      {notes.map((c, i) => (
        <div key={i} className="wsp-key-note" data-workspace-key-note={c.kind}>
          <strong>{c.kind === 'conclusion' ? t('cogitaWorkspacePrint.key.conclusion') : c.when === 'right' ? t('cogitaWorkspacePrint.key.feedbackRight') : c.when === 'wrong' ? t('cogitaWorkspacePrint.key.feedbackWrong') : t('cogitaWorkspacePrint.key.feedback')}</strong>
          <Markup text={c.text} />
        </div>
      ))}
    </>
  );
}

function KeyCriteriaBlock({ criteria }: { criteria: KeyCriteria }) {
  const t = useT();
  return (
    <div className="wsp-key-criteria" data-workspace-key-criteria="">
      <strong>{t('cogitaWorkspacePrint.key.criteria')}</strong> <span className="cg-muted">{criteria.rule}</span>
      <ul>
        {criteria.list.map((k) => (
          <li key={k.id} data-workspace-key-criterion={k.id}>
            <strong>{k.name}</strong>
            {k.required && <small> · {t('cogitaWorkspace.criteria.required')}</small>}
            {k.weight !== 1 && <small className="cg-muted"> · {t('cogitaWorkspacePrint.key.weight', { n: k.weight })}</small>}
            {k.says !== '' && <> — <TexText text={k.says} /></>}
            {k.met !== undefined && <div><small>{t('cogitaWorkspacePrint.key.feedbackRight')}</small> <Markup text={k.met} /></div>}
            {k.unmet !== undefined && <div><small>{t('cogitaWorkspacePrint.key.feedbackWrong')}</small> <Markup text={k.unmet} /></div>}
          </li>
        ))}
      </ul>
    </div>
  );
}

function KeyFindings({ findings }: { findings: ExtendedKey['findings'] }) {
  const t = useT();
  return (
    <dl className="ws-key-values">
      {findings.map((f) => (
        <div key={f.id} className="ws-key-row" data-workspace-key-finding={f.id}>
          <dt>{f.name}</dt>
          <dd><TexText text={f.value === '' ? t('cogitaWorkspacePrint.key.noKey') : f.value} />{f.own && f.value !== '' ? <small className="cg-muted"> ({t('cogitaWorkspacePrint.key.own')})</small> : null}
            {f.statement !== undefined && <span className="wsp-print-statement" data-workspace-key-statement="">{t('cogitaWorkspacePrint.key.statement', { text: f.statement })}</span>}
            {f.statementIfWrong !== undefined && <span className="wsp-print-statement" data-workspace-key-statement-wrong="">{t('cogitaWorkspacePrint.key.statementIfWrong', { text: f.statementIfWrong })}</span>}</dd>
        </div>
      ))}
    </dl>
  );
}

function WsKeySheet({ name, keyDoc }: { name: string; keyDoc: ExtendedKey }) {
  const t = useT();
  return (
    <article className="ws-paper ws-key wsp-paper" data-worksheet-paper="key" data-workspace="">
      <header className="ws-paper-head">
        <h1>{t('cogitaWorksheet.print.keyTitle', { name })}</h1>
        <p className="ws-subject">{t('cogitaWorksheet.print.keyNote')}</p>
      </header>
      {keyDoc.phases.map((p) => (
        <section key={p.id} className={`ws-phase ws-purpose-${p.purpose}`} data-purpose={p.purpose}>
          <header className="ws-phase-head"><span className="ws-chip">{t(`cogitaWorksheet.purpose.${p.purpose}`)}</span><h3>{p.name}</h3></header>
          {p.tasks.map((k) => (
            <section key={k.id} className="ws-paper-task" data-worksheet-key-task={k.id}>
              <h3><span className="ws-task-n">{k.n}</span> {k.title || t('cogitaWorksheet.taskN', { n: k.n })}{k.weight !== 1 && <small className="cg-muted"> · {t('cogitaWorkspacePrint.key.weight', { n: k.weight })}</small>}</h3>
              <KeyItems items={k.items} />
              {k.findings.length > 0 && <KeyFindings findings={k.findings} />}
              {k.solution !== undefined && <div className="ws-key-solution"><Markup text={k.solution} /></div>}
              {k.criteria !== undefined && <KeyCriteriaBlock criteria={k.criteria} />}
            </section>
          ))}
        </section>
      ))}
      {keyDoc.findings.length > 0 && (
        <section className="wsp-notebook">
          <h2>{t('cogitaWorkspacePrint.key.findings')}</h2>
          <KeyFindings findings={keyDoc.findings} />
        </section>
      )}
      {keyDoc.deliverable !== null && (
        <section className="wsp-deliverable">
          <h2>{t('cogitaWorkspacePrint.sheet.deliverableTitle', { title: keyDoc.deliverable.title })}</h2>
          <KeyItems items={keyDoc.deliverable.items} />
          {keyDoc.deliverable.model !== undefined && (
            <div className="ws-key-solution" data-workspace-model="">
              <strong>{t('cogitaWorkspacePrint.key.model')}</strong>
              <Markup text={keyDoc.deliverable.model} />
            </div>
          )}
          {keyDoc.deliverable.criteria !== undefined && <KeyCriteriaBlock criteria={keyDoc.deliverable.criteria} />}
        </section>
      )}
    </article>
  );
}
