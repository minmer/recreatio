/**
 * DER TISCH MIT ALLEN KAZANIA (2026-12-20) — was jede Ansicht des Reiters „Kazania" braucht, einmal gerechnet: die Kazania und
 * Strukturen dieses Skryptorium, der liturgische Tag jedes Datums, die gebrauchten Themen, und was davon schon öffentlich ist.
 */

import { useCallback, useEffect, useMemo, useState } from 'react';

import type { Me } from '../../core/me';
import { t } from '../../core/i18n';
import { WorkspaceError } from '../../core/session';
import { libraryKindOf, openedLibraryKind, type OpenLibrary } from '../../library/library';
import { tagsOf } from '../../library/libraryKinds';
import { useLibraries } from '../../library/LibraryPick';
import { loadedStores, storeOf, type LibraryStore, type SaveInput } from '../../library/libraryStore';
import { toast } from '../../ui/dialogs';
import { useLens, type ScriptoriumLens } from '../lens';
import type { WorkModel } from '../work/workModel';
import { litDayOf } from './litDayOf';
import { publicationsIn, publishStates, type NameOf, type Publication, type PublishState } from './publish';
import { sermonsIn, structuresOf, type DayOf, type Sermon } from './sermonModel';
import { isBlock } from './blocks';
import { stationsIn, type Station } from './stations';
import type { LibEntry } from '../../library/libraryKinds';

export interface SermonDesk {
  readonly me: Me;
  readonly store: LibraryStore;
  readonly library: OpenLibrary;
  readonly sermons: readonly Sermon[];
  readonly byId: ReadonlyMap<string, Sermon>;
  readonly structures: readonly WorkModel[];
  readonly dayOf: DayOf;
  /** Die Themen, die schon gebraucht sind — die häufigsten zuerst. */
  readonly topics: readonly string[];
  readonly places: readonly string[];
  readonly lens: ScriptoriumLens | null;
  readonly nameOf: NameOf;
  /** Skryptoria anderer Bereiche, in denen dieses Konto schreibt (die öffentlichen zuerst, 2026-12-25); `null`: wird geladen. */
  readonly targets: readonly OpenLibrary[] | null;
  readonly target: OpenLibrary | null;
  readonly targetStore: LibraryStore | null;
  readonly setTarget: (libraryId: string) => void;
  readonly publications: ReadonlyMap<string, Publication>;
  /** `null`: noch nicht bekannt (die Bazy wiedzy laden). */
  readonly states: ReadonlyMap<string, PublishState> | null;
  /** Alles in einem Zapis; ein Fehler wird gesagt. */
  readonly save: (inputs: readonly SaveInput[], done?: string) => Promise<boolean>;
  /** 2026-12-23 — the places of service (the earliest first), the building blocks, and every text of the archive (sermons, articles,
   * devotions, booklet days, chapters — without blocks). */
  readonly stations: readonly Station[];
  readonly blocks: readonly LibEntry[];
  readonly texts: readonly LibEntry[];
}

const TARGET = 'recreatio.sermons.target.';
const keep = (key: string, value: string): void => { try { window.localStorage.setItem(key, value); } catch { /* ohne Speicher: nur für jetzt */ } };
/** 2026-12-25 — „Gotowe" for a group or everyone chooses where the edition goes before the publish view opens. */
export const keepTarget = (libraryId: string, targetId: string): void => keep(TARGET + libraryId, targetId);
const kept = (key: string): string => { try { return window.localStorage.getItem(key) ?? ''; } catch { return ''; } };

const common = (words: readonly string[]): string[] => {
  const seen = new Map<string, { word: string; n: number }>();
  for (const word of words) { const was = seen.get(word.toLowerCase()); seen.set(word.toLowerCase(), { word: was?.word ?? word, n: (was?.n ?? 0) + 1 }); }
  return [...seen.values()].sort((a, b) => b.n - a.n || a.word.localeCompare(b.word)).map((x) => x.word);
};

export function useSermonDesk(me: Me, store: LibraryStore, library: OpenLibrary): SermonDesk {
  const revision = store.revision;
  const lens = useLens(me, store);
  const libraries = useLibraries();
  const [, setTick] = useState(0);

  /* Die eigene Liturgia (eigene Feiern) — ihre Speicher gleicht das Skryptorium schon ab. */
  const liturgy = loadedStores().filter((s) => openedLibraryKind(s.libraryId) === 'liturgy');
  const liturgySig = liturgy.map((s) => `${s.libraryId}:${s.revision}`).join('|');
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const feasts = useMemo(() => liturgy.flatMap((s) => [...s.all()]), [liturgySig]);
  const dayOf = useCallback<DayOf>((date) => litDayOf(date, feasts), [feasts]);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const sermons = useMemo(() => sermonsIn(store, dayOf), [store, revision, dayOf]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const structures = useMemo(() => structuresOf(store), [store, revision]);
  const byId = useMemo(() => new Map(sermons.map((s) => [s.id, s])), [sermons]);
  const topics = useMemo(() => common([...sermons.flatMap((s) => tagsOf(s.text.data, 'topics')), ...structures.flatMap((m) => tagsOf(m.project.data, 'topics'))]), [sermons, structures]);
  const places = useMemo(() => common(sermons.map((s) => s.where).filter((w) => w !== '')), [sermons]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const stations = useMemo(() => stationsIn(store), [store, revision]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const texts = useMemo(() => store.all().filter((e) => e.kind === 'text' && !isBlock(e)), [store, revision]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const blocks = useMemo(() => store.all().filter((e) => isBlock(e)), [store, revision]);

  const targets = useMemo(() => (libraries === undefined ? null : (libraries ?? []).filter((l) => libraryKindOf(l) === 'writing' && l.writes && l.libraryId !== library.libraryId)
    /* 2026-12-25 — decision 9: an edition can go into any area I write in; the public ones first. */
    .sort((a, b) => Number(b.areaPublic === true) - Number(a.areaPublic === true))), [libraries, library.libraryId]);
  const targetStores = useMemo(() => (targets ?? []).map((l) => storeOf(me.ring, l)), [targets, me.ring]);
  useEffect(() => {
    const offs = targetStores.map((s) => s.subscribe(() => setTick((n) => n + 1)));
    for (const s of targetStores) void s.sync().then(() => setTick((n) => n + 1), () => undefined);
    return () => offs.forEach((off) => off());
  }, [targetStores]);

  /* Wohin: was man zuletzt wählte; sonst dort, wo schon etwas aus diesem Skryptorium liegt; sonst der einzige. */
  const [chosen, setChosen] = useState(() => kept(TARGET + library.libraryId));
  const setTarget = useCallback((id: string) => { keep(TARGET + library.libraryId, id); setChosen(id); }, [library.libraryId]);
  const target = targets?.find((l) => l.libraryId === chosen)
    ?? targets?.find((_l, i) => targetStores[i]!.all().some((e) => e.kind === 'publication' && typeof e.data.source === 'string' && store.own(e.data.source) !== undefined))
    ?? (targets?.length === 1 ? targets[0]! : null);
  const targetStore = target === null || target === undefined ? null : storeOf(me.ring, target);
  const targetRevision = targetStore?.revision ?? 0;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const publications = useMemo(() => publicationsIn(targetStore === null ? [] : [targetStore]), [targetStore, targetRevision]);

  const nameOf = useCallback<NameOf>((id) => { const e = lens?.entity(id); return e === undefined || lens === null ? null : lens.label(e); }, [lens]);
  const ready = lens !== null && (targetStore === null || targetStore.loaded);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const states = useMemo(() => (ready ? publishStates(store, publications, dayOf, nameOf) : null), [ready, store, revision, publications, dayOf, nameOf]);

  const save = useCallback(async (inputs: readonly SaveInput[], done?: string): Promise<boolean> => {
    if (inputs.length === 0) return true;
    try {
      await store.saveAll(inputs);
      if (done !== undefined) toast(done, { kind: 'ok' });
      return true;
    } catch (e) {
      toast(e instanceof WorkspaceError ? e.message : t('sermons.saveFailed'), { kind: 'error' });
      return false;
    }
  }, [store]);

  return { me, store, library, sermons, byId, structures, dayOf, topics, places, lens, nameOf, targets, target: target ?? null, targetStore, setTarget, publications, states, save, stations, blocks, texts };
}
