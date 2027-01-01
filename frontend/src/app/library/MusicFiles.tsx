/**
 * 2026-10-26 — DIE DATEIEN EINES WERKS DER MUSIK: die Spuren eines Nagrania (das Ganze, oder die Stimmen und
 * Instrumente, die zusammen klingen) und die Dateien der Nuty (Partitur, Stimmen, Notensatz).
 *
 * Jede Datei wird im Browser versiegelt, wie alles in der Bibliothek (`LibraryStore.upload`), und erst geöffnet,
 * wenn jemand sie hören oder sehen will (`openFile`) — eine Seite mit fünf Spuren lädt nicht fünf Dateien.
 * Eine Spur heisst nach ihrem Dateinamen, so gut es geht („Barka - Sopran.mp3" → Sopran, `guessVoice`).
 *
 * Zusammen gespielt wird hier nichts: das tut die Seite des Liedes (`voices/VoicePlayer.tsx`). Hat eine Spur eine kleine Kopie zum
 * Hören (`listen`), klingt hier diese.
 */

import { useEffect, useId, useState } from 'react';
import { LIMITS_MB } from '../cogita/media/fileLimit';

import { removeFile } from '../cogita/files';
import type { MediaRef } from '../cogita/schema';
import { WorkspaceError } from '../core/session';
import { useT } from '../core/i18n';
import { viewPath } from '../routes';
import { ask } from '../ui/dialogs';
import { itemsOf, TRACK_ROLES, type EntryData } from './libraryKinds';
import type { LibraryStore } from './libraryStore';
import { guessVoice, isWholeLabel, mediaOf, SCORE_LABELS, VOICES } from './music';

type Which = 'tracks' | 'files';

const AUDIO = 'audio/*,.mp3,.m4a,.ogg,.oga,.opus,.wav,.flac,.aac';
const SCORE = '.pdf,image/*,.musicxml,.mxl,.xml,.mid,.midi,.mscz,.ly,.abc';

/** Eine neue Kennung in der Liste — „t" und fünf Zeichen. */
function itemId(taken: ReadonlySet<string>): string {
  for (;;) {
    const id = `t${Math.random().toString(36).slice(2, 7)}`;
    if (!taken.has(id)) return id;
  }
}

/** Was eine Datei der Nuty ist, nach ihrem Namen: eine Stimme, sonst die Partitur (PDF) oder ihr Format. */
function scoreLabel(name: string): string {
  const voice = guessVoice(name);
  if (voice.known && voice.role === 'part') return voice.label;
  if (/\.(musicxml|mxl|xml)$/i.test(name)) return 'MusicXML';
  if (/\.(mid|midi)$/i.test(name)) return 'MIDI';
  return 'Partytura';
}

/** Wie eine Datei gezeigt wird: hören, sehen, als PDF lesen, sonst laden. */
function shownAs(ref: MediaRef): 'audio' | 'image' | 'pdf' | 'download' {
  const name = (ref.name ?? '').toLowerCase();
  const mime = (ref.mime ?? '').toLowerCase();
  if (mime.includes('midi') || /\.(mid|midi)$/.test(name)) return 'download';
  if (ref.type === 'audio') return 'audio';
  if (ref.type === 'image') return 'image';
  if (mime === 'application/pdf' || name.endsWith('.pdf')) return 'pdf';
  return 'download';
}

export function MusicFiles({ store, data, set, commit, readOnly, which, entryId }: {
  store: LibraryStore;
  data: EntryData;
  /** Namen, Rollen, Reihenfolge — gespeichert wie jedes Feld, kurz nach dem Tippen. */
  set: (patch: EntryData) => void;
  /** Dateien — sofort gespeichert: sie liegen schon beim Dienst (`entryDraft.commit`). */
  commit: (patch: EntryData) => Promise<unknown>;
  readOnly: boolean;
  which: Which;
  /** The work's id: with it, a MusicXML file of the sheet music offers „Nagraj w Cantorium" (`cantorium/nowa?nuty=…`). */
  entryId?: string;
}) {
  const t = useT();
  const items = itemsOf(data, which);
  const [busy, setBusy] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [shown, setShown] = useState<string | null>(null);
  const listId = useId();
  const tracks = which === 'tracks';
  const locked = readOnly || busy !== null;
  /* 0172 — a new file goes as far as what was said about this entry; a voice only as far as its singer agreed (nobody is asked yet). */
  const reach = () => store.reachOfNew(entryId, tracks);
  const own = (ref: MediaRef) => (ref.library ?? store.libraryId) === store.libraryId;

  const write = (next: readonly Record<string, unknown>[]) => set({ [which]: next });
  const change = (index: number, patch: Record<string, unknown>) => write(items.map((item, i) => (i === index ? { ...item, ...patch } : item)));
  const move = (index: number, by: -1 | 1) => {
    const next = [...items];
    const [one] = next.splice(index, 1);
    next.splice(index + by, 0, one!);
    write(next);
  };
  /** Die Liste sofort gespeichert — sonst kein Verweis auf eine Datei, die schon oben liegt. */
  const keep = async (next: readonly Record<string, unknown>[]) => {
    if ((await commit({ [which]: next })) === null) throw new WorkspaceError(t('libraryData.music.saveFailed'));
  };

  /* Mehrere Dateien auf einmal: jede versiegelt hinauf und gleich gespeichert (bricht etwas ab, bleibt das schon Hochgeladene). */
  const add = async (files: readonly File[]) => {
    setFailed(null);
    let next = [...items];
    const taken = new Set(next.map((item) => String(item.id ?? '')));
    try {
      for (const [i, file] of files.entries()) {
        setBusy(t('libraryData.music.uploadingN', { n: i + 1, total: files.length, name: file.name }));
        const ref = await store.upload(file, undefined, undefined, await reach());
        const id = itemId(taken);
        taken.add(id);
        let item: Record<string, unknown>;
        if (tracks) {
          const voice = guessVoice(file.name);
          /* Eine einzige Spur, deren Name keine Stimme verrät, ist das ganze Nagranie. */
          item = items.length === 0 && files.length === 1 && !voice.known ? { id, label: 'Całość', role: 'whole', file: ref } : { id, label: voice.label, role: voice.role, file: ref }; // i18n-ignore — dieselbe Bezeichnung wie VOICES (music.ts), Inhalt des Eintrags
        } else {
          item = { id, label: scoreLabel(file.name), file: ref };
        }
        next = [...next, item];
        try {
          await keep(next);
        } catch (e) {
          await removeFile(store.libraryId, ref.file).catch(() => undefined);
          throw e;
        }
      }
    } catch (e) {
      setFailed(e instanceof WorkspaceError ? e.message : t('libraryData.music.uploadFailed'));
    } finally {
      setBusy(null);
    }
  };

  /* Ersetzen: die neue Datei hinauf und gespeichert, dann die alte weg. */
  const replace = async (index: number, file: File) => {
    setFailed(null);
    const before = mediaOf(items[index]?.file);
    try {
      setBusy(t('libraryData.music.uploading', { name: file.name }));
      const ref = await store.upload(file, undefined, undefined, await reach());
      try {
        /* Die Kopie zum Hören gehört zur alten Datei; ohne sie wird die neue selbst gehört. */
        await keep(items.map((item, i) => { if (i !== index) return item; const { listen: _old, lead: _lead, seconds: _seconds, ...rest } = item; return { ...rest, file: ref }; }));
      } catch (e) {
        await removeFile(store.libraryId, ref.file).catch(() => undefined);
        throw e;
      }
      for (const old of [before, mediaOf(items[index]?.listen)]) if (old !== null && own(old)) await removeFile(store.libraryId, old.file).catch(() => undefined);
    } catch (e) {
      setFailed(e instanceof WorkspaceError ? e.message : t('libraryData.music.uploadFailed'));
    } finally {
      setBusy(null);
    }
  };

  /* Entfernen nimmt die Datei mit — sie gehört nur diesem Eintrag; erst wenn der Eintrag sie nicht mehr nennt. */
  const drop = async (index: number) => {
    const item = items[index];
    if (item === undefined) return;
    const label = String(item.label ?? '').trim() || (tracks ? t('libraryData.music.theTrack') : t('libraryData.music.theFile'));
    if (!(await ask({
      title: t('libraryData.music.removeAsk', { label }),
      body: tracks ? t('libraryData.music.removeTrackBody') : t('libraryData.music.removeFileBody'),
      confirm: t('common.delete'),
      danger: true
    }))) return;
    const files = [mediaOf(item.file), mediaOf(item.listen)];
    setFailed(null);
    setBusy(t('libraryData.music.removing'));
    try {
      await keep(items.filter((_, i) => i !== index));
      for (const ref of files) if (ref !== null && own(ref)) await removeFile(store.libraryId, ref.file).catch(() => undefined);
    } catch (e) {
      setFailed(e instanceof WorkspaceError ? e.message : t('libraryData.music.removeFailed'));
    } finally {
      setBusy(null);
    }
  };

  return (
    <section className="lib-music" data-music-files={which}>
      <h2 className="lib-box-h">{tracks ? t('libraryData.music.tracksTitle') : t('libraryData.music.filesTitle')}{items.length > 0 && <span className="lib-count"> {items.length}</span>}</h2>
      {/* how files are put up concerns whoever may put some up */}
      {!readOnly && <p className="wk-hint">
        {tracks ? t('libraryData.music.tracksHint') : t('libraryData.music.filesHint')}
        {' '}{t('libraryData.music.encrypted', LIMITS_MB)}
      </p>}
      {items.length === 0 && <p className="wk-empty">{tracks ? t('libraryData.music.noTracks') : t('libraryData.music.noFiles')}</p>}
      {items.length > 0 && (
        <ol className="lib-music-list">
          {items.map((item, index) => {
            const ref = mediaOf(item.file);
            const id = String(item.id ?? index);
            const label = String(item.label ?? '');
            const role = item.role === 'whole' || item.role === 'part' ? item.role : (items.length === 1 || isWholeLabel(label) ? 'whole' : 'part');
            return (
              <li key={id} className="lib-music-row" data-music-item={id}>
                <div className="lib-music-line">
                  {readOnly
                    ? <span className="lib-music-label">{label || '—'}</span>
                    : <input className="lib-music-label" value={label} list={`${listId}-names`} disabled={locked} aria-label={tracks ? t('libraryData.music.voiceLabel') : t('libraryData.music.whatLabel')}
                      placeholder={tracks ? t('libraryData.music.voicePlaceholder') : t('libraryData.music.whatPlaceholder')} onChange={(e) => change(index, { label: e.target.value })} />}
                  {tracks && (readOnly
                    ? <span className="lib-badge">{TRACK_ROLES.find((r) => r.value === role)?.label}</span>
                    : <select value={role} disabled={locked} aria-label={t('libraryData.music.role')} onChange={(e) => change(index, { role: e.target.value })}>
                      {TRACK_ROLES.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
                    </select>)}
                  <span className="lib-music-name">{ref === null ? t('libraryData.music.noFile') : ref.name ?? t('libraryData.music.file')}</span>
                  {ref !== null && (
                    <button type="button" className="wk-link-btn" aria-expanded={shown === id} onClick={() => setShown(shown === id ? null : id)}>
                      {shown === id ? t('libraryData.music.collapse') : shownAs(ref) === 'audio' ? t('libraryData.music.listen') : shownAs(ref) === 'download' ? t('common.download') : t('libraryData.music.show')}
                    </button>
                  )}
                  {!tracks && entryId !== undefined && ref !== null && /\.(musicxml|mxl|xml)$/i.test(ref.name ?? '') && (
                    <a className="wk-link-btn" href={`${viewPath('cantorium', 'nowa')}?nuty=${encodeURIComponent(`${store.libraryId}~${entryId}~${id}`)}`}>{t('libraryData.music.recordInCantorium')}</a>
                  )}
                  {!readOnly && (
                    <span className="lib-music-tools">
                      <button type="button" className="wk-link-btn" disabled={locked || index === 0} aria-label={t('libraryData.music.up')} onClick={() => move(index, -1)}>↑</button>
                      <button type="button" className="wk-link-btn" disabled={locked || index === items.length - 1} aria-label={t('libraryData.music.down')} onClick={() => move(index, 1)}>↓</button>
                      <label className="wk-link-btn lib-music-pick">
                        {ref === null ? t('libraryData.music.addFile') : t('libraryData.music.replaceFile')}
                        <input type="file" accept={tracks ? AUDIO : SCORE} disabled={locked} onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ''; if (file !== undefined) void replace(index, file); }} />
                      </label>
                      <button type="button" className="wk-link-btn wk-danger-link" disabled={locked} onClick={() => void drop(index)}>{t('common.delete')}</button>
                    </span>
                  )}
                </div>
                {shown === id && ref !== null && <FileView store={store} media={(tracks ? mediaOf(item.listen) : null) ?? ref} />}
              </li>
            );
          })}
        </ol>
      )}
      <datalist id={`${listId}-names`}>{(tracks ? VOICES : SCORE_LABELS).map((v) => <option key={v} value={v} />)}</datalist>
      {!readOnly && (
        <div className="wk-actions">
          <label className="wk-btn lib-music-pick">
            {tracks ? t('libraryData.music.addTracks') : t('libraryData.music.addFiles')}
            <input type="file" multiple accept={tracks ? AUDIO : SCORE} disabled={locked}
              onChange={(e) => { const files = [...(e.target.files ?? [])]; e.target.value = ''; if (files.length > 0) void add(files); }} />
          </label>
        </div>
      )}
      {busy !== null && <p className="lib-music-status" role="status">{busy}</p>}
      {failed !== null && <p className="wk-error">{failed}</p>}
    </section>
  );
}

/** Eine Datei, geöffnet, wenn jemand sie will: hören, sehen, lesen, laden. */
function FileView({ store, media }: { store: LibraryStore; media: MediaRef }) {
  const t = useT();
  const [url, setUrl] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    let alive = true;
    store.openFile(media).then((found) => { if (alive) setUrl(found); }, () => { if (alive) setUrl(null); });
    return () => { alive = false; };
  }, [store, media.file]); // eslint-disable-line react-hooks/exhaustive-deps
  if (url === undefined) return <p className="lib-music-status lib-music-view" role="status">{t('libraryData.music.opening')}</p>;
  if (url === null) return <p className="wk-error lib-music-view">{t('libraryData.music.cannotOpen')}</p>;
  const name = media.name ?? t('libraryData.music.file');
  switch (shownAs(media)) {
    case 'audio': return <audio className="lib-music-view" src={url} controls autoPlay preload="auto" />;
    case 'image': return <img className="lib-music-view lib-music-image" src={url} alt={name} />;
    case 'pdf':
      return (
        <div className="lib-music-view">
          <object className="lib-music-pdf" data={url} type="application/pdf" aria-label={name}><a href={url} download={name}>{t('libraryData.music.downloadName', { name })}</a></object>
          <p className="wk-actions"><a className="wk-link-btn" href={url} target="_blank" rel="noopener noreferrer">{t('libraryData.music.newTab')}</a><a className="wk-link-btn" href={url} download={name}>{t('common.download')}</a></p>
        </div>
      );
    default: return <p className="lib-music-view"><a className="wk-link-btn" href={url} download={name}>{t('libraryData.music.downloadName', { name })}</a></p>;
  }
}
