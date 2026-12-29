/**
 * 2026-12-29 — ONE THING OF A DOCUMENT, drawn as this thing is best read: Masses as a week, what is ahead as a path with stops, a group as a
 * signpost, a form in a readable width, contact and hours compactly. A kind without a drawing here comes from the catalogue (`DocOther.tsx`,
 * fetched only then).
 */

import { useState, type ReactNode } from 'react';

import type { CalEvent } from '../../calendar/calendarModel';
import { hueOf, hueOfCalendar } from '../../calendar/hue';
import { addDays, startOfDay } from '../../core/dayMath';
import { fmtDate, useT, type T } from '../../core/i18n';
import { weekdaysIn } from '../../core/weekday';
import { eventImageUrl } from '../../events/events';
import { useNow } from '../../core/useNow';
import { pagePath } from '../../routes';
import { FadeImg } from '../../ui/fadeImage';
import { Icon } from '../../ui/icons';
import { later } from '../../ui/later';
import { Loading } from '../../ui/Loading';
import { REFERENCES, inline, RichLine } from '../../ui/richText';
import { Post, Posts, Stop, Way } from '../../ui/trail/Trail';
import { NotReached } from '../NotReached';
import type { DraftPart } from '../page';
import { text } from '../part';
import { imageUrl } from '../slides/slideLook';
import { bodyLines, filesOf, hoursOf, linksOf, piecesOf, shotsOf } from './docContent';
import { eventsType, massKey, nameOf, type Face, type Seen } from './docLive';
import { ownName, usualPlace } from './docMass';
import { clock, dayWords, farOf, openNow, upper, whenWords } from './docWords';

const LibraryLines = later(() => import('../../library/LibraryLines').then((m) => m.LibraryLines));
const FormCard = later(() => import('../../forms/FormCard').then((m) => m.FormCard));
const MassCard = later(() => import('../../masses/MassCard').then((m) => m.MassCard));
const WritingCard = later(() => import('../../scriptorium/WritingCard').then((m) => m.WritingCard));
const DocShots = later(() => import('./DocShots').then((m) => m.DocShots));
const DocOther = later(() => import('./DocOther').then((m) => m.DocOther));

export interface ThingProps {
  readonly part: DraftPart;
  /** The answer of a live part; `undefined`: still being asked. */
  readonly seen?: Seen;
  readonly onRetry: () => void;
  /** This page is the page of the event the part shows: its head already says everything but the picture. */
  readonly own?: boolean;
  /** In the editor: what is over or empty stays, so that it can be put right. */
  readonly author?: boolean;
}

const Title = ({ children }: { children: ReactNode }) => (children === '' ? null : <h2 className="pd-title">{children}</h2>);

/** The heading a thing has, or the one its content gives it. */
export function titleOf(part: DraftPart, t: T, seen?: Seen): string {
  const said = text(part.config, 'title');
  if (said !== '') return said;
  switch (part.kind) {
    case 'masses': return t('pageDoc.masses.title');
    case 'calendar': return t('pageDoc.ahead.title');
    case 'events': return t(`pageDoc.kinds.${eventsType(part.config)}`);
    case 'program': return seen?.program === undefined ? t('pageDoc.program.title') : seen.program.title;
    case 'contact': return t('pageDoc.contact.title');
    case 'hours': return t('pageDoc.hours.title');
    default: return '';
  }
}

export function DocThing(props: ThingProps) {
  const { part } = props;
  const t = useT();
  const raw = part.config;
  const title = titleOf(part, t, props.seen);

  switch (part.kind) {
    case 'text': return <><Title>{title}</Title><Body part={part} /></>;
    case 'notice': return <p className="pd-notice"><Icon name="bell" /><span>{inline(bodyLines(raw).join(' '))}</span></p>;
    case 'links': return (
      <><Title>{title}</Title>
        <Posts>{linksOf(raw).map((l, i) => <Link key={i} href={l.href} away={l.away}>{l.label}</Link>)}</Posts></>
    );
    case 'contact': return <><Title>{title}</Title><Contact part={part} /></>;
    case 'hours': return <><Title>{title}</Title><Hours part={part} /></>;
    case 'image': return text(raw, 'video') !== '' ? <DocOther part={part} /> : <Picture part={part} />;
    case 'gallery': return <><Title>{title}</Title>{text(raw, 'intro') !== '' && <p className="wk-card-text">{text(raw, 'intro')}</p>}<DocShots shots={shotsOf(raw)} /></>;
    case 'files': return <><Title>{title}</Title><Files part={part} /></>;
    case 'writing': return <div className="pd-prose"><WritingCard library={text(raw, 'scriptorium') || text(raw, 'library')} entryId={text(raw, 'entry')} size={FULL} prefix={`w${part.id.slice(0, 8)}-`} /></div>;
    case 'masses': case 'calendar': case 'program': case 'events': case 'event': case 'form':
      return <Live {...props} title={title} />;
    default: return <DocOther part={part} />;
  }
}

const FULL = { colSpan: 6, rowSpan: 5, width: 'full', height: 'tall' } as const;

/* -- Typed ------------------------------------------------------------------------------------------- */

export function Body({ part }: { part: DraftPart }) {
  const body = bodyLines(part.config);
  if (body.some((l) => REFERENCES.test(l))) {
    return <div className="pd-prose"><LibraryLines library={text(part.config, 'library')} lines={body} prefix={`t${part.id.slice(0, 8)}-`} /></div>;
  }
  return (
    <div className="pd-prose">
      {piecesOf(body).map((p, i) => {
        if (p.t === 'line') return <RichLine key={i} line={p.line} />;
        const items = p.items.map((one, k) => <li key={k}>{inline(one)}</li>);
        return p.ordered ? <ol key={i}>{items}</ol> : <ul key={i}>{items}</ul>;
      })}
    </div>
  );
}

function Link({ href, away, children }: { href: string; away: boolean; children: ReactNode }) {
  const t = useT();
  if (!away) return <Post href={href} plain title={children} />;
  return <Post href={href} plain outside title={<>{children} <span aria-hidden="true">↗</span><span className="ui-sr">{t('pageDoc.newWindow')}</span></>} />;
}

function Contact({ part }: { part: DraftPart }) {
  const t = useT();
  const address = text(part.config, 'address');
  const phone = text(part.config, 'phone');
  const email = text(part.config, 'email');
  return (
    <ul className="pd-contact">
      {address !== '' && (
        <li><a href={`https://www.openstreetmap.org/search?query=${encodeURIComponent(address)}`} target="_blank" rel="noopener noreferrer">
          <Icon name="map" /><span><span>{address}</span><small>{t('pageDoc.contact.map')} <span aria-hidden="true">↗</span></small></span>
        </a></li>
      )}
      {phone !== '' && <li><a href={`tel:${phone.replace(/[^\d+]/g, '')}`}><Icon name="phone" /><span>{phone}</span></a></li>}
      {email !== '' && <li><a href={`mailto:${email}`}><Icon name="mail" /><span>{email}</span></a></li>}
    </ul>
  );
}

function Hours({ part }: { part: DraftPart }) {
  const t = useT();
  const now = useNow();
  return (
    <dl className="pd-hours">
      {hoursOf(part.config).map((row, i) => {
        const today = weekdaysIn(row.label).has(now.getDay());
        const open = today && row.value !== null ? openNow(row.value, now) : null;
        return row.value === null
          ? <div key={i} className="is-note"><dt>{row.label}</dt></div>
          : (
            <div key={i} className={today ? 'is-today' : undefined}>
              <dt>{row.label}{today && <small>{t(open === true ? 'pageDoc.hours.open' : 'pageDoc.hours.today')}</small>}</dt>
              <dd>{row.value}</dd>
            </div>
          );
      })}
    </dl>
  );
}

function Picture({ part }: { part: DraftPart }) {
  const raw = part.config;
  const link = text(raw, 'link');
  const caption = text(raw, 'caption');
  const at = text(raw, 'at');
  const img = <img src={imageUrl(text(raw, 'url'))} alt={text(raw, 'alt')} loading="lazy" decoding="async" style={at === '' ? undefined : { objectPosition: at }} />;
  return (
    <figure className="pd-picture">
      {link === '' ? img : <a href={link} {...(/^https?:/i.test(link) ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>{img}</a>}
      {caption !== '' && <figcaption>{caption}</figcaption>}
    </figure>
  );
}

function Files({ part }: { part: DraftPart }) {
  const t = useT();
  return (
    <ul className="pd-files">
      {filesOf(part.config).map((f, i) => (
        <li key={i}>
          <a href={imageUrl(f.url)} target="_blank" rel="noopener noreferrer" download>
            <Icon name="file" />
            <span><strong>{f.label || t('pageDoc.file')}</strong>{f.note !== '' && <small>{f.note}</small>}</span>
            {f.size !== '' && <small>{f.size}</small>}
          </a>
        </li>
      ))}
    </ul>
  );
}

/* -- Live -------------------------------------------------------------------------------------------- */

function Live({ part, seen, onRetry, own = false, author = false, title }: ThingProps & { title: string }) {
  const t = useT();
  if (seen === undefined) return own ? null : <><Title>{title}</Title><Loading lines={part.kind === 'masses' ? 4 : 3} /></>;
  if (seen.state === 'unreachable') return <><Title>{title}</Title><NotReached onRetry={onRetry} /></>;
  if (author && (seen.state === 'gone' || seen.state === 'unset' || seen.state === 'empty')) {
    return <><Title>{title}</Title><p className="wk-card-muted">{t(`pageDoc.none.${seen.state}`)}</p></>;
  }
  switch (part.kind) {
    case 'masses': return <><Title>{title}</Title><Week seen={seen} days={Number(text(part.config, 'days')) || 7} part={part} /></>;
    case 'calendar': return <><Title>{title}</Title><Dates seen={seen} calendars={text(part.config, 'calendars').split(',').length} /></>;
    case 'program': return <Program part={part} seen={seen} title={title} own={own} />;
    case 'events': return <Faces part={part} seen={seen} title={title} />;
    case 'event': return <One part={part} seen={seen} own={own} />;
    case 'form':
      if (seen.state === 'closed') return <p className="pd-closed">{t('pageDoc.form.closed')}</p>;
      return (
        <div className="pd-form" id={`form-${part.id}`}>
          <Title>{text(part.config, 'title') || t('pageDoc.form.title')}</Title>
          <FormCard partId={part.moduleId ?? part.id} title="" portalUnder={text(part.config, 'portalUnder')} />
        </div>
      );
    default: return null;
  }
}

/** The Masses as a week: days side by side, each with its times. On a phone the days lie one below the other. */
function Week({ seen, days, part }: { seen: Seen; days: number; part: DraftPart }) {
  const masses = seen.masses ?? [];
  const t = useT();
  const now = useNow();
  const [all, setAll] = useState(false);
  const from = startOfDay(now);
  const list = Array.from({ length: Math.min(7, Math.max(1, days)) }, (_, i) => addDays(from, i));
  const on = (d: Date) => masses.filter((m) => new Date(m.startsAt).toDateString() === d.toDateString());
  const places = new Set(masses.map((m) => m.calendarId)).size > 1;
  const usual = usualPlace(masses.map((m) => seen.spots?.get(massKey(m)) ?? NO_SPOT));
  const wordy = days > 7 || masses.some((m) => m.intentions.length > 0);

  return (
    <>
      <ol className="pd-week">
        {list.map((d) => {
          const here = on(d);
          return (
            <li key={d.getTime()} className={d.getDay() === 0 ? 'is-sunday' : undefined} aria-current={d.getTime() === from.getTime() ? 'date' : undefined}>
              <h3><b>{d.getDate()}</b><span>{fmtDate(d, { weekday: 'long' }, t.lang)}</span></h3>
              {here.length === 0
                ? <p className="pd-week-none">{t('pageDoc.masses.none')}</p>
                : (
                  <ul>
                    {here.map((m) => {
                      const off = m.status === 'cancelled';
                      const past = new Date(m.endsAt).getTime() <= now.getTime();
                      const kind = m.kind === 'mass' ? null : t(`masses.service.${m.kind}`);
                      const name = ownName(nameOf(m, seen.spots), m.calendarTitle);
                      const spot = seen.spots?.get(massKey(m))?.place ?? '';
                      const place = spot !== '' ? (spot === usual ? '' : spot) : places ? m.calendarTitle : '';
                      const words = [off ? t('pageDoc.cancelled') : '', off ? m.reason ?? '' : '', kind ?? '', name, place].filter((s, k, l) => s !== '' && l.indexOf(s) === k);
                      return (
                        <li key={`${m.itemId}${m.occurrenceAt}`} className={[off ? 'is-off' : '', past ? 'is-past' : '', kind !== null ? 'is-other' : ''].filter(Boolean).join(' ') || undefined}>
                          <time dateTime={m.startsAt}>{clock(new Date(m.startsAt), t.lang)}</time>
                          {words.length > 0 && <span>{words.join(', ')}</span>}
                        </li>
                      );
                    })}
                  </ul>
                )}
            </li>
          );
        })}
      </ol>
      {wordy && !all && <button type="button" className="wk-btn wk-btn-quiet pd-more" onClick={() => setAll(true)}>{t('pageDoc.masses.intentions')}</button>}
      {all && <div className="pd-raw"><MassCard title="" calendar={text(part.config, 'calendar')} days={null} size={FULL} /></div>}
    </>
  );
}

const NO_SPOT = { name: '', place: '' };

const STOPS = 5;

/** What is ahead, as a path with stops. */
function Dates({ seen, calendars }: { seen: Seen; calendars: number }) {
  const t = useT();
  const now = useNow();
  const [all, setAll] = useState(false);
  /* What comes every week stands once, with its next day and the one after. */
  const series = new Map<string, CalEvent[]>();
  for (const e of seen.dates ?? []) { const id = e.program?.itemId ?? e.key; series.set(id, [...(series.get(id) ?? []), e]); }
  const dates = [...series.values()].map((s) => s[0]);
  const next = (e: CalEvent) => series.get(e.program?.itemId ?? e.key)?.slice(1).find((x) => !x.cancelled);
  const shown = all ? dates : dates.slice(0, STOPS);
  return (
    <>
      <Way hue={dates[0]?.calendarId === undefined ? undefined : hueOfCalendar(dates[0].calendarId, dates[0].areaId)}>
        {shown.map((e) => {
          const more = seen.details?.get(e.key);
          return (
            <Stop key={e.key} title={e.title} hue={calendars > 1 && e.calendarId !== undefined ? hueOfCalendar(e.calendarId, e.areaId) : undefined}
              state={e.cancelled ? 'gone' : e.start.getTime() <= now.getTime() ? 'here' : undefined}
              href={e.link?.url !== undefined && e.link.url.startsWith('#/') ? e.link.url : undefined}
              sub={<>{e.cancelled && <strong>{t('pageDoc.cancelled')} · </strong>}{whenWords(e.start, e.end, e.allDay, now, t.lang)}{(more?.location ?? '') !== '' && <> · {more!.location}</>}{next(e) !== undefined && <> · {t('pageDoc.ahead.then', { day: dayWords(next(e)!.start, now, t.lang, true) })}</>}</>} />
          );
        })}
      </Way>
      {dates.length > shown.length && <button type="button" className="wk-btn wk-btn-quiet pd-more" onClick={() => setAll(true)}>{t('pageDoc.ahead.more', { count: dates.length - shown.length })}</button>}
    </>
  );
}

/** One date with its parts. On the page of the event itself its day and place stand in the head already. */
function Program({ part, seen, title, own }: { part: DraftPart; seen: Seen; title: string; own: boolean }) {
  const t = useT();
  const now = useNow();
  const node = seen.program;
  if (node === undefined) return null;
  const hide = new Set(text(part.config, 'hide').split(','));
  const hue = own || seen.next?.areaId == null ? undefined : hueOf(seen.next.areaId);
  const parts = node.children.flatMap((c) => [c, ...c.children]);
  const days = [...new Set(parts.map((p) => p.start.toDateString()))].map((d) => parts.filter((p) => p.start.toDateString() === d));
  const heading = own && text(part.config, 'title') === '' ? t('pageDoc.program.title') : title;
  return (
    <>
      <Title>{heading}</Title>
      {(!own || node.cancelled) && !hide.has('whole') && (
        <p className="pd-when">{node.cancelled && <strong>{t('pageDoc.cancelled')} · </strong>}{whenWords(node.start, node.end, node.allDay, now, t.lang)}{node.location !== null && ` · ${node.location}`}</p>
      )}
      {!hide.has('notes') && node.notes !== null && <div className="pd-prose">{node.notes.split('\n').map((l, i) => <RichLine key={i} line={l} />)}</div>}
      {parts.length > 0 && (
        <div className="pd-days">{days.map((list) => (
          <div key={list[0].itemId}>
            {days.length > 1 && <h3>{upper(dayWords(list[0].start, list[0].start, t.lang), t.lang)}</h3>}
            <Way hue={hue}>{list.map((p) => (
              <Stop key={p.itemId} at={p.allDay ? undefined : clock(p.start, t.lang)} title={p.title}
                state={p.cancelled ? 'gone' : p.end.getTime() <= now.getTime() ? 'past' : p.start.getTime() <= now.getTime() ? 'here' : undefined}
                sub={<>
                  {[p.cancelled ? t('pageDoc.cancelled') : '', hide.has('places') ? '' : p.location ?? ''].filter((s) => s !== '').join(' · ')}
                  {!hide.has('pointNotes') && p.notes !== null && <span className="pd-stop-note">{p.notes}</span>}
                </>} />
            ))}</Way>
          </div>
        ))}</div>
      )}
    </>
  );
}

const faceWhen = (face: Face, now: Date, lang: Parameters<typeof whenWords>[4]): string =>
  (face.item?.startsAt == null ? '' : whenWords(new Date(face.item.startsAt), face.item.endsAt === null ? null : new Date(face.item.endsAt), face.item.allDay, now, lang));

/** Events along the path; groups, courses, schools as signposts. */
function Faces({ part, seen, title }: { part: DraftPart; seen: Seen; title: string }) {
  const t = useT();
  const now = useNow();
  const [all, setAll] = useState(false);
  const faces = seen.faces ?? [];
  const path = eventsType(part.config) === 'event';
  const shown = all ? faces : faces.slice(0, path ? STOPS : 12);
  const rest = faces.length > shown.length && (
    <button type="button" className="wk-btn wk-btn-quiet pd-more" onClick={() => setAll(true)}>{t('pageDoc.ahead.more', { count: faces.length - shown.length })}</button>
  );
  if (!path) {
    return (
      <><Title>{title}</Title>
        <div className="pd-signs"><Posts>{shown.map((f) => (
          <Post key={f.areaId} hue={hueOf(f.areaId)} href={f.path === null ? undefined : pagePath(f.path)} title={f.title} sub={f.lead ?? f.category ?? undefined} far={f.open ? t('pageDoc.form.open') : undefined} />
        ))}</Posts></div>{rest}</>
    );
  }
  return (
    <><Title>{title}</Title>
      <Way>
        {shown.map((f) => (
          <Stop key={f.areaId} hue={hueOf(f.areaId)} title={f.title} href={f.path === null ? undefined : pagePath(f.ended && f.after !== null ? f.after : f.path)}
            state={f.cancelled ? 'gone' : f.ended ? 'past' : undefined}
            sub={<>{f.cancelled && <strong>{t('pageDoc.cancelled')} · </strong>}{[faceWhen(f, now, t.lang), f.place ?? ''].filter((s) => s !== '').join(' · ')}</>}
            end={f.open && !f.cancelled && !f.ended && f.path !== null ? <a className="wk-btn wk-btn-quiet wk-btn-small pd-join" href={pagePath(f.path)}>{t('pageDoc.form.join')}<span className="ui-sr"> {f.title}</span></a> : undefined} />
        ))}
      </Way>{rest}</>
  );
}

/** One event or group: a signpost with its picture. On its own page only the picture is left to show. */
function One({ part, seen, own }: { part: DraftPart; seen: Seen; own: boolean }) {
  const t = useT();
  const now = useNow();
  const face = seen.faces?.[0];
  if (face === undefined) return null;
  const image = face.imageId === null ? null : <FadeImg src={eventImageUrl(face.imageId)} alt="" loading="lazy" decoding="async" />;
  if (own) return image === null ? null : <figure className="pd-picture">{image}</figure>;
  const at = face.item?.startsAt == null ? null : new Date(face.item.startsAt);
  return (
    <>
      <Title>{text(part.config, 'title')}</Title>
      <div className="pd-one">
        {image !== null && <figure className="pd-picture">{image}</figure>}
        <div>
          <Post main hue={hueOf(face.areaId)} href={face.path === null ? undefined : pagePath(face.path)} title={face.title}
            sub={[face.cancelled ? t('pageDoc.cancelled') : face.ended ? t('pageDoc.over') : '', faceWhen(face, now, t.lang), face.place ?? ''].filter((s) => s !== '').join(' · ')}
            far={at === null || face.cancelled || face.ended ? undefined : farOf(at, now, t.lang) ?? undefined} />
          {face.lead !== null && <p className="wk-card-text pd-one-lead">{face.lead}</p>}
        </div>
      </div>
    </>
  );
}
