/**
 * ENTERING A DESCRIBED GROUP, on one page (0170, documentation/recreatio/GROUP-RULES.md): first what the group asks for and who sees it,
 * then the questions, then the one decision whether the others may see it too, then in. For a group that asks only for a name that is one
 * screen and one press.
 *
 *   EnterBox     a person enters: by a link, with an account or without, or by asking to be let in
 *   HandPage     somebody who lets people in fills it in for a person beside them, and hands them their personal link
 *
 * Whatever goes wrong, what was typed stays. If the description or who sees it has changed in the meantime, the service lets nobody in on the
 * old promise; the page shows the new one and says so.
 */

import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';

import { issuerIn, type LinkInfo } from '../../links/linkAccess';
import { LinkShare } from '../../links/LinkShare';
import { useT, type T } from '../../core/i18n';
import { loadMe, type Me } from '../../core/me';
import { forgetKeys } from '../../core/ringOf';
import { Unreachable, type Who } from '../../core/session';
import { FormFlow } from '../../forms/FormFlow';
import type { Outcome as FormOutcome } from '../../forms/formDesign';
import { forget, pageLink } from '../../seats/seatKeep';
import { Icon } from '../../ui/icons';
import { Loading } from '../../ui/Loading';
import { Away } from '../bits';
import { useLookAgain } from '../lookAgain';
import { enter, fieldsOf, heldEntry, isMinor, keptAnswers, leaveGroup, missingOf, newPlace, prefilled, shownName, shownOf, writeName, type Outcome, type Send, type Way } from './enter';
import { listed, loadDescription, sideOf, type Entrance } from './model';
import { Overview } from './Overview';

/* A whole group enters: loaded only where that is possible. */
const GroupEnters = lazy(() => import('./GroupEnters').then((m) => ({ default: m.GroupEnters })));

/** Nothing about these questions is worked out from other answers. */
const PLAIN: FormOutcome = { hidden: new Set(), messages: new Map(), labels: new Map(), required: new Set(), values: new Map() };

const sayNo = (t: T, no: Extract<Outcome, { state: 'no' }>): string =>
  no.text ?? t(no.why === 'offline' ? 'groupEntry.offline' : no.why === 'failed' ? 'groupEntry.failed' : `groupEntry.enter.no.${no.why}`);

export interface EnterDone { readonly state: 'in' | 'waiting'; readonly place: ReturnType<typeof newPlace>; readonly answers: Readonly<Record<string, string>> }

/** The description, the questions, the decision, the button. Reads the description again when the service says that it has changed. */
export function EnterForm({ first, again, send: sends, name, before, button, hand = false, head, agreeWords = 'groupEntry.enter.agree', onDone, children }: {
  readonly first: Entrance;
  readonly again: () => Promise<Entrance>;
  /** Sends it, by whatever way: `enter` for whoever enters. */
  readonly send: Send;
  /** How the person is called in their account: offered in the fields for the name. */
  readonly name: string | null;
  /** What was sent before, as far as it is still asked: offered in place of the name. */
  readonly before?: Readonly<Record<string, string>> | undefined;
  readonly button: string;
  /** Filled in for somebody else: that person is asked themselves whether the others may see them. */
  readonly hand?: boolean;
  /** Instead of the overview of this group. */
  readonly head?: (d: Entrance) => ReactNode;
  /** The key of the question whether the others may see it. */
  readonly agreeWords?: string;
  readonly onDone: (done: EnterDone, agreed: boolean, d: Entrance) => Promise<void> | void;
  /** Between the overview and the questions: who enters, if there is a choice. */
  readonly children?: ReactNode;
}) {
  const t = useT();
  const [d, setD] = useState(first);
  const [typed, setTyped] = useState<Record<string, string>>({});
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [no, setNo] = useState<Extract<Outcome, { state: 'no' }> | null>(null);
  const [asked, setAsked] = useState(false);
  const place = useRef(newPlace());
  const top = useRef<HTMLDivElement | null>(null);

  const answers = useMemo(() => ({ ...(before === undefined ? prefilled(d.entries, name) : keptAnswers(d.entries, before)), ...typed }), [d, name, before, typed]);
  const fields = useMemo(() => fieldsOf(d, t('groupEntry.need.minor')), [d, t]);
  const outcome = useMemo((): FormOutcome => ({
    ...PLAIN,
    required: isMinor(d.entries, answers, new Date()) === true ? new Set(d.entries.filter((e) => e.required && e.when === 'minor').map((e) => e.id)) : PLAIN.required
  }), [d, answers]);
  const missing = missingOf(d.entries, answers);
  const shown = shownOf(d);
  const what = listed(shown.map((e) => e.label), t.locale);

  const send = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setAsked(true);
    if (missing.length > 0) { setNo(null); return; }
    setBusy(true); setNo(null);
    try {
      const done = await sends(d, place.current, answers, agreed);
      if (done.state !== 'no') { await onDone({ state: done.state, place: place.current, answers }, agreed, d); return; }
      if (done.why === 'changed') {
        const next = await again().catch(() => null);
        if (next !== null) { setD(next); setTyped((had) => keptAnswers(next.entries, had)); setAgreed(false); }
        top.current?.scrollIntoView({ block: 'start' });
      }
      setNo(done);
    } catch { setNo({ state: 'no', why: 'failed', text: null }); } finally { setBusy(false); }
  };
  const changed = no?.why === 'changed';

  return (
    <div className="ge-enter" ref={top} data-entry-form={d.version}>
      {changed && <p className="gs-note" role="alert" data-entry-changed="">{sayNo(t, no)}</p>}
      {head === undefined ? <Overview description={d} /> : head(d)}
      {!d.open ? <p className="gs-note" role="status" data-entry-closed="">{t('groupEntry.enter.no.closed')}</p> : (
        <form className="wk-form ge-form" noValidate onSubmit={(e) => { void send(e); }}>
          {children}
          <FormFlow items={d.entries.map((e) => ({ type: 'field' as const, id: e.id }))} fields={fields} answers={answers} outcome={outcome}
            onAnswer={(id, value) => setTyped((had) => ({ ...had, [id]: value }))} />
          {shown.length > 0 && !hand && (
            <div className="ge-agree" data-entry-agree="">
              <label className="wk-check"><input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} /><span>{t(agreeWords, { what })}</span></label>
              {(agreed || agreeWords === 'groupEntry.enter.agree') && <p className="ge-who">{t(agreed ? 'groupEntry.enter.agreeBack' : 'groupEntry.enter.agreeNo')}</p>}
            </div>
          )}
          {shown.length > 0 && hand && <p className="ge-who">{t('groupEntry.enter.handAgree', { what })}</p>}
          {asked && missing.length > 0 && <p className="wk-error" role="alert" data-entry-lacks="">{t('groupEntry.enter.lacks', { what: listed(missing.map((e) => e.label), t.locale) })}</p>}
          {no !== null && !changed && <p className="wk-error" role="alert" data-entry-no={no.why}>{sayNo(t, no)}</p>}
          <div className="wk-actions"><button type="submit" className="wk-btn" disabled={busy} data-entry-send="">{busy ? t('groupEntry.enter.sending') : button}</button></div>
        </form>
      )}
    </div>
  );
}

/** The way back of one person into this group. Its key stands behind the `#`, so no service reads it. */
const personalLink = (areaId: string, place: EnterDone['place']): string =>
  `${window.location.origin}${window.location.pathname}${pageLink(`moje/${areaId}`, place.link.token, place.link.key)}`;

/* -- A person enters -------------------------------------------------------------------------------------------------------- */

/** `d`: what one person is asked. `whole`: with what is asked about a group and its members. */
type Found = { readonly d: Entrance; readonly whole: Entrance; readonly me: Me | null; readonly held: Awaited<ReturnType<typeof heldEntry>> };

/**
 * By a link (`link`) or by asking. `onIn`: this person belongs to the group now, or did already. The names of the persons come from the
 * account; without one the browser keeps a personal link.
 */
export function EnterBox({ areaId, who, link, onIn, onEntered, none, waiting, below }: {
  readonly areaId: string;
  readonly who: Who | null;
  readonly link: { readonly token: string; readonly info: LinkInfo } | null;
  readonly onIn: () => void;
  /** Without an account: entered just now, and the own link stands here until one goes on. */
  readonly onEntered?: () => void;
  /** There is no description this browser may read, so nobody enters this way. */
  readonly none: ReactNode;
  /** While the request waits: something more to say. */
  readonly waiting?: ReactNode;
  /** Under the button. */
  readonly below?: ReactNode;
}) {
  const t = useT();
  const [found, setFound] = useState<Found | 'none' | 'away' | null>(null);
  const [turn, setTurn] = useState(0);
  const [pick, setPick] = useState<string | null>(null);
  const [asked, setAsked] = useState(false);
  const [failed, setFailed] = useState(false);
  /* Without an account the personal link is the only way back from another device: shown once, right after. */
  const [own, setOwn] = useState<{ readonly state: EnterDone['state']; readonly url: string } | null>(null);
  const inside = useRef(onIn);
  useEffect(() => { inside.current = onIn; });

  useEffect(() => {
    let live = true;
    void (async () => {
      const [me, held] = await Promise.all([who === null ? null : loadMe(who), who === null ? heldEntry(areaId) : null]);
      const d = held?.description ?? await loadDescription(areaId);
      if (live) setFound({ d: sideOf(d, 'person'), whole: d, me, held });
    })().catch((e: unknown) => { if (live) setFound(e instanceof Unreachable ? 'away' : 'none'); });
    return () => { live = false; };
  }, [areaId, who, turn]);

  const persons = useMemo(() => {
    if (found === null || typeof found === 'string' || found.me === null) return [];
    const isIn = (id: string) => found.d.mine.some((m) => m.letIn && m.roleId?.toLowerCase() === id.toLowerCase());
    return found.me.roles.filter((r) => r.kind === 'person' && !isIn(r.id));
  }, [found]);
  /* Everybody of this browser is in already. */
  const isIn = found !== null && typeof found !== 'string' && (found.held?.entry.letIn === true || (found.me !== null && persons.length === 0 && found.d.mine.some((m) => m.letIn)));
  /* Whoever leads a group may be in themselves and come back with their group. */
  const groups = found !== null && typeof found !== 'string' && found.me !== null && found.whole.who !== 'persons';
  const already = isIn && !groups;
  useEffect(() => { if (already) inside.current(); }, [already]);

  /* The request of whoever waits here: once it is answered, this page goes on by itself. */
  const pending = found === null || typeof found === 'string' || link !== null ? null
    : found.held?.entry ?? found.d.mine.find((m) => !m.letIn && m.roleId?.toLowerCase() === (persons.find((p) => p.id === pick) ?? found.me?.person)?.id.toLowerCase()) ?? null;
  useLookAgain(pending !== null && !already, () => {
    void (async () => {
      const now = who === null ? await heldEntry(areaId) : await loadDescription(areaId).then((next) => ({ entry: next.mine.find((m) => m.registrationId === pending?.registrationId) }));
      if (now?.entry?.letIn === true) { if (who !== null) forgetKeys(); inside.current(); return; }
      /* Put aside: one may ask again. */
      if (now?.entry === undefined) { setAsked(false); setTurn((n) => n + 1); }
    })().catch(() => undefined);
  });

  if (found === null || already) return <Loading label={t('groupHome.opening')} lines={4} />;
  if (found === 'away') return <Away onAgain={() => { setFound(null); setTurn(turn + 1); }} />;
  if (found === 'none') return <>{none}</>;
  const { d, me, held } = found;
  if (own?.state === 'in') {
    return (
      <div className="ge-enter" data-entry-in="">
        <h2 className="ge-title" role="status">{t('groupEntry.enter.inTitle')}</h2>
        <p className="gs-say">{t('groupEntry.enter.inLink')}</p>
        <LinkShare url={own.url} title={d.name ?? undefined} opens={false} />
        <div className="wk-actions"><button type="button" className="wk-btn" data-entry-inside="" onClick={() => inside.current()}>{t('groupHome.welcome.enter')}</button></div>
      </div>
    );
  }
  if (who !== null && me === null) return <>{none}</>;
  const person = persons.find((p) => p.id === pick) ?? me?.person ?? null;
  const waits = asked || (link === null && (held !== null || d.mine.some((m) => !m.letIn && m.roleId?.toLowerCase() === person?.id.toLowerCase())));

  const chooser = persons.length > 1 && (
    <label className="wk-field">
      <span>{t('links.join.as')}</span>
      <select value={person?.id ?? ''} onChange={(e) => { setAsked(false); setPick(e.target.value); }}>
        {persons.map((p) => <option key={p.id} value={p.id}>{me!.names.get(p.id) ?? p.id.slice(0, 8)}</option>)}
      </select>
    </label>
  );
  /* Nobody is signed in, and only whole groups come here: whoever leads one needs their account for it. */
  if (me === null && found.whole.who === 'groups') {
    return <div className="ge-enter" data-entry-groups-only=""><p className="gs-note" role="status">{t('groupGoing.enter.signIn')}</p><Overview description={sideOf(found.whole, 'group')} title={t('groupGoing.enter.aboutGroup')} /></div>;
  }
  const aloneOf = (): ReactNode => {
    if (waits) {
      /* One's own request can be taken back as long as nobody has answered it. */
      const mine = held !== null ? { self: { kind: 'seat', token: held.token } as const, entry: held.entry }
        : me === null ? null : (() => { const entry = d.mine.find((m) => !m.letIn && m.roleId?.toLowerCase() === person?.id.toLowerCase()); return entry === undefined ? null : { self: { kind: 'account', ring: me.ring } as const, entry }; })();
      return (
        <div className="ge-enter" data-entry-waiting="">
          <p className="gs-note" role="status">{t('groupEntry.enter.waiting')}</p>
          {chooser}
          {own === null ? waiting : <><p className="gs-say">{t('groupEntry.enter.waitLink')}</p><LinkShare url={own.url} title={d.name ?? undefined} opens={false} /></>}
          {mine !== null && (
            <p><button type="button" className="wk-link-btn" data-entry-withdraw="" onClick={() => {
              setFailed(false);
              void leaveGroup(mine.self, areaId, mine.entry).then(() => { if (mine.self.kind === 'seat') forget(mine.self.token); setOwn(null); setAsked(false); setTurn((n) => n + 1); }, () => setFailed(true));
            }}>{t('groupEntry.mine.withdraw')}</button></p>
          )}
          {failed && <p className="wk-error" role="alert">{t('groupEntry.failed')}</p>}
          <Overview description={d} />
        </div>
      );
    }

    const way: Way = { ...(link === null ? { kind: 'ask' } : { kind: 'link', token: link.token, info: link.info }), person: me === null || person === null ? null : { ring: me.ring, role: person } };
    return (
      <><EnterForm key={person?.id ?? 'nobody'} first={d} again={async () => sideOf(await loadDescription(areaId), 'person')} send={(now, place, answers, agreed) => enter(now, place, answers, agreed, way)} name={person === null ? null : me?.names.get(person.id) ?? null}
        button={t(link === null ? 'groupEntry.enter.ask' : 'groupEntry.enter.go')}
        onDone={async (done, agreed, now) => {
          const link = who === null ? { state: done.state, url: personalLink(areaId, done.place) } : null;
          if (done.state === 'waiting') { setOwn(link); setAsked(true); setTurn((n) => n + 1); return; }
          if (who !== null) forgetKeys();
          /* The name for the others: only after the yes, and only what the group shows. If this fails, the entrance of the group tries again. */
          const name = agreed ? shownName(now.entries, done.answers) : null;
          if (name !== null) await showName(areaId, who, person?.id ?? null, name).catch(() => undefined);
          if (link === null) inside.current(); else { setOwn(link); onEntered?.(); }
        }}>
        {link === null && <p className="gs-say">{t('groupEntry.enter.askLede')}</p>}
        {chooser}
      </EnterForm>{below}</>
    );
  };

  const alone = found.whole.who === 'groups' || isIn ? null : aloneOf();
  return groups && who !== null
    ? <Suspense fallback={<Loading lines={4} />}><GroupEnters whole={found.whole} me={me!} who={who} link={link} alone={alone} personIn={isIn} onIn={onIn} below={below} /></Suspense>
    : <>{alone}</>;
}

async function showName(areaId: string, who: Who | null, personId: string | null, name: string): Promise<void> {
  if (who !== null) {
    const me = await loadMe(who);
    if (me !== null) await writeName({ kind: 'account', ring: me.ring }, areaId, { registrationId: '', roleId: personId }, name);
    return;
  }
  const held = await heldEntry(areaId);
  if (held !== null && held.entry.letIn) await writeName({ kind: 'seat', token: held.token }, areaId, held.entry, name);
}

/* -- By hand -------------------------------------------------------------------------------------------------------------------- */

/** `#/moje/<group>/dodaj`: somebody without a device, or a list on paper. The person gets a link of their own. */
export function HandPage({ areaId, who, back }: { readonly areaId: string; readonly who: Who; readonly back: string }) {
  const t = useT();
  const [found, setFound] = useState<{ readonly d: Entrance; readonly me: Me; readonly by: string; readonly roles: readonly string[] } | 'none' | 'away' | null>(null);
  const [role, setRole] = useState<string | null>(null);
  const [done, setDone] = useState<{ readonly url: string; readonly name: string | null } | null>(null);
  const [round, setRound] = useState(0);

  const look = useCallback(async () => {
    const [d, me] = await Promise.all([loadDescription(areaId), loadMe(who)]);
    const by = me === null ? null : await issuerIn(me.ring, areaId);
    /* Only what one has oneself can be given. */
    const roles = me === null ? [] : (d.roles ?? []).filter((id) => me.ring.has(id));
    /* Where only whole groups enter, nobody is entered alone. */
    setFound(me === null || by === null || roles.length === 0 || d.who === 'groups' ? 'none' : { d: sideOf(d, 'person'), me, by, roles });
  }, [areaId, who]);
  useEffect(() => {
    let live = true;
    look().catch((e: unknown) => { if (live) setFound(e instanceof Unreachable ? 'away' : 'none'); });
    return () => { live = false; };
  }, [look, round]);

  if (found === null) return <div className="gs-page gs-plain"><Loading label={t('groupHome.opening')} lines={4} /></div>;
  if (found === 'away') return <Away onAgain={() => { setFound(null); setRound(round + 1); }} />;
  const top = <p className="ge-back"><a href={back}><Icon name="back" />{found === 'none' || found.d.name === null ? t('groupEntry.back') : found.d.name}</a></p>;
  if (found === 'none') return <div className="gs-page gs-plain" data-group-entry="hand">{top}<h1 className="wk-h1">{t('groupEntry.enter.handNot')}</h1></div>;
  if (done !== null) {
    return (
      <div className="gs-page gs-plain" data-group-entry="handed">
        {top}
        <h1 className="wk-h1">{done.name === null ? t('groupEntry.enter.handedNobody') : t('groupEntry.enter.handed', { name: done.name })}</h1>
        <p className="gs-say">{t('groupEntry.enter.handedSay')}</p>
        <LinkShare url={done.url} title={found.d.name ?? undefined} />
        <div className="wk-actions"><button type="button" className="wk-btn wk-btn-line" data-entry-next="" onClick={() => { setDone(null); setRound(round + 1); }}>{t('groupEntry.enter.handNext')}</button></div>
      </div>
    );
  }
  const given = role ?? found.roles[0]!;
  return (
    <div className="gs-page gs-plain" data-group-entry="hand">
      {top}
      <h1 className="wk-h1">{t('groupEntry.enter.handTitle')}</h1>
      <p className="gs-say">{t('groupEntry.enter.handSay')}</p>
      <EnterForm key={round} first={found.d} again={async () => sideOf(await loadDescription(areaId), 'person')} name={null} hand button={t('groupEntry.enter.handGo')}
        send={(d, place, answers, agreed) => enter(d, place, answers, agreed, { kind: 'hand', ring: found.me.ring, byRoleId: found.by, roleId: given })}
        onDone={({ place, answers }, _, d) => {
          setDone({
            name: shownName(d.entries.map((e) => ({ ...e, shown: true })), answers),
            url: personalLink(areaId, place)
          });
        }}>
        {found.roles.length > 1 && (
          <label className="wk-field"><span>{t('groupEntry.edit.roles')}</span>
            <select value={given} onChange={(e) => setRole(e.target.value)}>{found.roles.map((id) => <option key={id} value={id}>{found.me.names.get(id) ?? id.slice(0, 8)}</option>)}</select>
          </label>
        )}
      </EnterForm>
    </div>
  );
}
