/**
 * 2026-12-11 — MEDIEN HOCHLADEN (documentation/cogita-layers/DESIGN.md §5): eine oder mehrere Dateien wählen, im Browser messen
 * und versiegelt in Stücken hochladen (`uploadMedia`), mit Fortschritt und „Abbrechen"; danach steht jede als Doc `media` in der
 * Baza (`save`, Vorgabe) — oder ersetzt die Datei eines vorhandenen Mediums (`replace`: Name und bleibender Name bleiben).
 * Für Autoren (Odcinki, der Import eines Pakets ohne Dateien).
 */

import { useContext, useRef, useState } from 'react';
import { useT } from '../../core/i18n';
import { WorkspaceError } from '../../core/session';
import { mediaJson, timeText, type MediaDoc } from '../layers/layers';
import type { CogitaLibrary } from '../store';
import { CogitaContext } from '../ui';
import { useMediaAccess } from './MediaPlayer';
import { MEDIA_MAX } from './mediaSeal';
import { sizeLabel, uploadMedia } from './mediaStore';
import './media.css';

export interface MediaUploadProps {
  /** Die Baza — sonst die aus dem Zusammenhang. */
  readonly lib?: CogitaLibrary;
  /** Welche Dateien zur Wahl stehen: Ton, Film, beides (Vorgabe), Bilder (2026-12-13: png, jpeg, webp, svg) oder alles davon. */
  readonly accept?: 'audio' | 'video' | 'media' | 'image' | 'any';
  /** Mehrere auf einmal (Segmente). */
  readonly multiple?: boolean;
  /** Als Doc `media` speichern (Vorgabe) — `false`: nur hochladen, der Aufrufer speichert. */
  readonly save?: boolean;
  /** Die Datei dieses Mediums ersetzen. */
  readonly replace?: MediaDoc;
  /** Jedes fertige Medium (gespeichert: mit seiner Kennung). */
  readonly onUploaded: (media: MediaDoc) => void;
}

interface Progress {
  readonly name: string;
  readonly done: number;
  readonly total: number;
  readonly index: number;
  readonly count: number;
}

const IMAGES = 'image/png,image/jpeg,image/webp,image/svg+xml,.png,.jpg,.jpeg,.webp,.svg';
const ACCEPT = { audio: 'audio/*', video: 'video/*', media: 'audio/*,video/*', image: IMAGES, any: `audio/*,video/*,${IMAGES}` } as const;
/* Die Texte je Auswahl: Bilder heissen nicht „Aufnahme". */
const PICK = { one: 'cogitaMedia.upload.pick', many: 'cogitaMedia.upload.pickMany', hint: 'cogitaMedia.upload.hint' } as const;
const PICK_IMAGE = { one: 'cogitaMedia.upload.pickImage', many: 'cogitaMedia.upload.pickImages', hint: 'cogitaMedia.upload.hintImage' } as const;
const PICK_ANY = { one: 'cogitaMedia.upload.pickAny', many: 'cogitaMedia.upload.pickAnyMany', hint: 'cogitaMedia.upload.hintAny' } as const;

export function MediaUpload({ lib: given, accept = 'media', multiple = false, save = true, replace, onUploaded }: MediaUploadProps) {
  const t = useT();
  const ctx = useContext(CogitaContext);
  const lib = given ?? ctx?.lib ?? null;
  useMediaAccess(lib);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [done, setDone] = useState<readonly MediaDoc[]>([]);
  const abort = useRef<AbortController | null>(null);
  const input = useRef<HTMLInputElement | null>(null);

  if (lib === null || !lib.writes) return null;

  const run = async (files: readonly File[]) => {
    setFailed(null);
    const controller = new AbortController();
    abort.current = controller;
    try {
      for (const [index, file] of files.entries()) {
        setProgress({ name: file.name, done: 0, total: file.size, index, count: files.length });
        const uploaded = await uploadMedia(lib, file, (d, total) => setProgress({ name: file.name, done: d, total, index, count: files.length }), controller.signal);
        let media: MediaDoc = replace === undefined ? uploaded : { ...uploaded, name: replace.name, ...(replace.ref === undefined ? {} : { ref: replace.ref }) };
        if (save) {
          const had = replace === undefined ? undefined : lib.docs('media').find((e) => e.id === replace.id);
          const { package: _package, ...kept } = (had?.data ?? {}) as Record<string, unknown>;
          const entry = await lib.saveDoc('media', { ...kept, ...mediaJson(media) }, had?.id);
          media = { ...media, id: entry.id };
        }
        setDone((list) => [...list, media]);
        onUploaded(media);
      }
    } catch (error) {
      if (controller.signal.aborted) setFailed(t('cogitaMedia.upload.cancelled'));
      else setFailed(error instanceof WorkspaceError ? error.message : t('cogitaMedia.upload.failed'));
    } finally {
      setProgress(null);
      abort.current = null;
      if (input.current !== null) input.current.value = '';
    }
  };

  const words = accept === 'image' ? PICK_IMAGE : accept === 'any' ? PICK_ANY : PICK;
  const percent = progress === null || progress.total === 0 ? 0 : Math.round((progress.done / progress.total) * 100);
  return (
    <div className="cg-media-upload" data-media-upload="">
      <label className="wk-field">
        <span>{t(replace === undefined ? (multiple ? words.many : words.one) : 'cogitaMedia.upload.replace')}</span>
        <input ref={input} type="file" accept={ACCEPT[accept]} multiple={multiple} disabled={progress !== null}
          onChange={(e) => { const files = [...(e.target.files ?? [])]; if (files.length > 0) void run(files); }} />
      </label>
      <p className="cg-media-meta">{t(words.hint, { mb: MEDIA_MAX / 1024 / 1024 })}</p>
      {progress !== null && (
        <div role="status">
          <p className="cg-media-meta">
            {progress.count > 1
              ? t('cogitaMedia.upload.progressMany', { name: progress.name, index: progress.index + 1, count: progress.count, percent })
              : t('cogitaMedia.upload.progress', { name: progress.name, percent })}
          </p>
          <progress max={100} value={percent} />
          <button type="button" className="wk-btn wk-btn-quiet wk-btn-small" onClick={() => abort.current?.abort()}>{t('common.cancel')}</button>
        </div>
      )}
      {failed !== null && <p className="wk-error" role="alert">{failed}</p>}
      {done.length > 0 && (
        <ul className="cg-media-list">
          {done.map((m, i) => (
            <li key={`${m.file?.file ?? i}`} className="cg-media-item">
              <strong>{m.name}</strong>
              <span className="cg-media-meta">
                {[m.mime, m.duration === null ? t('cogitaMedia.upload.noDuration') : timeText(Math.round(m.duration)), sizeLabel(m.size, t.locale)].filter((x) => x !== '').join(' · ')}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
