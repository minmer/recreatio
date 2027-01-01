/**
 * THE SHELF (2026-12-25, package 6) — the Library shows what is finished, from every Scriptorium I read and the Libraries beside
 * them: on top one search; four entrances (Temat, Dzień, Dla kogo, Droga), each with one line, none without content; then the
 * shelves as they are (the list of collections). A Library with only books looks as it always did (`shelf.any`).
 *
 * <code>
 *   #/workspace/library/polka/szukaj/&lt;words&gt;            finished things, then the workshop, then books and sources (and full texts)
 *   #/workspace/library/polka/temat[/&lt;library&gt;/&lt;node&gt;]    my questions; a question: chapters with ▶, sermons, booklets, articles
 *   #/workspace/library/polka/dzien[/&lt;day&gt; | /kalendarz]  today and Sunday first, the year; a day with its years side by side
 *   #/workspace/library/polka/dla-kogo[/&lt;library&gt;/&lt;node | a:audience&gt;]
 *   #/workspace/library/polka/droga[/&lt;filter&gt;]            the places of service; series · booklets · articles · films
 *   #/workspace/library/polka/spiewniki                  2026-12-27 — the finished songbooks; each opens its own page
 * </code>
 *
 *   #/workspace/library/polka/zdanie                    2026-12-26 — the same search, mode „a sentence" (`sermons/sentence/`): first what
 *                                                       everybody reads, then my own circles, each a list of its own; the words are in no address
 *
 * Every row opens the same page as in the Scriptorium (`itemHref`, `sermonPath`), under the same address.
 */

import { lazy, Suspense, useMemo, useState, type FormEvent, type ReactNode } from 'react';

import { useT, type T } from '../../core/i18n';
import { saveBlob } from '../../core/platform';
import { viewPath } from '../../routes';
import { toast } from '../../ui/dialogs';
import { kindOf, str, type LibEntry } from '../libraryKinds';
import type { LibraryStore } from '../libraryStore';
import { readManifest, readPart, searchParts, TEXT_KIND, type TextHit } from '../sourceText';
import { dateWords, timeText } from '../../scriptorium/sermon';
import { itemHref, ItemRow } from '../../scriptorium/sermons/home/HomeBits';
import { HomeDroga } from '../../scriptorium/sermons/home/HomeDroga';
import { hitHref } from '../../scriptorium/sermons/home/HomeSearch';
import { calendarOf, type ArchiveItem } from '../../scriptorium/sermons/home/homeModel';
import { fold } from '../../scriptorium/sermons/transcript';
import { litDayName } from '../../scriptorium/sermons/litDay';
import { sermonPath } from '../../scriptorium/sermons/modes';
import { withMoment } from '../../scriptorium/sermons/page/pageModel';
import { audienceLabel } from '../../scriptorium/sermons/sermonModel';
import type { Room } from '../../scriptorium/sermons/room';
import type { SentenceSource } from '../../scriptorium/sermons/sentence/sentence';
import { SentenceCheck, type SentenceGroup } from '../../scriptorium/sermons/sentence/SentenceCheck';
import { circleGroup, findHref, fromSermon, publicRoom } from '../../scriptorium/sermons/sentence/sources';
import { openedLibraryRow } from '../library';
import { latexFileName, textToLatex } from '../../scriptorium/latex';
import { LearnHere } from '../../cogita/learnHere/LearnHere';
import { useIssues } from '../../cogita/boards/useIssues';
import {
  audiencesOf, bookHits, dayGroups, DROGA_FILTERS, drogaItems, entranceLines, firstDays, indexOf, isDrogaFilter, isEntrance, playable, questionPage, questionsOf, shelfSearch, themesOf,
  type DayGroup, type DrogaFilter, type Entrance, type EntranceLine, type ShelfPart, type Theme
} from './shelfModel';
import { todayIso, type Shelf } from './useShelf';
import { OWN_WORKS } from '../own/address';
import { VersionsLink } from '../versions/VersionsLink';
import { useTrial } from '../../core/trials';
import { Loading } from '../../ui/Loading';

/* 2026-12-31 — my own works, each with what has become of it (`library/own/`): behind the switch of the new sources. */
const OwnWorks = lazy(() => import('../own/OwnWorks'));
const SongbookHits = lazy(() => import('./SongbookHits').then((m) => ({ default: m.SongbookHits })));
import { WHERE, WhereIsWhat } from './WhereIsWhat';

export const SHELF = 'polka';
/** The mode „a sentence" of the one search. */
export const SENTENCE = 'zdanie';
export const shelfPath = (...trail: readonly string[]): string => viewPath('library', SHELF, ...trail);

/* -- On top of the Library -------------------------------------------------------------------------------------------------------- */

function lineWords(line: EntranceLine, t: T): string {
  const w = line.words;
  switch (line.entrance) {
    case 'temat': return w.topics !== undefined ? t('shelf.line.tematTopics', { count: Number(w.topics) }) : t('shelf.line.temat', { count: Number(w.questions), filled: Number(w.filled) });
    case 'dzien': return Number(w.today) > 0 ? t('shelf.line.dzienToday', { count: Number(w.days), today: Number(w.today) }) : t('shelf.line.dzien', { count: Number(w.days) });
    case 'dla-kogo': return w.audiences !== undefined ? t('shelf.line.dlaKogoAudiences', { count: Number(w.audiences) }) : t('shelf.line.dlaKogo', { count: Number(w.occasions) });
    case 'spiewniki': return t('shelf.line.spiewniki', { count: Number(w.songbooks) });
    default: return Number(w.stations) > 0 ? t('shelf.line.droga', { count: Number(w.stations), texts: Number(w.texts) }) : t('shelf.line.drogaNone', { count: Number(w.texts) });
  }
}

/** One search and the entrances, on top of the list of collections. Nothing when nothing is finished. */
export function ShelfTop({ shelf }: { shelf: Shelf }) {
  const t = useT();
  const lines = useMemo(() => entranceLines(shelf.parts, todayIso(), shelf.dayOf), [shelf.parts, shelf.dayOf]);
  const own = useTrial('sources');
  if (!shelf.any) return null;
  return (
    <section className="shelf-top" aria-label={t('shelf.label')} data-shelf="">
      <SearchBar words="" />
      <ul className="lib-libraries shelf-entrances">
        {lines.map((line) => (
          <li key={line.entrance}>
            <a className="lib-library" href={shelfPath(line.entrance)} data-shelf-entrance={line.entrance}>
              <span className="lib-library-name">{t(`shelf.entrance.${line.entrance}`)}</span>
              <span className="lib-library-meta">{lineWords(line, t)}</span>
            </a>
          </li>
        ))}
        {own && <li><a className="lib-library" href={shelfPath(OWN_WORKS)} data-shelf-entrance={OWN_WORKS}><span className="lib-library-name">{t('ownWorks.title')}</span><span className="lib-library-meta">{t('ownWorks.line')}</span></a></li>}
      </ul>
    </section>
  );
}

/** The two modes of the one search. */
function SearchMode({ now }: { now: 'words' | 'sentence' }) {
  const t = useT();
  return (
    <nav className="wk-seg sh-mode" aria-label={t('sentence.mode.label')} data-search-mode={now}>
      {([['words', 'szukaj'], ['sentence', SENTENCE]] as const).map(([mode, path]) => (
        <a key={mode} className={mode === now ? 'wk-seg-opt wk-seg-on' : 'wk-seg-opt'} aria-current={mode === now ? 'page' : undefined} href={shelfPath(path)}>{t(`sentence.mode.${mode}`)}</a>
      ))}
    </nav>
  );
}

function SentencePage({ shelf }: { shelf: Shelf }) {
  const t = useT();
  const { parts, storeOf } = shelf;
  const { open, mine } = useMemo(() => {
    const rooms = new Map<string, Room>();
    const own: SentenceGroup[] = [];
    for (const p of parts) {
      const store = storeOf(p.libraryId);
      if (store === undefined) continue;
      if (openedLibraryRow(p.libraryId)?.areaPublic === true) rooms.set(p.libraryId, publicRoom(store)); else own.push(circleGroup(p, store));
    }
    const of = (s: SentenceSource): Room | undefined => rooms.get(s.libraryId ?? '');
    const group: SentenceGroup = {
      key: 'open', sources: [...rooms].flatMap(([id, room]) => room.sermons.map((s) => fromSermon(s, id))),
      look: (s) => of(s)?.look ?? storeOf(s.libraryId ?? '')!, openFile: (s) => (ref) => storeOf(s.libraryId ?? '')?.openFile(of(s)?.fileOf(ref) ?? ref) ?? Promise.resolve(null),
      /* an edition is opened where its text lies */
      href: (f) => findHref(storeOf(f.source.libraryId ?? '')?.homeOf(f.source.id)?.libraryId ?? f.source.libraryId ?? '', f)
    };
    return { open: group, mine: own };
  }, [parts, storeOf]);
  return (
    <div className="sh-body" data-shelf-sentence="">
      <SearchMode now="sentence" />
      <p className="wk-lede">{t('sentence.lede')}</p>
      <SentenceCheck open={open} mine={mine} opening={shelf.opening} keep="shelf" prefix="shz-" />
    </div>
  );
}

function SearchBar({ words }: { words: string }) {
  const t = useT();
  const [query, setQuery] = useState(words);
  const go = (e: FormEvent) => { e.preventDefault(); if (query.trim() !== '') window.location.hash = shelfPath('szukaj', query.trim()); };
  return (
    <form className="sh-search-bar" role="search" onSubmit={go}>
      <input type="search" value={query} placeholder={t('shelf.search.placeholder')} aria-label={t('shelf.search.label')} onChange={(e) => setQuery(e.target.value)} />
      <button type="submit" className="wk-btn wk-btn-small">{t('shelf.search.go')}</button>
    </form>
  );
}

/* -- The pages behind it ---------------------------------------------------------------------------------------------------------- */

export function ShelfPage({ shelf, trail }: { shelf: Shelf; trail: readonly string[] }) {
  const t = useT(), own = useTrial('sources');
  const lines = useMemo(() => entranceLines(shelf.parts, todayIso(), shelf.dayOf), [shelf.parts, shelf.dayOf]);
  const [first, ...rest] = trail;
  const entrance: Entrance | 'szukaj' = isEntrance(first) ? first : 'szukaj';
  /* 2026-12-25 (package 8) — the help page „Gdzie co jest" */
  if (first === WHERE) return <div className="sh-home shelf" data-shelf-page={WHERE}><p className="sh-crumbs"><a href={viewPath('library')}>{t('library.list.title')}</a></p><WhereIsWhat /></div>;
  if (first === OWN_WORKS && own) return <div className="sh-home shelf" data-shelf-page={OWN_WORKS}><p className="sh-crumbs"><a href={viewPath('library')}>{t('library.list.title')}</a></p>{shelf.opening && shelf.parts.length === 0 ? <p className="wk-lede">{t('shelf.opening')}</p> : <Suspense fallback={<Loading label={t('common.loading')} />}><OwnWorks /></Suspense>}</div>;
  if (first === SENTENCE) return <div className="sh-home shelf" data-shelf-page={SENTENCE}><p className="sh-crumbs"><a href={viewPath('library')}>{t('library.list.title')}</a></p><SentencePage shelf={shelf} /></div>;
  return (
    <div className="sh-home shelf" data-shelf-page={entrance}>
      <p className="sh-crumbs"><a href={viewPath('library')}>{t('library.list.title')}</a></p>
      {entrance !== 'szukaj' && <SearchBar words="" />}
      {lines.length > 0 && (
        <nav className="wk-seg sh-entries" aria-label={t('shelf.entrances')}>
          {lines.map((l) => (
            <a key={l.entrance} className={l.entrance === entrance ? 'wk-seg-opt wk-seg-on' : 'wk-seg-opt'} aria-current={l.entrance === entrance ? 'page' : undefined} href={shelfPath(l.entrance)} title={lineWords(l, t)}>
              {t(`shelf.entrance.${l.entrance}`)}
            </a>
          ))}
        </nav>
      )}
      {shelf.opening && shelf.parts.length === 0 ? <p className="wk-lede">{t('shelf.opening')}</p>
        : entrance === 'temat' ? <IndexEntrance shelf={shelf} entrance="theme" route="temat" arg={rest} />
        : entrance === 'dla-kogo' ? <IndexEntrance shelf={shelf} entrance="occasion" route="dla-kogo" arg={rest} />
        : entrance === 'dzien' ? <DayEntrance shelf={shelf} arg={rest} />
        : entrance === 'droga' ? <WayEntrance shelf={shelf} filter={isDrogaFilter(rest[0]) ? rest[0] : 'all'} />
        : entrance === 'spiewniki' ? <ul className="sh-rows" data-shelf-songbooks="">{shelf.parts.flatMap((p) => p.songbooks.map((b) => bookLink(p, b, t)))}</ul>
        : <SearchPage key={rest[0] ?? ''} shelf={shelf} words={rest[0] ?? ''} />}
      <p className="sh-links"><a className="wk-link" href={shelfPath(WHERE)} data-shelf-where-link="">{t('shelf.where')}</a></p>
    </div>
  );
}

/** A finished songbook. */
const bookLink = (part: ShelfPart, book: LibEntry, t: T) => (
  <li key={book.id}>
    <a className="sh-row" href={viewPath('scriptorium', part.libraryId, book.id)}>
      <span className="sh-row-title">{str(book.data, 'title') || t('common.untitled')}</span>
      <span className="sh-row-meta">{part.name}</span>
    </a>
  </li>
);

/* -- One row of actions ------------------------------------------------------------------------------------------------------------ */

/** Only those that fit: read, listen, print, quote. (New version: the workshop; learn: joint 9.) */
function ThingActions({ part, item, store }: { part: ShelfPart; item: ArchiveItem; store: LibraryStore | undefined }) {
  const t = useT();
  const play = playable(item);
  const printable = item.entry.kind === 'text' && (str(item.entry.data, 'body') !== '' || Array.isArray(item.entry.data.plan));
  const quote = async () => {
    const text = `[[${item.title || t('common.untitled')}|${item.id}]]`;
    try { await navigator.clipboard.writeText(text); toast(t('shelf.actions.quoted'), { kind: 'ok' }); } catch { toast(text); }
  };
  return (
    <p className="sh-links shelf-actions" data-shelf-actions={item.id}>
      <a className="wk-link" href={itemHref(part.libraryId, item)}>{t('shelf.actions.read')}</a>
      {play !== null && <a className="wk-link" href={withMoment(sermonPath(part.libraryId, item.id, 'transkrypt', null, play.id), 0)} data-shelf-play={play.id}>{t('shelf.actions.listen')}</a>}
      {printable && store !== undefined && (
        <button type="button" className="wk-link-btn" onClick={() => void saveBlob(new Blob([textToLatex(item.entry, store)], { type: 'application/x-tex' }), latexFileName(item.entry))}>{t('shelf.actions.print')}</button>
      )}
      <button type="button" className="wk-link-btn" onClick={() => void quote()}>{t('shelf.actions.quote')}</button>
    </p>
  );
}

function Rows({ shelf, part, items, actions = false }: { shelf: Shelf; part: ShelfPart; items: readonly ArchiveItem[]; actions?: boolean }) {
  const look = shelf.lookOf(part);
  return (
    <ul className="sh-rows">
      {items.map((i) => (
        <li key={i.id}>
          <ItemRow desk={look} item={i} />
          {actions && <ThingActions part={part} item={i} store={shelf.storeOf(part.libraryId)} />}
          {actions && <VersionsLink entryId={i.id} />}
        </li>
      ))}
    </ul>
  );
}

const Section = ({ title, children, count }: { title: string; count: number; children: ReactNode }) => (count === 0 ? null : (
  <section className="sh-section"><h2 className="sh-sub">{title}</h2>{children}</section>
));

/* -- Temat and Dla kogo -------------------------------------------------------------------------------------------------------------- */

/** 2026-12-25 — how many themes show before „all" (about one phone screen). */
const THEMES_FIRST = 24;

/**
 * 2026-12-25 — TEMAT WITHOUT AN INDEX: the themes the texts carry, the most used first. A filter narrows them by the folded
 * word („oltarz" finds „ołtarz"); without a filter only the first ones show, the rest behind one button.
 */
function ThemeList({ themes, route, many }: { themes: readonly { readonly part: ShelfPart; readonly theme: Theme }[]; route: 'temat' | 'dla-kogo'; many: boolean }) {
  const t = useT();
  const [filter, setFilter] = useState('');
  const [all, setAll] = useState(false);
  const wanted = fold(filter).trim();
  const hits = wanted === '' ? themes : themes.filter(({ theme }) => fold(theme.title).includes(wanted));
  const shown = wanted !== '' || all ? hits : hits.slice(0, THEMES_FIRST);
  return (
    <div className="sh-body">
      {themes.length > THEMES_FIRST && (
        <label className="wk-field sh-theme-filter">
          <span className="wk-label">{t('shelf.themes.filter')}</span>
          <input className="wk-input" type="search" value={filter} onChange={(e) => setFilter(e.target.value)} data-shelf-theme-filter="" />
        </label>
      )}
      {shown.length === 0 ? <p className="wk-empty">{t('shelf.none')}</p> : (
        <ul className="sh-rows" data-shelf-themes={themes.length}>
          {shown.map(({ part: p, theme }) => (
            <li key={`${p.libraryId}:${theme.key}`}>
              <a className="sh-row" href={shelfPath(route, p.libraryId, `t:${theme.key}`)}>
                <span className="sh-row-title">{theme.title}</span>
                <span className="sh-row-meta">{[t('shelf.count', { count: theme.count }), many ? p.name : ''].filter((x) => x !== '').join(' · ')}</span>
              </a>
            </li>
          ))}
        </ul>
      )}
      {wanted === '' && !all && hits.length > THEMES_FIRST && (
        <button type="button" className="wk-btn" onClick={() => setAll(true)} data-shelf-themes-all="">{t('shelf.themes.all', { count: hits.length })}</button>
      )}
    </div>
  );
}

function IndexEntrance({ shelf, entrance, route, arg }: { shelf: Shelf; entrance: 'theme' | 'occasion'; route: 'temat' | 'dla-kogo'; arg: readonly string[] }) {
  const t = useT();
  const [libraryId, nodeId] = arg;
  const part = shelf.parts.find((p) => p.libraryId === libraryId);
  const texts = useMemo(() => (entrance === 'theme' ? shelf.parts.flatMap((p) => [...p.finished, ...p.explanations]) : []), [entrance, shelf.parts]);
  const issues = useIssues(texts);
  if (part !== undefined && nodeId !== undefined && nodeId.startsWith('a:')) {
    const audience = audiencesOf(part).find((a) => a.value === nodeId.slice(2));
    return (
      <div className="sh-body">
        <p className="sh-crumbs"><a href={shelfPath(route)}>{t(`shelf.entrance.${route}`)}</a></p>
        <h1 className="wk-h1">{audienceLabel(nodeId.slice(2))}</h1>
        {audience === undefined ? <p className="wk-empty">{t('shelf.none')}</p> : <Rows shelf={shelf} part={part} items={audience.items} actions />}
      </div>
    );
  }
  if (part !== undefined && nodeId !== undefined && nodeId.startsWith('t:')) {
    const theme = themesOf(part, issues).find((x) => x.key === nodeId.slice(2));
    return (
      <div className="sh-body" data-shelf-theme={nodeId.slice(2)}>
        <p className="sh-crumbs"><a href={shelfPath(route)}>{t(`shelf.entrance.${route}`)}</a></p>
        <h1 className="wk-h1">{theme?.title ?? (nodeId.startsWith('t:@') ? '' : nodeId.slice(2))}</h1>
        {theme?.issue !== undefined && <p><a className="wk-link" href={viewPath('knowledge', theme.issue.library, 'tablice', 'z', theme.issue.id)} data-shelf-issue="">{t('sermonHome.topics.answers')}</a></p>}
        {theme === undefined ? <p className="wk-empty">{t('shelf.none')}</p> : <>
          <Section title={t('shelf.question.chapters')} count={theme.explanations.length}><Rows shelf={shelf} part={part} items={theme.explanations} /></Section>
          <Section title={t('shelf.question.sermons')} count={theme.sermons.length}><Rows shelf={shelf} part={part} items={theme.sermons} /></Section>
          <Section title={t('shelf.question.booklets')} count={theme.booklets.length}><Rows shelf={shelf} part={part} items={theme.booklets} /></Section>
          <Section title={t('shelf.question.articles')} count={theme.articles.length}><Rows shelf={shelf} part={part} items={theme.articles} /></Section>
        </>}
      </div>
    );
  }
  const model = part === undefined ? undefined : indexOf(part, entrance);
  const page = part === undefined || model === undefined || nodeId === undefined ? null : questionPage(part, model, nodeId);
  if (part !== undefined && page !== null) {
    const look = shelf.lookOf(part);
    return (
      <div className="sh-body" data-shelf-question={page.node.id}>
        <p className="sh-crumbs"><a href={shelfPath(route)}>{t(`shelf.entrance.${route}`)}</a></p>
        <h1 className="wk-h1">{page.node.title || t('common.untitled')}</h1>
        {page.intro !== '' && <p className="sh-intro">{page.intro}</p>}
        <Section title={t('shelf.question.chapters')} count={page.chapters.length}>
          <ol className="sh-rows shelf-chapters">
            {page.chapters.map((c) => (
              <li key={c.node.id} data-shelf-chapter={c.node.id}>
                {c.item === null ? <p className="sh-row shelf-empty"><span className="sh-row-title">{c.node.title || t('common.untitled')}</span><span className="sh-row-meta">{t('shelf.question.notYet')}</span></p>
                  : <ItemRow desk={look} item={c.item} label={c.node.title} />}
                {c.item !== null && <ThingActions part={part} item={c.item} store={shelf.storeOf(part.libraryId)} />}
              </li>
            ))}
          </ol>
        </Section>
        <Section title={t('shelf.question.sermons')} count={page.sermons.length}><Rows shelf={shelf} part={part} items={page.sermons} /></Section>
        <Section title={t('shelf.question.booklets')} count={page.booklets.length}><Rows shelf={shelf} part={part} items={page.booklets} /></Section>
        <Section title={t('shelf.question.articles')} count={page.articles.length}><Rows shelf={shelf} part={part} items={page.articles} /></Section>
        {page.about.length > 0 && <LearnHere about={page.about} />}
      </div>
    );
  }
  /* The list: the questions (or occasions) of every index; Dla kogo without an index: the audiences. */
  const lists = shelf.parts.map((p) => ({ part: p, model: indexOf(p, entrance) }));
  const withIndex = lists.filter((x) => x.model !== undefined);
  if (withIndex.length === 0 && entrance === 'occasion') {
    const groups = shelf.parts.flatMap((p) => audiencesOf(p).map((a) => ({ part: p, ...a })));
    return groups.length === 0 ? <p className="wk-empty">{t('shelf.none')}</p> : (
      <ul className="sh-rows" data-shelf-audiences={groups.length}>
        {groups.map((g) => (
          <li key={`${g.part.libraryId}:${g.value}`}>
            <a className="sh-row" href={shelfPath(route, g.part.libraryId, `a:${g.value}`)}>
              <span className="sh-row-title">{audienceLabel(g.value)}</span>
              <span className="sh-row-meta">{[t('shelf.count', { count: g.items.length }), shelf.parts.length > 1 ? g.part.name : ''].filter((x) => x !== '').join(' · ')}</span>
            </a>
          </li>
        ))}
      </ul>
    );
  }
  if (withIndex.length === 0) {
    const each = shelf.parts.flatMap((p) => themesOf(p, issues).map((theme) => ({ part: p, theme })));
    const themes = [...each.filter((x) => x.theme.issue !== undefined), ...each.filter((x) => x.theme.issue === undefined)];
    return themes.length === 0 ? <p className="wk-empty">{t('shelf.none')}</p> : <ThemeList themes={themes} route={route} many={shelf.parts.length > 1} />;
  }
  const asked = shelf.parts.flatMap((p) => themesOf(p, issues).filter((x) => x.issue !== undefined).map((theme) => ({ part: p, theme })));
  return (
    <div className="sh-body">
      {asked.length > 0 && <ThemeList themes={asked} route={route} many={shelf.parts.length > 1} />}
      {withIndex.map(({ part: p, model: m }) => (
        <section key={p.libraryId} className="sh-section">
          {withIndex.length > 1 && <h2 className="sh-sub">{str(m!.project.data, 'title') || p.name}</h2>}
          <ol className="sh-rows" data-shelf-questions={m!.roots.length}>
            {questionsOf(p, m!).map(({ node, count }) => (
              <li key={node.id}>
                <a className="sh-row" href={shelfPath(route, p.libraryId, node.id)} data-shelf-to-question={node.id}>
                  <span className="sh-row-title">{node.title || t('common.untitled')}</span>
                  <span className="sh-row-meta">{count === 0 ? t('shelf.question.notYet') : t('shelf.count', { count })}</span>
                </a>
              </li>
            ))}
          </ol>
        </section>
      ))}
    </div>
  );
}

/* -- Dzień ---------------------------------------------------------------------------------------------------------------------------- */

const partOfItem = (shelf: Shelf, id: string): ShelfPart | undefined => shelf.parts.find((p) => p.finished.some((i) => i.id === id));

function YearsBeside({ shelf, group }: { shelf: Shelf; group: DayGroup }) {
  const t = useT();
  return (
    <div className="shelf-years" data-shelf-years={group.years.length}>
      {group.years.map((y) => (
        <section key={y.year} className="shelf-year">
          <h3 className="sh-year-name">{y.year === '' ? t('sermonHome.row.noDate') : y.year}</h3>
          <ul className="sh-rows">
            {y.items.map((i) => { const p = partOfItem(shelf, i.id)!; return <li key={i.id}><ItemRow desk={shelf.lookOf(p)} item={i} /></li>; })}
          </ul>
        </section>
      ))}
    </div>
  );
}

function DayEntrance({ shelf, arg }: { shelf: Shelf; arg: readonly string[] }) {
  const t = useT();
  const groups = useMemo(() => dayGroups(shelf.parts), [shelf.parts]);
  const firsts = useMemo(() => firstDays(todayIso(), shelf.dayOf), [shelf.dayOf]);
  const liturgy = shelf.liturgy[0];
  const hours = (date: string) => (liturgy === undefined ? null : <a className="wk-link" href={viewPath('library', liturgy.libraryId, 'calendar', date)} data-shelf-hours={date}>{t('shelf.day.hours')}</a>);
  if (arg[0] === 'kalendarz') return <ByDate shelf={shelf} />;
  if (arg[0] !== undefined && arg[0] !== '') {
    const group = groups.find((g) => g.day === arg[0]);
    const latest = group?.years[0]?.items[0]?.date ?? '';
    return (
      <div className="sh-body" data-shelf-day={arg[0]}>
        <p className="sh-crumbs"><a href={shelfPath('dzien')}>{t('shelf.entrance.dzien')}</a></p>
        <h1 className="wk-h1">{litDayName(arg[0], group?.years[0]?.items[0]?.sermon?.litTitle ?? '', t.lang)}</h1>
        {latest !== '' && <p className="sh-links">{hours(latest)}</p>}
        {group === undefined ? <p className="wk-empty">{t('shelf.none')}</p> : <YearsBeside shelf={shelf} group={group} />}
      </div>
    );
  }
  return (
    <div className="sh-body">
      <p className="sh-links"><a className="wk-link" href={shelfPath('dzien', 'kalendarz')} data-shelf-by-date="">{t('shelf.day.byDate')}</a></p>
      {firsts.map((f, n) => {
        const group = groups.find((g) => g.day === f.day);
        return (
          <section key={f.day} className="sh-section" data-shelf-first={f.day}>
            <h2 className="sh-sub">{t(n === 0 && f.date === todayIso() ? 'shelf.day.today' : 'shelf.day.sunday', { day: litDayName(f.day, '', t.lang), date: dateWords(f.date, t.lang) })}</h2>
            <p className="sh-links">{hours(f.date)}</p>
            {group === undefined ? <p className="wk-empty">{t('shelf.day.nothing')}</p> : <YearsBeside shelf={shelf} group={group} />}
          </section>
        );
      })}
      <section className="sh-section">
        <h2 className="sh-sub">{t('shelf.day.year')}</h2>
        <ul className="sh-rows" data-shelf-days={groups.length}>
          {groups.map((g) => (
            <li key={g.day}>
              <a className="sh-row" href={shelfPath('dzien', g.day)} data-shelf-to-day={g.day}>
                <span className="sh-row-title">{litDayName(g.day, g.years[0]?.items[0]?.sermon?.litTitle ?? '', t.lang)}</span>
                <span className="sh-row-meta">{[t('shelf.count', { count: g.count }), g.years.map((y) => y.year).filter((y) => y !== '').join(' · ')].join(' · ')}</span>
              </a>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

/** The calendar by date: each day that has something, the newest first. */
function ByDate({ shelf }: { shelf: Shelf }) {
  const t = useT();
  const months = useMemo(() => calendarOf(shelf.parts.flatMap((p) => p.finished)), [shelf.parts]);
  return (
    <div className="sh-body">
      <p className="sh-crumbs"><a href={shelfPath('dzien')}>{t('shelf.entrance.dzien')}</a></p>
      {months.map((m) => (
        <details key={m.month} className="sh-year" open={months.indexOf(m) === 0}>
          <summary><span className="sh-year-name">{dateWords(`${m.month}-01`, t.lang).replace(/^1\s/, '')}</span> <span className="lib-meta">{t('shelf.count', { count: m.count })}</span></summary>
          <ul className="sh-rows">
            {m.days.flatMap((d) => d.entries).map((e) => { const p = partOfItem(shelf, e.item.id)!; return <li key={`${e.item.id}-${e.item.date}`}><ItemRow desk={shelf.lookOf(p)} item={e.item} /></li>; })}
          </ul>
        </details>
      ))}
    </div>
  );
}

/* -- Droga ---------------------------------------------------------------------------------------------------------------------------- */

function WayEntrance({ shelf, filter }: { shelf: Shelf; filter: DrogaFilter }) {
  const t = useT();
  const parts = shelf.parts.filter((p) => p.stations.length > 0 || p.finished.length > 0);
  return (
    <div className="sh-body">
      <nav className="wk-seg" aria-label={t('shelf.way.filters')}>
        {DROGA_FILTERS.map((f) => (
          <a key={f} className={f === filter ? 'wk-seg-opt wk-seg-on' : 'wk-seg-opt'} aria-current={f === filter ? 'page' : undefined} href={shelfPath('droga', f === 'all' ? '' : f)} data-shelf-way-filter={f}>{t(`shelf.way.${f}`)}</a>
        ))}
      </nav>
      {parts.map((p) => (
        <section key={p.libraryId} className="sh-section">
          {parts.length > 1 && <h2 className="sh-sub">{p.name}</h2>}
          <HomeDroga desk={shelf.lookOf(p)} items={drogaItems(p, filter)} structures={filter === 'all' || filter === 'series' ? p.structures : []} />
        </section>
      ))}
    </div>
  );
}

/* -- One search ----------------------------------------------------------------------------------------------------------------------- */

function SearchPage({ shelf, words }: { shelf: Shelf; words: string }) {
  const t = useT();
  const found = useMemo(() => shelfSearch(words, shelf.parts), [words, shelf.parts]);
  const books = useMemo(() => bookHits(words, shelf.books), [words, shelf.books]);
  const [full, setFull] = useState<{ busy: boolean; hits: readonly { store: LibraryStore; work: string; hit: TextHit }[] | null }>({ busy: false, hits: null });
  const deep = async () => {
    setFull({ busy: true, hits: null });
    const out: { store: LibraryStore; work: string; hit: TextHit }[] = [];
    for (const store of shelf.books) {
      for (const m of store.all().filter((e) => e.kind === TEXT_KIND)) {
        const manifest = readManifest(m.data);
        const opened = await store.heavyMany(manifest.parts.map((p) => p.id));
        const parts = manifest.parts.flatMap((p, i) => { const e = opened[i]; return e === null || e === undefined ? [] : [{ part: p, data: readPart(e.data) }]; });
        for (const hit of searchParts(parts, words, 20)) out.push({ store, work: manifest.work, hit });
        if (out.length >= 60) break;
      }
    }
    setFull({ busy: false, hits: out });
  };
  const hasTexts = shelf.books.some((s) => s.all().some((e) => e.kind === TEXT_KIND));
  const hitRow = (h: { part: ShelfPart; hit: (typeof found.finished)[number]['hit'] }, i: number) => (
    <li key={`${h.hit.item.id}-${i}`} className="sh-hit">
      <a className="sh-row" href={hitHref(h.part.libraryId, h.hit)} data-hit-where={h.hit.where}>
        <span className="sh-row-title">{h.hit.item.title || t('common.untitled')}</span>
        <span className="sh-hit-where">{h.hit.where === 'transcript' && h.hit.at !== null ? t('sermonHome.search.atTime', { time: timeText(h.hit.at) }) : t(`sermonHome.search.where.${h.hit.where}`)}</span>
        <span className="sh-hit-snippet">{h.hit.snippet}</span>
      </a>
    </li>
  );
  const bookRow = ({ entry: e, store }: { entry: LibEntry; store: LibraryStore }) => (
    <li key={e.id}>
      <a className="sh-row" href={viewPath('library', store.libraryId, e.id)}>
        <span className="sh-row-title">{store.title(e) || str(e.data, 'title')}</span>
        <span className="sh-row-meta">{kindOf(e.kind)?.label ?? e.kind}</span>
      </a>
    </li>
  );
  const nothing = found.finished.length === 0 && found.workshop.length === 0 && books.length === 0;
  return (
    <div className="sh-body" data-shelf-search={words}>
      <SearchMode now="words" />
      <SearchBar words={words} />
      {words.trim() === '' ? <p className="wk-empty">{t('shelf.search.hint')}</p> : (
        <>
          {shelf.parts.some((p) => p.songbooks.length > 0) ? <Suspense fallback={null}><SongbookHits parts={shelf.parts} words={words} none={nothing} /></Suspense>
            : nothing && <p className="wk-empty">{t('shelf.search.none')}</p>}
          <Section title={t('shelf.search.finished')} count={found.finished.length}><ul className="sh-hits" data-shelf-hits="finished">{found.finished.map(hitRow)}</ul></Section>
          <Section title={t('shelf.search.workshop')} count={found.workshop.length}><ul className="sh-hits" data-shelf-hits="workshop">{found.workshop.map(hitRow)}</ul></Section>
          <Section title={t('shelf.search.books')} count={books.length}><ul className="sh-rows" data-shelf-hits="books">{books.map(bookRow)}</ul></Section>
          {hasTexts && full.hits === null && (
            <p className="sh-links"><button type="button" className="wk-btn wk-btn-line wk-btn-small" disabled={full.busy} onClick={() => void deep()} data-shelf-deep="">{full.busy ? t('shelf.search.opening') : t('shelf.search.fullTexts')}</button></p>
          )}
          {full.hits !== null && (
            <section className="sh-section">
              <h2 className="sh-sub">{t('shelf.search.inTexts')}</h2>
              {full.hits.length === 0 ? <p className="wk-empty">{t('shelf.search.none')}</p> : (
                <ul className="sh-hits" data-shelf-hits="texts">
                  {full.hits.map((h, i) => (
                    <li key={`${h.hit.part.id}-${h.hit.index}-${i}`} className="sh-hit">
                      <a className="sh-row" href={viewPath('library', h.store.libraryId, h.work, 'tekst', h.hit.loc)}>
                        <span className="sh-row-title">{(() => { const w = h.store.get(h.work); return w === undefined ? h.hit.part.label : h.store.title(w); })()}</span>
                        <span className="sh-hit-where">{h.hit.loc}</span>
                        <span className="sh-hit-snippet">{h.hit.snippet}</span>
                      </a>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}
        </>
      )}
    </div>
  );
}
