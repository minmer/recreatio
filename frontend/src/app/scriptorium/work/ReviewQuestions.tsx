/**
 * FRAGEN UND ENTSCHEIDUNGEN (2026-12-13) — ein eigener Abschnitt der Durchsicht, nicht mehr in den Karten: die offenen
 * Fragen der KI und die festgehaltenen Entscheidungen des Bereichs (der Knoten und alles darunter; im Ganzen auch das
 * Ganze), in Lesereihenfolge nach Stück geordnet, damit der Autor sie schnell durchgeht. Offene Fragen stehen offen da,
 * jede mit „Antworten" (die Antwort geht als Notiz ins Gespräch, die Frage ist erledigt — `answerPatch`); die
 * Entscheidungen sind schon getroffen und darum zugeklappt.
 */

import { useMemo, useState } from 'react';

import { useT } from '../../core/i18n';
import { WorkspaceError } from '../../core/session';
import { str } from '../../library/libraryKinds';
import { toast } from '../../ui/dialogs';
import { linear, patchNode, pathOf, readDecisions, readQuestions, type Decision, type WorkNode } from './workModel';
import { answerPatch } from './workTurn';
import { pathKeyOf, type WorkCtx } from './WorkView';

interface Group {
  /** Die Kennung des Knotens, oder `whole`. */
  readonly id: string;
  readonly number: string;
  readonly title: string;
  readonly questions: readonly string[];
  readonly decisions: readonly Decision[];
}

/** Die Gruppen eines Bereichs: das Ganze (nur ohne Knoten im Bereich), dann der Knoten und alles darunter, in Lesereihenfolge. */
export function questionGroups(ctx: WorkCtx, scopeId: string | null, wholeId: string): Group[] {
  const { model } = ctx.work;
  const inside = new Set<string>();
  const scope = scopeId === null ? undefined : model.nodes.get(scopeId);
  if (scope !== undefined) {
    const walk = (n: WorkNode) => { inside.add(n.id); n.children.forEach(walk); };
    walk(scope);
  }
  const out: Group[] = [];
  if (scopeId === null) {
    const d = ctx.project.data;
    const questions = readQuestions(d).filter((q) => !q.done).map((q) => q.text);
    const decisions = readDecisions(d);
    if (questions.length > 0 || decisions.length > 0) out.push({ id: wholeId, number: '', title: str(d, 'title'), questions, decisions });
  }
  const placed = [...linear(model, pathOf(model, pathKeyOf(ctx)))].sort((a, b) => a.pos - b.pos);
  for (const p of placed) {
    if (scopeId !== null && !inside.has(p.node.id)) continue;
    const questions = p.node.questions.filter((q) => !q.done).map((q) => q.text);
    if (questions.length === 0 && p.node.decisions.length === 0) continue;
    out.push({ id: p.node.id, number: p.number, title: p.node.title, questions, decisions: p.node.decisions });
  }
  return out;
}

export function QuestionsBox({ ctx, scopeId, wholeId, shown, onShow }: {
  ctx: WorkCtx;
  scopeId: string | null;
  wholeId: string;
  /** Die Karten, die gerade in der Schlange stehen (dorthin springt der Titel, sonst öffnet er den Knoten). */
  shown: ReadonlySet<string>;
  onShow: (id: string) => void;
}) {
  const t = useT();
  const rev = ctx.store.revision;
  const groups = useMemo(() => questionGroups(ctx, scopeId, wholeId),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [ctx.work, ctx.project, rev, scopeId, wholeId]);
  const [answering, setAnswering] = useState<{ id: string; question: string } | null>(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const asked = groups.filter((g) => g.questions.length > 0);
  const decided = groups.filter((g) => g.decisions.length > 0);
  if (groups.length === 0) return null;
  const openCount = asked.reduce((s, g) => s + g.questions.length, 0);
  const decisionCount = decided.reduce((s, g) => s + g.decisions.length, 0);

  const save = async (id: string, question: string, note: string) => {
    if (ctx.readOnly) return;
    setBusy(true);
    try {
      if (id === wholeId) ctx.setProject(answerPatch(ctx.project.data, question, note));
      else {
        const entry = ctx.store.get(id);
        if (entry !== undefined) await ctx.store.save(patchNode(entry, answerPatch(entry.data, question, note)));
      }
      setAnswering(null);
      setText('');
    } catch (e) {
      toast(e instanceof WorkspaceError ? e.message : t('workReview.saveFailed'), { kind: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const head = (g: Group) => {
    const label = `${g.number} ${g.title || t('workReview.untitled')}`.trim();
    return shown.has(g.id)
      ? <button type="button" className="wk-link-btn rv-qd-head" onClick={() => onShow(g.id)}>{label}</button>
      : <a className="rv-qd-head" href={ctx.href('przeglad', g.id === wholeId ? '~' : g.id)}>{label}</a>;
  };

  return (
    <section className="rv-qd" aria-label={t('workReview.qd.label')}>
      <h3 className="rv-qd-title">{t('workReview.qd.title')}</h3>
      {asked.length === 0 ? (
        <p className="wk-note">{t('workReview.qd.noQuestions')}</p>
      ) : (
        <div className="rv-qd-questions">
          <p className="rv-meta">{t('workReview.qd.open', { count: openCount })}</p>
          {asked.map((g) => (
            <div key={g.id} className="rv-qd-group">
              {head(g)}
              <ul className="rv-list">
                {g.questions.map((q, i) => {
                  const on = answering !== null && answering.id === g.id && answering.question === q;
                  return (
                    <li key={`${i}-${q}`}>
                      <span>{q}</span>
                      {!ctx.readOnly && !on && (
                        <>{' '}<button type="button" className="wk-link-btn" onClick={() => { setAnswering({ id: g.id, question: q }); setText(''); }}>{t('workReview.qd.answer')}</button></>
                      )}
                      {on && (
                        <form className="rv-compose" onSubmit={(e) => { e.preventDefault(); void save(g.id, q, text); }}>
                          <label className="wk-field">
                            <span>{t('workReview.qd.answerLabel')}</span>
                            <textarea rows={2} value={text} autoFocus onChange={(e) => setText(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); void save(g.id, q, text); }
                                if (e.key === 'Escape') { e.preventDefault(); setAnswering(null); }
                              }} />
                          </label>
                          <div className="rv-compose-row">
                            <button type="submit" className="wk-btn" disabled={busy}>{t(text.trim() === '' ? 'workReview.qd.done' : 'workReview.qd.save')}</button>
                            <button type="button" className="wk-link-btn" onClick={() => setAnswering(null)}>{t('workReview.compose.cancel')}</button>
                            <span className="rv-compose-hint">{t('workReview.qd.hint')}</span>
                          </div>
                        </form>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      )}
      {decided.length > 0 && (
        <details className="rv-qd-decisions">
          <summary>{t('workReview.qd.decisions', { count: decisionCount })}</summary>
          {decided.map((g) => (
            <div key={g.id} className="rv-qd-group">
              {head(g)}
              <ul className="rv-list">
                {g.decisions.map((d, i) => <li key={i}>{d.why === '' ? d.text : t('workReview.decision', { text: d.text, why: d.why })}</li>)}
              </ul>
            </div>
          ))}
        </details>
      )}
    </section>
  );
}
