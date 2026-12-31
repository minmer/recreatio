/**
 * THE FIRST PAGE OF A LINK — `#/dolacz/<secret>` (0065; the welcome of 2026-12-29). A parent sees this first: whose place it is, what the
 * link is for, and one signpost into it. When nothing has to be said or asked any more (`links/welcome.ts`), it steps aside for the
 * entrance; `#/dolacz/<secret>/o-linku` never does.
 *
 *   JoinWithoutAccount   nobody is signed in: the link works in this browser already (`linkKeep`), nothing is offered but the way in
 *                        and, quietly, signing in for whoever has an account
 *   JoinLink             signed in: first see, then decide, and AS WHOM: a link is never put into an account by itself (2026-12-23)
 *
 * 0170: a link into a group that says what it asks for leads to that first (`groupspace/entry/EnterPage.tsx`), and entering is one step
 * with it. An older link goes on opening the group in this browser; put into an account it leads through the questions as well.
 */

import { lazy, Suspense, useCallback, useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react';

import { ControllerClause } from '../areas/ControllerClause';
import { hueOf } from '../calendar/calendarModel';
import { rich, useT, type T } from '../core/i18n';
import type { Ring, SealedRole } from '../core/keys';
import { forgetKeys, keysFor } from '../core/ringOf';
import { Unreachable, WorkspaceError, type Who } from '../core/session';
import { entrancePath } from '../groupspace/arrange';
import { Away } from '../groupspace/bits';
import { linkGroupWords } from '../groupspace/people';
import { RuleWay } from '../chat/RuleWay';
import '../groupspace/groupspace.css';
import { reportPath } from '../reports/reportPath';
import { personsOf } from '../roles/roles';
import { tilesPath } from '../routes';
import { Unlock } from '../shell/Unlock';
import { Icon } from '../ui/icons';
import { Loading } from '../ui/Loading';
import { Field, Post, Posts } from '../ui/trail/Trail';
import { linkSecrets, redeemLink, showLink, type LinkArea, type LinkInfo } from './linkAccess';
import { linkEntered, markLinkEntered } from './linkKeep';
import { GROUPS_SHOWN, labelWords, welcomeOf, type Welcome } from './welcome';
import { LegalLinks } from '../agreement/LegalLinks';

const EnterBox = lazy(() => import('../groupspace/entry/EnterPage').then((m) => ({ default: m.EnterBox })));

type Found = { readonly info: LinkInfo } | { readonly why: string } | 'away' | undefined;

/** What the link is. No network is said as such: it is not a link that does not exist. */
function useLink(token: string | null): readonly [Found, () => void] {
  const t = useT();
  const [found, setFound] = useState<Found>(undefined);
  const [round, setRound] = useState(0);
  useEffect(() => {
    let alive = true;
    setFound(undefined);
    void (async () => {
      try {
        if (token === null || token === '') throw new WorkspaceError(t('links.join.noInvite'));
        const info = await showLink((await linkSecrets(token)).lookup);
        if (alive) setFound({ info });
      } catch (e) {
        if (alive) setFound(e instanceof Unreachable ? 'away' : { why: t('links.join.noSuchLink') });
      }
    })();
    return () => { alive = false; };
  }, [token, round, t]);
  return [found, useCallback(() => setRound((n) => n + 1), [])];
}

/** Away from this page without leaving it in the history: "back" leads where one came from. */
const goTo = (href: string): void => { window.location.replace(href); };

/* -- What every kind of the page has ------------------------------------------------------------------ */

function Page({ token, info, welcome, signedIn, state, entering = false, entered = false, children }: {
  readonly token: string; readonly info: LinkInfo; readonly welcome: Welcome; readonly signedIn: boolean; readonly state: string;
  /** The group says itself what it asks for and who answers for the data: not twice. */
  readonly entering?: boolean;
  /** The own link stands here: until when the link of the group lets people in would be read as the day of the own one. */
  readonly entered?: boolean;
  readonly children: ReactNode;
}) {
  const t = useT();
  const { groups } = welcome;
  const main = groups.length === 1 ? groups[0]! : null;
  const seed = groups[0]?.areaId ?? info.invitationId;
  const [words, setWords] = useState<{ readonly mine: readonly string[]; readonly leads: readonly string[] }>({ mine: [], leads: [] });
  const dead = info.state !== null;
  /* The words of the group itself; only a link without an account reads them here. */
  useEffect(() => {
    if (signedIn || dead || main === null) return undefined;
    let alive = true;
    void linkGroupWords(main.areaId, token, t.lang).then((found) => { if (alive) setWords(found); }, () => undefined);
    return () => { alive = false; };
  }, [signedIn, dead, main, token, t.lang]);

  const tone = { '--tr-h': hueOf(seed) } as CSSProperties;
  const whom = words.mine.length > 0 ? words.mine.join(', ') : labelWords(info.label, groups);
  return (
    <div className="gs-page tr-tone gs-welcome" style={tone} data-link-page={state}>
      <Field seed={seed} hue={hueOf(seed)} title={main === null || main.name === '' ? t('links.join.title') : main.name}
        lede={<>
          {main !== null && main.before !== '' && <span className="gs-lede">{main.before}</span>}
          <span className="gs-lede" data-link-for="">
            {whom === '' ? t('groupHome.welcome.invited') : t('groupHome.welcome.for', { who: whom })}
            {words.leads.length > 0 && ` ${t('groupHome.welcome.led', { names: words.leads.join(', ') })}`}
          </span>
        </>} />
      <div className="gs-in"><div className="gs-one">
        {children}
        <div className="gs-about">
          {!dead && !entered && <p data-link-allows="">{allows(t, info, welcome, entering)}</p>}
          {entering ? <p><a className="wk-link" href={reportPath('link', info.invitationId)} data-report="link">{t('areas.clause.report')}</a></p> : <About areas={info.areas} invitationId={info.invitationId} />}
          <LegalLinks />
        </div>
      </div></div>
    </div>
  );
}

/** `entering`: the day ends the joining and not what somebody may do who has joined. */
function allows(t: T, info: LinkInfo, { groups }: Welcome, entering: boolean): string {
  const levels = new Set(groups.map((g) => g.level));
  const date = new Date(info.expiresAt).toLocaleDateString(t.locale, { day: 'numeric', month: 'long', year: 'numeric' });
  const say = t(`groupHome.welcome.may.${entering ? 'join' : levels.size === 1 ? [...levels][0]! : 'mixed'}`, { date });
  return info.once ? `${say} ${t('groupHome.welcome.once')}` : say;
}

/** Who answers for the data: one line that opens, before anything is entered. */
function About({ areas, invitationId }: { readonly areas: readonly LinkArea[]; readonly invitationId: string }) {
  const t = useT();
  if (areas.every((a) => a.controller === undefined)) return null;
  const names = [...new Set(areas.flatMap((a) => (a.controller == null ? [] : [a.controller.name])))];
  return (
    <details className="gs-details" data-link-controller="">
      <summary><Icon name="next" />{names.length === 0 ? t('groupHome.welcome.nobody') : t('groupHome.welcome.controller', { names: names.join(', ') })}</summary>
      <LinkClauses areas={areas} invitationId={invitationId} />
    </details>
  );
}

/** The signposts: where else the link leads first, then into each group. */
function Ways({ welcome, signedIn, onEnter }: { readonly welcome: Welcome; readonly signedIn: boolean; readonly onEnter?: () => void }) {
  const t = useT();
  const { aim, groups } = welcome;
  const shown = groups.length > GROUPS_SHOWN ? [] : groups;
  return (
    <Posts>
      {aim !== null && (
        <div data-link-aim={aim.kind}>
          <Post main href={aim.href} onClick={onEnter} title={t(`groupHome.welcome.aim.${aim.kind}`)}
            sub={aim.account && !signedIn ? t('groupHome.welcome.aimAccount') : undefined} />
        </div>
      )}
      {shown.map((g) => (
        <div key={g.areaId} data-link-enter={g.areaId}>
          <Post main={aim === null && groups.length === 1} hue={hueOf(g.areaId)} href={entrancePath(g.areaId)} onClick={onEnter}
            title={groups.length === 1 ? t('groupHome.welcome.enter') : g.name === '' ? t('groupHome.nameless') : g.name}
            sub={groups.length === 1 ? undefined : [g.before, t(`groupHome.welcome.level.${g.level}`)].filter((x) => x !== '').join(', ')} />
        </div>
      ))}
      {shown.length === 0 && groups.length > 0 && <div data-link-enter="all"><Post main={aim === null} href="#/moje" onClick={onEnter} title={t('groupHome.title')} /></div>}
    </Posts>
  );
}

const STATES: ReadonlySet<string> = new Set(['revoked', 'expired', 'used']);

/** A link that works no longer: said first, with what one can do. */
function Dead({ state, onSignIn }: { readonly state: string; readonly onSignIn?: () => void }) {
  const t = useT();
  return (
    <div className="gs-dead" data-link-dead={state}>
      <p className="gs-say"><strong>{STATES.has(state) ? t(`links.join.state.${state}`) : t('links.join.dead')}</strong></p>
      <p className="gs-say">{t(state === 'used' && onSignIn !== undefined ? 'groupHome.welcome.deadUsed' : 'groupHome.welcome.deadNow')}</p>
    </div>
  );
}

function NoLink({ why, children }: { readonly why: string; readonly children: ReactNode }) {
  const t = useT();
  return (
    <div className="gs-page gs-plain" data-link-page="none">
      <h1 className="wk-h1">{t('links.join.title')}</h1>
      <p className="gs-say" role="alert">{why}</p>
      <p className="gs-say">{t('groupHome.welcome.deadNow')}</p>
      {children}
    </div>
  );
}

const SignInLine = ({ onSignIn }: { readonly onSignIn: () => void }) => {
  const t = useT();
  return (
    <p className="gs-signin">
      {t('links.join.haveAccount')} <button type="button" className="wk-link-btn" data-link-signin="" onClick={onSignIn}>{t('common.signIn')}</button>
    </p>
  );
};

/** The questions of the group, then in. `onIn` also for whoever is in already. */
function Entering({ entry, who, token, info, onIn, onEntered }: {
  readonly entry: NonNullable<LinkInfo['entry']>; readonly who: Who | null; readonly token: string; readonly info: LinkInfo; readonly onIn: () => void;
  readonly onEntered?: () => void;
}) {
  const t = useT();
  const none = <p className="gs-note" role="status" data-entry-none="">{t('groupEntry.enter.notYet')}</p>;
  return entry.described
    ? <Suspense fallback={<Loading lines={4} />}><EnterBox areaId={entry.areaId} who={who} link={{ token, info }} onIn={onIn} onEntered={onEntered} none={none} /></Suspense>
    : none;
}

/* -- Nobody is signed in ------------------------------------------------------------------------------ */

export function JoinWithoutAccount({ token, about = false, onSignIn }: {
  readonly token: string | null;
  /** Somebody wants to read about the link: the page stays. */
  readonly about?: boolean;
  readonly onSignIn: () => void;
}) {
  const t = useT();
  const [found, again] = useLink(token);
  const [entered, setEntered] = useState(false);
  const info = found !== undefined && typeof found === 'object' && 'info' in found ? found.info : null;
  const welcome = useMemo(() => (info === null ? null : welcomeOf(info)), [info]);
  /* 0170 — the link opens nothing by itself: whether this browser is in is known by its personal link (`EnterBox`). */
  const entry = info?.entry?.first === true ? info.entry : null;
  const straight = !about && token !== null && info !== null && info.state === null && entry === null && info.account !== true && linkEntered(token) ? welcome?.straight ?? null : null;
  useEffect(() => { if (straight !== null) goTo(straight); }, [straight]);

  if (found === undefined || straight !== null) return <div className="gs-page gs-plain"><Loading label={t('links.join.checkingLink')} /></div>;
  if (found === 'away') return <Away onAgain={again} />;
  if (info === null || welcome === null || token === null) return <NoLink why={(found as { why: string }).why}><SignInLine onSignIn={onSignIn} /></NoLink>;
  return (
    <Page token={token} info={info} welcome={welcome} signedIn={false} entering={entry?.described === true && info.state === null} entered={entered} state={info.state === null ? 'welcome' : 'dead'}>
      {info.state !== null ? <Dead state={info.state} onSignIn={onSignIn} />
        : entry !== null ? <Entering entry={entry} who={null} token={token} info={info} onIn={() => goTo(welcome.aim?.href ?? entrancePath(entry.areaId))} onEntered={() => setEntered(true)} />
        : info.account === true ? <p className="gs-say" data-link-account="">{t('groupHome.welcome.account')}</p>
        : <Ways welcome={welcome} signedIn={false} onEnter={() => markLinkEntered(token)} />}
      <SignInLine onSignIn={onSignIn} />
    </Page>
  );
}

/** Read before the link is taken: whoever leads a group that is in another one is there with it. Which one stands at the entrance of the group afterwards. */
const Along = ({ info }: { readonly info: LinkInfo }) => {
  const t = useT();
  return info.along === true ? <p className="gs-say" data-link-along="">{t('groupHome.welcome.along')}</p> : null;
};

/* -- Signed in --------------------------------------------------------------------------------------------- */

interface Mine { readonly ring: Ring | null; readonly persons: readonly SealedRole[]; readonly names: ReadonlyMap<string, string> }
const NOTHING: Mine = { ring: null, persons: [], names: new Map() };

export function JoinLink({ token, who, about = false }: { readonly token: string | null; readonly who: Who; readonly about?: boolean }) {
  const t = useT();
  const [found, again] = useLink(token);
  const [mine, setMine] = useState<Mine | undefined>(undefined);
  const [pick, setPick] = useState('');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let alive = true;
    void (async () => {
      const keys = await keysFor(who);
      const names = keys.ring === null ? new Map<string, string>() : await keys.ring.names();
      if (alive) setMine({ ring: keys.ring, persons: personsOf(keys.graph), names });
    })().catch(() => { if (alive) setMine(NOTHING); });
    return () => { alive = false; };
  }, [who, tick]);

  const info = found !== undefined && typeof found === 'object' && 'info' in found ? found.info : null;
  const welcome = useMemo(() => (info === null ? null : welcomeOf(info)), [info]);
  const ring = mine?.ring ?? null;
  /* In the account already: the link itself may have ended since. */
  const joined = done || (info !== null && ring !== null && ring.has(info.roleId));
  const straight = joined && (done || !about) ? welcome?.straight ?? null : null;
  useEffect(() => { if (straight !== null) goTo(straight); }, [straight]);

  if (found === undefined || mine === undefined || straight !== null) return <div className="gs-page gs-plain"><Loading label={t('links.join.checking')} /></div>;
  if (found === 'away') return <Away onAgain={() => { again(); setTick((n) => n + 1); }} />;
  if (info === null || welcome === null || token === null) {
    return <NoLink why={(found as { why: string }).why}><div className="wk-actions"><a className="wk-btn wk-btn-line" href="#/moje">{t('groupHome.title')}</a></div></NoLink>;
  }

  if (joined) {
    return (
      <Page token={token} info={info} welcome={welcome} signedIn state="joined">
        <p className="gs-say" role="status">{t('groupHome.welcome.inAccount')}</p>
        <Ways welcome={welcome} signedIn />
      </Page>
    );
  }

  const entry = info.entry ?? null;
  if (entry !== null && info.state === null && ring !== null) {
    return (
      <Page token={token} info={info} welcome={welcome} signedIn entering={entry.described} state="join">
        <Along info={info} />
        <Entering entry={entry} who={who} token={token} info={info} onIn={() => { forgetKeys(); goTo(welcome.aim?.href ?? entrancePath(entry.areaId)); }} />
      </Page>
    );
  }

  const { persons, names } = mine;
  const person = persons.find((p) => p.id === pick) ?? persons[0] ?? null;
  return (
    <Page token={token} info={info} welcome={welcome} signedIn state={info.state === null ? 'join' : 'dead'}>
      {info.state !== null ? <Dead state={info.state} />
        : ring === null ? <Unlock who={who} why={t('links.join.unlockWhy')} onDone={() => { forgetKeys(); setTick((n) => n + 1); }} />
          : person === null ? <p className="wk-blocker">{t('links.join.noPerson')}</p>
            : (
              <form className="wk-form" data-link-join="" onSubmit={(e) => {
                e.preventDefault();
                if (busy) return;
                setBusy(true);
                setFailed(null);
                void redeemLink(ring, person, token, info)
                  .then(() => { forgetKeys(); setDone(true); })
                  .catch((err) => setFailed(err instanceof WorkspaceError ? err.message : t('links.join.failed')))
                  .finally(() => setBusy(false));
              }}>
                <p className="gs-say">{rich(t('groupHome.welcome.joinAsk', { login: who.loginId }), { b: (s, k) => <strong key={k}>{s}</strong> })}</p>
                <Along info={info} />
                {persons.length > 1 && (
                  <label className="wk-field">
                    <span>{t('links.join.as')}</span>
                    <select value={person.id} onChange={(e) => setPick(e.target.value)}>
                      {persons.map((p) => <option key={p.id} value={p.id}>{names.get(p.id) ?? p.id.slice(0, 8)}</option>)}
                    </select>
                  </label>
                )}
                {/* Entscheidung 3 (PEOPLE-AND-GROUPS.md §13.3): wer die Rolle des Links führt, sieht ihre Menschen. */}
                <p className="gs-hint" data-join-leaders-see="">{t('links.join.leadersSee')}</p>
                {failed !== null && <p className="wk-error" role="alert">{failed}<RuleWay text={failed} /></p>}
                <div className="wk-actions">
                  <button type="submit" className="wk-btn" disabled={busy}>{busy ? t('links.join.joining') : t('links.join.join')}</button>
                  <a className="wk-btn wk-btn-quiet" href={tilesPath()}>{t('links.bar.notNow')}</a>
                </div>
              </form>
            )}
      {/* A page opens with the link itself, in the account or not. */}
      {info.state === null && welcome.aim !== null && !welcome.aim.account && <Ways welcome={{ ...welcome, groups: [] }} signedIn />}
    </Page>
  );
}

export default JoinLink;

/**
 * 0129 — WER FÜR DIE DATEN DER BEREICHE GERADESTEHT, in die der Link führt: je
 * Administrator eine Klausel (mehrere Bereiche teilen oft denselben). Gesperrt
 * wird ein Link dafür nie — er sagt es nur. Dazu „Zgłoś" für den Link selbst.
 */
export function LinkClauses({ areas, invitationId }: { areas: readonly LinkArea[]; invitationId: string }) {
  if (areas.every((a) => a.controller === undefined)) return null;
  const seen = new Set<string>();
  const shown: { key: string; controller: LinkArea['controller'] }[] = [];
  for (const a of areas) {
    const key = a.controller === null || a.controller === undefined ? 'none' : (a.controller.id ?? a.controller.name);
    if (seen.has(key)) continue;
    seen.add(key);
    shown.push({ key, controller: a.controller ?? null });
  }
  return (
    <section className="wk-link-clauses">
      {shown.map((one, i) => (
        <ControllerClause key={one.key} controller={one.controller ?? null} context="collect"
          report={i === shown.length - 1 ? { kind: 'link', id: invitationId } : null} />
      ))}
    </section>
  );
}
