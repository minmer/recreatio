/**
 * EIN KAZANIE LESEN UND HÖREN (2026-12-20) — für den Besucher und, dieselbe Zeichnung, als Vorschau vor dem Veröffentlichen.
 *
 * <code>
 *   Kopf            Titel, Tag, Czytania, Tags (jeder ein Weg zur gefilterten Liste), die Stelle in der Struktur
 *   Nagranie        Player und Transkript, die Zeiten springen; Berichtigungen stehen an ihrer Stelle im Transkript
 *   Konspekt        worum es ging
 *   Berichtigungen  alle, mit dem Weg zu ihrer Stelle
 *   Gemeinsames     was für die ganze Struktur gilt — gezeichnet als ihres, nicht als seines
 *   Materialien · Paralleles · der vorbereitete Text (zugeklappt) · Fussnoten und Quellen · weiter in der Struktur
 * </code>
 *
 * Die Fussnoten zählen über alles hinweg in genau dieser Reihenfolge (`countNotes` vor dem Zeichnen).
 */

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import { useT, type T } from '../../core/i18n';
import { bibliography, workBehind } from '../../library/libraryCite';
import { CORRECTION_KINDS, ids, isWithheld, itemsOf, MATERIAL_KINDS, ownTitle, PARALLEL_KINDS, str, TERM_KINDS, type EntryData, type LibEntry } from '../../library/libraryKinds';
import { parseMarkup, type Block } from '../../library/libraryMarkup';
import { Blocks, countNotes, MarkupLinks, NoteList, Segs, type MarkupLinkTo, type Notes } from '../../library/markupView';
import { mediaOf } from '../../library/music';
import { toast } from '../../ui/dialogs';
import { dateWords, planOf, secondsOf, timeText } from '../sermon';
import { OpenedEntry } from '../TextArticle';
import { PlanSection } from '../SermonParts';
import { litDayName } from './litDay';
import type { Room, RoomFilter } from './room';
import { SermonPlayer, tracksOf, usePlayer, type OpenFile } from './SermonPlayer';
import { aroundOf, audienceLabel, correctionsOf, kindLabel, sameReading, sharedAt, variantName, type Correction, type Sermon, type SharedPart } from './sermonModel';
import { placeOf, segmentsOf } from './transcript';

type MediaRef = NonNullable<ReturnType<typeof mediaOf>>;

/** Wohin ein Schritt auf dieser Seite führt. */
export interface SermonWays {
  readonly open: (sermonId: string) => void;
  readonly filter: (patch: Partial<RoomFilter>) => void;
  readonly delivery: (deliveryId: string) => void;
  /** Die Adresse dieses Kazanie — mit einer Stelle im Nagranie; ohne (Vorschau): kein Link zum Weitergeben. */
  readonly link?: (at: number | null) => string;
}

const labelOf = (list: readonly { readonly value: string; readonly label: string }[], value: string): string => list.find((x) => x.value === value)?.label ?? '';
const hasRecordingHere = (data: EntryData): boolean => tracksOf(data).length > 0;
const titleOf = (id: string | null | undefined, room: Room): string => (id === null || id === undefined ? '' : room.sermons.find((s) => s.id === id)?.title ?? '');

/** „6:12" aus einer Adresse oder Sekunden. */
export const momentOf = (raw: string | null): number | null => (raw === null || raw === '' ? null : /^\d+$/.test(raw) ? Number(raw) : secondsOf(raw));

export function SermonPage({ sermon, room, openFile, ways, prefix, deliveryId = null, startAt = null, heading = 'h2' }: {
  sermon: Sermon;
  room: Room;
  openFile: OpenFile;
  ways: SermonWays;
  prefix: string;
  deliveryId?: string | null;
  startAt?: number | null;
  heading?: 'h1' | 'h2';
}) {
  const t = useT();
  const { look } = room;
  const revision = look.revision ?? 0;
  const d = sermon.text.data;
  const delivery = sermon.deliveries.find((x) => x.id === deliveryId) ?? sermon.main;
  const said = delivery?.data ?? d;
  const file = useCallback((ref: MediaRef) => openFile(room.fileOf(ref)), [openFile, room]);
  const player = usePlayer(said);
  const [time, setTime] = useState<number | null>(startAt);
  const [opened, setOpened] = useState<LibEntry | null>(null);
  useEffect(() => { setOpened(null); }, [sermon.id]);
  /* Ein Link auf eine Stelle: das Nagranie wird geholt und beginnt dort (eine fremde Seite öffnet sich nie von selbst). */
  const asked = useRef('');
  const hosted = tracksOf(said).some((x) => x.file !== null);
  const seekTo = player.seek;
  useEffect(() => {
    const key = `${sermon.id}:${startAt ?? ''}`;
    if (startAt === null || asked.current === key || !hosted) return;
    asked.current = key;
    seekTo(startAt);
  }, [sermon.id, startAt, hosted, seekTo]);

  const shared = useMemo(() => {
    const seen = new Set<string>();
    return sermon.places.flatMap((p) => sharedAt(p, look)).filter((s) => { if (seen.has(s.id)) return false; seen.add(s.id); return true; });
  }, [sermon, look]);
  const corrections = useMemo(() => correctionsOf(said), [said]);

  /* EINMAL gelesen: die Fussnoten hängen an genau diesen Bäumen — in der Reihenfolge der Seite. */
  const parsed = useMemo(() => {
    const segments = segmentsOf(str(said, 'transcript'));
    return {
      segments, transcript: segments.map((s) => parseMarkup(s.text)), konspekt: parseMarkup(str(d, 'konspekt')), corrections: corrections.map((c) => parseMarkup(c.right)),
      shared: shared.map((s) => ({ part: s, intro: parseMarkup(s.intro), konspekt: parseMarkup(s.konspekt), terms: s.terms.map((x) => parseMarkup(x.says)), materials: s.materials.map((m) => parseMarkup(str(m, 'note'))) })),
      materials: itemsOf(d, 'materials').map((m) => parseMarkup(str(m, 'note'))),
      plan: planOf(d).map((point) => ({ point, blocks: parseMarkup(point.text) })), body: parseMarkup(str(d, 'body')), further: parseMarkup(str(d, 'further'))
    };
  }, [said, d, corrections, shared]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const notes = useMemo(() => countNotes([
    ...parsed.transcript, parsed.konspekt, ...parsed.corrections, ...parsed.shared.flatMap((s) => [s.intro, s.konspekt, ...s.terms, ...s.materials]),
    ...parsed.materials, ...parsed.plan.map((p) => p.blocks), parsed.body, parsed.further
  ], look), [parsed, look, revision]);
  const sources = useMemo(() => {
    const named = [...itemsOf(d, 'materials'), ...shared.flatMap((s) => s.materials)].flatMap((m) => ids(m, 'ref')).map((id) => workBehind(look.get(id), look)).filter((w): w is LibEntry => w !== undefined);
    return bibliography([...notes.works, ...named], look);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [notes, look, d, shared, revision]);

  const placed = useMemo(() => corrections.map((c) => placeOf(c, parsed.segments)), [corrections, parsed]);
  const canJump = hasRecordingHere(said);
  const seek = canJump ? (seconds: number) => { player.seek(seconds); } : undefined;
  const links = useMemo<MarkupLinkTo>(() => ({ open: (e) => { if (e.kind === 'text' && room.has(e.id)) ways.open(e.id); else setOpened(e); } }), [room, ways]);
  const copy = (at: number | null) => {
    const href = ways.link?.(at);
    if (href === undefined) return;
    void navigator.clipboard?.writeText(href).then(() => toast(at === null ? t('sermons.page.linkCopied') : t('sermons.page.momentCopied', { time: timeText(at) }), { kind: 'ok' }), () => toast(href));
  };
  const H = heading;
  const day = sermon.litDay === '' ? '' : litDayName(sermon.litDay, sermon.litTitle);
  const draw = (blocks: readonly Block[], numbered: Notes | null = notes): ReactNode => <Blocks blocks={blocks} look={look} notes={numbered} prefix={prefix} />;
  const summary = str(said, 'summary') || str(d, 'summary');

  return (
    <MarkupLinks.Provider value={links}>
      <article className="lib-article sm-page" data-sermon={sermon.id}>
        <header className="lib-article-head">
          <PlaceLines sermon={sermon} room={room} ways={ways} />
          <H className="lib-title">{sermon.title || t('common.untitled')}</H>
          {str(d, 'subtitle') !== '' && <p className="lib-subtitle">{str(d, 'subtitle')}</p>}
          <p className="lib-meta">{[str(said, 'date') === '' ? '' : dateWords(str(said, 'date'), t.lang), str(said, 'occasion') || sermon.occasion, str(said, 'place') || sermon.where].filter((x) => x !== '').join(' · ')}</p>
          <Marks sermon={sermon} day={day} ways={ways} />
          {sermon.deliveries.length > 1 && (
            <label className="sm-which">
              <span>{t('sermons.page.which')}</span>
              <select value={delivery?.id ?? ''} onChange={(e) => ways.delivery(e.target.value)}>
                {sermon.deliveries.map((x) => <option key={x.id} value={x.id}>{[str(x.data, 'date') === '' ? t('scriptorium.sermon.noDate') : dateWords(str(x.data, 'date'), t.lang), str(x.data, 'place')].filter(Boolean).join(' · ')}</option>)}
              </select>
            </label>
          )}
        </header>

        {(canJump || parsed.segments.length > 0) && (
          <section className="sm-said" aria-label={t('sermons.page.said')} data-sermon-part="recording">
            <SermonPlayer data={said} player={player} openFile={file} onTime={setTime} />
            {ways.link !== undefined && (
              <p className="sm-links">
                <button type="button" className="wk-link-btn" onClick={() => copy(null)}>{t('sermons.page.copyLink')}</button>
                {canJump && time !== null && time > 0 && <button type="button" className="wk-link-btn" onClick={() => copy(Math.floor(time))}>{t('sermons.page.copyMoment', { time: timeText(Math.floor(time)) })}</button>}
              </p>
            )}
            {parsed.segments.length > 0 && (
              <Transcript segments={parsed.segments} draw={(i) => draw(parsed.transcript[i]!)} corrections={corrections} placed={placed} right={(i) => draw(parsed.corrections[i]!, null)} now={time} onSeek={seek} t={t} />
            )}
          </section>
        )}

        {parsed.konspekt.length > 0 ? (
          <section className="sm-part" data-sermon-part="konspekt">
            <h3 className="lib-section">{t('sermons.page.konspekt')}</h3>
            <div className="lib-body">{draw(parsed.konspekt)}</div>
          </section>
        ) : summary !== '' && (
          <section className="sm-part" data-sermon-part="konspekt"><h3 className="lib-section">{t('sermons.page.summary')}</h3><p>{summary}</p></section>
        )}

        {corrections.length > 0 && (
          <section className="sm-part sm-corrections" data-sermon-part="corrections">
            <h3 className="lib-section">{t('sermons.page.corrections')}</h3>
            <ul>
              {corrections.map((c, i) => (
                <li key={c.id}>
                  <p className="sm-correction-head">
                    {c.at !== null && (seek === undefined ? <span className="lib-mark-time">{timeText(c.at)}</span>
                      : <button type="button" className="lib-mark-time" onClick={() => seek(c.at!)} aria-label={t('scriptorium.sermon.playFrom', { time: timeText(c.at) })}>▶ {timeText(c.at)}</button>)}
                    {c.kind !== '' && <span className="sm-correction-kind">{labelOf(CORRECTION_KINDS, c.kind)}</span>}
                    {c.quote !== '' && <q>{c.quote}</q>}
                  </p>
                  {c.was !== '' && <p className="sm-was">{c.was}</p>}
                  <div className="sm-right">{draw(parsed.corrections[i]!)}</div>
                </li>
              ))}
            </ul>
          </section>
        )}

        {parsed.shared.map((s) => (
          <SharedSection key={s.part.id} part={s.part} t={t} openFile={file} room={room} ways={ways}
            intro={s.intro.length > 0 ? draw(s.intro) : null} konspekt={s.konspekt.length > 0 ? draw(s.konspekt) : null} term={(i) => draw(s.terms[i]!)} note={(i) => draw(s.materials[i]!)} />
        ))}

        {itemsOf(d, 'materials').length > 0 && (
          <section className="sm-part" data-sermon-part="materials">
            <h3 className="lib-section">{t('sermons.page.materials')}</h3>
            <Materials items={itemsOf(d, 'materials')} room={room} ways={ways} openFile={file} note={(i) => draw(parsed.materials[i]!)} />
          </section>
        )}

        <Parallels sermon={sermon} room={room} ways={ways} />

        {(parsed.plan.length > 0 || parsed.body.length > 0 || parsed.further.length > 0) && (
          <details className="sm-part sm-prepared" data-sermon-part="prepared" open={parsed.segments.length === 0 && !canJump}>
            <summary className="lib-section">{t('sermons.page.prepared')}</summary>
            {parsed.plan.length > 0 && <PlanSection points={parsed.plan} look={look} notes={notes} prefix={prefix} delivery={null} />}
            {parsed.body.length > 0 && <div className="lib-body">{draw(parsed.body)}</div>}
            {parsed.further.length > 0 && <div className="lib-further">{draw(parsed.further)}</div>}
          </details>
        )}

        {opened !== null && <OpenedEntry entry={opened} look={look} prefix={`${prefix}op-`} onClose={() => setOpened(null)} />}
        <NoteList notes={notes} prefix={prefix} />
        {sources.length > 0 && (
          <section className="lib-sources" data-sermon-part="sources">
            <h3 className="lib-section">{t('scriptorium.article.sources')}</h3>
            <ul>
              {sources.map(({ work, segs }) => (
                <li key={work.id}><Segs segs={segs} />{!isWithheld(work) && <> <button type="button" className="src-jump" onClick={() => setOpened(work)}>{t('librarySource.openSource')}</button></>}</li>
              ))}
            </ul>
          </section>
        )}
        <MoveBar sermon={sermon} room={room} ways={ways} />
      </article>
    </MarkupLinks.Provider>
  );
}

/* -- Kopf ------------------------------------------------------------------------------------------------ */

/** „Rekolekcje … › Tag 2 von 4" — jede Struktur, in der das Kazanie steht. */
function PlaceLines({ sermon, room, ways }: { sermon: Sermon; room: Room; ways: SermonWays }) {
  const t = useT();
  return (
    <>
      {sermon.places.map((p) => {
        const at = aroundOf(p, room.look, room.has).position;
        return (
          <p key={p.node.id} className="lib-eyebrow sm-place">
            <button type="button" className="sm-way" onClick={() => ways.filter({ series: p.model.project.id })}>{str(p.model.project.data, 'title') || t('common.untitled')}</button>
            {at !== null && <> › {t('sermons.page.position', { level: at.level || t('sermons.page.part'), index: at.index, count: at.count })}{at.node.title !== '' && at.node.title !== sermon.title ? `: ${at.node.title}` : ''}</>}
          </p>
        );
      })}
    </>
  );
}

function Marks({ sermon, day, ways }: { sermon: Sermon; day: string; ways: SermonWays }) {
  const t = useT();
  const mark = (key: string, label: string, patch: Partial<RoomFilter>) => <button key={key} type="button" className="ui-tag" onClick={() => ways.filter(patch)}>{label}</button>;
  return (
    <div className="sm-marks" role="group" aria-label={t('sermons.page.tags')}>
      {day !== '' && mark('day', day, { day: sermon.litDay })}
      {sermon.litCycle !== '' && mark('cycle', t('sermons.page.cycle', { cycle: sermon.litCycle }), { cycle: sermon.litCycle })}
      {sermon.readings.split(/;\s*/).filter((r) => r.trim() !== '').map((r) => mark(`r-${r}`, r.trim(), { bible: r.trim() }))}
      {sermon.kinds.map((k) => mark(`k-${k}`, kindLabel(k), { kind: k }))}
      {sermon.audience.map((k) => mark(`a-${k}`, audienceLabel(k), { audience: k }))}
      {sermon.topics.map((k) => mark(`t-${k}`, k, { topic: k.toLowerCase() }))}
    </div>
  );
}

/* -- Transkript -------------------------------------------------------------------------------------------- */

function Transcript({ segments, draw, corrections, placed, right, now, onSeek, t }: {
  segments: readonly { readonly at: number | null }[];
  draw: (i: number) => ReactNode;
  corrections: readonly Correction[];
  placed: readonly (number | null)[];
  right: (i: number) => ReactNode;
  now: number | null;
  onSeek?: (seconds: number) => void;
  t: T;
}) {
  const box = useRef<HTMLDivElement | null>(null);
  let current = -1;
  if (now !== null) segments.forEach((s, i) => { if (s.at !== null && s.at <= now) current = i; });
  /* Der Absatz, der gerade klingt, bleibt im Fenster des Transkripts — die Seite selbst bewegt sich nie. */
  useEffect(() => {
    const el = box.current;
    const row = el?.querySelector<HTMLElement>('[data-now]');
    if (el === null || row === null || row === undefined) return;
    if (row.offsetTop < el.scrollTop || row.offsetTop + row.offsetHeight > el.scrollTop + el.clientHeight) el.scrollTo({ top: Math.max(0, row.offsetTop - 24), behavior: 'smooth' });
  }, [current]);
  return (
    <div className="sm-transcript" data-sermon-part="transcript">
      <h3 className="lib-section">{t('sermons.page.transcript')}</h3>
      <div className="sm-transcript-box lib-body" ref={box} tabIndex={0} role="region" aria-label={t('sermons.page.transcript')}>
        {segments.map((s, i) => (
          <div key={i} className={i === current ? 'sm-seg is-now' : 'sm-seg'} {...(i === current ? { 'data-now': '' } : {})}>
            {s.at !== null && (onSeek === undefined ? <span className="lib-mark-time">{timeText(s.at)}</span>
              : <button type="button" className="lib-mark-time" onClick={() => onSeek(s.at!)} aria-label={t('scriptorium.sermon.playFrom', { time: timeText(s.at) })}>{timeText(s.at)}</button>)}
            <div className="sm-seg-text">
              {draw(i)}
              {corrections.map((c, j) => placed[j] === i && (
                <aside key={c.id} className="sm-fix" data-sermon-fix={c.id}>
                  <span className="sm-correction-kind">{t('sermons.page.correction')}</span>
                  {c.was !== '' && <p className="sm-was">{c.was}</p>}
                  <div className="sm-right">{right(j)}</div>
                </aside>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/* -- Gemeinsames -------------------------------------------------------------------------------------------- */

function SharedSection({ part, intro, konspekt, term, note, room, ways, openFile, t }: {
  part: SharedPart;
  intro: ReactNode;
  konspekt: ReactNode;
  term: (i: number) => ReactNode;
  note: (i: number) => ReactNode;
  room: Room;
  ways: SermonWays;
  openFile: OpenFile;
  t: T;
}) {
  return (
    <section className="sm-part sm-shared" data-sermon-shared={part.id} data-sermon-part="shared">
      <p className="sm-shared-of">{part.kind === 'project' ? t('sermons.page.sharedWhole') : t('sermons.page.sharedPart')}</p>
      <h3 className="lib-section">{part.title || t('common.untitled')}</h3>
      {part.readings !== '' && <p className="lib-readings"><span>{t('scriptorium.article.readings')}</span> {part.readings}</p>}
      {intro !== null && <div className="lib-body">{intro}</div>}
      {konspekt !== null && <><h4 className="lib-h">{t('sermons.page.konspekt')}</h4><div className="lib-body">{konspekt}</div></>}
      {part.terms.length > 0 && (
        <dl className="sm-terms">
          {part.terms.map((x, i) => <div key={x.term}><dt>{x.term}{labelOf(TERM_KINDS, x.kind) !== '' && <small> {labelOf(TERM_KINDS, x.kind)}</small>}</dt><dd>{term(i)}</dd></div>)}
        </dl>
      )}
      {part.materials.length > 0 && <><h4 className="lib-h">{t('sermons.page.materials')}</h4><Materials items={part.materials} room={room} ways={ways} openFile={openFile} note={note} /></>}
    </section>
  );
}

/* -- Materialien --------------------------------------------------------------------------------------------- */

function Materials({ items, room, ways, openFile, note }: { items: readonly Record<string, unknown>[]; room: Room; ways: SermonWays; openFile: OpenFile; note: (i: number) => ReactNode }) {
  return (
    <ul className="sm-materials">
      {items.map((m, i) => (
        <li key={str(m, 'id') || i}>
          <Material item={m} room={room} ways={ways} openFile={openFile} />
          {str(m, 'note') !== '' && <div className="sm-material-note">{note(i)}</div>}
        </li>
      ))}
    </ul>
  );
}

function Material({ item, room, ways, openFile }: { item: Record<string, unknown>; room: Room; ways: SermonWays; openFile: OpenFile }) {
  const t = useT();
  const file = mediaOf(item.file);
  const picture = file !== null && (file.mime ?? '').startsWith('image');
  const [shown, setShown] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!picture || file === null) return undefined;
    let alive = true;
    openFile(file).then((url) => { if (alive) { setShown(url); setFailed(url === null); } }, () => { if (alive) setFailed(true); });
    return () => { alive = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [file?.file, picture, openFile]);
  const target = room.look.get(ids(item, 'ref')[0] ?? '');
  const url = str(item, 'url').trim();
  const source = target !== undefined && target.kind !== 'text';
  /* Bei einer Quelle sagt ihre Angabe den Titel schon — ein eigener Name steht davor, wenn er etwas anderes sagt. */
  const own = str(item, 'label').trim();
  const name = source && target !== undefined && own === ownTitle(target, room.look) ? '' : own || (source ? '' : target !== undefined ? ownTitle(target, room.look) : file?.name ?? url);
  const kind = labelOf(MATERIAL_KINDS, str(item, 'kind'));
  const open = () => {
    if (file === null) return;
    void openFile(file).then((blob) => {
      if (blob === null) { setFailed(true); return; }
      const a = document.createElement('a');
      a.href = blob;
      a.download = file.name ?? name;
      a.click();
    }, () => setFailed(true));
  };
  return (
    <>
      {kind !== '' && <span className="sm-material-kind">{kind}</span>}{' '}
      {/^https?:\/\//i.test(url) ? <a href={url} target="_blank" rel="noreferrer noopener">{name} ↗</a>
        : target?.kind === 'text' && room.has(target.id) ? <button type="button" className="sm-way" onClick={() => ways.open(target.id)}>{name}</button>
        : file !== null && !picture ? <button type="button" className="sm-way" onClick={open}>{name} ↓</button>
        : name !== '' && <span>{name}</span>}
      {/* Eine Quelle: ihre Angabe, auch wenn der Eintrag selbst nicht zu lesen ist. */}
      {source && target !== undefined && <>{name !== '' && ' — '}<SourceLine entry={target} locator={str(item, 'locator')} room={room} /></>}
      {picture && shown !== null && <img className="sm-picture" src={shown} alt={name} loading="lazy" />}
      {failed && <span className="wk-error">{t('sermons.page.fileFailed')}</span>}
    </>
  );
}

function SourceLine({ entry, locator, room }: { entry: LibEntry; locator: string; room: Room }) {
  const work = workBehind(entry, room.look);
  const line = work === undefined ? undefined : bibliography([work], room.look)[0];
  if (line === undefined) return null;
  const at = locator.trim() || (entry.kind === 'quote' ? str(entry.data, 'locator') : '');
  return <span className="sm-source"><Segs segs={line.segs} />{at === '' ? '' : `, ${at}`}</span>;
}

/* -- Paralleles und der Weg in der Struktur --------------------------------------------------------------------- */

/** Was er selbst nennt — und andere Kazania zur selben Stelle der Schrift, gerechnet. */
function Parallels({ sermon, room, ways }: { sermon: Sermon; room: Room; ways: SermonWays }) {
  const t = useT();
  const named = itemsOf(sermon.text.data, 'parallels').flatMap((p) => ids(p, 'ref').filter(room.has).map((id) => ({ id, relation: labelOf(PARALLEL_KINDS, str(p, 'relation')), note: str(p, 'note') })));
  const known = new Set([sermon.id, ...named.map((n) => n.id)]);
  const reading = sameReading(sermon, room.sermons).filter((s) => !known.has(s.id)).slice(0, 8);
  if (named.length + reading.length === 0) return null;
  const row = (id: string, says: string, note = '') => {
    const s = room.sermons.find((x) => x.id === id);
    return s === undefined ? null : (
      <li key={`${id}-${says}`}>
        <span className="sm-material-kind">{says}</span>{' '}
        <button type="button" className="sm-way" onClick={() => ways.open(id)}>{s.title || t('common.untitled')}</button>{' '}
        <span className="lib-meta">{[s.date === '' ? '' : dateWords(s.date, t.lang), note].filter(Boolean).join(' · ')}</span>
      </li>
    );
  };
  return (
    <section className="sm-part" data-sermon-part="parallels">
      <h3 className="lib-section">{t('sermons.page.parallels')}</h3>
      <ul className="sm-materials">
        {named.map((n) => row(n.id, n.relation, n.note))}
        {reading.map((s) => row(s.id, s.date < sermon.date ? t('sermons.page.sameReadingEarlier') : t('sermons.page.sameReadingLater')))}
      </ul>
    </section>
  );
}

function MoveBar({ sermon, room, ways }: { sermon: Sermon; room: Room; ways: SermonWays }) {
  const t = useT();
  if (sermon.places.length === 0) return null;
  return (
    <nav className="sm-moves" aria-label={t('sermons.page.inStructure')}>
      {sermon.places.map((p) => {
        const a = aroundOf(p, room.look, room.has);
        const back = a.previous?.text ?? null;
        const next = a.next?.text ?? null;
        return (
          <div key={p.node.id} className="sm-moves-one">
            <p><button type="button" className="sm-way" onClick={() => ways.filter({ series: p.model.project.id })}>{t('sermons.page.whole', { title: str(p.model.project.data, 'title') || t('common.untitled') })}</button></p>
            {(back !== null || next !== null) && (
              <p className="sm-moves-row">
                {back !== null && <button type="button" className="sm-move is-back" onClick={() => ways.open(back)}><small>{t('sermons.page.previous')}</small> ‹ {titleOf(back, room) || t('common.untitled')}</button>}
                {next !== null && <button type="button" className="sm-move is-next" onClick={() => ways.open(next)}><small>{t('sermons.page.next')}</small> {titleOf(next, room) || t('common.untitled')} ›</button>}
              </p>
            )}
            {a.sameStep.length > 0 && (
              <p className="sm-moves-row">
                <span>{t('sermons.page.otherAudience')}</span>
                {a.sameStep.map((n) => <button key={n.id} type="button" className="ui-tag" onClick={() => ways.open(n.text!)}>{variantName({ model: p.model, node: n }) || titleOf(n.text, room)}</button>)}
              </p>
            )}
          </div>
        );
      })}
    </nav>
  );
}
