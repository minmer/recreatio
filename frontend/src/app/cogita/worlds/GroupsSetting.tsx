/**
 * 2026-12-26 — USTAWIENIA EINER BAZA, „GRUPPEN VON WELTEN" (documentation/COGITA-WORLDS.md, 4b): beitreten (eine Gruppe der lesbaren Welten
 * oder eine neue), austreten, umbenennen (in allen Welten, in denen dieser Mensch schreibt, zusammen), wer sonst dazugehört und wer den Namen
 * liest. Eine Welt, die dieser Mensch nicht lesen kann, kommt auch hier nicht vor. Geschrieben wird in `groupSave.ts`.
 */

import { useState } from 'react';

import { newId } from '../../core/ids';
import { useT } from '../../core/i18n';
import type { OpenLibrary } from '../../library/library';
import { storeOf, wholeStore } from '../../library/libraryStore';
import { CogitaLibrary, WORLDS_MAX } from '../store';
import { useBusy, useCtx } from '../ui';
import { releaseWorld } from '../worlds';
import { GROUP_WORD } from './groupPaths';
import { joinPatch, listPatch, renameGroup } from './groupSave';
import { groupsIn, withoutGroup, type FoundGroup } from './groups';
import { nearOf } from './near';
import { GROUPS_MAX } from './types';
import { useNears } from './useGroup';
import './groupMap.css';

/** Die Wahl „eine neue Gruppe". */
const FRESH = 'new';
const now = (): string => new Date().toISOString();

export function GroupsSetting({ libraries }: { readonly libraries: readonly OpenLibrary[] }) {
  const t = useT();
  const { lib, name, me, writes, href } = useCtx();
  const { nears, looked } = useNears(lib, name, me);
  const { busy, failed, run } = useBusy();
  const [pick, setPick] = useState(FRESH);
  const [title, setTitle] = useState('');
  const [renaming, setRenaming] = useState<{ readonly id: string; readonly name: string } | null>(null);
  const here = nears[0]!;
  /* Eine Ergänzung steht bei ihrem Zuhause: sie hat keine eigene Gruppe. */
  if (here.home !== undefined) return null;
  const settings = lib.settings();
  const own = settings.groups ?? [];
  const found = groupsIn(nears);
  const mine = own.map((g) => found.find((f) => f.id === g.id) ?? { id: g.id, name: g.name, members: [lib.libraryId] });
  const others = found.filter((g) => !own.some((o) => o.id === g.id));
  const chosen = others.find((g) => g.id === pick);
  const may = new Set(libraries.filter((l) => l.writes).map((l) => l.libraryId));
  const worldOf = new Map(nears.map((w) => [w.libraryId, w] as const));
  const list = listPatch(settings.worlds, here, own.map((g) => g.id), nears);
  const clean = (s: string): string => s.replace(/\s+/g, ' ').trim();

  const join = (): Promise<void> => run(async () => {
    const patch = joinPatch(settings, here, chosen === undefined ? { id: newId(), name: clean(title), at: now() } : { id: chosen.id, name: chosen.name, at: now() }, nears);
    if (patch === null) return;
    await lib.saveSettings(patch);
    setTitle(''); setPick(FRESH);
  });
  const rename = (g: FoundGroup, to: string): Promise<void> => run(async () => {
    const writable = g.members.filter((id) => id === lib.libraryId || may.has(id));
    const opened: string[] = [];
    try {
      await renameGroup(writable, { id: g.id, name: clean(to), at: now() }, async (id) => {
        if (id === lib.libraryId) return lib;
        const row = libraries.find((l) => l.libraryId === id);
        if (me === null || row === undefined) return null;
        if (wholeStore(id) === undefined) opened.push(id);
        const store = storeOf(me.ring, row);
        await store.sync();
        return new CogitaLibrary(store, true);
      });
    } finally {
      for (const id of opened) releaseWorld(id);
    }
    if (me !== null) await Promise.all(writable.filter((id) => id !== lib.libraryId).map((id) => nearOf({ me }, id, true).catch(() => null)));
    setRenaming(null);
  });

  return (
    <section className="cg-card" data-settings-groups={own.length}>
      <h3>{t('worldGroups.set.title')}</h3>
      <p className="cg-muted">{t('worldGroups.set.says')} {t(here.open ? 'worldGroups.set.whoAll' : 'worldGroups.set.who')}</p>

      {mine.map((g) => {
        const foreign = g.members.filter((id) => id !== lib.libraryId && !may.has(id)).length;
        return (
          <div key={g.id} className="gm-set" data-settings-group={g.id}>
            {renaming?.id === g.id ? (
              <label className="wk-field">
                <span>{t('worldGroups.set.name')}</span>
                <span className="cg-row">
                  <input value={renaming.name} maxLength={120} disabled={busy} onChange={(e) => setRenaming({ id: g.id, name: e.target.value })} data-settings-group-name="" />
                  <button type="button" className="wk-btn" disabled={busy || clean(renaming.name) === '' || clean(renaming.name) === g.name} onClick={() => void rename(g, renaming.name)} data-settings-group-save="">{t('common.save')}</button>
                  <button type="button" className="wk-link-btn" disabled={busy} onClick={() => setRenaming(null)}>{t('common.cancel')}</button>
                </span>
              </label>
            ) : (
              <h4>{g.name}</h4>
            )}
            {renaming?.id === g.id && foreign > 0 && <p className="cg-muted">{t('worldGroups.set.foreign', { count: foreign })}</p>}
            <ul className="gm-set-members" aria-label={t('worldGroups.set.members')}>
              {g.members.map((id) => {
                const w = worldOf.get(id);
                return (
                  <li key={id} className="cg-row" data-settings-member={id}>
                    <span>{w?.name ?? name}</span>
                    {id === lib.libraryId && <span className="cg-tag">{t('worldGroups.set.this')}</span>}
                    {w?.open === false && <span className="cg-tag">{t('worldGroups.set.closed')}</span>}
                  </li>
                );
              })}
            </ul>
            <div className="cg-row">
              <a className="wk-link" href={href(GROUP_WORD, g.id)}>{t('worldGroups.set.map')}</a>
              {writes && renaming?.id !== g.id && <button type="button" className="wk-link-btn" disabled={busy} onClick={() => setRenaming({ id: g.id, name: g.name })} data-settings-group-rename="">{t('worldGroups.set.rename')}</button>}
              {writes && <button type="button" className="wk-link-btn" disabled={busy} onClick={() => void run(() => lib.saveSettings({ groups: withoutGroup(own, g.id) }))} data-settings-group-leave="">{t('worldGroups.set.leave')}</button>}
            </div>
          </div>
        );
      })}

      {writes && list.added > 0 && (
        <p className="cg-row" data-settings-groups-list={list.added}>
          <span>{t('worldGroups.set.unlisted', { count: list.added })}</span>
          <button type="button" className="wk-btn is-small" disabled={busy} onClick={() => void run(() => lib.saveSettings({ worlds: list.worlds }))}>{t('worldGroups.set.enlist')}</button>
        </p>
      )}
      {list.left > 0 && <p className="wk-warn" data-settings-groups-full={list.left}>{t('worldGroups.set.noRoom', { count: list.left, max: WORLDS_MAX })}</p>}

      {writes && (own.length >= GROUPS_MAX ? <p className="cg-muted">{t('worldGroups.set.full', { max: GROUPS_MAX })}</p> : (
        <div className="gm-set" data-settings-group-join="">
          {others.length > 0 && (
            <label className="wk-field">
              <span>{t('worldGroups.set.join')}</span>
              <select value={chosen?.id ?? FRESH} disabled={busy} onChange={(e) => setPick(e.target.value)} data-settings-group-pick="">
                <option value={FRESH}>{t('worldGroups.set.fresh')}</option>
                {others.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
              </select>
            </label>
          )}
          {chosen === undefined && (
            <label className="wk-field">
              <span>{t('worldGroups.set.freshName')}</span>
              <input value={title} maxLength={120} disabled={busy} onChange={(e) => setTitle(e.target.value)} data-settings-group-new="" />
            </label>
          )}
          {chosen !== undefined && <p className="cg-muted">{t('worldGroups.set.with', { names: chosen.members.map((id) => worldOf.get(id)?.name ?? '').join(', ') })}</p>}
          <div className="cg-row">
            <button type="button" className="wk-btn" disabled={busy || !looked || (chosen === undefined && clean(title) === '')} onClick={() => void join()} data-settings-group-do="">{t('worldGroups.set.do')}</button>
          </div>
        </div>
      ))}
      {failed !== null && <p className="wk-error">{failed}</p>}
    </section>
  );
}
