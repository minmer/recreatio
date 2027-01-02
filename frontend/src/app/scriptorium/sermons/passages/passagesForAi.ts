/**
 * WHAT AN ASSISTANT READS OF WHAT WAS SAID WHERE (2026-12-27; MCP `get_boards`): per delivery its passages, short. The words of the recording
 * with their exact times come from `get_cues`.
 */

import { ids, itemsOf, str, tagsOf, type EntryData, type LibEntry } from '../../../library/libraryKinds';
import { boardsOfText, issuesOfText, movedPassages, passagesOf, type PassageMoves } from './passages';
import { withPieces } from './settlePieces';

type Row = Readonly<Record<string, unknown>>;
/** About 5 MB: three hundred sermons with twenty-five passages each take less than half of it. */
const BYTES = 5_000_000;
const kept = (row: Record<string, unknown>): Row => Object.fromEntries(Object.entries(row).filter(([, v]) => v !== undefined && v !== '' && !(Array.isArray(v) && v.length === 0)));

export function passagesForAi(entries: readonly LibEntry[], added: (id: string) => readonly EntryData[], moves?: PassageMoves): { readonly rows: readonly Row[]; readonly cut: boolean } {
  const byId = new Map(entries.map((e) => [e.id, e]));
  const rows: Row[] = [];
  let bytes = 0;
  const said = entries.filter((e) => e.kind === 'delivery' && str(e.data, 'classArea') === '').sort((a, b) => str(b.data, 'date').localeCompare(str(a.data, 'date')));
  for (const d of said) {
    const data = withPieces(d.data, added(d.id));
    const text = byId.get(ids(d.data, 'texts')[0] ?? '');
    const of = text === undefined ? {} : withPieces(text.data, added(text.id));
    const passages = moves === undefined ? passagesOf(data) : movedPassages(passagesOf(data), moves);
    const now = (id: string): string => moves?.id(id) ?? id;
    if (passages.length === 0 && str(data, 'cues') === '' && itemsOf(of, 'boards').length + itemsOf(of, 'issues').length === 0) continue;
    const row = kept({
      delivery: d.id, key: d.key, sermon: text?.id, title: text === undefined ? '' : str(text.data, 'title'), date: str(d.data, 'date'), occasion: str(d.data, 'occasion'),
      audience: tagsOf(d.data, 'audience').length > 0 ? tagsOf(d.data, 'audience') : text === undefined ? [] : tagsOf(text.data, 'audience'), cues: str(data, 'cues') === '' ? undefined : true,
      boards: boardsOfText(of).map((b) => [now(b.board), b.role]), issues: issuesOfText(of).map((i) => [now(i.issue), i.role]),
      passages: passages.map((p) => kept({ id: p.id, from: p.from, to: p.to, quote: p.quote.slice(0, 80), on: p.on.map((o) => [o.board, o.item]), links: p.links.map((l) => [l.board, l.link]), hide: p.hide?.map((o) => [o.board, o.item]), back: p.back?.map((o) => [o.board, o.item]), kinds: p.kinds, issues: p.issues.map((i) => [i.issue, i.role]), needs: p.needs, own: p.own, state: p.proposed ? 'waits' : undefined }))
    });
    bytes += JSON.stringify(row).length;
    if (bytes > BYTES) return { rows, cut: true };
    rows.push(row);
  }
  return { rows, cut: false };
}
