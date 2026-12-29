/**
 * 2026-12-29 — WRITING A DOCUMENT PAGE (DECISIONS.md R3): the editor shows the page itself. A press on a thing opens it where it stands, a "+"
 * between two things offers ten things, every change is saved by itself, and what was removed comes back with one press.
 *
 * Holds no copy of the page: the parts, the name and the line belong to `PageEditor.tsx`; this file changes them and sends them.
 */

import { useEffect, useRef, useState, type KeyboardEvent, type MutableRefObject } from 'react';

import type { PageResponsible } from '../../areas/controllers';
import { useT } from '../../core/i18n';
import type { Who } from '../../core/session';
import { BLOCKED_KIND } from '../../reports/reportPath';
import { toast } from '../../ui/dialogs';
import { Icon } from '../../ui/icons';
import { later } from '../../ui/later';
import { Modal } from '../../ui/Modal';
import { langOfLayout, withLang } from '../layout';
import { savePage, type DraftPart } from '../page';
import { PageChanged } from '../partsSaver';
import { InLang } from '../pageLang';
import { partSize, text } from '../part';
import type { PageStyle } from '../pageStyle';
import { DocAdd, type AddContext, type Added } from './DocAdd';
import { ownEvent } from './docHead';
import { DOC_LIMIT, docOrder, insertAt, moveBy, stack, thingOf, withConfig, without, type Thing } from './docModel';
import { DocNote } from './DocNote';
import { noteOf, type Fix } from './docNotes';
import { nameOfForm } from './docWhy';
import { DocThing, titleOf } from './DocThing';
import { DocWrite, writes } from './DocWrite';
import { Grow } from './Grow';
import { DocHead } from './PageDoc';
import { useAutoSave } from './useAutoSave';
import { useReader, useSeen } from './useSeen';
import './docEdit.css';

const PartSettings = later(() => import('../PageBuilder').then((m) => m.PartSettings));
const DocOther = later(() => import('./DocOther').then((m) => m.DocOther));
const DocStart = later(() => import('./DocStart').then((m) => m.DocStart));

/** What the page round the editor may ask of it. */
export interface DocHandle {
  /** Send what is still open; `false` when it could not be saved. */
  readonly flush: () => Promise<boolean>;
  /** Give it up. */
  readonly drop: () => void;
  /** Send the page as it stands here. */
  readonly sendAll: () => Promise<boolean>;
}

export function DocEditor({ path, pageId, who, title, lead, style, parts, responsible, handle, send, stopped, onText, onParts, onSavedParts, onOpenModule, onStarted }: {
  readonly path: string;
  readonly pageId?: string;
  readonly who: Who;
  readonly title: string;
  readonly lead: string;
  readonly style?: PageStyle;
  readonly parts: readonly DraftPart[];
  readonly responsible: PageResponsible | null | undefined;
  /** Filled here. */
  readonly handle: MutableRefObject<DocHandle | null>;
  /** The parts to the service (`partsSaver.ts`). */
  readonly send: (parts: readonly DraftPart[]) => Promise<void>;
  /** Somebody else changed the page: nothing goes out until the one who writes has decided. */
  readonly stopped: boolean;
  readonly onText: (title: string, lead: string) => void;
  readonly onParts: (parts: readonly DraftPart[]) => void;
  /** These parts now lie at the service. */
  readonly onSavedParts: (parts: readonly DraftPart[]) => void;
  readonly onOpenModule: (moduleId: string) => void;
  /** A starting point wrote the page: read it again. */
  readonly onStarted: () => void;
}) {
  const t = useT();
  const ordered = docOrder(parts);
  /* The page as it is now, for what ends later than the press that began it: an upload must not bring back the page of a minute ago. */
  const now = useRef<readonly DraftPart[]>(ordered);
  now.current = ordered;
  const { map, again } = useSeen(ordered, useReader());
  const own = ownEvent(ordered, path, map, title);
  const [open, setOpen] = useState<string | null>(null);
  const [adding, setAdding] = useState<{ readonly at: number; readonly only?: Thing; readonly instead?: string } | null>(null);
  const [more, setMore] = useState<string | null>(null);
  const past = useRef<(readonly DraftPart[])[]>([]);
  const [undos, setUndos] = useState(0);
  const board = useRef<HTMLDivElement | null>(null);

  const body = useAutoSave<readonly DraftPart[]>(async (value) => { await send(value); onSavedParts(value); }, t('pageDocEdit.failed'));
  const head = useAutoSave<{ title: string; lead: string }>(async (v) => {
    if (stopped) throw new PageChanged(t('pages.editor.clash.title'), 'changed');
    await savePage(path, { title: v.title.trim(), lead: v.lead.trim() === '' ? null : v.lead.trim() });
  }, t('pageDocEdit.failed'));

  useEffect(() => {
    const flush = async () => { const [a, b] = [await body.flush(), await head.flush()]; return a && b; };
    const mine: DocHandle = { flush, drop: () => { body.drop(); head.drop(); }, sendAll: () => { body.push(now.current); return flush(); } };
    handle.current = mine;
    return () => { if (handle.current === mine) handle.current = null; };
  }, [handle, body.flush, body.push, body.drop, head.flush, head.drop]);

  const focusOn = (id: string) => window.requestAnimationFrame(() => board.current?.querySelector<HTMLElement>(`[data-open="${id}"]`)?.focus());

  /** A finished change: kept for undo, saved at once. */
  const change = (next: readonly DraftPart[]) => {
    past.current = [...past.current.slice(-19), now.current];
    setUndos(past.current.length);
    now.current = next;
    onParts(next);
    body.push(next, true);
  };
  const undo = () => {
    const had = past.current.pop();
    setUndos(past.current.length);
    if (had === undefined) return;
    setOpen(null);
    now.current = had;
    onParts(had);
    body.push(had, true);
  };
  /* Undo from a message must work with the page as it is then. */
  const undoNow = useRef(undo);
  undoNow.current = undo;

  /** While writing: one step of undo for each time a thing is opened. */
  const wrote = useRef(false);
  const write = (id: string, patch: Record<string, string>) => {
    if (!wrote.current) { past.current = [...past.current.slice(-19), now.current]; setUndos(past.current.length); wrote.current = true; }
    const next = stack(withConfig(now.current, id, patch));
    now.current = next;
    onParts(next);
    body.push(next);
  };
  const openThing = (id: string) => { wrote.current = false; setOpen(id); };
  const done = () => { const id = open; setOpen(null); void body.flush().then(() => again()); if (id !== null) focusOn(id); };

  const remove = (id: string) => {
    const at = ordered.findIndex((p) => p.id === id);
    change(without(ordered, id));
    setOpen(null);
    toast(t('pageDocEdit.removed'), { action: { label: t('pageDocEdit.undo'), run: () => undoNow.current() }, ms: 8000 });
    const next = ordered[at + 1] ?? ordered[at - 1];
    if (next !== undefined) focusOn(next.id);
  };
  const add = (added: Added) => {
    const target = adding;
    setAdding(null);
    if (target === null || added.parts.length === 0) return;
    const old = target.instead === undefined ? undefined : now.current.find((p) => p.id === target.instead);
    /* Another calendar for the same thing: it keeps its place, its heading and its language. */
    const fresh = old === undefined ? added.parts : added.parts.map((p, i) => (i > 0 ? p : { ...p, layout: old.layout, config: { ...p.config, ...(text(old.config, 'title') === '' ? {} : { title: old.config.title }) } }));
    const base = old === undefined ? now.current : now.current.filter((p) => p.id !== old.id);
    if (base.length + fresh.length > DOC_LIMIT) { toast(t('pageDocEdit.full', { count: DOC_LIMIT }), { kind: 'error' }); return; }
    change(insertAt(base, target.at, ...fresh));
    if (added.then === 'more') setMore(fresh[0].id);
    else if (added.then === 'open') openThing(fresh[0].id);
    else focusOn(fresh[0].id);
  };
  const fix = (part: DraftPart, how: Fix) => {
    if (how === 'remove') remove(part.id);
    else if (how === 'choose') setAdding({ at: ordered.indexOf(part), only: thingOf(part.kind) ?? undefined, instead: part.id });
    else if (how === 'write') openThing(part.id);
    /* The author sees the heading at once and can change it: from here on visitors read it. */
    else if (how === 'name') void nameOfForm(part.moduleId ?? part.id).then((title) => { if (title !== '') write(part.id, { title }); openThing(part.id); });
  };

  /* A thing opens with the focus in it (`autoFocus`); on a phone the keyboard must not hide it. */
  useEffect(() => { if (open !== null) board.current?.querySelector(`#edit-${open}`)?.scrollIntoView({ block: 'nearest' }); }, [open]);

  const ctx: AddContext = { path, who, title: title.trim() || path, areaId: own?.face.areaId ?? responsible?.areaId ?? null, controller: responsible?.controller ?? null };
  const state = [body.state, head.state].includes('failed') ? 'failed' : [body.state, head.state].includes('saving') ? 'saving' : [body.state, head.state].includes('waiting') ? 'waiting' : 'saved';
  const asked = more === null ? undefined : ordered.find((p) => p.id === more);

  return (
    <div className="pd-editing" ref={board} data-doc-editor="" onKeyDown={(e: KeyboardEvent) => { if (e.key === 'Escape' && open !== null) { e.stopPropagation(); done(); } }}>
      <DocHead page={{ id: pageId, path, title, lead: lead === '' ? null : lead, responsible: responsible ?? null }} path={path} parts={ordered} style={style}
        title={<Grow oneLine value={title} label={t('pageDocEdit.name')} placeholder={t('pageDocEdit.name')} max={200} onChange={(v) => { onText(v, lead); if (v.trim() !== '') head.push({ title: v, lead }); }} onBlur={() => void head.flush()} />}
        lede={<Grow value={lead} label={t('pageDocEdit.line')} placeholder={t('pageDocEdit.lineEmpty')} max={4000} onChange={(v) => { onText(title, v); if (title.trim() !== '') head.push({ title, lead: v }); }} onBlur={() => void head.flush()} />} />
      {title.trim() === '' && <p className="wk-blocker" role="status">{t('pageDocEdit.nameFirst')}</p>}

      <div className="pd-bar" role="status">
        <span data-save={state}>{t(`pageDocEdit.save.${state}`)}</span>
        {state === 'failed' && !stopped && <button type="button" className="wk-btn wk-btn-quiet" onClick={() => { void body.flush(); void head.flush(); }}>{t('common.retry')}</button>}
        {undos > 0 && <button type="button" className="wk-btn wk-btn-quiet" data-undo="" onClick={undo}><Icon name="undo" />{t('pageDocEdit.undo')}</button>}
      </div>
      {!stopped && [body.error, head.error].filter((e) => e !== null).map((e) => <p key={e} className="wk-error" role="alert">{e}</p>)}

      {ordered.length === 0
        ? <DocStart ctx={ctx} onDone={onStarted} onPlus={() => setAdding({ at: 0 })} />
        : <Plus onPress={() => setAdding({ at: 0 })} />}
      {ordered.map((part, i) => {
        const mine = own?.partId === part.id;
        const seen = map.get(part.id);
        const note = part.kind === BLOCKED_KIND ? null : noteOf(part, seen, mine, own !== null);
        const kind = t(`pageDocEdit.add.${thingOf(part.kind) ?? 'other'}.name`);
        const name = titleOf(part, t, seen) || text(part.config, 'body').split('\n')[0].slice(0, 60) || kind;
        const isOpen = open === part.id;
        return (
          <div key={part.id}>
            <section id={`edit-${part.id}`} className={`pd-item${isOpen ? ' is-open' : ''}`} data-kind={part.kind} aria-label={name}>
              {isOpen ? (
                <>
                  <Keys part={part} first={i === 0} last={i === ordered.length - 1} onMove={(by) => { change(moveBy(ordered, part.id, by)); }}
                    onRemove={() => remove(part.id)} onMore={() => setMore(part.id)} onDone={done}
                    onOther={ASKED.has(part.kind) ? () => setAdding({ at: i, only: thingOf(part.kind) ?? undefined, instead: part.id }) : undefined} />
                  {writes(part) ? <DocWrite part={part} path={path} onSet={(patch) => write(part.id, patch)} />
                    : (
                      <>
                        {TITLED.has(part.kind) && <Grow oneLine className="pd-title" autoFocus value={part.config.title ?? ''} label={t('pageDocEdit.heading')} placeholder={titleOf({ ...part, config: { ...part.config, title: '' } }, t, seen) || t('pageDocEdit.headingEmpty')} max={200} onChange={(v) => write(part.id, { title: v })} />}
                        <Shown part={TITLED.has(part.kind) ? { ...part, config: { ...part.config, title: '' } } : part} seen={seen} mine={mine} bare={TITLED.has(part.kind)} onRetry={again} />
                      </>
                    )}
                </>
              ) : (
                <button type="button" className="pd-press" data-open={part.id} aria-label={t('pageDocEdit.change', { kind, name })} onClick={() => openThing(part.id)} />
              )}
              {!isOpen && <Shown part={part} seen={seen} mine={mine} onRetry={again} />}
              {!isOpen && mine && <p className="pd-inhead">{t('pageDocEdit.inHead')}</p>}
              {note !== null && !isOpen && (
                <DocNote note={note} part={part} onFix={(how) => fix(part, how)} onDone={again}
                  onCalendar={(ids) => change(stack(ordered.map((p) => (p.id === part.id ? { ...p, kind: 'calendar', config: { title: p.config.title ?? '', calendars: ids.join(',') } } : p))))} />
              )}
            </section>
            <Plus onPress={() => setAdding({ at: i + 1 })} after={name} />
          </div>
        );
      })}

      {adding !== null && <DocAdd key={adding.only ?? 'any'} ctx={ctx} only={adding.only} onAdd={add} onClose={() => setAdding(null)} />}
      {asked !== undefined && (
        <Modal wide title={t('pageDocEdit.more')} onClose={() => { setMore(null); void body.flush().then(() => again()); }}>
          <PartSettings part={asked} size={partSize({ colSpan: 6, rowSpan: 5 })} busy={false} path={path}
            onSet={(patch) => write(asked.id, patch)}
            onAudience={(areaId) => change(ordered.map((p) => (p.id === asked.id ? { ...p, audienceAreaId: areaId } : p)))}
            onLang={(lang) => change(ordered.map((p) => (p.id === asked.id ? { ...p, layout: withLang(p.layout, lang) } : p)))}
            onPickModule={(moduleId) => change(ordered.map((p) => (p.id === asked.id ? { ...p, moduleId } : p)))}
            onMadeModule={(moduleId) => {
              const next = ordered.map((p) => (p.id === asked.id ? { ...p, moduleId } : p));
              onParts(next);
              body.push(next);
              void body.flush().then((ok) => { if (ok) onOpenModule(moduleId); });
            }} />
          <div className="wk-actions"><button type="button" className="wk-btn" onClick={() => { setMore(null); void body.flush().then(() => again()); }}>{t('pageDocEdit.done')}</button></div>
        </Modal>
      )}
    </div>
  );
}

/** Kinds whose content is chosen, not written: "another one" is a press away. */
const ASKED: ReadonlySet<string> = new Set(['masses', 'calendar', 'program', 'form', 'events', 'event', 'writing', 'cogita-choose', 'quotes']);
/** … and those that take a heading of their own. */
const TITLED: ReadonlySet<string> = new Set(['masses', 'calendar', 'program', 'form', 'events', 'cogita-choose', 'quotes', 'map', 'slots', 'faq', 'people']);

/** The thing as the visitor sees it. Not to be used here: a press opens it for writing. */
function Shown({ part, seen, mine, bare = false, onRetry }: { part: DraftPart; seen: Parameters<typeof DocThing>[0]['seen']; mine: boolean; bare?: boolean; onRetry: () => void }) {
  const t = useT();
  const drawn = KNOWN.has(part.kind);
  return (
    <div className={`pd pd-thing${bare ? ' is-bare' : ''}`} {...{ inert: '' }}>
      {part.kind === BLOCKED_KIND ? <p className="wk-blocked">{t('reports.blockedPart')}</p>
        : <InLang lang={langOfLayout(part.layout)}>{drawn ? <DocThing part={part} seen={seen} own={mine} author onRetry={onRetry} /> : <DocOther part={part} author />}</InLang>}
    </div>
  );
}
const KNOWN: ReadonlySet<string> = new Set(['text', 'notice', 'links', 'contact', 'hours', 'image', 'gallery', 'files', 'writing', 'masses', 'calendar', 'program', 'events', 'event', 'form']);

function Plus({ onPress, after }: { onPress: () => void; after?: string }) {
  const t = useT();
  return (
    <div className="pd-plus">
      <button type="button" data-plus="" aria-label={after === undefined ? t('pageDocEdit.plusTop') : t('pageDocEdit.plusAfter', { name: after })} onClick={onPress}><Icon name="plus" /></button>
    </div>
  );
}

function Keys({ part, first, last, onMove, onRemove, onMore, onDone, onOther }: {
  part: DraftPart; first: boolean; last: boolean;
  onMove: (by: number) => void; onRemove: () => void; onMore: () => void; onDone: () => void; onOther?: () => void;
}) {
  const t = useT();
  return (
    <div className="pd-keys" role="toolbar" aria-label={t('pageDocEdit.keys')}>
      <button type="button" className="pd-icon" disabled={first} aria-label={t('pageDocEdit.up')} title={t('pageDocEdit.up')} data-up="" onClick={() => onMove(-1)}><Icon name="up" /></button>
      <button type="button" className="pd-icon" disabled={last} aria-label={t('pageDocEdit.down')} title={t('pageDocEdit.down')} data-down="" onClick={() => onMove(1)}><Icon name="down" /></button>
      {part.kind !== BLOCKED_KIND && <button type="button" className="pd-icon" aria-label={t('pageDocEdit.remove')} title={t('pageDocEdit.remove')} data-remove="" onClick={onRemove}><Icon name="trash" /></button>}
      {onOther !== undefined && <button type="button" className="wk-btn wk-btn-quiet" data-other="" onClick={onOther}>{t('pageDocEdit.other')}</button>}
      {part.kind !== BLOCKED_KIND && <button type="button" className="wk-btn wk-btn-quiet" data-more="" onClick={onMore}>{t('pageDocEdit.moreShort')}</button>}
      <button type="button" className="wk-btn" data-done="" onClick={onDone}>{t('pageDocEdit.done')}</button>
    </div>
  );
}
