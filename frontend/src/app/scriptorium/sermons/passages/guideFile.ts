/**
 * EVERYTHING A CHAT WITHOUT A CONNECTION NEEDS TO PREPARE A SERMON (2026-12-28; MCP: `guide-sermon`, `guide-boards`, `get_boards`) — both
 * guides (with the forms and connections of this version) and the map as it is now: the questions, the cards and the boards of the bases the
 * sermons of this Scriptorium point into. One Markdown text, for an AI, so it is English like the guides. Loaded when somebody asks for it.
 * i18n-ignore-file: words for an AI, not the surface.
 */

import { loadedStores, type LibraryStore } from '../../../library/libraryStore';
import { openedLibraryKind, openedLibraryNames } from '../../../library/library';
import { basesOf } from '../../../cogita/boards/bases';
import { boardsForAi } from '../../../cogita/boards/boardsForAi';
import { exportCourse } from '../../../cogita/json';
import { CogitaLibrary } from '../../../cogita/store';
import guides from '../guides.json';
import { boardsOfText } from './passages';

const lines = (rows: readonly unknown[]): string => rows.map((r) => JSON.stringify(r)).join('\n');
const block = (rows: readonly unknown[]): string => (rows.length === 0 ? '(none yet)' : `\`\`\`jsonl\n${lines(rows)}\n\`\`\``);

const isRow = (v: unknown): v is Readonly<Record<string, unknown>> => typeof v === 'object' && v !== null;
const kindsText = (kinds: readonly unknown[]): string => ['### The kinds of a card and of an issue, with their fields (`kind` names one, `data` has these keys)', block(kinds)].join('\n\n');

/** The map of one base; `null`: it has no boards, cards or questions. */
export function mapText(lib: CogitaLibrary, name: string): string | null {
  const map = boardsForAi(lib);
  if (map === undefined) return null;
  const made = exportCourse(lib, name, { entities: new Set(), docs: new Set(['board']) });
  const boards = Array.isArray(made.boards) ? made.boards : [];
  const kinds = (Array.isArray(made.kinds) ? made.kinds : []).filter((k) => isRow(k) && k.boards !== undefined);
  return [
    `## The base "${name}"`,
    'Hang what is said on what stands here; a new card, issue or board only where nothing here fits. `ref` is the name to point at it. `"state": "waits"`: proposed, the author has not answered yet. `"gap": true`: the author has to say something here, never you.',
    kindsText(kinds),
    `### Issues (${map.issues.length})`, block(map.issues), `### Cards (${map.cards.length})`, block(map.cards), `### Boards (${boards.length}), in the form of the import`, block(boards)
  ].join('\n\n');
}

export async function guideFile(store: LibraryStore): Promise<string> {
  const named = [...new Set(store.all().filter((e) => e.kind === 'text').flatMap((e) => boardsOfText(e.data).map((b) => b.board)))];
  const found = await basesOf(named);
  const stores = found.length > 0 ? found : loadedStores().filter((s) => openedLibraryKind(s.libraryId) === 'knowledge');
  const maps = stores.flatMap((s) => {
    const lib = new CogitaLibrary(s, false);
    const text = mapText(lib, openedLibraryNames().get(s.libraryId) ?? '');
    return text === null ? [] : [text];
  });
  return [
    '# Preparing a sermon for Recreatio',
    'Three parts: the guide for a sermon, the guide for boards (with the vocabulary of forms and connections), and the map: what the author already has. Read all three before you begin. Every example in the guides is made up and marked as an example; nothing of it belongs to the author. You cannot reach the app from here: the author imports your one JSON file there, and the app checks it (the same check as `check_import`) and shows it before anything is saved. Where a guide names a tool of the connection (`get_boards`, `get_cues`, `get_sermons`, `check_import`), the guide also says what to do without it.',
    guides.sermon, guides.boards,
    '# The map now', maps.length === 0 ? ['There is no base with cards and boards yet. The first import brings one: the part `knowledge` carries these `kinds` as well.', kindsText(guides.kinds)].join('\n\n') : maps.join('\n\n')
  ].join('\n\n');
}
