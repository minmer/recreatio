/**
 * ON WHAT RIGHT DO THESE PICTURES STAND HERE? Asked where somebody brings pictures into a public collection that keeps rights: without an answer nothing
 * goes up, and the answer becomes a record beside each picture. In every other public collection it stays at no.
 */

import { useEffect, useState } from 'react';

import { useT } from '../../core/i18n';
import type { LibraryStore } from '../libraryStore';
import { guarded, rightFor, type PictureRight } from './pictures';
import type { Choice } from './run';

const STATES = ['free', 'own', 'licence', 'permission'] as const;

export function PictureRightBox({ store, disabled, onRight }: { readonly store: LibraryStore; readonly disabled: boolean; readonly onRight: (right: PictureRight | null) => void }) {
  const t = useT();
  const [keeps, setKeeps] = useState<boolean | null>(null);
  const [state, setState] = useState<(typeof STATES)[number] | ''>('');
  const [why, setWhy] = useState('');
  useEffect(() => { let alive = true; void guarded(store.libraryId).then((yes) => { if (alive) setKeeps(yes); }); return () => { alive = false; }; }, [store]);
  const tell = (s: typeof state, words: string) => {
    setState(s); setWhy(words);
    /* A record without a reason would say no more than nobody asked. */
    const choice: Choice | null = s === '' || words.trim() === '' ? null : { state: s, why: words.trim(), by: 'hand', ...(s === 'licence' ? { licence: words.trim() } : {}), ...(s === 'permission' || s === 'own' ? { uses: ['read', 'live', 'print', 'class', 'public'] } : {}) };
    onRight(choice === null ? null : rightFor(store, choice));
  };
  if (keeps === null) return null;
  if (!keeps) return <p className="wk-note" data-bring="public">{t('libraryData.store.picturesPublic')}</p>;
  return (
    <fieldset className="rt-uses" disabled={disabled} data-picture-right={state}>
      <legend>{t('rights.pictures.ask')}</legend>
      <p className="fig-note">{t('rights.pictures.askSays')}</p>
      <label className="wk-field"><span>{t('rights.pictures.which')}</span>
        <select value={state} onChange={(e) => tell(e.target.value as typeof state, why)}>
          <option value="">{t('rights.pictures.none')}</option>
          {STATES.map((s) => <option key={s} value={s}>{t(`rights.states.${s}.name`)}</option>)}
        </select></label>
      <label className="wk-field"><span>{t('rights.pictures.why')}</span><input value={why} maxLength={300} placeholder={t('rights.pictures.example')} onChange={(e) => tell(state, e.target.value)} /></label>
    </fieldset>
  );
}
