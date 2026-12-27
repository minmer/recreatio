/* i18n-ignore-file — a test harness. */
/** 2026-12-27 — THE HARNESS PAGE of `app-liturgy-show-check.mjs`: invented songs of every shape on the big screen. `window.show(shape)` puts one there. */
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import '../../src/app/app.css';
import '../../src/app/ui/ui.css';
import { setAppLang } from '../../src/app/core/i18n';
import { ShowScreen } from '../../src/app/library/liturgy/show/ShowScreen';
import { partOfText, partsOfHour, type ShowDoc } from '../../src/app/library/liturgy/show/steps';
import { textVersion, placeUnits, textFromPieces, type PieceUnit } from '../../src/app/library/liturgy/text';
import type { TextResource } from '../../src/app/library/liturgy/schema';

const q = new URLSearchParams(location.search);
setAppLang((q.get('lang') ?? 'pl') as never, false);

const SHORT = ['Świeć nam, gwiazdo', 'nad zatoką', 'cicha łodzi', 'płyń do brzegu', 'dzwon zawołał', 'w białej mgle', 'port już czeka', 'dom i ogień'];
const LONG = ['Rybacy wracają przed świtem z sieciami pełnymi drżącego światła', 'i niosą pieśń, której nauczyli ich ojcowie nad zimną wodą', 'a dzieci biegną im naprzeciw po mokrym piasku plaży', 'i każdego z nich wołają z daleka jego własnym imieniem'];
export const text = (id: string, type: string, pieces: PieceUnit[], more = {}): TextResource => {
  const wording = textFromPieces(pieces), placed = placeUnits(wording, pieces);
  if ('error' in placed) throw new Error(JSON.stringify(placed.error));
  return { schema_version: '2.0', entity_type: 'text_resource', id, title: id, revision: 1, status: 'draft', resource_type: type, edition_id: 'ed', language: 'pl-PL', text: wording, text_version: textVersion(wording), layout: { on: textVersion(wording), units: placed.units }, complete: true, ...more } as TextResource;
};
export interface Shape { lines: number; long: boolean; refrain: number; stanzas: number }
export const song = ({ lines, long, refrain, stanzas }: Shape): TextResource => {
  const words = long ? LONG : SHORT, pieces: PieceUnit[] = [];
  for (let s = 0; s < stanzas; s++) {
    for (let i = 0; i < lines; i++) pieces.push({ text: words[(s * 3 + i) % words.length] + (i === lines - 1 ? '.' : ','), end: i === lines - 1 ? 'stanza' : 'line', ...(i === 0 ? { label: String(s + 1) } : {}) } as PieceUnit);
    if (s === 0) for (let i = 0; i < refrain; i++) pieces.push({ text: words[(5 + i) % words.length] + (i === refrain - 1 ? '!' : ','), kind: 'response', end: i === refrain - 1 ? 'stanza' : 'line', ...(i === 0 ? { label: 'Ref.' } : {}) } as PieceUnit);
  }
  return text(`Świeć nam, gwiazdo (${lines}/${long ? 'long' : 'short'}/${refrain})`, 'hymn', pieces);
};
const psalm = () => text('Psalm portu', 'psalm', LONG.concat(SHORT).flatMap((w, i) => [{ text: w, verse: i + 1, label: String(i + 1), end: 'mediant' as const }, { text: LONG[(i + 1) % 4], verse: i + 1, end: 'verse' as const }]));
const reading = () => text('Czytanie z latarni', 'reading', [0, 1, 2].map((p) => ({ text: [0, 1, 2, 3, 4, 5].map((i) => { const w = LONG[(p + i) % 4]; return `${w[0].toUpperCase()}${w.slice(1)}, ${SHORT[(p + i) % 8].toLowerCase()}.`; }).join(' '), end: 'stanza' as const })));
const preces = () => text('Prośby', 'intercessions', [{ text: 'Strzeż naszych łodzi,', role: 'cantor', kind: 'petition' }, { text: 'niech wszystkie, także te najmniejsze, wrócą przed nocą do portu.', role: 'cantor_or_all', kind: 'petition_response', end: 'line' }, { text: 'Usłysz nas, wietrze.', role: 'all', kind: 'response', end: 'line' }]);
const docOf = (r: TextResource, number?: string): ShowDoc => ({ v: 1, title: r.title, language: 'pl', parts: [partOfText(r, number === undefined ? {} : { number })] });

const root = createRoot(document.getElementById('root')!);
let key = 0;
const put = (doc: ShowDoc) => { key += 1; flushSync(() => root.render(<ShowScreen key={key} doc={doc} />)); };
Object.assign(window, {
  partsOfHour,
  show: (s: Shape) => put(docOf(song(s), '27')),
  showText: (kind: string) => put(docOf(kind === 'psalm' ? psalm() : kind === 'reading' ? reading() : preces())),
  showTwo: () => put({ v: 1, title: 'Wieczór', language: 'pl', parts: [{ ...partOfText(song({ lines: 4, long: false, refrain: 2, stanzas: 2 })), number: '1' }, { ...partOfText(reading()), number: '2' }] })
});
document.body.id = 'ready';
