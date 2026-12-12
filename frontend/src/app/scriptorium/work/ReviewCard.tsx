/**
 * EINE KARTE DER DURCHSICHT (2026-12-06) — ein Stück einer Ebene (oder das Ganze), GANZ als lesbarer Text: Nummer und
 * Titel, Zweck, Kernsatz, warum hier, was es bringt, Rolle, Umfang, Begriffe mit dem Wie, Quellen, und zugeklappt das
 * Gespräch mit der KI (Fragen und Entscheidungen stehen seit 2026-12-13 in einem eigenen Abschnitt). Darunter EINE feste Reihe: Annehmen · Überarbeiten · Nicht zufrieden · Streichen ·
 * Kommentar. Überarbeiten und Kommentar öffnen ein Feld in der Karte (Strg/Cmd+Enter speichert, Esc bricht ab).
 * Entschieden: eine Zeile mit EINEM Zeichen; ein Klick klappt sie auf.
 */

import { useEffect, useRef, useState, type ReactNode } from 'react';

import { tOr, useT, type T } from '../../core/i18n';
import { str, type EntryData } from '../../library/libraryKinds';
import { Icon } from '../../ui/icons';
import { entityLabel } from './EntityPick';
import { StateMark } from './OverviewView';
import type { NodeState } from './workProgress';
import { readThread, roleLabel, targetOf, type NodeMark, type ReviewState, type ThreadNote, type WorkNode } from './workModel';
import type { Verdict } from './workTurn';
import type { WorkCtx } from './WorkView';

/** Die Urteile der Reihe, mit Zeichen und Taste. */
export const CARD_VERDICTS = [
  { verdict: 'accepted', icon: 'check', key: 'a' },
  { verdict: 'revise', icon: 'edit', key: 'r' },
  { verdict: 'again', icon: 'refresh', key: 'n' },
  { verdict: 'remove', icon: 'x', key: 'x' },
  { verdict: 'comment', icon: 'chat', key: 'c' }
] as const;

export interface CardProps {
  readonly ctx: WorkCtx;
  /** Kennung für Anker und Tasten. */
  readonly id: string;
  readonly number: string;
  readonly title: string;
  readonly state: NodeState;
  readonly review: ReviewState;
  readonly expanded: boolean;
  readonly focused: boolean;
  readonly busy: boolean;
  /** Das offene Feld (Überarbeiten oder Kommentar), oder null. */
  readonly compose: 'revise' | 'comment' | null;
  readonly onToggle: () => void;
  readonly onFocus: () => void;
  readonly onCompose: (what: 'revise' | 'comment' | null) => void;
  readonly onDecide: (verdict: Verdict, note?: string) => void;
  readonly links: { readonly into?: string; readonly intoCount?: number; readonly read?: string; readonly edit?: string };
  /** Statt eines Verweises: in der Karte bearbeiten (das Ganze). */
  readonly onEdit?: () => void;
  /** 2026-12-13 — von der KI verbessert, noch nicht geprüft: die geänderten Felder (leer = ohne Angabe), sonst null. */
  readonly ai: readonly string[] | null;
  /** „Geprüft" (die Marke fällt weg) bzw. von Hand „von der KI verbessert, nicht geprüft". */
  readonly onAiMark?: (on: boolean) => void;
  readonly children: ReactNode;
}

export function CardShell(p: CardProps) {
  const t = useT();
  const stateWord = t(`workOverview.state.${p.state}`);
  const ro = p.ctx.readOnly;
  return (
    <article id={`rv-card-${p.id}`} className={`rv-card is-${p.state}${p.expanded ? ' is-open' : ' is-closed'}${p.focused ? ' is-focus' : ''}`}
      aria-label={`${p.number} ${p.title}`.trim()}>
      <button type="button" className="rv-card-line" aria-expanded={p.expanded} onClick={() => { p.onFocus(); p.onToggle(); }} title={stateWord}>
        <StateMark state={p.state} t={t} />
        <span className="rv-visually-hidden">{stateWord}</span>
        {p.number !== '' && <span className="work-num">{p.number}</span>}
        <span className="rv-card-title">{p.title || t('workReview.untitled')}</span>
        {p.ai !== null && <AiMark fields={p.ai} t={t} />}
      </button>
      {p.expanded && (
        <>
          <div className="rv-card-body">{p.children}</div>
          <div className="rv-card-foot">
            {!ro && (
              <div className="rv-actions" role="group" aria-label={t('workReview.actions.label')}>
                {CARD_VERDICTS.map((v) => {
                  const on = v.verdict !== 'comment' && p.review === v.verdict;
                  return (
                    <button key={v.verdict} type="button" disabled={p.busy} aria-pressed={v.verdict === 'comment' ? p.compose === 'comment' : on}
                      className={`rv-act is-${v.verdict}${on ? ' is-on' : ''}`} aria-keyshortcuts={v.key.toUpperCase()}
                      onClick={() => {
                        p.onFocus();
                        if (v.verdict === 'comment') p.onCompose(p.compose === 'comment' ? null : 'comment');
                        else if (v.verdict === 'revise' && !on) p.onCompose(p.compose === 'revise' ? null : 'revise');
                        else p.onDecide(v.verdict);
                      }}>
                      <Icon name={v.icon} />{t(`workReview.actions.${v.verdict}`)}
                    </button>
                  );
                })}
              </div>
            )}
            <span className="rv-links">
              {p.links.into !== undefined && <a href={p.links.into}>{t('workReview.actions.into', { count: p.links.intoCount ?? 0 })}</a>}
              {p.links.read !== undefined && <a href={p.links.read}>{t('workReview.actions.read')}</a>}
              {!ro && p.links.edit !== undefined && <a className="rv-edit" href={p.links.edit}>{t('workReview.actions.edit')}</a>}
              {!ro && p.onEdit !== undefined && <button type="button" className="wk-link-btn rv-edit" onClick={p.onEdit}>{t('workReview.actions.edit')}</button>}
              {!ro && p.onAiMark !== undefined && (
                <button type="button" className="wk-link-btn rv-ai-toggle" disabled={p.busy} onClick={() => p.onAiMark?.(p.ai === null)}>
                  {t(p.ai === null ? 'workReview.ai.mark' : 'workReview.ai.checked')}
                </button>
              )}
            </span>
          </div>
          {!ro && p.compose !== null && <Composer what={p.compose} busy={p.busy} onCancel={() => p.onCompose(null)} onSave={(text) => p.onDecide(p.compose === 'comment' ? 'comment' : 'revise', text)} />}
        </>
      )}
    </article>
  );
}

/** Das Feld für den Kommentar — in der Karte, Strg/Cmd+Enter speichert, Esc bricht ab. */
function Composer({ what, busy, onCancel, onSave }: { what: 'revise' | 'comment'; busy: boolean; onCancel: () => void; onSave: (text: string) => void }) {
  const t = useT();
  const [text, setText] = useState('');
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { ref.current?.focus(); }, []);
  const save = () => { if (what === 'comment' && text.trim() === '') return; onSave(text); };
  return (
    <form className="rv-compose" onSubmit={(e) => { e.preventDefault(); save(); }}>
      <label className="wk-field">
        <span>{t(`workReview.compose.${what}`)}</span>
        <textarea ref={ref} rows={3} value={text} placeholder={t('workReview.compose.placeholder')} onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); save(); }
            if (e.key === 'Escape') { e.preventDefault(); onCancel(); }
          }} />
      </label>
      <div className="rv-compose-row">
        <button type="submit" className="wk-btn" disabled={busy || (what === 'comment' && text.trim() === '')}>{t(`workReview.compose.save.${what}`)}</button>
        <button type="button" className="wk-link-btn" onClick={onCancel}>{t('workReview.compose.cancel')}</button>
        <span className="rv-compose-hint">{t('workReview.compose.hint')}</span>
      </div>
    </form>
  );
}

/* -- Was in einer Karte steht ------------------------------------------------------------------------------ */

function Field({ label, value }: { label: string; value: string }) {
  if (value.trim() === '') return null;
  return <div className="rv-field"><dt>{label}</dt><dd>{value}</dd></div>;
}

function Concepts({ ctx, marks, t }: { ctx: WorkCtx; marks: readonly NodeMark[]; t: T }) {
  if (marks.length === 0) return null;
  const label = (id: string) => entityLabel(id, ctx.work.knowledge, ctx.lens) ?? t('workReview.someEntry');
  return (
    <div className="rv-field rv-wide">
      <dt>{t('workReview.fields.concepts')}</dt>
      <dd>
        <ol className="rv-concepts">
          {marks.map((m, i) => (
            <li key={`${m.entry}-${i}`}>
              <span className={`course-word is-${m.role}`}>{label(m.entry)}</span>
              {' '}<span className="rv-meta">{tOr(`libraryKinds.markRoles.${m.role}`, m.role, undefined, t.lang)}{m.how === undefined ? '' : ` · ${tOr(`libraryKinds.markHow.${m.how}`, m.how, undefined, t.lang)}`}{m.note === undefined ? '' : ` — ${m.note}`}</span>
            </li>
          ))}
        </ol>
      </dd>
    </div>
  );
}

function ListField({ label, items }: { label: string; items: readonly ReactNode[] }) {
  if (items.length === 0) return null;
  return <div className="rv-field rv-wide"><dt>{label}</dt><dd><ul className="rv-list">{items.map((x, i) => <li key={i}>{x}</li>)}</ul></dd></div>;
}

/** Die Marke „von der KI verbessert, nicht geprüft" — mit den Feldern als Hinweis. */
export function AiMark({ fields, t, compact = false }: { fields: readonly string[]; t: T; compact?: boolean }) {
  const names = fields.map((f) => tOr(`workReview.fields.${f}`, f, undefined, t.lang)).join(', ');
  return (
    <span className={compact ? 'rv-ai-mark is-compact' : 'rv-ai-mark'} title={names === '' ? t('workReview.ai.hint') : t('workReview.ai.hintFields', { fields: names })}>
      <Icon name="star" />{compact ? <span className="rv-visually-hidden">{t('workReview.ai.badge')}</span> : t('workReview.ai.badge')}
    </span>
  );
}

/**
 * Das Gespräch mit der KI — 2026-12-13 zugeklappt (der Autor öffnet es, wenn er will): alle Notizen, die offenen
 * hervorgehoben; die Zeile sagt, wie viele noch offen sind.
 */
export function Notes({ thread, t }: { thread: readonly ThreadNote[]; t: T }) {
  if (thread.length === 0) return null;
  const open = thread.filter((n) => !n.done).length;
  return (
    <details className="rv-field rv-wide rv-history">
      <summary>
        {t('workReview.history', { count: thread.length })}
        {open > 0 && <span className="rv-meta"> · {t('workReview.historyOpen', { count: open })}</span>}
      </summary>
      <div>
        <ul className="rv-notes">
          {thread.map((n) => (
            <li key={n.id} className={`rv-note is-${n.by}${n.reply !== undefined ? ' is-reply' : ''}${n.done ? ' is-done' : ''}`}>
              <span className="rv-note-by">{t(n.by === 'ai' ? 'workReview.byAi' : 'workReview.byAuthor')}</span>{' '}
              {n.para !== undefined && <span className="rv-meta">{t('workReview.para', { n: n.para + 1 })} </span>}
              <span className="rv-note-text">{n.text}</span>
            </li>
          ))}
        </ul>
      </div>
    </details>
  );
}

/** Der Inhalt einer Karte für einen Knoten. */
export function NodeBody({ ctx, node }: { ctx: WorkCtx; node: WorkNode }) {
  const t = useT();
  const { model } = ctx.work;
  const target = targetOf(node);
  const budget = [
    target === null ? '' : t('workReview.budget.words', { count: target }),
    node.targetMinutes === null ? '' : t('workReview.budget.minutes', { count: node.targetMinutes }),
    node.targetPages === null ? '' : t('workReview.budget.pages', { count: node.targetPages })
  ].filter((s) => s !== '').join(' · ');
  const sources = node.sources.map((s) => {
    const src = s.source === '' ? undefined : ctx.store.get(s.source);
    return [src === undefined ? '' : ctx.store.title(src), s.locator, s.note].filter((x) => x !== '').join(', ');
  }).filter((s) => s !== '');
  const empty = node.purpose === '' && node.synopsis === '' && node.why === '' && node.brings === '' && node.marks.length === 0;
  return (
    <dl className="rv-fields">
      {empty && <p className="rv-empty">{t('workReview.onlyTitle')}</p>}
      <Field label={t('workReview.fields.purpose')} value={node.purpose} />
      <Field label={t('workReview.fields.synopsis')} value={node.synopsis} />
      <Field label={t('workReview.fields.why')} value={node.why} />
      <Field label={t('workReview.fields.brings')} value={node.brings} />
      <Field label={t('workReview.fields.role')} value={node.role === '' ? '' : roleLabel(model, node.role, t.lang)} />
      <Field label={t('workReview.fields.budget')} value={budget} />
      <Concepts ctx={ctx} marks={node.marks} t={t} />
      <ListField label={t('workReview.fields.sources')} items={sources} />
      <Notes thread={node.thread} t={t} />
    </dl>
  );
}

const WHOLE_EDIT = ['description', 'audience', 'purpose', 'synopsis', 'approach'] as const;

/** Das Ganze bearbeiten — nur auf Wunsch („Bearbeiten"), gespeichert von selbst über das Formular des Projekts. */
export function WholeEditor({ ctx }: { ctx: WorkCtx }) {
  const t = useT();
  const d = ctx.project.data;
  return (
    <div className="rv-whole-edit">
      {WHOLE_EDIT.map((k) => (
        <label key={k} className="wk-field">
          <span>{t(`workReview.fields.${k}`)}</span>
          <textarea rows={k === 'description' || k === 'approach' ? 4 : 2} value={str(d, k)} onChange={(e) => ctx.setProject({ [k]: e.target.value })} />
        </label>
      ))}
    </div>
  );
}

/** Der Inhalt der Karte des Ganzen. */
export function WholeBody({ ctx, data }: { ctx: WorkCtx; data: EntryData }) {
  const t = useT();
  return (
    <dl className="rv-fields">
      <Field label={t('workReview.fields.description')} value={str(data, 'description')} />
      <Field label={t('workReview.fields.audience')} value={str(data, 'audience')} />
      <Field label={t('workReview.fields.purpose')} value={str(data, 'purpose')} />
      <Field label={t('workReview.fields.synopsis')} value={str(data, 'synopsis')} />
      <Field label={t('workReview.fields.approach')} value={str(data, 'approach')} />
      <Concepts ctx={ctx} marks={ctx.work.model.wholeMarks} t={t} />
      <Notes thread={readThread(data)} t={t} />
    </dl>
  );
}
