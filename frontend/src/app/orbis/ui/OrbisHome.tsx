/**
 * ORBIS — THE START PAGE: the worlds one can open (own ones and those of one's areas, the last opened first), one main action:
 * go on where one was. For authors "new world" and "import" stand under "More". `#/workspace/cogita/orbis/<world>/…` is a world
 * (`OrbisPage.tsx`). Where the service or its database cannot hold Orbis yet, it says so and offers nothing that would fail.
 */

import { lazy, Suspense, useCallback, useEffect, useState, useSyncExternalStore } from 'react';

import { AreaPick } from '../../areas/AreaPick';
import { loadAreas, type AreaRow } from '../../areas/area';
import { ensurePrivateArea } from '../../calendar/agenda';
import { appLang, LANGS, LANG_NAME, useT } from '../../core/i18n';
import { useMe, useWho, type Me } from '../../core/me';
import { wasCopy } from '../../core/copies';
import type { OpenLibrary } from '../../library/library';
import { parsePath, partPath, spotOf } from '../../routes';
import { Loading } from '../../ui/Loading';
import { MenuButton } from '../../ui/Menu';
import { PageHeader } from '../../ui/PageHeader';
import type { Words } from '../content/content';
import type { LayerId } from '../core/types';
import { missingText, orbisFeatures, type Features } from '../store/features';
import { baseRefused } from '../store/openness';
import { createLayer, myLayers, openLayer, startWorld } from '../store/layer';
import { openedWorlds } from './opened';
import { wordsOf } from './wordsOf';
import { DeleteWorld } from './DeleteWorld';
import { SignInDoor } from './Visit';
import './orbis.css';

const OrbisPage = lazy(() => import('./OrbisPage'));
const TransferView = lazy(() => import('./transfer/TransferView'));

/* -- The address below Orbis ------------------------------------------------------------------------------- */

const heard = (changed: () => void) => {
  window.addEventListener('hashchange', changed);
  window.addEventListener('popstate', changed);
  return () => { window.removeEventListener('hashchange', changed); window.removeEventListener('popstate', changed); };
};
const hashNow = (): string => window.location.hash;

/** `onSignIn`: nobody is signed in, only one world with its address opens (`App.tsx`). */
export default function OrbisHome({ onSignIn }: { readonly onSignIn?: () => void }) {
  const hash = useSyncExternalStore(heard, hashNow);
  const spot = spotOf(parsePath(hash));
  const trail = spot.kind === 'view' && spot.view === 'orbis' ? spot.trail : [];
  const layer = trail[0];
  /* `transfer/<earlier world>`: taking an earlier world into Orbis. */
  if (layer === 'transfer' && trail[1] !== undefined) return <Suspense fallback={<Loading />}><TransferView key={trail[1]} libraryId={trail[1]} go={(path) => { window.location.hash = path; }} /></Suspense>;
  if (layer !== undefined && layer !== '') return <SignInDoor.Provider value={onSignIn ?? null}><Suspense fallback={<Loading />}><OrbisPage key={layer} layer={layer} trail={trail.slice(1)} /></Suspense></SignInDoor.Provider>;
  return <Start />;
}

/* -- The worlds -------------------------------------------------------------------------------------------- */

interface Found {
  readonly row: OpenLibrary;
  /** `null`: not looked at yet, or it cannot be read. */
  readonly world: { readonly title: Words; readonly language: string; readonly state: number; readonly base: LayerId | null } | null;
  readonly unfinished: boolean;
  readonly writes: boolean;
}

function Start() {
  const t = useT();
  const who = useWho();
  const me = useMe(who);
  const [features, setFeatures] = useState<Features | null>(null);
  const [tries, setTries] = useState(0);
  useEffect(() => {
    let alive = true;
    void orbisFeatures().then((f) => { if (alive) setFeatures(f); });
    return () => { alive = false; };
  }, [tries]);

  const head = <PageHeader title={t('app.view.orbis')} />;
  if (features !== null && !features.orbis) {
    return (
      <div className="wk-narrow ui-page" data-orbis="home">
        {head}
        <p className="wk-note" role="status">{missingText(features.why, t)}</p>
        <button type="button" className="wk-btn orb-main-action" onClick={() => { setFeatures(null); setTries((n) => n + 1); }}>{t('orbisHome.again')}</button>
      </div>
    );
  }
  if (me === null && who !== undefined) return <div className="wk-narrow ui-page" data-orbis="home">{head}<p className="wk-note">{t('orbisHome.locked')}</p></div>;
  if (features === null || me === undefined || me === null) return <div className="wk-narrow ui-page" data-orbis="home">{head}<Loading /></div>;
  return <Worlds me={me} />;
}

/** The last opened first, the others by name. */
function ordered(found: readonly Found[], language: string): Found[] {
  const at = new Map(openedWorlds().map((id, i) => [id, i]));
  const name = (f: Found) => (f.world === null ? f.row.name : wordsOf(f.world.title, language, f.world.language));
  return [...found].sort((a, b) => (at.get(a.row.libraryId) ?? 1e9) - (at.get(b.row.libraryId) ?? 1e9) || name(a).localeCompare(name(b), language));
}

function Worlds({ me }: { readonly me: Me }) {
  const t = useT();
  const [found, setFound] = useState<readonly Found[] | null>(null);
  const [areas, setAreas] = useState<readonly AreaRow[]>([]);
  const [failed, setFailed] = useState(false);
  const [tick, setTick] = useState(0);
  const [making, setMaking] = useState(false);
  const [busy, setBusy] = useState(false);
  /* The world whose deleting was asked for. */
  const [going, setGoing] = useState<string | null>(null);
  /* Worlds of one's areas that only this device still has (DECISIONS D84). */
  const [left, setLeft] = useState<readonly { readonly library: string; readonly name: string }[]>([]);

  useEffect(() => {
    let alive = true;
    setFailed(false);
    void (async () => {
      try {
        const [rows, mine] = await Promise.all([myLayers(me.ring), loadAreas()]);
        if (!alive) return;
        setAreas(mine.areas);
        let list: Found[] = rows.map((row) => ({ row, world: null, unfinished: false, writes: row.writes }));
        setFound(list);
        if (!wasCopy('/workspace/libraries')) {
          const mayWrite = mine.areas.filter((a) => a.myLevel === 'write' || a.myLevel === 'admin').map((a) => a.areaId);
          void import('../store/lost').then((m) => m.leftHere(me.ring, rows.map((r) => r.libraryId), mayWrite)).then((got) => { if (alive) setLeft(got); }, () => undefined);
        }
        /* The names stand at once; what each world is comes after, one by one. */
        for (const row of rows) {
          const opened = await openLayer(me.ring, row.libraryId, { index: true });
          if (!alive) return;
          list = list.map((one) => {
            if (one.row.libraryId !== row.libraryId) return one;
            if ('fault' in opened) return { ...one, unfinished: opened.fault.code === 'noWorld' };
            const w = opened.layer.world.data;
            return { ...one, writes: opened.layer.writes, world: { title: w.title, language: w.language, state: w.state, base: w.base?.library ?? null } };
          });
          setFound(list);
        }
      } catch {
        if (alive) setFailed(true);
      }
    })();
    return () => { alive = false; };
  }, [me.ring, tick]);

  const nameOf = useCallback((f: Found) => (f.world === null ? f.row.name : wordsOf(f.world.title, t.lang, f.world.language)), [t.lang]);
  const writable = areas.filter((a) => (a.myLevel === 'write' || a.myLevel === 'admin') && a.heldEpochs > 0);
  const list = found === null ? [] : ordered(found, t.lang);
  const ready = list.filter((f) => !f.unfinished);
  const first = ready[0];

  const who = (f: Found): string => {
    const area = areas.find((a) => a.areaId === f.row.areaId);
    if (f.row.areaPublic === true || (area !== undefined && area.publicLevel !== 'none')) return t('orbisHome.public');
    return area?.personal === true ? t('orbisHome.private') : t('orbisHome.shared');
  };
  const under = (f: Found): string => {
    const base = f.world?.base;
    if (base == null) return '';
    const known = list.find((o) => o.row.libraryId === base);
    return known === undefined ? t('orbisHome.onUnknown') : t('orbisHome.on', { name: nameOf(known) });
  };
  const open = (id: string, ...trail: string[]) => { window.location.hash = partPath('orbis', id, ...trail); };
  /* Every readable world that lies on this one, directly or further up. */
  const lyingOn = (id: string): { id: string; name: string }[] => list.filter((o) => {
    const seen = new Set<string>();
    for (let base = o.world?.base; base != null && !seen.has(base); base = list.find((x) => x.row.libraryId === base)?.world?.base) {
      if (base === id) return true;
      seen.add(base);
    }
    return false;
  }).map((o) => ({ id: o.row.libraryId, name: nameOf(o) }));
  const gone = list.find((f) => f.row.libraryId === going);

  const finish = async (f: Found) => {
    setBusy(true);
    try {
      await startWorld(me.ring, { libraryId: f.row.libraryId, areaId: f.row.areaId }, { handle: handleOf(f.row.name), title: f.row.name, language: appLang(), audience: '', viewpoint: '' });
      open(f.row.libraryId, 'author');
    } catch { setFailed(true); } finally { setBusy(false); }
  };

  const more = [
    { label: t('orbisHome.newWorld'), onSelect: () => setMaking(true) },
    ...ready.filter((f) => f.writes).slice(0, 8).map((f, i) => ({ label: t('orbisHome.importInto', { name: nameOf(f) }), above: i === 0 ? '' : undefined, onSelect: () => open(f.row.libraryId, 'author', 'import') }))
  ];

  return (
    <div className="wk-narrow ui-page" data-orbis="home">
      <div className="orb-head">
        <PageHeader title={t('app.view.orbis')} meta={found !== null && list.length === 0 ? t('orbisHome.lede') : undefined} actions={found !== null && list.length > 0 && !making ? <MenuButton label={t('orbisHome.more')} items={more} /> : undefined} />
      </div>
      {failed && (
        <>
          <p className="wk-error" role="alert">{t('orbisHome.failed')}</p>
          <button type="button" className="wk-btn orb-main-action" onClick={() => setTick((n) => n + 1)}>{t('orbisHome.again')}</button>
        </>
      )}
      {making ? (
        <NewWorld me={me} areas={areas} writable={writable} bases={ready} nameOf={nameOf} onCancel={() => setMaking(false)} />
      ) : gone !== undefined ? (
        <DeleteWorld key={gone.row.libraryId} id={gone.row.libraryId} name={nameOf(gone)} above={lyingOn(gone.row.libraryId)}
          onCancel={() => setGoing(null)} onGone={() => { setGoing(null); setFound(null); setTick((n) => n + 1); }} />
      ) : found === null ? (failed ? null : <Loading />) : list.length === 0 ? (
        <section className="wk-box wk-box-empty">
          <h2 className="wk-h2">{t('orbisHome.emptyTitle')}</h2>
          <p>{t('orbisHome.emptyText')}</p>
          <button type="button" className="wk-btn orb-main-action" onClick={() => setMaking(true)}>{t('orbisHome.newWorld')}</button>
        </section>
      ) : (
        <>
          {first !== undefined && <button type="button" className="wk-btn orb-main-action" onClick={() => open(first.row.libraryId)}>{t('orbisHome.enter', { name: nameOf(first) })}</button>}
          <ul className="wk-box orb-worlds" aria-label={t('orbisHome.listName')}>
            {list.map((f) => (
              <li key={f.row.libraryId} className="orb-world">
                {f.unfinished ? (
                  <span className="wk-line">
                    <span className="wk-line-text"><span className="wk-line-title">{f.row.name}</span><span className="wk-line-sub">{t('orbisHome.unfinished')}</span></span>
                  </span>
                ) : (
                  <a className="wk-line" href={partPath('orbis', f.row.libraryId)}>
                    <span className="wk-line-text">
                      <span className="wk-line-title">{nameOf(f)}</span>
                      <span className="wk-line-sub">{[who(f), under(f)].filter((s) => s !== '').join(' · ')}</span>
                    </span>
                  </a>
                )}
                {f.writes && (
                  <MenuButton
                    label={t('orbisHome.rowMore', { name: nameOf(f) })}
                    items={f.unfinished
                      ? [{ label: t('orbisHome.finish', { name: f.row.name }), disabled: busy, onSelect: () => void finish(f) }, { label: t('orbisHome.delete.menu'), above: '', onSelect: () => setGoing(f.row.libraryId) }]
                      : [{ label: t('orbisHome.edit'), onSelect: () => open(f.row.libraryId, 'author') }, { label: t('orbisHome.import'), onSelect: () => open(f.row.libraryId, 'author', 'import') },
                        { label: t('orbisHome.delete.menu'), above: '', onSelect: () => setGoing(f.row.libraryId) }]}
                  />
                )}
              </li>
            ))}
          </ul>
        </>
      )}
      {left.length > 0 && !making && gone === undefined && (
        <ul className="wk-box orb-worlds" aria-label={t('orbisStore.gone.list')} data-orbis="only-here">
          {left.map((one) => (
            <li key={one.library} className="orb-world">
              <a className="wk-line" href={partPath('orbis', one.library)}>
                <span className="wk-line-text"><span className="wk-line-title">{one.name}</span><span className="wk-line-sub">{t('orbisStore.gone.here')}</span></span>
              </a>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/* -- A new world ------------------------------------------------------------------------------------------- */

/** Letters, digits and hyphens, from the name. */
export function handleOf(name: string): string {
  const plain = name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[\u0142\u0141\u00df]/g, (c) => (c === '\u00df' ? 'ss' : 'l'));
  return plain.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'world';
}

function NewWorld({ me, areas, writable, bases, nameOf, onCancel }: {
  readonly me: Me;
  readonly areas: readonly AreaRow[];
  readonly writable: readonly AreaRow[];
  readonly bases: readonly Found[];
  readonly nameOf: (f: Found) => string;
  readonly onCancel: () => void;
}) {
  const t = useT();
  const personal = areas.find((a) => a.personal === true);
  const [name, setName] = useState('');
  const [language, setLanguage] = useState<string>(appLang());
  const [areaId, setAreaId] = useState(personal?.areaId ?? '');
  const [handle, setHandle] = useState<string | null>(null);
  const [audience, setAudience] = useState('');
  const [viewpoint, setViewpoint] = useState('');
  const [base, setBase] = useState('');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);

  const create = async () => {
    setBusy(true);
    setFailed(null);
    try {
      const area = areaId === '' ? await ensurePrivateArea(me.ring, me.person, areas) : areaId;
      const under = bases.find((f) => f.row.libraryId === base);
      const no = under === undefined ? null : baseRefused(areas.find((a) => a.areaId === area), under.row.libraryId, nameOf(under));
      if (no !== null) { setFailed(no); setBusy(false); return; }
      const id = await createLayer(me.ring, area, {
        handle: handleOf(handle ?? name), title: name.trim(), language, audience: audience.trim(), viewpoint: viewpoint.trim(),
        ...(under?.world == null ? {} : { base: { library: under.row.libraryId, state: under.world.state } })
      });
      window.location.hash = partPath('orbis', id, 'author');
    } catch (e) {
      setFailed(e instanceof Error && e.message !== '' ? e.message : t('orbisHome.form.failed'));
      setBusy(false);
    }
  };

  return (
    <form className="wk-form orb-form" onSubmit={(e) => { e.preventDefault(); void create(); }}>
      <h2 className="wk-h2">{t('orbisHome.form.title')}</h2>
      <label className="wk-field"><span>{t('orbisHome.form.name')}</span><input value={name} onChange={(e) => setName(e.target.value)} required autoFocus /></label>
      <label className="wk-field">
        <span>{t('orbisHome.form.language')}</span>
        <select value={language} onChange={(e) => setLanguage(e.target.value)}>{LANGS.map((l) => <option key={l} value={l}>{LANG_NAME[l]}</option>)}</select>
      </label>
      <label className="wk-field">
        <span>{t('orbisHome.form.who')}</span>
        <AreaPick label={t('orbisHome.form.who')} value={areaId} onChange={setAreaId} areas={areas} only={writable} extras={personal === undefined ? [{ value: '', label: t('orbisHome.form.onlyMe') }] : []} />
      </label>
      {bases.some((f) => f.world !== null) && (
        <label className="wk-field">
          <span>{t('orbisHome.form.base')}</span>
          <select value={base} onChange={(e) => setBase(e.target.value)}>
            <option value="">{t('orbisHome.form.noBase')}</option>
            {bases.filter((f) => f.world !== null).map((f) => <option key={f.row.libraryId} value={f.row.libraryId}>{nameOf(f)}</option>)}
          </select>
        </label>
      )}
      <details>
        <summary>{t('orbisHome.more')}</summary>
        <label className="wk-field"><span>{t('orbisHome.form.handle')}</span><input value={handle ?? (name === '' ? '' : handleOf(name))} onChange={(e) => setHandle(e.target.value)} /></label>
        <p className="orb-say">{t('orbisHome.form.handleHint')}</p>
        <label className="wk-field"><span>{t('orbisHome.form.audience')}</span><input value={audience} onChange={(e) => setAudience(e.target.value)} /></label>
        <label className="wk-field"><span>{t('orbisHome.form.viewpoint')}</span><input value={viewpoint} onChange={(e) => setViewpoint(e.target.value)} /></label>
      </details>
      {failed !== null && <p className="wk-error" role="alert">{failed}</p>}
      <div className="wk-actions">
        <button type="submit" className="wk-btn" disabled={busy || name.trim() === ''}>{busy ? t('orbisHome.form.creating') : t('orbisHome.form.create')}</button>
        <button type="button" className="wk-btn wk-btn-quiet" onClick={onCancel}>{t('orbisHome.form.cancel')}</button>
      </div>
    </form>
  );
}
