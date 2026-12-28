/** 2026-12-26 — the media store of the harness: every file is a tone made here (a WAV of 12 s), nothing goes over the network. */
export * from '../../src/app/cogita/media/mediaStore';

const RATE = 8000;
const SECONDS = 12;
let url: string | null = null;
function tone(): string {
  if (url !== null) return url;
  const n = RATE * SECONDS;
  const v = new DataView(new ArrayBuffer(44 + n));
  const text = (at: number, s: string) => { for (let i = 0; i < s.length; i += 1) v.setUint8(at + i, s.charCodeAt(i)); };
  text(0, 'RIFF'); v.setUint32(4, 36 + n, true); text(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, RATE, true); v.setUint32(28, RATE, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true); text(36, 'data'); v.setUint32(40, n, true);
  for (let i = 0; i < n; i += 1) v.setUint8(44 + i, 128 + Math.round(4 * Math.sin((2 * Math.PI * 220 * i) / RATE)));
  url = URL.createObjectURL(new Blob([v], { type: 'audio/wav' }));
  return url;
}

/** The address ends with `#<name of the file>`: the check sees which one an element holds; `window.__opened` lists what was asked for. */
export const mediaSource = async (_lib?: unknown, media?: { readonly name?: string }): Promise<{ url: string; release(): void }> => {
  const name = media?.name ?? '';
  ((window as unknown as { __opened?: string[] }).__opened ??= []).push(name);
  return { url: `${tone()}#${name}`, release: () => undefined };
};
