/**
 * THE ARCHIVE FIELDS OF A TEXT, WRITTEN (2026-12-23) — in the text editor (`TextForm.tsx`): building block or not, whose text it is
 * (own · adapted with its source · quoted, never published), fiction with its line for readers, language, its own picture, and
 * the marks in the body: the strand of each heading and the plan point of each paragraph (`marks.ts`). A structure's picture and
 * strands are written in its data (`ArchiveProjectFields`).
 */

import { useMemo } from 'react';

import { useT } from '../../../core/i18n';
import { ids, kindOf, str, type EntryData, type LibEntry } from '../../../library/libraryKinds';
import type { LibraryStore } from '../../../library/libraryStore';
import { WritingArea } from '../../WritingTools';
import { flatPlan } from '../blocks';
import { pictureOfText, readPicture } from '../picture';
import { SeriesPicture } from '../pictures/SeriesPicture';
import { placesOf } from '../sermonModel';
import { strandsOf, type Strand } from '../strands';
import { originOf } from '../textFacts';
import { headingLines, paragraphLines, setHeadingStrand, setParagraphPoint } from './marks';

/** The fields drawn here (the generic field list skips them). */
export const ARCHIVE_TEXT_FIELDS: readonly string[] = ['use', 'origin', 'source', 'fiction', 'fictionNote', 'lang', 'picture'];

/** Languages offered first; any code may be written. */
const LANGS = ['pl', 'de', 'en', 'la', 'it', 'fr', 'es', 'uk'] as const;

const fieldOf = (key: string) => kindOf('text')!.fields.find((f) => f.key === key)!;

export function ArchiveFields({ store, entry, data, set, readOnly }: { store: LibraryStore; entry: LibEntry; data: EntryData; set: (patch: EntryData) => void; readOnly: boolean }) {
  const t = useT();
  const origin = originOf(data);
  const fiction = str(data, 'fiction');
  const places = placesOf(entry.id, store);
  const own = readPicture(data);
  const inherited = own === null ? pictureOfText({ ...entry, data }, places, store) : null;
  const langHere = places.map((p) => str(p.model.project.data, 'lang')).find((l) => l !== '') ?? '';
  const select = (key: 'origin' | 'fiction') => {
    const field = fieldOf(key);
    return (
      <label className="wk-field lib-field">
        <span>{field.label}</span>
        <select value={str(data, key)} disabled={readOnly} onChange={(e) => set({ [key]: e.target.value })} data-archive-field={key}>
          <option value="">—</option>
          {(field.options ?? []).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      </label>
    );
  };

  return (
    <div className="sa-fields" data-archive-fields="">
      <div className="lib-fields">
        {select('origin')}
        {select('fiction')}
        {fiction !== '' && (
          <label className="wk-field lib-field is-wide">
            <span>{fieldOf('fictionNote').label}</span>
            <input value={str(data, 'fictionNote')} disabled={readOnly} placeholder={t(`sermonArchive.fields.fictionNoteHint.${fiction === 'story' ? 'story' : 'character'}`)} onChange={(e) => set({ fictionNote: e.target.value })} data-archive-field="fictionNote" />
          </label>
        )}
        <label className="wk-field lib-field">
          <span>{fieldOf('lang').label}</span>
          <input value={str(data, 'lang')} disabled={readOnly} list="sa-langs" inputMode="text" autoCapitalize="none" placeholder={langHere} onChange={(e) => set({ lang: e.target.value.trim().toLowerCase() })} data-archive-field="lang" />
          <datalist id="sa-langs">{LANGS.map((l) => <option key={l} value={l} />)}</datalist>
        </label>
        <label className="wk-field lib-field sa-check">
          <input type="checkbox" checked={str(data, 'use') === 'block'} disabled={readOnly} onChange={(e) => set({ use: e.target.checked ? 'block' : '' })} data-archive-field="use" />
          <span>{t('sermonArchive.fields.block')}</span>
        </label>
      </div>
      {origin === 'quoted' && <p className="wk-warn" role="note">{t('sermonArchive.fields.quotedNote')}</p>}
      {(origin !== 'own' || str(data, 'source') !== '') && (
        <div className="wk-field lib-field is-wide">
          <span>{fieldOf('source').label}</span>
          <WritingArea store={store} value={str(data, 'source')} readOnly={readOnly} min={80} placeholder={t('sermonArchive.fields.sourceHint')} onChange={(next) => set({ source: next })} />
        </div>
      )}
      <div className="sa-picture-field">
        <span className="sa-field-label">{fieldOf('picture').label}</span>
        {own !== null
          ? <SeriesPicture at={{ picture: own, owner: entry.id, level: 'text' }} size="card" openFile={(ref) => store.openFile(ref)} {...(readOnly ? {} : { onSet: (_owner: string, picture: Record<string, unknown> | null) => set({ picture: picture ?? '' }) })} title={str(data, 'title')} />
          : (
            <>
              {inherited !== null && (
                <div className="sa-inherited">
                  <SeriesPicture at={inherited} size="thumb" openFile={(ref) => store.openFile(ref)} />
                  <p className="lib-meta">{t('sermonArchive.fields.inherited', { owner: str(store.get(inherited.owner)?.data ?? {}, 'title') || t('common.untitled') })}</p>
                </div>
              )}
              {!readOnly && <SeriesPicture at={null} size="card" openFile={(ref) => store.openFile(ref)} onSet={(_owner, picture) => set({ picture: picture ?? '' })} title={str(data, 'title')} />}
            </>
          )}
      </div>
      <BodyMarks store={store} entry={entry} data={data} set={set} readOnly={readOnly} />
    </div>
  );
}

/** The strands this text may use: of the structures it stands in and of its project. */
function strandsFor(store: LibraryStore, entry: LibEntry, data: EntryData): Strand[] {
  const projects = [...placesOf(entry.id, store).map((p) => store.get(p.model.project.id) ?? p.model.project), ...ids(data, 'project').map((id) => store.get(id)).filter((e): e is LibEntry => e !== undefined)];
  const out = new Map<string, Strand>();
  for (const p of projects) for (const s of strandsOf(p.data)) if (!out.has(s.key)) out.set(s.key, s);
  return [...out.values()];
}

/** The strand of each heading and the plan point of each paragraph — chosen, never typed. */
function BodyMarks({ store, entry, data, set, readOnly }: { store: LibraryStore; entry: LibEntry; data: EntryData; set: (patch: EntryData) => void; readOnly: boolean }) {
  const t = useT();
  const body = str(data, 'body');
  const strands = strandsFor(store, entry, data);
  const headings = useMemo(() => headingLines(body), [body]);
  const paragraphs = useMemo(() => paragraphLines(body), [body]);
  const points = useMemo(() => flatPlan({ ...entry, data }, store), [entry, data, store]);
  const usedStrands = headings.some((h) => h.strand !== '');
  const usedPoints = paragraphs.some((p) => p.point !== '');
  if ((strands.length === 0 && !usedStrands) && (points.length === 0 && !usedPoints)) return null;
  const known = new Set(strands.map((s) => s.key));
  const pointIds = new Set(points.map((p) => p.id));
  return (
    <details className="wk-fold sa-marks" open={usedStrands || usedPoints || undefined} data-body-marks="">
      <summary>{t('sermonArchive.marks.title')}</summary>
      {headings.length > 0 && (strands.length > 0 || usedStrands) && (
        <section className="sa-marks-part">
          <h3 className="lib-section">{t('sermonArchive.marks.headings')}</h3>
          <ul className="sa-marks-list">
            {headings.map((h) => (
              <li key={h.line}>
                <span className="sa-marks-text" data-level={h.level}>{h.text || t('common.untitled')}</span>
                <select value={h.strand} disabled={readOnly} aria-label={t('sermonArchive.marks.strandOf', { heading: h.text })} onChange={(e) => set({ body: setHeadingStrand(body, h.line, e.target.value) })} data-strand-pick={h.line}>
                  <option value="">{t('sermonArchive.marks.noStrand')}</option>
                  {strands.map((s) => <option key={s.key} value={s.key}>{s.name || s.key}</option>)}
                  {h.strand !== '' && !known.has(h.strand) && <option value={h.strand}>{t('sermonArchive.marks.unknown', { key: h.strand })}</option>}
                </select>
              </li>
            ))}
          </ul>
        </section>
      )}
      {paragraphs.length > 0 && (points.length > 0 || usedPoints) && (
        <section className="sa-marks-part">
          <h3 className="lib-section">{t('sermonArchive.marks.paragraphs')}</h3>
          <ul className="sa-marks-list">
            {paragraphs.map((p) => (
              <li key={p.line}>
                <span className="sa-marks-text">{p.text.length > 90 ? `${p.text.slice(0, 89)}…` : p.text}</span>
                <select value={p.point} disabled={readOnly} aria-label={t('sermonArchive.marks.pointOf')} onChange={(e) => set({ body: setParagraphPoint(body, p.line, e.target.value) })} data-point-pick={p.line}>
                  <option value="">{t('sermonArchive.marks.noPoint')}</option>
                  {points.map((x) => <option key={x.id} value={x.id}>{`${x.id} · ${(x.short || x.text).slice(0, 50)}`}</option>)}
                  {p.point !== '' && !pointIds.has(p.point) && <option value={p.point}>{t('sermonArchive.marks.unknown', { key: p.point })}</option>}
                </select>
              </li>
            ))}
          </ul>
        </section>
      )}
    </details>
  );
}

/** A structure's picture and its strands (in the data of a project). */
export function ArchiveProjectFields({ store, project, data, set, readOnly }: { store: LibraryStore; project: LibEntry; data: EntryData; set: (patch: EntryData) => void; readOnly: boolean }) {
  const t = useT();
  const own = readPicture(data);
  const strands = Array.isArray(data.strands) ? (data.strands as readonly Record<string, unknown>[]) : [];
  const put = (i: number, patch: Record<string, string>) => set({ strands: strands.map((s, j) => (j === i ? { ...s, ...patch } : s)) });
  return (
    <div className="sa-fields" data-archive-project="">
      <div className="sa-picture-field">
        <span className="sa-field-label">{t('sermonArchive.project.picture')}</span>
        <SeriesPicture at={own === null ? null : { picture: own, owner: project.id, level: 'project' }} size="card" openFile={(ref) => store.openFile(ref)}
          {...(readOnly ? {} : { onSet: (_owner: string, picture: Record<string, unknown> | null) => set({ picture: picture ?? '' }) })} title={str(data, 'title')} />
      </div>
      <section className="sa-strands-edit">
        <h3 className="lib-section">{t('sermonArchive.project.strands')}</h3>
        {strands.length === 0 && <p className="lib-meta">{t('sermonArchive.project.noStrands')}</p>}
        <ul className="sa-marks-list">
          {strands.map((s, i) => (
            <li key={i} className="sa-strand-row">
              <input value={str(s, 'name')} disabled={readOnly} placeholder={t('sermonArchive.project.strandName')} aria-label={t('sermonArchive.project.strandName')} onChange={(e) => put(i, { name: e.target.value })} />
              <input value={str(s, 'key')} disabled={readOnly} placeholder={t('sermonArchive.project.strandKey')} aria-label={t('sermonArchive.project.strandKey')} className="sa-key" onChange={(e) => put(i, { key: e.target.value.trim().toLowerCase().replace(/[^a-z0-9-]+/g, '-') })} />
              {!readOnly && <button type="button" className="wk-link-btn wk-danger" onClick={() => set({ strands: strands.filter((_, j) => j !== i) })}>{t('common.delete')}</button>}
            </li>
          ))}
        </ul>
        {!readOnly && <button type="button" className="wk-link-btn" onClick={() => set({ strands: [...strands, { key: `strand-${strands.length + 1}`, name: '' }] })}>{t('sermonArchive.project.addStrand')}</button>}
      </section>
    </div>
  );
}
