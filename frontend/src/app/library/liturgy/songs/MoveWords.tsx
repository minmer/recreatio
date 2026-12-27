/**
 * 2026-12-27 — the words an older piece still holds itself go to Liturgia, never by themselves: choose where, see what will stand there, press the button.
 * It is the import of Liturgia (the same plan, the same checks, a receipt in its history); afterwards the piece points at the text and holds no words.
 */
import { useMemo, useState } from 'react';
import { useT } from '../../../core/i18n';
import { str } from '../../libraryKinds';
import { openedLibraryRow } from '../../library';
import type { Entry, LibraryStore } from '../../libraryStore';
import { LinesView } from '../LiturgyText';
import { planLiturgyImport, problemLine } from '../liturgyJson';
import { commitImport } from '../persistence';
import { liturgyStores, roomOfStore, storeById } from '../rooms';
import { resourceLines } from '../text';
import { fold } from '../../../shell/search';
import { firstLineOf } from '../../../scriptorium/songbook/songbook';
import type { TextResource } from '../schema';
import { songOf, wordsDocument } from './songModel';

export function MoveWords({ piece, store, pointed }: { piece: Entry; store: LibraryStore; pointed: boolean }) {
  const t = useT();
  const places = liturgyStores().filter((s) => openedLibraryRow(s.libraryId)?.writes === true);
  const [open, setOpen] = useState(false), [into, setInto] = useState(''), [edition, setEdition] = useState(''), [name, setName] = useState(''), [license, setLicense] = useState(''), [same, setSame] = useState(''), [busy, setBusy] = useState(false), [failed, setFailed] = useState<string | null>(null);
  const place = storeById(into) ?? places[0];
  const words = str(piece.data, 'lyrics'), title = str(piece.data, 'title').trim() || t('common.untitled');
  const made = useMemo(() => {
    if (!open || place === undefined) return null;
    const { own, room } = roomOfStore(place), editions = own.filter((e) => e.entity_type === 'text_edition');
    const first = fold(songOf(words).layout.find((u) => u.kind === undefined)?.text ?? '');
    /* The song may stand there: the same title or the same first line. */
    const known = own.flatMap((e) => (e.entity_type === 'text_resource' && e.resource_type === 'hymn' && (fold(e.title) === fold(title) || (first !== '' && fold(firstLineOf(e)) === first)) ? [e] : []));
    const chosen = editions.some((e) => e.id === edition) ? edition : edition === 'new' ? 'new' : editions[0]?.id ?? 'new';
    const lang = str(piece.data, 'language').trim(), tag = /^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*$/.test(lang) ? lang : editions.find((e) => e.id === chosen)?.language ?? t.lang;
    const version = known.find((k) => k.id === same);
    const { id, doc } = wordsDocument({ title, words, language: tag, edition: chosen === 'new' ? { title: name, license } : { id: chosen }, ...(version?.work_id === undefined ? {} : { work: version.work_id }) }, new Set(room.entities.map((e) => e.id)), t('songbook.move.provenance', { title }));
    const ready = chosen !== 'new' || (name.trim() !== '' && license.trim() !== '');
    const plan = ready ? planLiturgyImport(doc, room.entities, own) : null;
    const text = plan === null || 'error' in plan ? undefined : plan.create.find((e): e is TextResource => e.id === id && e.entity_type === 'text_resource');
    const problems = plan === null ? [] : 'error' in plan ? [plan.error] : plan.problems.map(problemLine);
    return { editions, known, chosen, id, doc, plan, problems, text, lines: plan === null || 'error' in plan ? [] : plan.lines };
  }, [open, place, place?.revision, words, title, edition, name, license, same, t, piece]);

  const run = async (work: () => Promise<void>) => { setBusy(true); setFailed(null); try { await work(); } catch (e) { setFailed(e instanceof Error ? e.message : t('common.failed')); } finally { setBusy(false); } };
  const point = async (ref: string) => {
    const now = store.own(piece.id) ?? piece;
    /* The words changed on another device meanwhile: nothing of them is thrown away. */
    if (str(now.data, 'lyrics') !== words) throw new Error(t('songbook.move.changed'));
    await store.save({ id: now.id, kind: now.kind, ...(now.key === undefined ? {} : { key: now.key }), data: { ...now.data, words: ref, lyrics: '' } });
  };
  const move = () => run(async () => {
    await commitImport(place!, made!.doc, openedLibraryRow(place!.libraryId)?.areaPublic === true);
    const text = place!.all().find((e) => e.data.id === made!.id);
    if (text === undefined) throw new Error(t('common.failed'));
    await point(text.id);
  });
  if (!open) return <div className="wk-note" data-move-words=""><p>{t('songbook.move.why')}</p><button type="button" className="wk-btn wk-btn-quiet" onClick={() => setOpen(true)}>{t('songbook.move.open')}</button></div>;
  if (place === undefined || made === null) return <p className="wk-note">{t('songbook.move.noPlace')}</p>;
  return (
    <section className="lit-preview" data-move-words="open">
      <h3>{t('songbook.move.open')}</h3>
      {pointed && <p className="wk-note">{t('songbook.move.pointed')}</p>}
      <div className="lit-controls">
        {places.length > 1 && <label className="wk-field"><span>{t('songbook.collection')}</span><select value={place.libraryId} disabled={busy} onChange={(e) => { setInto(e.target.value); setEdition(''); setSame(''); }}>{places.map((s) => <option key={s.libraryId} value={s.libraryId}>{roomOfStore(s).room.name}</option>)}</select></label>}
        <label className="wk-field"><span>{t('songbook.move.edition')}</span><select value={made.chosen} disabled={busy} data-move-edition="" onChange={(e) => setEdition(e.target.value)}>{made.editions.map((e) => <option key={e.id} value={e.id}>{e.title}</option>)}<option value="new">{t('songbook.move.newEdition')}</option></select></label>
        {made.chosen === 'new' && <>
          <label className="wk-field"><span>{t('songbook.move.editionName')}</span><input value={name} disabled={busy} data-move-name="" onChange={(e) => setName(e.target.value)} /></label>
          <label className="wk-field"><span>{t('songbook.move.license')}</span><input value={license} disabled={busy} data-move-license="" onChange={(e) => setLicense(e.target.value)} /></label>
        </>}
        {made.known.some((k) => k.work_id !== undefined) && <label className="wk-field"><span>{t('songbook.move.same')}</span><select value={same} disabled={busy} onChange={(e) => setSame(e.target.value)}><option value="">{t('songbook.move.another')}</option>{made.known.filter((k) => k.work_id !== undefined).map((k) => <option key={k.id} value={k.id}>{t('songbook.move.versionOf', { title: k.title })}</option>)}</select></label>}
      </div>
      {made.known.length > 0 && <div className="wk-note"><p>{t('songbook.move.known')}</p><ul>{made.known.map((k) => <li key={k.id}>{k.title} · {firstLineOf(k)} <button type="button" className="wk-link-btn" disabled={busy} onClick={() => void run(() => { const e = place.all().find((x) => x.data.id === k.id); return e === undefined ? Promise.resolve() : point(e.id); })}>{t('songbook.move.takeIt')}</button></li>)}</ul></div>}
      {made.plan === null && <p className="wk-note">{t('songbook.move.needsEdition')}</p>}
      {made.problems.length > 0 && <ul className="wk-error" role="alert">{made.problems.map((p, i) => <li key={i}>{p}</li>)}</ul>}
      {made.text !== undefined && <><p className="lit-meta">{t('songbook.move.preview')}</p><LinesView lines={resourceLines(made.text)} /></>}
      {made.lines.length > 0 && <ul className="lit-meta">{made.lines.map((l, i) => <li key={i}>{l}</li>)}</ul>}
      {failed !== null && <p className="wk-error" role="alert">{failed}</p>}
      <div className="wk-actions">
        <button type="button" className="wk-btn" data-move-go="" disabled={busy || made.text === undefined || made.problems.length > 0} onClick={() => void move()}>{t('songbook.move.go')}</button>
        <button type="button" className="wk-link-btn" disabled={busy} onClick={() => setOpen(false)}>{t('common.cancel')}</button>
      </div>
    </section>
  );
}
