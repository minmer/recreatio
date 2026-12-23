/**
 * THE PICTURE OF A SERIES, DRAWN (2026-12-23): header (wide on desktop, narrow on a phone, cut around the focal point), card,
 * thumb or faded background; the author sets the focal point with one click and drops a new picture on it. `AccentScope` gives
 * everything inside the series' accent colour for light and dark mode.
 *
 * <code>
 *   &lt;SeriesPicture at={pictureOfText(text, places, look)} size="header" openFile={(r) =&gt; store.openFile(r)} /&gt;
 *   &lt;SeriesPicture … onSet={(owner, picture) =&gt; save(owner, picture)} upload={(f) =&gt; store.upload(f)} owner={project.id} /&gt;
 *   &lt;div className="my-board"&gt;&lt;SeriesPicture at={…} size="background" … /&gt; …&lt;/div&gt;   (the board must be position: relative)
 *   &lt;AccentScope at={…}&gt; … color: var(--sermon-accent) … &lt;/AccentScope&gt;
 *   &lt;PictureDrop upload={…} current={project.data.picture} onPicture={(p) =&gt; save(project.id, p)}&gt;row&lt;/PictureDrop&gt;
 * </code>
 *
 * The accent stands in `--sermon-accent` (and `--sermon-accent-light` / `--sermon-accent-dark`); outside a scope with an accent it
 * is the app's `--wk-accent`. Use it as `var(--sermon-accent, var(--wk-accent))`.
 */

import { useEffect, useRef, useState, type CSSProperties, type DragEvent, type ReactNode } from 'react';

import { useT, type T } from '../../../core/i18n';
import { WorkspaceError } from '../../../core/session';
import type { MediaRef } from '../../../cogita/schema';
import { ask } from '../../../ui/dialogs';
import { Icon } from '../../../ui/icons';
import { accentPair, contrast, DARK_BG, LIGHT_BG, objectPosition, rgbOf, type Picture, type PictureAt } from '../picture';
import { WHOLE_MAX } from '../../../cogita/media/fileLimit';
import { accentOfFile, accentOfImage } from './measure';
import { focusByKey, focusFromClick, hexColor, pictureWith, pictureWithFile, rawOf } from './pictureTools';

export interface SeriesPictureProps {
  readonly at: PictureAt | null;
  readonly size: 'header' | 'card' | 'thumb' | 'background';
  readonly openFile: (ref: MediaRef) => Promise<string | null>;
  /** The author may set the focal point, drop another picture, or remove it: the new value of the `picture` field of `at.owner`. */
  readonly onSet?: (owner: string, picture: Record<string, unknown> | null) => void;
  readonly title?: string;
  /** With `onSet`: store a new picture file (the library store's `upload`) — the author may then choose or drop one. */
  readonly upload?: (file: File) => Promise<MediaRef>;
  /** With `onSet` and `upload`: the entry a picture goes to when none is shown yet (`at` null), e.g. the structure's project. */
  readonly owner?: string;
  readonly className?: string;
}

type Raw = Record<string, unknown>;
type Upload = (file: File) => Promise<MediaRef>;

/** The focal point as custom properties (CSS draws with them: `object-position`, the marker). */
const positioned = (pic: Picture): CSSProperties =>
  ({ '--sp-pos': objectPosition(pic), '--sp-x': `${pic.focus.x * 100}%`, '--sp-y': `${pic.focus.y * 100}%` }) as CSSProperties;
const cls = (...names: (string | false | undefined)[]): string => names.filter(Boolean).join(' ');
const hasFiles = (e: DragEvent): boolean => [...e.dataTransfer.types].includes('Files');
const imageIn = (e: DragEvent): File | undefined => [...e.dataTransfer.files].find((f) => f.type.startsWith('image/'));

/** The blob address of a stored file — `'failed'`: it could not be opened. */
function useFileUrl(ref: MediaRef | null, openFile: (ref: MediaRef) => Promise<string | null>): string | null | 'failed' {
  const [url, setUrl] = useState<string | null | 'failed'>(null);
  const key = ref === null ? '' : `${ref.library ?? ''}:${ref.file}`;
  useEffect(() => {
    if (ref === null) { setUrl(null); return undefined; }
    let alive = true;
    setUrl(null);
    openFile(ref).then((u) => { if (alive) setUrl(u ?? 'failed'); }, () => { if (alive) setUrl('failed'); });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the file, not the object, decides
  }, [key]);
  return url;
}

/** A new picture file: checked, stored, its colour measured — the new `picture` record. */
export async function attachPicture(file: File, upload: Upload, current: Raw | null | undefined, t: T): Promise<Raw> {
  if (!file.type.startsWith('image/')) throw new WorkspaceError(t('sermonPictures.picture.notImage', { name: file.name }));
  if (file.size > WHOLE_MAX) throw new WorkspaceError(t('sermonPictures.picture.tooBig', { mb: WHOLE_MAX / 1048576 }));
  const [ref, measured] = await Promise.all([upload(file), accentOfFile(file)]);
  return pictureWithFile(current, ref, measured);
}

export function SeriesPicture({ at, size, openFile, onSet, title, upload, owner, className }: SeriesPictureProps) {
  const t = useT();
  const pic = at?.picture ?? null;
  const url = useFileUrl(pic?.file ?? null, openFile);
  const img = useRef<HTMLImageElement>(null);
  const [natural, setNatural] = useState<{ w: number; h: number } | null>(null);
  const [drag, setDrag] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const chooser = useRef<HTMLInputElement>(null);

  const aim = useRef<'shown' | 'own'>('shown');

  /* The author: every size but the background; the full tools only on a header or a card (a thumb takes a drop or a click). */
  const author = onSet !== undefined && size !== 'background';
  const tools = author && size !== 'thumb';
  /* The shown picture is inherited (the series', the day's): it may be changed there, or this place gets its own. */
  const inherited = at !== null && owner !== undefined && at.owner !== owner;
  const target = at?.owner ?? owner;
  const canFile = author && upload !== undefined && (target !== undefined || owner !== undefined);
  if (pic === null && !(author && owner !== undefined)) return null;

  const alt = pic?.alt || title || '';
  if (size === 'background') {
    if (pic === null || url === null || url === 'failed') return null;
    return (
      <div className={cls('sp-bg', className)} aria-hidden="true" style={positioned(pic)}>
        <img src={url} alt="" />
      </div>
    );
  }

  const set = (picture: Record<string, unknown> | null) => { if (onSet !== undefined && target !== undefined) onSet(target, picture); };
  const raw = pic === null ? null : rawOf(pic);
  /* 'own': a new picture of this place (`owner`), else the shown one (`at.owner`) gets the new file. */
  const take = async (file: File | undefined, to: 'shown' | 'own') => {
    if (file === undefined || upload === undefined) return;
    setBusy(true);
    setFailed(null);
    try {
      const own = to === 'own' || pic === null;
      const next = await attachPicture(file, upload, own ? null : raw, t);
      if (own && owner !== undefined && onSet !== undefined) onSet(owner, next); else set(next);
    } catch (e) { setFailed(e instanceof WorkspaceError ? e.message : t('sermonPictures.picture.uploadFailed')); } finally { setBusy(false); }
  };
  const drop = canFile ? {
    onDragOver: (e: DragEvent) => { if (!hasFiles(e)) return; e.preventDefault(); setDrag(true); },
    onDragLeave: () => setDrag(false),
    onDrop: (e: DragEvent) => { if (!hasFiles(e)) return; e.preventDefault(); setDrag(false); const f = imageIn(e); if (f === undefined) setFailed(t('sermonPictures.picture.dropImage')); else void take(f, inherited ? 'own' : 'shown'); }
  } : {};
  const pair = pic !== null && pic.accent !== '' ? accentPair(pic.accent) : null;
  const vars = {
    ...(pic === null ? {} : positioned(pic)),
    ...(pair === null ? {} : { '--sermon-accent-light': pair.light, '--sermon-accent-dark': pair.dark })
  } as CSSProperties;

  const focusAt = (clientX: number, clientY: number, box: DOMRect) => {
    if (pic === null || raw === null) return;
    const focus = focusFromClick({ x: clientX - box.left, y: clientY - box.top }, { w: box.width, h: box.height }, natural, pic.focus);
    set(pictureWith(raw, { focus }));
  };

  const waits = pic !== null && pic.file === null;
  const choose = (to: 'shown' | 'own') => { aim.current = to; chooser.current?.click(); };
  const frame = pic === null ? (
    size === 'thumb' ? (
      <button type="button" className="sp-empty" disabled={busy || !canFile} aria-label={t('sermonPictures.picture.choose')} title={t('sermonPictures.picture.empty')} onClick={() => choose('own')}>
        <Icon name="image" />
      </button>
    ) : (
      <div className="sp-empty">
        <Icon name="image" />
        <span>{busy ? t('sermonPictures.picture.uploading') : t('sermonPictures.picture.empty')}</span>
      </div>
    )
  ) : waits || url === 'failed' ? (
    <div className="sp-wait" role="img" aria-label={alt || t('sermonPictures.picture.alt')}>
      <Icon name="image" />
      {size !== 'thumb' && <span>{waits ? t('sermonPictures.picture.waits', { path: pic.package }) : t('sermonPictures.picture.unreadable')}</span>}
    </div>
  ) : url === null ? (
    <div className="sp-wait" aria-busy="true" />
  ) : (
    <img ref={img} src={url} alt={alt} onLoad={(e) => setNatural({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })} />
  );

  const showCaption = size !== 'thumb' && pic !== null && (pic.caption !== '' || pic.credit !== '');
  return (
    <figure className={cls('sp-pic', className)} data-size={size} data-author={author || undefined} data-drop={drag || undefined} data-empty={pic === null || undefined} style={vars} {...drop}>
      {canFile && <input ref={chooser} type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; void take(f, aim.current); }} />}
      {tools && pic !== null && pic.file !== null && url !== null && url !== 'failed' ? (
        <div
          className="sp-frame" role="button" tabIndex={0} data-focus-set=""
          aria-label={t('sermonPictures.picture.focusLabel', { x: Math.round(pic.focus.x * 100), y: Math.round(pic.focus.y * 100) })}
          title={t('sermonPictures.picture.focusHint')}
          onClick={(e) => focusAt(e.clientX, e.clientY, e.currentTarget.getBoundingClientRect())}
          onKeyDown={(e) => { const next = focusByKey(e.key, e.shiftKey, pic.focus); if (next !== null && raw !== null) { e.preventDefault(); set(pictureWith(raw, { focus: next })); } }}
        >
          {frame}
          <span className="sp-mark" aria-hidden="true" />
        </div>
      ) : <div className="sp-frame">{frame}</div>}
      {showCaption && (
        <figcaption className="sp-caption">
          {pic.caption !== '' && <span>{pic.caption}</span>}
          {pic.credit !== '' && <span className="sp-credit">{t('sermonPictures.picture.credit', { credit: pic.credit })}</span>}
        </figcaption>
      )}
      {tools && (
        <div className="sp-tools">
          {at !== null && <p className="sp-level">{t(`sermonPictures.picture.level.${at.level}`)}</p>}
          {pic !== null && pic.file !== null && <p className="sp-tip">{t('sermonPictures.picture.focusHint')}</p>}
          <div className="wk-actions">
            {canFile && (
              <button type="button" className="wk-btn wk-btn-line" disabled={busy} onClick={() => choose('shown')}>
                {busy ? t('sermonPictures.picture.uploading') : pic === null ? t('sermonPictures.picture.choose') : inherited ? t(`sermonPictures.picture.replaceShared.${at?.level ?? 'project'}`) : t('sermonPictures.picture.replace')}
              </button>
            )}
            {canFile && inherited && (
              <button type="button" className="wk-btn wk-btn-line" disabled={busy} onClick={() => choose('own')}>{t('sermonPictures.picture.ownHere')}</button>
            )}
            {pic !== null && raw !== null && !inherited && (
              <button type="button" className="wk-link-btn" disabled={busy} onClick={() => {
                void ask({ title: t('sermonPictures.picture.removeAsk'), confirm: t('sermonPictures.picture.remove'), danger: true }).then((yes) => { if (yes) set(null); });
              }}>{t('sermonPictures.picture.remove')}</button>
            )}
          </div>
          {pic !== null && raw !== null && (
            <AccentTools accent={pic.accent} onAccent={(accent) => set(pictureWith(raw, { accent }))} measure={img.current === null ? null : () => accentOfImage(img.current!)} />
          )}
          {failed !== null && <p className="wk-error">{failed}</p>}
        </div>
      )}
    </figure>
  );
}

/** The accent: picked, taken from the picture, or none — with how it reads in light and dark mode. */
function AccentTools({ accent, onAccent, measure }: { accent: string; onAccent: (accent: string) => void; measure: (() => string) | null }) {
  const t = useT();
  const [none, setNone] = useState(false);
  const pair = accent === '' ? null : accentPair(accent);
  return (
    <div className="sp-accent-tools">
      <label className="sp-color">
        <span>{t('sermonPictures.accent.label')}</span>
        <input type="color" value={accent === '' ? '#7a5a2e' : accent} onChange={(e) => { const hex = hexColor(e.target.value); if (hex !== '') onAccent(hex); }} />
      </label>
      {measure !== null && (
        <button type="button" className="wk-link-btn" onClick={() => { const hex = measure(); setNone(hex === ''); if (hex !== '') onAccent(hex); }}>{t('sermonPictures.accent.fromPicture')}</button>
      )}
      {accent !== '' && <button type="button" className="wk-link-btn" onClick={() => onAccent('')}>{t('sermonPictures.accent.clear')}</button>}
      {pair !== null && (
        <span className="sp-swatches">
          <span className="sp-swatch" data-on="light" title={t('sermonPictures.accent.ratio', { ratio: contrast(rgbOf(pair.light), LIGHT_BG).toFixed(1) })}>{t('sermonPictures.accent.light')}</span>
          <span className="sp-swatch" data-on="dark" title={t('sermonPictures.accent.ratio', { ratio: contrast(rgbOf(pair.dark), DARK_BG).toFixed(1) })}>{t('sermonPictures.accent.dark')}</span>
        </span>
      )}
      {none && <p className="wk-note">{t('sermonPictures.accent.noneFound')}</p>}
    </div>
  );
}

/** The accent of the series for everything inside: `--sermon-accent`, readable in the current mode (light / dark). */
export function AccentScope({ at, children, className }: { at: PictureAt | null; children: ReactNode; className?: string }) {
  const accent = at?.picture.accent ?? '';
  const pair = accent === '' ? null : accentPair(accent);
  return (
    <div className={cls('sp-accent', className)} data-accent={pair === null ? undefined : accent}
      style={pair === null ? undefined : { '--sermon-accent-light': pair.light, '--sermon-accent-dark': pair.dark } as CSSProperties}>
      {children}
    </div>
  );
}

/**
 * A DROP TARGET FOR A PICTURE around anything (a structure's row in Porządek): an image dropped on it is stored, its colour
 * measured, and `onPicture` gets the new `picture` record for that entry (save it as its `picture` field).
 */
export function PictureDrop({ upload, current, onPicture, children, className }: {
  upload: (file: File) => Promise<MediaRef>;
  current: unknown;
  onPicture: (picture: Record<string, unknown>) => void;
  children: ReactNode;
  className?: string;
}) {
  const t = useT();
  const [drag, setDrag] = useState(false);
  const [state, setState] = useState<{ busy: boolean; failed: string | null }>({ busy: false, failed: null });
  const raw = typeof current === 'object' && current !== null && !Array.isArray(current) ? current as Record<string, unknown> : null;
  return (
    <div
      className={cls('sp-drop', className)} data-drop={drag || undefined} data-busy={state.busy || undefined}
      onDragOver={(e) => { if (!hasFiles(e)) return; e.preventDefault(); setDrag(true); }}
      onDragLeave={() => setDrag(false)}
      onDrop={(e) => {
        if (!hasFiles(e)) return;
        e.preventDefault();
        setDrag(false);
        const file = imageIn(e);
        if (file === undefined) { setState({ busy: false, failed: t('sermonPictures.picture.dropImage') }); return; }
        setState({ busy: true, failed: null });
        attachPicture(file, upload, raw, t).then(
          (picture) => { setState({ busy: false, failed: null }); onPicture(picture); },
          (err: unknown) => setState({ busy: false, failed: err instanceof WorkspaceError ? err.message : t('sermonPictures.picture.uploadFailed') })
        );
      }}
    >
      {children}
      {(drag || state.busy) && <p className="sp-drop-say" role="status">{state.busy ? t('sermonPictures.picture.uploading') : t('sermonPictures.picture.dropHere')}</p>}
      {state.failed !== null && <p className="wk-error">{state.failed}</p>}
    </div>
  );
}
