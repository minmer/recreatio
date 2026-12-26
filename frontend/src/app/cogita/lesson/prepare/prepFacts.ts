/**
 * 2026-12-26 (documentation/COGITA-ORDER.md E) — the facts `ready.ts` judges, read from the base: what every step of the lesson shows, asks
 * and plays, and whether it is there. The steps are those of the desk (`../desk/deskModel.ts`), so nothing is said of a step no lesson plays.
 */

import { episodeScoped, type FlowContent } from '../../FlowPlayer';
import { slideText } from '../../slideText';
import type { CogitaLibrary } from '../../store';
import { mediaDocOf, readStepMedia, shownSlideOf } from '../../story/storyCore';
import type { DeskRow } from '../desk/deskModel';
import type { ReadyStep } from './ready';

const textOf = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');

export function readySteps(lib: CogitaLibrary, content: FlowContent, rows: readonly DeskRow[], skipped: readonly string[]): ReadyStep[] {
  const left = new Set(skipped);
  const scoped = new Map<string, FlowContent>();
  const at = (flow: string): FlowContent => { let c = scoped.get(flow); if (c === undefined) { c = episodeScoped(content, lib, flow); scoped.set(flow, c); } return c; };
  const filed = (ref: string | null | undefined): boolean => (ref ?? '') === '' || mediaDocOf(lib, ref)?.file !== undefined;
  return rows.flatMap((r): ReadyStep[] => {
    if (r.row !== 'step') return [];
    const node = at(r.flow).flow(r.flow)?.graph.nodes.find((n) => n.id === r.step);
    const base = { key: r.key, name: r.name, kind: r.kind, noted: r.noted, left: left.has(r.key) };
    if (node === undefined) return [{ ...base, entry: true, media: true, chars: 0 }];
    if (node.type === 'question') return [{ ...base, entry: at(r.flow).card(textOf(node.config.of) || textOf(node.config.card)) !== null, media: true, chars: 0 }];
    const ref = shownSlideOf(node);
    const entity = ref === null ? null : at(r.flow).entity(ref);
    const media = readStepMedia(node.config, ref === null ? null : lib.entity(ref)?.data ?? null);
    return [{
      ...base, entry: ref === null || entity !== null, media: filed(media.image) && filed(media.audio) && filed(media.video),
      chars: entity === null ? textOf(node.config.text).length : slideText(entity, lib)?.text.length ?? 0
    }];
  });
}
