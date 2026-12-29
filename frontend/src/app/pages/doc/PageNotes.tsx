/**
 * 2026-12-29 — WHAT NEEDS THE AUTHOR, in the list of pages: "this date has passed", "this form is closed", each with the press that puts it right.
 * Asked quietly, one page after the other and only for rows that are seen; it holds nobody up.
 */

import { useCallback, useEffect, useRef, useState } from 'react';

import { useT } from '../../core/i18n';
import { asLane } from '../../core/lanes';
import { WorkspaceError } from '../../core/session';
import { pageSteps, viewPath } from '../../routes';
import { toast } from '../../ui/dialogs';
import { loadPage, saveParts, toDraft, type DraftPart } from '../page';
import { text } from '../part';
import { ownEvent } from './docHead';
import { isLive, seen, VISITOR, type Seen } from './docLive';
import { docOrder, isDocPage, stack, thingOf, without } from './docModel';
import { DocNote } from './DocNote';
import { noteOf, type Note } from './docNotes';
import { nameOfForm } from './docWhy';
import { titleOf } from './DocThing';
import './docEdit.css';

interface Found { readonly parts: readonly DraftPart[]; readonly notes: readonly { readonly part: DraftPart; readonly note: Note; readonly seen?: Seen }[] }

/* Words that are only missing are the author's own business while writing; a list of pages names what changed by itself. */
const ASIDE: ReadonlySet<string> = new Set(['blank', 'ownPast', 'cancelled']);

export async function notesOfPage(path: string): Promise<Found> {
  const page = await loadPage(path);
  const parts = docOrder(page.parts.map(toDraft));
  const answers = new Map<string, Seen>();
  for (const part of parts) {
    if (!isLive(part.kind)) continue;
    const answer = await seen({ kind: part.kind, config: part.config, moduleId: part.moduleId ?? part.id }, VISITOR);
    if (answer !== null) answers.set(part.id, answer);
  }
  const own = ownEvent(parts, path, answers, page.title);
  return {
    parts,
    notes: parts.flatMap((part) => {
      const note = noteOf(part, answers.get(part.id), own?.partId === part.id, own !== null);
      /* A document says it in its editor; an older page has no other place for it. */
      return note === null || ASIDE.has(note.key) || (note.key === 'nameless' && isDocPage(parts)) ? [] : [{ part, note, seen: answers.get(part.id) }];
    })
  };
}

let line: Promise<unknown> = Promise.resolve();
/* One page after the other, behind everything the person is waiting for. */
const inLine = <T,>(job: () => Promise<T>): Promise<T> => { const next = line.then(() => asLane('ahead', job)); line = next.catch(() => undefined); return next; };

export function PageNotes({ path }: { readonly path: string }) {
  const t = useT();
  const mark = useRef<HTMLDivElement | null>(null);
  const [found, setFound] = useState<Found | null>(null);
  const [round, setRound] = useState(0);

  useEffect(() => {
    const at = mark.current;
    if (at === null) return undefined;
    let alive = true;
    const go = () => void inLine(() => (alive ? notesOfPage(path) : Promise.reject(new Error('gone')))).then((f) => { if (alive) setFound(f); }, () => undefined);
    if (typeof IntersectionObserver === 'undefined') { go(); return () => { alive = false; }; }
    const eye = new IntersectionObserver((rows) => { if (rows.some((r) => r.isIntersecting)) { eye.disconnect(); go(); } }, { rootMargin: '200px' });
    /* The line itself is not laid out while it has nothing to say. */
    eye.observe(at.parentElement ?? at);
    return () => { alive = false; eye.disconnect(); };
  }, [path, round]);

  const again = useCallback(() => setRound((n) => n + 1), []);
  const editor = viewPath('pages', ...pageSteps(path));

  const save = async (next: readonly DraftPart[], words: string) => {
    const had = found!.parts;
    try {
      await saveParts(path, next);
      toast(words, { action: { label: t('pageDocEdit.undo'), run: () => void saveParts(path, had).then(again, () => undefined) }, ms: 8000 });
      again();
    } catch (e) {
      toast(e instanceof WorkspaceError ? e.message : t('pageDocEdit.failed'), { kind: 'error' });
    }
  };
  return (
    <div ref={mark} className="pd-notes" data-page-notes={found === null ? '' : found.notes.length}>
      {(found?.notes ?? []).map(({ part, note, seen: answer }) => (
        <DocNote key={part.id} note={note} part={part} name={titleOf(part, t, answer) || text(part.config, 'body').slice(0, 40) || t(`pageDocEdit.add.${thingOf(part.kind) ?? 'other'}.name`)}
          onDone={again}
          onFix={(fix) => {
            if (fix === 'remove') void save(isDocPage(found!.parts) ? without(found!.parts, part.id) : found!.parts.filter((p) => p.id !== part.id), t('pageDocEdit.removed'));
            else if (fix === 'name') {
              void nameOfForm(part.moduleId ?? part.id).then((title) => {
                if (title === '') { window.location.hash = editor.slice(1); return; }
                void save(found!.parts.map((p) => (p.id === part.id ? { ...p, config: { ...p.config, title } } : p)), t('pageDocEdit.save.saved'));
              });
            } else window.location.hash = editor.slice(1);
          }}
          onCalendar={(ids) => {
            const next = found!.parts.map((p) => (p.id === part.id ? { ...p, kind: 'calendar', config: { title: p.config.title ?? '', calendars: ids.join(',') } } : p));
            void save(isDocPage(found!.parts) ? stack(next) : next, t('pageDocEdit.save.saved'));
          }} />
      ))}
    </div>
  );
}
