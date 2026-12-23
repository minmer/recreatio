/**
 * CYKLE (2026-12-23) — the structures as a tree (series or retreat → day → audience → sermon; free places visibly free, the extra
 * sermon for one group in its place), then the single sermons by year and month, then the other texts by kind. A structure's own
 * page (`cykle/<project>`): its picture as header, what it holds (places, recordings, checks, public — never the book workflow),
 * the grid along or across, its board, its strands.
 */

import { useCallback, useMemo } from 'react';

import type { MediaRef } from '../../../cogita/schema';
import { useT, type T } from '../../../core/i18n';
import { str, type LibEntry } from '../../../library/libraryKinds';
import { viewPath } from '../../../routes';
import { dateWords } from '../../sermon';
import { patchNode, type WorkModel } from '../../work/workModel';
import { StructureBoard } from '../board/StructureBoard';
import { hasStructureBoard } from '../board/structureModel';
import { homePath, reviewPath, sermonPath, sermonsPath, strandPath, structurePath } from '../modes';
import { pictureOfPlace } from '../picture';
import { AccentScope, SeriesPicture } from '../pictures/SeriesPicture';
import { audienceLabel, kindLabel } from '../sermonModel';
import { strandsOf } from '../strands';
import type { SermonDesk } from '../useSermonDesk';
import { ItemRow, StatusMark } from './HomeBits';
import {
  byYearMonth, singles, statusOf, structureFacts, structureGrid, structureTree, type ArchiveItem, type StructureFacts, type TreeRow
} from './homeModel';

export function HomeCycles({ desk, items, structure }: { desk: SermonDesk; items: readonly ArchiveItem[]; structure: string }) {
  const model = desk.structures.find((m) => m.project.id === structure);
  if (model !== undefined) return <StructurePage key={model.project.id} desk={desk} model={model} />;
  return <CyclesList desk={desk} items={items} />;
}

/* -- Words ------------------------------------------------------------------------------------------------------------------- */

/** "Dzień 2: Zgubiony", "dzieci", "Kazanie dla mężczyzn (mężczyźni)". */
export function rowLabel(row: TreeRow, model: WorkModel, t: T): string {
  if (row.variant !== '') {
    const dim = model.dimensions.find((d) => d.values.some((v) => v.key === row.variant));
    const name = dim?.values.find((v) => v.key === row.variant)?.name ?? row.variant;
    const known = audienceLabel(row.variant);
    return known !== row.variant ? known : name;
  }
  if (row.extra) return row.title === '' ? row.audience.map(audienceLabel).join(', ') : t('sermonHome.tree.extra', { title: row.title, audience: row.audience.map(audienceLabel).join(', ') });
  const level = row.level || t('sermonHome.tree.part');
  if (row.index === null) return row.title || level;
  return row.title === '' ? t('sermonHome.tree.numbered', { level, index: row.index }) : t('sermonHome.tree.numberedTitle', { level, index: row.index, title: row.title });
}

/** "10 z 11 miejsc · 1 wolne · 8 nagranych · 2 do sprawdzenia · 3 publiczne". */
export function factsWords(f: StructureFacts, t: T): string[] {
  return [
    t('sermonHome.facts.places', { count: f.places, filled: f.filled }),
    f.free > 0 ? t('sermonHome.facts.free', { count: f.free }) : '',
    f.filled > 0 ? t('sermonHome.facts.recorded', { count: f.recorded, total: f.recorded + f.notRecorded }) : '',
    f.toCheck > 0 ? t('sermonHome.facts.toCheck', { count: f.toCheck }) : '',
    f.public > 0 ? t('sermonHome.facts.public', { count: f.public }) : ''
  ].filter((x) => x !== '');
}

const datesOf = (f: StructureFacts, t: T): string => (f.first === '' ? '' : f.first === f.last ? dateWords(f.first, t.lang) : t('sermonHome.facts.dates', { from: dateWords(f.first, t.lang), to: dateWords(f.last, t.lang) }));

const typeOf = (model: WorkModel): string => { const ty = str(model.project.data, 'projectType'); return ty === 'retreat' || ty === 'roraty' || ty === 'series' ? ty : ''; };

/* -- The list ----------------------------------------------------------------------------------------------------------------- */

function CyclesList({ desk, items }: { desk: SermonDesk; items: readonly ArchiveItem[] }) {
  const t = useT();
  const loose = useMemo(() => byYearMonth(singles(items)), [items]);
  const others = useMemo(() => {
    const map = new Map<string, ArchiveItem[]>();
    for (const i of items) if (!i.preached && i.structures.length === 0) { const k = i.kinds[0] ?? ''; map.set(k, [...(map.get(k) ?? []), i]); }
    return [...map.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [items]);
  const openFile = useCallback((ref: MediaRef) => desk.store.openFile(ref), [desk.store]);
  return (
    <div className="sh-cycles">
      {desk.structures.length === 0 ? <p className="wk-empty">{t('sermonHome.cycles.none')} {desk.library.writes && <a className="wk-link" href={sermonsPath(desk.library.libraryId, 'organize')}>{t('sermonHome.cycles.make')}</a>}</p> : (
        <ul className="sh-structures">
          {desk.structures.map((m) => <li key={m.project.id}><StructureCard desk={desk} model={m} openFile={openFile} /></li>)}
        </ul>
      )}
      <section className="sh-section" aria-label={t('sermonHome.cycles.singles')}>
        <h2 className="wk-h2">{t('sermonHome.cycles.singles')} <span className="lib-count">{loose.reduce((n, y) => n + y.count, 0)}</span></h2>
        {loose.length === 0 ? <p className="wk-empty">{t('sermonHome.cycles.noSingles')}</p> : loose.map((y, i) => (
          <details key={y.year} className="sh-year" open={i === 0}>
            <summary><span className="sh-year-name">{y.year === '' ? t('sermonHome.row.noDate') : y.year}</span> <span className="lib-meta">{t('sermonHome.counts.sermons', { count: y.count })}</span></summary>
            {y.months.map((m) => (
              <div key={m.month} className="sh-month">
                {m.month !== '' && <h3 className="sh-month-name">{monthName(m.month, t)}</h3>}
                <ul className="sh-rows">{m.items.map((it) => <li key={it.id}><ItemRow desk={desk} item={it} /></li>)}</ul>
              </div>
            ))}
          </details>
        ))}
      </section>
      {others.length > 0 && (
        <section className="sh-section" aria-label={t('sermonHome.cycles.others')}>
          <h2 className="wk-h2">{t('sermonHome.cycles.others')} <span className="lib-count">{others.reduce((n, [, l]) => n + l.length, 0)}</span></h2>
          {others.map(([kind, list]) => (
            <details key={kind} className="sh-year">
              <summary><span className="sh-year-name">{kind === '' ? t('sermonHome.cycles.noKind') : kindLabel(kind)}</span> <span className="lib-meta">{t('sermonHome.counts.texts', { count: list.length })}</span></summary>
              <ul className="sh-rows">{list.map((it) => <li key={it.id}><ItemRow desk={desk} item={it} /></li>)}</ul>
            </details>
          ))}
        </section>
      )}
    </div>
  );
}

export const monthName = (month: string, t: T): string => {
  const [y, m] = month.split('-').map(Number);
  return new Date(y!, (m ?? 1) - 1, 1).toLocaleDateString(t.locale, { month: 'long', year: 'numeric' });
};

/** A structure in the list: picture, title, what it holds, and its tree (expandable). */
function StructureCard({ desk, model, openFile }: { desk: SermonDesk; model: WorkModel; openFile: (ref: MediaRef) => Promise<string | null> }) {
  const t = useT();
  const id = desk.library.libraryId;
  const facts = structureFacts(model, desk.store, desk.byId, desk.states);
  const tree = structureTree(model, desk.store, desk.byId);
  const picture = pictureOfPlace({ model, path: [] }, desk.store);
  const type = typeOf(model);
  return (
    <AccentScope at={picture} className="sh-structure">
      <div className="sh-structure-head">
        {picture !== null && <a className="sh-structure-pic" href={structurePath(id, model.project.id)} tabIndex={-1} aria-hidden><SeriesPicture at={picture} size="thumb" openFile={openFile} /></a>}
        <div className="sh-structure-words">
          <a className="sh-structure-title" href={structurePath(id, model.project.id)} data-home-structure={model.project.id}>{str(model.project.data, 'title') || t('common.untitled')}</a>
          <span className="sh-row-meta">{[type === '' ? '' : t(`sermonHome.types.${type}`), datesOf(facts, t), ...factsWords(facts, t)].filter((x) => x !== '').join(' · ')}</span>
        </div>
      </div>
      <details className="sh-tree-fold">
        <summary className="wk-link-btn">{t('sermonHome.tree.show')}</summary>
        <Tree desk={desk} model={model} rows={tree} />
      </details>
    </AccentScope>
  );
}

/** The tree: each node with its label; a sermon with its row, a free place as free. */
export function Tree({ desk, model, rows }: { desk: SermonDesk; model: WorkModel; rows: readonly TreeRow[] }) {
  const t = useT();
  return (
    <ul className="sh-tree" role="list">
      {rows.map((r) => (
        <li key={r.node.id} className={r.extra ? 'sh-tree-node is-extra' : 'sh-tree-node'} data-tree-node={r.node.id}>
          {r.sermon !== null ? (
            <ItemRow desk={desk} item={{ id: r.sermon.id, entry: r.sermon.text, sermon: r.sermon, title: r.sermon.title, date: r.sermon.date, kinds: r.sermon.kinds, topics: r.sermon.topics, audience: r.sermon.audience, structures: [model.project.id], preached: true }} label={rowLabel(r, model, t)} />
          ) : r.textId !== null ? (
            <a className="sh-row" href={viewPath('scriptorium', desk.library.libraryId, r.textId)}><span className="sh-row-title"><span className="sh-row-label">{rowLabel(r, model, t)}</span>{desk.store.get(r.textId) === undefined ? t('sermonHome.tree.unreadable') : desk.store.title(desk.store.get(r.textId) as LibEntry)}</span></a>
          ) : (
            <span className={r.free ? 'sh-tree-head is-free' : 'sh-tree-head'}>
              <span className="sh-row-label">{rowLabel(r, model, t)}</span>
              {r.free && <span className="sh-free" data-tree-free="">{t('sermonHome.tree.free')}</span>}
            </span>
          )}
          {r.children.length > 0 && <Tree desk={desk} model={model} rows={r.children} />}
        </li>
      ))}
    </ul>
  );
}

/* -- A structure's page -------------------------------------------------------------------------------------------------------- */

function StructurePage({ desk, model }: { desk: SermonDesk; model: WorkModel }) {
  const t = useT();
  const id = desk.library.libraryId;
  const project = desk.store.get(model.project.id) ?? model.project;
  const facts = structureFacts(model, desk.store, desk.byId, desk.states);
  const tree = useMemo(() => structureTree(model, desk.store, desk.byId), [model, desk.store, desk.byId]);
  const grid = useMemo(() => structureGrid(model, tree), [model, tree]);
  const picture = pictureOfPlace({ model, path: [] }, desk.store);
  const openFile = useCallback((ref: MediaRef) => desk.store.openFile(ref), [desk.store]);
  const strands = strandsOf(project.data);
  const onSet = desk.library.writes ? (owner: string, value: Record<string, unknown> | null) => {
    const entry = desk.store.get(owner);
    if (entry !== undefined) void desk.save([patchNode(entry, { picture: value ?? '' })]);
  } : undefined;
  const intro = str(project.data, 'intro').trim();
  const type = typeOf(model);
  const cellOf = (row: TreeRow | null) => {
    if (row === null) return <span className="sh-cell is-missing">{t('sermonHome.grid.none')}</span>;
    const s = row.sermon;
    if (s === null) return <span className="sh-cell is-free">{t('sermonHome.tree.free')}</span>;
    const core = str(s.text.data, 'summary').trim() || str(s.text.data, 'konspekt').split('\n')[0]?.trim() || '';
    return (
      <a className="sh-cell" href={sermonPath(id, s.id)} data-grid-cell={s.id}>
        <span className="sh-cell-title">{s.title || t('common.untitled')}</span>
        {core !== '' && <span className="sh-cell-core">{core}</span>}
        <span className="sh-cell-meta">{[s.date === '' ? '' : dateWords(s.date, t.lang), s.deliveries.length === 0 ? '' : t('sermonHome.row.deliveries', { count: s.deliveries.length })].filter((x) => x !== '').join(' · ')}</span>
        <StatusMark status={statusOf(s, desk.states)} />
      </a>
    );
  };
  return (
    <AccentScope at={picture} className="sh-structure-page">
      <p className="sh-crumbs"><a className="wk-link" href={homePath(id, 'cykle')}>{t('sermonHome.entries.cykle')}</a></p>
      <SeriesPicture at={picture} size="header" openFile={openFile} title={str(project.data, 'title')} {...(onSet === undefined ? {} : { onSet, upload: (f: File) => desk.store.upload(f), owner: project.id })} />
      <header className="sh-structure-top">
        <h2 className="wk-h2 sh-structure-name">{str(project.data, 'title') || t('common.untitled')}</h2>
        <p className="sh-row-meta">{[type === '' ? '' : t(`sermonHome.types.${type}`), datesOf(facts, t)].filter((x) => x !== '').join(' · ')}</p>
        <p className="sh-facts" data-structure-facts="">{factsWords(facts, t).join(' · ')}</p>
        {intro !== '' && <p className="sh-intro">{intro}</p>}
        <p className="sh-links">
          {facts.proposals > 0 && <a className="wk-btn wk-btn-small" href={reviewPath(id, model.project.id)}>{t('sermonHome.structure.review', { count: facts.proposals })}</a>}
          {desk.library.writes && <a className="wk-link" href={sermonsPath(id, 'organize', model.project.id)}>{t('sermonHome.structure.organize')}</a>}
          <a className="wk-link" href={viewPath('scriptorium', id, model.project.id, 'struktura')}>{t('sermonHome.structure.nodes')}</a>
        </p>
      </header>

      <section className="sh-section" aria-label={t('sermonHome.grid.label')}>
        <h3 className="sh-sub">{grid.shape === 'across' ? t('sermonHome.grid.across') : t('sermonHome.grid.along')}</h3>
        {grid.shape === 'across' ? (
          <div className="sh-grid" data-grid="across" role="table" aria-label={t('sermonHome.grid.label')}>
            <div className="sh-grid-row is-head" role="row">
              <span className="sh-grid-day" role="columnheader">{model.levels[0]?.name || t('sermonHome.tree.part')}</span>
              {grid.columns.map((c) => <span key={c.key} className="sh-grid-col" role="columnheader">{c.name}</span>)}
            </div>
            {grid.rows.map((r) => (
              <div key={r.day.node.id} className="sh-grid-row" role="row" data-grid-row={r.day.node.id}>
                <span className="sh-grid-day" role="rowheader">{rowLabel(r.day, model, t)}</span>
                {r.cells.map((c) => <div key={c.audience} className="sh-grid-cell" role="cell" data-label={grid.columns.find((x) => x.key === c.audience)?.name ?? ''}>{cellOf(c.row)}</div>)}
                {r.beside.map((b) => <div key={b.node.id} className="sh-grid-cell is-beside" role="cell" data-label={b.free ? '' : rowLabel(b, model, t)}>{cellOf(b)}</div>)}
              </div>
            ))}
          </div>
        ) : (
          <ol className="sh-along" data-grid="along">
            {grid.rows.map((r) => <li key={r.day.node.id} className="sh-along-step"><span className="sh-grid-day">{rowLabel(r.day, model, t)}</span>{cellOf(r.cells[0]?.row ?? null)}</li>)}
          </ol>
        )}
        {grid.extras.length > 0 && (
          <div className="sh-extras">
            <h4 className="sh-sub">{t('sermonHome.grid.extras')}</h4>
            <ul className="sh-rows">{grid.extras.map((e) => <li key={e.node.id} className="sh-extra"><span className="sh-grid-day">{rowLabel(e, model, t)}</span>{cellOf(e)}</li>)}</ul>
          </div>
        )}
      </section>

      {strands.length > 0 && (
        <section className="sh-section" aria-label={t('sermonHome.structure.strands')}>
          <h3 className="sh-sub">{t('sermonHome.structure.strands')}</h3>
          <ul className="sh-strands">{strands.map((s) => <li key={s.key}><a className="ui-tag" href={strandPath(id, model.project.id, s.key)}>{s.name || s.key}</a></li>)}</ul>
        </section>
      )}

      {hasStructureBoard(model, desk.store) && <section className="sh-section sh-board" aria-label={t('sermonHome.structure.board')}>
        <h3 className="sh-sub">{t('sermonHome.structure.board')}</h3>
        <StructureBoard model={model} look={desk.store} author={desk.library.writes} hrefOf={(textId) => sermonPath(id, textId)} openFile={openFile} />
      </section>}
    </AccentScope>
  );
}
