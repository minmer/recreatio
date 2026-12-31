/**
 * THE ENTRANCE OF A GROUP for somebody who belongs. Its first screen answers, in this order: whose place this is, what comes next, what I
 * have to do, what is being said, where I learn. Pages inside stand only where they carry something; what does not exist is not shown.
 */

import { lazy, Suspense, useEffect, useState, type CSSProperties, type ReactNode } from 'react';

import { hueOf } from '../calendar/calendarModel';
import { useT } from '../core/i18n';
import { useNow } from '../core/useNow';
import type { ThingLine } from '../people/things';
import { markLinkEntered } from '../links/linkKeep';
import { isGroup, type Caller } from './caller';
import { useIsWide } from './useIsWide';
import { viewPath } from '../routes';
import { Icon } from '../ui/icons';
import { Loading } from '../ui/Loading';
import { splitPath } from '../ui/pathName';
import { farWords } from '../ui/trail/far';
import { Field, Part, Post, Posts, Quiet, Road, Tick, Way } from '../ui/trail/Trail';
import { entrancePath, SPOTS, spotsFor, type Spot } from './arrange';
import { DateStop, dateWords, dayWords, PartsMissing, whenWords } from './bits';
import { howMany, myWords, positionsOf, type GroupPeople } from './people';
import { saidDay } from './entry/model';
import type { Entrance } from './useEntrance';
import { GroupFooter } from './GroupFooter';

const LeadStrip = lazy(() => import('./LeadStrip').then((m) => ({ default: m.LeadStrip })));
const EntryNote = lazy(() => import('./entry/WhoSees').then((m) => ({ default: m.EntryNote })));
const InsideParts = lazy(() => import('./entry/PartPage').then((m) => ({ default: m.InsideParts })));
const GroupSlot = lazy(() => import('./entry/GroupSlot').then((m) => ({ default: m.GroupSlot })));
const TalkPage = lazy(() => import('./TalkPage').then((m) => ({ default: m.TalkPage })));

const TODO = 5;
const DATES = 3;
const FACES = 8;

interface Seen { readonly entrance: Entrance; readonly caller: Caller; readonly hue: number; readonly now: Date }

export function EntrancePage({ entrance, caller, spot, item, alone }: {
  readonly entrance: Entrance; readonly caller: Caller; readonly spot: Spot; readonly item?: string; readonly alone: boolean;
}) {
  const t = useT();
  const now = useNow();
  const hue = hueOf(caller.areaId);
  const { things, people, doc, road, waiting } = entrance;
  const name = doc?.view?.unit.name ?? splitPath(caller.areaName).last;
  const spots = spotsFor(things, howMany(people));
  /* A page that is not there (an old address, a right taken back) is the start; while it loads, it is waited for. */
  const loaded = waiting.size === 0 && people !== null;
  const here: Spot = spots.includes(spot) || !loaded ? spot : 'start';
  const lead = caller.kind === 'account' && (caller.level === 'admin' || caller.area.mayCertify);

  useEffect(() => { const was = document.title; document.title = name === '' ? t('groupHome.title') : name; return () => { document.title = was; }; }, [name, t]);

  const token = caller.kind === 'link' ? caller.token : null;
  useEffect(() => { if (token !== null) markLinkEntered(token); }, [token]);

  const leaders = people?.people.filter((p) => p.leads).map((p) => p.name) ?? [];
  /* Where the names of those who lead are not given, their word in the group is. */
  const leading = doc === null || people === null || leaders.length > 0 || lead ? [] : positionsOf(doc, t.lang).filter((p) => p.leads).map((p) => p.word);
  const words = doc === null ? [] : myWords(caller, doc, t.lang);
  const more = !alone && (caller.kind === 'account' ? caller.areas.filter(isGroup).length > 1 : caller.kind === 'link' && new Set(caller.held.roles.flatMap((r) => r.areas.map((a) => a.areaId.toLowerCase()))).size > 1);
  const tone = { '--tr-h': hue } as CSSProperties;
  const seen: Seen = { entrance, caller, hue, now };

  return (
    <div className="gs-page tr-tone" style={tone} data-group-entrance={caller.areaId} data-caller={caller.kind} data-spot={here}>
      {more && <p className="gs-up"><a href="#/moje"><Icon name="back" />{t('groupHome.title')}</a></p>}
      {here === 'start' ? (
        <Field seed={caller.areaId} hue={hue} title={name === '' ? t('groupHome.nameless') : name}
          lede={<>
            {leaders.length > 0 && <span className="gs-lede" data-group-leaders="">{t('groupHome.head.ledBy', { names: leaders.slice(0, 4).join(', '), count: leaders.length })}</span>}
            {leading.length > 0 && <span className="gs-lede" data-group-leaders="">{t('groupHome.head.ledByRole', { names: leading.join(', ') })}</span>}
            {words.length > 0 && <span className="gs-lede" data-group-words="">{t('groupHome.head.youAre', { role: words.join(', ') })}</span>}
          </>}>
          {road !== null && <Road steps={road} label={t('groupHome.head.road')} />}
        </Field>
      ) : (
        <header className="tr-field gs-small-head"><h1><a href={entrancePath(caller.areaId)}>{name === '' ? t('groupHome.nameless') : name}</a></h1></header>
      )}

      {spots.length > 1 && (
        <nav className="gs-bar" aria-label={t('groupHome.bar.label')}>
          {SPOTS.filter((s) => spots.includes(s.spot)).map((s) => (
            <a key={s.spot} href={entrancePath(caller.areaId, s.spot)} aria-current={here === s.spot ? 'page' : undefined} data-spot-link={s.spot}>
              <Icon name={s.icon} /><span>{t(s.label)}</span>
            </a>
          ))}
        </nav>
      )}

      <div className="gs-in">
        {here === 'start' && lead && <Suspense fallback={null}><LeadStrip caller={caller} name={name} nameFor={people?.nameFor ?? null} onChanged={entrance.again} /></Suspense>}
        {here === 'start' && <Start {...seen} spots={spots} lead={lead} />}
        {here === 'terminy' && <Dates {...seen} />}
        {here === 'rozmowa' && (things.chats.length === 0 ? <Loading label={t('groupHome.opening')} lines={4} />
          : <Suspense fallback={<Loading lines={4} />}><TalkPage caller={caller} chats={things.chats} item={item} again={entrance.again} /></Suspense>)}
        {here === 'nauka' && <Learn {...seen} />}
        {here === 'osoby' && <People {...seen} />}
        {entrance.failed && <PartsMissing onAgain={entrance.again} />}
        {(here === 'start' || here === 'nauka') && caller.kind === 'link' && (
          <p className="gs-hint" data-group-link="">{t('groupHome.link.here')} <a className="wk-link" href={`#/dolacz/${encodeURIComponent(caller.token)}/o-linku`}>{t('groupHome.link.about')}</a></p>
        )}
        {here === 'start' && caller.kind === 'account' && <Suspense fallback={null}><InsideParts caller={caller} /></Suspense>}
        {here === 'start' && loaded && <Suspense fallback={null}><GroupSlot caller={caller} lead={lead} again={entrance.again} /></Suspense>}
        {(here === 'start' || here === 'osoby') && <Suspense fallback={null}><EntryNote caller={caller} again={entrance.again} /></Suspense>}
        {here === 'start' && <GroupFooter areaId={caller.areaId} />}
      </div>
    </div>
  );
}

/* -- The first screen ------------------------------------------------------------------------------------- */

function Start({ entrance, caller, hue, now, spots, lead }: Seen & { readonly spots: readonly Spot[]; readonly lead: boolean }) {
  const t = useT();
  const wide = useIsWide();
  const { things, waiting, people, failed } = entrance;
  const { next, todo, groupTasks, chat, learn, rest, dates } = things;
  const to = (spot: Spot) => (spots.includes(spot) ? { label: t('groupHome.all'), href: entrancePath(caller.areaId, spot) } : undefined);

  if (waiting.size > 0 && next === null && chat === null && todo.length === 0) return <Loading label={t('groupHome.opening')} lines={5} />;

  const later = dates.filter((d) => d !== next && !d.date!.cancelled || (d.date!.cancelled && Date.parse(d.date!.start) - now.getTime() < 14 * 86_400_000)).filter((d) => d !== next).slice(0, DATES);
  const parts: { readonly key: string; readonly side: boolean; readonly part: ReactNode }[] = [];
  const put = (key: string, side: boolean, part: ReactNode) => parts.push({ key, side, part });

  if (next !== null) put('next', false, <NextPost line={next} hue={hue} now={now} href={spots.includes('terminy') ? entrancePath(caller.areaId, 'terminy') : next.href ?? undefined} />);
  if (todo.length > 0) put('todo', false, <Todo lines={todo} />);
  if (chat !== null) put('chat', true, <Talk line={chat} caller={caller} now={now} others={things.chats.length - 1} />);
  if (learn.length > 0) put('learn', true, (
    <Part title={t('groupHome.learn.title')} more={to('nauka')}>
      <LearnPosts lines={learn.slice(0, 2)} hue={hue} caller={caller} />
    </Part>
  ));
  if (later.length > 0) put('dates', false, (
    <Part title={t(next === null ? 'groupHome.dates.title' : 'groupHome.dates.more')} more={to('terminy')}>
      <Way hue={hue} label={t('groupHome.dates.title')}>{later.map((d) => <DateStop key={d.key} line={d} hue={hue} now={now} />)}</Way>
    </Part>
  ));
  if (groupTasks.length > 0) put('tasks', false, (
    <Part title={t('groupHome.todo.group')}>
      <ul className="gs-people">{groupTasks.slice(0, TODO).map((l) => <li key={l.key}><b>{l.label}</b>{l.task!.due !== null && <span>{t('groupHome.todo.until', { day: dayWords(l.task!.due, t.locale) })}</span>}</li>)}</ul>
    </Part>
  ));
  if (people !== null && people.counts.length > 0 && howMany(people) > 1 && people.agreed !== true) put('people', false, (
    <Part title={t('groupHome.people.title')} more={to('osoby')}><Numbers people={people} /></Part>
  ));
  else if (people !== null && howMany(people) > 1) put('people', false, (
    <Part title={t('groupHome.people.title')} more={to('osoby')}>
      <p className="gs-names">
        {people.people.slice(0, FACES).map((p) => p.name).join(', ')}
        {people.people.length === 0 ? t('groupHome.people.notAgreed', { count: howMany(people) }) : howMany(people) > Math.min(people.people.length, FACES) && ` ${t('groupHome.people.andMore', { count: howMany(people) - Math.min(people.people.length, FACES) })}`}
      </p>
    </Part>
  ));
  if (rest.length > 0) put('rest', true, (
    <Part title={t(rest.every((r) => r.kind === 'page') ? 'groupHome.rest.pages' : rest.every((r) => r.kind === 'form') ? 'groupHome.rest.forms' : 'groupHome.rest.both')}>
      <Posts>{rest.map((r) => <Post key={r.key} plain href={r.href ?? undefined} title={r.label} sub={r.kind === 'page' ? undefined : r.note} />)}</Posts>
    </Part>
  ));

  if (parts.length === 0) {
    if (failed) return null;
    return (
      <Quiet action={lead ? <p className="wk-actions"><a className="wk-btn" href={viewPath('calendar')}>{t('groupHome.empty.addDate')}</a></p> : undefined}>
        {t(lead ? 'groupHome.empty.lead' : 'groupHome.empty.member')}
      </Quiet>
    );
  }
  const draw = (some: typeof parts) => some.map((p) => <div key={p.key} className="gs-part" data-group-part={p.key}>{p.part}</div>);
  /* Two columns only where both have something to carry. */
  const side = parts.filter((p) => p.side);
  const main = parts.filter((p) => !p.side);
  return wide && side.length > 0 && main.length > 0
    ? <div className="gs-two"><div>{draw(main)}</div><div>{draw(side)}</div></div>
    : <div className="gs-one">{draw(parts)}</div>;
}

function NextPost({ line, hue, now, href }: { readonly line: ThingLine; readonly hue: number; readonly now: Date; readonly href?: string }) {
  const t = useT();
  const start = new Date(line.date!.start);
  return (
    <section aria-label={t('groupHome.next.label')}>
      <Post main hue={hue} href={href} title={line.label} sub={dateWords(line, t.locale)}
        far={start <= now ? t('groupHome.next.running') : farWords(start, now, t.locale, line.date!.allDay)} />
    </section>
  );
}

function Todo({ lines }: { readonly lines: readonly ThingLine[] }) {
  const t = useT();
  const [all, setAll] = useState(false);
  return (
    <Part title={t('groupHome.todo.title')}>
      <div className="gs-ticks">{(all ? lines : lines.slice(0, TODO)).map((l) => <TodoTick key={l.key} line={l} />)}</div>
      {!all && lines.length > TODO && <button type="button" className="wk-btn wk-btn-line gs-more" onClick={() => setAll(true)}>{t('groupHome.todo.all', { count: lines.length })}</button>}
    </Part>
  );
}

function TodoTick({ line }: { readonly line: ThingLine }) {
  const t = useT();
  const task = line.task!;
  const [done, setDone] = useState(task.done);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => setDone(task.done), [task.done]);
  const { set } = task;
  const change = (next: boolean) => {
    if (set === null) return;
    setBusy(true); setFailed(false);
    void set(next).then(() => setDone(next), () => setFailed(true)).finally(() => setBusy(false));
  };
  const due = task.due === null ? null : dayWords(task.due, t.locale);
  const sub = failed ? t('groupHome.todo.failed') : done ? t('groupHome.todo.done') : due === null ? undefined : t(task.late ? 'groupHome.todo.late' : 'groupHome.todo.until', { day: due });
  return <Tick done={done} title={line.label} sub={sub} busy={busy} href={set === null && !done ? line.href ?? undefined : undefined} onChange={set === null ? undefined : change} />;
}

function Talk({ line, caller, now, others }: { readonly line: ThingLine; readonly caller: Caller; readonly now: Date; readonly others: number }) {
  const t = useT();
  const { last, said, unread, speaks, introduce, kind } = line.chat!;
  const fresh = unread > 0 ? t('groupHome.talk.fresh', { count: unread }) : null;
  const verb = t(last === null && said ? 'groupHome.talk.open' : !speaks && introduce !== true ? 'groupHome.talk.read' : last === null ? 'groupHome.talk.start' : 'groupHome.talk.answer');
  return (
    <Part title={t('groupHome.talk.title')}>
      {last === null ? <p className="gs-say">{t(said ? 'groupHome.talk.closed' : 'groupHome.talk.nobody')}</p> : (
        <blockquote className="gs-last" data-group-last="">
          <p><b>{last.who}</b> <time dateTime={last.at}>{whenWords(last.at, now, t.locale)}</time></p>
          <p>{last.text}</p>
        </blockquote>
      )}
      {/* The conversation says the same as this page: whoever only reads is not offered a field that fails. */}
      {!speaks && introduce !== true && <p className="gs-hint" data-group-reads="">{t(kind === 'channel' ? 'groupHome.talk.channel' : 'groupHome.talk.onlyRead')}</p>}
      <p className="wk-actions">
        <a className="wk-btn" href={entrancePath(caller.areaId, 'rozmowa')} data-group-talk="">{fresh === null ? verb : `${verb}, ${fresh}`}</a>
      </p>
      {others > 0 && <p className="gs-hint">{t('groupHome.talk.others', { count: others })}</p>}
    </Part>
  );
}

/* -- The pages inside ---------------------------------------------------------------------------------------- */

function Dates({ entrance, hue, now }: Seen) {
  const t = useT();
  const { dates } = entrance.things;
  if (dates.length === 0) return <Loading label={t('groupHome.opening')} lines={5} />;
  const months = new Map<string, ThingLine[]>();
  for (const d of dates) {
    const start = new Date(d.date!.start) < now ? now : new Date(d.date!.start);
    const key = start.toLocaleDateString(t.locale, { month: 'long', year: start.getFullYear() === now.getFullYear() ? undefined : 'numeric' });
    months.set(key, [...months.get(key) ?? [], d]);
  }
  return (
    <div className="gs-one">
      {[...months].map(([month, list]) => (
        <Part key={month} title={month}>
          <Way hue={hue} label={month}>{list.map((d) => <DateStop key={d.key} line={d} hue={hue} now={now} />)}</Way>
        </Part>
      ))}
    </div>
  );
}

function LearnPosts({ lines, hue, caller }: { readonly lines: readonly ThingLine[]; readonly hue: number; readonly caller: Caller }) {
  const t = useT();
  const closed = caller.kind !== 'account' && lines.some((l) => l.href === null);
  const learning = lines.some((l) => l.learn !== undefined);
  const due = lines.some((l) => l.learn?.due != null);
  return (
    <>
      <Posts>
        {lines.map((l) => (
          <Post key={l.key} hue={hue} href={l.href ?? undefined} title={l.label} sub={l.note}
            far={(l.learn?.due ?? 0) > 0 ? t('groupHome.learn.due', { count: l.learn!.due! }) : undefined} />
        ))}
      </Posts>
      {learning && !due && caller.kind === 'account' && <p className="gs-hint">{t('groupHome.learn.nothingDue')}</p>}
      {closed && learning && <p className="gs-hint" data-learn-closed="">{t('groupHome.learn.needsAccount')}{caller.kind === 'link' && <> <a className="wk-link" href={`#/dolacz/${encodeURIComponent(caller.token)}/o-linku`}>{t('groupHome.learn.getAccount')}</a></>}</p>}
    </>
  );
}

function Learn({ entrance, hue, caller }: Seen) {
  const t = useT();
  const { learn } = entrance.things;
  if (learn.length === 0) return <Loading label={t('groupHome.opening')} lines={4} />;
  const study = learn.filter((l) => l.learn !== undefined);
  const read = learn.filter((l) => l.learn === undefined);
  return (
    <div className="gs-one">
      {study.length > 0 && <Part title={t('groupHome.learn.title')}><LearnPosts lines={study} hue={hue} caller={caller} /></Part>}
      {read.length > 0 && <Part title={t('groupHome.learn.read')}><LearnPosts lines={read} hue={hue} caller={caller} /></Part>}
    </div>
  );
}

/** "Candidates: 14", one line each. */
function Numbers({ people }: { readonly people: GroupPeople }) {
  const t = useT();
  return (
    <ul className="gs-people" data-group-counts="">
      {people.counts.map((c) => <li key={c.word ?? ''}><b>{c.word ?? t('groupHome.people.others')}</b><span>{c.count}</span></li>)}
    </ul>
  );
}

function People({ entrance }: Seen) {
  const t = useT();
  const { people, doc } = entrance;
  if (people === null) return <Loading label={t('groupHome.opening')} lines={5} />;
  const positions = doc === null ? [] : positionsOf(doc, t.lang);
  const lead = people.people.filter((p) => p.leads);
  const others = people.people.filter((p) => !p.leads);
  const numbers = people.counts.length > 0;
  /* Many people of few positions: one heading for each, instead of the same word behind every name. */
  const words = [...new Set(others.flatMap((p) => (p.word === null ? [] : [p.word])))];
  const byWord = words.length > 0 && words.length * 3 <= others.length;
  const list = (some: typeof lead, withWord = true) => (
    <ul className="gs-people">
      {some.map((p) => <li key={p.key}><b>{p.name}</b>{withWord && p.word !== null && <span>{p.word}</span>}{p.me && <span>{t('groupHome.people.you')}</span>}{p.shown?.map((s) => <span key={s.label} data-person-shown="">{s.label}: {saidDay(s.value, t.locale)}</span>)}</li>)}
    </ul>
  );
  return (
    <div className="gs-one">
      {lead.length > 0 && <Part title={t('groupHome.people.lead')}>{list(lead)}</Part>}
      {byWord && words.map((word) => <Part key={word} title={word}>{list(others.filter((p) => p.word === word), false)}</Part>)}
      {others.some((p) => !byWord || p.word === null) && (
        <Part title={t(numbers && people.agreed !== true ? 'groupHome.people.self' : lead.length > 0 || byWord ? 'groupHome.people.others' : 'groupHome.people.title')}>{list(byWord ? others.filter((p) => p.word === null) : others)}</Part>
      )}
      {numbers && <Part title={t('groupHome.people.numbers')}><Numbers people={people} /><p className="gs-hint" data-group-numbers-only={people.agreed === true ? 'agreed' : ''}>{t(people.agreed !== true ? 'groupHome.people.numbersOnly' : people.leadersNamed === true ? 'groupHome.people.numbersAgreed' : 'groupHome.people.numbersAllowed')}</p></Part>}
      {people.unnamed > 0 && <p className="gs-hint">{t(people.agreed === true ? 'groupHome.people.notAgreed' : 'groupHome.people.unnamed', { count: people.unnamed })}</p>}
      {positions.length > 0 && !numbers && people.people.every((p) => p.word === null) && <p className="gs-hint">{t('groupHome.people.positions', { list: positions.map((p) => p.word).join(', ') })}</p>}
    </div>
  );
}

