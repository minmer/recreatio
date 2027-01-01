/** FORMS — putting an arrangement together: dragging or moving by keys, numbers, headings, instructions, a few own words, texts from the libraries, JSON. */
import { useMemo, useState } from 'react';

import { useT } from '../../core/i18n';
import type { Me } from '../../core/me';
import { lastOrder, moved, nextNumber, patched } from '../../scriptorium/songbook/songbook';
import { useDrag } from '../../scriptorium/songbook/useDrag';
import { scriptoriumFormat } from '../../scriptorium/format';
import type { ScriptoriumImportPlan } from '../../scriptorium/scriptoriumJson';
import { runScriptoriumImport } from '../../scriptorium/work/workImport';
import { WorkspaceError } from '../../core/session';
import { ask, askText } from '../../ui/dialogs';
import { Icon } from '../../ui/icons';
import { JsonPanel, type JsonPreview } from '../../ui/JsonPanel';
import type { OpenLibrary } from '../library';
import { str, type EntryData, type LibEntry } from '../libraryKinds';
import { PassagePick } from '../pick/PickButton';
import type { LibraryStore, SaveInput } from '../libraryStore';
import { useMissingGate, usePlanOnce } from '../MissingLinks';
import type { Ground } from '../versions/load';
import type { Row } from './arrangement';
import { nameOfRow } from './ArrangementView';
import { ALL_FIELDS, formPath, isByDate, passageData, PLACE, placeInput } from './kind';
import { formsDescription } from './guide';
import { sourceWords, useSaid } from './said';
import '../../scriptorium/songbook/songbook.css';

interface Props { readonly me: Me; readonly store: LibraryStore; readonly library: OpenLibrary; readonly project: LibEntry; readonly rows: readonly Row[]; readonly ground: Ground; readonly here: (...rest: string[]) => string }

export default function Arrange({ store, library, project, rows, ground, here }: Props) {
  const t = useT(), byDate = isByDate(project), title = str(project.data, 'title');
  const [busy, setBusy] = useState(false), [failed, setFailed] = useState(''), [said, setSaid] = useState(''), [open, setOpen] = useState<string | null>(null);
  const save = async (inputs: readonly SaveInput[], remove: readonly string[] = []) => {
    if (inputs.length + remove.length === 0) return;
    setBusy(true); setFailed('');
    try { await store.saveAll(inputs, undefined, remove); } catch (e) { setFailed(e instanceof Error ? e.message : t('common.failed')); } finally { setBusy(false); }
  };
  const items = useMemo(() => rows.map((r) => r.item), [rows]);
  const change = (id: string, patch: EntryData) => { const e = store.own(id); if (e !== undefined) void save([patched(e, patch)]); };
  const move = (from: number, to: number) => { void save(moved(items, from, to, store)); setSaid(t('songbook.movedTo', { title: nameOfRow(rows[from]!, ground, t), at: to + 1, n: rows.length })); };
  const drag = useDrag(move), add = (data: EntryData) => save([placeInput(project.id, lastOrder(items) + 1, data)]);
  const number = async () => { const next = renumbered(rows, store); if (next.length > 0 && await ask({ title: t('songbook.numberAll'), body: t('arrangements.arrange.numberAsk'), confirm: t('songbook.numberAll') })) void save(next); };
  return (
    <section className="arr" data-arrange={rows.length}>
      <p className="lit-eyebrow"><a href={here()}>{t('arrangements.arrange.read')}</a></p>
      <header className="brv-head">
        <h1 className="wk-h1"><Kept className="sb-title" value={title} label={t('arrangements.list.name')} onSave={(next) => { if (next !== '') change(project.id, { title: next }); }} /></h1>
        <div className="brv-row">
          <label className="wk-field"><span>{t('arrangements.order.label')}</span><select value={byDate ? 'date' : 'fixed'} disabled={busy} onChange={(e) => change(project.id, { formOrder: e.target.value })}><option value="fixed">{t('arrangements.order.fixed')}</option><option value="date">{t('arrangements.order.date')}</option></select></label>
          <a href={formPath(library.libraryId, project.id, ALL_FIELDS)}>{t('songbook.allFields')}</a>
        </div>
      </header>
      {failed !== '' && <p className="wk-error" role="alert">{failed}</p>}
      {rows.length === 0 && <p className="wk-empty">{t('arrangements.arrange.empty')}</p>}
      <ol className="sb-list" ref={drag.list} data-dragging={drag.from === null ? undefined : ''}>
        {rows.map((row, at) => {
          const name = nameOfRow(row, ground, t);
          return (
            <li key={row.id} data-row={row.id} className={`sb-row${row.block === 'heading' ? ' is-heading' : ''}${drag.from === at ? ' is-held' : ''}${drag.to === at && drag.from !== null && drag.from !== at ? (drag.to > drag.from ? ' is-after' : ' is-before') : ''}`}>
              <button type="button" className="sb-grip" aria-label={t('songbook.drag', { title: name })} title={t('songbook.dragHint')} disabled={busy} {...drag.grip(at)}
                onKeyDown={(e) => { const by = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0; if (by !== 0 && rows[at + by] !== undefined) { e.preventDefault(); move(at, at + by); } }}><Icon name="grip" /></button>
              <Kept key={`${row.id} ${row.number}`} className="sb-number" value={row.number} label={t('songbook.numberOf', { title: name })} onSave={(next) => change(row.id, { number: next })} />
              <span className="sb-words">{row.block === 'heading' ? <strong>{name}</strong> : <a href={here(PLACE, row.id)}>{name}</a>}<small><About row={row} ground={ground} byDate={byDate} /></small></span>
              <button type="button" className="wk-btn wk-btn-quiet sb-more" aria-expanded={open === row.id} aria-label={t('songbook.change', { title: name })} onClick={() => setOpen(open === row.id ? null : row.id)}><Icon name="settings" /></button>
              {open === row.id && <Edit row={row} ground={ground} byDate={byDate} busy={busy} change={(patch) => change(row.id, patch)}
                onRemove={async () => { if (await askText(t('arrangements.arrange.removeAsk', { title: name }))) { setOpen(null); void save([], [row.id]); } }} />}
            </li>
          );
        })}
      </ol>
      <p className="lib-sr" role="status">{said}</p>
      <Add store={store} busy={busy} byDate={byDate} number={nextNumber(items)} onAdd={add} />
      {rows.filter((r) => r.block === 'passage').length > 1 && <button type="button" className="wk-btn wk-btn-quiet" disabled={busy} onClick={() => void number()}>{t('songbook.numberAll')}</button>}
      <Json store={store} library={library} project={project} rows={rows} />
    </section>
  );
}

/** 1, 2, 3 … for the texts; headings, instructions and own words have no number. */
function renumbered(rows: readonly Row[], store: LibraryStore): SaveInput[] {
  let n = 0;
  return rows.flatMap((r) => { const want = r.block === 'passage' || r.block === 'hour' ? String(n += 1) : '', e = store.own(r.id); return e === undefined || r.number === want ? [] : [patched(e, { number: want })]; });
}

/** A small field that saves when one leaves it. */
function Kept({ value, label, className, onSave, long = false }: { value: string; label: string; className?: string; long?: boolean; onSave: (next: string) => void }) {
  const [text, setText] = useState(value), done = () => { if (text.trim() !== value.trim()) onSave(text.trim()); };
  return long ? <textarea rows={3} className={className} value={text} aria-label={label} onChange={(e) => setText(e.target.value)} onBlur={done} />
    : <input className={className} value={text} aria-label={label} onChange={(e) => setText(e.target.value)} onBlur={done} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} />;
}

function About({ row, ground, byDate }: { row: Row; ground: Ground; byDate: boolean }) {
  const t = useT(), day = !byDate ? '' : row.day === '' ? t('arrangements.arrange.everyDay') : row.day;
  if (row.block === 'passage') return <>{day !== '' && `${day} · `}<Stand row={row} ground={ground} /></>;
  return <>{[day, t(row.block === 'gone' ? 'arrangements.place.gone' : row.block === 'hour' ? 'songbook.kinds.hour' : `libraryKinds.formBlocks.${row.block}`)].filter((x) => x !== '').join(' · ')}</>;
}
/** Where it comes from, and whether the words are still the ones that were meant. */
function Stand({ row, ground }: { row: Extract<Row, { block: 'passage' }>; ground: Ground }) {
  const t = useT(), said = useSaid(row.from, ground), from = sourceWords(row.from, ground), state = said?.words.state ?? 'same';
  const says = row.loose === true ? 'arrangements.arrange.loose' : state === 'changed' ? 'arrangements.arrange.changed' : state === 'missing' || state === 'closed' ? 'arrangements.part.closed' : '';
  return <>{from}{says !== '' && <b className="arr-warn">{from === '' ? '' : ' · '}{t(says)}</b>}</>;
}

function Edit({ row, ground, byDate, busy, change, onRemove }: { row: Row; ground: Ground; byDate: boolean; busy: boolean; change: (patch: EntryData) => void; onRemove: () => void }) {
  const t = useT();
  return (
    <div className="sb-edit" data-row-edit="">
      {row.block === 'rubric' || row.block === 'words' ? <label className="wk-field"><span>{t(`libraryKinds.formBlocks.${row.block}`)}</span><Kept long value={row.line} label={t(`libraryKinds.formBlocks.${row.block}`)} onSave={(line) => { if (line !== '') change({ line }); }} /></label>
        : <label className="wk-field"><span>{t('songbook.heading')}</span><Kept value={row.title} label={t('songbook.heading')} onSave={(title) => change({ title })} /></label>}
      {row.block === 'passage' && <Division row={row} ground={ground} busy={busy} change={change} />}
      {byDate && <label className="wk-field"><span>{t('arrangements.arrange.day')}</span><input type="date" value={row.day} disabled={busy} onChange={(e) => change({ day: e.target.value })} /></label>}
      <button type="button" className="wk-btn wk-btn-quiet" disabled={busy} data-row-remove="" onClick={onRemove}>{t('arrangements.arrange.remove')}</button>
    </div>
  );
}
/** The same words may be divided in several ways; which one stands here. */
function Division({ row, ground, busy, change }: { row: Extract<Row, { block: 'passage' }>; ground: Ground; busy: boolean; change: (patch: EntryData) => void }) {
  const t = useT(), said = useSaid(row.from, ground, true), all = said?.words.state === 'same' ? said.words.divisions : [];
  if (all.length < 2) return null;
  return <label className="wk-field"><span>{t('versions.divide.choose')}</span><select value={row.division ?? all[0]!.id} disabled={busy} onChange={(e) => change({ division: e.target.value === all[0]!.id ? '' : e.target.value })}>{all.map((d, i) => <option key={d.id} value={d.id}>{d.title ?? t('versions.divide.given', { n: i + 1 })}</option>)}</select></label>;
}

function Add({ store, busy, byDate, number, onAdd }: { store: LibraryStore; busy: boolean; byDate: boolean; number: string; onAdd: (data: EntryData) => Promise<void> }) {
  const t = useT(), [what, setWhat] = useState<'passage' | 'heading' | 'rubric' | 'words'>('passage'), [text, setText] = useState(''), [day, setDay] = useState('');
  const dated = byDate && day !== '' ? { day } : {}, put = (data: EntryData) => onAdd({ ...data, ...dated });
  return (
    <section className="sb-add" data-arrange-add="">
      <div className="wk-seg" role="group" aria-label={t('songbook.add')}>{(['passage', 'heading', 'rubric', 'words'] as const).map((k) => <button key={k} type="button" className={k === what ? 'wk-seg-opt wk-seg-on' : 'wk-seg-opt'} aria-pressed={k === what} onClick={() => setWhat(k)}>{t(`libraryKinds.formBlocks.${k}`)}</button>)}</div>
      {byDate && <label className="wk-field"><span>{t('arrangements.arrange.dayOr')}</span><input type="date" value={day} onChange={(e) => setDay(e.target.value)} /></label>}
      {what === 'passage' ? <>
        <PassagePick store={store} onCarrier={(from) => { if (!busy) void put({ ...passageData(from), ...(byDate ? {} : { number }) }); }} />
        <p className="brv-quiet">{t('arrangements.arrange.fromReader')}</p>
      </> : (
        <form onSubmit={(e) => { e.preventDefault(); if (text.trim() !== '' && !busy) void put(what === 'heading' ? { block: what, title: text.trim() } : { block: what, line: text.trim() }).then(() => setText('')); }}>
          <label className="wk-field"><span>{t(`libraryKinds.formBlocks.${what}`)}</span>{what === 'heading' ? <input value={text} onChange={(e) => setText(e.target.value)} /> : <textarea rows={3} value={text} onChange={(e) => setText(e.target.value)} />}</label>
          <button type="submit" className="wk-btn" disabled={busy || text.trim() === ''}>{t('songbook.addOne')}</button>
        </form>
      )}
    </section>
  );
}

function Json({ store, library, project, rows }: { store: LibraryStore; library: OpenLibrary; project: LibEntry; rows: readonly Row[] }) {
  const t = useT(), format = scriptoriumFormat(store, library.name, null, library.areaPublic === true), gate = useMissingGate(library.areaPublic === true), plan = usePlanOnce(format.plan);
  return (
    <JsonPanel summary={t('arrangements.json.title')} lead={t('arrangements.json.lead')} fileName={`${t('arrangements.json.file')}.json`}
      exportDoc={() => format.exportDoc([project, ...rows.flatMap((r) => store.own(r.id) ?? [])] as never)} description={formsDescription}
      preview={(doc) => { const p = plan(doc); return 'error' in p ? p : { lines: p.lines, warnings: p.warnings, groups: (p as { groups?: JsonPreview['groups'] }).groups }; }}
      options={(doc) => gate.options(plan(doc))} importLabel={t('library.json.import')}
      onImport={async (doc, stage) => {
        const p = format.plan(doc);
        if ('error' in p) throw new WorkspaceError(p.error);
        gate.guard(p);
        return runScriptoriumImport(store, p as ScriptoriumImportPlan, stage);
      }} />
  );
}
