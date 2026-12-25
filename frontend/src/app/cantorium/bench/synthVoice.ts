/**
 * 2026-12-25 — SYNTHETIC SUNG TONES WITH KNOWN TRUTH, the ground of every Cantorium benchmark and check (documentation/CANTORIUM.md
 * "Benchmarks"). A source-filter voice: a band-limited sawtooth (PolyBLEP; −6 dB per octave = glottis plus lip radiation) through
 * five formant resonators per vowel, with the pitch curve built from the parts a singer has — center, drift, vibrato, fine
 * fluctuation, scoop, preparation, overshoot, sag — consonants as shaped noise or voiced murmur, breaths, a noise floor. Everything
 * it draws is returned as truth (the pitch per frame, the vowel onsets, the formants). Pure and seeded: the same call, the same audio.
 */

export type Vowel = 'a' | 'e' | 'i' | 'o' | 'u' | 'y';
type Consonant = 's' | 'sz' | 't' | 'k' | 'p' | 'm' | 'n' | 'l' | 'w';

/** Formant frequencies (Hz) and bandwidths, an average adult voice. */
export const FORMANTS: Readonly<Record<Vowel, readonly number[]>> = {
  a: [730, 1090, 2440, 3400, 4500],
  e: [530, 1840, 2480, 3400, 4500],
  i: [300, 2250, 3000, 3500, 4500],
  o: [570, 840, 2410, 3400, 4500],
  u: [320, 870, 2240, 3400, 4500],
  y: [420, 1550, 2450, 3400, 4500]
};
const BANDWIDTHS = [70, 90, 120, 150, 200];
const FORMANT_GAINS = [1, 0.7, 0.35, 0.2, 0.1];

interface SynthNote {
  readonly midi: number;
  /** Vowel onset (the musical onset), seconds. */
  readonly start: number;
  readonly end: number;
  readonly vowel?: Vowel;
  /** A consonant before the vowel; it starts `consonantMs` before `start`. */
  readonly consonant?: Consonant;
  readonly consonantMs?: number;
  /** A final consonant after `end` (s, t …) — cut-offs between voices. */
  readonly final?: Consonant;
  readonly finalMs?: number;
  /** Cents off the written pitch (the injected error). */
  readonly detune?: number;
  /** Level of this note against the voice, dB. */
  readonly gainDb?: number;
}

interface SynthOptions {
  readonly sr: number;
  readonly a4?: number;
  readonly levelDb?: number;
  readonly vibrato?: { readonly rate: number; readonly extent: number; readonly onset?: number } | null;
  /** Slow wandering (< 3 Hz): its range in cents. */
  readonly driftRange?: number;
  /** Fall over the last third of long notes, cents (negative = flat). */
  readonly sag?: number;
  /** Start from below: depth (negative cents) and duration. */
  readonly scoop?: { readonly depth: number; readonly ms: number } | null;
  /** Past the target after a change, cents and ms. */
  readonly overshoot?: { readonly depth: number; readonly ms: number } | null;
  /** The dip before a change, cents and ms. */
  readonly preparation?: { readonly depth: number; readonly ms: number } | null;
  /** RMS of the irregular fine fluctuation (> 10 Hz), cents. */
  readonly fine?: number;
  /** Breaths in gaps longer than this, seconds (0 = none). */
  readonly breathGap?: number;
  readonly breathDb?: number;
  /** The room's noise floor, dBFS (−∞ = none). */
  readonly noiseDb?: number;
  /** Multiply every formant (a different voice). */
  readonly formantScale?: number;
  readonly seed?: number;
  /** Hop of the truth track, seconds. */
  readonly hop?: number;
  /** Silence after the last note, seconds. */
  readonly tail?: number;
}

interface SynthTruth {
  readonly hop: number;
  /** Pitch in cents per frame (MIDI scale at a4), NaN where unvoiced. */
  readonly cents: Float32Array;
  /** Per note: the written cents plus detune (the center a perfect analysis finds). */
  readonly centers: readonly number[];
  readonly vowelOnsets: readonly number[];
  readonly preOnsets: readonly number[];
  readonly ends: readonly number[];
  readonly vibrato: { readonly rate: number; readonly extent: number } | null;
  readonly formants: Readonly<Record<string, readonly number[]>>;
  readonly breaths: readonly (readonly [number, number])[];
}

/** mulberry32 — a small seeded generator. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A Gaussian from a uniform generator. */
const gauss = (r: () => number): number => Math.sqrt(-2 * Math.log(Math.max(1e-12, r()))) * Math.cos(2 * Math.PI * r());

/** A two-pole resonator with unit gain at its center frequency. */
class Resonator {
  private y1 = 0;
  private y2 = 0;
  private a1 = 0;
  private a2 = 0;
  private g = 1;
  set(freq: number, bw: number, sr: number): void {
    const r = Math.exp((-Math.PI * bw) / sr);
    const theta = (2 * Math.PI * Math.min(freq, sr * 0.45)) / sr;
    this.a1 = 2 * r * Math.cos(theta);
    this.a2 = -r * r;
    /* gain at the center: |1 / (1 − a1 e^{-jθ} − a2 e^{-2jθ})| */
    const re = 1 - this.a1 * Math.cos(theta) - this.a2 * Math.cos(2 * theta);
    const im = this.a1 * Math.sin(theta) + this.a2 * Math.sin(2 * theta);
    this.g = Math.hypot(re, im);
  }
  run(x: number): number {
    const y = this.g * x + this.a1 * this.y1 + this.a2 * this.y2;
    this.y2 = this.y1;
    this.y1 = y;
    return y;
  }
}

/** A one-pole low-pass state (for noise shaping). */
const onePole = (hz: number, sr: number) => {
  const a = Math.exp((-2 * Math.PI * hz) / sr);
  let y = 0;
  return (x: number) => (y = (1 - a) * x + a * y);
};

const polyBlep = (t: number, dt: number): number => {
  if (t < dt) { const x = t / dt; return x + x - x * x - 1; }
  if (t > 1 - dt) { const x = (t - 1) / dt; return x * x + x + x + 1; }
  return 0;
};

const smooth = (x: number): number => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));

/**
 * Sing `notes` (sorted by start). Notes closer than 40 ms are sung legato (one voiced stream with a transition); longer gaps are
 * silence, a consonant, or a breath.
 */
export function synthVoice(notes: readonly SynthNote[], options: SynthOptions): { readonly audio: Float32Array; readonly truth: SynthTruth } {
  const sr = options.sr;
  const a4 = options.a4 ?? 440;
  const hop = options.hop ?? 0.005;
  const r = rng(options.seed ?? 1);
  const last = notes.reduce((m, n) => Math.max(m, n.end + (n.final === undefined ? 0 : (n.finalMs ?? 90) / 1000)), 0);
  const length = Math.ceil((last + (options.tail ?? 0.4)) * sr);
  const audio = new Float32Array(length);
  const cents = new Float64Array(length).fill(NaN);
  const amp = new Float64Array(length);
  const vowelAt = new Int8Array(length).fill(-1);
  const vowels: Vowel[] = ['a', 'e', 'i', 'o', 'u', 'y'];
  const vib = options.vibrato ?? null;
  const centers = notes.map((n) => n.midi * 100 + (n.detune ?? 0));

  /* Slow drift: two low sinusoids with random phases, scaled to the range. */
  const driftRange = options.driftRange ?? 0;
  const dp1 = r() * 2 * Math.PI, dp2 = r() * 2 * Math.PI, df1 = 0.35 + r() * 0.5, df2 = 0.9 + r() * 0.9;
  /* Fine fluctuation: low-passed noise around 12–20 Hz, scaled to its RMS. */
  const fineLp = onePole(18, sr);
  const fineLp2 = onePole(18, sr);
  const fineScale = (options.fine ?? 0) * 9.5;

  for (let i = 0; i < notes.length; i += 1) {
    const n = notes[i]!;
    const prev = i > 0 ? notes[i - 1]! : null;
    const next = i + 1 < notes.length ? notes[i + 1]! : null;
    const legatoIn = prev !== null && n.start - prev.end < 0.04 && n.consonant === undefined;
    const legatoOut = next !== null && next.start - n.end < 0.04 && next.consonant === undefined;
    const voicedConsonant = n.consonant === 'm' || n.consonant === 'n' || n.consonant === 'l' || n.consonant === 'w';
    const pre = n.consonant === undefined ? n.start : n.start - (n.consonantMs ?? 70) / 1000;
    const from = Math.max(0, Math.round((voicedConsonant ? pre : n.start) * sr));
    const to = Math.min(length, Math.round((legatoOut ? next!.start : n.end) * sr));
    const center = centers[i]!;
    const dur = n.end - n.start;
    const g = 10 ** ((n.gainDb ?? 0) / 20);
    const vi = vowels.indexOf(n.vowel ?? 'a');
    for (let s = from; s < to; s += 1) {
      const t = s / sr;
      const inNote = t - n.start;
      let c = center;
      /* Vibrato with a smooth fade-in after its onset. */
      if (vib !== null && dur > 0.25) {
        const onset = vib.onset ?? 0.15;
        const fade = smooth((inNote - onset) / 0.2);
        c += fade * vib.extent * Math.sin(2 * Math.PI * vib.rate * t);
      }
      if (driftRange > 0) c += (driftRange / 2) * (0.6 * Math.sin(2 * Math.PI * df1 * t + dp1) + 0.4 * Math.sin(2 * Math.PI * df2 * t + dp2));
      if (options.sag !== undefined && dur > 0.6) c += options.sag * smooth((inNote - dur * 0.66) / (dur * 0.34));
      /* Entry: from the previous note (glide with overshoot) or a scoop from below. */
      if (legatoIn) {
        const gl = (options.overshoot?.ms ?? 60) / 1000;
        const prevCenter = centers[i - 1]!;
        const dir = Math.sign(center - prevCenter);
        if (inNote < gl) c = prevCenter + (center - prevCenter) * smooth(inNote / gl) + (c - center);
        if (options.overshoot && inNote >= 0) {
          const o = inNote / ((options.overshoot.ms) / 1000);
          if (o < 2.5) c += dir * options.overshoot.depth * Math.sin(Math.PI * Math.min(1, o)) * Math.exp(-Math.max(0, o - 1) * 2.5);
        }
      } else if (options.scoop && inNote < options.scoop.ms / 1000) {
        c += options.scoop.depth * (1 - smooth(Math.max(0, inNote) / (options.scoop.ms / 1000)));
      }
      /* Preparation: a small dip against the direction of the next change. */
      if (legatoOut && options.preparation) {
        const left = next!.start - t;
        const pm = options.preparation.ms / 1000;
        if (left < pm && left >= 0) c -= Math.sign(centers[i + 1]! - center) * options.preparation.depth * Math.sin(Math.PI * (1 - left / pm));
      }
      if (fineScale > 0) c += fineScale * fineLp2(fineLp(gauss(r)));
      cents[s] = c;
      /* Amplitude: attack, release, the voiced consonant softer. */
      const att = smooth((t - (voicedConsonant ? pre : n.start)) / 0.03);
      const rel = legatoOut ? 1 : smooth((n.end - t) / 0.05);
      amp[s] = g * Math.min(att, rel) * (voicedConsonant && t < n.start ? 0.45 : 1);
      vowelAt[s] = voicedConsonant && t < n.start ? -2 : vi;
    }
  }

  /* The voiced stream: PolyBLEP saw through the vowel's formants (cross-faded by updating the resonators per block). */
  const res = [0, 1, 2, 3, 4].map(() => new Resonator());
  const scale = options.formantScale ?? 1;
  let phase = 0;
  let currentVowel = -99;
  const level = 10 ** ((options.levelDb ?? -12) / 20);
  const formantNow = new Float64Array(5);
  const formantTarget = new Float64Array(5);
  for (let s = 0; s < length; s += 1) {
    const c = cents[s]!;
    if (Number.isNaN(c)) { for (const one of res) one.run(0); continue; }
    const vi = vowelAt[s]!;
    if (vi !== currentVowel) {
      const f = vi === -2 ? [280, 1300, 2500, 3400, 4500] : FORMANTS[vowels[vi] ?? 'a'];
      for (let k = 0; k < 5; k += 1) formantTarget[k] = f[k]! * scale;
      if (currentVowel === -99) formantNow.set(formantTarget);
      currentVowel = vi;
    }
    if ((s & 31) === 0) {
      for (let k = 0; k < 5; k += 1) {
        formantNow[k] = formantNow[k]! + (formantTarget[k]! - formantNow[k]!) * 0.15;
        res[k]!.set(formantNow[k]!, BANDWIDTHS[k]!, sr);
      }
    }
    const hz = a4 * 2 ** ((c - 6900) / 1200);
    const dt = hz / sr;
    phase += dt;
    if (phase >= 1) phase -= 1;
    const saw = 2 * phase - 1 - polyBlep(phase, dt);
    let y = saw;
    /* Cascade: each resonator shapes the spectrum; a parallel mix keeps the higher formants audible. */
    let sum = 0;
    for (let k = 0; k < 5; k += 1) sum += res[k]!.run(y) * FORMANT_GAINS[k]!;
    y = sum * 0.25;
    audio[s] = y * amp[s]!;
  }
  /* The voice at `levelDb` RMS over its sustained part (amplitude ≥ 0.9). */
  let energy = 0, count = 0;
  for (let s = 0; s < length; s += 1) if (amp[s]! >= 0.9) { energy += audio[s]! * audio[s]!; count += 1; }
  const norm = count === 0 || energy === 0 ? 1 : level / Math.sqrt(energy / count);
  for (let s = 0; s < length; s += 1) audio[s] = audio[s]! * norm;

  /* Consonants: shaped noise (unvoiced) — s/sz hiss, t/k/p a burst and aspiration. */
  for (const n of notes) {
    const put = (c: Consonant, at: number, ms: number) => {
      if (c === 'm' || c === 'n' || c === 'l' || c === 'w') return;
      const from = Math.max(0, Math.round(at * sr));
      const len = Math.round((ms / 1000) * sr);
      const lpA = onePole(c === 's' ? 9000 : c === 'sz' ? 5000 : 6000, sr);
      const lpB = onePole(c === 's' ? 4500 : c === 'sz' ? 2200 : 1500, sr);
      const g = level * (c === 's' || c === 'sz' ? 0.35 : 0.5);
      for (let i = 0; i < len && from + i < length; i += 1) {
        const x = gauss(r);
        const band = lpA(x) - lpB(x);
        const env = c === 's' || c === 'sz' ? Math.sin((Math.PI * i) / len) : Math.exp((-i / len) * 4);
        audio[from + i] = audio[from + i]! + band * env * g;
      }
    };
    if (n.consonant !== undefined) put(n.consonant, n.start - (n.consonantMs ?? 70) / 1000, n.consonantMs ?? 70);
    if (n.final !== undefined) put(n.final, n.end, n.finalMs ?? 90);
  }

  /* Breaths in long gaps: band-passed noise, soft. */
  const breaths: [number, number][] = [];
  const gap = options.breathGap ?? 0;
  if (gap > 0) {
    for (let i = 1; i < notes.length; i += 1) {
      const a = notes[i - 1]!.end + 0.08, b = notes[i]!.start - (notes[i]!.consonantMs ?? 0) / 1000 - 0.08;
      if (b - a < gap) continue;
      const bFrom = Math.round(a * sr), bLen = Math.round(Math.min(0.5, b - a) * sr);
      const hp = onePole(500, sr), lp = onePole(2800, sr);
      const g = 10 ** ((options.breathDb ?? -38) / 20);
      for (let k = 0; k < bLen && bFrom + k < length; k += 1) {
        const x = gauss(r);
        audio[bFrom + k] = audio[bFrom + k]! + (lp(x) - hp(x)) * Math.sin((Math.PI * k) / bLen) * g * 3;
      }
      breaths.push([a, a + bLen / sr]);
    }
  }

  /* The room. */
  if (options.noiseDb !== undefined && Number.isFinite(options.noiseDb)) {
    const g = 10 ** (options.noiseDb / 20);
    const lp = onePole(3000, sr);
    for (let s = 0; s < length; s += 1) audio[s] = audio[s]! + lp(gauss(r)) * g * 2;
  }

  /* Truth per frame. */
  const frames = Math.floor(length / sr / hop) + 1;
  const track = new Float32Array(frames).fill(NaN);
  for (let f = 0; f < frames; f += 1) {
    const s = Math.round(f * hop * sr);
    if (s < length && !Number.isNaN(cents[s]!) && amp[s]! > 0.2) track[f] = cents[s]!;
  }
  const formants: Record<string, readonly number[]> = {};
  for (const v of vowels) formants[v] = FORMANTS[v].slice(0, 3).map((f) => f * scale);
  return {
    audio,
    truth: {
      hop, cents: track, centers,
      vowelOnsets: notes.map((n) => n.start),
      preOnsets: notes.map((n) => (n.consonant === undefined ? n.start : n.start - (n.consonantMs ?? 70) / 1000)),
      ends: notes.map((n) => n.end),
      vibrato: vib === null ? null : { rate: vib.rate, extent: vib.extent },
      formants, breaths
    }
  };
}

type DrumHit = 'kick' | 'snare' | 'hat';

/** Vocal percussion: kicks (a falling sine with a click), snares (noise and a tone), hats (short high noise). */
export function synthVP(hits: readonly { readonly at: number; readonly kind: DrumHit }[], sr: number, length: number, seed = 7): Float32Array {
  const r = rng(seed);
  const out = new Float32Array(Math.ceil(length * sr));
  for (const h of hits) {
    const from = Math.round(h.at * sr);
    const len = Math.round((h.kind === 'kick' ? 0.25 : h.kind === 'snare' ? 0.18 : 0.06) * sr);
    let ph = 0;
    const hp = onePole(h.kind === 'hat' ? 7000 : 1500, sr), lp = onePole(h.kind === 'hat' ? 16000 : 6000, sr);
    for (let i = 0; i < len && from + i < out.length; i += 1) {
      const t = i / sr;
      let y = 0;
      if (h.kind === 'kick') {
        const f = 50 + 80 * Math.exp(-t * 30);
        ph += f / sr;
        y = Math.sin(2 * Math.PI * ph) * Math.exp(-t * 14) * 0.6;
      } else if (h.kind === 'snare') {
        const x = gauss(r);
        ph += 190 / sr;
        y = (lp(x) - hp(x)) * Math.exp(-t * 22) * 0.35 + Math.sin(2 * Math.PI * ph) * Math.exp(-t * 30) * 0.2;
      } else {
        const x = gauss(r);
        y = (lp(x) - hp(x)) * Math.exp(-t * 70) * 0.25;
      }
      out[from + i] = out[from + i]! + y;
    }
  }
  return out;
}
