/**
 * THE SETTINGS OF THE GALLERY OF SERMONS (2026-12-28; `sermonShowcase.tsx`) — chosen, not typed: the sermons and what they can be filtered by come
 * from the Scriptorium itself, with their numbers. What an import wrote as a word (a title, a kind by its name) stays as it is and is shown.
 */

import { useMemo } from 'react';

import { useT } from '../../core/i18n';
import { PickLibrary } from '../../library/LibraryPick';
import { dateWords } from '../../scriptorium/sermon';
import { choicesFor, NO_FILTER } from '../../scriptorium/sermons/room';
import { useRoom } from '../../scriptorium/sermons/roomOpen';
import { leadOf, shownIn } from '../../scriptorium/sermons/showcase/showcaseModel';
import { COUNT, COUNT_MAX, GROUP_WORD, groupOf, SHOW_GROUPS, type ShowGroup } from '../../scriptorium/sermons/showcase/showcaseSettings';
import { Loading } from '../../ui/Loading';
import { text, type EditorProps } from '../part';

const FILTERS = ['series', 'kind', 'audience', 'topic', 'lang', 'strand'] as const;

export function SermonShowcaseEditor({ raw, onSet, busy }: EditorProps) {
  const t = useT();
  const library = text(raw, 'scriptorium');
  const preset = { kind: text(raw, 'kind'), audience: text(raw, 'audience'), topic: text(raw, 'topic'), series: text(raw, 'series'), lang: text(raw, 'lang'), strand: text(raw, 'strand') };
  const { room, state } = useRoom(library, preset, true);
  const all = room?.whole;
  const choices = useMemo(() => (all === undefined ? null : Object.fromEntries(FILTERS.map((key) => [key, choicesFor(all.sermons, NO_FILTER, key, all.structures)]))), [all]);
  const fits = room === null ? 0 : shownIn(room.kept.sermons, preset.kind).length;
  const said = text(raw, 'sermon');
  /* a title or a key from an import is shown as the sermon it means */
  const large = said === '' || room === null ? undefined : leadOf([], room.whole.sermons, said, '', room.sourceOf) ?? undefined;
  const filtered = FILTERS.some((key) => preset[key] !== '');

  return (
    <>
      <label className="wk-field">
        <span>{t('sermonShowcase.edit.title')}</span>
        <input value={raw.title ?? ''} disabled={busy} placeholder={t('sermonShowcase.edit.titleHint')} onChange={(e) => onSet({ title: e.target.value })} />
      </label>
      <div className="wk-field">
        <span>{t('sermonShowcase.edit.scriptorium')}</span>
        <PickLibrary kind="writing" value={library} busy={busy} onPick={(id) => onSet({ scriptorium: id })} />
      </div>
      {library !== '' && state === 'loading' && <Loading lines={2} />}
      {library !== '' && state !== 'loading' && room === null && <p className="wk-warn">{t('sermonShowcase.closed')}</p>}

      <label className="wk-field">
        <span>{t('sermonShowcase.edit.sermon')}</span>
        <select value={large?.id ?? said} disabled={busy || room === null} onChange={(e) => onSet({ sermon: e.target.value })} data-show-edit="sermon">
          <option value="">{t('sermonShowcase.edit.newest')}</option>
          {all?.sermons.map((s) => <option key={s.id} value={s.id}>{[s.title || t('common.untitled'), s.date === '' ? '' : dateWords(s.date, t.lang)].filter(Boolean).join(' · ')}</option>)}
          {said !== '' && large === undefined && <option value={said}>{said}</option>}
        </select>
      </label>
      <label className="wk-field">
        <span>{t('sermonShowcase.edit.group')}</span>
        <select value={groupOf(text(raw, 'group'))} disabled={busy} onChange={(e) => onSet({ group: GROUP_WORD[e.target.value as ShowGroup] })} data-show-edit="group">
          {SHOW_GROUPS.map((g) => <option key={g} value={g}>{t(`sermonShowcase.edit.groups.${g}`)}</option>)}
        </select>
      </label>
      <label className="wk-field">
        <span>{t('sermonShowcase.edit.count')}</span>
        <input type="number" min={0} max={COUNT_MAX} value={raw.count ?? ''} disabled={busy} placeholder={String(COUNT)} onChange={(e) => onSet({ count: e.target.value })} />
      </label>

      <details open={filtered || undefined}>
        <summary>{t('sermonShowcase.edit.only')}</summary>
        {FILTERS.map((key) => {
          const list = choices?.[key] ?? [];
          const value = preset[key];
          if (list.length === 0 && value === '') return null;
          const known = list.find((c) => c.value === value) ?? list.find((c) => c.label.trim().toLowerCase() === value.toLowerCase() || c.value.toLowerCase() === value.toLowerCase());
          return (
            <label key={key} className="wk-field">
              <span>{t(`sermonShowcase.edit.${key}`)}</span>
              <select value={known?.value ?? value} disabled={busy} onChange={(e) => onSet({ [key]: e.target.value })} data-show-edit={key}>
                <option value="">{t('sermonShowcase.edit.any')}</option>
                {list.map((c) => <option key={c.value} value={c.value}>{c.label || t('common.untitled')} ({c.count})</option>)}
                {value !== '' && known === undefined && <option value={value}>{value}</option>}
              </select>
            </label>
          );
        })}
      </details>
      {room !== null && <p className="wk-note" role="status">{fits === 0 ? t('sermonShowcase.edit.none') : t('sermonShowcase.edit.found', { count: fits })}</p>}
    </>
  );
}
