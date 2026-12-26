/**
 * 2026-12-26 (documentation/COGITA-ORDER.md F6) — THE NOTES FOR THE TEACHER as they are read: what to say stands open, the rest is folded.
 * The only place in the app that draws them for somebody who does not write in the base: the desk (and the preparation, which shows the
 * same component). Nothing here ever goes into the stream of a lesson (`../teacherNotes.ts`).
 */

import { useT } from '../../../core/i18n';
import { TexText } from '../../../ui/tex/Tex';
import type { CogitaLibrary } from '../../store';
import { Markup } from '../../ui';
import type { TeacherNotes } from '../teacherNotes';
import './desk.css';

/** A source: the name of its entry when it is one, else the words of the author. */
export function sourceName(lib: Pick<CogitaLibrary, 'entity' | 'byImportRef' | 'label'>, source: string): string {
  const e = lib.entity(source.startsWith('@') ? lib.byImportRef(source.slice(1), 'entity')?.id ?? '' : source);
  return e === undefined || e === null ? source : lib.label(e);
}

/** `quiet`: nothing is said when there are no notes (the notes of the whole lesson). */
export function DeskNotes({ notes, lib, title, quiet = false }: { notes: TeacherNotes | null; lib: CogitaLibrary; title?: string; quiet?: boolean }) {
  const t = useT();
  if (notes === null) return quiet ? null : <p className="cg-muted cg-desk-nonotes" data-desk-notes="none">{t('cogitaDesk.notes.none')}</p>;
  return (
    <section className="cg-desk-notes" data-desk-notes="">
      {notes.say !== '' && (
        <div className="cg-desk-say">
          <h3>{title ?? t('cogitaDesk.notes.say')}</h3>
          <Markup text={notes.say} lib={lib} />
        </div>
      )}
      {notes.expect.length > 0 && (
        <details>
          <summary>{t('cogitaDesk.notes.expect')}</summary>
          <ul>{notes.expect.map((one, i) => <li key={i}><Markup text={one} lib={lib} /></li>)}</ul>
        </details>
      )}
      {notes.misconceptions.length > 0 && (
        <details>
          <summary>{t('cogitaDesk.notes.mistakes')}</summary>
          <dl>{notes.misconceptions.map((m, i) => <div key={i}><dt><TexText text={m.when} /></dt><dd><Markup text={m.meet} lib={lib} /></dd></div>)}</dl>
        </details>
      )}
      {notes.background !== '' && <details><summary>{t('cogitaDesk.notes.background')}</summary><Markup text={notes.background} lib={lib} /></details>}
      {notes.sources.length > 0 && (
        <details>
          <summary>{t('cogitaDesk.notes.sources')}</summary>
          <ul>{notes.sources.map((s, i) => <li key={i}><TexText text={sourceName(lib, s)} /></li>)}</ul>
        </details>
      )}
    </section>
  );
}
