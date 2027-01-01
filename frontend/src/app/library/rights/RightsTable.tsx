/** A table (csv) or a JSON document into the list: which line meets which source, before anything is taken over. */

import { useId, useRef, useState } from 'react';

import { useT } from '../../core/i18n';
import { WorkspaceError } from '../../core/session';
import { JsonPanel } from '../../ui/JsonPanel';
import { ids, str, type Lookup  } from '../libraryKinds';
import { meet, readTable, SAMPLE_CSV, type Meeting, type Table } from './csv';
import { exportRights, readRightsDoc, rightsDescription, tableOf } from './rightsJson';
import type { Choice, Placed } from './run';

const LARGEST = 5_000_000;

export function RightsTable({ works, entries, look, name, onMeeting, onSaid }: {
  readonly works: readonly Placed[]; readonly entries: readonly Placed[]; readonly look: Lookup; readonly name: string;
  readonly onMeeting: (m: Meeting) => void; readonly onSaid: (all: readonly { readonly id: string; readonly part?: string; readonly choice: Choice }[]) => void;
}) {
  const t = useT(), file = useRef<HTMLInputElement>(null), id = useId();
  const [text, setText] = useState(''), [failed, setFailed] = useState<string | null>(null), [read, setRead] = useState<{ table: Table; meeting: Meeting } | null>(null), [taken, setTaken] = useState(false);
  const take = (s: string) => {
    setText(s); setFailed(null); setTaken(false); setRead(null);
    if (s.trim() === '') return;
    const table = readTable(s);
    if (table === null) { setFailed(t('rights.table.noHeading')); return; }
    setRead({ table, meeting: meet(table, works, look) });
  };
  const load = async (f: File | undefined) => { if (f === undefined) return; if (f.size > LARGEST) { setFailed(t('rights.table.tooBig')); return; } take(await f.text()); };
  const title = (l: { readonly cells: Readonly<Record<string, string | undefined>> }): string => l.cells.title ?? l.cells.key ?? l.cells.isbn ?? l.cells.id ?? '—';
  const meetJson = (doc: unknown) => {
    const said = readRightsDoc(doc);
    if ('error' in said) return said;
    const m = meet(tableOf(said), works, look), at = new Map(m.met.map((x) => [x.line.row, x.entry]));
    /* Several lines may speak about parts of one source: only the first meets it as a whole. */
    const parts = said.said.filter((s) => s.part !== undefined);
    for (const s of parts) if (!at.has(s.line.row)) { const one = meet({ ...tableOf(said), lines: [s.line] }, works, look).met[0]; if (one !== undefined) at.set(s.line.row, one.entry); }
    return { said, all: said.said.flatMap((s) => { const e = at.get(s.line.row); return e === undefined ? [] : [{ id: s.part === undefined ? e.id : textOf(e, entries), ...(s.part === undefined ? {} : { part: s.part }), choice: s.choice }]; }) };
  };
  return (
    <details className="rt-table">
      <summary>{t('rights.table.title')}</summary>
      <p className="rt-note">{t('rights.table.says')}</p>
      <div className="wk-actions">
        <button type="button" className="wk-btn wk-btn-quiet" onClick={() => file.current?.click()}>{t('rights.table.file')}</button>
        <button type="button" className="wk-link-btn" onClick={() => take(SAMPLE_CSV)}>{t('rights.table.sample')}</button>
        <input ref={file} type="file" accept=".csv,.tsv,.txt,text/csv" hidden onChange={(e) => { void load(e.target.files?.[0]); e.target.value = ''; }} />
      </div>
      <label className="wk-field" htmlFor={id}><span>{t('rights.table.paste')}</span><textarea id={id} className="rt-csv" rows={4} spellCheck={false} value={text} data-rights-csv="" onChange={(e) => take(e.target.value)} /></label>
      {failed !== null && <p className="wk-error" role="alert">{failed}</p>}
      {read !== null && (
        <div className="wk-note" role="status" data-rights-met={read.meeting.met.length}>
          <p>{t('rights.table.met', { count: read.meeting.met.length, all: read.table.lines.length })}{read.meeting.without.length > 0 && ` ${t('rights.table.without', { count: read.meeting.without.length })}`}</p>
          {read.table.unknown.length > 0 && <p className="rt-note">{t('rights.table.columns', { list: read.table.unknown.join(', ') })}</p>}
          <Fold title={t('rights.table.pairs')} list={read.meeting.met.map((m) => `${m.line.row}. ${title(m.line)} → ${str(m.entry.data, 'title')} (${t(`rights.table.by.${m.by}`)})`)} />
          <Fold title={t('rights.table.none', { count: read.meeting.none.length })} list={read.meeting.none.map((l) => `${l.row}. ${title(l)}`)} />
          <Fold title={t('rights.table.several', { count: read.meeting.several.length })} list={read.meeting.several.map((s) => `${s.line.row}. ${title(s.line)}`)} />
          {taken ? <p>{t('rights.table.taken')}</p> : <div className="wk-actions"><button type="button" className="wk-btn" data-rights-take="" disabled={read.meeting.met.length === 0} onClick={() => { onMeeting(read.meeting); setTaken(true); }}>{t('rights.table.take')}</button></div>}
        </div>
      )}
      <JsonPanel summary={t('rights.json.summary')} lead={<>{t('rights.json.lead')}</>} fileName={`rights-${name.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.json`} exportDoc={() => exportRights(entries, look)} description={rightsDescription}
        preview={(doc) => { const m = meetJson(doc); return 'error' in m ? m : { lines: [t('rights.table.met', { count: m.all.length, all: m.said.said.length })], warnings: m.said.warnings }; }}
        importLabel={t('rights.table.take')}
        onImport={(doc) => { const m = meetJson(doc); if ('error' in m) return Promise.reject(new WorkspaceError(m.error)); onSaid(m.all); return Promise.resolve({ lines: [t('rights.table.taken')], warnings: m.said.warnings }); }} />
    </details>
  );
}

/** A part belongs to the text of the source. */
/** The text of a work: the one beside it, in the same library. */
const textOf = (met: { readonly id: string }, entries: readonly Placed[]): string => {
  const e = entries.find((x) => x.id === met.id);
  return e === undefined || e.kind === 'sourcetext' ? met.id : entries.find((x) => x.kind === 'sourcetext' && x.libraryId === e.libraryId && ids(x.data, 'work').includes(e.id))?.id ?? met.id;
};

const Fold = ({ title, list }: { readonly title: string; readonly list: readonly string[] }) => (list.length === 0 ? null : <details><summary>{title}</summary><ul className="rt-fold">{list.map((x) => <li key={x}>{x}</li>)}</ul></details>);
