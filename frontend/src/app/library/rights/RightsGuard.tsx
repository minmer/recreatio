/** "This library keeps rights" — first what would no longer reach whom, then the switch. And what is open to others already, and the runs one can take back. */

import { useEffect, useMemo, useState } from 'react';

import { useT } from '../../core/i18n';
import type { OpenLibrary } from '../library';
import { openedLibraryNames, openedLibraryRow } from '../library';
import { loadedStores } from '../libraryStore';
import { readByAll } from '../../refs/publicOnly';
import type { Known } from './known';
import type { Shift } from './marks';
import { outside, type Finding } from './outside';
import { runsIn, type Placed } from './run';
import { loadGuard, switchGuard, type GuardSaid, type Readers } from './service';
import { behind, filesOfEntry, letThrough, mayWrite, moved, undoIt, waiting, type HeldThere } from './work';

type Act = (todo: () => Promise<unknown>, done?: string) => Promise<void>;

/** Which of the readers a library really has would lose, or get, how many texts and files. */
export function ShiftWords({ list, readers }: { readonly list: readonly Shift[]; readonly readers: Readers }) {
  const t = useT();
  const groups = ([['members', 1], ['classes', 2], ['links', 3], ['everybody', 4]] as const).filter(([who]) => readers[who]);
  const lose = groups.map(([who, level]) => [who, list.filter((s) => s.from >= level && s.to < level).length] as const).filter(([, n]) => n > 0);
  const get = groups.map(([who, level]) => [who, list.filter((s) => s.from < level && s.to >= level).length] as const).filter(([, n]) => n > 0);
  if (lose.length + get.length === 0) return <p>{t('rights.guard.nobody')}</p>;
  return (
    <ul className="rt-shifts" data-rights-shifts="">
      {lose.map(([who, count]) => <li key={`-${who}`}>{t('rights.guard.lose', { who: t(`rights.readers.${who}`), count })}</li>)}
      {get.map(([who, count]) => <li key={`+${who}`}>{t('rights.guard.get', { who: t(`rights.readers.${who}`), count })}</li>)}
    </ul>
  );
}

/** The names of these things, for whoever wants to read them all. */
function Names({ list, there, entries }: { readonly list: readonly Shift[]; readonly there: HeldThere; readonly entries: readonly Placed[] }) {
  const t = useT();
  const names = useMemo(() => {
    const of = new Map<string, string>();
    for (const e of entries) if (Array.isArray(e.data.parts)) for (const p of e.data.parts as { id?: unknown; label?: unknown }[]) if (typeof p?.id === 'string') of.set(p.id.toLowerCase(), `${there.store.title(e as never)} — ${typeof p.label === 'string' ? p.label : ''}`);
    for (const e of there.store.all()) { of.set(e.id.toLowerCase(), there.store.title(e)); for (const f of there.store.filesOf(e.id)) of.set(f.file.toLowerCase(), `${there.store.title(e)} — ${f.name ?? t('rights.guard.file')}`); }
    return [...new Set(list.map((s) => of.get((s.one.entryId ?? s.one.fileId ?? '').toLowerCase()) ?? t('rights.guard.unnamed')))].sort((a, b) => a.localeCompare(b, t.locale));
  }, [list, there, entries, t]);
  if (names.length === 0) return null;
  return <details><summary>{t('rights.guard.which', { count: names.length })}</summary><ul className="rt-fold">{names.slice(0, 300).map((n) => <li key={n}>{n}</li>)}{names.length > 300 && <li>{t('rights.guard.andMore', { count: names.length - 300 })}</li>}</ul></details>;
}

/** What the records let go further than the members, and whoever leads has not let through yet. */
export function WaitsBox({ there, entries, list, disabled, onLet }: { readonly there: HeldThere; readonly entries: readonly Placed[]; readonly list: readonly Shift[]; readonly disabled: boolean; readonly onLet: () => void }) {
  const t = useT(), { leads } = there.guard;
  return (
    <div className="wk-note" data-rights-waits={list.length}>
      <p>{t(leads ? 'rights.waits.leads' : 'rights.waits.title', { count: list.length })}</p>
      {leads && <ShiftWords list={list} readers={there.guard.readers} />}
      <Names list={list} there={there} entries={entries} />
      {leads && <div className="wk-actions"><button type="button" className="wk-btn wk-btn-quiet" data-rights-let="" disabled={disabled} onClick={onLet}>{t('rights.waits.let')}</button></div>}
    </div>
  );
}

export function GuardBox({ there, entries, library, disabled, act }: { readonly there: HeldThere; readonly entries: readonly Placed[]; readonly library: OpenLibrary; readonly disabled: boolean; readonly act: Act }) {
  const t = useT();
  const [asked, setAsked] = useState(false), { guard } = there;
  const list = useMemo(() => moved(there, entries, false), [there, entries]);
  /* Only what a reader there really is would lose. */
  const lost = list.filter((s) => s.to < s.from && ([['members', 1], ['classes', 2], ['links', 3], ['everybody', 4]] as const).some(([who, level]) => guard.readers[who] && s.from >= level && s.to < level));
  if (!guard.may) return null;
  /* Off: everything that is held back goes out again, to whoever reads the library. The service counts it, with the earlier versions this page does not see. */
  const wide = guard.back, shut = guard.keeps && guard.open && wide > 0;
  const who = (['members', 'classes', 'links', 'everybody'] as const).filter((r) => guard.readers[r]).map((r) => t(`rights.readers.${r}`));
  const flip = () => act(async () => {
    /* What was just shown is what the records say, so all of it goes along: only whoever leads comes this far. */
    if (!guard.keeps && behind(there, entries) + waiting(there, entries).length > 0) await letThrough();
    await switchGuard(library.libraryId, !guard.keeps, guard.keeps ? wide : undefined);
    setAsked(false);
    /* What is printed or shown to others from here follows the records from now on, or no longer. */
    await there.store.sync();
  }, t(guard.keeps ? 'rights.guard.isOff' : 'rights.guard.isOn'));
  return (
    <section className="wk-box" aria-labelledby="rt-guard" data-rights-guard={guard.keeps ? 'on' : 'off'}>
      <h2 className="wk-h2" id="rt-guard">{t('rights.guard.title')}</h2>
      <p>{t(guard.keeps ? 'rights.guard.on' : 'rights.guard.off')}</p>
      <ul className="rt-note rt-honest">{(['whom', 'elsewhere', 'words', 'public', 'whole', 'off'] as const).map((k) => <li key={k}>{t(`rights.guard.honest.${k}`)}</li>)}</ul>
      {!guard.leads && <p className="wk-note">{t('rights.guard.leads')}</p>}
      {guard.leads && !asked && <div className="wk-actions"><button type="button" className={guard.keeps ? 'wk-btn wk-btn-quiet' : 'wk-btn'} data-rights-ask="" disabled={disabled} onClick={() => setAsked(true)}>{t(guard.keeps ? 'rights.guard.askOff' : 'rights.guard.askOn')}</button></div>}
      {guard.leads && asked && <div className="wk-note" role="status" data-rights-what="">
          {guard.keeps ? <p data-rights-off="">{shut ? t('rights.guard.public', { count: wide }) : wide === 0 ? t('rights.guard.nobody') : `${t('rights.guard.wide', { count: wide })} ${who.length === 0 ? t('rights.guard.wideNobody') : t('rights.guard.wideWho', { list: who.join(', ') })}`}</p> : <><p>{t('rights.guard.what')}</p><ShiftWords list={list} readers={guard.readers} /><Names list={lost} there={there} entries={entries} /></>}
          <div className="wk-actions">
            {!shut && <button type="button" className="wk-btn" data-rights-switch="" disabled={disabled} onClick={() => void flip()}>{t(guard.keeps ? 'rights.guard.turnOff' : 'rights.guard.turnOn')}</button>}
            <button type="button" className="wk-link-btn" disabled={disabled} onClick={() => setAsked(false)}>{t('common.cancel')}</button>
          </div>
        </div>}
    </section>
  );
}

export function RunsBox({ entries, library, disabled, act }: { readonly entries: readonly Placed[]; readonly library: string; readonly disabled: boolean; readonly act: Act }) {
  const t = useT();
  const runs = useMemo(() => runsIn(entries).filter((r) => r.library === library), [entries, library]);
  const [note, setNote] = useState('');
  if (runs.length === 0) return note === '' ? null : <p className="wk-note" role="status">{note}</p>;
  return (
    <details className="rt-runs" data-rights-runs={runs.length}><summary>{t('rights.runs.title', { count: runs.length })}</summary>
      <p className="rt-note">{t('rights.runs.says')}</p>
      <ul>{runs.map((r) => <li key={r.id}>{new Date(r.on).toLocaleDateString(t.locale)} · {t('rights.runs.what', { count: r.undo.records.length })}{' '}
        <button type="button" className="wk-link-btn" data-rights-undo="" disabled={disabled} onClick={() => void act(async () => { const { back, stays } = await undoIt(r); setNote(stays === 0 ? t('rights.runs.back', { count: back }) : t('rights.runs.backSome', { count: back, stays })); })}>{t('rights.runs.undo')}</button></li>)}</ul>
      {note !== '' && <p role="status">{note}</p>}
    </details>
  );
}

const PER = 40;
/** Whom a library reaches, as far as this browser knows: everybody, or anybody but me. */
const openOf = (mine: ReadonlySet<string>) => (libraryId: string): 'everybody' | 'others' | null => {
  const row = openedLibraryRow(libraryId);
  return row === undefined ? null : row.areaPublic === true ? 'everybody' : mine.has(row.areaId) ? null : 'others';
};

/** `mine`: the groups that are only for me. */
export function OutsideBox({ mine, entries, known, tick, href }: { readonly mine: ReadonlySet<string>; readonly entries: readonly Placed[]; readonly known: Known; readonly tick: number; readonly href: (e: Placed) => string }) {
  const t = useT();
  const [guards, setGuards] = useState<ReadonlyMap<string, GuardSaid>>(new Map());
  /* What the service says of each library I write in: who reads it at all, and what it holds back. Without an answer it counts as open. */
  useEffect(() => {
    let alive = true;
    const ours = [...new Set(entries.map((e) => e.libraryId))].filter(mayWrite);
    void Promise.all(ours.map(async (id) => [id, await loadGuard(id).catch(() => ({ known: false as const }))] as const)).then((all) => { if (alive) setGuards(new Map(all.flatMap(([id, g]) => (g.known ? [[id, g] as const] : [])))); });
    return () => { alive = false; };
  }, [entries, tick]);
  const found = useMemo(() => {
    const reaches = new Map([...guards].flatMap(([id, g]) => (g.keeps ? [[id, new Map(g.things.map((x) => [(x.entryId ?? x.fileId ?? '').toLowerCase(), x.reach]))] as const] : [])));
    const open = (id: string) => { const how = openOf(mine)(id), who = guards.get(id)?.readers; return how === 'others' && who !== undefined && !Object.values(who).some(Boolean) ? null : how; };
    const stores = loadedStores(), home = new Map<string, { libraryId: string; title: string }>();
    for (const s of stores) for (const e of s.all()) home.set(e.id.toLowerCase(), { libraryId: s.libraryId, title: '' });
    /* Towers and questions of public worlds may point at a source only I can read: they are looked at too. */
    const worlds = stores.filter((s) => openedLibraryRow(s.libraryId)?.kind === 'knowledge' && openOf(mine)(s.libraryId) === 'everybody').flatMap((s) => s.all() as unknown as Placed[]);
    return outside({
      entries: [...entries, ...worlds], openOf: open, known, heldBack: (id, ids) => { const at = reaches.get(id); return at !== undefined && ids.every((x) => at.get(x.toLowerCase()) === 0); }, filesOf: filesOfEntry,
      world: {
        resolve: (token) => (home.has(token.toLowerCase()) ? token.toLowerCase() : stores.map((s) => s.byKey(token)?.id).find((x) => x !== undefined)),
        homeOf: (id) => { const at = home.get(id.toLowerCase()); if (at === undefined) return undefined; const s = stores.find((x) => x.libraryId === at.libraryId), e = s?.own(id); return { libraryId: at.libraryId, name: openedLibraryNames().get(at.libraryId) ?? '', title: e === undefined || s === undefined ? '' : s.title(e) }; },
        isPublic: (id) => readByAll(openedLibraryRow(id))
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entries, known, tick, mine, guards]);
  const title = (f: Finding): string => { const s = loadedStores().find((x) => x.libraryId === f.entry.libraryId), work = f.entry.kind === 'sourcetext' ? s?.get(String(f.entry.data.work)) : undefined; return s === undefined ? '' : s.title((work ?? f.entry) as never); };
  return (
    <section className="wk-box" aria-labelledby="rt-outside" data-rights-outside={found.length}>
      <h2 className="wk-h2" id="rt-outside">{t('rights.outside.title')}</h2>
      <p className="rt-note">{t('rights.outside.says')}</p>
      {found.length === 0 ? <p className="wk-empty">{t('rights.outside.none')}</p> : (['everybody', 'others'] as const).map((open) => {
        const list = found.filter((f) => f.open === open);
        return list.length === 0 ? null : <details key={open} open={list.length <= 12}><summary>{t(`rights.outside.${open}`, { count: list.length })}</summary>
          <ul className="rt-fold">{list.slice(0, PER).map((f) => <li key={`${f.entry.id}-${f.why}`} data-rights-found={f.why}><a href={href(f.entry)}>{title(f)}</a> <span className="wk-muted">{openedLibraryNames().get(f.entry.libraryId) ?? ''} · {t(`rights.outside.why.${f.why}`, { at: f.at || t('rights.outside.something') })}</span></li>)}
            {list.length > PER && <li>{t('rights.guard.andMore', { count: list.length - PER })}</li>}</ul></details>;
      })}
    </section>
  );
}
