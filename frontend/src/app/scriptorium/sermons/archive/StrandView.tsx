/**
 * ONE STRAND READ THROUGH (2026-12-23): the sections of one strand of a booklet across all its days — the whole story of Mother
 * Teresa, or every „Słowa Mszy Świętej" — each under its day, with the way back to the day. Used in the workspace and in the
 * Lektorium (`RoomCard.tsx`). The days come in the order of the structure (`strandThrough`); footnotes count over the whole read.
 */

import { useMemo } from 'react';

import { useT } from '../../../core/i18n';
import { str, type Lookup } from '../../../library/libraryKinds';
import { parseMarkup } from '../../../library/libraryMarkup';
import { Blocks, countNotes, NoteList } from '../../../library/markupView';
import { dateWords } from '../../sermon';
import type { WorkModel } from '../../work/workModel';
import { strandsOf, strandThrough } from '../strands';
import { fictionOf } from '../textFacts';

export function StrandView({ model, strand, look, hrefOf, prefix = 'st-' }: {
  model: WorkModel;
  strand: string;
  look: Lookup;
  hrefOf: (textId: string) => string;
  /** Footnote anchors of this read (several on one page need their own). */
  prefix?: string;
}) {
  const t = useT();
  const project = look.get(model.project.id) ?? model.project;
  const named = strandsOf(project.data).find((s) => s.key === strand);
  const days = useMemo(() => strandThrough(model, strand, look).map((day) => ({ ...day, parsed: day.sections.map((s) => parseMarkup(s.markup)) })),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  [model, strand, look, look.revision]);
  const notes = useMemo(() => countNotes(days.flatMap((d) => d.parsed), look), [days, look]);
  /* The note about fiction once above when every day says the same („Opowiadanie literackie …"), else under each day. */
  const fictions = days.map((d) => fictionOf(d.text.data)).map((f) => (f === null ? '' : f.note || t(`sermonArchive.fiction.${f.kind}`)));
  const shared = fictions.length > 0 && fictions.every((f) => f !== '' && f === fictions[0]) ? fictions[0]! : '';

  return (
    <section className="sa-strand" data-strand-view={strand}>
      <header className="sa-strand-head">
        <p className="lib-eyebrow">{str(project.data, 'title') || t('common.untitled')}</p>
        <h2 className="sa-strand-title">{named?.name || strand}</h2>
        {named !== undefined && named.description !== '' && <p className="sa-strand-says">{named.description}</p>}
        <p className="lib-meta">{t('sermonArchive.strand.days', { count: days.length })}</p>
        {shared !== '' && <p className="sa-fiction">{shared}</p>}
      </header>
      {days.length === 0 && <p className="wk-empty">{t('sermonArchive.strand.empty')}</p>}
      {days.map((day, i) => {
        const title = str(day.text.data, 'title').trim();
        const date = str(day.text.data, 'date');
        const head = day.node.title.trim() || title || t('common.untitled');
        return (
          <article key={day.node.id} className="sa-strand-day" data-strand-day={day.node.id}>
            <h3 className="sa-strand-dayhead">
              <a href={hrefOf(day.text.id)} title={t('sermonArchive.strand.toDay', { day: head })}>{head}</a>
            </h3>
            {(title !== '' && title !== head) || date !== '' ? <p className="lib-meta">{[title === head ? '' : title, date === '' ? '' : dateWords(date, t.lang)].filter(Boolean).join(' · ')}</p> : null}
            {shared === '' && fictions[i] !== '' && <p className="sa-fiction">{fictions[i]}</p>}
            {day.sections.map((section, j) => (
              <div key={j} className="lib-body sa-strand-part">
                {section.heading !== '' && section.heading !== named?.name && <h4 className="sa-strand-sub">{section.heading}</h4>}
                <Blocks blocks={day.parsed[j]!} look={look} notes={notes} prefix={prefix} />
              </div>
            ))}
          </article>
        );
      })}
      <NoteList notes={notes} prefix={prefix} />
    </section>
  );
}
