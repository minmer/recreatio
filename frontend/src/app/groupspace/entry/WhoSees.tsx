/**
 * WHO SEES WHAT, for whoever is in already (0170): `#/moje/<group>/kto-widzi`. The same overview as before entering, and under it what this
 * person themselves can still do: let the others see their name, take that back, leave.
 *
 * `EntryNote` is the way there from the entrance of the group. It also finishes what a broken connection left open: the name of somebody who
 * agreed and which is not written down yet.
 */

import { useCallback, useEffect, useState, type FormEvent } from 'react';

import { useT } from '../../core/i18n';
import { forgetKeys } from '../../core/ringOf';
import { Unreachable, WorkspaceError } from '../../core/session';
import { announceSeats } from '../../seats/seatKeep';
import { Icon } from '../../ui/icons';
import { Loading } from '../../ui/Loading';
import { entrancePath } from '../arrange';
import { Away } from '../bits';
import type { Caller } from '../caller';
import { MyData } from './MyData';
import { asksSomething, loadMine, openMine, placeKey, showMine, somethingNew } from './mine';
import { leaveGroup, setAgreed, shownOf, showsName, showsWholeName, writeName, type Self } from './enter';
import { entryFeatures, listed, loadDescription, loadSeatDescription, offersEntry, sideOf, type Entrance, type OwnEntry } from './model';
import { Sides } from './Sides';

/** Who can say something about an entry here; whoever only opens a link belongs to nobody and has none. */
const selfOf = (caller: Caller): Self | null =>
  caller.kind === 'account' ? { kind: 'account', ring: caller.me.ring } : caller.kind === 'seat' ? { kind: 'seat', token: caller.token } : null;

const read = (caller: Caller): Promise<Entrance> => (caller.kind === 'seat' ? loadSeatDescription(caller.token, caller.areaId) : loadDescription(caller.areaId));

/** The name this browser knows, if the group shows a whole name: then nothing has to be typed. */
function knownName(caller: Caller, d: Entrance, entry: OwnEntry): string | null {
  if (!showsWholeName(d.entries)) return null;
  /* The role of those who lead a group has a name of its own, and that is not the name of the group. */
  if (entry.group === true) return null;
  const name = caller.kind === 'account' ? (entry.roleId === null ? null : caller.me.names.get(entry.roleId)) : caller.kind === 'seat' ? caller.name : null;
  return name == null || name.trim() === '' ? null : name;
}

const forEntry = (d: Entrance, entry: OwnEntry): Entrance => sideOf(d, entry.group === true ? 'group' : 'person');

/** Something new to decide, or only something to read. */
type Fresh = 'fresh' | 'told' | null;

/**
 * Write down for the others what this person allowed them to see: from their own answers, so that nothing has to be typed again; and where
 * these do not say a name, the one this browser knows. Returns whether anything was written, and whether there is something new to ask.
 */
async function showOwn(self: Self, caller: Caller, d: Entrance, own: OwnEntry): Promise<{ readonly wrote: boolean; readonly fresh: Fresh }> {
  const entry = (await loadMine(self, d.areaId)).entries.find((e) => e.registrationId === own.registrationId);
  if (entry === undefined) return { wrote: false, fresh: null };
  const fresh: Fresh = !entry.letIn || entry.askedVersion === 0 || !somethingNew(entry) ? null : asksSomething(entry) ? 'fresh' : 'told';
  if (!entry.letIn || !entry.agreed) return { wrote: false, fresh };
  const key = await placeKey(caller, entry).catch(() => null);
  const values = key === null ? new Map<string, string>() : await openMine(entry, key);
  if (await showMine(self, caller, d, entry, values, own.named)) return { wrote: true, fresh };
  const known = own.named || values.size > 0 || !showsName(d) ? null : knownName(caller, d, own);
  if (known !== null) await writeName(self, d.areaId, entry, known);
  return { wrote: known !== null, fresh };
}

/* -- The page --------------------------------------------------------------------------------------------------------------- */

export function WhoSeesPage({ caller, back, again }: { readonly caller: Caller; readonly back: string; readonly again: () => void }) {
  const t = useT();
  const [at, setAt] = useState<Entrance | 'none' | 'away' | null>(null);
  const [left, setLeft] = useState(false);
  const look = useCallback(async () => {
    try { setAt(await read(caller)); } catch (e) { setAt(e instanceof WorkspaceError && !(e instanceof Unreachable) ? 'none' : 'away'); }
  }, [caller]);
  useEffect(() => { void look(); }, [look]);

  if (left) return <div className="gs-page gs-plain" data-group-entry="left"><h1 className="wk-h1">{t('groupEntry.mine.left')}</h1><p className="gs-say">{t('groupEntry.mine.leftSay')}</p><p className="wk-actions"><a className="wk-btn wk-btn-line" href="#/moje">{t('groupHome.title')}</a></p></div>;
  if (at === null) return <div className="gs-page gs-plain"><Loading label={t('groupHome.opening')} lines={4} /></div>;
  if (at === 'away') return <Away onAgain={() => { setAt(null); void look(); }} />;
  const self = selfOf(caller);
  return (
    <div className="gs-page gs-plain" data-group-entry="who">
      <p className="ge-back"><a href={back} onClick={again}><Icon name="back" />{at === 'none' || at.name === null ? t('groupEntry.back') : at.name}</a></p>
      {at === 'none' ? <h1 className="wk-h1">{t('groupEntry.noDescription')}</h1> : (
        <>
          <Sides description={at} heading={1} />
          {self !== null && at.mine.map((entry) => (
            <MySay key={entry.registrationId} caller={caller} self={self} d={forEntry(at, entry)} entry={entry} several={at.mine.length > 1} look={look} onLeft={() => {
              if (self.kind === 'account') forgetKeys(); else announceSeats();
              if (at.mine.length > 1) void look(); else setLeft(true);
            }} />
          ))}
        </>
      )}
    </div>
  );
}

function MySay({ caller, self, d, entry, several, look, onLeft }: {
  readonly caller: Caller; readonly self: Self; readonly d: Entrance; readonly entry: OwnEntry; readonly several: boolean;
  readonly look: () => Promise<void>; readonly onLeft: () => void;
}) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [leaving, setLeaving] = useState(false);
  /* What this person said yes to, never what a newer description would like to show: that is asked below, and only then it is among it. */
  const allowed = entry.agreed ? entry.allowed.filter((a) => shownOf(d).some((e) => e.id === a.id)) : [];
  const yes = allowed.length > 0;
  const what = listed((yes ? allowed : shownOf(d)).map((e) => e.label), t.locale);
  const group = entry.group === true;
  const who = caller.kind === 'account' && !group && entry.roleId !== null ? caller.me.names.get(entry.roleId) ?? null : null;

  const act = async (work: () => Promise<unknown>) => {
    setBusy(true); setFailed(null);
    try { await work(); } catch (e) {
      const code = (e as { detail?: { code?: unknown } | null }).detail?.code;
      setFailed(t(e instanceof Unreachable ? 'groupEntry.offline' : code === 'elsewhere' ? 'groupEntry.mine.elsewhere' : code === 'changed' ? 'groupEntry.enter.no.changed' : 'groupEntry.failed'));
    } finally { setBusy(false); }
  };
  const say = (agreed: boolean) => act(async () => {
    try {
      await setAgreed(self, d.areaId, entry, d.version, agreed);
      if (agreed) await showOwn(self, caller, d, entry).catch(() => undefined);
    } finally { await look(); }
  });
  const write = (e: FormEvent) => { e.preventDefault(); if (name.trim() !== '') void act(async () => { await writeName(self, d.areaId, entry, name); await look(); }); };

  return (
    <section className="ge-mine" data-entry-mine={entry.registrationId} data-agreed={yes ? 'yes' : 'no'}>
      <h2 className="ge-title">{group ? t('groupGoing.mine.title') : several && who !== null ? t('groupEntry.mine.titleOf', { name: who }) : t('groupEntry.mine.title')}</h2>
      {!entry.letIn && <p className="gs-note">{t('groupEntry.enter.waiting')}</p>}
      {what !== '' && (
        <>
          <p className="ge-say" data-entry-what="">{group ? t(yes ? 'groupGoing.mine.yes' : 'groupGoing.mine.no', { what }) : t(yes ? 'groupEntry.mine.yes' : 'groupEntry.mine.no', { what })}</p>
          <p className="wk-actions">
            <button type="button" className="wk-btn wk-btn-line" disabled={busy} data-entry-say={yes ? 'no' : 'yes'} onClick={() => { void say(!yes); }}>{t(yes ? 'groupEntry.mine.back' : 'groupEntry.mine.allow')}</button>
          </p>
          {entry.letIn && yes && !entry.named && showsName(d) && (
            <form className="wk-form ge-form" onSubmit={write} data-entry-name="">
              <label className="wk-field"><span>{t(group ? 'groupGoing.mine.name' : 'groupEntry.mine.name')}</span><input value={name} maxLength={120} autoComplete="name" onChange={(e) => setName(e.target.value)} /></label>
              <div className="wk-actions"><button type="submit" className="wk-btn" disabled={busy || name.trim() === ''}>{t('groupEntry.mine.write')}</button></div>
            </form>
          )}
        </>
      )}
      <MyData caller={caller} self={self} d={d} own={entry} onChanged={look} />
      {leaving ? (
        <div className="ge-leave" data-entry-leaving="">
          <p>{t(!entry.letIn ? 'groupEntry.mine.withdrawSay' : group ? 'groupGoing.leave.say' : 'groupEntry.mine.leaveSay')}</p>
          <div className="wk-actions">
            <button type="button" className="wk-btn" disabled={busy} data-entry-leave-yes="" onClick={() => { void act(async () => { await leaveGroup(self, d.areaId, entry); onLeft(); }); }}>{t(entry.letIn ? 'groupEntry.mine.leaveYes' : 'groupEntry.mine.withdraw')}</button>
            <button type="button" className="wk-btn wk-btn-quiet" disabled={busy} onClick={() => setLeaving(false)}>{t('common.cancel')}</button>
          </div>
        </div>
      ) : <p><button type="button" className="wk-link-btn" data-entry-leave="" onClick={() => setLeaving(true)}>{t(!entry.letIn ? 'groupEntry.mine.withdraw' : group ? 'groupGoing.leave.go' : 'groupEntry.mine.leave')}</button></p>}
      {failed !== null && <p className="wk-error" role="alert">{failed}</p>}
    </section>
  );
}

/* -- At the entrance -------------------------------------------------------------------------------------------------------- */

/** One line at the entrance of a described group. Nothing at all for every other group. */
export function EntryNote({ caller, again }: { readonly caller: Caller; readonly again: () => void }) {
  const t = useT();
  const [d, setD] = useState<Entrance | null>(null);
  const [fresh, setFresh] = useState<Fresh>(null);
  useEffect(() => {
    let live = true;
    void (async () => {
      if (!offersEntry(await entryFeatures())) return;
      const found = await read(caller);
      if (!live) return;
      setD(found);
      const self = selfOf(caller);
      if (self === null) return;
      let wrote = false;
      for (const entry of found.mine) {
        /* Also for whoever said no: somebody else can be responsible for the data without a new description. */
        if (!entry.letIn) continue;
        const done = await showOwn(self, caller, forEntry(found, entry), entry);
        wrote ||= done.wrote;
        if (live && done.fresh !== null) setFresh((was) => (was === 'fresh' ? was : done.fresh));
      }
      if (!live || !wrote) return;
      setD(await read(caller).catch(() => found));
      again();
    })().catch(() => undefined);
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once for each group, not after every reload of it
  }, [caller.areaId]);
  if (d === null) return null;
  const href = `${entrancePath(caller.areaId)}/kto-widzi`;
  /* Somebody else filled it in for them, or a name is missing that they agreed to show: this is worth a sentence of its own. */
  const unseen = d.mine.some((m) => m.letIn && m.askedVersion === 0);
  const nameless = d.mine.some((m) => m.letIn && m.agreed && !m.named && showsName(forEntry(d, m)) && knownName(caller, forEntry(d, m), m) === null);
  const word = unseen ? 'unseen' : fresh ?? (nameless ? 'nameless' : null);
  return word !== null
    ? <p className="gs-note" data-entry-note={word}>{t(`groupEntry.mine.${word}`)} <a className="wk-link" href={href}>{t('groupEntry.mine.look')}</a></p>
    : <p className="gs-hint" data-entry-note=""><a className="wk-link" href={href}>{t(d.mine.length > 0 ? 'groupEntry.mine.data' : 'groupEntry.title')}</a></p>;
}
