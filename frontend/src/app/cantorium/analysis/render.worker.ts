/**
 * 2026-12-25 — THE RENDER WORKER (documentation/CANTORIUM.md "Rendering tiers"; the messages in `protocol.ts`, the work in
 * `renderTake.ts`). The page runs two of them: one for the instant previews (tier A) and one for the final renders in the
 * background, so a long final render never holds back the next preview. A take is loaded once (its samples and its analysis); every
 * preview or final render after that sends only the edit list.
 *
 * Tier B (WORLD, `dsp/render/world/tierB.ts`) is imported the first time a final render runs. Tier C (PC-NSF-HiFiGAN) runs on the
 * page, in the models' own worker (`models/ortClient.ts`), which reads the device's model settings: every tier-C segment is posted to
 * the page as a `tierCall` and comes back as a `tierAnswer`; a failed or refused segment is rendered here with tier B. No DOM.
 */

/// <reference lib="webworker" />

import type { AsyncTierRenderer, TierRenderer } from '../dsp/render/render';
import type { RenderReply, RenderRequest } from './protocol';
import { editsWithin, finalOf, previewOf, type HeldRender } from './renderTake';

const scope = self as unknown as DedicatedWorkerGlobalScope;

const TAKES_KEPT = 3;
const takes = new Map<string, HeldRender>();

const post = (reply: RenderReply, transfer: Transferable[] = []): void => scope.postMessage(reply, transfer);

let tierB: TierRenderer | null = null;
async function loadTierB(): Promise<TierRenderer> {
  if (tierB === null) tierB = (await import('../dsp/render/world/tierB')).tierB;
  return tierB;
}

/* -- tier C through the page ---------------------------------------------------------------------------------------------------- */

let calls = 0;
const answers = new Map<number, { readonly resolve: (a: Float32Array) => void; readonly reject: (e: Error) => void }>();

function tierCThroughPage(b: TierRenderer, failed: { value: boolean }): AsyncTierRenderer {
  return async (segment, sr, hop, cents, target, formantSemitones, a4 = 440) => {
    const call = ++calls;
    try {
      const s = segment.slice(), c = cents.slice(), g = target.slice();
      return await new Promise<Float32Array>((resolve, reject) => {
        answers.set(call, { resolve, reject });
        post({ id: -1, tierCall: { call, segment: s, sr, hop, cents: c, target: g, formantSemitones, a4 } }, [s.buffer, c.buffer, g.buffer]);
      });
    } catch {
      failed.value = true;
      return b(segment, sr, hop, cents, target, formantSemitones, a4);
    }
  };
}

/* -- jobs ----------------------------------------------------------------------------------------------------------------------- */

async function handle(req: RenderRequest): Promise<void> {
  const { id } = req;
  switch (req.op) {
    case 'load':
      takes.delete(req.take);
      takes.set(req.take, { audio: req.audio, sr: req.sr, analysis: req.analysis });
      while (takes.size > TAKES_KEPT) takes.delete(takes.keys().next().value!);
      post({ id, done: true });
      return;
    case 'drop':
      takes.delete(req.take);
      post({ id, done: true });
      return;
    case 'tierAnswer': {
      const w = answers.get(req.call);
      answers.delete(req.call);
      if (w !== undefined) { if (req.audio !== undefined) w.resolve(req.audio); else w.reject(new Error(req.error ?? 'tier C')); }
      return;
    }
    case 'preview': {
      const take = takes.get(req.take);
      if (take === undefined) { post({ id, notLoaded: true, done: true }); return; }
      if (req.fresh === true) take.last = undefined;
      const p = previewOf(take, req.edits, req.targets);
      const transfer: ArrayBuffer[] = [p.delta.buffer as ArrayBuffer, ...(p.patches ?? []).map((x) => x.data.buffer as ArrayBuffer)];
      if (p.full !== null) transfer.push(p.full.buffer as ArrayBuffer);
      post({ id, preview: p, done: true }, transfer);
      return;
    }
    case 'part':
    case 'final': {
      const take = takes.get(req.take);
      if (take === undefined) { post({ id, notLoaded: true, done: true }); return; }
      const b = await loadTierB();
      const failed = { value: false };
      const edits = req.op === 'part' ? editsWithin(take, req.edits, req.from, req.to) : req.edits;
      const f = await finalOf(take, edits, { B: b, ...(req.tierC ? { C: tierCThroughPage(b, failed), cFailed: () => failed.value } : {}) }, req.targets);
      if (req.op === 'part') {
        const part = f.audio.slice(Math.max(0, Math.floor(req.from * take.sr)), Math.max(0, Math.ceil(req.to * take.sr)));
        post({ id, part, done: true }, [part.buffer]);
        return;
      }
      post({ id, final: f, done: true }, [f.audio.buffer as ArrayBuffer]);
      return;
    }
  }
}

/* Tier answers go straight through (a final render waits for them); every other job runs in order. */
let chain: Promise<void> = Promise.resolve();
scope.onmessage = (e: MessageEvent<RenderRequest>) => {
  const req = e.data;
  const fail = (err: unknown) => post({ id: req.id, error: err instanceof Error ? err.message : String(err), done: true });
  if (req.op === 'tierAnswer') { void handle(req).catch(fail); return; }
  chain = chain.then(() => handle(req)).catch(fail);
};
