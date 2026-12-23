/**
 * 2026-12-23 (WORKSHEET; WORKBENCH.md §2) — THE WORKSHOP AFTER A LAB WORKSHEET („Pracownia", `LabAfter.tsx`) on the workbench: the
 * scene of the last lab task without its task (the kit's whole box, nothing locked, no goal, nothing graded), starting from what the
 * learner built. What is built here is kept apart from the worksheet's bench (`<scope>|free`, version 2; an old shot of version 1 is
 * read into the object once).
 */

import { useCallback, useEffect, useMemo, useRef } from 'react';

import { useT } from '../../../core/i18n';
import { benchMemory, benchName, benchOf, benchWho } from '../../benchSign';
import { useBenchStore, useKeptBenchState, useStoredBenchState } from '../../benchStore';
import { useCtx } from '../../ui';
import type { BenchStateV2 } from '../../../pages/motion/bench/benchTypes';
import { useBench } from '../../../pages/motion/bench/useBench';
import { Workbench } from '../../../pages/motion/bench/ui/Workbench';
import { benchKitsOfWorld } from '../../../pages/motion/bench/worldKits';
import { isTextDrawing, type SheetObject } from './benchSheet';
import { objectOf } from './sheetCheck';
import { makeObject } from './sheetObjects';
import './worksheetBench.css';

const FREE = 'free';

export function WorkshopBench({ text, scope, from }: { readonly text: string; readonly scope: string; readonly from: unknown }) {
  const t = useT();
  const { lib, who, seat } = useCtx();
  const learner = who?.accountId ?? seat ?? '';
  const store = useBenchStore(benchWho(learner));
  const raw = useMemo((): unknown => { try { return JSON.parse(text) as unknown; } catch { return null; } }, [text]);
  const name = benchName(text);
  const { sign } = benchOf(text);
  const place = `${scope}|${FREE}`;
  const spec = useMemo((): SheetObject | null => (raw === null ? null : { id: FREE, sort: isTextDrawing(raw) ? 'text' : 'scene', name: '', raw, sign, questions: [] }), [raw, sign]);

  const kitDocs = useMemo(() => lib.docs('kit').map((d) => ({ id: d.id, data: d.data as Record<string, unknown> })), [lib, lib.revision]); // eslint-disable-line react-hooks/exhaustive-deps
  const kits = useMemo(() => benchKitsOfWorld({
    docs: kitDocs, sorts: [spec?.sort ?? 'scene'], ...(spec?.sort === 'scene' ? { scenes: [objectOf(lib.withKits(spec.raw))?.world].filter((w) => w !== undefined) } : {}), lang: t.lang
  }), [kitDocs, spec, lib, t.lang]);
  const kitsAtStart = useRef(kits);
  const made = useMemo(() => (spec === null ? null : makeObject(spec, t('cogitaWorkspace.after.workshop'), kitsAtStart.current, (d) => lib.withKits(d))), [spec]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { try { made?.object.dispose?.(); } catch { /* gone */ } }, [made]);
  const objects = useMemo(() => (made === null ? [] : [made.object]), [made]);

  /* what was built in the workshop before; else what the learner built on the worksheet's bench */
  const read = useCallback((): BenchStateV2 | null => store.readState(place, name, sign, FREE) ?? (from === null || from === undefined ? null : { v: 2, sign, at: 0, objects: { [FREE]: from }, groups: [] }), [store, place, name, sign, from]);
  const stored = useStoredBenchState(store, read);
  const onState = useKeptBenchState(store, place, name, sign);
  const bench = useBench({ objects, kits, sign, state: stored, onState, memory: benchMemory(learner, place) });
  if (made === null) return null;
  return (
    <div className="wsb wsb-workshop" data-wsp-workshop-bench="">
      <div className="wsb-bench"><Workbench bench={bench} label={t('cogitaWorkspace.after.workshop')} /></div>
    </div>
  );
}
