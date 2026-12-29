/**
 * DOES THIS SENTENCE STAND HERE? — A SENTENCE CHECKED (2026-12-26, `sentence.ts`; documentation/SCRIPTORIUM.md „Check a sentence"). One field, one of three
 * answers, always with the whole passage, the context note beside it, the recording at this moment and the way to all of it. The same screen in the
 * public room (`RoomCard.tsx`) and on the shelf (`library/shelf/Shelf.tsx`).
 *
 * What is typed stays here: no request, no storage, no address — only „Copy link" puts the words into a link. While the tab stays open the words
 * are kept in it (`kept`), so that „back" from a sermon finds them.
 *
 * `open`: what everybody reads — the answer. `mine`: my circles that are not public, only when I am signed in: a list of its own, under the answer.
 */

import { forgetOnLeaving } from '../../../core/leaving';
import { useCallback, useEffect, useId, useMemo, useState, type FormEvent, type ReactNode } from 'react';

import { useT, type T } from '../../../core/i18n';
import { str, type LibEntry } from '../../../library/libraryKinds';
import { toast } from '../../../ui/dialogs';
import { dateWords, timeText } from '../../sermon';
import { isContext } from '../context';
import { ContextNote } from '../page/ContextNote';
import { RecordingGaps } from '../recording/RecordingFacts';
import { correctionsOf, hasRecording, type SermonLook } from '../sermonModel';
import { SermonPlayer, usePlayer, type OpenFile } from '../SermonPlayer';
import { placeOf, segmentsOf } from '../transcript';
import {
  countsOf, findSentence, LEAST_WORDS, listenFrom, MOST_WORDS, otherPart, prepareSentences, readQuote, readWhen, type Counts, type Find, type Piece, type SentenceSource
} from './sentence';

/** Things that are searched together, and the ways into them. */
export interface SentenceGroup {
  readonly key: string;
  /** The circle, said at a private list. */
  readonly name?: string;
  readonly sources: readonly SentenceSource[];
  readonly look: (s: SentenceSource) => SermonLook;
  readonly openFile: (s: SentenceSource) => OpenFile;
  readonly href: (f: Find) => string;
}

interface Asked { readonly text: string; readonly when: string }
interface Answer { readonly asked: Asked; readonly finds: readonly Find[]; readonly counts: Counts; readonly done: boolean }

const kept = new Map<string, Asked>();

export function SentenceCheck({ open, mine = [], opening = false, start = null, keep, linkOf, onTyped, prefix }: {
  open: SentenceGroup;
  mine?: readonly SentenceGroup[];
  /** Some of it is still being fetched. */
  opening?: boolean;
  /** Words from a link. */
  start?: Asked | null;
  keep: string;
  /** The address with the words in it; without it there is nothing to copy. */
  linkOf?: (asked: Asked) => string;
  /** The words are no longer those of the link. */
  onTyped?: () => void;
  prefix: string;
}) {
  const t = useT();
  const id = useId();
  const first = start ?? kept.get(keep) ?? null;
  const [text, setText] = useState(first?.text ?? '');
  const [when, setWhen] = useState(first?.when ?? '');
  const [asked, setAsked] = useState<Asked | null>(first !== null && first.text.trim() !== '' ? first : null);
  const [ready, setReady] = useState<number | null>(null);
  const typed = (next: string, day = when) => { setText(next); kept.set(keep, { text: next, when: day }); onTyped?.();
    /* the answer belongs to the words it was given for */
    setAsked((was) => (was !== null && was.text.trim() === next.trim() && was.when === day ? was : null)); };
  const ask = (words: string) => { if (words.trim() !== '') setAsked({ text: words, when }); };
  const go = (e: FormEvent) => { e.preventDefault(); ask(text); };

  /* the words of the archive are read while the visitor still types */
  useEffect(() => {
    if (opening || open.sources.length === 0) return undefined;
    const stop = new AbortController();
    setReady(0);
    prepareSentences(open.sources, { signal: stop.signal, onProgress: (done, total) => setReady(total === 0 ? null : done / total) }).then(() => setReady(null), () => undefined);
    return () => stop.abort();
  }, [open.sources, opening]);

  const badWhen = when.trim() !== '' && readWhen(when) === '';
  return (
    <div className="sq-check" data-sentence-check="">
      <form className="sq-form" role="search" onSubmit={go}>
        <label className="wk-field" htmlFor={`${id}-t`}><span>{t('sentence.field')}</span>
          <textarea id={`${id}-t`} rows={4} value={text} placeholder={t('sentence.placeholder')} aria-describedby={`${id}-s`} data-sentence-field=""
            onChange={(e) => typed(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); ask(text); } }}
            onPaste={(e) => { const el = e.currentTarget; window.setTimeout(() => { typed(el.value); ask(el.value); }, 0); }} />
        </label>
        <div className="sq-form-row">
          <label className="wk-field sq-when" htmlFor={`${id}-w`}><span>{t('sentence.when')}</span>
            <input id={`${id}-w`} type="text" value={when} inputMode="numeric" placeholder={t('sentence.whenPlaceholder')} aria-invalid={badWhen || undefined} onChange={(e) => { setWhen(e.target.value); typed(text, e.target.value); }} />
          </label>
          <button type="submit" className="wk-btn" disabled={text.trim() === ''} data-sentence-go="">{t('sentence.go')}</button>
          {linkOf !== undefined && text.trim() !== '' && (
            <button type="button" className="wk-btn wk-btn-line" data-sentence-link="" onClick={() => {
              const href = linkOf({ text: text.trim(), when: when.trim() });
              void navigator.clipboard?.writeText(href).then(() => toast(t('sentence.linkCopied'), { kind: 'ok' }), () => toast(href));
            }}>{t('sentence.copyLink')}</button>
          )}
        </div>
        {badWhen && <p className="wk-error">{t('sentence.whenBad')}</p>}
        <p className="sq-small" id={`${id}-s`}>{t('sentence.stays')}</p>
      </form>
      {(opening || ready !== null) && asked === null && <p className="sq-small" role="status">{opening ? t('sentence.opening') : t('sentence.reading', { percent: Math.round((ready ?? 0) * 100) })}</p>}
      {asked !== null && <OpenAnswer key={`${asked.text}|${asked.when}`} group={open} asked={asked} opening={opening} prefix={`${prefix}o-`} />}
      {asked !== null && mine.map((g) => <MyAnswer key={`${g.key}|${asked.text}|${asked.when}`} group={g} asked={asked} prefix={`${prefix}${g.key.slice(0, 8)}-`} />)}
      <p className="sq-small sq-print" data-sentence-print="">{t('sentence.print')}</p>
    </div>
  );
}

/* -- Looking ------------------------------------------------------------------------------------------------------------------------- */

function useAnswer(group: SentenceGroup, asked: Asked, wait: boolean): { answer: Answer | null; part: number } {
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [part, setPart] = useState(0);
  const { sources } = group;
  useEffect(() => {
    if (wait) return undefined;
    const stop = new AbortController();
    const counts = countsOf(sources, hasRecording);
    let told = 0;
    findSentence(sources, readQuote(asked.text), {
      when: readWhen(asked.when), signal: stop.signal, onProgress: (done, total) => { if (total > 0) setPart(done / total); },
      onFinds: (finds) => { const now = performance.now(); if (finds[0]?.answer === 'here' && now - told > 400) { told = now; setAnswer({ asked, finds: finds.filter((f) => f.answer === 'here'), counts, done: false }); } }
    }).then((finds) => setAnswer({ asked, finds, counts, done: true }), () => undefined);
    return () => stop.abort();
  }, [sources, asked, wait]);
  return { answer, part };
}

const countWords = (c: Counts, t: T): string => {
  const what = [c.recordings === 0 ? '' : t('sentence.count.recordings', { count: c.recordings }), c.texts === 0 ? '' : t('sentence.count.texts', { count: c.texts })].filter((x) => x !== '');
  const said = what.length === 2 ? t('sentence.count.both', { recordings: what[0]!, texts: what[1]! }) : what[0] ?? '';
  return c.from === '' ? said : t('sentence.count.years', { what: said, from: dateWords(c.from, t.lang), to: dateWords(c.to, t.lang) });
};

function OpenAnswer({ group, asked, opening, prefix }: { group: SentenceGroup; asked: Asked; opening: boolean; prefix: string }) {
  const t = useT();
  const { answer, part } = useAnswer(group, asked, opening);
  const quote = useMemo(() => readQuote(asked.text), [asked.text]);
  const short = quote.words.length < LEAST_WORDS;
  const kind: 'short' | 'here' | 'similar' | 'none' | null = short ? 'short' : answer === null ? null : answer.finds.length === 0 ? 'none' : answer.finds[0]!.answer;
  const none = answer === null ? '' : answer.counts.recordings + answer.counts.texts === 0 ? t('sentence.none.empty') : t('sentence.none.says', { what: countWords(answer.counts, t) });
  return (
    <section className="sq-answer" aria-label={t('sentence.answer')} data-sentence-answer={kind ?? 'looking'} data-sentence-done={answer?.done === true ? '' : undefined}>
      <div role="status">
        {!short && answer?.done !== true && <p className="sq-small">{opening ? t('sentence.opening') : t('sentence.looking', { percent: Math.round(part * 100) })}</p>}
        {kind !== null && <h3 className={`sq-verdict is-${kind}`}>{t(`sentence.${kind}.title`)}</h3>}
        {kind === 'none' && <p>{none}</p>}
        {kind === 'none' && answer !== null && answer.counts.silent > 0 && <p className="sq-small">{t('sentence.none.silent', { count: answer.counts.silent })}</p>}
        {kind === 'short' && <p>{t('sentence.short.says', { count: LEAST_WORDS })}</p>}
      </div>
      {!short && !opening && answer?.done !== true && <progress className="sq-progress" value={part} max={1} aria-label={t('sentence.looking', { percent: Math.round(part * 100) })} />}
      {quote.cropped && <p className="sq-small">{t('sentence.cropped', { count: MOST_WORDS })}</p>}
      {answer !== null && !short && <Finds finds={answer.finds} asked={asked} group={group} prefix={prefix} />}
    </section>
  );
}

/** My own circle: what stands there, marked — and nothing more when nothing does. */
function MyAnswer({ group, asked, prefix }: { group: SentenceGroup; asked: Asked; prefix: string }) {
  const t = useT();
  const { answer } = useAnswer(group, asked, false);
  if (answer === null || answer.finds.length === 0) return null;
  return (
    <section className="sq-answer sq-mine" aria-label={t('sentence.mine.title', { name: group.name ?? '' })} data-sentence-mine={group.key} data-sentence-answer={answer.finds[0]!.answer}>
      <p className="sq-only">{t('sentence.mine.title', { name: group.name ?? '' })}</p>
      <h3 className="sq-verdict">{t(`sentence.${answer.finds[0]!.answer}.title`)}</h3>
      <Finds finds={answer.finds} asked={asked} group={group} prefix={prefix} />
    </section>
  );
}

/* -- What was found -------------------------------------------------------------------------------------------------------------------- */

const MORE = 5;

function Finds({ finds, asked, group, prefix }: { finds: readonly Find[]; asked: Asked; group: SentenceGroup; prefix: string }) {
  const t = useT();
  const [all, setAll] = useState(false);
  const best = finds[0];
  if (best === undefined) return null;
  const day = readWhen(asked.when);
  const other = best.answer === 'similar' ? otherPart(finds, best) : null;
  const lead = other === null ? [best] : [best, other];
  const rest = finds.filter((f) => !lead.includes(f));
  return (
    <>
      {day !== '' && !finds.some((f) => f.date.startsWith(day)) && <p data-sentence-elsewhere="">{t('sentence.notThen', { when: asked.when.trim() })}</p>}
      {other !== null && <p className="sq-together" data-sentence-together="">{t('sentence.together')}</p>}
      {lead.map((f, i) => <FindCard key={`${f.source.id}-${f.delivery?.id ?? 'b'}-${f.at ?? i}`} find={f} group={group} prefix={`${prefix}${i}-`} />)}
      {rest.length > 0 && (
        <section className="sq-more" data-sentence-more={rest.length}>
          <h4>{t(best.answer === 'here' ? 'sentence.also' : 'sentence.alsoSimilar', { count: rest.length })}</h4>
          {(all ? rest : rest.slice(0, MORE)).map((f, i) => (
            <Later key={`${f.source.id}-${f.delivery?.id ?? 'b'}-${f.at ?? i}`} title={headOf(f, t)}>{() => <FindCard find={f} group={group} prefix={`${prefix}m${i}-`} />}</Later>
          ))}
          {!all && rest.length > MORE && <button type="button" className="wk-btn wk-btn-quiet" onClick={() => setAll(true)}>{t('sentence.showAll')}</button>}
        </section>
      )}
    </>
  );
}

function Later({ title, children }: { title: string; children: () => ReactNode }) {
  const [open, setOpen] = useState(false);
  return <details className="wk-fold" onToggle={(e) => setOpen(e.currentTarget.open)}><summary>{title}</summary>{open && children()}</details>;
}

const timeOf = (f: Find, t: T): string => (f.at === null ? '' : f.sure ? timeText(f.at) : t('sentence.about', { time: timeText(f.at) }));
const occasionOf = (f: Find): string => (f.delivery === null ? '' : str(f.delivery.data, 'occasion')) || f.source.occasion;
const headOf = (f: Find, t: T): string => [f.date === '' ? '' : dateWords(f.date, t.lang), occasionOf(f), f.source.title || t('common.untitled'), f.delivery === null ? t('sentence.inText') : timeOf(f, t)].filter((x) => x !== '').join(' · ');

function Pieces({ pieces }: { pieces: readonly Piece[] }) {
  return <>{pieces.map((p, i) => (p.state === null ? p.text : p.state === 'same' || p.state === 'near' ? <mark key={i} className={`sq-${p.state}`}>{p.text}</mark> : <span key={i} className={`sq-${p.state}`}>{p.text}</span>))}</>;
}

function Passage({ find }: { find: Find }) {
  const t = useT();
  return (
    <div className="sq-passage" data-sentence-passage="">
      {find.passage.map((p, i) => (p.skipped !== undefined ? <p key={i} className="sq-small">{t('sentence.skipped', { count: p.skipped })}</p> : (
        <p key={i} className={p.inside ? undefined : 'sq-around'}>{p.at !== null && <span className="lib-mark-time">{timeText(p.at)}</span>} <Pieces pieces={p.pieces} /></p>
      )))}
    </div>
  );
}

function FindCard({ find: f, group, prefix }: { find: Find; group: SentenceGroup; prefix: string }) {
  const t = useT();
  const similar = f.answer === 'similar';
  const look = group.look(f.source);
  const notes = useMemo(() => (f.delivery === null ? [] : notesFor(f.delivery, f)), [f]);
  const from = listenFrom(f);
  return (
    <article className="sq-find" data-sentence-find={f.answer} data-sentence-at={f.at ?? ''} data-sentence-of={f.source.id}>
      <p className="lib-meta">{[f.date === '' ? '' : dateWords(f.date, t.lang), occasionOf(f), f.delivery === null ? t('sentence.inText') : timeOf(f, t)].filter((x) => x !== '').join(' · ')}</p>
      <h4 className="sq-title"><a className="wk-link" href={group.href(f)}>{f.source.title || t('common.untitled')}</a></h4>
      <Differences find={f} />
      {similar ? (
        <div className="sq-both">
          <div><h5>{t('sentence.pasted')}</h5><p className="sq-quote" data-sentence-quote=""><Pieces pieces={f.quote} /></p></div>
          <div><h5>{t(f.delivery === null ? 'sentence.standsText' : 'sentence.stands')}</h5><Passage find={f} /></div>
        </div>
      ) : <Passage find={f} />}
      {notes.map((n, i) => <ContextNote key={n.id} note={n} look={look} prefix={`${prefix}n${i}-`} quote />)}
      {f.delivery !== null && <Listen delivery={f.delivery} from={from} openFile={group.openFile(f.source)} />}
      <p className="sm-links"><a className="wk-link" href={group.href(f)} data-sentence-whole="">{t(f.delivery === null ? 'sentence.wholeText' : hasRecording(f.delivery) ? 'sentence.wholeRecording' : 'sentence.wholeTranscript')}</a></p>
    </article>
  );
}

/** The context notes at the words that were found: their paragraphs, or the second itself. */
function notesFor(delivery: LibEntry, f: Find) {
  const segments = segmentsOf(str(delivery.data, 'transcript'));
  const inside = new Set(f.passage.filter((p) => p.inside && p.at !== null).map((p) => p.at));
  return correctionsOf(delivery.data).filter((c) => {
    if (!isContext(c) || c.proposed) return false;
    const i = placeOf(c, segments);
    return i !== null && (inside.has(segments[i]!.at) || (segments[i]!.at === null && f.passage.some((p) => p.inside && p.pieces.map((x) => x.text).join('') === segments[i]!.text)));
  });
}

/** What is not the same, in words — the colours say it only a second time. */
function Differences({ find: f }: { find: Find }) {
  const t = useT();
  const say = (words: readonly string[]): string => words.map((word) => t('sentence.quoted', { word })).join(', ');
  const lines: ReactNode[] = [];
  if (f.answer === 'similar' || f.near + f.missing.length + f.extra.length > 0) lines.push(<li key="n" data-sentence-counts={`${f.same}/${f.near}/${f.missing.length}/${f.words}`}>{t('sentence.diff.counts', { count: f.words, here: f.same + f.near })}{f.near > 0 && <> {t('sentence.diff.near', { count: f.near })}</>}</li>);
  if (f.missing.length > 0) lines.push(<li key="m" data-sentence-missing="">{t('sentence.diff.missing', { words: say(f.missing) })}</li>);
  if (f.extra.length > 0) lines.push(<li key="e" data-sentence-extra="">{t('sentence.diff.extra', { words: say(f.extra) })}</li>);
  f.cuts.forEach((c, i) => lines.push(<li key={`c${i}`} className="sq-cut-line" data-sentence-cut={c.words}><strong>{t('sentence.diff.cut', { count: c.words })}</strong> <q>{c.text}</q>{c.at !== null && <> {t('sentence.diff.goesOn', { time: timeText(c.at) })}</>}</li>));
  if (f.turned.length > 0) lines.push(<li key="t" data-sentence-turned="">{t('sentence.diff.turned', { words: say(f.turned) })}</li>);
  return lines.length === 0 ? null : <ul className="sq-diff">{lines}</ul>;
}

function Listen({ delivery, from, openFile }: { delivery: LibEntry; from: number | null; openFile: OpenFile }) {
  const player = usePlayer(delivery.data);
  const seek = useCallback((s: number) => { player.seek(s); }, [player]);
  const has = hasRecording(delivery);
  return (
    <div className="sq-listen">
      {has && <SermonPlayer data={delivery.data} player={player} openFile={openFile} from={from} />}
      <RecordingGaps data={delivery.data} {...(has ? { onSeek: seek } : {})} />
    </div>
  );
}

/* Leaving the account (core/leaving.ts). */
forgetOnLeaving(() => {
  kept.clear();
});
