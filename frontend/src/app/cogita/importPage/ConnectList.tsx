/**
 * 2026-12-26 — STILL TO CONNECT, drawn (`toConnect.ts`; documentation/COGITA-ORDER.md §3, step 5): a line for each kind — what, how many,
 * one button; the button opens the list, and there every item leads to its place, or takes its file right there. Nothing open: one
 * sentence. The same box on the import page and at the top of "To do", because it is still true tomorrow.
 */

import { useMemo, useState } from 'react';

import { useT } from '../../core/i18n';
import { TexText } from '../../ui/tex/Tex';
import { FEEDBACK_LABEL } from '../feedback';
import { MediaUpload } from '../media/MediaUpload';
import { cogitaPath } from '../parts';
import { baseLang } from '../lang';
import { clipTex } from '../texClip';
import { useCtx } from '../ui';
import { useBrokenWorldLinks } from '../WorldLinks';
import { worldWords, type WorldWords } from '../worldWords';
import { toConnect, type ConnectItem, type ConnectKind, type ConnectLine } from './toConnect';
import './importPage.css';

/** So many items of a line are drawn. */
const SHOWN = 60;

const NONE: readonly string[] = [];

export function ConnectList({ followed = NONE, heading }: { readonly followed?: readonly string[]; /** The heading of the box (the page numbers its steps). */ readonly heading: string }) {
  const t = useT();
  const { lib, sources, writes } = useCtx();
  const broken = useBrokenWorldLinks();
  const missing = sources?.missing;
  /* The hook makes its list anew each time; its content decides. */
  const brokenKey = JSON.stringify(broken);
  /* A walk through the whole base: not again with every choice on the page above. */
  // eslint-disable-next-line react-hooks/exhaustive-deps -- the library changes with its revision, the broken links with their key
  const lines = useMemo(() => toConnect(lib, { broken, missingSources: missing ?? [], followed }), [lib, lib.revision, brokenKey, missing, followed]);
  const checking = broken === null || sources?.loading === true;
  return (
    <section className="cg-card ip-step" data-to-connect={lines.length} aria-label={heading}>
      <h3>{heading}</h3>
      {lines.length === 0 && !checking && <p className="ip-good" data-connect-all="">{t('cogitaImport.connect.all')}</p>}
      {lines.length > 0 && <ul className="ip-list">{lines.map((line) => <Line key={line.kind} line={line} writes={writes} />)}</ul>}
      {checking && <p className="cg-muted" data-connect-checking="">{t('cogitaImport.connect.checking')}</p>}
    </section>
  );
}

function Line({ line, writes }: { line: ConnectLine; writes: boolean }) {
  const t = useT();
  const { lib } = useCtx();
  const [open, setOpen] = useState(false);
  const only = line.kind === 'sources';
  return (
    <li className="ip-connect" data-connect={line.kind} data-connect-count={line.count}>
      <p className="ip-connect-says">{t(`cogitaImport.connect.${line.kind}.says`, { count: line.count })}</p>
      {only ? <a className="wk-btn wk-btn-line" href={cogitaPath(lib.libraryId, 'ustawienia')}>{t('cogitaImport.connect.sources.go')}</a>
        : <button type="button" className="wk-btn wk-btn-line" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? t('cogitaImport.connect.close') : t(`cogitaImport.connect.${line.kind}.go`)}</button>}
      {(open || only) && (
        <ul className="ip-list ip-connect-list">
          {line.items.slice(0, SHOWN).map((one) => <li key={one.key} className="ip-one"><Item kind={line.kind} one={one} writes={writes} /></li>)}
          {line.items.length > SHOWN && <li className="cg-muted">{t('worldChecks.panel.more', { count: line.items.length - SHOWN })}</li>}
        </ul>
      )}
    </li>
  );
}

/** Why a link into another world leads nowhere, in words. */
const whyNot = (link: NonNullable<ConnectItem['link']>, words: WorldWords): string => (
  link.why === 'broken' ? words.brokenNote(link.ref, link.world) : link.why === 'unreadable' ? words.todoUnreadable(link.world) : words.unknownWorld(link.handle)
);

function Item({ kind, one, writes }: { kind: ConnectKind; one: ConnectItem; writes: boolean }) {
  const { lib } = useCtx();
  const name = <TexText text={clipTex(one.title, 160)} />;
  const href = one.entry !== undefined ? cogitaPath(lib.libraryId, 'wpisy', one.entry) : one.flow !== undefined ? cogitaPath(lib.libraryId, 'przebiegi', one.flow) : null;
  return (
    <>
      <p className="ip-connect-what">
        {one.feedback !== undefined && <span className="cg-tag">{FEEDBACK_LABEL[one.feedback]}</span>}{' '}
        {href === null ? name : <a className="cg-ref" href={href}>{name}</a>}
        {one.missing !== undefined && (kind === 'feedback' ? <span className="ip-said">{one.missing}</span> : <> <code>{one.missing}</code></>)}
        {one.link !== undefined && <span className="ip-said">{whyNot(one.link, worldWords(baseLang(lib)))}</span>}
      </p>
      {one.media !== undefined && writes && <MediaUpload lib={lib} accept="any" replace={one.media} onUploaded={() => undefined} />}
    </>
  );
}
