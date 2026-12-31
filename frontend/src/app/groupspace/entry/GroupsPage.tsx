/**
 * `#/moje/<group>/grupy` — THIS GROUP AND OTHER GROUPS (0170, GROUP-RULES.md section 6), on one page for everybody it concerns:
 *
 *   where this group goes      a member answers for themselves (`ForMembers.tsx`); whoever leads the group sees who has not answered yet,
 *                              never what the others said, and can take the group out
 *   groups in this group       for the administrators, and for whoever lets people in, as far as they may read it: which groups are here, what their members have sent, who has gone
 */

import { useCallback, useEffect, useState } from 'react';

import { useT } from '../../core/i18n';
import { forgetKeys } from '../../core/ringOf';
import { Unreachable } from '../../core/session';
import { Icon } from '../../ui/icons';
import { Loading } from '../../ui/Loading';
import { viewPath } from '../../routes';
import { entrancePath } from '../arrange';
import { Away } from '../bits';
import { same, type AccountCaller, type Caller } from '../caller';
import { leaveGroup, whyNot } from './enter';
import { MemberGoing } from './ForMembers';
import { dayOf, loadGoing, loadOurs, silentOf, type Mine, type OurGoing, type Ours } from './groups';
import { listed, saidDay } from './model';
import { answersOf, deleteAnswers, loadEntryPeople, putEntryAside, type EntryPeople } from './requests';
import './entry.css';

/** Only a missing network is an answer about nothing; what one may not read is not there. */
const orNull = (e: unknown): null => { if (e instanceof Unreachable) throw e; return null; };

interface Found { readonly mine: Mine | null; readonly ours: Ours | null; readonly people: EntryPeople | null }

export function GroupsPage({ caller, back, again }: { readonly caller: Caller; readonly back: string; readonly again: () => void }) {
  const t = useT();
  const [found, setFound] = useState<Found | 'away' | null>(null);
  const look = useCallback(async () => {
    try {
      const lead = caller.kind === 'account' && caller.level === 'admin';
      /* The entrance leads whoever lets people in to this page as well. */
      const lets = lead || (caller.kind === 'account' && caller.area.mayCertify);
      const [mine, ours, people] = await Promise.all([
        loadGoing(caller).catch(orNull), lead ? loadOurs(caller.areaId).catch(orNull) : null, lets ? loadEntryPeople(caller.areaId).catch(orNull) : null
      ]);
      setFound({ mine, ours, people });
    } catch { setFound('away'); }
  }, [caller]);
  useEffect(() => { void look(); }, [look]);

  if (found === null) return <div className="gs-page gs-plain"><Loading label={t('groupHome.opening')} lines={4} /></div>;
  if (found === 'away') return <Away onAgain={() => { setFound(null); void look(); }} />;
  const { mine, ours, people } = found;
  /* A group that waits to be let in is known only to whoever leads this one. */
  const goes = [...new Set([...(mine?.list.going ?? []).map((g) => g.entryId), ...(ours?.going ?? []).filter((g) => g.endedAt === null).map((g) => g.entryId)])];
  const ended = [...(mine?.list.ended ?? [])];
  const here = people === null ? [] : people.people.filter((p) => p.group === true && p.letIn);
  const left = people?.through?.left ?? [];
  const taken = people?.formId == null ? [] : people.through?.back ?? [];
  const nothing = goes.length === 0 && ended.length === 0 && here.length === 0 && left.length === 0 && taken.length === 0;
  return (
    <div className="gs-page gs-plain" data-group-entry="groups">
      <p className="ge-back"><a href={back} onClick={again}><Icon name="back" />{caller.areaName === '' ? t('groupEntry.back') : caller.areaName}</a></p>
      <h1 className="wk-h1">{t('groupGoing.page.title')}</h1>
      {nothing && <p className="gs-say" data-groups-none="">{t(ours === null ? 'groupGoing.page.none' : 'groupGoing.page.noneLead')}</p>}
      {goes.map((id) => {
        const g = mine?.list.going.find((x) => x.entryId === id);
        const our = ours?.going.find((x) => x.entryId === id);
        const name = g?.name ?? our?.name ?? null;
        return (
          <section key={id} className="ge-group" data-going={id}>
            <h2 className="ge-big">{name === null ? t('groupGoing.page.asked') : t('groupGoing.page.goes', { group: name })}</h2>
            {our?.letIn === false ? <p className="gs-note" role="status">{t('groupGoing.enter.waiting', { group: caller.areaName })}</p>
              : <p className="ge-who">{t('groupGoing.page.since', { day: dayOf(g?.since ?? our!.since, t.locale) })}</p>}
            {our !== undefined && ours !== null && caller.kind === 'account' && <OurPart caller={caller} ours={ours} one={our} look={look} again={again} />}
            {g !== undefined && mine !== null && <MemberGoing caller={caller} mine={mine} g={g} look={look} />}
          </section>
        );
      })}
      {ended.map((g) => (
        <p key={g.entryId} className="gs-say" data-going-ended={g.entryId}>
          {t('groupGoing.ended.say', { group: g.name, day: dayOf(g.endedAt, t.locale) })}{g.sent && ` ${t('groupGoing.ended.sent')}`}
          {ours?.going.some((o) => o.entryId === g.entryId && o.stays === true) && <span data-group-stays=""> {t('groupGoing.ended.stays', { group: g.name })}</span>}
        </p>
      ))}
      {people !== null && caller.kind === 'account' && (here.length > 0 || left.length > 0 || taken.length > 0) && <Here caller={caller} people={people} look={look} />}
    </div>
  );
}

/* -- Whoever leads the small group ----------------------------------------------------------------------------------------- */

function OurPart({ caller, ours, one, look, again }: {
  readonly caller: AccountCaller; readonly ours: Ours; readonly one: OurGoing; readonly look: () => Promise<void>; readonly again: () => void;
}) {
  const t = useT();
  const [silent, setSilent] = useState<Awaited<ReturnType<typeof silentOf>> | null>(null);
  const asks = one.asks.length > 0 && one.letIn;
  useEffect(() => {
    let live = true;
    if (asks) silentOf(caller, ours, one).then((s) => { if (live) setSilent(s); }, () => undefined);
    return () => { live = false; };
  }, [caller, ours, one, asks]);
  const answered = ours.people.filter((p) => one.answered.some((id) => same(id, p.memberId))).length;
  return (
    <div className="ge-ours" data-our-going={one.entryId}>
      {one.letIn && one.people != null && <p className="ge-who" data-along={one.people}>{t('groupGoing.lead.along', { count: one.people })}</p>}
      {asks && (
        <>
          <p className="ge-say" data-answered={answered}>{t('groupGoing.lead.answered', { count: answered, all: ours.people.length })}</p>
          {silent !== null && (silent.names.length > 0 || silent.unnamed > 0) && (
            <p className="gs-say" data-silent={silent.names.length + silent.unnamed}>
              {silent.names.length > 0 && t('groupGoing.lead.silent', { names: listed(silent.names, t.locale) })}
              {silent.unnamed > 0 && ` ${t('groupGoing.lead.silentUnnamed', { count: silent.unnamed })}`}
            </p>
          )}
          <p className="ge-who">{t('groupGoing.lead.notWhat')}</p>
        </>
      )}
      <Ending words={!one.letIn ? { go: 'groupEntry.mine.withdraw', say: ['groupEntry.mine.withdrawSay'], yes: 'groupEntry.mine.withdraw' }
        : { go: 'groupGoing.leave.go', say: [one.stays === true ? 'groupGoing.leave.stays' : 'groupGoing.leave.access', 'groupGoing.leave.say'], yes: 'groupGoing.leave.yes' }}
        group={one.name ?? ''} stays={one.stays === true} more={one.more === true ? 'groupGoing.leave.more' : undefined} off={!one.mine} act={async () => {
          await leaveGroup({ kind: 'account', ring: caller.me.ring }, one.areaId, { registrationId: one.entryId });
          forgetKeys(); await look(); again();
        }} />
      {!one.mine && <p className="ge-who">{t('groupGoing.lead.notMine')}</p>}
    </div>
  );
}

/** Two presses: what it means stands between them. */
function Ending({ words, group = '', stays = false, more, off = false, act }: { readonly words: { readonly go: string; readonly say: readonly string[]; readonly yes: string }; readonly group?: string; readonly stays?: boolean; readonly more?: string | undefined; readonly off?: boolean; readonly act: () => Promise<void> }) {
  const t = useT();
  const [asked, setAsked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  if (off) return null;
  const go = async () => {
    setBusy(true); setFailed(null);
    try { await act(); setAsked(false); } catch (e) { setFailed(whyNot(e).code === 'last' ? 'groupGoing.leave.last' : 'groupEntry.failed'); } finally { setBusy(false); }
  };
  return asked ? (
    <div className="ge-leave" data-group-leaving="" data-group-stays={stays || undefined}>
      {words.say.map((s) => <p key={s}>{t(s, { group })}</p>)}
      {more !== undefined && <p data-group-more="">{t(more)}</p>}
      <div className="wk-actions">
        <button type="button" className="wk-btn" disabled={busy} data-group-leave-yes="" onClick={() => { void go(); }}>{t(words.yes)}</button>
        <button type="button" className="wk-btn wk-btn-quiet" disabled={busy} onClick={() => setAsked(false)}>{t('common.cancel')}</button>
      </div>
      {failed !== null && <p className="wk-error" role="alert">{t(failed)}</p>}
    </div>
  ) : <p><button type="button" className="wk-link-btn" data-group-leave="" onClick={() => setAsked(true)}>{t(words.go)}</button></p>;
}

/* -- The administrators of the large group ---------------------------------------------------------------------------------- */

function Here({ caller, people, look }: { readonly caller: AccountCaller; readonly people: EntryPeople; readonly look: () => Promise<void> }) {
  const t = useT();
  const [said, setSaid] = useState<Awaited<ReturnType<typeof answersOf>> | null>(null);
  const [failed, setFailed] = useState(false);
  const here = people.people.filter((p) => p.group === true && p.letIn);
  const { entries, left } = people.through ?? { entries: [], left: [] };
  const back = people.formId === null ? [] : people.through?.back ?? [];
  /* Whoever only lets people in reads here and changes nothing. */
  const lead = caller.level === 'admin';
  useEffect(() => {
    let live = true;
    const ids = [...people.people.filter((p) => p.group === true).map((p) => p.registrationId), ...(people.through?.entries ?? []).map((e) => e.registrationId), ...[...(people.through?.left ?? []), ...(people.through?.back ?? [])].map((e) => e.registrationId)];
    answersOf(caller, people, ids, true).then((s) => { if (live) setSaid(() => s); }, () => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [caller, people]);
  if (failed) return <p className="wk-error" role="alert">{t('groupEntry.failed')}</p>;
  if (said === null) return <Loading lines={3} />;
  const name = (id: string): string => said(id).name ?? t('groupGoing.here.nameless');
  /* Only what was taken back is left: then its own heading is the first one. */
  const only = here.length === 0 && left.length === 0;
  const Taken = only ? 'h2' : 'h3';
  return (
    <section className="ge-group" data-groups-here={here.length}>
      {!only && <h2 className="ge-big">{t('groupGoing.here.title')}</h2>}
      {people.formId === null && <p className="gs-hint">{t('groupGoing.here.sealed')}</p>}
      {here.map((g) => {
        const own = said(g.registrationId);
        const from = entries.filter((e) => same(e.entryId, g.registrationId));
        return (
          <article key={g.registrationId} className="ge-here" data-group-here={g.registrationId}>
            <h3 className="ge-label">{name(g.registrationId)}</h3>
            <p className="ge-who">{t('groupGoing.page.since', { day: dayOf(g.at, t.locale) })}</p>
            {own.answers.length > 0 && <Words answers={own.answers} />}
            {g.leading != null && <p className="ge-who" data-leading={g.leading}>{t('groupGoing.here.leading', { count: g.leading })}</p>}
            <p className="gs-say">{from.length === 0 ? t('groupGoing.here.noneSent') : t('groupGoing.here.sent', { count: from.length })}</p>
            {from.length > 0 && (
              <ul className="ge-sent">
                {from.map((e) => { const one = said(e.registrationId); return <li key={e.registrationId} data-sent={e.registrationId}><b>{one.name ?? t('groupHome.lead.someone')}</b>{one.answers.length > 0 && <Words answers={one.answers} />}</li>; })}
              </ul>
            )}
            <Ending off={!lead} more={g.more === true ? 'groupGoing.here.more' : undefined} stays={g.stays === true} words={{ go: 'groupGoing.here.out', say: [g.stays === true ? 'groupGoing.here.stays' : 'groupGoing.here.access', 'groupGoing.here.outSay'], yes: 'groupGoing.here.outYes' }} act={async () => { await putEntryAside({ row: g }); await look(); }} />
          </article>
        );
      })}
      {here.length > 0 && <p className="ge-who">{t('groupGoing.here.notTold')}</p>}
      {left.map((g) => (
        <p key={g.registrationId} className="gs-say" data-group-left={g.registrationId}>{t('groupGoing.here.left', { group: name(g.registrationId), day: dayOf(g.at, t.locale) })}
          {g.stays === true && <span data-group-stays=""> {t('groupGoing.here.still')}{lead && <> <a className="wk-link" href={viewPath('areas', caller.areaId, 'osoby')}>{t('people.settings.goPeople')}</a></>}</span>}
        </p>
      ))}
      {back.length > 0 && (
        <section className="ge-here" data-taken-back={back.length}>
          <Taken className={only ? 'ge-big' : 'ge-label'}>{t('groupGoing.here.back')}</Taken>
          <p className="ge-who">{t('groupGoing.here.backSay')}</p>
          <ul className="ge-sent">
            {back.map((e) => {
              const one = said(e.registrationId);
              return (
                <li key={e.registrationId} data-back={e.registrationId}><b>{one.name ?? t('groupHome.lead.someone')}</b> <span className="ge-who">{t('groupGoing.page.since', { day: dayOf(e.at, t.locale) })}</span>
                  {one.answers.length > 0 && <Words answers={one.answers} />}
                  <Ending off={!lead} words={{ go: 'groupGoing.here.delete', say: ['groupGoing.here.deleteSay'], yes: 'groupGoing.here.deleteYes' }} act={async () => { await deleteAnswers(e.registrationId); await look(); }} />
                </li>
              );
            })}
          </ul>
        </section>
      )}
      <p><a className="wk-link" href={entrancePath(caller.areaId)}>{t('groupEntry.back')}</a></p>
    </section>
  );
}

function Words({ answers }: { readonly answers: readonly { readonly label: string; readonly value: string }[] }) {
  const t = useT();
  return <dl className="ge-answers">{answers.map((a, i) => <div key={i}><dt>{a.label}</dt><dd>{saidDay(a.value, t.locale)}</dd></div>)}</dl>;
}
