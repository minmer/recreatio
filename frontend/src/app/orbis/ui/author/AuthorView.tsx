/**
 * ORBIS — THE AUTHOR'S SIDE OF A WORLD, `…/orbis/<world>/author/…`:
 *
 *   ``           what needs attention and the next step        `base`      the base changed: what to look at, then "checked"
 *   `towers`     regions and towers, searched                  `tower/<id>` one tower read as a whole
 *   `layers`     what it lies on, what lies on it              `export`    a world, a region, a tower as JSON
 *   `stories`    the stories                                    `story/<id>` one story read as a whole
 *   `imports`    the last imports, take the last one back      `ai`        what to give an AI (the app never calls one)
 *   `import`     the import, into this world
 *
 * Things are changed by importing JSON; there is no form editor.
 */

import { useCallback, useEffect, useMemo, useState, type ComponentType, type ReactNode } from 'react';

import { AreaPick } from '../../../areas/AreaPick';
import { loadAreas, type AreaRow } from '../../../areas/area';
import { ensurePrivateArea } from '../../../calendar/agenda';
import { useT } from '../../../core/i18n';
import { useMe, useWho, type Me } from '../../../core/me';
import { describe } from '../../../core/jsonTree';
import { partPath } from '../../../routes';
import { ask } from '../../../ui/dialogs';
import { later } from '../../../ui/later';
import { Loading } from '../../../ui/Loading';
import { PageHeader } from '../../../ui/PageHeader';
import { AlsoReadsWorld } from '../../../aiAccess/AlsoReadsWorld';
import OrbisImport from '../../../importPage/OrbisImport';
import { openWorld, saveChange, together, undo, type Along } from '../../../importPage/orbisFlow';
import type { RegionId, TowerId } from '../../core/types';
import { exportFilters, exportRegion, exportStories, exportTower, exportWorld, exportedRegions } from '../../import/export';
import { findingWords } from '../../import/findings';
import { confirmBase, type Plan } from '../../import/plan';
import { ORBIS_JSON } from '../../import/tree';
import { unzip, ZipError, zipOf } from '../../import/zip';
import type { Session } from '../../run/session';
import { createLayer, myLayers, openLayer, type Layer } from '../../store/layer';
import { bytesOf } from '../../store/media';
import { baseRefused } from '../../store/openness';
import { Contents, layersOf, type Stack } from '../../store/openStack';
import { planState } from '../../store/planState';
import { mergeWorld } from '../../world/stack';
import type { World } from '../../world/world';
import { handleOf } from '../OrbisHome';
import { wordsOf } from '../wordsOf';
import { addedTo, attention, baseChanged, lyingOn, problemAt, problemTower, regionName, search, towerName } from './authorModel';
import { fileNameOf, saveBlob, TakeDocument } from './exporting';
import OlderState from '../OlderState';
import { NameSetting } from './NameSetting';
import { CityLevel } from './CityLevel';
import { Shelves } from './Shelves';
import { Stories, StoryRead } from './StoryRead';
import { Suggested } from './Suggested';
import { TowerRead } from './TowerRead';
import '../../../importPage/importPage.css';
import './author.css';

export interface AuthorViewProps {
  readonly session: Session;
  /** The stack of this world, if somebody has it already; left out, it is opened here (fresh after every change). */
  readonly stack?: Stack;
  /** The address below `author`: `[]`, `['import']` … */
  readonly trail: readonly string[];
  /** Opens an address below the world (`''`: the map). */
  readonly go: (path: string) => void;
  /** After an import from here: the names it brought or changed. */
  readonly onImported?: (names: readonly string[]) => void;
}

/*
 * THE REVIEW LOG (documentation/orbis/REVIEW-LOG.md) lives in `review/`. Its entry is shown only once that file is there; it is
 * loaded when somebody opens it.
 */
type ReviewProps = { readonly libraryId: string; readonly kind: string };
const reviewFiles = ((): Record<string, () => Promise<unknown>> => {
  /* Vite writes the list of files here; without Vite (the checks) there is none. */
  try { return import.meta.glob('../../../review/ReviewLog.tsx'); } catch { return {}; }
})();
const loadReview = Object.values(reviewFiles)[0];
const ReviewLog = loadReview === undefined ? null : later<ReviewProps>(async () => {
  const found = await loadReview() as { default?: ComponentType<ReviewProps>; ReviewLog?: ComponentType<ReviewProps> };
  return (found.default ?? found.ReviewLog)!;
});

/** The session was opened before the change: going to the map opens the world anew. */
function reopenAt(world: string, path: string): void {
  window.location.hash = partPath('orbis').slice(1);
  window.setTimeout(() => { window.location.hash = partPath('orbis', world, ...path.split('/')).slice(1); }, 60);
}

export default function AuthorView({ session, stack: given, trail, go, onImported }: AuthorViewProps) {
  const t = useT();
  const who = useWho();
  const me = useMe(who);
  const id = session.world.id;
  const ring = who === undefined || me === undefined ? undefined : me?.ring ?? null;
  const [stack, setStack] = useState<Stack | null>(given ?? null);
  const [trouble, setTrouble] = useState<string | null>(null);
  const [changed, setChanged] = useState(false);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (ring === undefined || (given !== undefined && tick === 0)) return undefined;
    let alive = true;
    setTrouble(null);
    void openWorld(ring, id).then((got) => {
      if (!alive) return;
      if ('fault' in got) setTrouble(got.fault); else setStack(got.stack);
    }, (e: unknown) => { if (alive) setTrouble(e instanceof Error ? e.message : String(e)); });
    return () => { alive = false; };
  }, [ring, id, tick, given]);

  const world = useMemo(() => (stack === null ? null : mergeWorld(layersOf(stack))), [stack]);
  const reload = useCallback(() => { setChanged(true); setTick((n) => n + 1); }, []);
  const toMap = useCallback((path: string) => { if (changed) reopenAt(id, path); else go(path); }, [changed, go, id]);

  const [first = '', second] = trail;
  /* As long as a layer of the world is older at the service than here, nothing is changed (DECISIONS D84). */
  const older = stack !== null && stack.layers.some((l) => l.older);
  const writes = session.writes && stack !== null && stack.top.writes && !older;

  let body = null;
  if (trouble !== null) {
    body = (
      <>
        <p className="wk-error" role="alert">{trouble}</p>
        <button type="button" className="wk-btn aut-tap" onClick={() => setTick((n) => n + 1)}>{t('orbisAuthor.again')}</button>
      </>
    );
  } else if (stack === null || world === null) body = <Loading />;
  else if (first === 'towers') body = <Towers world={world} go={go} toMap={toMap} />;
  else if (first === 'tower' && second !== undefined) body = <TowerRead stack={stack} world={world} id={second as TowerId} picture={(f, m) => session.picture(f, m)} onMap={() => toMap(`at/${second}`)} />;
  else if (first === 'stories') body = <Stories world={world} go={go} />;
  else if (first === 'story' && second !== undefined) body = <StoryRead stack={stack} world={world} id={second} url={(f, m) => session.picture(f, m)} play={() => toMap(`story/${second}`)} go={go} />;
  else if (first === 'layers' && me !== undefined) body = <LayersPage stack={stack} me={me} />;
  else if (first === 'export') body = <Export stack={stack} world={world} />;
  else if (first === 'imports') body = <Imports stack={stack} writes={writes} reload={reload} />;
  else if (first === 'review' && ReviewLog !== null) body = <ReviewLog libraryId={id} kind="orbis" />;
  else if (first === 'ai') body = <Ai stack={stack} />;
  else if (first === 'base') body = <Base stack={stack} world={world} writes={writes} go={go} reload={reload} me={me} />;
  else if (first === 'import') body = writes ? <OrbisDrop id={id} onImported={onImported} onChanged={reload} toMap={toMap} go={go} /> : <p className="wk-note">{t('orbisAuthor.readOnly')}</p>;
  else body = <Overview stack={stack} world={world} writes={writes} go={go} toMap={toMap} shelves={me === undefined ? null : <>{writes && me !== null && <NameSetting stack={stack} me={me} reload={reload} />}<Shelves stack={stack} me={me} writes={writes} reload={reload} /><Suggested stack={stack} me={me} writes={writes} reload={reload} /><CityLevel stack={stack} world={world} me={me} writes={writes} reload={reload} /></>} />;

  const title = world === null ? t('orbisAuthor.title') : wordsOf(world.title, t.lang, world.language) || t('orbisAuthor.title');
  return (
    <div className="wk-narrow ui-page aut" data-orbis="author" data-aut={first === '' ? 'overview' : first}>
      {first !== '' && <button type="button" className="wk-link-btn aut-tap aut-back" onClick={() => go(first === 'tower' ? 'author/towers' : first === 'story' ? 'author/stories' : 'author')}>{first === 'tower' ? t('orbisAuthor.backToTowers') : first === 'story' ? t('orbisAuthor.backToStories') : t('orbisAuthor.back')}</button>}
      <PageHeader title={first === '' ? title : first === 'tower' ? (world !== null && second !== undefined && towerName(world, second, t.lang)) || t('orbisAuthor.page.towers') : first === 'story' ? wordsOf(world?.stories.find((s) => s.id === second)?.title, t.lang, world?.language ?? 'en') || t('orbisAuthor.page.stories') : t(`orbisAuthor.page.${first}`)} meta={first === '' ? t('orbisAuthor.title') : title} />
      {first === '' && stack !== null && <AlsoReadsWorld areaId={stack.top.access.areaId} />}
      {older && <OlderState stack={stack} reopen={reload} open />}
      {body}
    </div>
  );
}

function Overview({ stack, world, writes, go, toMap, shelves }: { readonly shelves: ReactNode; readonly stack: Stack; readonly world: World; readonly writes: boolean; readonly go: (p: string) => void; readonly toMap: (p: string) => void }) {
  const t = useT();
  const problems = attention(world);
  const others = problems.filter((p) => p.code !== 'base-changed');
  const changed = baseChanged(world);
  const empty = world.towers.size === 0;
  const main = changed ? { label: t('orbisAuthor.next.base'), to: 'author/base' } : writes ? { label: empty ? t('orbisAuthor.next.first') : t('orbisAuthor.next.import'), to: 'author/import' } : { label: t('orbisAuthor.next.read'), to: 'author/towers' };
  const link = (to: string, label: string, under: string) => (
    <li key={to}>
      <button type="button" className="aut-row" onClick={() => go(to)} data-aut-to={to}>
        <span className="aut-row-title">{label}</span>
        <small>{under}</small>
      </button>
    </li>
  );
  return (
    <>
      {stack.faults.some((f) => f.code !== 'olderState') && <p className="wk-error" role="alert">{t('orbisAuthor.notWhole')}</p>}
      {!writes && !stack.layers.some((l) => l.older) && <p className="wk-note">{t('orbisAuthor.readOnly')}</p>}
      {problems.length > 0 && (
        <section className="wk-box aut-box" aria-label={t('orbisAuthor.attention')} data-aut-attention="">
          <h2 className="wk-h2">{t('orbisAuthor.attention')}</h2>
          {changed && <p>{t('orbisAuthor.baseChanged')}</p>}
          {others.length > 0 && (
            <ul className="aut-list">
              {others.slice(0, 30).map((p, i) => {
                const tower = problemTower(world, p);
                const words = t(`orbisAuthor.problem.${p.code}`, { name: problemAt(world, p, t.lang) || t('orbisAuthor.something') });
                return <li key={i} data-aut-problem={p.code}>{words}{tower !== null && <> <button type="button" className="wk-link-btn aut-tap" onClick={() => go(`author/tower/${tower}`)}>{t('orbisAuthor.open')}</button></>}</li>;
              })}
            </ul>
          )}
          {others.length > 30 && <p>{t('orbisAuthor.moreCount', { count: others.length - 30 })}</p>}
        </section>
      )}
      {problems.length === 0 && !empty && <p className="wk-note" role="status">{t('orbisAuthor.allWell')}</p>}
      {empty && <p className="wk-note">{t('orbisAuthor.empty')}</p>}
      <button type="button" className="wk-btn aut-main" onClick={() => go(main.to)} data-aut-main="">{main.label}</button>
      <ul className="wk-box aut-rows">
        {link('author/towers', t('orbisAuthor.page.towers'), t('orbisAuthor.under.towers', { towers: world.towers.size, regions: world.regions.size }))}
        {(world.stories.length > 0 || writes) && link('author/stories', t('orbisAuthor.page.stories'), t('orbisAuthor.under.stories', { count: world.stories.length }))}
        {ReviewLog !== null && link('author/review', t('orbisAuthor.page.review'), t('orbisAuthor.under.review'))}
        {link('author/layers', t('orbisAuthor.page.layers'), t('orbisAuthor.under.layers', { count: stack.layers.length }))}
        {link('author/export', t('orbisAuthor.page.export'), t('orbisAuthor.under.export'))}
        {link('author/ai', t('orbisAuthor.page.ai'), t('orbisAuthor.under.ai'))}
      </ul>
      {shelves}
      <details className="aut-more">
        <summary>{t('orbisAuthor.more')}</summary>
        <ul className="wk-box aut-rows">
          {link('author/imports', t('orbisAuthor.page.imports'), t('orbisAuthor.under.imports', { count: stack.top.imports.length }))}
        </ul>
        <button type="button" className="wk-link-btn aut-tap" onClick={() => toMap('')}>{t('orbisAuthor.toMap')}</button>
      </details>
    </>
  );
}

function Towers({ world, go, toMap }: { readonly world: World; readonly go: (p: string) => void; readonly toMap: (p: string) => void }) {
  const t = useT();
  const [query, setQuery] = useState('');
  const { found, all } = search(world, query, t.lang);
  return (
    <>
      <label className="wk-field">
        <span>{t('orbisAuthor.search')}</span>
        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} data-aut-search="" />
      </label>
      <p role="status">{t('orbisAuthor.found', { count: all })}</p>
      <ul className="aut-found">
        {found.map((one) => (
          <li key={`${one.kind}:${one.id}`} data-aut-found={one.kind}>
            <span className="aut-found-text">
              {one.kind === 'tower'
                ? <button type="button" className="aut-name" onClick={() => go(`author/tower/${one.id}`)}>{one.label}</button>
                : <span className="aut-region">{one.label}</span>}
              <small>{[t(`orbisAuthor.kind.${one.kind}`), one.under, one.own ? '' : t('orbisAuthor.fromBase')].filter((x) => x !== '').join(' · ')}</small>
            </span>
            <button type="button" className="wk-link-btn aut-tap" aria-label={t('orbisAuthor.onMapOf', { name: one.label })} onClick={() => toMap(`${one.kind === 'tower' ? 'at' : 'region'}/${one.id}`)}>{t('orbisAuthor.onMap')}</button>
          </li>
        ))}
      </ul>
      {all > found.length && <p>{t('orbisAuthor.moreCount', { count: all - found.length })}</p>}
    </>
  );
}

function Base({ stack, world, writes, go, reload, me }: {
  readonly stack: Stack; readonly world: World; readonly writes: boolean; readonly go: (p: string) => void; readonly reload: () => void; readonly me: Me | null | undefined;
}) {
  const t = useT();
  const [state, setState] = useState<{ readonly busy?: boolean; readonly said?: string; readonly plan?: Plan }>({});
  const changed = baseChanged(world);
  const look = addedTo(stack, world);
  const missing = attention(world).filter((p) => p.code !== 'base-changed');
  const base = stack.layers.length > 1 ? stack.layers[stack.layers.length - 2]! : null;

  const confirm = async () => {
    setState({ busy: true });
    try {
      const plan = await confirmBase(planState(stack, new Contents(stack)));
      if (plan.errors.length > 0) { setState({ plan }); return; }
      if (plan.change === null) { setState({ said: t('orbisAuthor.base.nothing') }); reload(); return; }
      const reopen = async () => { const got = await openWorld(me?.ring ?? null, world.id); return 'fault' in got ? null : got.stack; };
      const result = await saveChange(stack, plan.change, { reopen, plan: (s) => confirmBase(planState(s, new Contents(s))) });
      if (result.kind === 'saved') { setState({ said: t('orbisAuthor.base.done') }); reload(); return; }
      if (result.kind === 'again') { setState({ said: t('orbisAuthor.stale') }); reload(); return; }
      setState({ said: `${t(result.untouched ? 'importPage.orbis.nothingChanged' : 'importPage.orbis.unsure')} ${result.message}` });
    } catch (e) { setState({ said: e instanceof Error ? e.message : String(e) }); }
  };

  return (
    <>
      <p>{changed ? t('orbisAuthor.base.changed') : t('orbisAuthor.base.fine')}</p>
      {missing.length > 0 && (
        <ul className="aut-list">{missing.map((p, i) => <li key={i} data-aut-problem={p.code}>{t(`orbisAuthor.problem.${p.code}`, { name: problemAt(world, p, t.lang) || t('orbisAuthor.something') })}</li>)}</ul>
      )}
      {look.length > 0 && (
        <>
          <h2 className="wk-h2">{t('orbisAuthor.base.look')}</h2>
          <ul className="aut-list">{look.slice(0, 50).map((id) => <li key={id}><button type="button" className="aut-name" onClick={() => go(`author/tower/${id}`)}>{towerName(world, id, t.lang)}</button></li>)}</ul>
        </>
      )}
      {base !== null && <p><a className="wk-link-btn aut-tap" href={partPath('orbis', base.library)}>{t('orbisAuthor.base.open', { name: wordsOf(base.world.data.title, t.lang, base.world.data.language) || base.name })}</a></p>}
      {state.plan !== undefined && state.plan.errors.map((e, i) => <p key={i} className="wk-error" role="alert">{findingWords(e, 1, t).says} {findingWords(e, 1, t).todo}</p>)}
      {state.said !== undefined && <p className="wk-note" role="status">{state.said}</p>}
      {changed && writes && <button type="button" className="wk-btn aut-main" disabled={state.busy} onClick={() => void confirm()} data-aut-checked="">{state.busy ? t('orbisAuthor.base.checking') : t('orbisAuthor.base.confirm')}</button>}
    </>
  );
}

function LayersPage({ stack, me }: { readonly stack: Stack; readonly me: Me | null }) {
  const t = useT();
  const [above, setAbove] = useState<readonly Layer[] | null>(null);
  const [areas, setAreas] = useState<readonly AreaRow[]>([]);
  const [making, setMaking] = useState(false);
  const [name, setName] = useState('');
  const [areaId, setAreaId] = useState('');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const top = stack.top;
  const named = (l: Layer) => wordsOf(l.world.data.title, t.lang, l.world.data.language) || l.name;

  useEffect(() => {
    if (me === null) { setAbove([]); return undefined; }
    let alive = true;
    void (async () => {
      const [rows, mine] = await Promise.all([myLayers(me.ring), loadAreas()]);
      const opened: Layer[] = [];
      for (const row of rows) { const got = await openLayer(me.ring, row.libraryId, { index: true }); if (!('fault' in got)) opened.push(got.layer); }
      if (!alive) return;
      setAreas(mine.areas);
      setAbove(lyingOn(opened, top.library));
    })().catch(() => { if (alive) setAbove([]); });
    return () => { alive = false; };
  }, [me, top.library]);

  const writable = areas.filter((a) => (a.myLevel === 'write' || a.myLevel === 'admin') && a.heldEpochs > 0);
  const personal = areas.find((a) => a.personal === true);
  const make = async () => {
    if (me === null) return;
    setBusy(true);
    setFailed(null);
    try {
      const area = areaId === '' ? await ensurePrivateArea(me.ring, me.person, areas) : areaId;
      const no = baseRefused(areas.find((a) => a.areaId === area), top.library, named(top));
      if (no !== null) { setFailed(no); setBusy(false); return; }
      const made = await createLayer(me.ring, area, {
        handle: handleOf(name), title: name.trim(), language: top.world.data.language, audience: '', viewpoint: '', base: { library: top.library, state: top.world.data.state }
      });
      window.location.hash = partPath('orbis', made, 'author').slice(1);
    } catch (e) { setFailed(e instanceof Error && e.message !== '' ? e.message : t('orbisAuthor.layers.failed')); setBusy(false); }
  };

  return (
    <>
      <h2 className="wk-h2">{t('orbisAuthor.layers.on')}</h2>
      {stack.layers.length === 1 ? <p>{t('orbisAuthor.layers.base')}</p> : (
        <ol className="aut-list" reversed>{[...stack.layers].reverse().slice(1).map((l) => <li key={l.library}><a className="wk-link-btn aut-tap" href={partPath('orbis', l.library)}>{named(l)}</a></li>)}</ol>
      )}
      <h2 className="wk-h2">{t('orbisAuthor.layers.above')}</h2>
      {above === null ? <Loading /> : above.length === 0 ? <p>{t('orbisAuthor.layers.noneAbove')}</p> : (
        <ul className="aut-list">{above.map((l) => <li key={l.library}><a className="wk-link-btn aut-tap" href={partPath('orbis', l.library, 'author')}>{named(l)}</a></li>)}</ul>
      )}
      {me !== null && (making ? (
        <form className="wk-box wk-form aut-box" onSubmit={(e) => { e.preventDefault(); void make(); }}>
          <h2 className="wk-h2">{t('orbisAuthor.layers.new')}</h2>
          <p>{t('orbisAuthor.layers.newSays')}</p>
          <label className="wk-field"><span>{t('orbisAuthor.layers.name')}</span><input value={name} required autoFocus onChange={(e) => setName(e.target.value)} /></label>
          <label className="wk-field"><span>{t('orbisAuthor.layers.who')}</span><AreaPick label={t('orbisAuthor.layers.who')} value={areaId} onChange={setAreaId} areas={areas} only={writable} extras={personal === undefined ? [{ value: '', label: t('importPage.orbis.onlyMe') }] : []} /></label>
          {failed !== null && <p className="wk-error" role="alert">{failed}</p>}
          <div className="wk-actions">
            <button type="submit" className="wk-btn aut-tap" disabled={busy || name.trim() === ''}>{t('orbisAuthor.layers.make')}</button>
            <button type="button" className="wk-btn wk-btn-line aut-tap" onClick={() => setMaking(false)}>{t('orbisAuthor.cancel')}</button>
          </div>
        </form>
      ) : <button type="button" className="wk-btn wk-btn-line aut-tap" onClick={() => setMaking(true)} data-aut-new-layer="">{t('orbisAuthor.layers.new')}</button>)}
    </>
  );
}

function Export({ stack, world }: { readonly stack: Stack; readonly world: World }) {
  const t = useT();
  const state = useCallback(() => planState(stack, new Contents(stack)), [stack]);
  const regions = useMemo(() => exportedRegions(planState(stack, new Contents(stack))), [stack]);
  const [region, setRegion] = useState<string>('');
  const [query, setQuery] = useState('');
  const [tower, setTower] = useState('');
  const handle = stack.top.world.data.handle;
  const towers = useMemo(() => search(world, query, t.lang, 50).found.filter((x) => x.kind === 'tower'), [world, query, t.lang]);
  return (
    <>
      <section className="wk-box aut-box" aria-label={t('orbisAuthor.export.world')} title={t('orbisAuthor.export.says')}>
        <h2 className="wk-h2">{t('orbisAuthor.export.world')}</h2>
        <TakeDocument label={t('orbisAuthor.export.worldName')} fileName={fileNameOf('orbis-world', handle)} make={() => Promise.resolve(exportWorld(state()))} />
        <TakeZip stack={stack} state={state} />
      </section>
      {stack.top.stories.size > 0 && (
        <section className="wk-box aut-box" aria-label={t('orbisAuthor.export.stories')}>
          <h2 className="wk-h2">{t('orbisAuthor.export.stories')}</h2>
          <TakeDocument label={t('orbisAuthor.export.storiesName')} fileName={fileNameOf('orbis-story', handle)} make={() => exportStories(state())} />
        </section>
      )}
      {stack.top.filters.size > 0 && (
        <section className="wk-box aut-box" aria-label={t('orbisAuthor.export.filters')}>
          <h2 className="wk-h2">{t('orbisAuthor.export.filters')}</h2>
          <TakeDocument label={t('orbisAuthor.export.filtersName')} fileName={fileNameOf('orbis-filter', handle)} make={() => exportFilters(state())} />
        </section>
      )}
      <section className="wk-box aut-box" aria-label={t('orbisAuthor.export.region')}>
        <h2 className="wk-h2">{t('orbisAuthor.export.region')}</h2>
        <label className="wk-field">
          <span>{t('orbisAuthor.export.whichRegion')}</span>
          <select value={region} onChange={(e) => setRegion(e.target.value)}>
            <option value="">{t('orbisAuthor.choose')}</option>
            {regions.map((id) => <option key={id} value={id}>{regionName(world, id, t.lang)}</option>)}
          </select>
        </label>
        {region !== '' && <TakeDocument key={region} label={regionName(world, region, t.lang)} fileName={fileNameOf('orbis-region', world.regions.get(region as RegionId)!.name)} make={() => exportRegion(state(), region as RegionId)} />}
      </section>
      <section className="wk-box aut-box" aria-label={t('orbisAuthor.export.tower')}>
        <h2 className="wk-h2">{t('orbisAuthor.export.tower')}</h2>
        <label className="wk-field"><span>{t('orbisAuthor.search')}</span><input type="search" value={query} onChange={(e) => { setQuery(e.target.value); setTower(''); }} /></label>
        <label className="wk-field">
          <span>{t('orbisAuthor.export.whichTower')}</span>
          <select value={tower} onChange={(e) => setTower(e.target.value)}>
            <option value="">{t('orbisAuthor.choose')}</option>
            {towers.map((x) => <option key={x.id} value={x.id}>{x.label} ({x.under})</option>)}
          </select>
        </label>
        {tower !== '' && <TakeDocument key={tower} label={towerName(world, tower, t.lang)} fileName={fileNameOf('orbis-tower', world.towers.get(tower as TowerId)!.name)} make={() => exportTower(state(), tower as TowerId)} />}
      </section>
    </>
  );
}

/** The whole layer with its sounds and pictures as one file, in the form the import takes again. */
function TakeZip({ stack, state }: { readonly stack: Stack; readonly state: () => ReturnType<typeof planState> }) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const take = async () => {
    setBusy(true);
    setSaid(null);
    try {
      const { zip, missing } = await zipOf(state(), async (file, mime) => { const got = await bytesOf(stack.top.access, file); return got instanceof Uint8Array ? new Blob([got as BlobPart], { type: mime }) : null; });
      saveBlob(zip, fileNameOf('orbis', stack.top.world.data.handle).replace(/\.json$/, '.zip'));
      if (missing.length > 0) setSaid(t('orbisAuthor.export.zipMissing', { list: missing.join(', ') }));
    } catch (e) { setSaid(e instanceof Error && e.message !== '' ? e.message : t('orbisAuthor.export.failed')); }
    setBusy(false);
  };
  return (
    <>
      <p>{t('orbisAuthor.export.zipSays')}</p>
      <div className="wk-actions"><button type="button" className="wk-btn aut-tap" disabled={busy} onClick={() => void take()} data-aut-zip="">{t(busy ? 'orbisAuthor.export.zipping' : 'orbisAuthor.export.zip')}</button></div>
      {said !== null && <p className="wk-note" role="status">{said}</p>}
    </>
  );
}

function Imports({ stack, writes, reload }: { readonly stack: Stack; readonly writes: boolean; readonly reload: () => void }) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const imports = stack.top.imports;
  const takeBackNow = async () => {
    const sure = await ask({ title: t('orbisAuthor.imports.sure'), body: imports[0]!.data.what, confirm: t('orbisAuthor.imports.takeBack'), danger: true });
    if (!sure) return;
    setBusy(true);
    setSaid(null);
    const got = await undo(stack.top).catch((e: unknown) => ({ ok: false as const, message: e instanceof Error ? e.message : String(e), untouched: false }));
    setBusy(false);
    if (got.ok) { setSaid(t('orbisAuthor.imports.undone')); reload(); return; }
    setSaid(`${t(got.untouched ? 'importPage.orbis.nothingChanged' : 'importPage.orbis.unsure')} ${got.message}`);
  };
  return (
    <>
      {said !== null && <p className="wk-note" role="status">{said}</p>}
      {imports.length === 0 ? <p className="wk-note">{t('orbisAuthor.imports.none')}</p> : (
        <ol className="aut-list">
          {imports.map((one, i) => (
            <li key={one.id} data-aut-import="">
              <p><strong>{new Date(one.data.at).toLocaleString(t.locale)}</strong></p>
              <p>{one.data.what}</p>
              {i === 0 && writes && <button type="button" className="wk-btn wk-btn-line aut-tap" disabled={busy} title={t('orbisAuthor.imports.says')} onClick={() => void takeBackNow()} data-aut-undo="">{busy ? t('orbisAuthor.imports.taking') : t('orbisAuthor.imports.takeBack')}</button>}
            </li>
          ))}
        </ol>
      )}
    </>
  );
}

function Ai({ stack }: { readonly stack: Stack }) {
  const t = useT();
  const make = async () => {
    const state = planState(stack, new Contents(stack)), world = exportWorld(state), filters = await exportFilters(state);
    return [
      t('orbisAuthor.ai.prompt'),
      ...(['world', 'region', 'tower', 'filter', 'story'] as const).map((kind) => describe(ORBIS_JSON[kind])),
      t('orbisAuthor.ai.now'),
      JSON.stringify(world, null, 2), ...(filters === null ? [] : [JSON.stringify(filters, null, 2)])
    ].join('\n\n');
  };
  const [text, setText] = useState<string | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  const copy = async () => {
    try {
      const made = await make();
      setText(made);
      try { await navigator.clipboard.writeText(made); setSaid(t('orbisAuthor.export.copied')); } catch { setSaid(t('orbisAuthor.export.copyBelow')); }
    } catch (e) { setSaid(e instanceof Error ? e.message : String(e)); }
  };
  return (
    <>
      <p>{t('orbisAuthor.ai.says')}</p>
      <ol className="aut-list">{['one', 'two', 'three'].map((n) => <li key={n}>{t(`orbisAuthor.ai.step.${n}`)}</li>)}</ol>
      <button type="button" className="wk-btn aut-main" onClick={() => void copy()} data-aut-prompt="">{t('orbisAuthor.ai.copy')}</button>
      {said !== null && <p className="wk-note" role="status">{said}</p>}
      {text !== null && <details><summary>{t('orbisAuthor.export.show')}</summary><textarea className="wk-json-text" rows={12} readOnly value={text} aria-label={t('orbisAuthor.ai.copy')} /></details>}
    </>
  );
}

/** The import of this world: paste or choose files here, then the same preview and button as on the common page. */
function OrbisDrop({ id, onChanged, onImported, toMap, go }: { readonly id: string; readonly onImported?: (names: readonly string[]) => void; readonly onChanged: () => void; readonly toMap: (p: string) => void; readonly go: (p: string) => void }) {
  const t = useT();
  const [texts, setTexts] = useState<readonly string[]>([]);
  const [along, setAlong] = useState<Along | undefined>(undefined);
  const [bad, setBad] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const files = async (list: readonly File[]) => {
    setBad(null);
    const read: string[] = [], packs: Along[] = [];
    for (const f of list) {
      if (!/\.zip$/i.test(f.name)) { read.push(await f.text()); continue; }
      try { const got = await unzip(f); read.push(...got.texts.map((x) => x.text)); packs.push(got); }
      catch (e) { setBad(t('orbisAuthor.zipBroken', { name: f.name })); if (!(e instanceof ZipError)) throw e; return; }
    }
    if (read.length === 0) { if (list.length > 0) setBad(t('orbisAuthor.zipEmpty')); return; }
    setAlong(together(packs));
    setTexts(read);
  };
  const openPage = (world: string, ...rest: string[]) => {
    if (world !== id) { window.location.hash = partPath('orbis', world, ...rest).slice(1); return; }
    if (rest[0] === 'author') go('author'); else toMap('');
  };
  if (texts.length > 0) {
    return (
      <>
        <button type="button" className="wk-link-btn aut-tap aut-back" onClick={() => setTexts([])}>{t('orbisAuthor.otherDocuments')}</button>
        <OrbisImport texts={texts} along={along} preset={id} onChanged={onChanged} onImported={onImported} openWorldPage={openPage} />
      </>
    );
  }
  return (
    <section className="wk-box aut-box">
      <label className="wk-field"><span>{t('importPage.paste')}</span><textarea className="wk-json-text" rows={8} spellCheck={false} value={draft} onChange={(e) => setDraft(e.target.value)} placeholder={t('importPage.pasteHere')} data-aut-text="" /></label>
      <div className="wk-actions">
        <button type="button" className="wk-btn aut-tap" disabled={draft.trim() === ''} onClick={() => { setAlong(undefined); setTexts([draft]); }} data-aut-read="">{t('importPage.read')}</button>
        <label className="wk-btn wk-btn-line aut-tap aut-file">
          {t('importPage.files')}
          <input type="file" multiple accept=".json,.txt,application/json,.zip" onChange={(e) => { const list = [...(e.target.files ?? [])]; e.target.value = ''; void files(list).catch(() => undefined); }} data-aut-files="" />
        </label>
      </div>
      {bad !== null && <p className="wk-error" role="alert">{bad}</p>}
      <p><a className="wk-link-btn aut-tap" href="#/workspace/import">{t('importPage.title')}</a></p>
    </section>
  );
}
