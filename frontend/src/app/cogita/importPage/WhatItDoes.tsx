import { BuildsOnThis } from '../../refs/BuildsOnThis';
/**
 * 2026-12-26 — WHAT AN IMPORT DOES (documentation/COGITA-ORDER.md §3, step 2): four numbers (new, changed, deleted, stays), then what the
 * owner has to decide — each reason with its rule and two answers —, then the plain changes (on, each can be left out), what is new, and
 * what stays. Drawn for the import page and for the schema's own import (`ImportReviewPanel.tsx` keeps what is known and decided).
 *
 * The app never decides what takes something away: such a choice starts empty. A choice for a whole group stands at the end of its list,
 * so it is made after the list was seen. 2026-12-27 (owner): one button above them all takes everything that is still open; it says how many
 * of them delete something, leaves what was already chosen by hand, and what texts point at (`kept`) stays. A long list shows five; the rest is drawn only when somebody opens it, in portions (a file with
 * 10 000 new entries would otherwise be 10 000 lines nobody reads).
 */

import { useMemo, useState, type ReactNode } from 'react';

import { useT } from '../../core/i18n';
import { MessageList } from '../../ui/MessageList';
import { Missing } from '../../ui/Missing';
import { Segment } from '../../ui/Segment';
import { TexText } from '../../ui/tex/Tex';
import type { ReviewState } from '../ImportReviewPanel';
import type { ImportChange } from '../importReview';
import { structurePreview } from '../json';
import { KitReviewSection } from '../KitReviewSection';
import type { CogitaLibrary } from '../store';
import { ChangeRow } from './ChangeRow';
import { choicesIn, isDeletion, type LookChoice, type LookReason, type RoomAfter } from './importSteps';
import './importPage.css';

/** Up to so many stand open; of a longer list the first few, the rest folded. */
const OPEN_ALL = 30;
const FIRST = 5;
/** Drawn at once when a long rest is opened. */
const PORTION = 200;

export interface WhatItDoesProps {
  readonly lib: CogitaLibrary;
  readonly at: ReviewState;
  /** Say here what stops the import, and try the kits here (where no step of checks follows). */
  readonly withBlocked?: boolean;
  /** What changes in the Scriptorium together with it. */
  readonly follows?: readonly string[];
  /** 2026-12-29 — how full the base is and will be (the import page). */
  readonly room?: RoomAfter | null;
  readonly onChoose: (ids: readonly string[], on: boolean) => void;
  readonly onEdit: (id: string, text: string | null) => void;
  readonly onTextsOpened: () => void;
}

/** The base now, after this import, and at most; and how much one file carries. */
function RoomLine({ room }: { room: RoomAfter }) {
  const t = useT();
  const n = (x: number): string => x.toLocaleString(t.locale);
  return (
    <p className="ip-line" data-import-room={room.over ?? 'fits'}>
      {room.now !== null && room.after !== null && room.max !== null && <>{t('cogitaImport.room.entries', { now: n(room.now), after: n(room.after), max: n(room.max) })} </>}
      {t('cogitaImport.room.items', { items: n(room.items), most: n(room.most) })}
    </p>
  );
}

export function WhatItDoes({ lib, at, withBlocked = false, follows = [], room = null, onChoose, onEdit, onTextsOpened }: WhatItDoesProps) {
  const t = useT();
  const { plan, changes, now, groups, take, blocked, invalid } = at;
  const things = useMemo(() => {
    const edits = changes.filter((c) => !c.isNew);
    const changed = new Set(edits.filter((c) => !isDeletion(c)).map((c) => `${c.target}:${c.targetId}`)).size;
    /* Named in the file and the same in the base. */
    const named = plan.entities.filter((e) => !e.isNew).length + plan.docs.filter((d) => !d.isNew).length;
    const touched = new Set(edits.filter((c) => c.remove !== true && c.target !== 'kind').map((c) => `${c.target}:${c.targetId}`)).size;
    return { changed, deleted: edits.filter(isDeletion).length, same: Math.max(0, named - touched), touched: new Set(edits.map((c) => c.targetId)) };
  }, [plan, changes]);
  const tree = useMemo(() => (changes.length === 0 ? [] : structurePreview(lib, plan, 80, things.touched)), [lib, plan, changes, things]);
  const plain = useMemo(() => byThing(groups.plain), [groups.plain]);
  const nothing = changes.length === 0;
  const waiting = useMemo(() => changes.filter((c) => now.open?.has(c.id) === true), [changes, now]);
  const deletes = waiting.filter(isDeletion).length;
  const row = (c: ImportChange) => <ChangeRow key={c.id} change={c} on={now.accepted.has(c.id)} edited={now.edited.get(c.id)} onToggle={(on) => onChoose([c.id], on)} onEdit={(text) => onEdit(c.id, text)} />;

  return (
    <div className="ip-does" data-import-review="" data-import-nothing={nothing ? '' : undefined}>
      <ul className="ip-numbers">
        <Tile kind="added" count={groups.added.length} word={t('cogitaImport.does.added')} />
        <Tile kind="changed" count={things.changed} word={t('cogitaImport.does.changed')} />
        <Tile kind="deleted" count={things.deleted} word={t('cogitaImport.does.deleted')} />
        <Tile kind="untouched" count={groups.untouched} word={t('cogitaImport.does.untouched')} />
      </ul>
      {!nothing && room !== null && <RoomLine room={room} />}
      {nothing && <p className="ip-line" data-review-nothing="">{t('cogitaImport.does.nothing')}</p>}

      {withBlocked && blocked.length > 0 && (
        <div className="wk-error" role="alert" data-review-blocked={blocked.length}>
          <p>{t('cogitaImport.checks.blocked')}</p>
          <MessageList lines={blocked} />
        </div>
      )}
      {invalid.length > 0 && <p className="wk-error" role="alert">{t('cogitaData.reviewPanel.fixEdited', { list: invalid.join('; ') })}</p>}
      {withBlocked && <KitReviewSection lib={lib} plan={plan} />}

      {groups.look.size > 0 && (
        <section className="ip-part" aria-label={t('cogitaImport.look.head')} data-review-look={take.open}>
          <h4 className="ip-h">{t('cogitaImport.look.head')}</h4>
          <p className="ip-line">{take.open > 0 ? t('cogitaImport.look.open', { count: take.open }) : t('cogitaImport.look.none')}</p>
          {take.open > 0 && (
            <p className="ip-accept">
              <button type="button" className="wk-btn" onClick={() => onChoose(waiting.map((c) => c.id), true)} data-review-accept-all={waiting.length}>{t('cogitaImport.look.accept', { count: take.open })}</button>
              {deletes > 0 && <span>{t('cogitaImport.look.acceptDeletes', { count: deletes })}</span>}
            </p>
          )}
          {[...groups.look].map(([why, list]) => (
            <LookGroup key={why} lib={lib} why={why} list={list} at={at} onChoose={onChoose} onEdit={onEdit}>
              {(why === 'deleted' || why === 'kept') && list.some((c) => c.remove === true) && (
                <>
                  <Missing stores={at.texts === null ? [] : at.texts.missing.map((s) => ({ name: s.name, libraryId: s.libraryId }))} onOpen={async () => { if (at.texts !== null) await at.texts.open(); onTextsOpened(); }} />
                  {why === 'deleted' && at.incoming !== '' && <p className="wk-note" data-review-incoming="">{at.incoming}</p>}
                  {why === 'deleted' && <BuildsOnThis targets={(plan.removals ?? []).map((r) => r.id)} />}
                  {why === 'deleted' && follows.length > 0 && <div className="wk-note" data-review-follows={follows.length}><p>{t('cogitaImport.look.follows')}</p><MessageList lines={follows} /></div>}
                </>
              )}
            </LookGroup>
          ))}
        </section>
      )}

      {groups.plain.length > 0 && (
        <section className="ip-part" aria-label={t('cogitaImport.plain.head', { count: plain.length })} data-review-plain={groups.plain.length}>
          <h4 className="ip-h">{t('cogitaImport.plain.head', { count: plain.length })}</h4>
          <p className="ip-line">{t('cogitaImport.plain.says')}</p>
          <Long items={plain} word={(n) => t('cogitaImport.more.changes', { count: n })} draw={(one) => (
            <li key={one.key} className="ip-item" data-review-target={one.changes[0]!.targetId}>
              <Title change={one.changes[0]!} lib={lib} />
              <ul className="ip-fields">{one.changes.map(row)}</ul>
            </li>
          )} end={plain.length > 1 && (
            <p><button type="button" className="wk-link-btn" data-review-leave-all="" onClick={() => onChoose(groups.plain.map((c) => c.id), false)}>{t('cogitaImport.plain.leaveAll')}</button></p>
          )} />
        </section>
      )}

      {groups.added.length > 0 && (
        <section className="ip-part" aria-label={t('cogitaImport.added.head', { count: groups.added.length })} data-review-added={groups.added.length}>
          <h4 className="ip-h">{t('cogitaImport.added.head', { count: groups.added.length })}</h4>
          <p className="ip-line">{t('cogitaImport.added.says')}</p>
          <Long items={groups.added} word={(n) => t('cogitaImport.more.added', { count: n })} draw={(c) => (
            <li key={c.id} className="ip-one">
              <label className="ip-check">
                <input type="checkbox" checked={now.accepted.has(c.id)} onChange={(e) => onChoose([c.id], e.target.checked)} data-review-new={c.targetId} />
                <span><TexText text={c.title} />{c.afterText !== '' && <span className="cg-muted"> · {c.afterText}</span>}</span>
              </label>
            </li>
          )} />
          {tree.length > 0 && (
            <details className="ip-more" data-review-tree={tree.length}>
              <summary>{t('cogitaImport.added.tree')}</summary>
              <ul className="ip-tree">{tree.map((line, i) => <li key={i}>{line}</li>)}</ul>
            </details>
          )}
        </section>
      )}

      <section className="ip-part" aria-label={t('cogitaImport.untouched.head', { count: groups.untouched })} data-review-untouched={groups.untouched}>
        <h4 className="ip-h">{t('cogitaImport.untouched.head', { count: groups.untouched })}</h4>
        <p className="ip-line">{changes.some((c) => c.world === true) ? t('cogitaImport.untouched.saysWorld') : t('cogitaImport.untouched.says')}{things.same > 0 && !nothing && <> {t('cogitaImport.untouched.same', { count: things.same })}</>}</p>
      </section>
    </div>
  );
}

function Tile({ kind, count, word }: { kind: string; count: number; word: string }) {
  const t = useT();
  return <li className={`ip-number is-${kind}${count === 0 ? ' is-none' : ''}`} data-review-count={kind}><strong>{count.toLocaleString(t.locale)}</strong> <span>{word}</span></li>;
}

/** What a change is about: its name and, for an entry, what kind of thing it is. */
function Title({ change, lib }: { change: ImportChange; lib: CogitaLibrary }) {
  const kinds = change.target !== 'entity' ? '' : (lib.entity(change.targetId)?.kinds ?? []).map((k) => lib.kind(k)?.name ?? '').filter(Boolean).join(', ');
  return <p className="ip-title"><TexText text={change.title} />{kinds !== '' && <span className="ip-kind"> · {kinds}</span>}</p>;
}

function byThing(list: readonly ImportChange[]): { key: string; title: string; changes: ImportChange[] }[] {
  const out = new Map<string, { key: string; title: string; changes: ImportChange[] }>();
  for (const c of list) {
    const key = `${c.target}:${c.targetId}`;
    const had = out.get(key);
    if (had === undefined) out.set(key, { key, title: c.title, changes: [c] }); else had.changes.push(c);
  }
  return [...out.values()];
}

/** A list that stays short: all of it up to 30, else the first five and the rest behind one line with its number. `end`: after all of it was seen. */
function Long<T>({ items, draw, word, end = null }: { items: readonly T[]; draw: (one: T) => ReactNode; word: (count: number) => string; end?: ReactNode }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [shown, setShown] = useState(PORTION);
  const short = items.length <= OPEN_ALL;
  const rest = short ? [] : items.slice(FIRST);
  return (
    <>
      <ul className="ip-list">{(short ? items : items.slice(0, FIRST)).map(draw)}</ul>
      {short ? end : (
        <details className="ip-more" open={open} onToggle={(e) => setOpen(e.currentTarget.open)} data-review-rest={rest.length}>
          <summary>{word(rest.length)}</summary>
          {open && (
            <>
              <ul className="ip-list">{rest.slice(0, shown).map(draw)}</ul>
              {rest.length > shown && <p><button type="button" className="wk-link-btn" onClick={() => setShown((n) => n + PORTION)}>{t('cogitaImport.more.next', { count: Math.min(PORTION, rest.length - shown) })}</button></p>}
              {end}
            </>
          )}
        </details>
      )}
    </>
  );
}

/** The changes of one reason: its rule, its choices, and one choice for all of them at the end of the list. */
function LookGroup({ lib, why, list, at, onChoose, onEdit, children }: { lib: CogitaLibrary; why: LookReason; list: readonly ImportChange[]; at: ReviewState; onChoose: WhatItDoesProps['onChoose']; onEdit: WhatItDoesProps['onEdit']; children?: ReactNode }) {
  const t = useT();
  const { now } = at;
  const choices = useMemo(() => choicesIn(list), [list]);
  const removing = why === 'deleted' || why === 'kept';
  const words = removing ? { take: t('cogitaImport.choice.delete'), keep: t('cogitaImport.choice.keep') } : { take: t('cogitaImport.choice.new'), keep: t('cogitaImport.choice.old') };
  /* Why it is deleted: the file says so by name, a field is null, or the whole world no longer has it. One reason stands above the list, several stand each at its own. */
  const reasonOf = (c: ImportChange) => (c.remove !== true ? t('cogitaImport.look.deleted.saysNull') : c.world === true ? t('cogitaImport.look.deleted.saysWorld') : t('cogitaImport.look.deleted.saysRemove'));
  const reasons = why === 'deleted' ? [...new Set(list.map(reasonOf))] : [t(`cogitaImport.look.${why}.says`)];
  const rules = [...(reasons.length === 1 ? reasons : []), ...(why === 'deleted' && list.some((c) => c.remove === true) ? [t('cogitaImport.look.deleted.back')] : [])];
  const open = choices.filter((one) => one.changes.some((c) => now.open?.has(c.id) === true)).length;
  const all = (on: boolean) => onChoose(list.map((c) => c.id), on);
  return (
    <section className="ip-look" data-look={why} data-look-open={open}>
      <h5 className="ip-h">{t(`cogitaImport.look.${why}.head`, { count: choices.length })}</h5>
      {rules.map((line) => <p key={line} className="ip-line">{line}</p>)}
      {children}
      <Long items={choices} word={(n) => t('cogitaImport.more.choices', { count: n })} draw={(one) => <LookRow key={one.key} lib={lib} one={one} at={at} words={words} reason={reasons.length > 1 ? reasonOf(one.changes[0]!) : ''} onChoose={onChoose} onEdit={onEdit} />}
        end={choices.length > 1 && (
          <p className="ip-all" data-look-all={why}>
            <span>{t('cogitaImport.choice.all', { count: choices.length })}</span>
            <button type="button" className="wk-btn wk-btn-line" onClick={() => all(true)} data-look-all-take="">{words.take}</button>
            <button type="button" className="wk-btn wk-btn-line" onClick={() => all(false)} data-look-all-keep="">{words.keep}</button>
          </p>
        )} />
    </section>
  );
}

function LookRow({ lib, one, at, words, reason, onChoose, onEdit }: { lib: CogitaLibrary; one: LookChoice; /** Why this one ('' — it stands above the list). */ reason: string; at: ReviewState; words: { take: string; keep: string }; onChoose: WhatItDoesProps['onChoose']; onEdit: WhatItDoesProps['onEdit'] }) {
  const t = useT();
  const { now } = at;
  const ids = one.changes.map((c) => c.id);
  const state = ids.some((id) => now.open?.has(id) === true) ? 'open' : ids.some((id) => now.accepted.has(id)) ? 'take' : 'keep';
  return (
    <li className={`ip-item is-${state}`} data-look-choice={state} data-look-id={ids[0]}>
      <Title change={one.changes[0]!} lib={lib} />
      {reason !== '' && <p className="ip-line">{reason}</p>}
      {one.changes.map((c) => (
        c.remove === true ? c.afterText !== '' && <p key={c.id} className="ip-line">{c.afterText}</p>
          : <ChangeRow key={c.id} change={c} edited={now.edited.get(c.id)} onEdit={(text) => onEdit(c.id, text)} />
      ))}
      <div className="ip-choice" role="group" aria-label={t('cogitaImport.choice.label', { name: one.title })}>
        <Segment now={state} options={[{ value: 'take', label: words.take }, { value: 'keep', label: words.keep }]} busy={false} onPick={(v) => onChoose(ids, v === 'take')} />
        {state === 'open' && <span className="ip-open">{t('cogitaImport.choice.open')}</span>}
      </div>
    </li>
  );
}
