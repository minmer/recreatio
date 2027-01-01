/** Moving a row of a list: it stays where it is until it is let go; a line shows where it will stand (no movement of the others). Songbooks and arrangements. */
import { useRef, useState, type PointerEvent } from 'react';

export function useDrag(move: (from: number, to: number) => void) {
  const list = useRef<HTMLOListElement | null>(null);
  const [state, setState] = useState<{ from: number; to: number } | null>(null);
  const now = useRef(state);
  now.current = state;
  const target = (y: number, from: number): number => {
    const rows = [...(list.current?.children ?? [])].map((el) => el.getBoundingClientRect());
    const over = rows.findIndex((r) => y < r.top + r.height / 2), slot = over < 0 ? rows.length : over;
    return slot > from ? slot - 1 : slot;
  };
  const grip = (at: number) => ({
    onPointerDown: (e: PointerEvent<HTMLButtonElement>) => { if (e.button !== 0) return; e.currentTarget.setPointerCapture(e.pointerId); setState({ from: at, to: at }); },
    onPointerMove: (e: PointerEvent<HTMLButtonElement>) => {
      const s = now.current;
      if (s === null) return;
      if (e.clientY < 80) window.scrollBy(0, -14); else if (e.clientY > window.innerHeight - 80) window.scrollBy(0, 14);
      const to = target(e.clientY, s.from);
      if (to !== s.to) setState({ from: s.from, to });
    },
    onPointerUp: () => { const s = now.current; setState(null); if (s !== null && s.from !== s.to) move(s.from, s.to); },
    onPointerCancel: () => setState(null)
  });
  return { list, from: state?.from ?? null, to: state?.to ?? null, grip };
}
