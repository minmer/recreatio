/**
 * THE ONE IMPORT PAGE, `#/workspace/import` (documentation/orbis/ORBIS-ORDER.md section 7): paste or drop one or several documents;
 * it sees itself what each is and where it belongs, and asks only for what is missing. Orbis is taken in here as a whole
 * (`OrbisImport.tsx`), every other format goes on to the import of its part with the document filled in (`Elsewhere.tsx`).
 * The imports of the parts stay as they are.
 */

import { forgetOnLeaving } from '../core/leaving';
import { useEffect, useMemo, useRef, useState, type DragEvent } from 'react';

import { useT } from '../core/i18n';
import { useTrial } from '../core/trials';
import { useKeepPage } from '../core/useKeepPage';
import { PageHeader } from '../ui/PageHeader';
import { isLexicon, orbisPack, readDocuments, stepsOf, type Doc, type Put, type Step } from './documents';
import { Elsewhere } from './Elsewhere';
import { readText } from './formats';
import { heldNow, letGo, setLeft } from './held';
import OrbisImport from './OrbisImport';
import { Problem } from './parts';
import './importPage.css';

/* What was put in stays while one looks at another page: in memory only, and only until it is cleared. */
let kept: readonly Put[] = [];
/* The imports of the sequence that are through (or opened at their part). */
let through: ReadonlySet<string> = new Set();

export default function ImportPage() {
  const t = useT();
  const [put, setPut] = useState<readonly Put[]>(() => {
    const held = heldNow();
    return held !== null && !kept.some((p) => p.text === held.text) ? [...kept, { name: '', text: held.text }] : kept;
  });
  const [draft, setDraft] = useState('');
  const [adding, setAdding] = useState(false);
  useKeepPage(put.length > 0 || draft !== '');
  const [over, setOver] = useState(false);
  const [chosen, setChosen] = useState<string | null>(null);
  const [done, setDone] = useState(through);
  const file = useRef<HTMLInputElement>(null);

  /* A document held for this page is taken in; one still on its way to a part is dropped, the person is here to choose again. */
  useEffect(() => { letGo(); }, []);
  useEffect(() => { kept = put; }, [put]);

  const docs = useMemo(() => readDocuments(put), [put]);
  const steps = useMemo(() => stepsOf(docs), [docs]);
  const open1 = (step: Step) => !done.has(step.key);
  const at = steps.find((s) => s.key === chosen) ?? steps.find(open1) ?? steps[steps.length - 1];
  const rest = steps.filter(open1).length;
  useEffect(() => { through = done; setLeft(steps.length > 1 ? rest : 0); }, [done, rest, steps.length]);
  const mark = (key: string, is: boolean) => { setDone((was) => { const next = new Set(was); if (is) next.add(key); else next.delete(key); return next; }); setChosen(key); };
  const faulty = docs.filter((d) => d.fault !== null);

  const add = (more: readonly Put[]) => {
    if (more.length === 0) return;
    setPut((was) => [...was, ...more.filter((m) => !was.some((p) => p.text === m.text && p.name === m.name))]);
    setDraft('');
    setAdding(false);
    setChosen(null);
  };
  /* 2026-12-31 (behind the switch) — a ZIP with the text of a book and its pictures: the text goes the ordinary way, the pictures wait for it. */
  const packs = useTrial('sources');
  const unpack = async (f: File): Promise<Put | Put[]> => {
    const orbis = await orbisPack(f);
    if (orbis !== null) return orbis;
    if (!packs) return { name: f.name, text: '' };
    try { const { openTextPack } = await import('../library/figures/importPictures'); return { name: f.name, text: await openTextPack(f) }; }
    catch (e) { return { name: f.name, text: '', why: e instanceof Error ? e.message : '' }; }
  };
  const files = async (list: readonly File[]) => {
    add((await Promise.all(list.map(async (f) => (/\.zip$/i.test(f.name) ? unpack(f) : { name: f.name, text: await f.text() })))).flat());
  };
  const clear = () => { setPut([]); setDraft(''); setChosen(null); setDone(new Set()); };

  const hasFiles = (e: DragEvent) => [...e.dataTransfer.types].includes('Files');
  const open = put.length === 0 || adding;

  return (
    <div className="wk-narrow ui-page imp" data-imp="">
      <PageHeader title={t('importPage.title')} meta={t('importPage.lede')} />

      {put.length > 0 && (
        <section className="wk-box imp-box" aria-label={t('importPage.documents')}>
          {/* Many documents: folded, so that what happens next is in sight. */}
          <details open={docs.length <= 3 || faulty.length > 0}>
          <summary>{t('importPage.documentsCount', { count: docs.length })}</summary>
          <ul className="imp-docs">
            {/* A file with a list of documents is named once. */}
            {docs.map((d, i) => (d.name !== '' && docs.findIndex((o) => o.name === d.name) < i ? null : (
              <li key={i} data-imp-doc={d.id ?? d.fault}>
                <span><strong>{d.name === '' ? t('importPage.pasted', { n: i + 1 }) : d.name}</strong> <small>{d.id === null ? t('importPage.notRead') : kindWords(t, d)}</small></span>
              </li>
            )))}
          </ul>
          </details>
          <div className="wk-actions">
            {!adding && <button type="button" className="wk-link-btn imp-tap" onClick={() => setAdding(true)}>{t('importPage.addMore')}</button>}
            <button type="button" className="wk-link-btn imp-tap" onClick={clear} data-imp-clear="">{t('importPage.clear')}</button>
          </div>
        </section>
      )}

      {open && (
        <section
          className={`wk-box imp-box imp-drop${over ? ' is-over' : ''}`} aria-label={t('importPage.choose')}
          onDragOver={(e) => { if (hasFiles(e)) { e.preventDefault(); setOver(true); } }} onDragLeave={() => setOver(false)}
          onDrop={(e) => { if (!hasFiles(e)) return; e.preventDefault(); setOver(false); void files([...e.dataTransfer.files]); }}
        >
          <label className="wk-field">
            <span>{t('importPage.paste')}</span>
            <textarea
              className="wk-json-text" rows={6} spellCheck={false} value={draft} placeholder={t('importPage.pasteHere')} data-imp-text=""
              onChange={(e) => setDraft(e.target.value)}
              onPaste={(e) => {
                /* A whole document pasted into the empty field is read at once. */
                const pasted = e.clipboardData.getData('text');
                const read = draft.trim() === '' ? readText(pasted) : null;
                if (read !== null && !('fault' in read)) { e.preventDefault(); add([{ name: '', text: pasted }]); }
              }}
            />
          </label>
          <div className="wk-actions">
            <button type="button" className="wk-btn imp-main" disabled={draft.trim() === ''} onClick={() => add([{ name: '', text: draft }])} data-imp-read="">{t('importPage.read')}</button>
            <button type="button" className="wk-btn wk-btn-line imp-tap" title={t('importPage.dropHint')} onClick={() => file.current?.click()}>{t('importPage.files')}</button>
            <input ref={file} type="file" multiple accept=".json,.txt,application/json,.zip" hidden onChange={(e) => { const list = [...(e.target.files ?? [])]; e.target.value = ''; void files(list); }} />
          </div>
        </section>
      )}

      {faulty.length > 0 && (
        <section className="imp-errors" role="alert" data-imp-faults="">
          {faulty.map((d) => <Problem key={docs.indexOf(d)} {...faultWords(t, d, docs.indexOf(d) + 1)} />)}
        </section>
      )}
      {docs.some((d) => d.repaired > 0) && <p className="wk-note" role="status">{t('importPage.repaired')}</p>}

      {steps.length > 1 && (
        <section className="wk-box imp-box" aria-label={t('importPage.steps.title')} data-imp-steps="">
          <h2 className="wk-h2">{t('importPage.steps.title')}</h2>
          <p>{t('importPage.steps.says', { count: steps.length })}</p>
          <ol className="imp-steps">
            {steps.map((step) => (
              <li key={step.key} data-imp-step={done.has(step.key) ? 'done' : step === at ? 'now' : 'later'}>
                <button type="button" className="imp-step" aria-current={step === at ? 'step' : undefined} onClick={() => setChosen(step.key)}>
                  <span>{stepWords(t, step)}</span>
                  <small>{t(done.has(step.key) ? 'importPage.steps.done' : step === at ? 'importPage.steps.now' : 'importPage.steps.later')}</small>
                </button>
              </li>
            ))}
          </ol>
          {rest === 0 && <p className="wk-done" role="status">{t('importPage.steps.all')}</p>}
        </section>
      )}
      {at !== undefined && <One key={at.key} step={at} steps={steps} done={done} mark={mark} choose={setChosen} />}
    </div>
  );
}

const kindWords = (t: ReturnType<typeof useT>, d: Doc): string => (isLexicon(d) ? t('importPage.lexicon.kind') : t(`importPage.kind.${d.id!}`));

/** What one step brings, in a line. */
function stepWords(t: ReturnType<typeof useT>, step: Step): string {
  if (step.kind === 'orbis') {
    const world = step.said.world?.title || step.said.handle || '';
    if (step.said.base !== null) return t('importPage.steps.layer', { name: world });
    return t(step.said.world !== null ? 'importPage.steps.world' : 'importPage.steps.towers', { name: world });
  }
  const value = step.doc.value as { name?: unknown; title?: unknown };
  /* "Lexicon: Light" says it all. */
  if (isLexicon(step.doc) && typeof value.name === 'string') return value.name;
  const name = typeof value.name === 'string' ? value.name : typeof value.title === 'string' ? value.title : '';
  return name === '' ? t(`importPage.kind.${step.doc.id!}`) : `${t(`importPage.kind.${step.doc.id!}`)}: ${name}`;
}

function One({ step, steps, done, mark, choose }: {
  readonly step: Step; readonly steps: readonly Step[]; readonly done: ReadonlySet<string>; readonly mark: (key: string, is: boolean) => void; readonly choose: (key: string) => void;
}) {
  const t = useT();
  const waiting = useMemo(() => (step.kind === 'doc' ? { id: step.doc.id!, format: step.doc.format, value: step.doc.value, text: step.doc.text } : null), [step]);
  const texts = useMemo(() => (step.kind === 'orbis' ? step.texts : []), [step]);
  const after = steps.find((s) => s.key !== step.key && !done.has(s.key));
  const next = after === undefined ? undefined : { label: t('importPage.steps.next', { what: stepWords(t, after) }), run: () => { choose(after.key); window.scrollTo(0, 0); } };
  return waiting === null
    ? <OrbisImport texts={texts} along={step.kind === 'orbis' ? step.along : undefined} next={next} onImported={() => mark(step.key, true)} onUndone={() => mark(step.key, false)} />
    : <Elsewhere doc={waiting} onOpened={() => mark(step.key, true)} />;
}

export function faultWords(t: ReturnType<typeof useT>, d: Doc, n: number): { place: string; says: string; todo: string } {
  return {
    place: d.name === '' ? t('importPage.pasted', { n }) : d.name,
    says: t(`importPage.fault.${d.fault!}.says`, { detail: d.detail }),
    todo: t(`importPage.fault.${d.fault!}.do`)
  };
}

/* Leaving the account (core/leaving.ts). */
forgetOnLeaving(() => {
  kept = []; through = new Set();
});
