/**
 * THE PAGE "RIGHTS" OF A LIBRARY (behind the trial "sources", only for whoever may write): all its sources with what is known and a proposal; change single
 * lines, confirm once, take the whole run back. Below: "this library keeps rights", and what is open to others already.
 *
 * Nothing on this page moves a text or changes an id. What reaches whom decides the service, by the marks this page sends together with the records.
 */

import { useCallback, useEffect, useMemo, useState } from 'react';

import { useT } from '../../core/i18n';
import type { Me } from '../../core/me';
import { WorkspaceError } from '../../core/session';
import { viewPath } from '../../routes';
import { Loading } from '../../ui/Loading';
import { toast } from '../../ui/dialogs';
import type { AreaRow } from '../../areas/area';
import { openedLibraryRows, type OpenLibrary } from '../library';
import { ids, personName, str, type Lookup } from '../libraryKinds';
import { storeOf, type LibraryStore } from '../libraryStore';
import { storesNotOpen } from '../pointsAt';
import type { Meeting } from './csv';
import { diedFrom, fromLine } from './csv';
import { needsWord } from './outside';
import { propose, type Proposal } from './propose';
import { closed } from './rights';
import { RightsLine, type LineOf } from './RightsLine';
import { GuardBox, OutsideBox, RunsBox, ShiftWords, WaitsBox } from './RightsGuard';
import { RightsTable } from './RightsTable';
import type { Choice, Placed, Target } from './run';
import { rightsServed } from './service';
import { askService, behind, catchUp, everything, knownOf, letThrough, moved, prepareRun, runIt, waiting, type HeldThere, type Prepared } from './work';
import './rights.css';

const PAGE = 50;
const FILTERS = ['all', 'changes', 'look', 'free', 'closed', 'nothing'] as const;
type Filter = (typeof FILTERS)[number];
const partKey = (text: string, part: string): string => `${text}|${part}`;

export function RightsPage({ me, store, library, areas }: { me: Me; store: LibraryStore; library: OpenLibrary; areas: readonly AreaRow[] }) {
  const t = useT();
  const [served, setServed] = useState<boolean | null>(null);
  const [there, setThere] = useState<HeldThere | null>(null);
  const [choices, setChoices] = useState<ReadonlyMap<string, Choice | null>>(new Map());
  const [meeting, setMeeting] = useState<Meeting | null>(null);
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');
  const [limit, setLimit] = useState(PAGE);
  const [preview, setPreview] = useState<Prepared | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const [tick, setTick] = useState(0);

  const ask = useCallback(async () => { setThere(await askService(store)); }, [store]);
  useEffect(() => {
    let alive = true;
    void (async () => {
      const yes = await rightsServed();
      if (!alive) return;
      setServed(yes);
      if (yes) await ask().catch((e: unknown) => { if (alive) setFailed(e instanceof WorkspaceError ? e.message : t('common.failed')); });
    })();
    return () => { alive = false; };
  }, [ask, t]);

  const act = async (todo: () => Promise<unknown>, done?: string) => {
    setBusy(true); setFailed(null);
    try { await todo(); await ask(); setTick((n) => n + 1); if (done !== undefined) toast(done); } catch (e) { setFailed(e instanceof WorkspaceError ? e.message : t('common.failed')); } finally { setBusy(false); }
  };

  const elsewhere = storesNotOpen(['books', 'liturgy', 'knowledge']);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const entries = useMemo(everything, [store.revision, tick]);
  const known = useMemo(() => knownOf(entries, there?.agreed), [entries, there]);
  const look = useMemo((): Lookup => { const at = new Map(entries.map((e) => [e.id.toLowerCase(), e])); return { get: (id) => at.get(id.toLowerCase()), byKey: () => undefined } as Lookup; }, [entries]);
  const died = useMemo(() => (meeting === null ? new Map<string, number>() : diedFrom(meeting.met)), [meeting]);

  const lines = useMemo(() => {
    const met = new Map((meeting?.met ?? []).map((m) => [m.entry.id, m.line])), today = new Date();
    return entries.filter((e) => e.libraryId === store.libraryId && needsWord(e)).map((e): LineOf => {
      const years: Proposal = e.kind === 'work' ? propose(e, look, today, died) : { state: 'unclear', why: 'nothing', sure: false, by: 'years', people: [] };
      const line = met.get(e.id), proposal = line === undefined ? years : fromLine(line, years);
      const people = ids(e.data, 'authors').concat(ids(e.data, 'composers')).flatMap((id) => { const p = look.get(id); return p === undefined ? [] : [personName(p.data)]; });
      return { entry: e, title: store.title(e as never), sub: [people.join(', '), str(e.data, 'year')].filter(Boolean).join(' · '), now: known.of(e.id), record: known.records.about(e.id) !== null, proposal, fromTable: line !== undefined };
    }).sort((a, b) => a.title.localeCompare(b.title, t.locale));
  }, [entries, store, known, look, died, meeting, t.locale]);

  /** What will be written for a line: my own choice, otherwise a proposal one can rely on, where nobody has spoken yet. */
  const chosen = useCallback((l: LineOf): Choice | null | undefined => {
    if (choices.has(l.entry.id)) return choices.get(l.entry.id);
    if (!l.proposal.sure || (l.record && !l.fromTable) || (l.record && l.now?.state === l.proposal.state)) return undefined;
    const { state, why, by, licence, from, until } = l.proposal;
    return { state, why, by, ...(licence === undefined ? {} : { licence }), ...(from === undefined ? {} : { from }), ...(until === undefined ? {} : { until }) };
  }, [choices]);

  const targets = useMemo((): Target[] => {
    const out: Target[] = lines.flatMap((l) => { const choice = chosen(l); return choice === undefined ? [] : [{ of: l.entry.id, choice }]; });
    for (const [key, choice] of choices) { const [of, item] = key.split('|'); if (item !== undefined) out.push({ of: of!, item, choice }); }
    return out;
  }, [lines, chosen, choices]);

  const mine = useMemo(() => new Set(areas.filter((a) => a.personal === true).map((a) => a.areaId)), [areas]);
  if (!library.writes) return <p className="wk-note">{t('rights.page.readOnly')}</p>;
  if (served === null) return <Loading label={t('common.loading')} />;
  if (!served) return <p className="wk-note">{t('rights.page.notServed')}</p>;

  const set = (key: string, choice: Choice | null | undefined) => {
    setPreview(null);
    setChoices((had) => { const next = new Map(had); if (choice === undefined) next.delete(key); else next.set(key, choice); return next; });
  };
  const is: Readonly<Record<Filter, (l: LineOf) => boolean>> = {
    all: () => true, changes: (l) => chosen(l) !== undefined, look: (l) => !l.record && !l.proposal.sure, free: (l) => l.now !== null && !closed(l.now.state), closed: (l) => l.now !== null && closed(l.now.state), nothing: (l) => l.now === null
  };
  const words = query.trim().toLocaleLowerCase(t.locale), shown = lines.filter((l) => is[filter](l) && (words === '' || `${l.title} ${l.sub} ${l.entry.key ?? ''}`.toLocaleLowerCase(t.locale).includes(words)));
  const late = there === null ? 0 : behind(there, entries), waits = there === null ? [] : waiting(there, entries);
  const openAll = () => act(async () => { const rows = openedLibraryRows(); await Promise.all(elsewhere.map((s) => { const row = rows.find((r) => r.libraryId === s.libraryId); return row === undefined ? null : storeOf(me.ring, row).ready(); })); });

  return (
    <div className="rt-page" data-rights-page="">
      <p className="wk-lede">{t('rights.page.lede')}</p>
      <p className="rt-note">{t('rights.page.law')}</p>
      {elsewhere.length > 0 && <p className="wk-note" data-rights-elsewhere="">{t('rights.page.elsewhere', { count: elsewhere.length })} <button type="button" className="wk-link-btn" disabled={busy} onClick={() => void openAll()}>{t('rights.page.openAll')}</button></p>}

      <section className="wk-box" aria-labelledby="rt-sources">
        <h2 className="wk-h2" id="rt-sources">{t('rights.page.sources')}</h2>
        <RightsTable works={lines.map((l) => l.entry)} entries={entries} look={look} name={library.name} onMeeting={(m) => { setMeeting(m); setPreview(null); }}
          onSaid={(all) => { setPreview(null); setChoices((had) => new Map([...had, ...all.map((x) => [x.part === undefined ? x.id : partKey(x.id, x.part), x.choice] as const)])); }} />
        <div className="rt-tools">
          <input type="search" value={query} placeholder={t('rights.page.search')} aria-label={t('rights.page.search')} onChange={(e) => { setQuery(e.target.value); setLimit(PAGE); }} />
          <div className="wk-chips" role="group" aria-label={t('rights.page.show')}>
            {FILTERS.map((f) => <button key={f} type="button" className={`wk-chip rt-filter${f === filter ? ' is-on' : ''}`} aria-pressed={f === filter} data-rights-filter={f} onClick={() => { setFilter(f); setLimit(PAGE); }}>{t(`rights.filters.${f}`)} {lines.filter(is[f]).length}</button>)}
          </div>
        </div>
        {shown.length === 0 && <p className="wk-empty">{t('rights.page.none')}</p>}
        <ul className="rt-list">
          {shown.slice(0, limit).map((l) => <RightsLine key={l.entry.id} line={l} choice={chosen(l)} parts={choices} known={known} entries={entries} open={library.areaPublic === true} disabled={busy} onChoice={(c) => set(l.entry.id, c)} onPart={(text, part, c) => set(partKey(text, part), c)} />)}
        </ul>
        {shown.length > limit && <button type="button" className="wk-btn wk-btn-quiet" onClick={() => setLimit(limit + PAGE)}>{t('rights.page.more', { count: shown.length - limit })}</button>}

        <div className="wk-actions">
          <button type="button" className="wk-btn" data-rights-look="" disabled={busy || targets.length === 0} onClick={() => setPreview(prepareRun(store.libraryId, targets, died))}>{t('rights.page.preview', { count: targets.length })}</button>
          {(choices.size > 0 || meeting !== null) && <button type="button" className="wk-link-btn" disabled={busy} onClick={() => { setChoices(new Map()); setMeeting(null); setPreview(null); }}>{t('rights.page.forget')}</button>}
        </div>
        {preview !== null && there !== null && (
          <div className="wk-note" role="status" data-rights-preview="">
            {preview.plan.records + preview.plan.people === 0 ? <p>{t('rights.preview.nothing')}</p> : <>
              <p>{t('rights.preview.records', { count: preview.plan.records })}{preview.plan.people > 0 && ` ${t('rights.preview.people', { count: preview.plan.people })}`}</p>
              {preview.plan.closed.length > 0 && <p>{t('rights.preview.closed', { count: preview.plan.closed.length })}</p>}
              {there.guard.keeps ? <ShiftWords list={moved(there, preview.after)} readers={there.guard.readers} /> : <p>{t('rights.preview.notYet')}</p>}
              <p className="rt-note">{t('rights.preview.back')}</p>
              <div className="wk-actions"><button type="button" className="wk-btn" data-rights-save="" disabled={busy} onClick={() => void act(async () => { await runIt(preview); setPreview(null); setChoices(new Map()); setMeeting(null); }, t('rights.preview.done'))}>{t('rights.preview.save')}</button></div>
            </>}
          </div>
        )}
        {late > 0 && preview === null && <p className="wk-note" data-rights-late="">{t('rights.page.late', { count: late })} <button type="button" className="wk-link-btn" disabled={busy} onClick={() => void act(catchUp, t('rights.preview.done'))}>{t('rights.page.catchUp')}</button></p>}
        {there !== null && waits.length > 0 && preview === null && <WaitsBox there={there} entries={entries} list={waits} disabled={busy} onLet={() => void act(letThrough, t('rights.preview.done'))} />}
        {failed !== null && <p className="wk-error" role="alert">{failed}</p>}
        <RunsBox entries={entries} library={store.libraryId} disabled={busy} act={act} />
      </section>

      {there !== null && <GuardBox there={there} entries={entries} library={library} disabled={busy} act={act} />}
      <OutsideBox mine={mine} entries={entries} known={known} tick={tick + store.revision} href={(e: Placed) => viewPath('library', e.libraryId, e.id)} />
    </div>
  );
}

export default RightsPage;
