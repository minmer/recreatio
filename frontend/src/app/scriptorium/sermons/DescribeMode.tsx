/**
 * OPIS (2026-12-20) — ein Kazanie, nachdem es gehalten wurde: links hören und das Transkript lesen, rechts daneben schreiben, was
 * der Autor darüber weiss. Auf dem Telefon untereinander, in derselben Reihenfolge.
 *
 * Zwei Einträge, zwei Formulare: der Text (Konspekt, Tags, Materialien, Paralleles) und das gewählte Wygłoszenie (Nagranie,
 * Transkript, Berichtigungen). Beide speichern von selbst (`entryDraft.ts`). Vorschläge der KI kommen über den Import darunter
 * und tragen ihre Marke, bis jemand „Sprawdzone" sagt.
 */

import { useMissingGate, usePlanOnce } from '../../library/MissingLinks';
import { useCallback, useMemo, useState } from 'react';

import { saveBlob } from '../../core/platform';
import { toast } from '../../ui/dialogs';
import { useT } from '../../core/i18n';
import { keyOf } from '../../core/dayMath';
import { newId } from '../../core/ids';
import { ids, itemsOf, str, type EntryData } from '../../library/libraryKinds';
import type { MediaRef } from '../../cogita/schema';
import { useEntryDraft } from '../../library/entryDraft';
import { viewPath } from '../../routes';
import { JsonPanel, type JsonPreview } from '../../ui/JsonPanel';
import { scriptoriumFormat } from '../format';
import type { ScriptoriumImportPlan } from '../scriptoriumJson';
import { exportScriptorium } from '../scriptoriumJson';
import { dateWords, secondsOf } from '../sermon';
import { runScriptoriumImport } from '../work/workImport';
import { EntityPick } from '../work/EntityPick';
import { EMPTY_KNOWLEDGE } from '../work/workKnowledge';
import { WritingArea } from '../WritingTools';
import { CorrectionsEditor, DayFields, MaterialsEditor, ParallelsEditor, Part, RecordingsEditor, TagFields, TextFactsFields } from './SermonEditors';
import { askedItself, checkedPatch, uncheckedCount } from './proposals';
import { sermonPrompt } from './prompt';
import { sharedAt, positionOf, type Sermon } from './sermonModel';
import { SermonPlayer, usePlayer, type OpenFile } from './SermonPlayer';
import { reviewPath, sermonPath, sermonsPath } from './modes';
import { cuesField } from './passages/cues';
import { TimesField, timeFiles, timesFromFiles } from './passages/TimesField';
import { segmentsOf, transcriptFrom } from './transcript';
import type { SermonDesk } from './useSermonDesk';

const NEW_DELIVERY = (): EntryData => ({});

export function DescribeMode({ desk, sermon }: { desk: SermonDesk; sermon: Sermon }) {
  const [chosen, setChosen] = useState(sermon.main?.id ?? '');
  const delivery = sermon.deliveries.find((d) => d.id === chosen) ?? sermon.main;
  /* Ein anderes Wygłoszenie ist ein anderes Formular. */
  return <Describe key={delivery?.id ?? 'none'} desk={desk} sermon={sermon} deliveryId={delivery?.id ?? null} onDelivery={setChosen} />;
}

function Describe({ desk, sermon, deliveryId, onDelivery }: { desk: SermonDesk; sermon: Sermon; deliveryId: string | null; onDelivery: (id: string) => void }) {
  const t = useT();
  const { store, library } = desk;
  const textEntry = store.own(sermon.id);
  const saidEntry = deliveryId === null ? undefined : store.own(deliveryId);
  const text = useEntryDraft(store, textEntry, 'text', () => ({}), !library.writes || textEntry === undefined);
  const said = useEntryDraft(store, saidEntry, 'delivery', NEW_DELIVERY, !library.writes || saidEntry === undefined);
  const readOnly = !library.writes;
  const hasSaid = saidEntry !== undefined;
  const player = usePlayer(said.data);
  const openFile = useCallback<OpenFile>((ref) => store.openFile(ref), [store]);
  const commitText = (patch: EntryData) => { void text.commit(patch); };
  const blobOf = useCallback((ref: MediaRef) => store.fileBlob(ref), [store]);
  /* 2026-12-27 — a subtitle file attached now brings its exact times (and the transcript, where there is none). */
  const commitSaid = (patch: EntryData) => {
    const before = new Set(timeFiles(said.data).map((r) => r.file));
    const next = { ...said.data, ...patch };
    void said.commit(patch);
    if (str(said.data, 'cues') === '' && timeFiles(next).some((r) => !before.has(r.file))) void timesFromFiles(next, blobOf).then((times) => { if (times !== null) said.set(times); });
  };
  const seekText = (at: string) => { const s = secondsOf(at); if (s !== null) player.seek(s); };
  const date = str(said.data, 'date') || str(text.data, 'date');
  /* 2026-12-28 — boards, passages and context notes are asked in their own check */
  const pieces = askedItself('text', text.data) + (hasSaid ? askedItself('delivery', said.data) : 0);
  const proposals = uncheckedCount('text', text.data) + (hasSaid ? uncheckedCount('delivery', said.data) : 0) - pieces;

  const addDelivery = async () => {
    const id = newId();
    if (await desk.save([{ id, kind: 'delivery', data: { texts: [sermon.id], date: sermon.date || keyOf(new Date()) } }])) onDelivery(id);
  };
  const checkAll = () => { text.set(checkedPatch('text', text.data)); if (hasSaid) said.set(checkedPatch('delivery', said.data)); };

  return (
    <div className="sm-describe" data-sermon-describe={sermon.id}>
      <header className="sm-describe-head">
        <label className="wk-field"><span>{t('common.title')}</span><input className="lib-title-input" value={str(text.data, 'title')} disabled={readOnly} onChange={(e) => text.set({ title: e.target.value })} /></label>
        <p className="sm-links"><a className="wk-link" href={sermonPath(library.libraryId, sermon.id)}>{t('sermonPage.edit.openPage')}</a></p>
        <p className="lib-meta" role="status">{text.status}{hasSaid && said.status !== text.status ? ` · ${said.status}` : ''}</p>
        {(text.failed ?? said.failed) !== null && <p className="wk-error">{text.failed ?? said.failed}</p>}
        {(text.state === 'stale' || said.state === 'stale') && <p><button type="button" className="wk-btn" onClick={() => { if (text.state === 'stale') text.reloadTheirs(); if (said.state === 'stale') said.reloadTheirs(); }}>{t('scriptorium.editor.loadTheirs')}</button></p>}
        {proposals > 0 && (
          <p className="sm-proposals" data-sermon-proposals={proposals}>
            <span className="sm-proposal">{t('sermons.proposal.count', { count: proposals })}</span> {t('sermons.proposal.says')}
            {!readOnly && <button type="button" className="wk-btn wk-btn-line wk-btn-small" onClick={checkAll}>{t('sermons.proposal.checkAll')}</button>}
          </p>
        )}
        {pieces > 0 && <p className="sm-proposals" data-sermon-pieces={pieces}><span className="sm-proposal">{t('sermons.proposal.count', { count: pieces })}</span> <a className="wk-link" href={reviewPath(library.libraryId, sermon.id)}>{t('sermonCheck.queue.boards')}</a></p>}
      </header>

      <div className="sm-two">
        <div className="sm-col">
          <section className="sm-edit">
            <h3 className="sm-edit-title">{t('sermons.describe.recording')}</h3>
            {sermon.deliveries.length > 1 && (
              <label className="sm-which"><span>{t('sermons.page.which')}</span>
                <select value={deliveryId ?? ''} onChange={(e) => onDelivery(e.target.value)}>{sermon.deliveries.map((d) => <option key={d.id} value={d.id}>{[str(d.data, 'date') === '' ? t('scriptorium.sermon.noDate') : dateWords(str(d.data, 'date'), t.lang), str(d.data, 'place')].filter(Boolean).join(' · ')}</option>)}</select></label>
            )}
            {!hasSaid ? (
              <>
                <p className="wk-empty">{t('sermons.describe.noDelivery')}</p>
                {!readOnly && <button type="button" className="wk-btn" onClick={() => void addDelivery()}>{t('sermons.describe.addDelivery')}</button>}
              </>
            ) : (
              <>
                <SermonPlayer data={said.data} player={player} openFile={openFile} />
                <div className="lib-fields">
                  <label className="wk-field"><span>{t('common.date')}</span><input type="date" value={str(said.data, 'date')} disabled={readOnly} onChange={(e) => said.set({ date: e.target.value })} /></label>
                  <label className="wk-field"><span>{t('sermons.fields.place')}</span><input value={str(said.data, 'place')} disabled={readOnly} onChange={(e) => said.set({ place: e.target.value })} /></label>
                  <label className="wk-field"><span>{t('sermons.fields.occasion')}</span><input value={str(said.data, 'occasion')} disabled={readOnly} onChange={(e) => said.set({ occasion: e.target.value })} /></label>
                  <label className="wk-field"><span>{t('sermonPage.edit.lang')}</span><input value={str(said.data, 'lang')} disabled={readOnly} placeholder={t('sermonPage.edit.deliveryLangPlaceholder')} onChange={(e) => said.set({ lang: e.target.value.trim().toLowerCase() })} /></label>
                </div>
                <details className="wk-fold" open={itemsOf(said.data, 'recordings').length === 0 && str(said.data, 'audio') === '' && str(said.data, 'video') === ''}>
                  <summary>{t('sermons.describe.files')}</summary>
                  <RecordingsEditor store={store} data={said.data} set={said.set} commit={commitSaid} readOnly={readOnly} />
                </details>
                {!readOnly && <p className="sm-links"><button type="button" className="wk-link-btn" onClick={() => void addDelivery()}>{t('sermons.describe.another')}</button>
                  <a className="wk-link" href={viewPath('scriptorium', library.libraryId, deliveryId ?? '')}>{t('sermons.describe.coverage')}</a></p>}
              </>
            )}
          </section>
          {hasSaid && (
            <Part title={t('sermons.page.transcript')} kind="delivery" data={said.data} set={said.set} fields={['transcript']} readOnly={readOnly}>
              <TranscriptEditor value={str(said.data, 'transcript')} readOnly={readOnly} onChange={(v) => said.set({ transcript: v })} onTimes={(cues) => said.set({ cues })} onSeek={(s) => player.seek(s)} />
              {!readOnly && <TimesField data={said.data} blobOf={blobOf} take={(patch) => said.set(patch)} />}
            </Part>
          )}
        </div>

        <div className="sm-col">
          <Part title={t('sermons.page.konspekt')} kind="text" data={text.data} set={text.set} fields={['konspekt']} readOnly={readOnly}>
            <WritingArea store={store} value={str(text.data, 'konspekt')} readOnly={readOnly} min={140} placeholder={t('sermons.describe.konspektPlaceholder')} onChange={(v) => text.set({ konspekt: v })} />
          </Part>
          {hasSaid && (
            <section className="sm-edit" data-sermon-edit="corrections">
              <h3 className="sm-edit-title">{t('sermons.page.corrections')}</h3>
              <CorrectionsEditor data={said.data} set={said.set} now={player.now} onSeek={seekText} readOnly={readOnly} />
            </section>
          )}
          {hasSaid && (
            <section className="sm-edit" data-sermon-edit="context">
              <h3 className="sm-edit-title">{t('sermons.page.context')}</h3>
              <p className="lib-meta">{t('sermonPage.context.says')}</p>
              <CorrectionsEditor context data={said.data} set={said.set} now={player.now} onSeek={seekText} readOnly={readOnly} />
            </section>
          )}
          <Part title={t('sermons.describe.tags')} kind="text" data={text.data} set={text.set} fields={['kinds', 'audience', 'topics', 'about', 'litDay', 'litCycle', 'readings']} readOnly={readOnly}>
            <DayFields desk={desk} date={date} day={str(text.data, 'litDay')} cycle={str(text.data, 'litCycle')} readOnly={readOnly} onChange={(litDay, litCycle) => text.set({ litDay, litCycle })} />
            <label className="wk-field"><span>{t('sermons.fields.readings')}</span><input value={str(text.data, 'readings')} disabled={readOnly} placeholder={t('sermons.readings.placeholder')} onChange={(e) => text.set({ readings: e.target.value })} /></label>
            <TagFields desk={desk} data={text.data} set={text.set} readOnly={readOnly} />
            <AboutField desk={desk} data={text.data} set={text.set} readOnly={readOnly} />
          </Part>
          <Part title={t('sermonPage.edit.facts')} kind="text" data={text.data} set={text.set} fields={['origin', 'source', 'fiction', 'fictionNote', 'lang']} readOnly={readOnly}>
            <TextFactsFields data={text.data} set={text.set} readOnly={readOnly} store={store} />
          </Part>
          <section className="sm-edit" data-sermon-edit="materials">
            <h3 className="sm-edit-title">{t('sermons.page.materials')}</h3>
            <MaterialsEditor desk={desk} data={text.data} set={text.set} commit={commitText} readOnly={readOnly} />
          </section>
          <section className="sm-edit" data-sermon-edit="parallels">
            <h3 className="sm-edit-title">{t('sermons.page.parallels')}</h3>
            <ParallelsEditor desk={desk} data={text.data} set={text.set} readOnly={readOnly} self={sermon.id} />
          </section>
          <SharedHere desk={desk} sermon={sermon} />
        </div>
      </div>
      {!readOnly && <AiPanel desk={desk} sermon={sermon} deliveryId={deliveryId} />}
    </div>
  );
}

/** Das Transkript lesen und ändern: gelesen mit Zeiten zum Springen, geschrieben als Text (was man einfügt, wird umgewandelt). */
function TranscriptEditor({ value, readOnly, onChange, onTimes, onSeek }: { value: string; readOnly: boolean; onChange: (next: string) => void; /** The exact times of what was pasted. */ onTimes: (cues: string) => void; onSeek: (seconds: number) => void }) {
  const t = useT();
  const [edit, setEdit] = useState(value === '');
  const segments = useMemo(() => segmentsOf(value), [value]);
  if (edit && !readOnly) {
    return (
      <>
        <textarea className="sm-transcript-area" rows={14} value={value} placeholder={t('sermons.transcript.placeholder')} aria-label={t('sermons.page.transcript')}
          onPaste={(e) => { const raw = e.clipboardData.getData('text'); const made = transcriptFrom(raw); if (value === '' && made !== raw.trim()) { e.preventDefault(); onChange(made); const cues = cuesField(raw); if (cues !== null && cues !== '') onTimes(cues); } }}
          onChange={(e) => onChange(e.target.value)} />
        {value !== '' && <button type="button" className="wk-link-btn" onClick={() => setEdit(false)}>{t('sermons.transcript.read')}</button>}
      </>
    );
  }
  return (
    <>
      <div className="sm-transcript-box lib-body">
        {segments.map((s, i) => (
          <div key={i} className="sm-seg">
            {s.at !== null && <button type="button" className="lib-mark-time" onClick={() => onSeek(s.at!)}>{`${Math.floor(s.at / 60)}:${String(s.at % 60).padStart(2, '0')}`}</button>}
            <p className="sm-seg-text">{s.text}</p>
          </div>
        ))}
      </div>
      {!readOnly && <button type="button" className="wk-link-btn" onClick={() => setEdit(true)}>{t('common.edit')}</button>}
    </>
  );
}

/** Themen als Einträge einer Baza wiedzy — öffentlich steht nur ihr Name. */
function AboutField({ desk, data, set, readOnly }: { desk: SermonDesk; data: EntryData; set: (patch: EntryData) => void; readOnly: boolean }) {
  const t = useT();
  const list = ids(data, 'about');
  if (readOnly && list.length === 0) return null;
  return (
    <div className="wk-field">
      <span>{t('sermons.fields.about')}</span>
      {list.length > 0 && (
        <div className="ui-tags">
          {list.map((id) => (
            <span key={id} className="ui-tag is-on is-own">{desk.nameOf(id) ?? t('work.check.someEntry')}
              {!readOnly && <button type="button" className="ui-tag-x" aria-label={t('common.remove')} onClick={() => set({ about: list.filter((x) => x !== id) })}>×</button>}</span>
          ))}
        </div>
      )}
      {!readOnly && <EntityPick lens={desk.lens} knowledge={EMPTY_KNOWLEDGE} onPick={(id) => { if (!list.includes(id)) set({ about: [...list, id] }); }} />}
    </div>
  );
}

/** Was die Struktur beisteuert — gelesen, nicht kopiert; geändert wird es an seiner Stelle. */
function SharedHere({ desk, sermon }: { desk: SermonDesk; sermon: Sermon }) {
  const t = useT();
  if (sermon.places.length === 0) return null;
  return (
    <section className="sm-edit sm-shared" data-sermon-edit="shared">
      <h3 className="sm-edit-title">{t('sermons.describe.shared')}</h3>
      {sermon.places.map((p) => {
        const at = positionOf(p, desk.store);
        const parts = sharedAt(p, desk.store);
        return (
          <div key={p.node.id}>
            <p><a className="wk-link" href={sermonsPath(desk.library.libraryId, 'organize', p.model.project.id)}>{str(p.model.project.data, 'title') || t('common.untitled')}</a>
              {at !== null && ` › ${t('sermons.page.position', { level: at.level || t('sermons.page.part'), index: at.index, count: at.count })}`}</p>
            <ul>{parts.map((s) => <li key={s.id}>{s.title || t('common.untitled')}: {[s.intro !== '' && t('sermons.shared.intro'), s.konspekt !== '' && t('sermons.shared.konspekt'), s.readings !== '' && s.readings, s.terms.length > 0 && t('sermons.shared.terms'), s.materials.length > 0 && t('sermons.shared.materials')].filter(Boolean).join(' · ')}</li>)}</ul>
          </div>
        );
      })}
    </section>
  );
}

/** Das Polecenie für die eigene KI und der Import zurück — derselbe Import wie im Reiter JSON, hier mit dem, was zu diesem Kazanie gehört. */
export function AiPanel({ desk, sermon, deliveryId }: { desk: SermonDesk; sermon: Sermon; deliveryId: string | null }) {
  const t = useT();
  const { store, library } = desk;
  const format = scriptoriumFormat(store, library.name, desk.lens, library.areaPublic === true);
  const delivery = sermon.deliveries.find((d) => d.id === deliveryId) ?? null;
  const gate = useMissingGate();
  const plan = usePlanOnce(format.plan);
  return (
    <>
    <GuideButtons store={store} />
    <JsonPanel
      summary={t('sermons.ai.summary')} lead={t('sermons.ai.lead')} fileName={`kazanie-${sermon.date || sermon.id.slice(0, 8)}.json`}
      exportDoc={() => exportScriptorium(library.name, [sermon.text, ...sermon.deliveries], store)}
      description={() => sermonPrompt(sermon, delivery, { sermons: desk.sermons, structures: desk.structures, topics: desk.topics, look: store })}
      preview={(doc) => { const planned = plan(doc); return 'error' in planned ? planned : { lines: planned.lines, warnings: planned.warnings, groups: (planned as { groups?: JsonPreview['groups'] }).groups }; }}
      options={(doc) => gate.options(plan(doc))}
      importLabel={t('sermons.ai.import')}
      onImport={async (doc, stage) => {
        const planned = format.plan(doc);
        if ('error' in planned) throw new Error(planned.error);
        gate.guard(planned);
        const done = await runScriptoriumImport(store, planned as ScriptoriumImportPlan, stage);
        return { lines: [...done.lines, t('sermons.ai.checkNow')], warnings: done.warnings };
      }}
    />
    </>
  );
}

/** 2026-12-28 — for a chat that is not connected (MCP): both guides with the map of cards and boards, to copy or as one file. */
function GuideButtons({ store }: { store: SermonDesk['store'] }) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const run = async (what: (text: string) => Promise<string | null>) => {
    setBusy(true);
    try { const { guideFile } = await import('./passages/guideFile'); const says = await what(await guideFile(store)); if (says !== null) toast(says, { kind: 'ok' }); } catch { toast(t('common.failed'), { kind: 'error' }); } finally { setBusy(false); }
  };
  return (
    <section className="sm-edit" data-sermon-guides="">
      <h3 className="sm-edit-title">{t('sermons.ai.guides')}</h3>
      <p className="wk-note">{t('sermons.ai.guidesSay')}</p>
      <p className="sm-links">
        <button type="button" className="wk-btn wk-btn-line wk-btn-small" disabled={busy} onClick={() => void run(async (text) => { await navigator.clipboard.writeText(text); return t('common.copied'); })} data-guides-copy="">{t('sermons.ai.guidesCopy')}</button>
        <button type="button" className="wk-btn wk-btn-line wk-btn-small" disabled={busy} onClick={() => void run(async (text) => { await saveBlob(new Blob([text], { type: 'text/markdown' }), 'recreatio-guides.md'); return null; })} data-guides-save="">{t('sermons.ai.guidesSave')}</button>
      </p>
    </section>
  );
}
