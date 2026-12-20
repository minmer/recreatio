/**
 * 2026-12-21 — HOW THE BENCH FEELS: a short pulse of the phone and a quiet click when something snaps — a wire connected, a part
 * laid into its place, a line of the goal met. Only where the device can, never when the learner switched it off (one toggle on
 * this device, `sc-feel`), and no click while the system asks for less motion. Nothing here is content.
 */

const KEY = 'sc-feel';

export type Feel = 'connect' | 'place' | 'goal' | 'damage';

let muted: boolean | null = null;
const hear = new Set<() => void>();

export function feelMuted(): boolean {
  if (muted === null) {
    try { muted = localStorage.getItem(KEY) === 'off'; } catch { muted = false; }
  }
  return muted;
}

export function setFeelMuted(off: boolean): void {
  muted = off;
  try { if (off) localStorage.setItem(KEY, 'off'); else localStorage.removeItem(KEY); } catch { /* only for now */ }
  for (const h of hear) h();
}

export function onFeel(h: () => void): () => void {
  hear.add(h);
  return () => { hear.delete(h); };
}

const reduced = (): boolean => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

let audio: AudioContext | null = null;

/** A click of 30 ms: higher for what was met, lower for what broke. */
function click(kind: Feel): void {
  try {
    const Ctx = (window as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext }).AudioContext
      ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (Ctx === undefined) return;
    audio ??= new Ctx();
    if (audio.state === 'suspended') void audio.resume();
    const now = audio.currentTime;
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.frequency.value = kind === 'goal' ? 880 : kind === 'damage' ? 180 : 520;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.05, now + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.03);
    osc.connect(gain).connect(audio.destination);
    osc.start(now);
    osc.stop(now + 0.035);
  } catch { /* no sound here */ }
}

/** Something snapped: a pulse (10 ms, a goal line 20 ms) and a click — if allowed. */
export function feel(kind: Feel): void {
  if (feelMuted()) return;
  try { if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') navigator.vibrate(kind === 'goal' ? 20 : kind === 'damage' ? [10, 40, 10] : 10); } catch { /* no vibration */ }
  if (!reduced()) click(kind);
}
