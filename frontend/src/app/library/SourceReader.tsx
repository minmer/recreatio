/**
 * 2026-10-24 — DER CZYTNIK: der Text eines Werks, zum Lesen und Zitieren.
 *
 * <code>
 *   #/workspace/library/&lt;bibliothek&gt;/&lt;werk&gt;/tekst                der Anfang
 *   #/workspace/library/&lt;bibliothek&gt;/&lt;werk&gt;/tekst/&lt;stelle&gt;       genau dort („J 21,15-17", „nr 24", „s. 45")
 * </code>
 *
 * Links das Verzeichnis der Teile, in der Mitte der Teil — Stellen am Rand, Seitenwechsel im
 * Fluss, Fussnoten mit Sprung. Oben: zu einer Stelle springen, im ganzen Text suchen (die Teile
 * werden dafür geholt), eine andere Ausgabe daneben stellen (ausgerichtet an den Stellen der
 * Struktur — Verse, Nummern, Paragraphen sind in jeder Ausgabe dieselben). Wer Text markiert,
 * bekommt „Dodaj cytat" mit genau dieser Stelle.
 *
 * Gelesen wird nur, was dieser Leser lesen darf: die Texte kommen aus den Bibliotheken, die er
 * offen hat, und ein Teil wird mit dem Schlüssel seines Bereichs geöffnet.
 */

import { lazy, Suspense, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';

import { hasTex, type TexMacros } from '../core/tex';
import { trialOn, useTrial } from '../core/trials';
import { Loading } from '../ui/Loading';
import { useT } from '../core/i18n';
import { selectedText, TexMacrosContext, useTexApi } from '../ui/tex/Tex';
import { viewPath } from '../routes';
import { containerPath, type OpenLibrary } from './library';
import { kindOf, type LibEntry } from './libraryKinds';
import { loadedStores, type Entry, type LibraryStore } from './libraryStore';
import { overlap, parsePlace, type Span } from './locations';
import { SourceFlow, TextRefsContext, type TextRefs } from './SourceBlocks';
import { ReaderAnchors } from './LibraryKnowledge';
import { finderOf, openPart } from './sourceFind';
import {
  alignEditions, editionsOf, findBlocks, labelBlocks, labelPart, pageRangeLabel, placeInManifest, placeOptions, readPart, searchParts, selectionLocator, textOptions, textsOfWork,
  type ManifestPart, type PartData, type SourceBlock, type TextHit, type TextManifest, type WorkText
} from './sourceText';
import { looksLikeLabel } from './textLabels';
import { wordSpans } from './words';
import { PassageButton } from './passage/PassageButton';
import { blockAddress, readBlockAddress } from './figures/context';
import { ClosedText, partArrived } from './rights/ClosedText';
import { PASSAGE_KIND } from './passage/kinds';

const NO_MACROS: TexMacros = {};

const FindClosed = lazy(() => import('./rights/FindClosed').then((m) => ({ default: m.FindClosed })));
const FiguresIn = lazy(() => import('./figures/FiguresIn').then((m) => ({ default: m.FiguresIn })));

/** Die Blöcke, die eine Stelle meint: ein Label („Twierdzenie 2.3", „(2.4)") oder eine Stelle der Struktur, sonst Seiten. */
function blocksAt(blocks: readonly SourceBlock[], at: string, manifest: TextManifest): number[] {
  const byLabel = looksLikeLabel(at) ? labelBlocks(blocks, at) : [];
  if (byLabel.length > 0) return byLabel;
  const found = findBlocks(blocks, parsePlace(at, manifest.scheme, placeOptions(manifest.edition)), manifest.scheme, manifest.edition);
  return found.length > 0 ? found : labelBlocks(blocks, at);
}

export function SourceReader({ store, library, workId, at, writable }: {
  store: LibraryStore;
  library: OpenLibrary;
  workId: string;
  /** Die Stelle aus der Adresse. */
  at: string;
  /** Bibliotheken, in die ein Zitat gehen kann. */
  writable: readonly OpenLibrary[];
}) {
  const work = store.get(workId);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const texts = useMemo(() => textsOfWork(finderOf(store), workId), [store, store.revision, workId]);
  const [textId, setTextId] = useState<string | null>(null);
  const t = useT();
  const text = texts.find((x) => x.entry.id === textId) ?? texts[0];

  if (work === undefined) return <p className="wk-empty">{t('librarySource.reader.noWork')} <a href={viewPath('library', library.libraryId)}>{t('librarySource.reader.backToLibrary')}</a></p>;
  const title = kindOf('work')!.title(work.data, store);
  const back = containerPath((work as Entry).libraryId ?? library.libraryId, work.id);
  if (text === undefined) {
    return (
      <div className="src-reader">
        <a className="wk-link" href={back}>← {title}</a>
        <p className="wk-empty">{t('librarySource.reader.noText')}</p>
      </div>
    );
  }
  return (
    <div className="src-reader">
      <header className="src-head">
        <a className="wk-link" href={back}>← {title}</a>
        <h1 className="wk-h1">{title}</h1>
        {texts.length > 1 && (
          <label className="wk-field">
            <span>{t('librarySource.reader.text')}</span>
            <select value={text.entry.id} onChange={(e) => setTextId(e.target.value)}>
              {texts.map((x, i) => <option key={x.entry.id} value={x.entry.id}>{t('librarySource.reader.textN', { n: i + 1, parts: t('librarySource.box.parts', { count: x.manifest.parts.length }) })}</option>)}
            </select>
          </label>
        )}
        {text.manifest.edition.note !== undefined && <p className="lib-row-meta">{text.manifest.edition.note}</p>}
      </header>
      <Reading key={text.entry.id} store={store} library={library} work={work} text={text} at={at} writable={writable} />
    </div>
  );
}

function Reading({ store, library, work, text, at, writable }: {
  store: LibraryStore;
  library: OpenLibrary;
  work: LibEntry;
  text: WorkText;
  at: string;
  writable: readonly OpenLibrary[];
}) {
  const { manifest } = text;
  const t = useT();
  const textLibrary = (text.entry as Entry).libraryId ?? library.libraryId;
  const here = (locator?: string) => viewPath('library', textLibrary, work.id, 'tekst', ...(locator === undefined || locator === '' ? [] : [locator]));
  /* 2026-12-31 — one block of a part, for a place that has no name (a figure without a label, a formula that does not draw). */
  const atBlock = useMemo(() => readBlockAddress(at), [at]);
  const atPlace = useMemo(() => (at === '' || atBlock !== null ? null : placeInManifest(manifest, at)), [manifest, at, atBlock]);
  const [chosen, setChosen] = useState<string | null>(null);
  const [focus, setFocus] = useState<readonly number[] | null>(null);
  useEffect(() => { setChosen(null); setFocus(null); }, [at]);
  const part = manifest.parts.find((p) => p.id === chosen) ?? manifest.parts.find((p) => p.id === atBlock?.part) ?? atPlace?.part ?? manifest.parts[0];

  /* 2026-12-31 — the pictures of the text (behind the switch): its own library holds them. A text corrected from here is drawn anew. */
  const pictures = useTrial('sources');
  const homeStore = useMemo(() => (store.libraryId === textLibrary ? store : loadedStores().find((s) => s.libraryId === textLibrary)), [store, textLibrary]);
  const version = pictures && part !== undefined ? homeStore?.heavyVersion(part.id) ?? 0 : 0;

  const [data, setData] = useState<PartData | null | undefined>(undefined);
  useEffect(() => {
    let alive = true;
    if (part === undefined) { setData(null); return undefined; }
    setData(undefined);
    void openPart(store, part.id).then((entry) => { if (alive) setData(entry === null ? null : readPart(entry.data)); });
    return () => { alive = false; };
  }, [store, part?.id, version]); // eslint-disable-line react-hooks/exhaustive-deps

  /* 2026-11-01 — ein Text mit Wzory: KaTeX gleich mit dem Teil holen, und erst zeichnen, wenn es da ist (sonst blitzte LaTeX auf). */
  /* The count was made at the import; a text from before 2026-12-31 may hold formulas it did not know yet (an index glued to its word). */
  const withTex = useMemo(() => manifest.parts.some((p) => (p.formulas ?? 0) > 0) || (data?.blocks.some((b) => hasTex(b.text ?? '') || (b.items ?? []).some((i) => hasTex(i))) ?? false), [manifest, data]);
  const katex = useTexApi(withTex);

  const hits = useMemo(() => {
    if (data === null || data === undefined) return new Set<number>();
    if (focus !== null) return new Set(focus);
    if (at === '' || chosen !== null) return new Set<number>();
    if (atBlock !== null) return new Set(atBlock.index < data.blocks.length ? [atBlock.index] : []);
    return new Set(blocksAt(data.blocks, at, manifest));
  }, [data, at, atBlock, chosen, focus, manifest]);

  /* 2026-11-01 — ein Verweis {{ref …}}: in diesem Teil springt er hin, in einem anderen öffnet er ihn an der Stelle. */
  const refs = useMemo<TextRefs>(() => ({
    where: (label) => (data != null && labelBlocks(data.blocks, label).length > 0 ? 'here' : labelPart(manifest, label) !== undefined ? 'there' : null),
    open: (label) => {
      const inPart = data == null ? [] : labelBlocks(data.blocks, label);
      if (inPart.length > 0) { setFocus(inPart); return; }
      window.location.hash = here(label);
    }
  }), [data, manifest]); // eslint-disable-line react-hooks/exhaustive-deps

  /* Zur ersten getroffenen Stelle rollen, sobald der Teil da ist. */
  const prefix = `src-${part?.id ?? 'x'}-`;
  useEffect(() => {
    const first = [...hits].sort((a, b) => a - b)[0];
    if (first === undefined) return;
    document.getElementById(`${prefix}b-${first}`)?.scrollIntoView({ block: 'center' });
  }, [hits, prefix]);

  const [go, setGo] = useState(atBlock === null ? at : '');
  const submitGo = (e: FormEvent) => { e.preventDefault(); window.location.hash = here(go.trim()); };

  /* -- Daneben: eine andere Ausgabe ------------------------------------------------------- */
  const editions = useMemo(() => editionsOf(store, work).map((e) => ({ work: e, texts: textsOfWork(finderOf(store), e.id) })).filter((e) => e.texts.length > 0),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [store, store.revision, work]);
  const [besideId, setBesideId] = useState('');
  const beside = editions.find((e) => e.work.id === besideId);

  if (part === undefined) return <p className="wk-empty">{t('librarySource.reader.noParts')}</p>;
  const at0 = manifest.parts.indexOf(part);
  const before = at0 > 0 ? manifest.parts[at0 - 1] : undefined;
  const after = at0 >= 0 ? manifest.parts[at0 + 1] : undefined;
  const pick = (p: ManifestPart) => { setChosen(p.id); setFocus(null); window.scrollTo({ top: 0 }); };
  const homeRow = writable.find((l) => l.libraryId === textLibrary);
  const flow = data == null ? null : <SourceFlow blocks={data.blocks} prefix={prefix} hits={hits} />;
  const labelled = manifest.parts.some((p) => (p.labels ?? []).length > 0);
  return (
    <TexMacrosContext.Provider value={manifest.edition.macros ?? NO_MACROS}>
    <TextRefsContext.Provider value={refs}>
    <div className="src-layout">
      <nav className="src-toc" aria-label={t('librarySource.reader.tocLabel')}>
        <h2 className="lib-box-h">{t('librarySource.reader.toc')}</h2>
        <ol>
          {manifest.parts.map((p) => (
            <li key={p.id}>
              <button type="button" className={p.id === part.id ? 'src-toc-item is-on' : 'src-toc-item'} aria-current={p.id === part.id ? 'true' : undefined}
                onClick={() => { setChosen(p.id); setFocus(null); }}>
                <span>{p.label}</span>
                <span className="src-toc-meta">{[p.first !== undefined ? `${p.first}${p.last !== undefined && p.last !== p.first ? ` – ${p.last}` : ''}` : '', pageRangeLabel(p.pages)].filter((x) => x !== '').join(' · ')}</span>
              </button>
            </li>
          ))}
        </ol>
      </nav>

      <div className="src-main">
        <div className="src-tools">
          <form className="src-go" onSubmit={submitGo}>
            <input value={go} onChange={(e) => setGo(e.target.value)} placeholder={manifest.scheme === 'bible' ? 'J 21,15' : labelled ? t('librarySource.reader.goLabelled') : manifest.scheme === 'pages' ? 's. 45' : t('librarySource.reader.goPlace')} aria-label={t('librarySource.reader.goLabel')} />
            <button type="submit" className="wk-btn wk-btn-quiet">{t('librarySource.reader.go')}</button>
          </form>
          <TextSearch store={store} manifest={manifest} onPick={(hit) => { setChosen(hit.part.id); setFocus([hit.index]); }} />
          {editions.length > 0 && (
            <label className="src-beside">
              <span>{t('librarySource.reader.beside')}</span>
              <select value={besideId} onChange={(e) => setBesideId(e.target.value)}>
                <option value="">{t('librarySource.reader.otherEdition')}</option>
                {editions.map((e) => <option key={e.work.id} value={e.work.id}>{kindOf('work')!.title(e.work.data, store)}</option>)}
              </select>
            </label>
          )}
        </div>
        {atPlace !== null && atPlace.status !== 'found' && chosen === null && <p className="wk-note">„{at}”: {atPlace.why}</p>}
        {atPlace !== null && atPlace.status === 'found' && atPlace.why !== '' && chosen === null && <p className="wk-note">{atPlace.why}</p>}
        {/* 2026-10-25 (Wywód) — die Wejścia z Biblioteki, die diesen Teil berühren (aus lesbaren Bazy wiedzy, nichts gespeichert). */}
        <ReaderAnchors store={store} work={work} part={part} scheme={manifest.scheme} />
        <h2 className="src-part-h">{part.label}</h2>
        {data === undefined || (withTex && katex === undefined) ? <Loading lines={4} label={data === undefined ? t('librarySource.reader.opening') : t('librarySource.reader.typesetting')} />
          : data === null && !partArrived(part.id) ? <ClosedText work={work} look={store} locator={at} {...(work === undefined ? {} : { find: <Suspense fallback={null}><FindClosed work={work} passages={store.ofKind(PASSAGE_KIND)} locator={at} /></Suspense> })} />
          : data === null ? <p className="wk-empty">{t('librarySource.reader.partFailed')}</p>
          : beside === undefined
            ? <Picked store={store} work={work} manifest={manifest} blocks={data.blocks} part={part} writable={writable}>
              <div className="src-flow">
                {pictures && homeStore !== undefined
                  /* Until the pictures are there the text is read as it always was. */
                  ? <Suspense fallback={flow}><FiguresIn hrefOf={(p, index) => here(blockAddress(p, index))} textId={text.entry.id} manifest={manifest} partId={part.id} blocks={data.blocks} home={homeStore} writes={homeRow !== undefined} publicArea={homeRow?.areaPublic === true}>{flow}</FiguresIn></Suspense>
                  : flow}
              </div>
            </Picked>
            : <Parallel store={store} work={work} manifest={manifest} part={part} blocks={data.blocks} prefix={prefix} hits={hits} other={beside.texts[0]!} writable={writable} />}
        {withTex && katex === null && <p className="wk-note">{t('librarySource.reader.texMissing')}</p>}
        {/* 2026-11-01 — weiterlesen wie im Buch: die Teile davor und danach. */}
        {data != null && (before !== undefined || after !== undefined) && (
          <nav className="src-partnav" aria-label={t('librarySource.reader.neighbours')}>
            {before !== undefined ? <button type="button" className="wk-btn wk-btn-quiet" onClick={() => pick(before)}>← {before.label}</button> : <span />}
            {after !== undefined && <button type="button" className="wk-btn wk-btn-quiet" onClick={() => pick(after)}>{after.label} →</button>}
          </nav>
        )}
      </div>
    </div>
    </TextRefsContext.Provider>
    </TexMacrosContext.Provider>
  );
}

/* -- Suchen im ganzen Text --------------------------------------------------------------------- */

function TextSearch({ store, manifest, onPick }: { store: LibraryStore; manifest: TextManifest; onPick: (hit: TextHit) => void }) {
  const [query, setQuery] = useState('');
  const [state, setState] = useState<{ busy: string | null; hits: TextHit[] | null }>({ busy: null, hits: null });
  const t = useT();
  const run = async (e: FormEvent) => {
    e.preventDefault();
    /* Ein Zeichen allein nur als Symbol („∫", „ε") — ein Buchstabe fände alles. */
    if (query.trim().length < 2 && !/^[^A-Za-z0-9]$/.test(query.trim())) return;
    setState({ busy: t('librarySource.reader.opening'), hits: null });
    const loaded: { part: ManifestPart; data: PartData }[] = [];
    let done = 0;
    for (const p of manifest.parts) {
      const entry = await openPart(store, p.id);
      done += 1;
      if (manifest.parts.length > 3) setState({ busy: t('librarySource.reader.openingPart', { n: done, total: manifest.parts.length }), hits: null });
      if (entry !== null) loaded.push({ part: p, data: readPart(entry.data) });
    }
    setState({ busy: null, hits: searchParts(loaded, query) });
  };
  return (
    <div className="src-search">
      <form className="src-go" onSubmit={(e) => void run(e)}>
        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('librarySource.reader.searchPlaceholder')} aria-label={t('librarySource.reader.searchLabel')} />
        <button type="submit" className="wk-btn wk-btn-quiet" disabled={state.busy !== null}>{t('common.search')}</button>
      </form>
      {state.busy !== null && <Loading lines={1} label={state.busy} />}
      {state.hits !== null && (state.hits.length === 0 ? <p className="wk-empty">{t('librarySource.reader.notFound')}</p> : (
        <ul className="lib-search-hits src-hits">
          {state.hits.map((hit) => (
            <li key={`${hit.part.id}-${hit.index}`}>
              <button type="button" className="src-hit" onClick={() => { onPick(hit); setState({ busy: null, hits: null }); }}>
                <span className="lib-option-kind">{hit.loc || hit.part.label}</span> {hit.snippet}
              </button>
            </li>
          ))}
        </ul>
      ))}
    </div>
  );
}

/* -- Eine Auswahl wird ein Zitat -------------------------------------------------------------- */

interface Pick { readonly text: string; readonly locator: string; readonly first: number; readonly last: number; /** Words of the first block before the selection. */ readonly before: number }

/** What stands in a block before a selection begins. */
function textBefore(range: Range, block: Element | null | undefined): string {
  if (block === null || block === undefined) return '';
  const lead = range.cloneRange();
  lead.selectNodeContents(block);
  lead.setEnd(range.startContainer, range.startOffset);
  const part = lead.cloneContents();
  for (const el of part.querySelectorAll('.src-loc, .src-page, .src-noteref')) el.remove();
  return part.textContent ?? '';
}

const AddTo = lazy(() => import('./forms/AddTo'));
function Picked({ store, work, manifest, blocks, part, writable, children }: {
  store: LibraryStore;
  work: LibEntry;
  manifest: TextManifest;
  blocks: readonly SourceBlock[];
  part: ManifestPart;
  writable: readonly OpenLibrary[];
  children: ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [pick, setPick] = useState<Pick | null>(null);
  const [copied, setCopied] = useState(false), [noText, setNoText] = useState(false);
  const t = useT();
  const indexOf = (node: Node | null): number | null => {
    const el = node === null ? null : (node.nodeType === Node.ELEMENT_NODE ? node as Element : node.parentElement);
    const block = el?.closest('[data-block]');
    if (block === null || block === undefined || !box.current?.contains(block)) return null;
    return Number(block.getAttribute('data-block'));
  };
  const onUp = () => {
    const sel = window.getSelection();
    if (sel === null || sel.isCollapsed) { setPick(null); return; }
    const a = indexOf(sel.anchorNode);
    const b = indexOf(sel.focusNode);
    /* 2026-11-01 — ein Wzór in der Auswahl kommt als sein LaTeX ($…$) ins Zitat, ganz — nicht als Glyphen. */
    const text = selectedText(sel).replace(/\s+/g, ' ').trim();
    /* Nur aus diesem Text (die Spalte daneben ist eine andere Ausgabe, mit eigenen Stellen). */
    if (a === null || b === null || a < 0 || b < 0 || text === '') { setPick(null); return; }
    setCopied(false);
    const range = sel.getRangeAt(0), from = Math.min(a, b);
    const lead = trialOn('sources') ? textBefore(range, box.current?.querySelector(`[data-block="${from}"]`)) : '';
    setPick({ text, locator: selectionLocator(blocks, a, b, manifest.scheme, manifest.edition), first: from, last: Math.max(a, b), before: wordSpans(lead).length });
    setNoText(false);
  };
  /* the page of the marked words: what they are, where else they stand, keeping them as a small text */
  const partHere = () => ({ work: work.id, key: part.key, blocks, words: null, scheme: manifest.scheme, edition: manifest.edition });
  const toVersions = async (p: Pick) => {
    const { passageAt } = await import('./versions/fromReader');
    const to = await passageAt({ first: p.first, last: p.last, text: p.text, before: p.before }, partHere(), store, part.id);
    if (to === null) setNoText(true); else window.location.hash = to;
  };
  /* Das Zitat kommt in die Bibliothek des Werks, wenn man dort schreibt — sonst in eine andere, in die man schreibt. */
  const home = store.homeOf(work.id)?.libraryId ?? loadedStores().find((s) => s.own(work.id) !== undefined)?.libraryId;
  const into = writable.find((l) => l.libraryId === home) ?? writable[0];
  const preset = pick === null ? '' : `work=${encodeURIComponent(work.id)}&locator=${encodeURIComponent(pick.locator)}&text=${encodeURIComponent(pick.text)}`;
  return (
    <div ref={box} onMouseUp={onUp} onKeyUp={onUp} onTouchEnd={onUp}>
      {children}
      {pick !== null && (
        <div className="src-pick" role="region" aria-label={t('librarySource.reader.selection')}>
          <span className="src-pick-text">„{pick.text.length > 90 ? `${pick.text.slice(0, 89)}…` : pick.text}”{pick.locator === '' ? '' : `, ${pick.locator}`}</span>
          {into !== undefined && <a className="wk-btn" href={viewPath('library', into.libraryId, 'nowy', 'quote', preset)}>{t('libraryData.quotes.addQuote')}</a>}
          {trialOn('sources') && <button type="button" className="wk-btn wk-btn-quiet" onClick={() => void toVersions(pick)}>{t('versions.reader.open')}</button>}
          {trialOn('sources') && <Suspense fallback={null}><AddTo key={`${pick.first} ${pick.before} ${pick.text}`} from={async () => (await import('./versions/fromReader')).carrierAt(pick, partHere(), store, part.id)} /></Suspense>}
          {noText && <span className="src-more" role="status">{t('versions.reader.none')}</span>}
          <button type="button" className="wk-btn wk-btn-quiet" onClick={() => {
            void navigator.clipboard.writeText(`„${pick.text}” (${kindOf('work')!.title(work.data, store)}${pick.locator === '' ? '' : `, ${pick.locator}`})`).then(() => setCopied(true), () => setCopied(false));
          }}>{copied ? t('common.copied') : t('librarySource.reader.copyWithPlace')}</button>
          <PassageButton key={pick.text} look={store} work={work} locator={pick.locator} text={pick.text} />
          <button type="button" className="wk-link-btn" onClick={() => { window.getSelection()?.removeAllRanges(); setPick(null); }}>{t('common.close')}</button>
        </div>
      )}
    </div>
  );
}

/* -- Zwei Ausgaben nebeneinander ------------------------------------------------------------- */

function rangeOf(p: ManifestPart, manifest: TextManifest): Span | null {
  if (p.first === undefined) return null;
  const opts = textOptions(manifest.edition);
  const a = parsePlace(p.first, manifest.scheme, opts).spans[0];
  const b = parsePlace(p.last ?? p.first, manifest.scheme, opts).spans.slice(-1)[0];
  return a === undefined || b === undefined ? null : { from: a.from, to: b.to };
}

function Parallel({ store, work, manifest, part, blocks, prefix, hits, other, writable }: {
  store: LibraryStore;
  work: LibEntry;
  manifest: TextManifest;
  part: ManifestPart;
  blocks: readonly SourceBlock[];
  prefix: string;
  hits: ReadonlySet<number>;
  other: WorkText;
  writable: readonly OpenLibrary[];
}) {
  const [theirs, setTheirs] = useState<SourceBlock[] | null | undefined>(undefined);
  const t = useT();
  useEffect(() => {
    let alive = true;
    const mine = rangeOf(part, manifest);
    const wanted = other.manifest.parts.filter((p) => {
      const r = rangeOf(p, other.manifest);
      return mine !== null && r !== null && overlap(mine, r);
    });
    if (wanted.length === 0) { setTheirs(null); return undefined; }
    setTheirs(undefined);
    void Promise.all(wanted.map((p) => openPart(store, p.id))).then((entries) => {
      if (alive) setTheirs(entries.filter((e): e is LibEntry => e !== null).flatMap((e) => readPart(e.data).blocks as SourceBlock[]));
    });
    return () => { alive = false; };
  }, [store, part, manifest, other]);

  if (theirs === undefined) return <Loading lines={4} label={t('librarySource.reader.openingOther')} />;
  if (theirs === null) return <p className="wk-empty">{t('librarySource.reader.otherMissing')}</p>;

  /* Zeilen an den Stellen der Struktur (`alignEditions`): jeder Block mit eigener Stelle beginnt eine. */
  const { rows, rest } = alignEditions(blocks, theirs, manifest, other.manifest);
  const otherPrefix = `${prefix}o-`;
  /* Die andere Ausgabe mit ihren eigenen Makra; ihre Blöcke zählen negativ (keine Auswahl, kein Zitat aus ihr). */
  const otherMacros = other.manifest.edition.macros ?? NO_MACROS;
  const otherIndex = (j: number) => -1 - j;
  return (
    <Picked store={store} work={work} manifest={manifest} blocks={blocks} part={part} writable={writable}>
      <div className="src-parallel">
        {rows.map((row, r) => (
          <div key={r} className="src-row">
            <div className="src-col"><SourceFlow blocks={blocks} shown={row.mine} prefix={prefix} hits={hits} /></div>
            <div className="src-col is-other"><TexMacrosContext.Provider value={otherMacros}><SourceFlow blocks={theirs} shown={row.theirs} prefix={otherPrefix} indexOf={otherIndex} /></TexMacrosContext.Provider></div>
          </div>
        ))}
        {rest.length > 0 && (
          <div className="src-row">
            <div className="src-col" />
            <div className="src-col is-other"><TexMacrosContext.Provider value={otherMacros}><SourceFlow blocks={theirs} shown={rest} prefix={otherPrefix} indexOf={otherIndex} /></TexMacrosContext.Provider></div>
          </div>
        )}
      </div>
    </Picked>
  );
}
