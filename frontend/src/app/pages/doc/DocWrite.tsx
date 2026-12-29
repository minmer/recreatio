/** 2026-12-29 — WRITING A THING WHERE IT STANDS: the typed kinds of a document, each with only its own words. Everything else is under "More". */

import { useRef, useState } from 'react';

import { useT } from '../../core/i18n';
import { WorkspaceError } from '../../core/session';
import { Icon, type IconName } from '../../ui/icons';
import type { DraftPart } from '../page';
import { FILE_ACCEPT } from '../pageImages';
import { text } from '../part';
import { imageUrl } from '../slides/slideLook';
import { hourPair, linkPair, pairLine, shotsOf, type Pair } from './docContent';
import { Grow } from './Grow';
import { useUpload } from './useUpload';
import { enter, lead, linkIn, wrap, type Marked } from './writeMarks';

export interface WriteProps {
  readonly part: DraftPart;
  readonly path: string;
  readonly onSet: (patch: Record<string, string>) => void;
}

const WRITERS: Readonly<Record<string, (p: WriteProps) => JSX.Element>> = {
  text: WriteText, notice: WriteNotice, contact: WriteContact, hours: WriteHours, links: WriteLinks, image: WriteImage, gallery: WriteGallery, files: WriteFiles
};
export const writes = (part: Pick<DraftPart, 'kind' | 'config'>): boolean => part.kind in WRITERS && !(part.kind === 'image' && (part.config.video ?? '') !== '');

export function DocWrite(props: WriteProps) {
  const Writer = WRITERS[props.part.kind];
  return Writer === undefined ? null : <div className="pd-write"><Writer {...props} /></div>;
}

function TitleField({ part, onSet, placeholder, focus = false }: { part: DraftPart; onSet: WriteProps['onSet']; placeholder: string; focus?: boolean }) {
  const t = useT();
  return <Grow oneLine className="pd-title" value={part.config.title ?? ''} label={t('pageDocEdit.heading')} placeholder={placeholder} autoFocus={focus} max={200} onChange={(title) => onSet({ title })} />;
}

/* -- Text ----------------------------------------------------------------------------------------------- */

function WriteText({ part, onSet }: WriteProps) {
  const t = useT();
  const box = useRef<HTMLTextAreaElement | null>(null);
  const [link, setLink] = useState<{ from: number; to: number; address: string; words: string } | null>(null);
  const body = part.config.body ?? '';

  const put = (next: Marked) => {
    onSet({ body: next.text });
    window.requestAnimationFrame(() => { box.current?.focus(); box.current?.setSelectionRange(next.from, next.to); });
  };
  const at = () => ({ from: box.current?.selectionStart ?? body.length, to: box.current?.selectionEnd ?? body.length });
  const act = (make: (from: number, to: number) => Marked) => { const { from, to } = at(); put(make(from, to)); };

  const TOOLS: readonly { key: string; icon: IconName | null; sign?: string; run: () => void }[] = [
    { key: 'sub', icon: null, sign: 'H', run: () => act((a, b) => lead(body, a, b, '## ')) },
    { key: 'bold', icon: null, sign: 'B', run: () => act((a, b) => wrap(body, a, b, '**')) },
    { key: 'list', icon: 'list', run: () => act((a, b) => lead(body, a, b, '- ')) },
    { key: 'link', icon: 'link', run: () => { const { from, to } = at(); setLink({ from, to, address: '', words: body.slice(from, to) }); } }
  ];
  return (
    <>
      <TitleField part={part} onSet={onSet} placeholder={t('pageDocEdit.headingEmpty')} />
      <div className="pd-tools" role="group" aria-label={t('pageDocEdit.write.tools')}>
        {TOOLS.map((one) => (
          <button key={one.key} type="button" data-tool={one.key} aria-label={t(`pageDocEdit.write.${one.key}`)} title={t(`pageDocEdit.write.${one.key}`)}
            onMouseDown={(e) => e.preventDefault()} onClick={one.run}>
            {one.icon === null ? <b aria-hidden="true">{one.sign}</b> : <Icon name={one.icon} />}
          </button>
        ))}
      </div>
      {link !== null && (
        <form className="pd-ask" onSubmit={(e) => { e.preventDefault(); if (link.address.trim() !== '') put(linkIn(body, link.from, link.to, link.address, link.words)); setLink(null); }}>
          <label className="wk-field"><span>{t('pageDocEdit.write.linkTo')}</span><input autoFocus value={link.address} placeholder={t('pageDocEdit.write.linkSample')} onChange={(e) => setLink({ ...link, address: e.target.value })} /></label>
          <label className="wk-field"><span>{t('pageDocEdit.write.linkWords')}</span><input value={link.words} onChange={(e) => setLink({ ...link, words: e.target.value })} /></label>
          <div className="wk-actions"><button type="submit" className="wk-btn">{t('pageDocEdit.write.linkSet')}</button><button type="button" className="wk-link-btn" onClick={() => setLink(null)}>{t('common.cancel')}</button></div>
        </form>
      )}
      <Grow inner={box} className="pd-prose" value={body} label={t('pageDocEdit.write.text')} placeholder={t('pageDocEdit.write.textEmpty')} autoFocus onChange={(next) => onSet({ body: next })}
        onKeyDown={(e) => {
          if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing || e.currentTarget.selectionStart !== e.currentTarget.selectionEnd) return;
          const next = enter(body, e.currentTarget.selectionStart);
          if (next !== null) { e.preventDefault(); put(next); }
        }} />
    </>
  );
}

function WriteNotice({ part, onSet }: WriteProps) {
  const t = useT();
  return <Grow autoFocus className="pd-notice-in" value={part.config.body ?? ''} label={t('pageDocEdit.write.text')} placeholder={t('pageDocEdit.write.textEmpty')} onChange={(body) => onSet({ body })} />;
}

/* -- Contact, hours, links ------------------------------------------------------------------------------- */

function WriteContact({ part, onSet }: WriteProps) {
  const t = useT();
  const field = (key: 'address' | 'phone' | 'email', type: string, auto: string) => (
    <label className="wk-field">
      <span>{t(`pageDocEdit.contact.${key}`)}</span>
      <input type={type} autoComplete={auto} value={part.config[key] ?? ''} onChange={(e) => onSet({ [key]: e.target.value })} />
    </label>
  );
  return (
    <>
      <TitleField part={part} onSet={onSet} placeholder={t('pageDoc.contact.title')} />
      {field('address', 'text', 'off')}{field('phone', 'tel', 'off')}{field('email', 'email', 'off')}
    </>
  );
}

/** Rows of two fields that are stored as lines "a — b". */
function Pairs({ body, cut, onBody, words }: { body: string; cut: (row: string) => Pair; onBody: (body: string) => void; words: { a: string; b: string; aSample: string; bSample: string; add: string } }) {
  const t = useT();
  const read = (): Pair[] => body.split('\n').filter((l) => l.trim() !== '').map(cut);
  /* Held here: a row whose fields are both empty exists only while one writes. */
  const [rows, setRows] = useState<readonly Pair[]>(() => { const had = read(); return had.length === 0 ? [{ a: '', b: '' }] : had; });
  const set = (next: readonly Pair[]) => {
    setRows(next);
    onBody(next.filter((r) => r.a.trim() !== '' || r.b.trim() !== '').map(pairLine).join('\n'));
  };
  return (
    <div className="pd-pairs">
      {rows.map((r, i) => (
        <div key={i} className="pd-pair">
          <input aria-label={words.a} placeholder={words.aSample} value={r.a} onChange={(e) => set(rows.map((x, k) => (k === i ? { ...x, a: e.target.value } : x)))} />
          <input aria-label={words.b} placeholder={words.bSample} value={r.b} onChange={(e) => set(rows.map((x, k) => (k === i ? { ...x, b: e.target.value } : x)))} />
          <button type="button" className="pd-icon" aria-label={t('pageDocEdit.row.remove', { n: i + 1 })} onClick={() => set(rows.filter((_, k) => k !== i))}><Icon name="x" /></button>
        </div>
      ))}
      <button type="button" className="wk-btn wk-btn-quiet" onClick={() => setRows([...rows, { a: '', b: '' }])}><Icon name="plus" />{words.add}</button>
    </div>
  );
}

function WriteHours({ part, onSet }: WriteProps) {
  const t = useT();
  return (
    <>
      <TitleField part={part} onSet={onSet} placeholder={t('pageDoc.hours.title')} />
      <Pairs body={part.config.body ?? ''} cut={hourPair} onBody={(body) => onSet({ body })}
        words={{ a: t('pageDocEdit.hours.day'), b: t('pageDocEdit.hours.time'), aSample: t('pageDocEdit.hours.daySample'), bSample: t('pageDocEdit.hours.timeSample'), add: t('pageDocEdit.row.add') }} />
    </>
  );
}

function WriteLinks({ part, onSet }: WriteProps) {
  const t = useT();
  return (
    <>
      <TitleField part={part} onSet={onSet} placeholder={t('pageDocEdit.headingEmpty')} />
      <Pairs body={part.config.body ?? ''} cut={linkPair} onBody={(body) => onSet({ body })}
        words={{ a: t('pageDocEdit.write.linkWords'), b: t('pageDocEdit.write.linkTo'), aSample: '', bSample: t('pageDocEdit.write.linkSample'), add: t('pageDocEdit.row.add') }} />
    </>
  );
}

/* -- Pictures and files ----------------------------------------------------------------------------------- */

const why = (e: unknown, other: string): string => (e instanceof WorkspaceError ? e.message : other);

/** A button that opens the files of the device; a phone offers its camera and its pictures by itself. */
export function PickFiles({ path, accept, many = false, label, icon = 'image', className = 'wk-btn wk-btn-quiet', onDone }: {
  readonly path: string; readonly accept: string; readonly many?: boolean; readonly label: string; readonly icon?: IconName; readonly className?: string;
  readonly onDone: (files: Awaited<ReturnType<ReturnType<typeof useUpload>['send']>>) => void;
}) {
  const t = useT();
  const { send, busy } = useUpload(path);
  const [failed, setFailed] = useState<string | null>(null);
  /* An upload takes a while: it ends in the list as it is then, not as it was when the files were chosen. */
  const done = useRef(onDone);
  done.current = onDone;
  return (
    <span className="pd-pick">
      <label className={`${className}${busy === null ? '' : ' is-busy'}`} data-pick-files="">
        <Icon name={icon} /><span>{busy === null ? label : t('pageDocEdit.uploading', busy)}</span>
        <input type="file" className="ui-sr" accept={accept} multiple={many} disabled={busy !== null}
          onChange={(e) => {
            const files = [...(e.target.files ?? [])];
            e.target.value = '';
            if (files.length === 0) return;
            setFailed(null);
            void send(files).then((got) => done.current(got), (x: unknown) => setFailed(why(x, t('pageDocEdit.uploadFailed'))));
          }} />
      </label>
      {failed !== null && <span className="wk-error" role="alert">{failed}</span>}
    </span>
  );
}

function WriteImage({ part, path, onSet }: WriteProps) {
  const t = useT();
  const url = text(part.config, 'url');
  return (
    <>
      {url !== '' && <figure className="pd-picture"><img src={imageUrl(url)} alt="" /></figure>}
      <PickFiles path={path} accept="image/*" label={t(url === '' ? 'pageDocEdit.picture.pick' : 'pageDocEdit.picture.other')} onDone={([one]) => { if (one !== undefined) onSet({ url: one.ref }); }} />
      <label className="wk-field"><span>{t('pageDocEdit.picture.caption')}</span><input value={part.config.caption ?? ''} onChange={(e) => onSet({ caption: e.target.value })} /></label>
      <label className="wk-field"><span>{t('pageDocEdit.picture.alt')}</span><input value={part.config.alt ?? ''} onChange={(e) => onSet({ alt: e.target.value })} /><small className="pd-says">{t('pageDocEdit.picture.altHint')}</small></label>
    </>
  );
}

/** The list inside a JSON kind: read, changed, and written back with every key it had. */
function inner(part: DraftPart, key: string): { readonly all: Record<string, unknown>; readonly list: Record<string, unknown>[] } {
  let all: Record<string, unknown> = {};
  try { const v: unknown = JSON.parse(part.config.json ?? '{}'); if (typeof v === 'object' && v !== null && !Array.isArray(v)) all = v as Record<string, unknown>; } catch { /* empty */ }
  return { all, list: Array.isArray(all[key]) ? (all[key] as Record<string, unknown>[]) : [] };
}
const word = (v: unknown): string => (typeof v === 'string' ? v : '');
const swap = <T,>(list: readonly T[], i: number, by: number): T[] => { const next = [...list]; const [one] = next.splice(i, 1); next.splice(i + by, 0, one); return next; };

function WriteGallery({ part, path, onSet }: WriteProps) {
  const t = useT();
  const { all, list } = inner(part, 'shots');
  const set = (shots: readonly Record<string, unknown>[]) => onSet({ json: JSON.stringify({ ...all, shots }) });
  return (
    <>
      <TitleField part={part} onSet={onSet} placeholder={t('pageDocEdit.headingEmpty')} />
      <ul className="pd-shot-rows">
        {list.map((s, i) => (
          <li key={`${i}${word(s.url)}`}>
            <img src={imageUrl(word(s.url))} alt="" loading="lazy" />
            <input aria-label={t('pageDocEdit.picture.captionOf', { n: i + 1 })} placeholder={t('pageDocEdit.picture.caption')} value={word(s.caption)}
              onChange={(e) => set(list.map((x, k) => (k === i ? { ...x, caption: e.target.value === '' ? null : e.target.value } : x)))} />
            <RowKeys n={i + 1} first={i === 0} last={i === list.length - 1} onMove={(by) => set(swap(list, i, by))} onRemove={() => set(list.filter((_, k) => k !== i))} />
          </li>
        ))}
      </ul>
      <PickFiles path={path} many accept="image/*" label={t('pageDocEdit.picture.add')} icon="plus" onDone={(files) => set([...list, ...files.filter((f) => f.image).map((f) => ({ url: f.ref, caption: null, alt: null }))])} />
      {shotsOf(part.config).length > 0 && <p className="pd-says">{t('pageDocEdit.picture.count', { count: shotsOf(part.config).length })}</p>}
    </>
  );
}

function WriteFiles({ part, path, onSet }: WriteProps) {
  const t = useT();
  const { all, list } = inner(part, 'files');
  const set = (files: readonly Record<string, unknown>[]) => onSet({ json: JSON.stringify({ ...all, files }) });
  return (
    <>
      <TitleField part={part} onSet={onSet} placeholder={t('pageDocEdit.headingEmpty')} />
      <ul className="pd-shot-rows">
        {list.map((f, i) => (
          <li key={`${i}${word(f.url)}`}>
            <Icon name="file" />
            <input aria-label={t('pageDocEdit.file.nameOf', { n: i + 1 })} value={word(f.label)} onChange={(e) => set(list.map((x, k) => (k === i ? { ...x, label: e.target.value } : x)))} />
            <RowKeys n={i + 1} first={i === 0} last={i === list.length - 1} onMove={(by) => set(swap(list, i, by))} onRemove={() => set(list.filter((_, k) => k !== i))} />
          </li>
        ))}
      </ul>
      <PickFiles path={path} many accept={FILES} label={t('pageDocEdit.file.add')} icon="plus" onDone={(files) => set([...list, ...files.map((f) => ({ label: f.label, url: f.ref, note: null, size: f.says }))])} />
    </>
  );
}

export const FILES = `image/*,${FILE_ACCEPT}`;

function RowKeys({ n, first, last, onMove, onRemove }: { n: number; first: boolean; last: boolean; onMove: (by: number) => void; onRemove: () => void }) {
  const t = useT();
  return (
    <span className="pd-row-keys">
      <button type="button" className="pd-icon" disabled={first} aria-label={t('pageDocEdit.row.up', { n })} onClick={() => onMove(-1)}><Icon name="up" /></button>
      <button type="button" className="pd-icon" disabled={last} aria-label={t('pageDocEdit.row.down', { n })} onClick={() => onMove(1)}><Icon name="down" /></button>
      <button type="button" className="pd-icon" aria-label={t('pageDocEdit.row.remove', { n })} onClick={onRemove}><Icon name="x" /></button>
    </span>
  );
}
