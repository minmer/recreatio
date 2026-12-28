/* i18n-ignore-file — a test harness. */
/** The page of `app-scheme-pictures.mjs`: one made-up scheme (`?n=`) on the whole window, or all as a sheet; `window.__s` shows, states, measures. */
import { createRoot } from 'react-dom/client';
import { useEffect, useState } from 'react';
import '../../src/app/app.css';
import '../../src/app/ui/ui.css';
import { setAppLang } from '../../src/app/core/i18n';
import { ALL, OPENED, PARENT } from './schemeSamples';
import { SchemeStage, type SchemeState } from '../../src/app/pages/motion/scene/scheme/SchemeStage';
import { SchemeOutline } from '../../src/app/pages/motion/scene/scheme/SchemeOutline';
import { Blocks } from '../../src/app/library/markupView';
import { parseMarkup } from '../../src/app/library/libraryMarkup';

window.addEventListener('error', (e) => console.error('thrown:', String((e.error as Error | null)?.stack ?? e.message).slice(0, 380)));
const q = new URLSearchParams(location.search);
const G = globalThis as never as Record<string, any>;
setAppLang((q.get('lang') ?? 'en') as never, false);
document.documentElement.dataset.mode = q.get('dark') === '1' ? 'dark' : 'light';
if (q.get('motion') !== null) { localStorage.setItem('rc-motion', q.get('motion')!); document.documentElement.dataset.motion = q.get('motion')!; } else localStorage.removeItem('rc-motion');

function One() {
  const [scheme, setScheme] = useState(ALL[Number(q.get('n') ?? 0)]!);
  const [state, setState] = useState<SchemeState | undefined>(undefined);
  const [focus, setFocus] = useState<readonly string[] | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  G.__s = { all: ALL.map((s) => s.id), show: (id: string) => setScheme(ALL.find((s) => s.id === id)!), form: (form: string) => setScheme((s) => ({ ...s, form })), state: (s: any) => setState(s === null ? undefined : { ...s, ...Object.fromEntries(['now', 'before', 'later', 'never'].filter((k) => s[k]).map((k) => [k, new Set(s[k])])) }), focus: setFocus, now: () => scheme.id, picked: () => picked };
  return <div style={{ position: 'fixed', inset: 0, background: 'var(--wk-surface)' }}><SchemeStage scheme={scheme} state={state} focus={focus} picked={picked} onPick={setPicked} tip={(id) => (id === 'p' ? ['3:01–3:24', '7:40–8:12'] : null)} onBack={() => setScheme(PARENT)} onOpen={(x) => setScheme(ALL.find((s) => s.id === x.opens) ?? OPENED)} /></div>;
}
function Text() {
  useEffect(() => { G.__ready = true; }, []);
  return <div style={{ padding: 16, maxWidth: 720, background: 'var(--wk-surface)' }}><Blocks blocks={parseMarkup(G.__text ?? '')} /></div>;
}
createRoot(document.getElementById('root')!).render(q.get('view') === 'text' ? <Text /> : q.get('view') === 'outline' ? <SchemeOutline scheme={ALL[Number(q.get('n') ?? 0)]!} onOpen={() => undefined} onPick={() => undefined} /> : <One />);
