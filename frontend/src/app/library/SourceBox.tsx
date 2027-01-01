/**
 * 2026-10-24 — DER TEXT AM WERK: das Kästchen „Tekst źródła" auf der Seite eines Werks.
 *
 * Ein Werk ist ohne Text vollständig. Hier sieht man, ob es Texte dazu gibt (in welcher
 * Bibliothek, wie viel), öffnet den Czytnik, und trägt Teile ein: als JSON
 * (`recreatio/source-text`, `sourceText.ts`) — mit der eigenen KI geschrieben (das Polecenie
 * steht neben dem Import), erst gelesen und gezeigt, dann gespeichert. Ein Teil mit demselben
 * Schlüssel ersetzt sich selbst; derselbe Teil ein zweites Mal ändert nichts.
 *
 * <b>Wo der Text liegt, wählt man</b>: in der Bibliothek des Werks oder in einer anderen, in
 * die man schreiben darf. So bleibt ein Text privat, auch wenn das Werk öffentlich steht —
 * wer nur die Bibliothek des Werks liest, sieht das Werk und seine Zitate, nicht den Text.
 *
 * 2026-10-24 — und ohne Werk vorher: „Dzieło z tekstem" (`WorkWithTextButton`, in den Źródła)
 * nimmt EIN Dokument mit dem Werk (Buch, Artykuł …), seinen Autoren und seinem ganzen Text
 * (`sourceImport.ts`). Ein Dokument trägt einen Teil oder alle (`portions`).
 */

import { useEffect, useMemo, useRef, useState } from 'react';

import { WorkspaceError } from '../core/session';
import { useTrial } from '../core/trials';
import { t as tApp, useT } from '../core/i18n';
import { ask, toast } from '../ui/dialogs';
import { JsonPanel, type JsonPreview } from '../ui/JsonPanel';
import { later } from '../ui/later';
import { Modal } from '../ui/Modal';
import { useTexApi } from '../ui/tex/Tex';
import { viewPath } from '../routes';
import { libraryKindOf, type OpenLibrary } from './library';
import { ids, kindOf, str, workTitle } from './libraryKinds';
import type { Entry, LibraryStore } from './libraryStore';
import { workScheme } from './locations';
import { finderOf } from './sourceFind';
import { keysNeeded, loadParts, planWorkWithText, previewPortions, WORK_WITH_TEXT_EXAMPLE, workWithTextPrompt, writePortions, type OtherText } from './sourceImport';
import { readManifest, readPart, SOURCE_EXAMPLES, sourceTextPrompt, textsOfWork, type TextManifest } from './sourceText';
import { exportForChanges, partsNeeded, type StoredPart, type TextHome } from './textEdit';
import { isObject } from '../core/jsonKit';
import { COPY_KINDS } from './cite/copyKinds';
import { blockAddress } from './figures/context';
import { figuresOf, itemsOfText } from './figures/figures';

/* 2026-12-31 — the pictures of a text (behind the switch): brought in here, or together with the text in one ZIP. */
const BringPictures = later(() => import('./figures/BringPictures').then((m) => m.BringPictures));
type Pictures = typeof import('./figures/importPictures');
function usePictures(): Pictures | null {
  const on = useTrial('sources');
  const [module, setModule] = useState<Pictures | null>(null);
  useEffect(() => { let alive = true; if (on) void import('./figures/importPictures').then((m) => { if (alive) setModule(m); }, () => undefined); return () => { alive = false; }; }, [on]);
  return on ? module : null;
}

/** Wohin ein Text gehen kann: Bibliotheken (keine Bazy wiedzy, keine Skryptoria), in die man schreibt. */
export interface SourceTargets {
  readonly libraries: readonly OpenLibrary[];
  readonly storeFor: (row: OpenLibrary) => LibraryStore;
}

export function SourceBox({ store, library, work, targets }: { store: LibraryStore; library: OpenLibrary; work: Entry; targets?: SourceTargets }) {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const texts = useMemo(() => textsOfWork(finderOf(store), work.id), [store, store.revision, work.id]);
  const writable = (targets?.libraries ?? [library]).filter((l) => l.writes && libraryKindOf(l) === 'books');
  const [open, setOpen] = useState(false);
  const pictures = useTrial('sources');
  const [picturesOf, setPicturesOf] = useState<string | null>(null);
  const t = useT();
  const trial = useTrial('sources');
  const nameOf = (libraryId: string) => (targets?.libraries ?? [library]).find((l) => l.libraryId === libraryId)?.name ?? t('library.kindList.otherLibrary');
  /* Der Speicher der Bibliothek des Textes, wenn man dort schreibt — sonst `null`. */
  const homeOf = (libraryId: string): LibraryStore | null => {
    const row = writable.find((l) => l.libraryId === libraryId);
    return row === undefined ? null : row.libraryId === library.libraryId ? store : (targets?.storeFor ?? (() => store))(row);
  };

  return (
    <section className="lib-box" data-source-box="">
      <h2 className="lib-box-h">{t('librarySource.box.title')}</h2>
      {texts.length === 0
        ? <p className="lib-box-sub">{t('librarySource.box.none')}</p>
        : (
          <ul className="src-texts">
            {texts.map(({ entry, manifest }) => {
              const lib = (entry as Entry).libraryId;
              const words = manifest.parts.reduce((n, p) => n + p.words, 0);
              const formulas = manifest.parts.reduce((n, p) => n + (p.formulas ?? 0), 0);
              return (
                <li key={entry.id}>
                  <a className="wk-btn" href={viewPath('library', lib, work.id, 'tekst')}>{t('librarySource.box.read')}</a>{' '}
                  <span>{t('librarySource.box.parts', { count: manifest.parts.length })}, {t('librarySource.preview.words', { count: words })}{formulas > 0 ? `, ${t('librarySource.preview.formulas', { count: formulas })}` : ''}</span>
                  <span className="lib-row-meta"> · {t(lib !== library.libraryId ? 'librarySource.box.inLibraryApart' : 'librarySource.box.inLibrary', { name: nameOf(lib) })}</span>
                  {pictures && homeOf(lib) !== null && <button type="button" className="wk-btn wk-btn-quiet" data-source-pictures={entry.id} onClick={() => setPicturesOf(entry.id)}>{t('sourceFigures.bring.button')}</button>}
                  {picturesOf === entry.id && homeOf(lib) !== null && (
                    <Modal title={t('sourceFigures.bring.title')} wide onClose={() => setPicturesOf(null)}>
                      <BringPictures book={{ title: workTitle(work.data), isbn: str(work.data, 'isbn') }} store={homeOf(lib)!} textId={entry.id} manifest={manifest} publicArea={writable.find((l) => l.libraryId === lib)?.areaPublic === true}
                        placeHref={(p) => viewPath('library', lib, work.id, 'tekst', blockAddress(p.part, p.index))} />
                    </Modal>
                  )}
                  {/* 2026-11-22 (0145) — wer hier schreibt, nimmt einen (riesigen) Text aus der Abschrift für AI; er bleibt in der Bibliothek. */}
                  {homeOf(lib) !== null && (
                    <label className="lib-row-meta src-ai" title={t('librarySource.box.aiSays')}>
                      <input type="checkbox" checked={manifest.ai !== false} data-source-ai={entry.id}
                        onChange={(e) => { const home = homeOf(lib)!; const on = e.currentTarget.checked; const { ai: _ai, ...rest } = entry.data as Record<string, unknown>; void home.save({ id: entry.id, kind: entry.kind, data: on ? rest : { ...rest, ai: false } }).catch(() => toast(t('common.failed'))); }} />
                      {' '}{t('librarySource.box.ai')}
                    </label>
                  )}
                  {/* 2026-12-31 — which copy it was taken from: the footnotes say it (`cite/copy.ts`). */}
                  {trial && homeOf(lib) !== null && (
                    <label className="lib-row-meta src-copy">
                      {t('cite.copyOf')}{' '}
                      <select value={manifest.edition.copy ?? ''} data-source-copy={entry.id} onChange={(e) => {
                        const { copy: _copy, ...rest } = isObject(entry.data.edition) ? entry.data.edition : {}, copy = e.currentTarget.value;
                        void homeOf(lib)!.save({ id: entry.id, kind: entry.kind, data: { ...entry.data, edition: copy === '' ? rest : { ...rest, copy } } }).catch(() => toast(t('common.failed')));
                      }}>
                        <option value="">{t('cite.copyUnsaid')}</option>
                        {COPY_KINDS.map((k) => <option key={k} value={k}>{t(`cite.copies.${k}`)}</option>)}
                      </select>
                    </label>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      {writable.length > 0 && <div className="wk-actions"><button type="button" className="wk-btn wk-btn-quiet" onClick={() => setOpen(true)}>{texts.length === 0 ? t('librarySource.box.add') : t('librarySource.box.change')}</button></div>}
      {open && (
        <Modal title={t('librarySource.box.modal')} wide onClose={() => setOpen(false)}>
          <SourceImport store={store} library={library} work={work} writable={writable} storeFor={targets?.storeFor ?? (() => store)} />
        </Modal>
      )}
    </section>
  );
}

/** Wohin der Text geht — und was das für die heisst, die lesen. */
function TextLibraryPick({ writable, target, workLibrary, onPick }: { writable: readonly OpenLibrary[]; target: OpenLibrary; workLibrary: OpenLibrary; onPick: (id: string) => void }) {
  const t = useT();
  return (
    <>
      {writable.length > 1 && (
        <label className="wk-field">
          <span>{t('librarySource.box.textLibrary')}</span>
          <select value={target.libraryId} onChange={(e) => onPick(e.target.value)}>
            {writable.map((l) => <option key={l.libraryId} value={l.libraryId}>{l.name}{l.areaPublic === true ? t('librarySource.box.publicMark') : ''}</option>)}
          </select>
        </label>
      )}
      {target.libraryId !== workLibrary.libraryId && <p className="wk-note">{t('librarySource.box.apart', { target: target.name, work: workLibrary.name })}</p>}
      {target.areaPublic === true && <p className="wk-note">{t('librarySource.box.publicNote', { name: target.name })}</p>}
    </>
  );
}

/** Ein öffentlicher Text: erst fragen (Urheberrecht). `false`: nicht speichern. */
const publicOk = async (target: OpenLibrary): Promise<boolean> => target.areaPublic !== true || ask({
  title: tApp('librarySource.box.publicAsk'),
  body: tApp('librarySource.box.publicBody', { name: target.name }),
  confirm: tApp('librarySource.box.publicConfirm')
});


/** Dane dzieła w dokumencie dla TEGO dzieła: jego klucz musi się zgadzać; pola zostają (zmienia się je na stronie dzieła). */
function metaOf(doc: unknown, work: Entry): { error?: string; warning?: string } {
  const one = Array.isArray(doc) ? doc.find(isObject) : doc;
  if (!isObject(one) || !isObject(one.work)) return {};
  const key = typeof one.work.key === 'string' ? one.work.key.replace(/^@/, '') : '';
  if (key !== '' && key.toLowerCase() !== (work.key ?? '').toLowerCase()) return { error: tApp('librarySource.box.otherWork', { key }) };
  return { warning: tApp('librarySource.box.workSkipped') };
}

function SourceImport({ store, library, work, writable, storeFor }: {
  store: LibraryStore;
  library: OpenLibrary;
  work: Entry;
  writable: readonly OpenLibrary[];
  storeFor: (row: OpenLibrary) => LibraryStore;
}) {
  /* Wo schon ein Text dieses Werks liegt, dorthin; sonst in die Bibliothek des Werks. */
  const existingHome = writable.find((l) => storeFor(l).ownTexts(work.id).length > 0);
  const [targetId, setTargetId] = useState((existingHome ?? writable.find((l) => l.libraryId === library.libraryId) ?? writable[0]!).libraryId);
  const target = writable.find((l) => l.libraryId === targetId) ?? writable[0]!;
  const targetStore = target.libraryId === library.libraryId ? store : storeFor(target);
  const manifestEntry: Entry | undefined = targetStore.ownTexts(work.id)[0];
  const manifest: TextManifest | undefined = manifestEntry === undefined ? undefined : readManifest(manifestEntry.data);
  const title = kindOf('work')!.title(work.data, store);
  const scheme = manifest?.scheme ?? workScheme(work.data);
  /* 2026-11-01 — KaTeX gleich beim Öffnen: bis jemand ein Dokument einfügt, ist es da, und die Vorschau setzt jeden Wzór. */
  const tex = useTexApi()?.checkTex;
  const t = useT();
  const pictures = usePictures();

  /*
   * 2026-12-10 — KORREKTUREN AM GESPEICHERTEN TEXT (`textEdit.ts`) brauchen dessen Teile: die das Dokument nennt, werden
   * geladen, sobald es eingefügt ist (die Vorschau sagt so lange „lade …"), auch Teile anderer Werke (`take` mit `work`).
   */
  const [loaded, setLoaded] = useState<ReadonlyMap<string, StoredPart>>(new Map());
  const loading = useRef(new Set<string>());
  const otherText = (ref: string): OtherText | undefined => {
    const clean = ref.trim().replace(/^@/, '');
    const other = store.get(clean) ?? store.byKey(clean);
    if (other === undefined || other.kind !== 'work') return undefined;
    const text = textsOfWork(finderOf(store), other.id)[0]?.entry as Entry | undefined;
    if (text === undefined) return undefined;
    const row = writable.find((l) => l.libraryId === text.libraryId);
    const home = row !== undefined ? (row.libraryId === library.libraryId ? store : storeFor(row)) : store.homeOf(text.id) ?? store;
    return { store: home, work: other, text, writable: row !== undefined };
  };
  const otherHome = (ref: string): TextHome | undefined => {
    const o = otherText(ref);
    if (o === undefined) return undefined;
    const m = readManifest(o.text.data);
    return { work: o.work, textId: o.text.id, manifest: m, part: (k) => loaded.get(`${ref}|${k}`), writable: o.writable };
  };
  const ensure = (doc: unknown): number => {
    const own = keysNeeded(doc, manifest).filter((k) => !loaded.has(k));
    const others = partsNeeded(doc, manifest).other.filter((x) => !loaded.has(`${x.work}|${x.key}`) && otherText(x.work) !== undefined);
    const missing = [...own, ...others.map((x) => `${x.work}|${x.key}`)];
    const fresh = missing.filter((k) => !loading.current.has(k));
    if (fresh.length > 0) {
      fresh.forEach((k) => loading.current.add(k));
      void (async () => {
        const got = new Map<string, StoredPart>(await loadParts(targetStore, manifest, own));
        for (const x of others) {
          const o = otherText(x.work)!;
          for (const [k, v] of await loadParts(o.store, readManifest(o.text.data), [x.key])) got.set(`${x.work}|${k}`, v);
        }
        setLoaded((was) => new Map([...was, ...got]));
      })().catch(() => toast(t('common.failed'))).finally(() => fresh.forEach((k) => loading.current.delete(k)));
    }
    return missing.length;
  };

  const preview = (raw: unknown): JsonPreview | { error: string } => {
    const doc = pictures === null ? raw : pictures.withPictureNames(raw).doc;
    const meta = metaOf(doc, work);
    if (meta.error !== undefined) return { error: meta.error };
    const waiting = ensure(doc);
    if (waiting > 0) return { error: t('librarySource.change.loadingParts', { count: waiting }) };
    const quotes = store.readable().filter((e) => e.kind === 'quote' && ids(e.data, 'work')[0] === work.id)
      .map((e) => ({ title: e.key ?? str(e.data, 'text').slice(0, 40), text: str(e.data, 'text'), locator: str(e.data, 'locator') }));
    const said = previewPortions(work, manifest, doc, tex, {
      part: (k) => loaded.get(k), other: otherHome, quotes,
      ...(pictures === null ? {} : { also: (plan) => pictures.pictureLines(raw, plan, manifestEntry === undefined ? [] : itemsOfText(targetStore.all(), manifestEntry.id), target.areaPublic === true, tex) })
    });
    if ('error' in said) return said;
    return { lines: said.lines, warnings: [...(meta.warning === undefined ? [] : [meta.warning]), ...said.warnings] };
  };

  const onImport = async (doc: unknown, stage: (what: string) => void): Promise<JsonPreview> => {
    if (!target.writes) throw new WorkspaceError(t('library.json.readOnly'));
    const meta = metaOf(doc, work);
    if (meta.error !== undefined) throw new WorkspaceError(meta.error);
    if (!(await publicOk(target))) return { lines: [t('librarySource.write.nothing')], warnings: [] };
    const said = await writePortions({ target: targetStore, work, doc: pictures === null ? doc : pictures.withPictureNames(doc).doc, stage, otherText, ...(library.writes ? { workStore: store } : {}), ...(tex === undefined ? {} : { tex }) });
    const more = pictures === null ? null : await pictures.picturesAfter(targetStore, work.id, doc, target.areaPublic === true, stage);
    return more === null ? said : { lines: [...said.lines, ...more.lines], warnings: [...said.warnings, ...more.warnings] };
  };

  /* 2026-12-10 — der Export ist das Dokument zum Korrigieren: mit dem Stand jedes Teils (`rev`) und des Textes (`base`). */
  const exportDoc = async (): Promise<unknown> => {
    if (manifest === undefined || manifestEntry === undefined) return SOURCE_EXAMPLES[scheme === 'time' ? 'pages' : scheme];
    const parts = await targetStore.heavyMany(manifest.parts.map((p) => p.id));
    const stored = parts.flatMap((p, i): StoredPart[] => {
      if (p === null) return [];
      const d = readPart(p.data);
      return [{ id: manifest.parts[i]!.id, key: manifest.parts[i]!.key, label: d.label, order: d.order, blocks: d.blocks }];
    });
    return exportForChanges(work, manifest, stored);
  };

  const remove = async () => {
    if (manifestEntry === undefined || manifest === undefined) return;
    /* 2026-12-31 — its pictures belong to it and go along (their files too): nobody could reach them any more. */
    const its = figuresOf(targetStore.all(), manifestEntry.id);
    const count = itemsOfText(targetStore.all(), manifestEntry.id).filter((x) => x.file !== undefined).length;
    if (!(await ask({
      title: t('librarySource.box.removeAsk'),
      body: `${t('librarySource.box.removeBody', { name: target.name, parts: t('librarySource.box.parts', { count: manifest.parts.length }) })}${count === 0 ? '' : ` ${t('librarySource.box.removePictures', { count })}`}`,
      confirm: t('librarySource.box.removeConfirm'),
      danger: true
    }))) return;
    await targetStore.removeMany([...manifest.parts.map((p) => p.id), ...its.map((e) => e.id), manifestEntry.id]);
  };

  return (
    <div className="src-import">
      <TextLibraryPick writable={writable} target={target} workLibrary={library} onPick={setTargetId} />
      <JsonPanel
        open
        summary={t('librarySource.box.summary', { title })}
        lead={<>{t('librarySource.box.lead')}</>}
        fileName={`${t('librarySource.box.fileName')}-${(work.key ?? work.id).replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.json`}
        exportDoc={exportDoc}
        description={() => sourceTextPrompt(work, title, scheme)}
        preview={preview}
        importLabel={t('librarySource.box.importText')}
        onImport={onImport}
        {...(pictures === null ? {} : { load: { accept: '.zip,application/zip', read: pictures.openTextPack } })}
      />
      {manifest !== undefined && (
        <section className="lib-danger">
          <button type="button" className="wk-btn lib-btn-danger" onClick={() => void remove().catch((e: unknown) => toast(e instanceof WorkspaceError ? e.message : t('common.failed')))}>{t('librarySource.box.removeFrom', { name: target.name })}</button>
        </section>
      )}
    </div>
  );
}

/* -- 2026-10-24: ein Werk mit seinem Text, in einem Import ------------------------------------------------------ */

/** „Dzieło z tekstem (JSON)" — in den Źródła einer Bibliothek, in der man schreibt. */
export function WorkWithTextButton({ store, library, targets }: { store: LibraryStore; library: OpenLibrary; targets?: SourceTargets }) {
  const [open, setOpen] = useState(false);
  const t = useT();
  const writable = (targets?.libraries ?? [library]).filter((l) => l.writes && libraryKindOf(l) === 'books');
  if (!library.writes) return null;
  return (
    <>
      <button type="button" className="wk-btn wk-btn-line" onClick={() => setOpen(true)}>{t('librarySource.box.withWorkButton')}</button>
      {open && (
        <Modal title={t('librarySource.box.withWorkModal')} wide onClose={() => setOpen(false)}>
          <WorkWithTextImport store={store} library={library} writable={writable.length === 0 ? [library] : writable} storeFor={targets?.storeFor ?? (() => store)} />
        </Modal>
      )}
    </>
  );
}

/**
 * EIN WERK UND SEIN TEXT AUS EINEM DOKUMENT: das Werk (und wen es nennt) in DIESE Bibliothek,
 * der Text in die gewählte. Danach öffnet sich das Werk — mit „Czytaj".
 */
function WorkWithTextImport({ store, library, writable, storeFor }: {
  store: LibraryStore;
  library: OpenLibrary;
  writable: readonly OpenLibrary[];
  storeFor: (row: OpenLibrary) => LibraryStore;
}) {
  const [targetId, setTargetId] = useState(library.libraryId);
  const target = writable.find((l) => l.libraryId === targetId) ?? writable[0]!;
  const targetStore = target.libraryId === library.libraryId ? store : storeFor(target);
  const manifestOf = (workId: string): TextManifest | undefined => {
    const one = targetStore.ownTexts(workId)[0];
    return one === undefined ? undefined : readManifest(one.data);
  };
  const tex = useTexApi()?.checkTex;
  const t = useT();
  const pictures = usePictures();
  const itemsAt = (workId: string) => { const one = targetStore.ownTexts(workId)[0]; return one === undefined ? [] : itemsOfText(targetStore.all(), one.id); };

  const preview = (raw: unknown): JsonPreview | { error: string } => {
    const doc = pictures === null ? raw : pictures.withPictureNames(raw).doc;
    const plan = planWorkWithText(doc, store, manifestOf, tex, pictures === null ? undefined : (changes) => {
      const workId = typeof changes.manifest?.work === 'string' ? changes.manifest.work : '';
      return pictures.pictureLines(raw, changes, itemsAt(workId), target.areaPublic === true, tex);
    });
    return 'error' in plan ? plan : { lines: [...plan.lines], warnings: [...plan.warnings] };
  };

  const onImport = async (raw: unknown, stage: (what: string) => void): Promise<JsonPreview> => {
    const plan = planWorkWithText(pictures === null ? raw : pictures.withPictureNames(raw).doc, store, manifestOf, tex);
    if ('error' in plan) throw new WorkspaceError(plan.error);
    if (plan.doc !== undefined && !(await publicOk(target))) return { lines: [t('librarySource.write.nothing')], warnings: [] };
    /* Erst das Werk und wen es nennt (wie der Import der Bibliothek), dann sein Text. */
    let work: Entry | undefined = store.own(plan.work.id);
    for (const [i, draft] of plan.library.drafts.entries()) {
      stage(t('librarySource.box.savingEntry', { n: i + 1, total: plan.library.drafts.length }));
      const saved = await store.save({ id: draft.id, kind: draft.kind, ...(draft.key === undefined ? {} : { key: draft.key }), data: draft.data });
      if (saved.id === plan.work.id) work = saved;
    }
    work ??= store.get(plan.work.id);
    if (work === undefined) throw new WorkspaceError(t('librarySource.box.workElsewhere'));
    const text = plan.doc === undefined ? { lines: [], warnings: [] } : await writePortions({ target: targetStore, work, doc: plan.doc, stage, workStore: store, ...(tex === undefined ? {} : { tex }) });
    const more = pictures === null || plan.doc === undefined ? { lines: [], warnings: [] } : await pictures.picturesAfter(targetStore, work.id, raw, target.areaPublic === true, stage);
    const opened = work.id;
    window.setTimeout(() => { window.location.hash = viewPath('library', library.libraryId, opened); }, 1200);
    return { lines: [...plan.lines.slice(0, 1), ...text.lines, ...more.lines, t('librarySource.box.opening')], warnings: [...plan.library.warnings, ...text.warnings, ...more.warnings] };
  };

  return (
    <div className="src-import">
      <TextLibraryPick writable={writable} target={target} workLibrary={library} onPick={setTargetId} />
      <JsonPanel
        open
        summary={t('librarySource.box.withWorkSummary')}
        lead={<>{t('librarySource.box.withWorkLead', { name: library.name })}</>}
        fileName={`${t('librarySource.box.withWorkFile')}.json`}
        exportDoc={() => WORK_WITH_TEXT_EXAMPLE}
        description={workWithTextPrompt}
        preview={preview}
        importLabel={t('librarySource.box.withWorkImport')}
        onImport={onImport}
        {...(pictures === null ? {} : { load: { accept: '.zip,application/zip', read: pictures.openTextPack } })}
      />
    </div>
  );
}
