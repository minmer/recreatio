/**
 * PORZĄDEK (2026-12-20) — viele Kazania auf einmal: Strukturen mit ihren Plätzen und dem Gemeinsamen, darunter die Liste mit
 * Tags für mehrere zugleich — und was fehlt: ein Tag ohne Kazanie, ein Kazanie ohne Tags, Czytania, die niemand erkennt.
 *
 * <code>
 *   Struktur     anlegen (Tage × Hörer), Kazania an ihre Plätze setzen, Gemeinsames am Ganzen oder am Tag schreiben
 *   Liste        filtern, ankreuzen, Tags dazutun oder wegnehmen, an einen Platz setzen, Vorschläge als geprüft merken
 * </code>
 */

import { useMemo, useState } from 'react';

import { useT } from '../../core/i18n';
import { AUDIENCES, SERMON_KINDS, str, tagsOf, type EntryData } from '../../library/libraryKinds';
import type { SaveInput } from '../../library/libraryStore';
import { viewPath } from '../../routes';
import { ask } from '../../ui/dialogs';
import { TagsInput } from '../../ui/TagsInput';
import { dateWords } from '../sermon';
import { patchNode, type WorkModel, type WorkNode } from '../work/workModel';
import { litDayName } from './litDay';
import { sermonsPath } from './modes';
import { askedItself, checkedPatch, uncheckedCount } from './proposals';
import { PictureDrop } from './pictures/SeriesPicture';
import { missingIn, uncheckedIn, type Missing } from './publish';
import { searchText } from './room';
import { SharedForm, usedWords } from './SermonEditors';
import { audienceDimension, audienceLabel, kindLabel, seqOf, sharedAt, variantName, type Sermon } from './sermonModel';
import { addAudience, addExtra, addStep, placeInputs, slotsOf, structureInputs, type NewStructure } from './structure';
import { fold } from './transcript';
import type { SermonDesk } from './useSermonDesk';

export function OrganizeMode({ desk, chosen }: { desk: SermonDesk; chosen: string }) {
  /* Gewählt kann eine Struktur sein — oder ein Kazanie (dann die Struktur, in der es steht). */
  const model = desk.structures.find((m) => m.project.id === chosen) ?? desk.byId.get(chosen)?.places[0]?.model;
  const current = model === undefined ? undefined : desk.structures.find((m) => m.project.id === model.project.id);
  return (
    <div className="sm-organize">
      <Structures desk={desk} current={current} />
      <SermonTable desk={desk} />
    </div>
  );
}

/* -- Strukturen ------------------------------------------------------------------------------------------------ */

function Structures({ desk, current }: { desk: SermonDesk; current: WorkModel | undefined }) {
  const t = useT();
  const [making, setMaking] = useState(false);
  const id = desk.library.libraryId;
  return (
    <section className="sm-structures" aria-label={t('sermons.organize.structures')}>
      <h2 className="wk-h2">{t('sermons.organize.structures')}</h2>
      <div className="sm-structure-list">
        {desk.structures.map((m) => {
          const slots = slotsOf(m);
          const free = slots.filter((s) => s.node.text === null).length;
          const tag = (
            <a key={m.project.id} className={m.project.id === current?.project.id ? 'ui-tag is-on' : 'ui-tag'} href={sermonsPath(id, 'organize', m.project.id === current?.project.id ? '' : m.project.id)} aria-current={m.project.id === current?.project.id ? 'true' : undefined}>
              {str(m.project.data, 'title') || t('common.untitled')} <small>{slots.length - free}/{slots.length}</small>
            </a>
          );
          /* 2026-12-23 — a picture dropped on a structure's row becomes the series' picture (`pictures/SeriesPicture.tsx`). */
          const own = desk.store.own(m.project.id);
          if (!desk.library.writes || own === undefined) return tag;
          return (
            <PictureDrop key={m.project.id} upload={(f) => desk.store.upload(f)} current={m.project.data.picture} onPicture={(picture) => void desk.save([patchNode(own, { picture })])}>
              {tag}
            </PictureDrop>
          );
        })}
        {desk.library.writes && <button type="button" className="wk-btn wk-btn-line wk-btn-small" onClick={() => setMaking(!making)} aria-expanded={making}>{t('sermons.organize.new')}</button>}
      </div>
      {making && <NewForm desk={desk} onDone={(project) => { setMaking(false); if (project !== null) window.location.hash = sermonsPath(id, 'organize', project); }} />}
      {current !== undefined && <StructureBox key={current.project.id} desk={desk} model={current} />}
    </section>
  );
}

const TYPES = ['retreat', 'roraty', 'series'] as const;

function NewForm({ desk, onDone }: { desk: SermonDesk; onDone: (projectId: string | null) => void }) {
  const t = useT();
  const [type, setType] = useState<NewStructure['type']>('retreat');
  const [title, setTitle] = useState('');
  const [parts, setParts] = useState(4);
  const [audiences, setAudiences] = useState<readonly string[]>([]);
  const [busy, setBusy] = useState(false);
  const make = async () => {
    setBusy(true);
    const made = structureInputs({ type, title, parts, audiences, level: t(type === 'series' ? 'sermons.page.part' : 'sermons.organize.day'), dimension: t('sermons.fields.audience') });
    const ok = await desk.save(made.inputs, t('sermons.organize.made'));
    setBusy(false);
    if (ok) onDone(made.projectId);
  };
  return (
    <form className="wk-form sm-new" onSubmit={(e) => { e.preventDefault(); void make(); }}>
      <div className="lib-fields">
        <label className="wk-field"><span>{t('sermons.organize.type')}</span>
          <select value={type} onChange={(e) => { const next = e.target.value as NewStructure['type']; setType(next); setParts(next === 'roraty' ? 20 : 4); }}>{TYPES.map((x) => <option key={x} value={x}>{t(`libraryKinds.projectTypes.${x}`)}</option>)}</select></label>
        <label className="wk-field"><span>{t('common.title')}</span><input value={title} onChange={(e) => setTitle(e.target.value)} /></label>
        <label className="wk-field"><span>{t('sermons.organize.parts')}</span><input type="number" min={1} max={60} value={parts} onChange={(e) => setParts(Math.max(1, Math.min(60, Number(e.target.value) || 1)))} /></label>
      </div>
      <div className="wk-field"><span>{t('sermons.organize.audiences')}</span>
        <TagsInput label={t('sermons.organize.audiences')} value={audiences} options={AUDIENCES} suggestions={usedWords(desk, 'audience')} onChange={setAudiences} /></div>
      <div className="wk-actions">
        <button type="submit" className="wk-btn" disabled={busy || title.trim() === ''}>{t('sermons.organize.make')}</button>
        <button type="button" className="wk-link-btn" onClick={() => onDone(null)}>{t('common.cancel')}</button>
      </div>
    </form>
  );
}

/** Eine Struktur: das Gemeinsame des Ganzen, jeder Tag mit seinen Plätzen, Zusätzliches. */
function StructureBox({ desk, model }: { desk: SermonDesk; model: WorkModel }) {
  const t = useT();
  const [open, setOpen] = useState<string | null>(null);
  const [extra, setExtra] = useState<readonly string[] | null>(null);
  const writes = desk.library.writes;
  const entry = open === null ? undefined : desk.store.own(open);
  const dim = audienceDimension(model);
  const toggle = (id: string) => setOpen(open === id ? null : id);
  const pending = (id: string): number => { const e = desk.store.own(id); return e === undefined ? 0 : uncheckedCount(e.kind, e.data); };

  const remove = async (node: WorkNode) => {
    if (node.children.length > 0) return;
    if (!(await ask({ title: t('sermons.organize.removeTitle', { title: node.title || t('common.untitled') }), body: t('sermons.organize.removeBody'), confirm: t('common.remove'), danger: true }))) return;
    await desk.store.remove(node.id);
  };
  const level = (n: WorkNode): string => { const seq = seqOf(model, n, desk.store); return seq === null ? '' : `${model.levels[n.depth]?.name || t('sermons.page.part')} ${seq[0]}`; };

  const draw = (n: WorkNode) => {
    const held = n.text === null ? undefined : desk.byId.get(n.text);
    const only = tagsOf(desk.store.own(n.id)?.data ?? {}, 'tags');
    const shared = sharedAt({ model, path: [n] }, desk.store).some((s) => s.id === n.id);
    const slot = n.children.length === 0 || n.text !== null;
    return (
      <li key={n.id} className="sm-node" data-sermon-node={n.id}>
        <div className="sm-node-head">
          <span className="sm-node-name">{[level(n), n.variant !== '' ? variantName({ model, node: n }) : n.title].filter((x) => x !== '').join(': ') || t('common.untitled')}{only.length > 0 && <small> {t('sermons.organize.onlyFor', { audience: only.map(audienceLabel).join(', ') })}</small>}</span>
          {slot && (
            <select value={n.text ?? ''} disabled={!writes} aria-label={t('sermons.organize.sermonHere')} className={n.text === null ? 'is-gap' : undefined}
              onChange={(e) => { const text = e.target.value; void desk.save(text === '' ? [patchNode(desk.store.own(n.id)!, { text: '' })] : placeInputs(text, { model, node: n }, desk.structures, desk.store)); }}>
              <option value="">{t('sermons.organize.gap')}</option>
              {n.text !== null && held === undefined && <option value={n.text}>{str(desk.store.get(n.text)?.data ?? {}, 'title') || t('common.untitled')}</option>}
              {desk.sermons.map((s) => <option key={s.id} value={s.id}>{[s.title || t('common.untitled'), s.date].filter(Boolean).join(' · ')}</option>)}
            </select>
          )}
          {held !== undefined && <a className="wk-link" href={sermonsPath(desk.library.libraryId, 'describe', held.id)}>{t('sermons.organize.open')}</a>}
          <button type="button" className={shared || open === n.id ? 'wk-link-btn is-on' : 'wk-link-btn'} aria-expanded={open === n.id} onClick={() => toggle(n.id)}>
            {shared ? t('sermons.organize.sharedHas') : t('sermons.organize.sharedAdd')}{pending(n.id) > 0 && <span className="sm-proposal"> {t('sermons.proposal.count', { count: pending(n.id) })}</span>}
          </button>
          {writes && n.children.length === 0 && n.text === null && <button type="button" className="wk-link-btn lib-danger-link" aria-label={t('common.remove')} onClick={() => void remove(n)}>×</button>}
        </div>
        {open === n.id && entry !== undefined && <SharedForm key={entry.id} desk={desk} entry={entry} readOnly={!writes} />}
        {n.children.length > 0 && <ul>{n.children.map(draw)}</ul>}
      </li>
    );
  };

  return (
    <div className="sm-structure" data-sermon-structure={model.project.id}>
      <p className="wk-actions">
        <button type="button" className="wk-btn wk-btn-line wk-btn-small" aria-expanded={open === model.project.id} onClick={() => toggle(model.project.id)}>
          {t('sermons.organize.sharedWhole')}{pending(model.project.id) > 0 && <span className="sm-proposal"> {t('sermons.proposal.count', { count: pending(model.project.id) })}</span>}</button>
        <a className="wk-link" href={viewPath('scriptorium', desk.library.libraryId, model.project.id)}>{t('sermons.organize.asWork')}</a>
        <a className="wk-link" href={sermonsPath(desk.library.libraryId, 'publish', model.project.id)}>{t('sermons.organize.publish')}</a>
      </p>
      {open === model.project.id && entry !== undefined && <SharedForm key={entry.id} desk={desk} entry={entry} readOnly={!writes} />}
      <ul className="sm-nodes">{model.roots.map(draw)}</ul>
      {writes && !model.fromOutline && (
        <div className="wk-actions">
          <button type="button" className="wk-link-btn" onClick={() => void desk.save(addStep(model, ''))}>{t('sermons.organize.addStep', { level: model.levels[0]?.name || t('sermons.page.part') })}</button>
          <button type="button" className="wk-link-btn" aria-expanded={extra !== null} onClick={() => setExtra(extra === null ? [] : null)}>{t('sermons.organize.addExtra')}</button>
          {dim !== undefined && (
            <select value="" aria-label={t('sermons.organize.addAudience')} onChange={(e) => { if (e.target.value !== '') void desk.save(addAudience(model, e.target.value, t('sermons.fields.audience'))); }}>
              <option value="">{t('sermons.organize.addAudience')}</option>
              {AUDIENCES.filter((a) => !dim.values.some((v) => v.key === a.value)).map((a) => <option key={a.value} value={a.value}>{a.label}</option>)}
            </select>
          )}
        </div>
      )}
      {extra !== null && (
        <div className="wk-form sm-new">
          <div className="wk-field"><span>{t('sermons.organize.extraFor')}</span><TagsInput label={t('sermons.organize.extraFor')} value={extra} options={AUDIENCES} suggestions={usedWords(desk, 'audience')} onChange={setExtra} /></div>
          <button type="button" className="wk-btn" disabled={extra.length === 0} onClick={() => void desk.save([addExtra(model, null, extra, t('sermons.organize.extraTitle', { audience: extra.map(audienceLabel).join(', ') }))]).then((ok) => { if (ok) setExtra(null); })}>{t('common.add')}</button>
        </div>
      )}
    </div>
  );
}

/* -- Die Liste mit Tags für viele ---------------------------------------------------------------------------------- */

type Gap = 'all' | 'unplaced' | Missing;
const GAPS: readonly Gap[] = ['all', 'kinds', 'audience', 'day', 'readings', 'konspekt', 'recording', 'unchecked', 'unplaced'];
const FIELDS = ['kinds', 'audience', 'topics'] as const;

function SermonTable({ desk }: { desk: SermonDesk }) {
  const t = useT();
  const writes = desk.library.writes;
  const [query, setQuery] = useState('');
  const [gap, setGap] = useState<Gap>('all');
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const [shown, setShown] = useState(100);
  const [field, setField] = useState<(typeof FIELDS)[number]>('kinds');
  const [words, setWords] = useState<readonly string[]>([]);
  const missing = useMemo(() => new Map(desk.sermons.map((s) => [s.id, missingIn(s, desk.store)])), [desk.sermons, desk.store]);
  const has = (s: Sermon, g: Gap): boolean => g === 'all' || (g === 'unplaced' ? s.places.length === 0 : missing.get(s.id)!.includes(g));
  const asked = fold(query).split(' ').filter((w) => w !== '');
  const rows = desk.sermons.filter((s) => has(s, gap) && asked.every((w) => searchText(s).includes(w)));
  const on = rows.filter((s) => picked.has(s.id));

  const tagAll = async (add: boolean) => {
    const inputs = on.flatMap((s): SaveInput[] => {
      const had = tagsOf(s.text.data, field);
      const low = words.map((w) => w.toLowerCase());
      const next = add ? [...had, ...words.filter((w) => !had.some((h) => h.toLowerCase() === w.toLowerCase()))] : had.filter((h) => !low.includes(h.toLowerCase()));
      return next.length === had.length ? [] : [patchNode(s.text, { [field]: next })];
    });
    if (await desk.save(inputs, t('sermons.organize.tagged', { count: inputs.length }))) setWords([]);
  };
  const checkAll = () => {
    const inputs = on.flatMap((s) => [s.text, ...s.deliveries]).flatMap((e): SaveInput[] => (uncheckedCount(e.kind, e.data) === askedItself(e.kind, e.data) ? [] : [patchNode(e, checkedPatch(e.kind, e.data) as EntryData)]));
    void desk.save(inputs, t('sermons.organize.checked', { count: on.length }));
  };
  const toggle = (id: string) => setPicked((was) => { const next = new Set(was); if (!next.delete(id)) next.add(id); return next; });

  return (
    <section className="sm-table" aria-label={t('sermons.organize.list')}>
      <h2 className="wk-h2">{t('sermons.organize.list')} <span className="lib-count">{rows.length}</span></h2>
      <div className="lib-toolbar">
        <input type="search" value={query} placeholder={t('sermons.list.search')} aria-label={t('sermons.list.search')} onChange={(e) => setQuery(e.target.value)} />
        <select value={gap} aria-label={t('sermons.organize.gaps')} onChange={(e) => setGap(e.target.value as Gap)}>
          {GAPS.map((g) => <option key={g} value={g}>{g === 'all' ? t('sermons.list.only.all') : g === 'unplaced' ? t('sermons.organize.unplaced') : t(`sermons.missing.${g}`)} ({desk.sermons.filter((s) => has(s, g)).length})</option>)}
        </select>
        {writes && rows.length > 0 && <button type="button" className="wk-link-btn" onClick={() => setPicked(on.length === rows.length ? new Set() : new Set(rows.map((s) => s.id)))}>{on.length === rows.length ? t('sermons.organize.pickNone') : t('sermons.organize.pickAll')}</button>}
      </div>
      {writes && on.length > 0 && (
        <div className="sm-bulk" data-sermon-bulk="">
          <strong>{t('sermons.organize.picked', { count: on.length })}</strong>
          <select value={field} aria-label={t('sermons.organize.field')} onChange={(e) => { setField(e.target.value as (typeof FIELDS)[number]); setWords([]); }}>{FIELDS.map((f) => <option key={f} value={f}>{t(`sermons.fields.${f}`)}</option>)}</select>
          <TagsInput key={field} label={t(`sermons.fields.${field}`)} value={words} options={field === 'kinds' ? SERMON_KINDS : field === 'audience' ? AUDIENCES : undefined} suggestions={field === 'topics' ? desk.topics : usedWords(desk, field)} onChange={setWords} />
          <div className="wk-actions">
            <button type="button" className="wk-btn wk-btn-small" disabled={words.length === 0} onClick={() => void tagAll(true)}>{t('sermons.organize.addTags')}</button>
            <button type="button" className="wk-btn wk-btn-line wk-btn-small" disabled={words.length === 0} onClick={() => void tagAll(false)}>{t('sermons.organize.dropTags')}</button>
            {on.some((s) => uncheckedIn(s) > 0) && <button type="button" className="wk-btn wk-btn-line wk-btn-small" onClick={checkAll}>{t('sermons.proposal.checkAll')}</button>}
          </div>
        </div>
      )}
      {rows.length === 0 ? <p className="wk-empty">{desk.sermons.length === 0 ? t('sermons.list.empty') : t('sermons.list.none')}</p> : (
        <ul className="sm-table-rows">
          {rows.slice(0, shown).map((s) => (
            <li key={s.id} className={picked.has(s.id) ? 'is-picked' : undefined}>
              {writes && <input type="checkbox" checked={picked.has(s.id)} aria-label={s.title || t('common.untitled')} onChange={() => toggle(s.id)} />}
              <div>
                <a className="sm-row-title" href={sermonsPath(desk.library.libraryId, 'describe', s.id)}>{s.title || t('common.untitled')}</a>
                <span className="lib-meta"> {[s.date === '' ? '' : dateWords(s.date, t.lang), s.litDay === '' ? '' : litDayName(s.litDay, s.litTitle), s.readings, ...s.places.map((p) => str(p.model.project.data, 'title'))].filter(Boolean).join(' · ')}</span>
                <p className="ui-tags is-still">{[...s.kinds.map(kindLabel), ...s.audience.map(audienceLabel), ...s.topics].map((w, i) => <span key={`${w}-${i}`} className="ui-tag">{w}</span>)}
                  {missing.get(s.id)!.map((m) => <span key={m} className="sm-missing">{t(`sermons.missing.${m}`)}</span>)}</p>
              </div>
            </li>
          ))}
        </ul>
      )}
      {rows.length > shown && <button type="button" className="wk-link-btn" onClick={() => setShown((n) => n + 100)}>{t('sermons.room.more')}</button>}
    </section>
  );
}
