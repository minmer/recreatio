/**
 * DIE FELDER EINES KAZANIE (2026-12-20) — die Teile, aus denen „Opis" und „Porządek" ihre Formulare bauen: der liturgische Tag,
 * Nagrania, Materialien, Paralleles, Berichtigungen, Begriffe, das Gemeinsame einer Struktur. Ein Vorschlag der KI trägt überall
 * dieselbe Marke mit demselben „Sprawdzone".
 */

import { useRef, useState, type ReactNode } from 'react';

import { useT } from '../../core/i18n';
import { WorkspaceError } from '../../core/session';
import {
  AUDIENCES, COMPANION_ROLES, CORRECTION_KINDS, FICTION_KINDS, GAP_KINDS, ids, itemsOf, LIT_CYCLES, MATERIAL_KINDS, PARALLEL_KINDS, SERMON_KINDS, str, tagsOf, TERM_KINDS, TEXT_ORIGINS, WORK_LANGS, type EntryData
} from '../../library/libraryKinds';
import { CONTEXT_KIND, isContextItem } from './context';
import { useEntryDraft } from '../../library/entryDraft';
import type { Entry, LibraryStore } from '../../library/libraryStore';
import { RefPicker } from '../../library/LibraryPick';
import { PickButton } from '../../library/pick/PickButton';
import { mediaOf } from '../../library/music';
import { toast } from '../../ui/dialogs';
import { TagsInput } from '../../ui/TagsInput';
import { timeText } from '../sermon';
import { WritingArea } from '../WritingTools';
import { addRecording } from './capture';
import { litDayChoices, litDayName, readLitKey, usesSundayCycle } from './litDay';
import { sundayAfterSaturday } from './litDayOf';
import { checkedPatch, uncheckedOf } from './proposals';
import type { SermonDesk } from './useSermonDesk';

type Item = Record<string, unknown>;
export type SetData = (patch: EntryData) => void;

/** Die nächste freie Kennung einer Liste. */
const nextId = (items: readonly Item[]): string => { let n = items.length + 1; while (items.some((i) => i.id === `m${n}`)) n += 1; return `m${n}`; };

/* -- Vorschlag der KI ------------------------------------------------------------------------------------- */

/** „Propozycja AI — sprawdź": steht nicht öffentlich, bis jemand es geprüft hat. */
export function ProposalMark({ onCheck, readOnly }: { onCheck: () => void; readOnly: boolean }) {
  const t = useT();
  return (
    <span className="sm-proposal" data-sermon-proposal="">
      {t('sermons.proposal.mark')}
      {!readOnly && <button type="button" className="wk-link-btn" onClick={onCheck}>{t('sermons.proposal.check')}</button>}
    </span>
  );
}

/** Ein Abschnitt des Formulars — mit der Marke, wenn eines seiner Felder ein ungeprüfter Vorschlag ist. */
export function Part({ title, kind, data, set, fields, readOnly, children }: {
  title: string;
  kind: string;
  data: EntryData;
  set: SetData;
  fields: readonly string[];
  readOnly: boolean;
  children: ReactNode;
}) {
  const open = uncheckedOf(kind, data).fields.filter((f) => fields.includes(f));
  const check = () => {
    let next = data;
    let patch: EntryData = {};
    for (const field of open) { patch = { ...patch, ...checkedPatch(kind, next, { field }) }; next = { ...next, ...patch }; }
    set(patch);
  };
  return (
    <section className={open.length > 0 ? 'sm-edit is-proposed' : 'sm-edit'} data-sermon-edit={fields.join(' ')}>
      <h3 className="sm-edit-title">{title}{open.length > 0 && <ProposalMark onCheck={check} readOnly={readOnly} />}</h3>
      {children}
    </section>
  );
}

/* -- Tags -------------------------------------------------------------------------------------------------- */

export function TagFields({ desk, data, set, readOnly }: { desk: SermonDesk; data: EntryData; set: SetData; readOnly: boolean }) {
  const t = useT();
  const row = (key: string, label: string, options: typeof SERMON_KINDS | typeof AUDIENCES | undefined, suggestions: readonly string[]) => (
    <div className="wk-field">
      <span>{label}</span>
      <TagsInput label={label} value={tagsOf(data, key)} options={options} suggestions={suggestions} disabled={readOnly} onChange={(next) => set({ [key]: next })} />
    </div>
  );
  return (
    <>
      {row('kinds', t('sermons.fields.kinds'), SERMON_KINDS, [])}
      {row('audience', t('sermons.fields.audience'), AUDIENCES, usedWords(desk, 'audience'))}
      {row('topics', t('sermons.fields.topics'), undefined, desk.topics)}
    </>
  );
}

/** Eigene Worte eines Feldes, die schon irgendwo stehen (eine Gemeinschaft als Hörerkreis). */
export const usedWords = (desk: SermonDesk, key: 'audience' | 'kinds'): string[] => {
  const known: readonly string[] = key === 'audience' ? AUDIENCES.map((a) => a.value) : SERMON_KINDS.map((a) => a.value);
  return [...new Set(desk.sermons.flatMap((s) => tagsOf(s.text.data, key)))].filter((w) => !known.includes(w));
};

/* -- Der liturgische Tag ------------------------------------------------------------------------------------- */

/**
 * Der Tag kommt vom Datum; gewählt wird nur, wenn es ein anderer ist (Samstagabend: der Sonntag, eine Predigt zu einem Fest an
 * einem anderen Tag). Leer heisst: der Tag des Datums.
 */
export function DayFields({ desk, date, day, cycle, readOnly, onChange }: { desk: SermonDesk; date: string; day: string; cycle: string; readOnly: boolean; onChange: (day: string, cycle: string) => void }) {
  const t = useT();
  const auto = date === '' ? null : desk.dayOf(date);
  const sunday = date === '' ? null : sundayAfterSaturday(date);
  const choices = litDayChoices();
  const extra = [auto?.key, sunday?.key, day].filter((k): k is string => k !== undefined && k !== '' && !choices.includes(k));
  const shown = day || auto?.key || '';
  return (
    <div className="sm-day">
      <label className="wk-field">
        <span>{t('sermons.fields.day')}</span>
        <select value={day} disabled={readOnly} onChange={(e) => { const key = e.target.value; onChange(key, key === '' ? '' : key === auto?.key ? auto.cycle : key === sunday?.key ? sunday.cycle : cycle); }}>
          <option value="">{auto === null ? t('sermons.day.none') : t('sermons.day.fromDate', { day: litDayName(auto.key, auto.title) })}</option>
          {[...new Set(extra)].map((k) => <option key={k} value={k}>{litDayName(k, k === auto?.key ? auto.title : k === sunday?.key ? sunday.title : '')}</option>)}
          {choices.map((k) => <option key={k} value={k}>{litDayName(k)}</option>)}
        </select>
      </label>
      <label className="wk-field sm-cycle">
        <span>{t('sermons.fields.cycle')}</span>
        <select value={cycle || (day === '' ? auto?.cycle ?? '' : '')} disabled={readOnly || day === ''} onChange={(e) => onChange(day, e.target.value)}>
          <option value="">—</option>
          {LIT_CYCLES.filter((c) => shown === '' || readLitKey(shown) === null || usesSundayCycle(shown) === ['A', 'B', 'C'].includes(c.value) || c.value === cycle).map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
        </select>
      </label>
      {day === '' && sunday !== null && !readOnly && (
        <p className="sm-day-offer">{t('sermons.day.saturday')} <button type="button" className="wk-link-btn" onClick={() => onChange(sunday.key, sunday.cycle)}>{litDayName(sunday.key, sunday.title)}</button></p>
      )}
    </div>
  );
}

/* -- Dateien --------------------------------------------------------------------------------------------------- */

export function UploadButton({ store, accept, label, onDone, disabled }: { store: LibraryStore; accept?: string; label: string; disabled: boolean; onDone: (file: NonNullable<ReturnType<typeof mediaOf>>, name: string) => void }) {
  const t = useT();
  const input = useRef<HTMLInputElement | null>(null);
  const [busy, setBusy] = useState(false);
  const take = async (files: FileList | null) => {
    setBusy(true);
    try {
      for (const file of files ?? []) onDone(await store.upload(file), file.name);
    } catch (e) {
      toast(e instanceof WorkspaceError ? e.message : t('sermons.uploadFailed'), { kind: 'error' });
    } finally {
      setBusy(false);
      if (input.current !== null) input.current.value = '';
    }
  };
  return (
    <>
      <input ref={input} type="file" accept={accept} hidden onChange={(e) => void take(e.target.files)} />
      <button type="button" className="wk-btn wk-btn-line wk-btn-small" disabled={disabled || busy} onClick={() => input.current?.click()}>{busy ? t('sermons.uploading') : label}</button>
    </>
  );
}

/** Die Nagrania eines Wygłoszenie: Dateien und — wer sie schon im Netz hat — Adressen. `commit`: eine Datei liegt schon beim Dienst, der Eintrag nennt sie sofort. */
export function RecordingsEditor({ store, data, set, commit, readOnly }: { store: LibraryStore; data: EntryData; set: SetData; commit: (patch: EntryData) => void; readOnly: boolean }) {
  const t = useT();
  const list = itemsOf(data, 'recordings');
  return (
    <div className="sm-recordings">
      {list.map((r, i) => (
        <p key={str(r, 'id') || i} className="sm-item-line">
          <input value={str(r, 'label')} disabled={readOnly} placeholder={mediaOf(r.file)?.name ?? t('sermons.recording.label')} aria-label={t('sermons.recording.label')}
            onChange={(e) => set({ recordings: list.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)) })} />
          {mediaOf(r.file) !== null && <label className="wk-check"><input type="checkbox" checked={str(r, 'silenced') === 'yes'} disabled={readOnly} onChange={(e) => set({ recordings: list.map((x, j) => { if (j !== i) return x; const { silenced: _s, ...rest } = x; return e.target.checked ? { ...rest, silenced: 'yes' } : rest; }) })} /> {t('sentence.file.isSilenced')}</label>}
          {!readOnly && <button type="button" className="wk-link-btn lib-danger-link" onClick={() => commit({ recordings: list.filter((_, j) => j !== i) })}>{t('common.remove')}</button>}
        </p>
      ))}
      {(list.length > 0 || itemsOf(data, 'gaps').length > 0) && <GapsEditor data={data} set={set} readOnly={readOnly} />}
      {!readOnly && (
        <div className="wk-actions">
          <UploadButton store={store} accept="audio/*,video/*,.m4a,.mp3,.opus,.ogg" label={t('sermons.recording.add')} disabled={false} onDone={(file) => commit(addRecording(data, file))} />
        </div>
      )}
      <div className="lib-fields">
        {(['audio', 'video'] as const).map((key) => (
          <label key={key} className="wk-field"><span>{t(`sermons.recording.${key}`)}</span>
            <input type="url" value={str(data, key)} disabled={readOnly} onChange={(e) => set({ [key]: e.target.value })} /></label>
        ))}
      </div>
    </div>
  );
}

/* -- Punkte einer Liste ------------------------------------------------------------------------------------------ */

/** Der Rahmen jedes Punktes: die Marke eines Vorschlags, entfernen. */
function ItemBox({ item, readOnly, onChange, onRemove, children }: { item: Item; readOnly: boolean; onChange: (patch: Item) => void; onRemove: () => void; children: ReactNode }) {
  const t = useT();
  const proposed = str(item, 'proposed') === 'yes';
  return (
    <li className={proposed ? 'sm-item is-proposed' : 'sm-item'}>
      {children}
      <div className="sm-item-acts">
        {proposed && <ProposalMark readOnly={readOnly} onCheck={() => onChange({ proposed: undefined })} />}
        {!readOnly && <button type="button" className="wk-link-btn lib-danger-link" onClick={onRemove}>{t('common.remove')}</button>}
      </div>
    </li>
  );
}

/** 2026-12-26 — the muted and left-out places of a recording: every reader sees where, how long and why. */
function GapsEditor({ data, set, readOnly }: { data: EntryData; set: SetData; readOnly: boolean }) {
  const t = useT();
  const list = useList(data, 'gaps', set);
  return (
    <details className="wk-fold" open={list.items.length > 0 || undefined} data-gaps-editor="">
      <summary>{t('sentence.gaps.title')} ({list.items.length})</summary>
      <p className="lib-meta">{t('sentence.gaps.says')}</p>
      <ul className="sm-items">
        {list.items.map((g, i) => (
          <ItemBox key={str(g, 'id') || i} item={g} readOnly={readOnly} onChange={(x) => list.change(i, x)} onRemove={() => list.remove(i)}>
            <div className="sm-item-line">
              <input className="sm-at" value={str(g, 'at')} disabled={readOnly} placeholder="0:00" aria-label={t('sentence.gaps.at')} onChange={(e) => list.change(i, { at: e.target.value.trim() })} />
              <input className="sm-at" value={str(g, 'length')} disabled={readOnly} placeholder="0:08" aria-label={t('sentence.gaps.length')} onChange={(e) => list.change(i, { length: e.target.value.trim() })} />
              <Choice value={str(g, 'kind')} options={GAP_KINDS} label={t('sentence.gaps.kind')} readOnly={readOnly} onChange={(v) => list.change(i, { kind: v })} />
            </div>
            <label className="wk-field"><span>{t('sentence.gaps.why')}</span><input value={str(g, 'reason')} disabled={readOnly} onChange={(e) => list.change(i, { reason: e.target.value })} /></label>
          </ItemBox>
        ))}
      </ul>
      {!readOnly && <div className="wk-actions"><button type="button" className="wk-btn wk-btn-line wk-btn-small" onClick={() => list.add({ kind: 'muted' })}>{t('sentence.gaps.add')}</button></div>}
    </details>
  );
}

/** Ändern, entfernen und dazutun an einer Liste eines Eintrags. */
function useList(data: EntryData, key: string, set: SetData) {
  const items = itemsOf(data, key);
  const bare = (x: Item): Item => Object.fromEntries(Object.entries(x).filter(([, v]) => v !== undefined && v !== ''));
  return {
    items,
    change: (i: number, patch: Item) => set({ [key]: items.map((x, j) => (j === i ? bare({ ...x, ...patch }) : x)) }),
    remove: (i: number) => set({ [key]: items.filter((_, j) => j !== i) }),
    add: (item: Item) => set({ [key]: [...items, { id: nextId(items), ...item }] })
  };
}

const Choice = ({ value, options, label, readOnly, onChange }: { value: string; options: readonly { readonly value: string; readonly label: string }[]; label: string; readOnly: boolean; onChange: (v: string) => void }) => (
  <select value={value} disabled={readOnly} aria-label={label} onChange={(e) => onChange(e.target.value)}>
    <option value="">{label}</option>
    {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
  </select>
);

/** The known choices, and an own word that stands in the data (kept as written). */
const withOwn = (options: readonly { readonly value: string; readonly label: string }[], value: string): { value: string; label: string }[] =>
  [...options.map((o) => ({ value: o.value, label: o.label })), ...(value !== '' && !options.some((o) => o.value === value) ? [{ value, label: value }] : [])];

/**
 * 2026-12-23 — WHOSE TEXT, WHICH LANGUAGE, HOW TRUE (`textFacts.ts`), and whether the text is a building block: origin (with its
 * source when adapted), fiction (with the line readers see), language. A `quoted` text is never published.
 */
export function TextFactsFields({ data, set, readOnly, store }: { data: EntryData; set: SetData; readOnly: boolean; store: LibraryStore }) {
  const t = useT();
  const origin = str(data, 'origin');
  const fiction = str(data, 'fiction');
  const lang = str(data, 'lang');
  return (
    <div className="lib-fields sm-facts-fields" data-sermon-edit="facts">
      <label className="wk-field"><span>{t('sermonPage.edit.origin')}</span>
        <Choice value={origin === 'own' ? '' : origin} options={TEXT_ORIGINS.filter((o) => o.value !== 'own')} label={t('sermonPage.edit.originOwn')} readOnly={readOnly} onChange={(v) => set({ origin: v === 'own' ? '' : v })} />
      </label>
      {origin === 'quoted' && <p className="wk-note">{t('sermonPage.edit.quotedSays')}</p>}
      {(origin === 'adapted' || str(data, 'source') !== '') && (
        <div className="wk-field"><span>{t('sermonPage.edit.source')}</span>
          <WritingArea store={store} value={str(data, 'source')} readOnly={readOnly} min={60} placeholder={t('sermonPage.edit.sourcePlaceholder')} onChange={(v) => set({ source: v })} />
        </div>
      )}
      <label className="wk-field"><span>{t('sermonPage.edit.fiction')}</span>
        <Choice value={fiction} options={FICTION_KINDS} label={t('sermonPage.edit.fictionNone')} readOnly={readOnly} onChange={(v) => set({ fiction: v })} />
      </label>
      {(fiction !== '' || str(data, 'fictionNote') !== '') && (
        <label className="wk-field"><span>{t('sermonPage.edit.fictionNote')}</span>
          <input value={str(data, 'fictionNote')} disabled={readOnly} placeholder={t('sermonPage.edit.fictionNotePlaceholder')} onChange={(e) => set({ fictionNote: e.target.value })} />
        </label>
      )}
      <label className="wk-field"><span>{t('sermonPage.edit.lang')}</span>
        <Choice value={lang} options={withOwn(WORK_LANGS, lang)} label={t('sermonPage.edit.langNone')} readOnly={readOnly} onChange={(v) => set({ lang: v })} />
      </label>
      <label className="wk-check"><input type="checkbox" checked={str(data, 'use') === 'block'} disabled={readOnly} onChange={(e) => set({ use: e.target.checked ? 'block' : '' })} /> {t('sermonPage.edit.block')}</label>
    </div>
  );
}

const SOURCES: readonly string[] = ['work', 'quote'];
const TEXTS: readonly string[] = ['text'];

export function MaterialsEditor({ desk, data, set, commit, readOnly }: { desk: SermonDesk; data: EntryData; set: SetData; commit: (patch: EntryData) => void; readOnly: boolean }) {
  const t = useT();
  const list = useList(data, 'materials', set);
  return (
    <>
      <ul className="sm-items">
        {list.items.map((m, i) => {
          const kind = str(m, 'kind');
          const file = mediaOf(m.file);
          return (
            <ItemBox key={str(m, 'id') || i} item={m} readOnly={readOnly} onChange={(p) => list.change(i, p)} onRemove={() => list.remove(i)}>
              <div className="sm-item-line">
                <Choice value={kind} options={MATERIAL_KINDS} label={t('sermons.material.kind')} readOnly={readOnly} onChange={(v) => list.change(i, { kind: v })} />
                <input value={str(m, 'label')} disabled={readOnly} placeholder={file?.name ?? t('sermons.material.label')} aria-label={t('sermons.material.label')} onChange={(e) => list.change(i, { label: e.target.value })} />
                {/* 2026-12-23 — what it is for the day („Na ten dzień"); an own word stays as written */}
                <Choice value={str(m, 'role')} options={withOwn(COMPANION_ROLES, str(m, 'role'))} label={t('sermonPage.edit.role')} readOnly={readOnly} onChange={(v) => list.change(i, { role: v })} />
              </div>
              {(kind === 'source' || kind === 'text') && (
                <RefPicker store={desk.store} kinds={kind === 'source' ? SOURCES : TEXTS} value={ids(m, 'ref')} multiple={false} busy={readOnly} canMake={false} onChange={(next) => list.change(i, { ref: next[0] ?? '' })} />
              )}
              {kind === 'source' && <input value={str(m, 'locator')} disabled={readOnly} placeholder={t('libraryKinds.sourceItem.locator.label')} aria-label={t('libraryKinds.sourceItem.locator.label')} onChange={(e) => list.change(i, { locator: e.target.value })} />}
              {kind === 'source' && !readOnly && <PickButton kinds={SOURCES} onSource={(ref, locator) => list.change(i, { ref, locator })} />}
              {kind !== 'source' && kind !== 'text' && file === null && (
                <input type="url" value={str(m, 'url')} disabled={readOnly} aria-label={t('sermons.material.url')} onChange={(e) => list.change(i, { url: e.target.value })} />
              )}
              {file !== null && <p className="lib-meta">{file.name}</p>}
              <input value={str(m, 'note')} disabled={readOnly} placeholder={t('sermons.material.note')} aria-label={t('sermons.material.note')} onChange={(e) => list.change(i, { note: e.target.value })} />
            </ItemBox>
          );
        })}
      </ul>
      {!readOnly && (
        <div className="wk-actions">
          <button type="button" className="wk-btn wk-btn-line wk-btn-small" onClick={() => list.add({ kind: 'link' })}>{t('sermons.material.addLink')}</button>
          <button type="button" className="wk-btn wk-btn-line wk-btn-small" onClick={() => list.add({ kind: 'source' })}>{t('sermons.material.addSource')}</button>
          <button type="button" className="wk-btn wk-btn-line wk-btn-small" onClick={() => list.add({ kind: 'text' })}>{t('sermons.material.addText')}</button>
          <UploadButton store={desk.store} label={t('sermons.material.addFile')} disabled={false}
            onDone={(file) => commit({ materials: [...list.items, { id: nextId(list.items), kind: (file.mime ?? '').startsWith('image') ? 'picture' : 'handout', label: (file.name ?? '').replace(/\.[^.]+$/, ''), file }] })} />
        </div>
      )}
    </>
  );
}

export function ParallelsEditor({ desk, data, set, readOnly, self }: { desk: SermonDesk; data: EntryData; set: SetData; readOnly: boolean; self: string }) {
  const t = useT();
  const list = useList(data, 'parallels', set);
  return (
    <>
      <ul className="sm-items">
        {list.items.map((p, i) => (
          <ItemBox key={str(p, 'id') || i} item={p} readOnly={readOnly} onChange={(x) => list.change(i, x)} onRemove={() => list.remove(i)}>
            <div className="sm-item-line">
              <Choice value={str(p, 'relation')} options={PARALLEL_KINDS} label={t('sermons.parallel.relation')} readOnly={readOnly} onChange={(v) => list.change(i, { relation: v })} />
              <input value={str(p, 'note')} disabled={readOnly} placeholder={t('sermons.parallel.note')} aria-label={t('sermons.parallel.note')} onChange={(e) => list.change(i, { note: e.target.value })} />
            </div>
            <RefPicker store={desk.store} kinds={TEXTS} value={ids(p, 'ref')} multiple={false} busy={readOnly} canMake={false} only={(e) => e.id !== self} onChange={(next) => list.change(i, { ref: next[0] ?? '' })} />
          </ItemBox>
        ))}
      </ul>
      {!readOnly && <div className="wk-actions"><button type="button" className="wk-btn wk-btn-line wk-btn-small" onClick={() => list.add({ relation: 'related' })}>{t('sermons.parallel.add')}</button></div>}
    </>
  );
}

/**
 * Berichtigungen: jede mit ihrer Zeit (aus dem Player) und dem Wortlaut im Transkript (markieren, übernehmen).
 * 2026-12-26 — `context`: only the context notes of the same list (`context.ts`), else only the corrections.
 */
export function CorrectionsEditor({ data, set, now, onSeek, readOnly, context = false }: { context?: boolean; data: EntryData; set: SetData; now: () => number | null; onSeek: (text: string) => void; readOnly: boolean }) {
  const t = useT();
  const list = useList(data, 'corrections', set);
  const marked = (): string => {
    const el = document.activeElement;
    const inField = el instanceof HTMLTextAreaElement ? el.value.slice(el.selectionStart, el.selectionEnd) : '';
    return (inField || window.getSelection()?.toString() || '').replace(/\s+/g, ' ').trim().slice(0, 240);
  };
  const time = (): string => { const s = now(); return s === null ? '' : timeText(Math.floor(s)); };
  return (
    <>
      <ul className="sm-items">
        {list.items.map((c, i) => isContextItem(c) === context && (
          <ItemBox key={str(c, 'id') || i} item={c} readOnly={readOnly} onChange={(x) => list.change(i, x)} onRemove={() => list.remove(i)}>
            <div className="sm-item-line">
              <input className="sm-at" value={str(c, 'at')} disabled={readOnly} inputMode="numeric" placeholder="0:00" aria-label={t('scriptorium.delivery.timeInRecording')} onChange={(e) => list.change(i, { at: e.target.value.trim() })} />
              {!readOnly && <button type="button" className="wk-link-btn" title={t('scriptorium.delivery.timeFromPlayerTitle')} aria-label={t('scriptorium.delivery.timeFromPlayer')} onClick={() => { const at = time(); if (at !== '') list.change(i, { at }); }}>⏱</button>}
              {str(c, 'at') !== '' && <button type="button" className="wk-link-btn" onClick={() => onSeek(str(c, 'at'))} aria-label={t('scriptorium.sermon.playFrom', { time: str(c, 'at') })}>▶</button>}
              <Choice value={str(c, 'kind')} options={CORRECTION_KINDS} label={t('sermons.correction.kind')} readOnly={readOnly} onChange={(v) => list.change(i, { kind: v })} />
            </div>
            <label className="wk-field"><span>{t('sermons.correction.quote')}</span><input value={str(c, 'quote')} disabled={readOnly} onChange={(e) => list.change(i, { quote: e.target.value })} /></label>
            <label className="wk-field"><span>{context ? t('sermonPage.context.alone') : t('sermons.correction.was')}</span><textarea rows={2} value={str(c, 'was')} disabled={readOnly} onChange={(e) => list.change(i, { was: e.target.value })} /></label>
            <label className="wk-field"><span>{context ? t('sermonPage.context.meant') : t('sermons.correction.right')}</span><textarea rows={2} value={str(c, 'right')} disabled={readOnly} onChange={(e) => list.change(i, { right: e.target.value })} /></label>
          </ItemBox>
        ))}
      </ul>
      {!readOnly && (
        <div className="wk-actions">
          {/* `onMouseDown`: die Markierung im Transkript bleibt, bis sie gelesen ist. */}
          <button type="button" className="wk-btn wk-btn-line wk-btn-small" title={t('sermons.correction.hint')} onMouseDown={(e) => e.preventDefault()} onClick={() => list.add({ kind: context ? CONTEXT_KIND : 'error', ...(time() === '' ? {} : { at: time() }), ...(marked() === '' ? {} : { quote: marked() }) })}>{context ? t('sermonPage.context.add') : t('sermons.correction.add')}</button>
        </div>
      )}
    </>
  );
}

export function TermsEditor({ data, set, readOnly }: { data: EntryData; set: SetData; readOnly: boolean }) {
  const t = useT();
  const items = itemsOf(data, 'terms');
  const change = (i: number, patch: Item) => set({ terms: items.map((x, j) => (j === i ? { ...x, ...patch } : x)) });
  return (
    <>
      <ul className="sm-items">
        {items.map((x, i) => (
          <li key={i} className="sm-item">
            <div className="sm-item-line">
              <input value={str(x, 'term')} disabled={readOnly} placeholder={t('sermons.term.term')} aria-label={t('sermons.term.term')} onChange={(e) => change(i, { term: e.target.value })} />
              <Choice value={str(x, 'kind')} options={TERM_KINDS} label={t('sermons.term.kind')} readOnly={readOnly} onChange={(v) => change(i, { kind: v })} />
            </div>
            <textarea rows={2} value={str(x, 'says')} disabled={readOnly} placeholder={t('sermons.term.says')} aria-label={t('sermons.term.says')} onChange={(e) => change(i, { says: e.target.value })} />
            {!readOnly && <div className="sm-item-acts"><button type="button" className="wk-link-btn lib-danger-link" onClick={() => set({ terms: items.filter((_, j) => j !== i) })}>{t('common.remove')}</button></div>}
          </li>
        ))}
      </ul>
      {!readOnly && <div className="wk-actions"><button type="button" className="wk-btn wk-btn-line wk-btn-small" onClick={() => set({ terms: [...items, { term: '', kind: 'term', says: '' }] })}>{t('sermons.term.add')}</button></div>}
    </>
  );
}

/* -- Gemeinsames ------------------------------------------------------------------------------------------------------ */

/**
 * WAS FÜR ALLES DARUNTER GILT — am Ganzen (`project`) oder an einem Tag, einer Variante (`node`). Einmal geschrieben; jedes
 * Kazanie darunter zeigt es als Teil der Struktur.
 */
export function SharedForm({ desk, entry, readOnly }: { desk: SermonDesk; entry: Entry; readOnly: boolean }) {
  const t = useT();
  const kind = entry.kind;
  const draft = useEntryDraft(desk.store, entry, kind, () => ({}), readOnly);
  const { data, set } = draft;
  const commit = (patch: EntryData) => { void draft.commit(patch); };
  const part = (title: string, fields: readonly string[], children: ReactNode) => <Part title={title} kind={kind} data={data} set={set} fields={fields} readOnly={readOnly}>{children}</Part>;
  return (
    <div className="sm-shared-form" data-shared-form={entry.id}>
      <p className={`lib-state is-${draft.state}`} role="status">{draft.status}</p>
      {draft.failed !== null && <p className="wk-error">{draft.failed}</p>}
      <label className="wk-field"><span>{t('common.title')}</span><input value={str(data, 'title')} disabled={readOnly} onChange={(e) => set({ title: e.target.value })} /></label>
      {part(t('sermons.shared.intro'), ['intro'], <WritingArea store={desk.store} value={str(data, 'intro')} readOnly={readOnly} min={96} placeholder={t('sermons.shared.introPlaceholder')} onChange={(v) => set({ intro: v })} />)}
      {part(t('sermons.shared.konspekt'), ['konspekt'], <WritingArea store={desk.store} value={str(data, 'konspekt')} readOnly={readOnly} min={96} placeholder={t('sermons.shared.konspektPlaceholder')} onChange={(v) => set({ konspekt: v })} />)}
      {part(t('sermons.shared.readings'), ['readings'], <input value={str(data, 'readings')} disabled={readOnly} placeholder={t('sermons.readings.placeholder')} aria-label={t('sermons.shared.readings')} onChange={(e) => set({ readings: e.target.value })} />)}
      {part(t('sermons.shared.terms'), ['terms'], <TermsEditor data={data} set={set} readOnly={readOnly} />)}
      {part(t('sermons.shared.materials'), [], <MaterialsEditor desk={desk} data={data} set={set} commit={commit} readOnly={readOnly} />)}
      {kind === 'project' ? part(t('sermons.shared.tags'), ['kinds', 'topics'], (
        <>
          <TagsInput label={t('sermons.fields.kinds')} value={tagsOf(data, 'kinds')} options={SERMON_KINDS} disabled={readOnly} onChange={(next) => set({ kinds: next })} />
          <TagsInput label={t('sermons.fields.topics')} value={tagsOf(data, 'topics')} suggestions={desk.topics} disabled={readOnly} onChange={(next) => set({ topics: next })} />
        </>
      )) : part(t('sermons.shared.only'), ['tags'], (
        <>
          <TagsInput label={t('sermons.fields.audience')} value={tagsOf(data, 'tags')} options={AUDIENCES} disabled={readOnly} onChange={(next) => set({ tags: next })} />
        </>
      ))}
    </div>
  );
}
