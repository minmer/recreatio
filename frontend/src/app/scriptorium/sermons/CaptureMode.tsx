/**
 * ZAPIS (2026-12-20) — Nagrania und Transkripte schnell hinein, viele auf einmal: hineinziehen oder wählen, Datum und Tag stehen
 * meist schon da, Ort und Anlass tippen, speichern. Kein Text, kein Plan vorher. Was danach kommt (Konspekt, Tags), geschieht
 * in „Opis" — von Hand oder mit dem Polecenie für die eigene KI.
 *
 * Erst die Dateien (im Browser versiegelt), dann ALLE Kazania in einem Zapis; misslingt er, gehen die Dateien wieder weg.
 *
 * 2026-12-23 — above it: a whole folder of recordings to the deliveries that exist (`home/FolderUpload.tsx`).
 */

import { useRef, useState } from 'react';
import { fileFits, LIMITS_MB } from '../../cogita/media/fileLimit';

import { removeFile } from '../../cogita/files';
import { newId } from '../../core/ids';
import { useT } from '../../core/i18n';
import { WorkspaceError } from '../../core/session';
import { SERMON_KINDS, str } from '../../library/libraryKinds';
import type { SaveInput } from '../../library/libraryStore';
import { toast } from '../../ui/dialogs';
import { mediaFile, timeLink } from '../sermon';
import { captureInputs, groupFiles, isCaptureFile } from './capture';
import { sundayAfterSaturday } from './litDayOf';
import { litDayName, readLitKey } from './litDay';
import { DayFields } from './SermonEditors';
import { variantName } from './sermonModel';
import { sermonsPath } from './modes';
import { placeInputs, slotsOf } from './structure';
import { cuesField } from './passages/cues';
import { transcriptFrom } from './transcript';
import { TagsInput } from '../../ui/TagsInput';
import type { SermonDesk } from './useSermonDesk';
import { FolderUpload } from './home/FolderUpload';

interface Row {
  readonly id: string;
  readonly title: string;
  readonly date: string;
  /** `false`: das Datum ist nur das der Datei. */
  readonly sure: boolean;
  readonly kinds: readonly string[];
  readonly occasion: string;
  readonly place: string;
  readonly litDay: string;
  readonly litCycle: string;
  readonly media: readonly File[];
  readonly transcript: string;
  readonly transcriptName: string;
  /** 2026-12-27 — the exact times, when the text came from a subtitle file. */
  readonly cues: string;
  readonly url: string;
  /** Der Knoten einer Struktur — leer: keiner. */
  readonly slot: string;
}


export function CaptureMode({ desk }: { desk: SermonDesk }) {
  const t = useT();
  const input = useRef<HTMLInputElement | null>(null);
  const [rows, setRows] = useState<readonly Row[]>([]);
  const [over, setOver] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [saved, setSaved] = useState<readonly string[]>([]);
  const readOnly = !desk.library.writes;

  /** Sonntag, Werktag, Fest — vom Datum. */
  const kindOfDate = (date: string): string[] => {
    const key = readLitKey(desk.dayOf(date)?.key ?? '');
    return key === null ? [] : key.t === 'feast' ? ['feast'] : key.t === 'season' && key.weekday === 7 ? ['sunday'] : ['weekday'];
  };
  const empty = (date: string): Row => ({
    id: newId(), title: '', date, sure: true, kinds: kindOfDate(date), occasion: '', place: rows[rows.length - 1]?.place ?? desk.places[0] ?? '', litDay: '', litCycle: '', media: [], transcript: '', transcriptName: '', cues: '', url: '', slot: ''
  });

  const take = async (files: readonly File[]) => {
    const good = files.filter(isCaptureFile);
    if (good.length < files.length) toast(t('sermons.capture.skipped', { count: files.length - good.length }));
    const made: Row[] = [];
    for (const g of groupFiles(good)) {
      const raw = g.text === null ? '' : await g.text.text();
      made.push({
        ...empty(g.date), title: g.title, sure: g.sure, media: g.media, transcript: transcriptFrom(raw), cues: cuesField(raw) ?? '', transcriptName: g.text?.name ?? ''
      });
    }
    setSaved([]);
    setRows((was) => [...was, ...made]);
  };
  const change = (id: string, patch: Partial<Row>) => setRows((was) => was.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  const tooBig = rows.flatMap((r) => r.media.filter((f) => !fileFits(f)));
  const blank = rows.some((r) => r.media.length === 0 && r.transcript.trim() === '' && r.url.trim() === '' && r.title.trim() === '');

  const save = async () => {
    setFailed(null);
    const uploaded: string[] = [];
    const total = rows.reduce((n, r) => n + r.media.length, 0);
    try {
      const inputs: SaveInput[] = [];
      const texts: string[] = [];
      let n = 0;
      const placed: { text: string; slot: string }[] = [];
      for (const r of rows) {
        const recordings: { label: string; file: unknown }[] = [];
        for (const file of r.media) {
          n += 1;
          setBusy(t('sermons.capture.uploading', { n, total }));
          const ref = await desk.store.upload(file);
          uploaded.push(ref.file);
          recordings.push({ label: '', file: ref });
        }
        const url = r.url.trim();
        const made = captureInputs({ ...r, audience: [], recordings, url, video: mediaFile(url) === 'video' || (mediaFile(url) === null && timeLink(url, 0) !== null) });
        inputs.push(...made.inputs);
        texts.push(made.textId);
        if (r.slot !== '') placed.push({ text: made.textId, slot: r.slot });
      }
      for (const p of placed) {
        const slot = desk.structures.flatMap(slotsOf).find((s) => s.node.id === p.slot);
        if (slot !== undefined) inputs.push(...placeInputs(p.text, slot, desk.structures, desk.store));
      }
      setBusy(t('common.saving'));
      await desk.store.saveAll(inputs);
      setRows([]);
      setSaved(texts);
      toast(t('sermons.capture.done', { count: texts.length }), { kind: 'ok' });
    } catch (e) {
      await Promise.all(uploaded.map((f) => removeFile(desk.library.libraryId, f).catch(() => undefined)));
      setFailed(e instanceof WorkspaceError ? e.message : t('sermons.saveFailed'));
    } finally {
      setBusy(null);
    }
  };

  if (readOnly) return <p className="wk-note">{t('scriptorium.type.readOnly')}</p>;
  const slots = desk.structures.flatMap((m) => slotsOf(m).filter((s) => s.node.text === null).map((s) => ({
    id: s.node.id,
    label: [str(m.project.data, 'title'), ...s.path.map((n, i) => (n.variant !== '' ? variantName({ model: m, node: n }) : n.title || (i === 0 ? `${m.levels[0]?.name || t('sermons.page.part')} ${m.roots.indexOf(n) + 1}` : '')))].filter(Boolean).join(' › ')
  })));

  return (
    <div className="sm-capture">
      {/* 2026-12-23 — a whole folder of cut recordings, each to the delivery of its date and time. */}
      <FolderUpload desk={desk} onUnmatched={(files) => void take(files)} />
      <div className={over ? 'sm-drop is-over' : 'sm-drop'} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); void take([...e.dataTransfer.files]); }}>
        <p>{t('sermons.capture.drop')}</p>
        <input ref={input} type="file" multiple hidden accept="audio/*,video/*,.m4a,.mp3,.opus,.ogg,.srt,.vtt,.txt,.md,.json" data-sermon-files="" onChange={(e) => { void take([...(e.target.files ?? [])]); e.target.value = ''; }} />
        <div className="wk-actions">
          <button type="button" className="wk-btn" disabled={busy !== null} onClick={() => input.current?.click()}>{t('sermons.capture.choose')}</button>
          <button type="button" className="wk-btn wk-btn-line" disabled={busy !== null} onClick={() => { setSaved([]); setRows((was) => [...was, empty(new Date().toLocaleDateString('sv-SE'))]); }}>{t('sermons.capture.blank')}</button>
        </div>
        <small>{t('sermons.capture.hint', LIMITS_MB)}</small>
      </div>

      {rows.length > 0 && (
        <ol className="sm-capture-rows">
          {rows.map((r) => {
            const day = desk.dayOf(r.date);
            return (
              <li key={r.id} className="sm-capture-row" data-capture-row="">
                <p className="lib-meta">{[...r.media.map((f) => f.name), r.transcriptName].filter((x) => x !== '').join(' · ') || t('sermons.capture.noFiles')}</p>
                <div className="lib-fields">
                  <label className="wk-field is-wide"><span>{t('common.title')}</span><input value={r.title} placeholder={day === null ? '' : litDayName(day.key, day.title)} onChange={(e) => change(r.id, { title: e.target.value })} /></label>
                  <label className="wk-field"><span>{t('common.date')}</span>
                    <input type="date" value={r.date} onChange={(e) => change(r.id, { date: e.target.value, sure: true, kinds: kindOfDate(e.target.value), litDay: '', litCycle: '' })} />
                    {!r.sure && <small className="sm-missing">{t('sermons.capture.fileDate')}</small>}
                  </label>
                  <label className="wk-field"><span>{t('sermons.fields.place')}</span><input value={r.place} list="sm-places" onChange={(e) => change(r.id, { place: e.target.value })} /></label>
                  <label className="wk-field"><span>{t('sermons.fields.occasion')}</span><input value={r.occasion} onChange={(e) => change(r.id, { occasion: e.target.value })} /></label>
                </div>
                <DayFields desk={desk} date={r.date} day={r.litDay} cycle={r.litCycle} readOnly={false}
                  onChange={(litDay, litCycle) => change(r.id, { litDay, litCycle, ...(litDay !== '' && litDay === sundayAfterSaturday(r.date)?.key ? { kinds: ['sunday'] } : {}) })} />
                <div className="wk-field"><span>{t('sermons.fields.kinds')}</span><TagsInput label={t('sermons.fields.kinds')} value={r.kinds} options={SERMON_KINDS} onChange={(kinds) => change(r.id, { kinds })} /></div>
                {slots.length > 0 && (
                  <label className="wk-field"><span>{t('sermons.capture.slot')}</span>
                    <select value={r.slot} onChange={(e) => change(r.id, { slot: e.target.value })}><option value="">{t('sermons.capture.noSlot')}</option>
                      {slots.filter((s) => s.id === r.slot || !rows.some((x) => x.slot === s.id)).map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</select></label>
                )}
                <details className="wk-fold" open={r.media.length === 0 && r.transcript === ''}>
                  <summary>{r.transcript === '' ? t('sermons.capture.paste') : t('sermons.capture.transcriptReady', { count: r.transcript.split(/\s+/).length })}</summary>
                  <textarea rows={5} value={r.transcript} placeholder={t('sermons.transcript.placeholder')} aria-label={t('sermons.page.transcript')}
                    onChange={(e) => change(r.id, { transcript: e.target.value })} onBlur={(e) => { const cues = cuesField(e.target.value) ?? ''; change(r.id, { transcript: transcriptFrom(e.target.value), ...(cues === '' ? {} : { cues }) }); }} />
                  <label className="wk-field"><span>{t('sermons.capture.url')}</span><input type="url" value={r.url} onChange={(e) => change(r.id, { url: e.target.value })} /></label>
                </details>
                <div className="sm-item-acts"><button type="button" className="wk-link-btn lib-danger-link" disabled={busy !== null} onClick={() => setRows((was) => was.filter((x) => x.id !== r.id))}>{t('common.remove')}</button></div>
              </li>
            );
          })}
        </ol>
      )}
      <datalist id="sm-places">{desk.places.map((p) => <option key={p} value={p} />)}</datalist>
      {tooBig.length > 0 && <p className="wk-warn">{t('sermons.capture.tooBig', { ...LIMITS_MB, names: tooBig.map((f) => f.name).join(', ') })}</p>}
      {failed !== null && <p className="wk-error">{failed}</p>}
      {rows.length > 0 && (
        <div className="wk-actions">
          <button type="button" className="wk-btn" disabled={busy !== null || tooBig.length > 0 || blank} onClick={() => void save()} data-capture-save="">{busy ?? t('sermons.capture.save', { count: rows.length })}</button>
        </div>
      )}
      {saved.length > 0 && (
        <div className="wk-note" data-capture-saved="">
          <p>{t('sermons.capture.next')}</p>
          <ul>{saved.map((id) => <li key={id}><a className="wk-link" href={sermonsPath(desk.library.libraryId, 'describe', id)}>{desk.byId.get(id)?.title || t('common.untitled')}</a></li>)}</ul>
        </div>
      )}
    </div>
  );
}
