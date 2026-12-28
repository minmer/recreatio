/* i18n-ignore-file — a test harness. */
/** The page of `app-boards-language-check.mjs`: "The language of the boards" with one form an import brought. */
import { createRoot } from 'react-dom/client';
import '../../src/app/app.css';
import '../../src/app/ui/ui.css';
import { setAppLang } from '../../src/app/core/i18n';
import { BoardLanguage } from '../../src/app/cogita/boards/ui/BoardLanguage';
import { readBoard } from '../../src/app/cogita/boards/boardModel';
import { BoardPlace } from '../../src/app/cogita/boards/ui/BoardPlace';
import { readTemplate, templateBook } from '../../src/app/pages/motion/scene/scheme/templates';

const q = new URLSearchParams(location.search);
setAppLang((q.get('lang') ?? 'en') as never, false);
document.documentElement.dataset.mode = q.get('dark') === '1' ? 'dark' : 'light';
if (q.get('motion') !== null) { localStorage.setItem('rc-motion', q.get('motion')!); document.documentElement.dataset.motion = q.get('motion')!; }
window.addEventListener('error', (e) => console.error('thrown:', String((e.error as Error | null)?.stack ?? e.message).slice(0, 380)));
const own = [readTemplate({ template: 'two-under-one', layout: 'facing', name: 'Two under one', says: 'two things held by one', places: [{ name: 'left', max: 1 }, { name: 'middle', max: 1 }, { name: 'right', max: 1 }], relation: { 'left>middle': 'therefore', 'right>middle': 'therefore' }, movement: 'somersault' })!];
/** `?view=place`: one board of a base without a sermon; the button in its head plays it. */
const cards: Record<string, string> = { a: 'it rains', b: 'the stream rises', c: 'we stay at home' };
const one = readBoard('one', { name: 'A wet day', form: 'chain', items: Object.keys(cards).map((id) => ({ id, card: id, place: 'step' })) });
const world = { boards: new Map([['one', one]]), book: templateBook([]), issues: new Map(), card: (id: string) => (cards[id] === undefined ? undefined : { id, text: cards[id], mark: 'new' }), board: (id: string) => (id === 'one' ? one : undefined), standsOn: () => [], boardsAbout: () => [], cards: () => [], smaller: () => [] } as never;
const Place = () => <div style={{ padding: 16 }}><BoardPlace world={world} said={null} trail={[{ board: 'one' }]} small={q.get('small') === '1'} onTrail={() => undefined} /></div>;

createRoot(document.getElementById('root')!).render(q.get('view') === 'place' ? <Place /> : <div style={{ padding: 16, maxWidth: 1200, margin: '0 auto' }}><BoardLanguage templates={own} book={templateBook(own)} /></div>);
