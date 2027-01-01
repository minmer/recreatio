/**
 * VERSIONS — KEEPING MARKED WORDS AS A SMALL TEXT, and writing an own translation. As long as nothing is changed the small text points at the book
 * and copies nothing. What a person leaves out or writes differently is their own wording; its place still says which words stand in the book.
 * The app says what it has found; the person decides.
 */
import { useState } from 'react';

import { useT } from '../../core/i18n';
import { newId } from '../../core/ids';
import { WorkButton } from '../../ui/WorkButton';
import type { OpenLibrary } from '../library';
import type { EntryData } from '../libraryKinds';
import type { SaveInput } from '../libraryStore';
import { writtenOver } from './make';
import { langName } from './names';
import { tidy } from './revision';
import { WORDING_KIND, type Version } from './version';

export function LibraryChoice({ into, value, onChange }: { into: readonly OpenLibrary[]; value: string; onChange: (id: string) => void }) {
  const t = useT();
  if (into.length < 2) return null;
  return <label className="wk-field"><span>{t('versions.keep.into')}</span><select value={value} onChange={(e) => onChange(e.target.value)}>{into.map((l) => <option key={l.libraryId} value={l.libraryId}>{l.name}</option>)}</select></label>;
}

/** The entry that is made of marked words. */
export function smallText(v: Version, there: string, written: string, title: string, lang: string): SaveInput {
  const own = tidy(written), changed = writtenOver(there, own) !== 'same';
  const base: EntryData = { ...(title.trim() === '' ? {} : { title: title.trim() }), ...(lang === '' ? {} : { lang }) };
  if (!changed) return { id: newId(), kind: WORDING_KIND, data: { ...base, from: v.carrier } };
  const c = v.carrier, places = c?.in === 'source' ? [{ id: 'p1', work: c.work, locator: c.locator, role: 'printed', rev: c.rev, ...(c.part === undefined ? {} : { part: c.part }), ...(c.words === undefined ? {} : { words: c.words }) }] : v.places.map((p) => ({ ...p, rev: v.rev }));
  return { id: newId(), kind: WORDING_KIND, data: { ...base, text: own, ...(places.length === 0 ? {} : { places }) } };
}

export function KeepBox({ version, text, lang, into, home, onSave }: { version: Version; text: string; lang: string; into: readonly OpenLibrary[]; home: string; onSave: (libraryId: string, input: SaveInput) => Promise<void> }) {
  const t = useT();
  const [title, setTitle] = useState(''), [own, setOwn] = useState<string | null>(null), [where, setWhere] = useState(home), [failed, setFailed] = useState('');
  const written = own ?? text, how = own === null ? 'same' : writtenOver(text, own), empty = tidy(written) === '';
  if (into.length === 0) return <p className="wk-note">{t('versions.keep.nowhere')}</p>;
  return (
    <section className="lib-box" data-ver="keep">
      <h2 className="lib-box-h">{t('versions.keep.title')}</h2>
      <label className="wk-field"><span>{t('versions.keep.name')}</span><input type="text" maxLength={200} value={title} placeholder={t('versions.keep.nameHint')} onChange={(e) => setTitle(e.target.value)} /></label>
      {own === null ? <button type="button" className="wk-link-btn ver-left" onClick={() => setOwn(text)}>{t('versions.keep.change')}</button>
        : <label className="wk-field"><span>{t('versions.keep.words')}</span><textarea rows={Math.min(12, 2 + Math.ceil(own.length / 60))} lang={lang || undefined} value={own} onChange={(e) => setOwn(e.target.value)} /></label>}
      <p className="ver-fact" role="status">{t(`versions.keep.how.${how}`)}</p>
      <LibraryChoice into={into} value={where} onChange={setWhere} />
      <div className="wk-actions"><WorkButton label={t('versions.keep.save')} disabled={empty} onError={(e) => setFailed(e instanceof Error ? e.message : t('common.failed'))}
        run={async () => { setFailed(''); await onSave(where, smallText(version, text, written, title, lang)); }} /></div>
      {failed !== '' && <p className="wk-error" role="alert">{failed}</p>}
    </section>
  );
}

const INTO = ['pl', 'de', 'en', 'la', 'it', 'fr', 'es', 'uk'];
/** An own translation: always marked as such; with help of an AI or not; read by a person or not yet. */
export function TranslateBox({ version, text, lang, to, into, home, onSave, onClose }: { version: Version; text: string; lang: string; to: string; into: readonly OpenLibrary[]; home: string; onSave: (libraryId: string, input: SaveInput) => Promise<void>; onClose: () => void }) {
  const t = useT();
  const [words, setWords] = useState(''), [target, setTarget] = useState(to), [ai, setAi] = useState(false), [reader, setReader] = useState(''), [where, setWhere] = useState(home), [failed, setFailed] = useState('');
  return (
    <section className="lib-box" data-ver="translate">
      <h2 className="lib-box-h">{t('versions.translate.title')}</h2>
      <div className="ver-pair"><p lang={lang || undefined} className="ver-original">{text}</p>
        <label className="wk-field"><span>{t('versions.translate.words')}</span><textarea rows={Math.min(14, 3 + Math.ceil(text.length / 40))} lang={target || undefined} value={words} onChange={(e) => setWords(e.target.value)} /></label></div>
      <label className="wk-field"><span>{t('versions.translate.to')}</span><select value={target} onChange={(e) => setTarget(e.target.value)}>{[...new Set([to, ...INTO])].filter((l) => l !== lang).map((l) => <option key={l} value={l}>{langName(l)}</option>)}</select></label>
      <label className="pe-check"><input type="checkbox" checked={ai} onChange={(e) => setAi(e.target.checked)} /><span>{t('versions.translate.ai')}</span></label>
      <label className="wk-field"><span>{t('versions.translate.readBy')}</span><input type="text" maxLength={120} value={reader} placeholder={t('versions.translate.nobody')} onChange={(e) => setReader(e.target.value)} /></label>
      <LibraryChoice into={into} value={where} onChange={setWhere} />
      <div className="wk-actions">
        <WorkButton label={t('common.save')} disabled={tidy(words) === '' || target === ''} onError={(e) => setFailed(e instanceof Error ? e.message : t('common.failed'))}
          run={async () => { setFailed(''); await onSave(where, { id: newId(), kind: WORDING_KIND, data: { lang: target, text: tidy(words), translates: version.id, own: 'yes', ...(ai ? { ai: 'yes' } : {}), ...(reader.trim() === '' ? {} : { readBy: reader.trim() }), ...(version.of.length === 0 ? {} : { of: version.of }) } }); }} />
        <button type="button" className="wk-link-btn" onClick={onClose}>{t('common.cancel')}</button>
      </div>
      {failed !== '' && <p className="wk-error" role="alert">{failed}</p>}
    </section>
  );
}
