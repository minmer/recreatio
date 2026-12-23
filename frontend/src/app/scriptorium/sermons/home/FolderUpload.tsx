/**
 * THE WHOLE FOLDER OF RECORDINGS AT ONCE (2026-12-23) — part of Zapis (`CaptureMode.tsx`). The author drops the folder his script
 * made (`2026-06-07_1109_Tr1.mp3`, a `.vtt` beside each); every file is matched to the delivery of the same date and time
 * (`folderMatch.ts`). The matching is shown first: files without a match, deliveries without a file, and an existing recording
 * is replaced only when the author ticks it. Then: the files (sealed in the browser), then ONE save; if it fails, the files go.
 */

import { useMemo, useRef, useState } from 'react';

import { removeFile } from '../../../cogita/files';
import { fileFits, LIMITS_MB } from '../../../cogita/media/fileLimit';
import { useT } from '../../../core/i18n';
import { WorkspaceError } from '../../../core/session';
import { str, type EntryData, type LibEntry } from '../../../library/libraryKinds';
import { toast } from '../../../ui/dialogs';
import { dateWords } from '../../sermon';
import { patchNode } from '../../work/workModel';
import { sermonPath } from '../modes';
import type { SermonDesk } from '../useSermonDesk';
import { chooseDelivery, clockOf, matchFolder, ownFiles, recordingsWith, replacedIn, type FileMatch } from './folderMatch';


export function FolderUpload({ desk, onUnmatched }: { desk: SermonDesk; onUnmatched: (files: readonly File[]) => void }) {
  const t = useT();
  const input = useRef<HTMLInputElement | null>(null);
  const [matches, setMatches] = useState<readonly FileMatch<File>[] | null>(null);
  const [without, setWithout] = useState<readonly string[]>([]);
  const [replace, setReplace] = useState<ReadonlySet<string>>(new Set());
  const [busy, setBusy] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const deliveries = useMemo(() => desk.sermons.flatMap((s) => s.deliveries), [desk.sermons]);
  const textOf = useMemo(() => new Map(desk.sermons.flatMap((s) => s.deliveries.map((d) => [d.id, s] as const))), [desk.sermons]);
  const label = (d: LibEntry | undefined): string => {
    if (d === undefined) return '';
    const s = textOf.get(d.id);
    return [s?.title || t('common.untitled'), str(d.data, 'occasion'), str(d.data, 'place')].filter((x) => x !== '').join(' · ');
  };

  const take = (files: readonly File[]) => {
    const made = matchFolder(files, deliveries);
    setMatches(made.files);
    setWithout(made.without);
    setReplace(new Set());
    setFailed(null);
    if (made.ignored.length > 0) toast(t('sermonHome.folder.ignored', { count: made.ignored.length }));
  };
  const choose = (i: number, delivery: string) => setMatches((was) => (was ?? []).map((m, j) => (j === i ? chooseDelivery(m, delivery === '' ? null : delivery, deliveries) : m)));
  const going = (matches ?? []).filter((m) => m.delivery !== null && (!m.replaces || replace.has(m.file.name)));
  const tooBig = going.filter((m) => !fileFits(m.file) || (m.vtt !== null && !fileFits(m.vtt)));

  const save = async () => {
    setFailed(null);
    const uploaded: string[] = [];
    /* The files of the recordings that gave way — removed only after the save went through (as publishRun.ts does). */
    const replaced: string[] = [];
    try {
      const datas = new Map<string, EntryData>();
      let n = 0;
      for (const m of going) {
        n += 1;
        setBusy(t('sermonHome.folder.uploading', { n, total: going.length }));
        const file = await desk.store.upload(m.file);
        uploaded.push(file.file);
        const vtt = m.vtt === null ? null : await desk.store.upload(m.vtt);
        if (vtt !== null) uploaded.push(vtt.file);
        const d = desk.store.get(m.delivery!);
        if (d === undefined) continue;
        const data = datas.get(d.id) ?? d.data;
        const old = replace.has(m.file.name) ? replacedIn(data, m.file.name) : null;
        if (old !== null) replaced.push(...ownFiles(old, desk.library.libraryId));
        datas.set(d.id, { ...data, recordings: recordingsWith(data, { name: m.file.name, file, vtt }, replace.has(m.file.name)) });
      }
      setBusy(t('common.saving'));
      const inputs = [...datas.entries()].map(([id, data]) => patchNode(desk.store.get(id)!, { recordings: data.recordings }));
      await desk.store.saveAll(inputs);
      const left = replaced.filter((f) => !uploaded.includes(f));
      await Promise.all(left.map((f) => removeFile(desk.library.libraryId, f).catch(() => undefined)));
      toast(t('sermonHome.folder.done', { count: going.length }), { kind: 'ok' });
      setMatches(null);
      setWithout([]);
    } catch (e) {
      await Promise.all(uploaded.map((f) => removeFile(desk.library.libraryId, f).catch(() => undefined)));
      setFailed(e instanceof WorkspaceError ? e.message : t('sermons.saveFailed'));
    } finally {
      setBusy(null);
    }
  };

  const unmatched = (matches ?? []).filter((m) => m.delivery === null);
  return (
    <section className="sh-folder" aria-label={t('sermonHome.folder.title')} data-folder="">
      <h3 className="sh-sub">{t('sermonHome.folder.title')}</h3>
      <p className="lib-meta">{t('sermonHome.folder.lead')}</p>
      <input ref={input} type="file" multiple hidden accept=".mp3,.m4a,.ogg,.opus,.wav,.vtt,audio/*" {...{ webkitdirectory: '', directory: '' }}
        data-folder-input="" onChange={(e) => { take([...(e.target.files ?? [])]); e.target.value = ''; }} />
      <div className="wk-actions">
        <button type="button" className="wk-btn wk-btn-line" disabled={busy !== null} onClick={() => input.current?.click()}>{t('sermonHome.folder.choose')}</button>
      </div>
      {matches !== null && (
        <>
          {matches.length === 0 ? <p className="wk-empty">{t('sermonHome.folder.noAudio')}</p> : (
            <ol className="sh-folder-list" data-folder-rows={matches.length}>
              {matches.map((m, i) => {
                const d = m.delivery === null ? undefined : deliveries.find((x) => x.id === m.delivery);
                const day = m.stamp === null ? [] : deliveries.filter((x) => str(x.data, 'date').slice(0, 10) === m.stamp!.date);
                const options = [...new Set([...m.candidates, ...day.map((x) => x.id), ...(m.delivery === null ? [] : [m.delivery])])];
                return (
                  <li key={m.file.name} className="sh-folder-row" data-match={m.how} data-matched={m.delivery ?? ''}>
                    <p className="sh-folder-file">
                      <span className="sh-row-title">{m.file.name}</span>
                      <span className="sh-row-meta">{[m.stamp === null ? t('sermonHome.folder.noStamp') : [dateWords(m.stamp.date, t.lang), clockOf(m.stamp.minute), m.stamp.track].filter((x) => x !== '').join(' · '), m.vtt === null ? '' : t('sermonHome.folder.withVtt')].filter((x) => x !== '').join(' · ')}</span>
                    </p>
                    {options.length === 0 ? <p className="sh-folder-miss">{t('sermonHome.folder.noMatch')}</p> : (
                      <label className="wk-field"><span>{m.how === 'choose' ? t('sermonHome.folder.chooseOne', { count: m.candidates.length }) : t('sermonHome.folder.goesTo')}</span>
                        <select value={m.delivery ?? ''} onChange={(e) => choose(i, e.target.value)}>
                          <option value="">{t('sermonHome.folder.none')}</option>
                          {options.map((o) => <option key={o} value={o}>{label(deliveries.find((x) => x.id === o))}</option>)}
                        </select>
                      </label>
                    )}
                    {d !== undefined && m.replaces && (
                      <label className="pe-check sh-folder-replace">
                        <input type="checkbox" checked={replace.has(m.file.name)} onChange={(e) => setReplace((was) => { const next = new Set(was); if (e.target.checked) next.add(m.file.name); else next.delete(m.file.name); return next; })} />
                        <span>{t('sermonHome.folder.replace')}</span>
                      </label>
                    )}
                    {d !== undefined && <a className="wk-link" href={sermonPath(desk.library.libraryId, textOf.get(d.id)?.id ?? '', null, null, d.id)}>{t('sermonHome.folder.open')}</a>}
                  </li>
                );
              })}
            </ol>
          )}
          {without.length > 0 && (
            <div className="wk-warn" data-folder-without={without.length}>
              <p>{t('sermonHome.folder.without', { count: without.length })}</p>
              <ul>{without.map((w) => { const d = deliveries.find((x) => x.id === w); return <li key={w}>{[dateWords(str(d?.data ?? {}, 'date'), t.lang), label(d)].join(' · ')}</li>; })}</ul>
            </div>
          )}
          {unmatched.length > 0 && (
            <p className="sh-folder-miss">{t('sermonHome.folder.unmatched', { count: unmatched.length })}{' '}
              <button type="button" className="wk-link-btn" onClick={() => { onUnmatched(unmatched.map((m) => m.file)); setMatches((was) => (was ?? []).filter((m) => m.delivery !== null)); }}>{t('sermonHome.folder.asNew')}</button></p>
          )}
          {tooBig.length > 0 && <p className="wk-warn">{t('sermons.capture.tooBig', { ...LIMITS_MB, names: tooBig.map((m) => m.file.name).join(', ') })}</p>}
          {failed !== null && <p className="wk-error">{failed}</p>}
          <div className="wk-actions">
            <button type="button" className="wk-btn" disabled={busy !== null || going.length === 0 || tooBig.length > 0} onClick={() => void save()} data-folder-save="">{busy ?? t('sermonHome.folder.save', { count: going.length })}</button>
            <button type="button" className="wk-btn wk-btn-line" disabled={busy !== null} onClick={() => { setMatches(null); setWithout([]); }}>{t('common.cancel')}</button>
          </div>
        </>
      )}
    </section>
  );
}
