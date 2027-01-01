/**
 * THE PICTURES OF A TEXT IN THE READER. Around the drawn part: gives every figure its picture (or the plain word that it is missing), makes "rys. 6.4"
 * in a sentence a way to it, and lets whoever may write here put, change and take away a picture (`FigureEdit.tsx`).
 *
 * Readers never see a file name or a remark of a converter; whoever may write sees them behind a press. A picture lies on a light ground, also in the
 * dark, and is never inverted: the colours of a drawing mean something.
 */

import { lazy, Suspense, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';

import type { ShelfEntry } from '../../chat/sharedMedia';
import { useT } from '../../core/i18n';
import { later } from '../../ui/later';
import type { LibraryStore } from '../libraryStore';
import { TextRefsContext, type TextRefs } from '../SourceBlocks';
import { plainOfText, type SourceBlock, type TextManifest } from '../sourceText';
import { FiguresContext, type Bit, type FigureArt } from './context';
import { baseOf, figureMeant, isMade, mentions, namesInText, namesOfText, picturesInText, placeFigures, placesOf, said, type FigureItem, type FigurePlace, type NamedPicture } from './figures';
import { texOf } from './formula';
import { itemsNow } from './put';
import { Tex } from '../../ui/tex/Tex';
import './figures.css';

const MediaViewer = lazy(() => import('../../chat/MediaViewer').then((m) => ({ default: m.MediaViewer })));
const FigureEdit = later(() => import('./FigureEdit').then((m) => m.FigureEdit));
const NameEdit = later(() => import('./FigureEdit').then((m) => m.NameEdit));

export interface FiguresInProps {
  /** Where a block stands in the reader. */
  readonly hrefOf: (part: string, index: number) => string;
  readonly textId: string;
  readonly manifest: TextManifest;
  readonly partId: string;
  readonly blocks: readonly SourceBlock[];
  /** The library the text lies in; its pictures lie there too. */
  readonly home: LibraryStore;
  /** May this person write there? */
  readonly writes: boolean;
  readonly publicArea: boolean;
  readonly children: ReactNode;
}

const nameOf = (item: FigureItem | undefined, b: SourceBlock | undefined): string =>
  [[item?.label, b?.label].find((x) => x !== undefined && !isMade(x)) ?? '', plainOfText(said(b?.text).text)].filter((x) => x !== '').join('. ');

export function FiguresIn({ hrefOf, textId, manifest, partId, blocks, home, writes, publicArea, children }: FiguresInProps) {
  const t = useT();
  const revision = useSyncExternalStore((f) => home.subscribe(f), () => home.revision);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const items = useMemo(() => itemsNow(home, textId), [home, textId, revision]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const names = useMemo(() => new Map(namesOfText(home.all(), textId).map((x) => [x.name, x])), [home, textId, revision]);
  const ids = useMemo(() => new Set(manifest.parts.map((p) => p.id)), [manifest]);
  const places = useMemo(() => placesOf(partId, blocks), [partId, blocks]);
  const placed = useMemo(() => placeFigures(places, items, partId, ids), [places, items, partId, ids]);
  const [big, setBig] = useState<string | null>(null);
  const [named, setNamed] = useState<string | null>(null);

  /* What the big view goes through: the pictures of this part, and one of another part when a sentence names it. */
  const shelf = useMemo<readonly ShelfEntry[]>(() => {
    const entry = (item: FigureItem, b: SourceBlock | undefined): ShelfEntry => ({
      key: item.id, kind: 'image', name: nameOf(item, b) || t('sourceFigures.picture'), type: item.file!.mime ?? '', size: null, auto: true, paper: item.ground !== 'none', messageKey: '', at: 0, who: item.credit ?? '',
      open: () => home.fileBlob(item.file!),
      save: async () => { const url = await home.openFile(item.file!); if (url === null) return; const a = document.createElement('a'); a.href = url; a.download = item.name?.split('/').pop() ?? 'picture'; a.click(); }
    });
    const all = (x: FigureItem, b: SourceBlock | undefined): ShelfEntry[] => [entry(x, b), ...(x.more ?? []).map((y, i) => entry({ ...x, ...y, id: `${x.id}+${i}` }, b))];
    const here = places.flatMap((p) => { const x = placed.at.get(p.index); return x?.file === undefined || texOf(p, x, names) !== undefined ? [] : all(x, blocks[p.index]); });
    if (big === null || here.some((x) => x.key === big)) return here;
    const far = items.find((x) => x.id === big) ?? [...names.values()].filter((x) => `name:${x.name}` === big).map((x): FigureItem => ({ ...x, id: big, part: partId, n: 0, mark: '' }))[0];
    return far?.file === undefined ? here : [entry(far, undefined)];
  }, [places, placed, blocks, items, names, home, big, partId, t]);

  const outer = useContext(TextRefsContext);
  const meant = useMemo(() => {
    const asked = new Map<string, ReturnType<typeof figureMeant>>();
    return (label: string) => { let is = asked.get(label); if (is === undefined) { is = figureMeant(label, places, items, partId, ids); asked.set(label, is); } return is; };
  }, [places, items, partId, ids]);
  /* A figure named in a sentence opens its picture over the page: closed again, one is still at the sentence. Without a picture: to its place. */
  const refs = useMemo<TextRefs | null>(() => (outer === null ? null : {
    where: (label) => (meant(label) !== null ? 'here' : outer.where(label)),
    open: (label) => {
      const to = meant(label);
      if (to === null) { outer.open(label); return; }
      const item = 'item' in to ? to.item : placed.at.get(to.place.index);
      if (item?.file !== undefined && ('item' in to || texOf(to.place, item, names) === undefined)) setBig(item.id);
      else if ('place' in to) window.location.hash = hrefOf(partId, to.place.index);
    }
  }), [outer, meant, placed, names, partId]); // eslint-disable-line react-hooks/exhaustive-deps

  const art = useMemo<FigureArt>(() => {
    const byIndex = new Map(places.map((p) => [p.index, p]));
    const known = (label: string): boolean => meant(label) !== null;
    const inside = (name: string, given?: FigureItem) => <InText key={name} name={name} picture={names.get(name)?.file === undefined && given?.file !== undefined ? { ...given, name, ...(names.get(name)?.tex === undefined ? {} : { tex: names.get(name)!.tex! }) } : names.get(name)}
      home={home} onPress={writes ? () => setNamed(name) : names.get(name)?.tex === undefined && names.get(name)?.file !== undefined ? () => setBig(`name:${name}`) : undefined} />;
    return {
      bits: (text) => picturesInText(text).flatMap((x): Bit[] => (x.t === 'text' ? [...mentions(x.v, known)] : [{ t: 'drawn', node: <span data-says={x.v}>{x.names.map((name) => inside(name))}</span> }])),
      ref: (label) => {
        if (!isMade(label)) return null;
        const place = places.find((p) => (p.own ?? p.label) === label && p.names.length > 0);
        return place === undefined ? null : <span data-says={`{{ref ${label}}}`}>{inside(baseOf(place.names[0]!), placed.at.get(place.index))}</span>;
      },
      draw: (block, index, words) => {
        const place = byIndex.get(index);
        const item = placed.at.get(index);
        return <Figure block={block} place={place} item={item} tex={place === undefined ? undefined : texOf(place, item, names)} words={words} home={home} onBig={setBig}
          edit={!writes || place === undefined ? null : <FigureEdit textId={textId} macros={manifest.edition.macros} block={block} names={names} place={place} item={item} loose={placed.loose} home={home} publicArea={publicArea} />} />;
      }
    };
  }, [places, placed, meant, names, home, writes, textId, manifest, publicArea]);

  const places1 = useMemo(() => (named === null ? 0 : namesInText(blocks).find((x) => x.name === named)?.count ?? 0), [named, blocks]);
  const start = shelf.findIndex((x) => x.key === big);
  return (
    <TextRefsContext.Provider value={refs}>
      <FiguresContext.Provider value={art}>
        {children}
        {named !== null && <NameEdit textId={textId} macros={manifest.edition.macros} name={named} count={places1} picture={names.get(named)} home={home} publicArea={publicArea} onClose={() => setNamed(null)} />}
        {big !== null && start >= 0 && <Suspense fallback={null}><MediaViewer items={shelf} start={start} onClose={() => setBig(null)} /></Suspense>}
      </FiguresContext.Provider>
    </TextRefsContext.Provider>
  );
}

/** A picture, or the formula written for it, inside a sentence. */
function InText({ name, picture, home, onPress }: { readonly name: string; readonly picture: NamedPicture | undefined; readonly home: LibraryStore; readonly onPress: (() => void) | undefined }) {
  const t = useT();
  const [url, setUrl] = useState<string | null | undefined>(undefined);
  const ref = picture?.tex === undefined ? picture?.file : undefined;
  useEffect(() => {
    if (ref === undefined) return undefined;
    let alive = true;
    home.openFile(ref).then((u) => { if (alive) setUrl(u); }, () => { if (alive) setUrl(null); });
    return () => { alive = false; };
  }, [home, ref?.file]); // eslint-disable-line react-hooks/exhaustive-deps
  const drawn = picture?.tex !== undefined ? <Tex tex={picture.tex} />
    : ref === undefined ? <span className="src-in-missing">{t('sourceFigures.missing')}</span>
      : url === null ? <span className="src-in-missing">{t('sourceFigures.notOpened')}</span>
        : <img className="src-in-pic" src={url} alt={t('sourceFigures.picture')} decoding="async" {...(picture?.w === undefined ? {} : { width: picture.w, height: picture.h })} />;
  const state = picture?.tex !== undefined ? 'formula' : ref === undefined ? 'missing' : 'shown';
  return onPress === undefined ? <span data-in-text={state}>{drawn}</span> : <button type="button" className="src-in" data-in-text={state} data-in-text-name={name} onClick={onPress}>{drawn}</button>;
}

function Figure({ block, place, item, tex, words, home, onBig, edit }: {
  readonly block: SourceBlock; readonly place: FigurePlace | undefined; readonly item: FigureItem | undefined; readonly tex: string | undefined; readonly words: (text: string) => ReactNode;
  readonly home: LibraryStore; readonly onBig: (id: string) => void; readonly edit: ReactNode;
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const caption = said(block.text).text;
  const alt = said(block.alt).text;
  const spoken = plainOfText(alt) || nameOf(item, block) || t('sourceFigures.picture');
  const has = item?.file !== undefined;
  /* What a converter called it is not for a reader; the printed number stands beside the figure already. */
  const label = block.label === undefined || isMade(block.label) ? undefined : block.label;
  return (
    <figure className="src-figure" data-figure={tex !== undefined ? 'formula' : has ? 'shown' : 'missing'}>
      {tex !== undefined ? <Tex tex={tex} display /> : has
        ? <>
          <Picture item={item} alt={spoken} home={home} onBig={() => onBig(item.id)} />
          {(item.more ?? []).map((x, i) => <Picture key={x.file.file} item={{ ...item, ...x }} alt={spoken} home={home} onBig={() => onBig(`${item.id}+${i}`)} />)}
        </>
        : (
          <div className="src-figure-art">
            <span className="src-figure-mark" data-figure-missing="">{t('sourceFigures.missing')}</span>
            {alt !== '' && <span className="src-figure-alt">{words(alt)}</span>}
          </div>
        )}
      {(label !== undefined || caption !== '' || (item?.credit ?? '') !== '') && (
        <figcaption className="src-caption">
          {label !== undefined && <strong>{label}{caption === '' ? '' : '.'}</strong>}
          {caption !== '' && <> {words(caption)}</>}
          {(item?.credit ?? '') !== '' && <> <span className="src-figure-credit">{item!.credit}</span></>}
        </figcaption>
      )}
      {edit !== null && place !== undefined && (
        <div className="src-figure-edit">
          <button type="button" className="wk-link-btn" aria-expanded={open} data-figure-edit={place.index} onClick={() => setOpen(!open)}>{t(has ? 'sourceFigures.edit.change' : 'sourceFigures.edit.add')}</button>
          {open && edit}
        </div>
      )}
    </figure>
  );
}

type Shown = { readonly file: string; readonly url: string | null };

function Picture({ item, alt, home, onBig }: { readonly item: FigureItem; readonly alt: string; readonly home: LibraryStore; readonly onBig: () => void }) {
  const t = useT();
  const box = useRef<HTMLSpanElement | null>(null);
  const [near, setNear] = useState(false);
  const [shown, setShown] = useState<Shown | null>(null);
  const ref = item.file!;
  useEffect(() => {
    if (near) return undefined;
    const el = box.current;
    if (el === null || typeof IntersectionObserver === 'undefined') { setNear(true); return undefined; }
    /* Only what comes near the eye is fetched: a chapter may have fifty pictures. */
    const io = new IntersectionObserver((seen) => { if (seen.some((e) => e.isIntersecting)) { setNear(true); io.disconnect(); } }, { rootMargin: '600px' });
    io.observe(el);
    return () => io.disconnect();
  }, [near]);
  useEffect(() => {
    if (!near) return undefined;
    let alive = true;
    home.openFile(ref).then((url) => { if (alive) setShown({ file: ref.file, url }); }, () => { if (alive) setShown({ file: ref.file, url: null }); });
    return () => { alive = false; };
  }, [near, home, ref.file]); // eslint-disable-line react-hooks/exhaustive-deps
  const now = shown?.file === ref.file ? shown : null;
  /* Its room is kept while it comes, so the page does not jump under the reader. */
  const room = item.w === undefined || item.h === undefined ? undefined : { aspectRatio: `${item.w} / ${item.h}`, width: item.w };
  const cls = `src-pic${item.ground === 'none' ? ' is-bare' : ''}`;
  if (now !== null && now.url === null) return <span className={`${cls} is-lost`} role="img" aria-label={alt}>{t('sourceFigures.notOpened')}</span>;
  if (now === null) return <span ref={box} className={`${cls} is-waiting`} style={room} role="img" aria-label={alt} aria-busy="true" data-figure-picture="waiting" />;
  return (
    <button type="button" className={cls} title={t('sourceFigures.enlarge')} onClick={onBig} data-figure-picture="shown">
      <img src={now.url!} alt={alt} decoding="async" {...(item.w === undefined ? {} : { width: item.w, height: item.h })} onError={() => setShown({ file: ref.file, url: null })} />
    </button>
  );
}
