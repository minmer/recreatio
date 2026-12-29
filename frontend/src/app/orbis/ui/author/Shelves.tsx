/**
 * ORBIS — THE SHELVES OF A WORLD (`WorldEntry.shelves`): which Lexicon or library stands behind the name its texts use (`lex:inertia`). Chosen
 * among the collections this person can read. Saved by `saveSetting.ts`.
 */

import { useEffect, useState } from 'react';

import { useT } from '../../../core/i18n';
import type { Me } from '../../../core/me';
import { libraryKindOf, loadLibraries, openLibraries } from '../../../library/library';
import { partOfCollection } from '../../../refs/parts';
import { NO_LIBRARY, type WorldEntry } from '../../content/content';
import type { Stack } from '../../store/openStack';
import { saveSetting, type Told } from './saveSetting';

type Shelf = WorldEntry['shelves'][number];
interface Choice { readonly id: string; readonly name: string; readonly part: string }
/** Offered where no layer of the world has a shelf of this part yet. */
const USUAL: readonly Shelf[] = [{ name: 'lex', part: 'lexicon', library: NO_LIBRARY }, { name: 'bib', part: 'bibliotheca', library: NO_LIBRARY }];

export function Shelves({ stack, me, writes, reload }: { readonly stack: Stack; readonly me: Me | null; readonly writes: boolean; readonly reload: () => void }) {
  const t = useT();
  const { shelves } = stack.top.world.data;
  const all = stack.layers.flatMap((l) => l.world.data.shelves);
  const rows = [...shelves, ...USUAL.filter((u) => !all.some((s) => s.part === u.part || s.name === u.name))];
  const beneath = stack.layers.slice(0, -1).flatMap((l) => l.world.data.shelves).map((s) => s.name).filter((n, i, list) => list.indexOf(n) === i && !shelves.some((s) => s.name === n));
  const waiting = shelves.some((s) => s.library === NO_LIBRARY);
  const [open, setOpen] = useState(waiting);
  const [choices, setChoices] = useState<readonly Choice[] | null>(null);
  const [busy, setBusy] = useState('');
  const [said, setSaid] = useState<Told | null>(null);

  useEffect(() => {
    if (!open || me === null) return undefined;
    let alive = true;
    void loadLibraries().then((list) => openLibraries(me.ring, list.libraries))
      .then((list) => { if (alive) setChoices(list.map((l) => ({ id: l.libraryId, name: l.name, part: partOfCollection(libraryKindOf(l)) })).sort((a, b) => a.name.localeCompare(b.name, t.lang))); },
        () => { if (alive) { setChoices([]); setSaid({ text: t('orbisAuthor.shelves.failed'), wrong: true }); } });
    return () => { alive = false; };
  }, [open, me, t]);

  const choose = async (shelf: Shelf, library: string) => {
    if (library === '' || library === shelf.library || me === null) return;
    setBusy(shelf.name);
    setSaid(null);
    setSaid(await saveSetting(stack, me.ring, { shelves: [{ ...shelf, library }] }, reload, t));
    setBusy('');
  };

  return (
    <details className="aut-more" open={open} onToggle={(e) => setOpen(e.currentTarget.open)} data-aut-shelves={waiting ? 'waiting' : ''}>
      <summary>{t('orbisAuthor.shelves.title')}</summary>
      <p>{t(waiting ? 'orbisAuthor.shelves.waiting' : 'orbisAuthor.shelves.says')}</p>
      <div className="wk-form">{rows.map((s) => {
        const fit = (choices ?? []).filter((c) => c.part === s.part);
        const chosen = s.library === NO_LIBRARY ? '' : s.library;
        const known = fit.find((c) => c.id.toLowerCase() === chosen.toLowerCase());
        return (
          <label key={s.name} className="wk-field">
            <span>{t(`refs.part.${s.part}`)} <small>{s.name}:</small></span>
            <select value={known?.id ?? chosen} disabled={!writes || busy !== '' || choices === null} onChange={(e) => void choose(s, e.target.value)} data-aut-shelf={s.name}>
              {chosen === '' && <option value="">{t('orbisAuthor.choose')}</option>}
              {chosen !== '' && known === undefined && <option value={chosen}>{t('orbisAuthor.shelves.unread')}</option>}
              {fit.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </label>
        );
      })}</div>
      {beneath.length > 0 && <p><small>{t('orbisAuthor.shelves.beneath', { names: beneath.join(', ') })}</small></p>}
      {said !== null && <p className={said.wrong ? 'wk-error' : 'wk-note'} role={said.wrong ? 'alert' : 'status'} data-aut-shelf-said="">{said.text}</p>}
    </details>
  );
}
