/** ORBIS — ONE SIGN OF THE MAP beside its words, drawn by the map itself, so that both always look the same. */

import { useEffect, useRef } from 'react';

import type { TowerMark } from '../../run/chosen';
import { before, behind, greyFill, waiting } from '../map/choiceSigns';
import { tower, type MapColours } from '../map/draw';

export type Signed = 'part' | 'waits' | 'along' | 'grown' | 'grey';
const W = 44, H = 36;
export function ChoiceSign({ kind, colours }: { readonly kind: Signed; readonly colours: MapColours }) {
  const at = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const canvas = at.current, ctx = canvas?.getContext('2d') ?? null;
    if (canvas === null || ctx === null) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1), x = W / 2, y = H / 2;
    canvas.width = W * dpr; canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = kind === 'grey' ? greyFill(ctx, colours.dark, dpr, dpr) : colours.ground;
    ctx.fillRect(0, 0, W, H);
    if (kind === 'grey') return;
    const none: TowerMark = { part: false, waits: false, along: false, grown: false, lit: false }, one = [{ x, y: kind === 'along' ? y - 3 : y, mark: { ...none, [kind]: true } }];
    behind(ctx, one, 9, colours);
    if (kind === 'waits') waiting(ctx, one, 9, colours); else tower(ctx, x, one[0]!.y, 9, { level: kind === 'grown' ? 1 : 0, care: 0 }, colours);
    before(ctx, one, 9, colours);
  }, [kind, colours]);
  return <canvas ref={at} className="orb-choice-sign" aria-hidden="true" />;
}
