/**
 * 0064 — EIN JSON-FACH: Export, Import und daneben die Beschreibung.
 *
 * Dieselbe Gestalt überall — an der Seite, an einem Baustein im Editor, an
 * einem Modul im Bausteinverwalter. Wer eines kennt, kennt alle.
 *
 * <b>Die Beschreibung steht NEBEN dem Import</b>, nicht hinter einem Link: wer
 * ein Dokument einfügt, sieht im selben Blick, wie es aussehen muss und was der
 * Import damit tut. Sie wird aus den Bausteinen erzeugt (`pageJson.ts`) und
 * lässt sich für ein Sprachmodell kopieren.
 *
 * <b>Erst der Plan, dann der Knopf.</b> Was eingefügt ist, wird sofort gelesen
 * und als Liste der Änderungen gezeigt — mit Warnungen. Ausgeführt wird erst
 * auf „Importuj".
 *
 * <b>2026-10-24 — ein Format als Baum</b> (`format`, `core/jsonTree.ts`): über
 * der Beschreibung steht, welche Formate darin stecken (ein Klick springt zum
 * Abschnitt), und ganze Beispiele lassen sich in den Import einsetzen.
 *
 * <b>2026-11-01 — JSON, wie eine KI es schreibt</b> (`core/jsonText.ts`): liest
 * `JSON.parse` ein Dokument nicht, weil ein Wzór einfache Backslashes trägt
 * (`"$\alpha$"`) oder die Antwort im Zaun ```json steht, wird das ausgebessert —
 * und über dem Plan gesagt, wie oft.
 *
 * <b>2026-12-24 (MOTION-ORDER M6)</b> — der Knopf des Imports füllt sich (`WorkButton`): `stage(what, done, total)` gibt mit dem Wort
 * auch die echte Zahl („120 z 400"), sonst die ruhige Schleife; das Wort des Schritts steht neben dem Knopf. Danach ein Haken (900 ms),
 * erst dann das Ergebnis; ein Fehler sagt es auf dem Knopf, ein Tipp versucht es noch einmal.
 *
 * <b>2026-12-26</b> — `only="export"`: nur die linke Hälfte (Cogita nimmt eine Datei auf einer eigenen Seite herein, `cogita/importPage/`).
 */

import { Fragment, useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { WORK_READY, WorkButton, type WorkState } from './WorkButton';

import { readJsonText } from '../core/jsonText';
import { WorkspaceError } from '../core/session';
import { samplesOf, sectionsOf, sectionText, type JsonNode, type JsonSection } from '../core/jsonTree';
import { useT } from '../core/i18n';
import { MessageList } from './MessageList';
import { detect } from '../importPage/formats';
import { describes, holdDocument, IMPORT_ADDRESS, letGo, useHeld } from '../importPage/held';

const NO_PLAN = (): JsonPreview => ({ lines: [], warnings: [] });

/** Room on the import button for a count up to this ("99999 of 99999": a whole world of 20 000 entries). */
const MOST_ITEMS = 99999;

export interface JsonPreview {
  readonly lines: readonly string[];
  readonly warnings: readonly string[];
  /** 2026-12-23 — the preview in named groups (the Scriptorium: new, changed, removed, moved, replaced lists), each folded. */
  readonly groups?: readonly { readonly key: string; readonly title: string; readonly lines: readonly string[] }[];
}

/**
 * 2026-10-24 — WAS IN DIESEM FORMAT STECKT, als Baum (`core/jsonTree.ts`):
 * ein Klick springt zu seinem Abschnitt der Beschreibung. Blätter einer Ebene
 * stehen nebeneinander, damit vierzig Bausteinarten keine vierzig Zeilen sind.
 */
function FormatTree({ sections, onJump }: { sections: readonly JsonSection[]; onJump: (key: string) => void }) {
  const t = useT();
  const below = new Map<string | null, JsonSection[]>();
  for (const s of sections) below.set(s.parent, [...(below.get(s.parent) ?? []), s]);
  const jump = (s: JsonSection) => (
    <button type="button" className="wk-link-btn" onClick={() => onJump(s.node.key)}>{s.node.short ?? s.node.title}</button>
  );
  const leaves = (row: readonly JsonSection[]) => row.map((s, i) => <Fragment key={s.node.key}>{i > 0 && <span aria-hidden="true"> · </span>}{jump(s)}</Fragment>);
  const level = (parent: string | null): ReactNode => {
    const list = below.get(parent) ?? [];
    const rows: (JsonSection | JsonSection[])[] = [];
    for (const s of list) {
      const leaf = (below.get(s.node.key) ?? []).length === 0;
      const last = rows[rows.length - 1];
      if (leaf && Array.isArray(last)) last.push(s);
      else rows.push(leaf ? [s] : s);
    }
    return (
      <ul className="wk-json-tree-list">
        {rows.map((row) => Array.isArray(row) ? (
          <li key={row[0].node.key} className="wk-json-tree-leaves">
            {/* Viele auf einer Ebene (die Arten der Module): zugeklappt, damit der Baum ein Baum bleibt. */}
            {row.length > 12 ? (
              <details className="wk-json-tree-more">
                <summary>{t('ui.json.entries', { count: row.length })}</summary>
                {leaves(row)}
              </details>
            ) : leaves(row)}
          </li>
        ) : (
          <li key={row.node.key}>{jump(row)}{level(row.node.key)}</li>
        ))}
      </ul>
    );
  };
  return (
    <nav className="wk-json-tree" aria-label={t('ui.json.treeLabel')}>
      {level(null)}
    </nav>
  );
}

export function JsonPanel({
  summary, lead, fileName, exportDoc, description, format, preview = NO_PLAN, options, importLabel = '', onImport = async () => NO_PLAN(), note, busy = false, open = false, load, only
}: {
  /** Die Überschrift des Fachs. */
  summary: string;
  /** Ein Satz: was hier exportiert und importiert wird. */
  lead: ReactNode;
  fileName: string;
  exportDoc: () => Promise<unknown> | unknown;
  /** Die Beschreibung als Text — oder, statt dessen, das Format als Baum (`format`). */
  description?: () => string;
  /** 2026-10-24 — das Format als Knoten des Baums: Beschreibung, was darin steckt, ganze Beispiele zum Einsetzen. */
  format?: JsonNode;
  /** Was ein Dokument ändern würde — oder warum es nicht geht. (Fehlt nur mit `only="export"`, wie `importLabel` und `onImport`.) */
  preview?: (doc: unknown) => JsonPreview | { error: string };
  /** Einstellungen des Imports, je nach Dokument. */
  options?: (doc: unknown) => ReactNode;
  importLabel?: string;
  /** `stage(what, done, total)`: what happens now — with the real count when there is one (the button fills to it). */
  onImport?: (doc: unknown, stage: (what: string, done?: number, total?: number) => void) => Promise<JsonPreview>;
  /** Ein Hinweis direkt über dem Knopf — etwa, dass ungespeicherte Änderungen mitgehen. */
  note?: ReactNode;
  busy?: boolean;
  /** Gleich offen — etwa in einem Dialog, der nur dafür da ist. */
  open?: boolean;
  /** 2026-12-11 — noch andere Dateien zum Laden (etwa ein ZIP-Paket): `read` gibt den Text des Dokuments (`null`: nichts). */
  load?: { readonly accept: string; readonly read: (file: File) => Promise<string | null> };
  /** 2026-12-26 — only the export: no field to paste into, no description beside it. */
  only?: 'export';
}) {
  const t = useT();
  const [exported, setExported] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [text, setText] = useState('');
  const [stage, setStage] = useState<string | null>(null);
  /* 2026-12-24 (M6) — the import as its button sees it; the result waits for the tick (`settle`). */
  const [importing, setImporting] = useState<WorkState>(WORK_READY);
  const runs = useRef(0);
  const result = useRef<JsonPreview | null>(null);
  const [done, setDone] = useState<JsonPreview | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [copied, setCopied] = useState<'export' | 'doc' | null>(null);
  const [showDoc, setShowDoc] = useState(true);
  const file = useRef<HTMLInputElement>(null);
  const docBox = useRef<HTMLDivElement>(null);
  const anchor = useId();

  const parsed = useMemo(() => readJsonText(text), [text]);
  /*
   * 2026-11-16 — WÄHREND EINES IMPORTS NICHT NEU PLANEN. Jeder Fortschritt (`stage`) und jede Änderung des Speichers
   * zeichnen das Feld neu; früher plante jedes Neuzeichnen das ganze Dokument noch einmal (ein Werk mit tausend Knoten,
   * je Schritt — Stunden). Während des Imports gilt der Plan von vorher.
   */
  const lastPlan = useRef<ReturnType<typeof preview> | null>(null);
  const plan = stage !== null ? lastPlan.current : parsed !== null && 'value' in parsed ? preview(parsed.value) : null;
  lastPlan.current = plan;
  const repaired = parsed !== null && 'value' in parsed && parsed.repaired > 0
    ? t('ui.json.repaired', { count: parsed.repaired })
    : null;
  /* Der Baum einmal gelesen — nicht bei jedem Tastendruck im Import. Der Text zum Kopieren ist derselbe (`describe`). */
  const sections = useMemo(() => (format === undefined ? [] : sectionsOf(format)), [format]);
  const texts = useMemo(() => sections.map(sectionText), [sections]);
  const doc = useMemo(() => (format !== undefined ? `${texts.join('\n\n')}\n` : description?.() ?? ''), [format, texts, description]);
  const samples = useMemo(() => (format === undefined ? [] : samplesOf(format)), [format]);
  const sectionId = (key: string) => `${anchor}-${key.replace(/[^a-z0-9_-]/gi, '_')}`;

  /* Zum Abschnitt springen — im Kasten der Beschreibung, nicht im ganzen Fenster. */
  const jumpTo = (key: string) => {
    const box = docBox.current;
    const at = box?.querySelector<HTMLElement>(`[id="${sectionId(key)}"]`);
    if (box === null || box === undefined || at === null || at === undefined) return;
    box.scrollTo({ top: box.scrollTop + at.getBoundingClientRect().top - box.getBoundingClientRect().top, behavior: 'smooth' });
  };

  const copy = (what: 'export' | 'doc', value: string) => {
    void navigator.clipboard.writeText(value).then(() => setCopied(what), () => setCopied(null));
  };

  const makeExport = async () => {
    setExporting(true);
    setFailed(null);
    try {
      const value = await exportDoc();
      setExported(JSON.stringify(value, null, 2));
    } catch (e) {
      setFailed(e instanceof WorkspaceError ? e.message : t('ui.json.exportFailed'));
    } finally {
      setExporting(false);
    }
  };

  const download = () => {
    if (exported === null) return;
    const url = URL.createObjectURL(new Blob([exported], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const run = async () => {
    if (parsed === null || !('value' in parsed)) return;
    setFailed(null);
    setDone(null);
    setStage(t('ui.json.importing'));
    runs.current += 1;
    const n = runs.current;
    setImporting({ kind: 'running', run: n });
    try {
      result.current = await onImport(parsed.value, (what, at, total) => {
        setStage(what);
        /* a step without a number keeps the last real one (the fill never falls back to the calm loop in the middle of a run) */
        setImporting((was) => (at !== undefined && total !== undefined && total > 0 ? { kind: 'running', run: n, done: at, total }
          : was.kind === 'running' && was.run === n ? was : { kind: 'running', run: n }));
      });
      setImporting({ kind: 'done', run: n });
    } catch (e) {
      setFailed(e instanceof WorkspaceError ? e.message : e instanceof Error ? e.message : t('ui.json.importFailed'));
      setImporting({ kind: 'failed', run: n });
      setStage(null);
    }
  };
  /* After the tick: what was imported, and the field is empty again (until then the plan stays as it was). */
  const settle = () => {
    const shown = result.current;
    result.current = null;
    setStage(null);
    setImporting(WORK_READY);
    if (shown === null) return;
    setDone(shown);
    setText('');
    setExported(null);
  };

  const working = busy || stage !== null;

  /*
   * The common import page (`importPage/`): a document on its way there is taken by the field that describes its format and can read
   * it — asked again with every drawing, because a part may still be loading what its preview needs.
   */
  const held = useHeld();
  const [took, setTook] = useState(false);
  const box = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    if (held === null || only !== undefined || working || text !== '' || !describes(doc, held.format) || 'error' in preview(held.value)) return;
    letGo(held);
    setText(held.text);
    setDone(null);
    setFailed(null);
    setTook(true);
  });
  useEffect(() => { if (took) box.current?.scrollIntoView({ block: 'nearest' }); }, [took]);
  /* A document that another part takes: said, with the way there. */
  const elsewhere = only === undefined && parsed !== null && 'value' in parsed && plan !== null && 'error' in plan ? detect(parsed.value) : null;
  const goElsewhere = elsewhere !== null && elsewhere.id !== null && !describes(doc, elsewhere.format);

  return (
    <details ref={box} className="wk-fold wk-json" open={open || took || undefined}>
      <summary>{summary}</summary>
      <div className="wk-json-body">
        <p className="wk-hint">{lead}</p>

        <div className={`wk-json-grid${showDoc && only === undefined ? '' : ' is-narrow'}`}>
          <div className="wk-json-io">
            <section className="wk-json-part" aria-label={t('ui.json.export')}>
              <h4 className="wk-json-h">{t('ui.json.export')}</h4>
              <div className="wk-actions">
                <button type="button" className="wk-btn wk-btn-line" disabled={exporting || working} onClick={() => void makeExport()}>
                  {exporting ? t('ui.json.preparing') : exported === null ? t('ui.json.show') : t('ui.json.refresh')}
                </button>
                {exported !== null && (
                  <>
                    <button type="button" className="wk-link-btn" onClick={() => copy('export', exported)}>{copied === 'export' ? t('common.copied') : t('common.copy')}</button>
                    <button type="button" className="wk-link-btn" onClick={download}>{t('ui.json.download')}</button>
                    {only === undefined && <button type="button" className="wk-link-btn" onClick={() => { setText(exported); setDone(null); }}>{t('ui.json.editInImport')}</button>}
                  </>
                )}
              </div>
              {exported !== null && (
                <textarea className="wk-json-text" readOnly rows={10} value={exported} spellCheck={false} aria-label={t('ui.json.exportText')} />
              )}
            </section>

            {only === undefined && <section className="wk-json-part" aria-label={t('ui.json.import')}>
              <h4 className="wk-json-h">{t('ui.json.import')}</h4>
              <textarea
                className="wk-json-text" rows={10} spellCheck={false} value={text} disabled={working}
                placeholder={t('ui.json.placeholder')}
                aria-label={t('ui.json.importText')}
                onChange={(e) => { setText(e.target.value); setDone(null); setFailed(null); }}
              />
              {/* 2026-10-24 — ganze Dokumente zum Einsetzen: was das Format kann, an einem Beispiel, das sich importieren lässt. */}
              {samples.length > 0 && (
                <div className="wk-json-samples">
                  <span className="wk-json-h">{t('ui.json.sample')}</span>
                  <ul>
                    {samples.map((one) => (
                      <li key={one.label}>
                        <button type="button" className="wk-link-btn" disabled={working}
                          onClick={() => { setText(JSON.stringify(one.doc(), null, 2)); setDone(null); setFailed(null); }}>
                          {one.label}
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              <div className="wk-actions">
                <button type="button" className="wk-link-btn" disabled={working} onClick={() => file.current?.click()}>{t('ui.json.loadFile')}</button>
                {text !== '' && <button type="button" className="wk-link-btn" disabled={working} onClick={() => setText('')}>{t('ui.json.clear')}</button>}
                <input
                  ref={file} type="file" accept={load === undefined ? '.json,application/json' : `.json,application/json,${load.accept}`} hidden
                  onChange={(e) => {
                    const one = e.target.files?.[0];
                    e.target.value = '';
                    if (one === undefined) return;
                    if (load !== undefined && !one.name.toLowerCase().endsWith('.json')) {
                      void load.read(one).then((value) => { if (value !== null) { setText(value); setDone(null); setFailed(null); } }, (err: unknown) => setFailed(err instanceof Error ? err.message : t('ui.json.importFailed')));
                      return;
                    }
                    void one.text().then((value) => { setText(value); setDone(null); });
                  }}
                />
              </div>

              {parsed !== null && 'error' in parsed && <p className="wk-error">{t('ui.json.invalid', { error: parsed.error })}</p>}
              {plan !== null && 'error' in plan && <p className="wk-error">{plan.error}</p>}
              {goElsewhere && (
                <button type="button" className="wk-link-btn" data-json-elsewhere=""
                  onClick={() => { if (parsed !== null && 'value' in parsed) holdDocument({ id: elsewhere.id!, format: elsewhere.format, value: parsed.value, text }); window.location.hash = IMPORT_ADDRESS.slice(1); }}>
                  {t('importPage.elsewhere')}
                </button>
              )}

              {plan !== null && !('error' in plan) && parsed !== null && 'value' in parsed && (
                <div className="wk-json-plan" role="status">
                  <p className="wk-json-h">{t('ui.json.changes')}</p>
                  <ul>{plan.lines.map((line, i) => <li key={i}>{line}</li>)}</ul>
                  {(plan.groups ?? []).map((g) => (
                    <details key={g.key} className="wk-json-group" open={g.key === 'removed' || g.key === 'moved' || g.key === 'replaced'}>
                      <summary>{g.title}</summary>
                      <ul>{g.lines.map((line, i) => <li key={i}>{line}</li>)}</ul>
                    </details>
                  ))}
                  {(plan.warnings.length > 0 || repaired !== null) && (
                    <MessageList className="wk-json-warn" lines={[...(repaired === null ? [] : [repaired]), ...plan.warnings]} />
                  )}
                  {options?.(parsed.value)}
                  {note !== undefined && note !== null && <p className="wk-hint">{note}</p>}
                  <div className="wk-actions">
                    <WorkButton label={importLabel} busyLabel={t('ui.json.importing')} counts={MOST_ITEMS} state={importing.kind === 'failed' && failed === null ? WORK_READY : importing} onRun={() => void run()}
                      disabled={busy} onSettled={settle} attrs={{ 'data-json-import': '' }} />
                    {stage !== null && importing.kind === 'running' && <span className="ui-work-said" data-json-stage="">{stage}</span>}
                  </div>
                </div>
              )}

              {/* 2026-11-03 — ein Import, der nicht ging, nennt jedes Element und Feld: eine Zeile je Grund. */}
              {failed !== null && !failed.includes('\n') && <p className="wk-error">{failed}</p>}
              {failed !== null && failed.includes('\n') && (
                <div className="wk-error" role="alert" data-json-failed="">
                  <p>{failed.split('\n')[0]}</p>
                  <MessageList lines={failed.split('\n').slice(1)} />
                </div>
              )}
              {done !== null && (
                <div role="status" className="wk-json-plan">
                  <p className="wk-done">{t('ui.json.imported')}</p>
                  <ul>{done.lines.map((line, i) => <li key={i}>{line}</li>)}</ul>
                  {done.warnings.length > 0 && <MessageList className="wk-json-warn" lines={done.warnings} />}
                </div>
              )}
            </section>}
          </div>

          {only === undefined && <aside className="wk-json-doc" aria-label={t('ui.json.format')}>
            <div className="wk-json-doc-head">
              <h4 className="wk-json-h">{t('ui.json.format')}</h4>
              <button type="button" className="wk-link-btn" onClick={() => copy('doc', doc)}>{copied === 'doc' ? t('ui.json.copiedDoc') : t('ui.json.copyDoc')}</button>
              <button type="button" className="wk-link-btn" aria-expanded={showDoc} onClick={() => setShowDoc(!showDoc)}>{showDoc ? t('ui.json.fold') : t('ui.json.unfold')}</button>
            </div>
            {showDoc && sections.length > 1 && <FormatTree sections={sections} onJump={jumpTo} />}
            {showDoc && (sections.length === 0 ? <pre className="wk-json-pre">{doc}</pre> : (
              <div className="wk-json-pre" ref={docBox}>
                {sections.map((s, i) => (
                  <Fragment key={s.node.key}>{i > 0 ? '\n\n' : ''}<span id={sectionId(s.node.key)} className="wk-json-sec">{texts[i]}</span></Fragment>
                ))}
              </div>
            ))}
          </aside>}
        </div>
      </div>
    </details>
  );
}
