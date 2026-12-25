/**
 * 2026-12-25 — THE HARNESS PAGE of the tries at the foot of the arena (`play/TriesBar.tsx`), checked by `app-wm-tries-check.mjs`:
 * rows of TriesBar for several (left, all), light or dark (`?dark=1`), and `window.__t.spend()` takes one try of the first row
 * (the light that goes out plays). No text of its own.
 */
import { createRoot } from 'react-dom/client';
import { useEffect, useState } from 'react';
import '../../src/app/app.css';
import '../../src/app/ui/ui.css';
import '../../src/app/cogita/cogita.css';
import '../../src/app/cogita/worldmap/worldmap.css';
import '../../src/app/cogita/worldmap/regions/regions.css';
import { TriesBar } from '../../src/app/cogita/worldmap/play/TriesBar';

const q = new URLSearchParams(location.search);
document.documentElement.dataset.mode = q.get('dark') === '1' ? 'dark' : 'light';
const ROWS: readonly (readonly [number, number])[] = [[6, 6], [5, 6], [4, 6], [3, 6], [2, 6], [1, 6], [0, 6], [12, 12], [719, 719], [400, 719], [90, 719]];

function Page() {
  const [first, setFirst] = useState(6);
  useEffect(() => { (window as unknown as { __t: unknown }).__t = { spend: () => setFirst((x) => Math.max(0, x - 1)) }; }, []);
  return (
    <div className="rg-page" style={{ display: 'grid', gap: 10, justifyItems: 'start', padding: 12, minHeight: '100vh', background: 'var(--wk-bg)' }}>
      {ROWS.map(([l, a], i) => <div key={i} data-row={i}><TriesBar left={i === 0 ? first : l} all={a} motion="full" /></div>)}
    </div>
  );
}
createRoot(document.getElementById('root')!).render(<Page />);
