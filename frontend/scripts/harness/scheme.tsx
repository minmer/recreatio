/* i18n-ignore-file — a test harness. */
/** The page of `app-scheme-pictures.mjs`: one made-up scheme (`?n=`) on the whole window, or all as a sheet; `window.__s` shows, states, measures. */
import { createRoot } from 'react-dom/client';
import { useEffect, useState } from 'react';
import '../../src/app/app.css';
import '../../src/app/ui/ui.css';
import { setAppLang } from '../../src/app/core/i18n';
import { ABOVE, ALL, OPENED, PARENT } from './schemeSamples';
import { SchemeStage, type SchemeState } from '../../src/app/pages/motion/scene/scheme/SchemeStage';
import { stepState, thingsOf, type ShowStep } from '../../src/app/pages/motion/scene/scheme/standing';
import { builtInBook } from '../../src/app/pages/motion/scene/scheme/templates';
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
  const above = ALL.find((s) => s.id === ABOVE[scheme.id]);
  const [showing, setShowing] = useState(0); const [shown, setShown] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  G.__s = { all: ALL.map((s) => s.id), show: (id: string) => setScheme(ALL.find((s) => s.id === id)!), form: (form: string) => setScheme((s) => ({ ...s, form })), state: (s: any) => setState(s === null ? undefined : { ...s, ...Object.fromEntries(['now', 'never'].filter((k) => s[k]).map((k) => [k, new Set(s[k])])) }), focus: setFocus,
    /* built up by a list of steps (none given: one thing after another); `to`: the things and their lines as the browser shows them */
    step: (at: number, steps?: readonly ShowStep[], ms = 2500) => { const t = thingsOf(scheme, builtInBook); const list = steps ?? t.all.filter((id) => !id.includes('/')).map((id) => ({ highlight: [id] })); const x = stepState(t, list, at, ms); setState({ ...x, ...(x.comes === undefined ? {} : { first: { key: x.comes.key, ids: list[at]!.highlight ?? [], ms } }) }); return list.length; },
    look: () => [...document.querySelectorAll<SVGElement>('.sch-svg [data-id]')].filter((e) => e.closest('.sch-hits') === null && !e.matches('.sch-link-hit')).map((e) => { const r = e.getBoundingClientRect(); let o = 1; for (let n: Element | null = e; n !== null && n.tagName !== 'svg'; n = n.parentElement) o *= Number(getComputedStyle(n).opacity); return [`${e.getAttribute('class')?.split(' ')[0]} ${e.dataset.id}`, Math.round(o * 100) / 100, Math.round(r.x), Math.round(r.y), Math.round(r.width)]; }),
    showing: setShowing, shown: () => shown, now: () => scheme.id, picked: () => picked };
  return <div style={{ position: 'fixed', inset: 0, background: 'var(--wk-surface)' }}><SchemeStage scheme={scheme} purpose={q.get('check') === '1' ? 'check' : 'show'} {...(above?.key === undefined ? {} : { back: { key: above.key, text: above.name } })} state={state} showing={showing} onShown={() => { setShowing(0); setShown((x) => x + 1); }} focus={focus} picked={picked} onPick={setPicked} tip={(id) => (id === 'p' ? ['3:01–3:24', '7:40–8:12'] : null)} onBack={() => setScheme(above ?? PARENT)} onOpen={(x) => setScheme(ALL.find((s) => s.id === x.opens) ?? OPENED)} /></div>;
}
function Text() {
  useEffect(() => { G.__ready = true; }, []);
  return <div style={{ padding: 16, maxWidth: 720, background: 'var(--wk-surface)' }}><Blocks blocks={parseMarkup(G.__text ?? '')} /></div>;
}
createRoot(document.getElementById('root')!).render(q.get('view') === 'text' ? <Text /> : q.get('view') === 'outline' ? <SchemeOutline scheme={ALL[Number(q.get('n') ?? 0)]!} onOpen={() => undefined} onPick={() => undefined} /> : <One />);
