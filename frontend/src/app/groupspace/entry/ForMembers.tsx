/**
 * "YOUR GROUP GOES TO …" (0170, GROUP-RULES.md section 6), for the members of a group that belongs to another one or goes there.
 *
 * On the page `#/moje/<group>/grupy` (`GroupsPage.tsx`): who would see it, their own answers, or nothing; later once more, or taken back. The
 * way there stands at the entrance of their group (`GroupSlot.tsx`).
 *
 * Each person answers for themselves. Whoever leads their group sees that they have answered and not what, and has no way to do it for them.
 */

import { useEffect, useMemo, useState, type FormEvent } from 'react';

import { useT } from '../../core/i18n';
import { createLinkPerson } from '../../links/linkPerson';
import { same, type Caller, type LinkCaller } from '../caller';
import { EnterForm } from './EnterPage';
import { shownAnswer } from '../../forms/form';
import { Loading } from '../../ui/Loading';
import { asEntrance, dayOf, keepMine, loadGoing, open, openSent, quietHere, sendMine, sendNothing, sentThere, stayQuiet, type Going, type Mine, type SentCopy } from './groups';
import type { Outcome } from './enter';
import { listed, saidDay } from './model';
import { Overview } from './Overview';
import { Told } from './Told';

/* -- On the page ---------------------------------------------------------------------------------------------------------- */

const sayNo = (why: string): string => (why === 'offline' ? 'groupEntry.offline' : why === 'failed' ? 'groupEntry.failed' : `groupEntry.enter.no.${why}`);

export function MemberGoing({ caller, mine, g, look }: { readonly caller: Caller; readonly mine: Mine; readonly g: Going; readonly look: () => Promise<unknown> }) {
  const t = useT();
  const { self, list } = mine;
  const [pick, setPick] = useState<string | null>(null);
  const [writing, setWriting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [why, setWhy] = useState<string | null>(null);
  const [quiet, setQuiet] = useState(() => quietHere(g));
  const first = useMemo(() => asEntrance(g), [g]);
  /* It asks nothing (any more). Whoever sent something before still sees what, and takes it back whenever they like. */
  const over = g.entries.length === 0;
  const member = list.members.find((m) => m === pick) ?? list.members.find((m) => open(g, m) || (over && g.mine.some((x) => x.state === 'sent' && same(x.memberId, m)))) ?? list.members[0] ?? null;
  const said = member === null ? undefined : g.mine.find((m) => same(m.memberId, member));
  const copy = useSent(self, member, said?.state === 'sent' ? said.sent ?? null : null);

  if (over && !sentThere(g)) {
    /* What somebody said last still stands here: whoever has just taken something back reads that it is done. */
    return (
      <div className="ge-enter">
        {said !== undefined && <p className="gs-note" role="status" data-member-last={said.state}>{t(`groupGoing.member.said.${said.state}`, { group: g.name, day: dayOf(said.at, t.locale) })}</p>}
        <p className="gs-say" data-member-nothing="">{t('groupGoing.nothing')}</p>
      </div>
    );
  }
  if (self === null || member === null) {
    return (
      <div className="ge" data-member-unknown="">
        <Overview description={first} there={g.name} title={t('groupGoing.member.title', { group: g.name })} />
        {caller.kind === 'link' && quiet ? (
          <>
            <p className="gs-note" role="status" data-member-quiet="">{t('groupGoing.member.quiet', { group: g.name })}</p>
            <div className="wk-actions"><button type="button" className="wk-btn wk-btn-line" data-member-write="" onClick={() => setQuiet(false)}>{t('groupGoing.member.sendAfter')}</button></div>
          </>
        ) : caller.kind === 'link' ? <Introduce caller={caller} there={g.name} onDone={look} onNothing={() => { stayQuiet(g); setQuiet(true); }} /> : <p className="gs-say">{t('groupGoing.member.notYou')}</p>}
      </div>
    );
  }

  const person = caller.kind === 'account' ? caller.me.roles.find((r) => same(r.id, member)) ?? null : null;
  const name = caller.kind === 'account' ? caller.me.names.get(member) ?? null : caller.kind === 'seat' ? caller.name : null;
  const again = said?.again === true && !over;
  const asks = !over && (open(g, member) || writing);

  const after = async (done: Outcome) => {
    if (done.state === 'no') { setWhy(done.why); if (done.why === 'changed' || done.why === 'ended') await look(); return; }
    setWriting(false);
    await look();
  };
  const say = async (how: typeof sendNothing | typeof keepMine) => {
    setBusy(true); setWhy(null);
    try { await after(await how(self, caller.areaId, g, member)); } finally { setBusy(false); }
  };
  const added = g.entries.filter((e) => said?.news.added.some((id) => same(id, e.id)) === true);

  return (
    <div className="ge-enter" data-member={member} data-member-state={said === undefined ? 'open' : again ? 'again' : said.state}>
      {list.members.length > 1 && (
        <label className="wk-field ge-which"><span>{t('groupGoing.member.who')}</span>
          <select value={member} onChange={(e) => { setPick(e.target.value); setWriting(false); setWhy(null); }}>
            {list.members.map((m) => <option key={m} value={m}>{(caller.kind === 'account' ? caller.me.names.get(m) : null) ?? m.slice(0, 8)}</option>)}
          </select>
        </label>
      )}
      {said !== undefined && (
        <p className="gs-note" role="status">
          {t(`groupGoing.member.said.${said.state}`, { group: g.name, day: dayOf(said.at, t.locale) })}
          {again && ` ${t('groupGoing.member.again', { group: g.name })}`}
          {over && said.state === 'sent' && ` ${t('groupGoing.member.sentStays', { group: g.name })}`}
        </p>
      )}
      {said?.state === 'sent' && said.sent != null && <Sent copy={said.sent} values={copy} />}
      {again && (
        <div data-member-news="">
          {added.length > 0 && <p className="ge-who" data-news-added="">{t('groupGoing.member.added', { group: g.name, what: listed(added.map((e) => e.label), t.locale) })}</p>}
          <Told d={g} news={said.news} there={g.name} />
        </div>
      )}
      {over ? null : asks && copy === undefined ? <Loading lines={3} /> : asks ? (
        <EnterForm key={`${member}:${g.version}:${g.stamp}`} first={first} name={name} before={copy == null || copy.size === 0 ? undefined : Object.fromEntries(copy)} button={t('groupGoing.member.send', { group: g.name })}
          again={async () => {
            const now = (await loadGoing(caller)).list.going.find((x) => x.entryId === g.entryId);
            if (now === undefined) throw new Error('not there any more');
            return asEntrance(now);
          }}
          send={(d, place, answers) => sendMine(self, caller.areaId, g, d, place, answers, person)}
          onDone={async () => { setWhy(null); await after({ state: 'in' }); }}
          head={(d) => (
            <>
              <Overview description={d} there={g.name} title={t('groupGoing.member.title', { group: g.name })} />
              <p className="gs-say">{t('groupGoing.member.onlyYou', { group: g.name })}</p>
            </>
          )} />
      ) : <Overview description={first} there={g.name} title={t('groupGoing.member.title', { group: g.name })} />}
      {why !== null && <p className="wk-error" role="alert" data-member-no={why}>{t(sayNo(why))}</p>}
      <div className="wk-actions">
        {!asks && !over && g.open && <button type="button" className="wk-btn wk-btn-line" data-member-write="" onClick={() => { setWhy(null); setWriting(true); }}>{t(said?.state === 'sent' ? 'groupGoing.member.sendAgain' : 'groupGoing.member.sendAfter')}</button>}
        {said?.state === 'sent' && again && <button type="button" className="wk-btn wk-btn-line" disabled={busy} data-member-keep="" onClick={() => { void say(keepMine); }}>{t('groupGoing.member.keep')}</button>}
        {((said === undefined && !over) || again || said?.state === 'sent') && <button type="button" className="wk-btn wk-btn-line" disabled={busy} data-member-nothing-go="" onClick={() => { void say(sendNothing); }}>{t(said?.state === 'sent' ? 'groupGoing.member.takeBack' : 'groupGoing.member.sendNothing')}</button>}
      </div>
      {said?.state === 'sent' && <p className="ge-who" data-member-back-say="">{t('groupGoing.member.backSay', { group: g.name })}</p>}
      {!over && <p className="ge-who">{t('groupGoing.member.leaders')}</p>}
    </div>
  );
}

/** What somebody sent, opened with their own key. `undefined`: not yet; `null`: there is nothing, or this browser has no key to it. */
function useSent(self: Mine['self'], member: string | null, copy: SentCopy | null): ReadonlyMap<string, string> | null | undefined {
  const [found, setFound] = useState<{ readonly of: string; readonly values: ReadonlyMap<string, string> | null } | null>(null);
  const seat = copy?.seatId ?? null;
  useEffect(() => {
    let live = true;
    if (self === null || member === null || copy === null || seat === null) return undefined;
    openSent(self, member, copy).catch(() => null).then((values) => { if (live) setFound({ of: seat, values }); }, () => undefined);
    return () => { live = false; };
    /* One copy is one place: it never changes under its number. */
  }, [self, member, seat]);
  return seat === null ? null : found?.of === seat ? found.values : undefined;
}

/** One's own answers as they lie there, under the words one answered to. */
function Sent({ copy, values }: { readonly copy: SentCopy; readonly values: ReadonlyMap<string, string> | null | undefined }) {
  const t = useT();
  if (values === undefined) return null;
  const lines = copy.values.flatMap((v) => {
    const said = shownAnswer((v.kind ?? 'line') as Parameters<typeof shownAnswer>[0], values?.get(v.fieldId) ?? '');
    return said === '' ? [] : [{ id: v.fieldId, label: v.label ?? '', said: saidDay(said, t.locale) }];
  });
  return (
    <section className="ge" data-member-sent={lines.length}>
      <h3 className="ge-label">{t('groupGoing.member.sent')}</h3>
      {lines.length === 0 ? <p className="ge-who">{t('groupGoing.member.sentClosed')}</p>
        : <dl className="ge-answers">{lines.map((l) => <div key={l.id}><dt>{l.label}</dt><dd>{l.said}</dd></div>)}</dl>}
    </section>
  );
}

/** A link of the group is nobody. Whoever wants to send something says first who they are; that makes a personal link of it in this
 * browser. Whoever sends nothing does not have to: nobody is told, so nobody has to know who it was.
 */
function Introduce({ caller, there, onDone, onNothing }: { readonly caller: LinkCaller; readonly there: string; readonly onDone: () => Promise<unknown>; readonly onNothing: () => void }) {
  const t = useT();
  const [given, setGiven] = useState('');
  const [surname, setSurname] = useState('');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const info = caller.held.links.find((l) => l.token === caller.token)?.info ?? null;
  if (info === null) return <p className="gs-say">{t('groupGoing.member.notYou')}</p>;
  const go = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true); setFailed(null);
    try {
      await createLinkPerson({ areaId: caller.areaId, invitationId: info.invitationId, linkRoleId: info.roleId }, given, surname, null);
      await onDone();
    } catch (x) { setFailed(x instanceof Error && x.message !== '' ? x.message : t('groupEntry.failed')); } finally { setBusy(false); }
  };
  return (
    <form className="wk-form ge-form" data-member-introduce="" onSubmit={(e) => { void go(e); }}>
      <p className="gs-say">{t('groupGoing.member.introduce', { group: there })}</p>
      <label className="wk-field"><span>{t('groupEntry.first.given_name')}</span><input value={given} maxLength={80} autoComplete="given-name" onChange={(e) => setGiven(e.target.value)} /></label>
      <label className="wk-field"><span>{t('groupEntry.first.surname')}</span><input value={surname} maxLength={100} autoComplete="family-name" onChange={(e) => setSurname(e.target.value)} /></label>
      {failed !== null && <p className="wk-error" role="alert">{failed}</p>}
      <div className="wk-actions"><button type="submit" className="wk-btn" disabled={busy || given.trim() === '' || surname.trim() === ''}>{t('groupGoing.member.introduceGo')}</button>
        <button type="button" className="wk-btn wk-btn-line" disabled={busy} data-member-nothing-go="" onClick={onNothing}>{t('groupGoing.member.sendNothing')}</button></div>
    </form>
  );
}
