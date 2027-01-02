/* i18n-ignore-file — a test harness. */
/** The page of `app-sermon-speed-check.mjs`: the player of a sermon with two deliveries whose recordings are fetched late, and one at an address. */
import { createRoot } from 'react-dom/client';
import { useState } from 'react';
import '../../src/app/app.css';
import { setAppLang } from '../../src/app/core/i18n';
import { SermonPlayer, usePlayer, type OpenFile } from '../../src/app/scriptorium/sermons/SermonPlayer';

setAppLang('en' as never, false);
/** Twenty seconds of a low tone. */
function wav(): string {
  const rate = 8000; const n = rate * 20; const v = new DataView(new ArrayBuffer(44 + n));
  const put = (at: number, s: string) => { for (let i = 0; i < s.length; i += 1) v.setUint8(at + i, s.charCodeAt(i)); };
  put(0, 'RIFF'); v.setUint32(4, 36 + n, true); put(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, rate, true); v.setUint32(28, rate, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true); put(36, 'data'); v.setUint32(40, n, true);
  for (let i = 0; i < n; i += 1) v.setUint8(44 + i, 128 + Math.round(20 * Math.sin((i / rate) * 2 * Math.PI * 220)));
  return URL.createObjectURL(new Blob([v.buffer], { type: 'audio/wav' }));
}
const open: OpenFile = (ref) => new Promise((ok) => { window.setTimeout(() => ok(wav()), ref.file === 'late' ? 700 : 50); });
const file = (name: string) => ({ recordings: [{ id: name, file: { file: name, mime: 'audio/wav', size: 1, seconds: 20, key: 'x', iv: 'x' } }] });
const SAID: Record<string, Record<string, unknown>> = { one: file('late'), two: file('other'), address: { audio: 'https://example.invalid/said.mp3' } };
function One({ data }: { data: Record<string, unknown> }) { const player = usePlayer(data); (globalThis as never as Record<string, unknown>).__player = player; return <SermonPlayer data={data} player={player} openFile={open} />; }
function Page() { const [id, setId] = useState('one'); (globalThis as never as Record<string, unknown>).__choose = setId; return <div style={{ padding: 16 }} data-delivery={id}><One key={id} data={SAID[id]!} /></div>; }
createRoot(document.getElementById('root')!).render(<Page />);
