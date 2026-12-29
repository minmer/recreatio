/**
 * 2026-12-29 — A DOCUMENT PAGE, READ (DECISIONS.md R3, R4): the head with what comes next, then its things one below the other in reading order.
 *
 * Fetched only by pages that are documents, and it fetches the rest only when a page has it: no editor, no catalogue of kinds. The frame round
 * it (seat, person, subject, logic, footer) is the one of every page (`PublicPage.tsx`).
 */

import { useEffect, useMemo, type MouseEvent, type ReactNode } from 'react';

import { hueOf } from '../../calendar/hue';
import { useNow } from '../../core/useNow';
import { useT } from '../../core/i18n';
import { pagePath } from '../../routes';
import { Field, Post, Posts } from '../../ui/trail/Trail';
import { BLOCKED_KIND } from '../../reports/reportPath';
import { langOfLayout } from '../layout';
import type { DraftPart, PageContent } from '../page';
import { InLang } from '../pageLang';
import { usePageLogic } from '../pageLogic';
import { PageHead } from '../PageStyleView';
import type { PageStyle } from '../pageStyle';
import { anchorInAddress, anchorOf } from '../anchor';
import { typedContent } from './docContent';
import { docOrder, rowsOfDoc } from './docModel';
import { expectedPosts, headPosts, ownEvent, shownToVisitors, type HeadPost } from './docHead';
import { DocThing, titleOf } from './DocThing';
import { farOf, whenWords } from './docWords';
import { useReader, useSeen, type SeenMap } from './useSeen';
import './doc.css';

const calm = (): ScrollBehavior => (window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth');

/** Go to a thing of this page. The address stays: `#…` would be another page. */
function goTo(id: string): void {
  const target = document.getElementById(`part-${id}`);
  if (target === null) return;
  target.scrollIntoView({ behavior: calm(), block: 'start' });
  target.focus({ preventScroll: true });
}

/* -- The head ------------------------------------------------------------------------------------------ */

export interface DocHeadProps {
  readonly page: Pick<PageContent, 'id' | 'path' | 'title' | 'lead' | 'responsible'>;
  /** The address the page really lies at (an alias shows another one). */
  readonly path: string;
  readonly parts: readonly DraftPart[];
  readonly style?: PageStyle;
  /** In the editor: the name and the line are fields. */
  readonly title?: ReactNode;
  readonly lede?: ReactNode;
}

export function DocHead({ page, path, parts, style, title, lede }: DocHeadProps) {
  const t = useT();
  const now = useNow();
  const { map } = useSeen(parts, useReader());
  const own = ownEvent(parts, path, map, page.title);
  const posts = headPosts(parts, path, map, now, page.title);
  const area = own?.face.areaId ?? page.responsible?.areaId ?? null;
  const at = own?.face.item?.startsAt == null ? null : new Date(own.face.item.startsAt);
  const face = own?.face ?? null;

  const facts = face === null ? null : (
    <span className="pd-facts" data-own-event="">
      {face.cancelled && <strong>{t('pageDoc.cancelled')}</strong>}
      {!face.cancelled && face.ended && <strong>{t('pageDoc.over')}</strong>}
      {at !== null && <span>{whenWords(at, face.item!.endsAt === null ? null : new Date(face.item!.endsAt), face.item!.allDay, now, t.lang)}{!face.cancelled && !face.ended && farOf(at, now, t.lang) !== null && <small> {farOf(at, now, t.lang)}</small>}</span>}
      {face.place !== null && <span>{face.place}</span>}
      {face.after !== null && <a href={pagePath(face.after)}>{t('pageDoc.after')}</a>}
    </span>
  );
  /* The room of the signposts is there from the start, so nothing jumps when they arrive. */
  const contact = posts.filter((p) => p.kind === 'contact');
  const next = posts.filter((p) => p.kind !== 'contact');
  const wait = Math.max(0, expectedPosts(parts, map) - next.length);
  const sign = (p: HeadPost) => <HeadSign key={`${p.kind}${p.partId}`} post={p} parts={parts} map={map} now={now} />;
  const side = posts.length + wait === 0 ? null : <Posts>{next.map(sign)}{Array.from({ length: wait }, (_, i) => <span key={i} className="pd-wait" />)}{contact.map(sign)}</Posts>;

  /* A page with a design of its own keeps its head and its colours; what comes next stands under it. */
  if (style !== undefined) {
    return <><PageHead title={page.title} lead={page.lead} style={style} />{facts !== null && <div className="pd-under">{facts}</div>}{side !== null && <div className="pd-under">{side}</div>}</>;
  }
  const line = lede ?? page.lead;
  return (
    <div className="pd-head">
      <Field seed={page.id ?? page.path} hue={area === null ? undefined : hueOf(area)} title={title ?? page.title ?? page.path}
        lede={line === null && facts === null ? undefined : <>{line}{facts}</>}>
        {side}
      </Field>
    </div>
  );
}

function HeadSign({ post, parts, map, now }: { post: HeadPost; parts: readonly DraftPart[]; map: SeenMap; now: Date }) {
  const t = useT();
  const part = parts.find((p) => p.id === post.partId)!;
  switch (post.kind) {
    case 'join': return <Post plain main title={t('pageDoc.form.join')} sub={titleOf(part, t, map.get(part.id)) || undefined} onClick={() => goTo(part.id)} />;
    case 'mass': return <Post hue={post.next.areaId === null ? undefined : hueOf(post.next.areaId)} title={post.next.title === '' ? t('masses.service.mass') : post.next.title} sub={[whenWords(post.next.at, null, false, now, t.lang), post.next.place ?? ''].filter((s) => s !== '').join(', ')}
      far={farOf(post.next.at, now, t.lang) ?? t('pageDoc.now')} onClick={() => goTo(part.id)} />;
    case 'date': return <Post hue={post.next.areaId === null ? undefined : hueOf(post.next.areaId)} title={post.next.title}
      sub={[whenWords(post.next.at, null, post.next.allDay, now, t.lang), post.next.place ?? ''].filter((s) => s !== '').join(', ')}
      far={farOf(post.next.at, now, t.lang) ?? (post.next.at.getTime() <= now.getTime() ? t('pageDoc.now') : undefined)}
      {...(post.next.href === null ? { onClick: () => goTo(part.id) } : { href: pagePath(post.next.href) })} />;
    case 'hours': return <Post plain title={post.title || t('pageDoc.hours.title')} sub={t('pageDoc.hours.todayAt', { hours: post.value })} far={post.open ? t('pageDoc.hours.open') : undefined} onClick={() => goTo(part.id)} />;
    case 'contact': return <Post plain title={titleOf(part, t)} sub={post.value} onClick={() => goTo(part.id)} />;
  }
}

/* -- The things ------------------------------------------------------------------------------------------ */

/** "#zapisy" in a text or a button jumps to the thing of that name, as on every page (0063). */
function jumpWithin(event: MouseEvent<HTMLElement>): void {
  const href = (event.target as HTMLElement).closest('a')?.getAttribute('href') ?? '';
  if (!href.startsWith('#') || href.startsWith('#/')) return;
  event.preventDefault();
  const name = decodeURIComponent(href.slice(1)).toLowerCase();
  const target = event.currentTarget.querySelector<HTMLElement>(`[data-anchor="${CSS.escape(name)}"]`);
  if (target !== null) goTo(target.id.slice('part-'.length));
}

export function DocParts({ parts, path, name }: { readonly parts: readonly DraftPart[]; readonly path: string; readonly name: string | null }) {
  const t = useT();
  const { map, again } = useSeen(parts, useReader());
  const outcome = usePageLogic()?.outcome;
  const own = ownEvent(parts, path, map, name);
  const ordered = useMemo(() => docOrder(parts), [parts]);

  const shown = ordered.filter((part) => {
    if (outcome?.hidden.has(part.id) === true) return outcome.messages.has(part.id);
    if (part.kind === BLOCKED_KIND) return true;
    if (typedContent(part) === false) return false;
    if (part.id === own?.partId) return own.face.imageId !== null;
    /* A program that is over: the head of the page of that event says so. */
    return shownToVisitors(part, map.get(part.id));
  });

  /* From a widget (`?part=…`) or with an anchor, also in the link after a form was sent: go there once it stands. */
  useEffect(() => {
    const anchor = anchorInAddress(window.location.hash);
    const wanted = /[?&]part=([0-9a-f-]{36})/i.exec(window.location.hash)?.[1]
      ?? (anchor === '' ? undefined : parts.find((p) => p.id.toLowerCase() === anchor || anchorOf(p.config.title ?? '') === anchor)?.id);
    if (wanted === undefined) return undefined;
    const timer = window.setTimeout(() => goTo(wanted), 500);
    return () => window.clearTimeout(timer);
  }, [parts.length]); // eslint-disable-line react-hooks/exhaustive-deps

  if (shown.length === 0) return <p className="pd-nothing">{t('pageDoc.nothing')}</p>;
  return (
    <div className="pd" onClick={jumpWithin} data-doc="">
      {rowsOfDoc(shown).map((row) => {
        const things = row.parts.map((part) => (
          <InLang key={part.id} lang={langOfLayout(part.layout)}>
            <section id={`part-${part.id}`} data-anchor={anchorOf(part.config.title ?? '')} data-kind={part.kind} className="pd-thing" tabIndex={-1}>
              {outcome?.hidden.has(part.id) === true ? <p className="wk-card-muted">{outcome.messages.get(part.id)}</p>
                : part.kind === BLOCKED_KIND ? <p className="wk-blocked">{t('reports.blockedPart')}</p>
                  : <DocThing part={part} seen={map.get(part.id)} onRetry={again} own={own !== null && (part.id === own.partId || sameDate(map.get(part.id), own.face.item?.id))} />}
            </section>
          </InLang>
        ));
        return row.shape === 'one' ? things : <div key={`row-${row.parts[0].id}`} className={`pd-row is-${row.shape}`}>{things}</div>;
      })}
    </div>
  );
}

const sameDate = (seen: { program?: { itemId: string } } | undefined, itemId: string | undefined): boolean =>
  itemId !== undefined && seen?.program?.itemId === itemId;
