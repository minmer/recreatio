/**
 * BILDER UND DATEIEN EINER SEITE WÄHLEN (0062, 0063) — im Editor der Slajdy
 * und in den Bausteinen aus den Ereignisseiten (Osoby, Galeria, Pliki, Mapa).
 *
 * Altbestand: `ImagePicker` und `DocumentPicker`. Sie schreiben die gewählte
 * Adresse zurück; ein Feld daneben nimmt weiterhin jede andere Adresse an —
 * eine Datei, die woanders liegt, bleibt so gültig wie zuvor.
 */

import { useEffect, useRef, useState, type CSSProperties } from 'react';

import {
  deletePageImage, describeFile, FILE_ACCEPT, imageRef, isAudioType, isImageType, isMediaType, isVideoType, loadPageImages, mediaAccept, typeOfFile,
  SEALED_TYPE, uploadPageFile, uploadPageImage, usesOf, type PageImageRow
} from './pageImages';
import { WorkspaceError } from '../core/session';
import { imageUrl } from './slides/slideLook';
import { askText } from '../ui/dialogs';
import { t as say, useT } from '../core/i18n';
import { pageKeyOf } from './page';

/**
 * Die Dateien einer Seite — einmal geholt, danach von Hand nachgeführt.
 * 0155 — `sealed`: die Seite ist versiegelt (ihr Schlüssel ist in diesem Tab), ihre Dateien also auch.
 * Eine versiegelte Datei, die nicht aufgeht, steht nicht zur Wahl.
 */
function usePageFiles(path: string) {
  const [files, setFiles] = useState<readonly PageImageRow[] | null>(null);
  const [sealed, setSealed] = useState(false);

  useEffect(() => {
    let alive = true;
    loadPageImages(path)
      .then((found) => {
        if (!alive) return;
        setFiles(found.images.filter((one) => one.contentType !== SEALED_TYPE));
        setSealed(pageKeyOf(path) !== null);
      })
      .catch(() => { if (alive) setFiles([]); });
    return () => { alive = false; };
  }, [path]);

  return { files, setFiles, sealed };
}

/** Take a file away. Shown somewhere else, too: the person is told where and decides. `false`: it stays. */
async function takeAway(id: string): Promise<boolean> {
  try {
    await deletePageImage(id);
    return true;
  } catch (e) {
    const uses = usesOf(e);
    if (uses === null) throw e;
    const where = [
      ...uses.pages.map((path) => `#/${path}`),
      ...(uses.cards > 0 ? [say('pages.files.usedCard')] : []),
      ...(uses.others > 0 ? [say('pages.files.usedOthers')] : [])
    ].join(', ');
    if (!(await askText(say('pages.files.removeUsed', { where })))) return false;
    await deletePageImage(id, true);
    return true;
  }
}

/**
 * Ein Bild wählen oder hochladen. Die Bilder gehören der Seite: wer sie
 * öffnen kann, sieht sie — das steht dabei.
 */
export function ImagePicker({ path, value, busy, onPick }: {
  path: string;
  value: string;
  busy: boolean;
  onPick: (url: string) => void;
}) {
  const t = useT();
  const { files, setFiles, sealed } = usePageFiles(path);
  const [working, setWorking] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const input = useRef<HTMLInputElement | null>(null);

  const upload = async (file: File) => {
    setWorking(true);
    setFailed(null);
    try {
      const made = await uploadPageImage(path, file);
      setFiles((was) => [made, ...(was ?? [])]);
      onPick(imageRef(made.id));
    } catch (e) {
      setFailed(e instanceof WorkspaceError ? e.message : t('pages.files.imageFailed'));
    } finally {
      setWorking(false);
    }
  };

  return (
    <div className="se-images">
      <div className="se-thumbs">
        {(files ?? []).filter((one) => isImageType(one.contentType)).map((one) => {
          const ref = imageRef(one.id);
          return (
            <span key={one.id} className={`se-thumb${value === ref ? ' is-on' : ''}`}>
              <button type="button" disabled={busy} title={one.name ?? ''} onClick={() => onPick(ref)}
                style={{ backgroundImage: `url(${JSON.stringify(imageUrl(ref))})` } as CSSProperties} aria-label={t('pages.files.pick', { name: one.name ?? t('pages.files.image') })} />
              <button type="button" className="se-thumb-x" disabled={busy} aria-label={t('pages.files.removeImage')}
                onClick={async () => {
                  if (!(await askText(t(one.shown === true || value === ref ? 'pages.files.removeAskShown' : 'pages.files.removeAsk')))) return;
                  void takeAway(one.id).then((gone) => { if (gone) setFiles((was) => (was ?? []).filter((x) => x.id !== one.id)); })
                    .catch((e: unknown) => setFailed(e instanceof WorkspaceError ? e.message : t('pages.files.removeFailed')));
                }}>×</button>
            </span>
          );
        })}
        <button type="button" className="se-thumb se-thumb-add" disabled={busy || working} onClick={() => input.current?.click()}>
          {working ? t('pages.files.uploading') : t('pages.files.uploadImage')}
        </button>
        <input ref={input} type="file" accept="image/jpeg,image/png,image/webp,image/gif,image/avif" hidden
          onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ''; if (file) void upload(file); }} />
      </div>
      <span className="wk-hint">{t(sealed ? 'pages.files.imagesSealedHint' : 'pages.files.imagesHint')}</span>
      {failed !== null && <span className="wk-error">{failed}</span>}
    </div>
  );
}

/**
 * Eine Datei wählen oder hochladen — Altbestand: `DocumentPicker`. Hochladen
 * füllt die Adresse und, nur wo es noch leer ist, Name und Grösse: eine Datei,
 * mit einem Klick hinzugefügt, ist schon ein fertiger Eintrag.
 */
export function FilePicker({ path, value, busy, onPick }: {
  path: string;
  value: string;
  busy: boolean;
  onPick: (url: string, name: string, size: string) => void;
}) {
  const t = useT();
  const { files, setFiles, sealed } = usePageFiles(path);
  const [working, setWorking] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const input = useRef<HTMLInputElement | null>(null);

  const upload = async (file: File) => {
    setWorking(true);
    setFailed(null);
    try {
      const type = typeOfFile(file);
      if (type === null) throw new WorkspaceError(t('pages.files.badFile'));
      const made = await uploadPageFile(path, file, file.name, type);
      setFiles((was) => [made, ...(was ?? [])]);
      onPick(imageRef(made.id), file.name, describeFile(file.name, file.size));
    } catch (e) {
      setFailed(e instanceof WorkspaceError ? e.message : t('pages.files.fileFailed'));
    } finally {
      setWorking(false);
    }
  };

  const documents = (files ?? []).filter((one) => !isImageType(one.contentType) && !isMediaType(one.contentType));

  return (
    <div className="pe-files">
      {documents.length > 0 && (
        <select className="pe-files-pick" value={documents.some((one) => imageRef(one.id) === value) ? value : ''} disabled={busy}
          aria-label={t('pages.files.fromPage')}
          onChange={(e) => {
            const one = documents.find((x) => imageRef(x.id) === e.target.value);
            if (one !== undefined) onPick(imageRef(one.id), one.name ?? t('pages.files.file'), describeFile(one.name ?? '', one.size));
          }}>
          <option value="">{t('pages.files.fromPageOption')}</option>
          {documents.map((one) => <option key={one.id} value={imageRef(one.id)}>{one.name ?? one.id} · {describeFile(one.name ?? '', one.size)}</option>)}
        </select>
      )}
      <button type="button" className="wk-btn wk-btn-quiet pe-files-add" disabled={busy || working} onClick={() => input.current?.click()}>
        {working ? t('pages.files.uploading') : t('pages.files.uploadFile')}
      </button>
      <input ref={input} type="file" accept={`${FILE_ACCEPT},image/*`} hidden
        onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ''; if (file) void upload(file); }} />
      <span className="wk-hint">{t(sealed ? 'pages.files.filesSealedHint' : 'pages.files.filesHint')}</span>
      {failed !== null && <span className="wk-error">{failed}</span>}
    </div>
  );
}

/**
 * 2026-10-19 — EIN FILM ODER EIN KLANG der Seite (Präsentation): wählen oder
 * hochladen. So offen wie die Seite, wie ihre Bilder.
 */
export function MediaPicker({ path, kind, value, busy, onPick }: {
  path: string;
  kind: 'video' | 'audio';
  value: string;
  busy: boolean;
  onPick: (url: string) => void;
}) {
  const t = useT();
  const { files, setFiles, sealed } = usePageFiles(path);
  const [working, setWorking] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const input = useRef<HTMLInputElement | null>(null);
  const fits = kind === 'video' ? isVideoType : isAudioType;
  const list = (files ?? []).filter((one) => fits(one.contentType));

  const upload = async (file: File) => {
    setWorking(true);
    setFailed(null);
    try {
      const type = typeOfFile(file);
      if (type === null || !fits(type)) throw new WorkspaceError(t(kind === 'video' ? 'pages.files.onlyVideo' : 'pages.files.onlySound'));
      const made = await uploadPageFile(path, file, file.name, type);
      setFiles((was) => [made, ...(was ?? [])]);
      onPick(imageRef(made.id));
    } catch (e) {
      setFailed(e instanceof WorkspaceError ? e.message : t('pages.files.fileFailed'));
    } finally {
      setWorking(false);
    }
  };

  return (
    <div className="pe-files">
      {list.length > 0 && (
        <select className="pe-files-pick" value={list.some((one) => imageRef(one.id) === value) ? value : ''} disabled={busy}
          aria-label={t(kind === 'video' ? 'pages.files.videoFromPage' : 'pages.files.soundFromPage')}
          onChange={(e) => { if (e.target.value !== '') onPick(e.target.value); }}>
          <option value="">{t(kind === 'video' ? 'pages.files.videoOption' : 'pages.files.soundOption')}</option>
          {list.map((one) => <option key={one.id} value={imageRef(one.id)}>{one.name ?? one.id} · {describeFile(one.name ?? '', one.size)}</option>)}
        </select>
      )}
      <button type="button" className="wk-btn wk-btn-quiet pe-files-add" disabled={busy || working} onClick={() => input.current?.click()}
        title={t(sealed ? 'pages.files.mediaSealedHint' : 'pages.files.mediaHint')}>
        {working ? t('pages.files.uploading') : t(kind === 'video'
          ? (sealed ? 'pages.files.uploadVideoSealed' : 'pages.files.uploadVideo')
          : (sealed ? 'pages.files.uploadSoundSealed' : 'pages.files.uploadSound'))}
      </button>
      <input ref={input} type="file" accept={mediaAccept(kind)} hidden
        onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ''; if (file) void upload(file); }} />
      {failed !== null && <span className="wk-error">{failed}</span>}
    </div>
  );
}
