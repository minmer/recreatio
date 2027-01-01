/** One source on the page "Rights": what is known, what will be written, and — opened — everything one can say about it. */

import { useMemo, useState } from 'react';

import { useT, type T } from '../../core/i18n';
import { viewPath } from '../../routes';
import { str } from '../libraryKinds';
import { DecidedSelect } from './RightsSelect';
import type { Known } from './known';
import { picturesOf, picturesOut } from './pictures';
import type { Proposal } from './propose';
import { closed, usable, USES, usesOf, type Rights, type Use } from './rights';
import { whereItStands, type Choice, type Placed } from './run';

export interface LineOf {
  readonly entry: Placed;
  readonly title: string;
  readonly sub: string;
  /** What is known today, with its source; `null`: nobody said anything. */
  readonly now: Rights | null;
  readonly record: boolean;
  readonly proposal: Proposal;
  readonly fromTable: boolean;
}

const WHYS = new Set(['years', 'newEdition', 'noYears', 'nobody', 'translator', 'recording', 'table', 'against', 'unread', 'incomplete', 'edition', 'ownText', 'quotedText', 'nothing', 'ended']);
/** A reason of the app in the language of the reader; words somebody wrote as they are. */
export const whyWords = (why: string, t: T): string => (WHYS.has(why) ? t(`rights.why.${why}`) : why);

const wider = (next: Choice, now: Rights | null): boolean => now !== null && closed(now.state) && !closed(next.state);
const narrower = (next: Choice, now: Rights | null): boolean => now !== null && !closed(now.state) && (closed(next.state) || USES.some((u) => now.uses.has(u) && !(next.uses ?? usesOf(next.state)).includes(u)));

export function RightsLine({ line, choice, parts, known, entries, open, disabled, onChoice, onPart }: {
  readonly line: LineOf;
  readonly choice: Choice | null | undefined;
  readonly parts: ReadonlyMap<string, Choice | null>;
  readonly known: Known;
  readonly entries: readonly Placed[];
  readonly open: boolean;
  readonly disabled: boolean;
  readonly onChoice: (c: Choice | null | undefined) => void;
  readonly onPart: (text: string, part: string, c: Choice | null | undefined) => void;
}) {
  const t = useT();
  const [more, setMore] = useState(false);
  const { entry, now, proposal } = line;
  const start = (state: Choice['state']): Choice => ({ state, why: choice?.why ?? '', by: 'hand' });
  const suggested = !proposal.sure && choice === undefined && !line.record;
  return (
    <li className="rt-line" data-rights-line={entry.id} data-state={now?.state ?? 'nothing'} data-choice={choice?.state ?? ''}>
      <div className="rt-head">
        <button type="button" className="rt-title" aria-expanded={more} onClick={() => setMore(!more)}><strong>{line.title}</strong>{line.sub !== '' && <span className="wk-muted">{line.sub}</span>}</button>
        <span className={`rt-state is-${now?.state ?? 'nothing'}`}>{t(now === null ? 'rights.states.nothing.name' : `rights.states.${now.state}.name`)}</span>
        <DecidedSelect value={choice === null ? 'away' : choice?.state ?? ''} record={line.record} disabled={disabled} label={t('rights.line.will', { title: line.title })}
          onChange={(v) => onChoice(v === '' ? undefined : v === 'away' ? null : start(v))} />
      </div>
      <p className="rt-why">
        {choice != null ? (choice.why === '' ? t(`rights.states.${choice.state}.says`) : whyWords(choice.why, t)) : now !== null && line.record ? whyWords(now.why, t) : whyWords(proposal.why, t)}
        {suggested && proposal.state !== 'unclear' && <> <button type="button" className="wk-link-btn" disabled={disabled} onClick={() => onChoice({ ...start(proposal.state), why: proposal.why, by: proposal.by })}>{t('rights.line.take', { state: t(`rights.states.${proposal.state}.name`) })}</button></>}
      </p>
      {more && <Details line={line} choice={choice ?? null} parts={parts} known={known} entries={entries} open={open} disabled={disabled} onChoice={onChoice} onPart={onPart} />}
    </li>
  );
}

function Details({ line, choice, parts, known, entries, open, disabled, onChoice, onPart }: {
  readonly line: LineOf; readonly choice: Choice | null; readonly parts: ReadonlyMap<string, Choice | null>; readonly known: Known; readonly entries: readonly Placed[]; readonly open: boolean; readonly disabled: boolean;
  readonly onChoice: (c: Choice) => void; readonly onPart: (text: string, part: string, c: Choice | null | undefined) => void;
}) {
  const t = useT();
  const stands = whereItStands(line.entry.id, entries), texts = line.entry.kind === 'sourcetext' ? [line.entry] : stands.texts;
  const uses = choice === null ? [] : [...(choice.uses ?? usesOf(choice.state))];
  const flip = (u: Use) => { if (choice !== null) onChoice({ ...choice, by: 'hand', uses: uses.includes(u) ? uses.filter((x) => x !== u) : [...uses, u] }); };
  const field = (key: 'why' | 'licence' | 'from' | 'for', value: string) => { if (choice !== null) onChoice({ ...choice, by: 'hand', [key]: value }); };
  return (
    <div className="rt-more">
      {line.proposal.people.length > 0 && <ul className="rt-people">{line.proposal.people.map((p) => <li key={`${p.role}-${p.id}`}>{t(`rights.roles.${p.role}`)}: {p.name || '—'} <span className="wk-muted">{p.years === null ? t('rights.line.noYears') : 'alive' in p.years ? t('rights.line.alive') : p.years.died === 0 ? t('rights.line.longDead') : t('rights.line.died', { year: String(p.years.died) })}</span></li>)}</ul>}
      {choice !== null && <>
        <label className="wk-field"><span>{t('rights.line.why')}</span><input value={whyWords(choice.why, t)} disabled={disabled} maxLength={300} onChange={(e) => field('why', e.target.value)} /></label>
        {choice.state === 'licence' && <label className="wk-field"><span>{t('rights.line.licence')}</span><input value={choice.licence ?? ''} disabled={disabled} maxLength={200} onChange={(e) => field('licence', e.target.value)} /></label>}
        {choice.state === 'permission' && <div className="rt-pair">
          <label className="wk-field"><span>{t('rights.line.from')}</span><input value={choice.from ?? ''} disabled={disabled || open} maxLength={200} onChange={(e) => field('from', e.target.value)} /></label>
          <label className="wk-field"><span>{t('rights.line.for')}</span><input value={choice.for ?? ''} disabled={disabled || open} maxLength={200} onChange={(e) => field('for', e.target.value)} /></label>
        </div>}
        {choice.state === 'permission' && open && <p className="rt-note">{t('rights.line.fromOpen')}</p>}
        {(choice.state === 'permission' || choice.state === 'licence') && <label className="wk-field rt-day"><span>{t('rights.line.until')}</span><input type="date" value={choice.until ?? ''} disabled={disabled} onChange={(e) => { const { until: _, ...rest } = choice; onChoice(e.target.value === '' ? rest : { ...rest, by: 'hand', until: e.target.value }); }} /></label>}
        <fieldset className="rt-uses" disabled={disabled}><legend>{t('rights.line.uses')}</legend>
          {USES.map((u) => <label key={u} className="wk-check"><input type="checkbox" checked={usable(choice.state, u) && uses.includes(u)} disabled={!usable(choice.state, u)} onChange={() => flip(u)} /> {t(`rights.uses.${u}`)}</label>)}
          {closed(choice.state) && <p className="rt-note">{t('rights.line.never')}</p>}
        </fieldset>
        {narrower(choice, line.now) && <p className="wk-note" data-rights-narrower="">{t('rights.line.narrower')}</p>}
        {wider(choice, line.now) && <p className="wk-note">{t('rights.line.wider')}</p>}
      </>}
      {texts.map((text) => <Parts key={text.id} text={text} parts={parts} known={known} disabled={disabled} onPart={onPart} />)}
      {texts.map((text) => <Pictures key={text.id} text={text} parts={parts} known={known} entries={entries} disabled={disabled} onPart={onPart} />)}
      <p className="rt-note">{t('rights.line.stands')}</p>
      <ul className="rt-stands">
        {stands.texts.map((e) => <li key={e.id}><a href={viewPath('library', e.libraryId, line.entry.id, 'tekst')}>{t('rights.line.text')}</a></li>)}
        {stands.quotes.slice(0, 12).map((e) => <li key={e.id}><a href={viewPath('library', e.libraryId, e.id)}>„{str(e.data, 'text').slice(0, 70)}”</a></li>)}
        {stands.texts.length + stands.quotes.length === 0 && <li className="wk-muted">{t('rights.line.nowhere')}</li>}
        {stands.quotes.length > 12 && <li className="wk-muted">{t('rights.line.moreQuotes', { count: stands.quotes.length - 12 })}</li>}
      </ul>
      {stands.papers > 0 && <p className="rt-note">{t('rights.line.papers')}</p>}
      <p><a href={viewPath('library', line.entry.libraryId, line.entry.id)}>{t('rights.line.entry')}</a></p>
    </div>
  );
}

const PICTURES = 40;
/** The pictures of a text: each needs a record of its own. One answer for all of them is written as many records, and each can be changed alone. */
function Pictures({ text, parts, known, entries, disabled, onPart }: { readonly text: Placed; readonly parts: ReadonlyMap<string, Choice | null>; readonly known: Known; readonly entries: readonly Placed[]; readonly disabled: boolean; readonly onPart: (text: string, part: string, c: Choice | null | undefined) => void }) {
  const t = useT();
  const [most, setMost] = useState(PICTURES);
  const all = useMemo(() => picturesOf(text.id, entries), [text.id, entries]);
  if (all.length === 0) return null;
  const choiceOf = (v: string): Choice | null | undefined => (v === '' ? undefined : v === 'away' ? null : { state: v as Choice['state'], why: '', by: 'hand' });
  const said = all.map((p) => parts.get(`${p.figures}|${p.file}`)), first = said[0], one = said.every((s) => s?.state === first?.state && (s === null) === (first === null)) ? first : undefined;
  return (
    <details className="rt-parts" data-rights-pictures={all.length}><summary>{t('rights.pictures.title', { count: all.length })} · {t('rights.pictures.out', { count: picturesOut(all, known) })}</summary>
      <p className="rt-note">{t('rights.pictures.hint')}</p>
      <p><strong>{t('rights.pictures.all')}</strong> <DecidedSelect value={one === null ? 'away' : one?.state ?? ''} record={all.some((p) => known.records.about(p.figures, p.file) !== null)} disabled={disabled} label={t('rights.pictures.all')}
        onChange={(v) => { for (const p of all) onPart(p.figures, p.file, choiceOf(v)); }} /></p>
      <ul>{all.slice(0, most).map((p) => {
        const now = parts.get(`${p.figures}|${p.file}`), own = known.records.about(p.figures, p.file), name = p.name || t('rights.pictures.unnamed');
        return <li key={p.file}><span>{name}</span>{own !== null && <span className={`rt-state is-${own.state}`}>{t(`rights.states.${own.state}.name`)}</span>}
          <DecidedSelect value={now === null ? 'away' : now?.state ?? ''} record={own !== null} disabled={disabled} label={t('rights.line.will', { title: name })} onChange={(v) => onPart(p.figures, p.file, choiceOf(v))} /></li>;
      })}</ul>
      {all.length > most && <button type="button" className="wk-link-btn" onClick={() => setMost(most + 200)}>{t('rights.guard.andMore', { count: all.length - most })}</button>}
    </details>
  );
}

/** The parts of a text, where one of them is another matter than the whole: a protected introduction, a free novel. */
function Parts({ text, parts, known, disabled, onPart }: { readonly text: Placed; readonly parts: ReadonlyMap<string, Choice | null>; readonly known: Known; readonly disabled: boolean; readonly onPart: (text: string, part: string, c: Choice | null | undefined) => void }) {
  const t = useT();
  const all = Array.isArray(text.data.parts) ? (text.data.parts as { id?: unknown; label?: unknown }[]).flatMap((p) => (typeof p?.id === 'string' ? [{ id: p.id, label: typeof p.label === 'string' ? p.label : '' }] : [])) : [];
  if (all.length === 0) return null;
  return (
    <details className="rt-parts"><summary>{t('rights.line.parts', { count: all.length })}</summary>
      <p className="rt-note">{t('rights.line.partsHint')}</p>
      <ul>{all.map((p) => {
        const said = parts.get(`${text.id}|${p.id}`), own = known.records.about(text.id, p.id);
        return <li key={p.id}><span>{p.label || t('rights.line.part')}</span>{own !== null && <span className={`rt-state is-${own.state}`}>{t(`rights.states.${own.state}.name`)}</span>}
          <DecidedSelect value={said === null ? 'away' : said?.state ?? ''} record={own !== null} disabled={disabled} label={t('rights.line.will', { title: p.label })} onChange={(v) => onPart(text.id, p.id, v === '' ? undefined : v === 'away' ? null : { state: v, why: '', by: 'hand' })} /></li>;
      })}</ul>
    </details>
  );
}

