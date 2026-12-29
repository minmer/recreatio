/**
 * THE ONE IMPORT PAGE — A DOCUMENT OF ANOTHER PART. What it is and where it belongs; then either the import field of that part, right
 * here (persons, the home view, an area), or straight to the place where it stands, with the document filled in (`held.ts`).
 */

import { useEffect, useMemo, useState } from 'react';

import { AreaPick } from '../areas/AreaPick';
import { loadAreas, type AreaRow } from '../areas/area';
import { useT } from '../core/i18n';
import { useMe, useWho } from '../core/me';
import type { ImportCheck } from '../importCheck/check';
import { libraryKindOf, loadLibraries, openLibraries, type OpenLibrary } from '../library/library';
import { partPath, viewPath } from '../routes';
import { later } from '../ui/later';
import { Loading } from '../ui/Loading';
import { MessageList } from '../ui/MessageList';
import { isLexicon } from './documents';
import type { ImportId } from './formats';
import { holdDocument } from './held';
import { PLACES, type Collection, type Place } from './places';

const PersonsJson = later(() => import('../account/PersonsJsonPanel').then((m) => m.PersonsJsonPanel));
const ViewJson = later(() => import('../workspace/ViewJsonPanel').then((m) => m.ViewJsonPanel));
const AreaJson = later(() => import('../areas/AreaJsonPanel').then((m) => m.AreaJsonPanel));

export interface Waiting { readonly id: ImportId; readonly format: string; readonly value: unknown; readonly text: string }

const KEPT = 'recreatio.import.collection.';
const remembered = (kind: string): string => { try { return globalThis.localStorage?.getItem(KEPT + kind) ?? ''; } catch { return ''; } };
const keep = (kind: string, id: string): void => { try { globalThis.localStorage?.setItem(KEPT + kind, id); } catch { /* Not remembered. */ } };

export const whereWords = (t: ReturnType<typeof useT>, place: Place): string => (place.view === 'learn' ? t('app.view.learnEarlier') : t(`app.view.${place.view}`));

/** `onOpened`: the document is on its way to its part. */
export function Elsewhere({ doc, onOpened }: { readonly doc: Waiting; readonly onOpened?: () => void }) {
  const t = useT();
  const place = PLACES[doc.id]!;
  return (
    <section className="wk-box imp-box" data-imp-elsewhere={doc.id}>
      <h2 className="wk-h2">{isLexicon(doc) ? t('importPage.lexicon.kind') : t(`importPage.kind.${doc.id}`)}</h2>
      <p>{t('importPage.belongs', { place: whereWords(t, place) })}</p>
      {place.way === 'here' ? <Here doc={doc} /> : (
        <>
          {/* A Lexicon document is checked where its kinds are: here it would only say that they are unknown. */}
          {!isLexicon(doc) && <Found doc={doc} />}
          {place.way !== 'pick' ? <Go doc={doc} place={place} onOpened={onOpened} />
            : isLexicon(doc) ? <Lexicon doc={doc} place={place} onOpened={onOpened} />
              : <Pick doc={doc} place={place} onOpened={onOpened} />}
        </>
      )}
    </section>
  );
}

/** What the part's own check reads in it — checked without your data, which only the page there knows. */
function Found({ doc }: { readonly doc: Waiting }) {
  const t = useT();
  const [check, setCheck] = useState<ImportCheck | null | undefined>(undefined);
  useEffect(() => {
    let alive = true;
    setCheck(undefined);
    if (doc.id === 'cantorium') { setCheck(null); return undefined; }
    void import('../importCheck/registry').then((m) => m.checkImport(doc.id, doc.value)).then((c) => { if (alive) setCheck(c); }, () => { if (alive) setCheck(null); });
    return () => { alive = false; };
  }, [doc]);
  if (check === undefined) return <p className="wk-note" role="status">{t('importPage.checking')}</p>;
  if (check === null) return null;
  const errors = check.messages.filter((m) => m.level === 'error').map((m) => m.text);
  const warnings = check.messages.filter((m) => m.level !== 'error').map((m) => m.text);
  return (
    <div className="imp-found" title={t('importPage.compareThere')}>
      {errors.length > 0 && (
        <div className="imp-errors" role="alert">
          <p>{t('importPage.errorsAlone', { count: errors.length })}</p>
          <MessageList lines={errors} />
        </div>
      )}
      {check.changes.length + check.removals.length > 0 && (
        <details open={check.removals.length > 0}>
          <summary>{t('importPage.inside', { count: check.changes.length + check.removals.length })}</summary>
          <ul>{[...check.removals.map((x) => t('importPage.removes', { what: x })), ...check.changes].slice(0, 100).map((x, i) => <li key={i}>{x}</li>)}</ul>
        </details>
      )}
      {warnings.length > 0 && (
        <details>
          <summary>{t('importPage.warnings', { count: warnings.length })}</summary>
          <MessageList lines={warnings} />
        </details>
      )}
    </div>
  );
}

const hold = (doc: Waiting) => holdDocument({ id: doc.id, format: doc.format, value: doc.value, text: doc.text });

type PartProps = { readonly doc: Waiting; readonly place: Place; readonly onOpened?: () => void };

function Go({ doc, place, onOpened }: PartProps) {
  const t = useT();
  return (
    <>
      <p>{t(`importPage.where.${doc.id}`)}</p>
      <div className="wk-actions">
        <button type="button" className="wk-btn imp-main" onClick={() => { onOpened?.(); hold(doc); window.location.hash = (place.view === 'orbis' ? partPath('orbis') : partPath(place.view)).slice(1); }} data-imp-go="">
          {t('importPage.open', { place: whereWords(t, place) })}
        </button>
      </div>
    </>
  );
}

function Pick({ doc, place, onOpened }: PartProps) {
  const t = useT();
  const who = useWho();
  const me = useMe(who);
  const kind = place.collection!;
  const [rows, setRows] = useState<readonly OpenLibrary[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [chosen, setChosen] = useState('');
  useEffect(() => {
    if (me === undefined || me === null) return undefined;
    let alive = true;
    void loadLibraries().then((list) => openLibraries(me.ring, list.libraries)).then((all) => {
      if (!alive) return;
      const fit = all.filter((r) => r.writes && libraryKindOf(r) === (kind as Collection));
      setRows(fit);
      const before = remembered(kind);
      setChosen(fit.some((r) => r.libraryId === before) ? before : fit.length === 1 ? fit[0]!.libraryId : '');
    }, () => { if (alive) setFailed(true); });
    return () => { alive = false; };
  }, [me, kind]);
  if (failed) return <p className="wk-error" role="alert">{t('importPage.collectionsFailed')}</p>;
  if (rows === null) return <Loading />;
  if (rows.length === 0) {
    return <p className="wk-note">{t(`importPage.none.${kind}`)} <a className="wk-link-btn imp-tap" href={partPath(place.view === 'learn' ? 'knowledge' : place.view)}>{t('importPage.open', { place: whereWords(t, place) })}</a></p>;
  }
  return (
    <>
      <label className="wk-field">
        <span>{t(`importPage.into.${kind}`)}</span>
        <select value={chosen} onChange={(e) => setChosen(e.target.value)}>
          {chosen === '' && <option value="">{t('importPage.pickOne')}</option>}
          {rows.map((r) => <option key={r.libraryId} value={r.libraryId}>{r.name}</option>)}
        </select>
      </label>
      <p>{t(`importPage.where.${doc.id}`)}</p>
      <div className="wk-actions">
        <button type="button" className="wk-btn imp-main" disabled={chosen === ''} onClick={() => { onOpened?.(); keep(kind, chosen); hold(doc); window.location.hash = place.inside!(chosen).slice(1); }} data-imp-go="">
          {t('importPage.openThere')}
        </button>
      </div>
    </>
  );
}

/**
 * A DOCUMENT FOR A LEXICON: it needs the ready-made Lexicon kinds. One choice does it all — a new Lexicon or one that is there; the
 * kinds are added if they are missing (only added, never changed), then its import opens with the document.
 */
function Lexicon({ doc, place, onOpened }: PartProps) {
  const t = useT();
  const who = useWho();
  const me = useMe(who);
  const [rows, setRows] = useState<readonly OpenLibrary[] | null>(null);
  const [chosen, setChosen] = useState('');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const value = doc.value as { name?: unknown };
  const [name, setName] = useState(typeof value.name === 'string' ? value.name.replace(/^Lexicon:\s*/i, '') : '');
  useEffect(() => {
    if (me === undefined || me === null) return undefined;
    let alive = true;
    void loadLibraries().then((list) => openLibraries(me.ring, list.libraries)).then((all) => {
      if (!alive) return;
      const fit = all.filter((r) => r.writes && libraryKindOf(r) === 'knowledge');
      const before = remembered('lexicon');
      setRows(fit);
      setChosen(fit.some((r) => r.libraryId === before) ? before : 'new');
    }, () => { if (alive) setFailed(t('importPage.collectionsFailed')); });
    return () => { alive = false; };
  }, [me, t]);
  if (rows === null || me === undefined || me === null) return failed === null ? <Loading /> : <p className="wk-error" role="alert">{failed}</p>;

  const open = async () => {
    setBusy(true);
    setFailed(null);
    try {
      let row = rows.find((r) => r.libraryId === chosen);
      let at: { libraryId: string; areaId: string };
      if (row !== undefined) at = { libraryId: row.libraryId, areaId: row.areaId };
      else {
        const [{ createLibrary }, { ensurePrivateArea }] = await Promise.all([import('../library/library'), import('../calendar/agenda')]);
        const areaId = await ensurePrivateArea(me.ring, me.person, (await loadAreas()).areas);
        at = { libraryId: await createLibrary(me.ring, areaId, name.trim() === '' ? 'Lexicon' : name.trim(), 'knowledge'), areaId }; // i18n-ignore: name of the part
      }
      await (await import('../cogita/lexicon/start')).startLexicon(me.ring, at, null, true);
      keep('lexicon', at.libraryId);
      onOpened?.();
      hold(doc);
      window.location.hash = place.inside!(at.libraryId).slice(1);
    } catch (e) {
      setFailed(e instanceof Error && e.message !== '' ? e.message : t('common.failed'));
      setBusy(false);
    }
  };
  return (
    <>
      <label className="wk-field">
        <span>{t('importPage.into.lexicon')}</span>
        <select value={chosen} onChange={(e) => setChosen(e.target.value)} data-imp-lexicon="">
          <option value="new">{t('importPage.lexicon.new')}</option>
          {rows.map((r) => <option key={r.libraryId} value={r.libraryId}>{r.name}</option>)}
        </select>
      </label>
      {chosen === 'new' && <label className="wk-field"><span>{t('common.name')}</span><input value={name} onChange={(e) => setName(e.target.value)} /></label>}
      <p>{t('importPage.lexicon.says')}</p>
      {failed !== null && <p className="wk-error" role="alert">{failed}</p>}
      <div className="wk-actions">
        <button type="button" className="wk-btn imp-main" disabled={busy} onClick={() => void open()} data-imp-go="">{busy ? t('importPage.lexicon.making') : t('importPage.openThere')}</button>
      </div>
    </>
  );
}

/** The import field of the part itself, on this page: it takes the held document when it appears. */
function Here({ doc }: { readonly doc: Waiting }) {
  const t = useT();
  const who = useWho();
  const me = useMe(who);
  const [areas, setAreas] = useState<readonly AreaRow[] | null>(null);
  const [areaId, setAreaId] = useState(() => remembered('area'));
  const isArea = doc.id === 'area';
  useEffect(() => {
    if (!isArea) return undefined;
    let alive = true;
    void loadAreas().then((found) => { if (alive) setAreas(found.areas); }, () => { if (alive) setAreas([]); });
    return () => { alive = false; };
  }, [isArea]);
  const writable = useMemo(() => (areas ?? []).filter((a) => a.myLevel === 'admin'), [areas]);
  const area = writable.find((a) => a.areaId === areaId);
  /* One group to choose from: chosen. */
  useEffect(() => { if (writable.length === 1 && area === undefined) setAreaId(writable[0]!.areaId); }, [writable, area]);
  useEffect(() => { if (!isArea || area !== undefined) hold(doc); }, [doc, isArea, area]);
  if (who == null || me === undefined) return <Loading />;
  if (doc.id === 'persons') return <PersonsJson who={who} onImported={() => undefined} />;
  if (doc.id === 'workspace-view') return <ViewJson />;
  if (areas === null) return <Loading />;
  if (writable.length === 0) return <p className="wk-note">{t('importPage.none.area')} <a className="wk-link-btn imp-tap" href={viewPath('areas')}>{t('importPage.open', { place: t('app.view.areas') })}</a></p>;
  return (
    <>
      <label className="wk-field">
        <span>{t('importPage.into.area')}</span>
        <AreaPick label={t('importPage.into.area')} value={areaId} onChange={(id) => { keep('area', id); setAreaId(id); }} areas={areas} only={writable} />
      </label>
      {area !== undefined && <AreaJson key={area.areaId} area={area} ring={me?.ring ?? null} who={who} />}
    </>
  );
}
