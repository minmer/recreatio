/**
 * EINE QUELLE AN IHRER STELLE (2026-12-06) — neben einem Abschnitt, der sich auf eine Quelle beruft: das Werk oder
 * Zitat der Bibliothek mit der Stelle. Ist der volle Text erreichbar (`sourceFind.ts`: was dieser Leser offen hat),
 * steht das Stück um die Stelle da, die Stelle hervorgehoben, mit dem Weg in den Czytnik; ein Zitat zeigt seinen
 * Wortlaut und seine Seite; sonst die Angabe mit Stelle und der Hinweis, dass der volle Text fehlt — mit dem Weg, ihn
 * hinzuzufügen (Bibliothek → „Dzieło z tekstem (JSON)" bzw. „Tekst źródła" auf der Seite des Werks). Ein Verweis,
 * der nicht aufgeht, sagt es.
 */

import { useEffect, useMemo, useState } from 'react';

import { useT } from '../../core/i18n';
import { containerPath } from '../../library/library';
import { entryTitle, ids, refTarget, str, type LibEntry, type Lookup } from '../../library/libraryKinds';
import { parsePlace } from '../../library/locations';
import { SourceFlow } from '../../library/SourceBlocks';
import { readerPath, TextJump } from '../../library/SourceJump';
import { openPart, placeFor } from '../../library/sourceFind';
import { findBlocks, labelBlocks, placeOptions, readPart, type SourceBlock, type TextLink } from '../../library/sourceText';
import { looksLikeLabel } from '../../library/textLabels';
import { viewPath } from '../../routes';
import { Loading } from '../../ui/Loading';

/** Was ein Verweis auf eine Quelle meint. */
export interface ResolvedSource {
  /** `missing`: geht nicht auf (nicht in der Bibliothek oder nicht lesbar). */
  readonly kind: 'work' | 'quote' | 'other' | 'missing';
  readonly entry: LibEntry | undefined;
  /** Das Werk (bei einem Zitat: sein Werk). */
  readonly work: LibEntry | undefined;
  readonly workId: string;
  /** Die Stelle: die des Verweises, sonst die des Zitats. */
  readonly locator: string;
}

/** Ein Ziel (Kennung oder `@schlüssel`) in der Bibliothek. */
export const sourceEntry = (look: Lookup, target: string): LibEntry | undefined =>
  refTarget(look, target) ?? (target.startsWith('@') ? refTarget(look, target.slice(1)) : undefined);

export function resolveSource(look: Lookup, target: string, place: string): ResolvedSource {
  const entry = sourceEntry(look, target);
  if (entry === undefined) return { kind: 'missing', entry, work: undefined, workId: '', locator: place };
  if (entry.kind === 'quote') {
    const workId = ids(entry.data, 'work')[0] ?? '';
    return { kind: 'quote', entry, work: look.get(workId), workId, locator: place || str(entry.data, 'locator') };
  }
  if (entry.kind === 'work') return { kind: 'work', entry, work: entry, workId: entry.id, locator: place };
  return { kind: 'other', entry, work: undefined, workId: '', locator: place };
}

/** Ist der volle Text des Werks erreichbar (und die Stelle darin)? `null`: kein Text. */
export const fullTextAt = (look: Lookup, src: ResolvedSource): TextLink | null =>
  (src.workId === '' ? null : placeFor(look, src.workId, src.locator));

const libraryOf = (entry: LibEntry | undefined): string | undefined => (entry as { libraryId?: string } | undefined)?.libraryId;

/** Die Seite eines Eintrags der Bibliothek (dort steht „Tekst źródła" mit dem Import). */
export const entryPage = (entry: LibEntry | undefined): string | undefined => {
  const lib = libraryOf(entry);
  return entry === undefined || lib === undefined ? undefined : containerPath(lib, entry.id);
};

/** Wo man ein Werk mit Text hinzufügt: die Źródła einer Bibliothek („Dzieło z tekstem (JSON)"). */
export const addSourcePath = (look: Lookup): string => {
  const lib = (look as { libraryId?: string }).libraryId;
  return viewPath('library', ...(lib === undefined ? [] : [lib, 'zrodla']));
};

export function SourcePane({ look, target, place, note, compact = false }: {
  look: Lookup;
  target: string;
  place: string;
  note?: string;
  /** Nur die Angabe und der Weg, kein Text (in Listen). */
  compact?: boolean;
}) {
  const t = useT();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const src = useMemo(() => resolveSource(look, target, place), [look, look.revision, target, place]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const link = useMemo(() => (src.kind === 'work' ? fullTextAt(look, src) : null), [look, look.revision, src]);
  const page = entryPage(src.entry);

  if (src.kind === 'missing') {
    return (
      <div className="ws-pane is-missing">
        <p className="ws-pane-cite"><span className="ws-pane-target">{target}</span>{place !== '' && <>, {place}</>}</p>
        <p className="wk-empty">{t('workSources.pane.unresolved')}</p>
        <a className="wk-link-btn" href={addSourcePath(look)}>{t('workSources.pane.addWork')}</a>
      </div>
    );
  }
  const workTitle = src.work === undefined ? '' : entryTitle(src.work, look);
  const cite = (
    <p className="ws-pane-cite">
      {page !== undefined ? <a href={page}>{workTitle || entryTitle(src.entry!, look)}</a> : <span>{workTitle || entryTitle(src.entry!, look)}</span>}
      {src.locator !== '' && <>, <span className="ws-pane-place">{src.locator}</span></>}
    </p>
  );
  return (
    <div className={`ws-pane is-${src.kind}`}>
      {cite}
      {note !== undefined && note !== '' && <p className="lib-meta">{note}</p>}
      {src.kind === 'quote' && (
        <>
          <blockquote className="ws-pane-quote">{str(src.entry!.data, 'text')}</blockquote>
          <p className="lib-meta">{src.locator === '' ? t('workSources.pane.quoteNoPlace') : t('workSources.pane.quoteAt', { place: src.locator })}</p>
          {!compact && src.workId !== '' && <p className="lib-meta"><TextJump look={look} workId={src.workId} locator={src.locator} /></p>}
        </>
      )}
      {src.kind === 'other' && <p className="lib-meta">{t('workSources.pane.notSource')}</p>}
      {src.kind === 'work' && (link === null || link.text === undefined ? (
        <>
          <p className="wk-note">{t('workSources.pane.noFullText')}</p>
          {page !== undefined && <a className="wk-link-btn" href={page}>{t('workSources.pane.addText')}</a>}
        </>
      ) : link.status === 'ambiguous' ? (
        <p className="wk-note">{t('workSources.pane.ambiguous', { why: link.why })}</p>
      ) : link.status === 'none' ? (
        <>
          <p className="wk-note">{src.locator === '' ? t('workSources.pane.noPlace') : t('workSources.pane.placeNotFound', { why: link.why })}</p>
          <ReaderLink link={link} />
        </>
      ) : (
        <>
          {!compact && <PlaceText look={look} link={link} />}
          {link.edition !== undefined && <p className="lib-meta">{t('workSources.pane.otherEdition', { title: entryTitle(link.edition, look) })}</p>}
          <ReaderLink link={link} />
        </>
      ))}
    </div>
  );
}

function ReaderLink({ link }: { link: TextLink }) {
  const t = useT();
  const href = readerPath(link);
  return href === undefined ? null : <a className="wk-link-btn ws-pane-reader" href={href}>{t('workSources.pane.reader')}</a>;
}

/** Wie viele Blöcke vor und nach der Stelle mitgezeigt werden. */
const AROUND = 1;
const MAX_HITS = 8;

/** Das Stück des Textes um die Stelle — geholt, wenn es gezeichnet wird; die Stelle hervorgehoben. */
function PlaceText({ look, link }: { look: Lookup; link: TextLink }) {
  const t = useT();
  const [blocks, setBlocks] = useState<readonly SourceBlock[] | null | undefined>(undefined);
  const partId = link.part?.id;
  useEffect(() => {
    let alive = true;
    if (partId === undefined) { setBlocks(null); return undefined; }
    setBlocks(undefined);
    void openPart(look, partId).then((entry) => { if (alive) setBlocks(entry === null ? null : readPart(entry.data).blocks); });
    return () => { alive = false; };
  }, [look, partId]);
  if (blocks === undefined) return <Loading lines={2} label={t('workSources.pane.opening')} />;
  if (blocks === null) return <p className="wk-empty">{t('workSources.pane.failed')}</p>;
  const manifest = link.text!.manifest;
  const byLabel = link.locator !== '' && looksLikeLabel(link.locator) ? labelBlocks(blocks, link.locator) : [];
  const hit = link.locator === '' ? [] : byLabel.length > 0 ? byLabel
    : findBlocks(blocks, parsePlace(link.locator, manifest.scheme, placeOptions(manifest.edition)), manifest.scheme, manifest.edition);
  if (hit.length === 0) return <p className="wk-note">{t('workSources.pane.notInPart')}</p>;
  const hits = hit.slice(0, MAX_HITS);
  const shown = new Set<number>();
  for (const i of hits) for (let k = Math.max(0, i - AROUND); k <= Math.min(blocks.length - 1, i + AROUND); k += 1) shown.add(k);
  return (
    <div className="src-passage ws-pane-text">
      <SourceFlow blocks={blocks} shown={[...shown].sort((a, b) => a - b)} hits={new Set(hits)} prefix={`ws-${partId}-`} />
      {hit.length > MAX_HITS && <p className="src-more">{t('workSources.pane.more', { count: hit.length - MAX_HITS })}</p>}
    </div>
  );
}
