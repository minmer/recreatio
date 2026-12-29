/**
 * 2026-12-29 — THE PARTS OF A PAGE, SAVED ON WHAT WAS READ. The editor saves by itself, and the parts go out as a whole: without this, two
 * windows on one page would take each other's words away unseen. The service gives a mark with the page (`partsMark`) and a new one with
 * every answer; a save says on which mark it stands. If the page is another one by then, nothing more goes out until somebody decides.
 *
 * <b>An answer that got lost</b> is not somebody else: what lies at the service is compared with what went out from here, and if it is that,
 * the work goes on. <b>One after the other</b>: every save takes the mark of the answer before it, and the page is read when nothing is on
 * its way. A service from before gives no mark; then it is as it was.
 */

import { WorkspaceError } from '../core/session';
import { toDraft, type DraftPart, type PagePart } from './page';

interface Loaded { readonly parts: readonly PagePart[]; readonly partsMark?: string | null; readonly locked?: boolean }

export interface PartsSaver {
  /** Read the page; from then on its mark counts, and a stop is over. */
  readonly read: <P extends Loaded>(load: () => Promise<P>) => Promise<P>;
  readonly send: (parts: readonly DraftPart[]) => Promise<void>;
  /** "Save mine anyway": the next save does not ask what was there. */
  readonly anyway: () => void;
}

/** Another version lies at the service, and nothing is saved until somebody decides. */
export class PageChanged extends WorkspaceError {}

export const isChanged = (e: unknown): boolean => e instanceof WorkspaceError && e.verdict === 'changed';

/** The same parts in the same order, as far as saving the page writes them (a module that is only a guest here keeps its own content). */
export function sameParts(a: readonly DraftPart[], b: readonly DraftPart[]): boolean {
  const said = (p: DraftPart): string => {
    const [id, module] = [p.id.toLowerCase(), (p.moduleId ?? p.id).toLowerCase()];
    return JSON.stringify([id, module, p.audienceAreaId?.toLowerCase() ?? null, p.layout, ...(id === module ? [p.kind, p.config] : [])]);
  };
  return a.length === b.length && a.every((p, i) => said(p) === said(b[i]));
}

const refused = (e: unknown): boolean => { const s = (e as { status?: number } | null)?.status ?? 0; return s >= 400 && s < 500; };

export function createPartsSaver({ save, load, onChanged, words }: {
  readonly save: (parts: readonly DraftPart[], seen: string | null) => Promise<{ readonly mark?: string | null }>;
  readonly load: () => Promise<Loaded>;
  readonly onChanged: () => void;
  readonly words: () => string;
}): PartsSaver {
  let mark: string | null = null;
  /** What this window knows to lie at the service, and what went out without an answer. */
  let base: readonly DraftPart[] | null = null;
  let unsure: readonly (readonly DraftPart[])[] = [];
  let stopped = false;
  let force = false;
  let line: Promise<unknown> = Promise.resolve();
  const next = <T>(work: () => Promise<T>): Promise<T> => { const run = line.then(work, work); line = run.catch(() => undefined); return run; };

  const attempt = async (parts: readonly DraftPart[], again: boolean): Promise<void> => {
    try {
      const answer = await save(parts, force ? null : mark);
      mark = answer.mark ?? null;
      base = parts;
      unsure = [];
      force = false;
    } catch (e) {
      if (!isChanged(e)) {
        if (!refused(e)) unsure = [...unsure.slice(-4), parts];
        throw e;
      }
      if (again) {
        const now = await load();
        const there = now.parts.map(toDraft);
        if (now.locked !== true && [...(base === null ? [] : [base]), ...unsure, parts].some((one) => sameParts(one, there))) {
          mark = now.partsMark ?? null;
          base = there;
          if (sameParts(parts, there)) { unsure = []; return; }
          return attempt(parts, false);
        }
      }
      stopped = true;
      onChanged();
      throw new PageChanged(words(), 'changed');
    }
  };

  return {
    read: (loadPage) => next(async () => {
      const page = await loadPage();
      mark = page.partsMark ?? null;
      base = page.parts.map(toDraft);
      unsure = [];
      stopped = false;
      force = false;
      return page;
    }),
    send: (parts) => next(async () => {
      if (stopped) throw new PageChanged(words(), 'changed');
      await attempt(parts, true);
    }),
    anyway: () => { stopped = false; force = true; }
  };
}
