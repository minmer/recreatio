/**
 * 0170 — "NO NEW CONVERSATION" to be seen: the question before it is made (`RuleDialog`), what stands in the window and on the page of a
 * person (`PersonActions`), lifting it (`askLift`). What it does: `contactRules.ts` and the service.
 */

import { useState, type ReactNode } from 'react';

import { t as tNow, useT } from '../core/i18n';
import { WorkspaceError } from '../core/session';
import type { PersonFrom, PersonRef } from '../people/refs';
import { refKey } from '../people/refs';
import { closeSheet } from '../people/personStore';
import { ask, toast } from '../ui/dialogs';
import { later } from '../ui/later';
import { Modal } from '../ui/Modal';
import { CHATS_CHANGED } from './chat';
import type { MenuItem } from './ChatKit';
import { liftRules, makeRule, maybeShared, rulesOn, useContactRules, type RuleTarget } from './contactRules';
import { rulesPath } from './RuleWay';

const ReportDialog = later(() => import('../reports/ReportDialog').then((m) => m.ReportDialog), null);

const said = (e: unknown): string => (e instanceof WorkspaceError && e.message !== '' ? e.message : tNow('contactRules.failed'));

/** Asked once more, because nobody should lift it by a wrong tap. */
export async function askLift(ids: readonly string[], name: string | null): Promise<boolean> {
  const yes = await ask({
    title: tNow('contactRules.liftAsk', { name: name ?? tNow('contactRules.noName') }), body: tNow('contactRules.liftBody'), confirm: tNow('contactRules.liftYes')
  });
  if (!yes) return false;
  try {
    await liftRules(ids);
    window.dispatchEvent(new Event(CHATS_CHANGED));
    toast(tNow('contactRules.lifted'), { kind: 'ok' });
    return true;
  } catch (e) {
    toast(said(e), { kind: 'error' });
    return false;
  }
}

export function RuleDialog({ target, leaders = false, onClose, onMade }: {
  target: RuleTarget;
  /** The conversation of a group with one person: others who lead the group go on reading it. */
  leaders?: boolean;
  onClose: () => void;
  onMade?: () => void;
}) {
  const t = useT();
  const rules = useContactRules();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);

  const make = async () => {
    setBusy(true);
    setFailed(null);
    try {
      await makeRule(target);
      window.dispatchEvent(new Event(CHATS_CHANGED));
      toast(t('contactRules.made'), { kind: 'ok' });
      onClose();
      onMade?.();
    } catch (e) {
      setFailed(said(e));
      setBusy(false);
    }
  };

  return (
    <Modal title={target.name === '' ? t('contactRules.askUnnamed') : t('contactRules.askTitle', { name: target.name })} onClose={onClose}>
      <div className="wk-form" data-rule-dialog="">
        <p>{t('contactRules.what')}</p>
        <p>{t('contactRules.quiet')}</p>
        <p>{t('contactRules.groups')}{leaders && <> {t('contactRules.leaders')}</>}</p>
        {maybeShared(target) && <p data-rule-shared="">{t('contactRules.shared')}</p>}
        {rules?.several === true && <p data-rule-several="">{t('contactRules.several')}</p>}
        <p>{t('contactRules.where')}</p>
        {failed !== null && <p className="wk-error" role="alert">{failed}</p>}
        <div className="wk-actions">
          <button type="button" className="wk-btn wk-btn-quiet" disabled={busy} onClick={onClose}>{t('common.cancel')}</button>
          <button type="button" className="wk-btn" disabled={busy} data-rule-make="" onClick={() => void make()}>
            {busy ? t('contactRules.making') : t('contactRules.make')}
          </button>
        </div>
      </div>
    </Modal>
  );
}

/**
 * In a conversation with exactly one human: the two entries of its menu, whether a rule of mine stands, and the windows behind them.
 * `them`: `null` where there is nobody in particular (a group, an office with several people, my notes).
 */
export function useAboutPerson(them: RuleTarget | null, options: { readonly leaders?: boolean; readonly onMade?: () => void } = {}): {
  readonly items: readonly MenuItem[]; readonly stands: boolean; readonly view: ReactNode;
  /** Whom the delete window may ask about: nobody while a rule stands already, or before 0170. */
  readonly atRemove: RuleTarget | null;
} {
  const t = useT();
  const rules = useContactRules();
  const [open, setOpen] = useState<'rule' | 'report' | null>(null);
  const first = them?.refs[0];
  if (rules === null || !rules.ready || them === null || first === undefined) return { items: [], stands: false, atRemove: null, view: null };

  const standing = rulesOn(rules.rules, [...(them.chatId == null ? [] : [`chat:${them.chatId}`]), ...them.refs.map(refKey)]);
  const name = them.name === '' ? null : them.name;
  return {
    stands: standing.length > 0,
    atRemove: standing.length > 0 ? null : them,
    items: [
      standing.length > 0
        ? { label: t('contactRules.actionLift'), icon: 'ban' as const, onSelect: () => void askLift(standing.map((r) => r.id), name) }
        : { label: t('contactRules.action'), icon: 'ban' as const, onSelect: () => setOpen('rule') },
      { label: t('contactRules.report'), icon: 'alert' as const, onSelect: () => setOpen('report') }
    ],
    view: (
      <>
        {open === 'rule' && <RuleDialog target={them} leaders={options.leaders} onClose={() => setOpen(null)} onMade={options.onMade} />}
        {open === 'report' && <ReportDialog what={{ itemKind: first.kind === 'seat' ? 'seat' : 'person', itemId: first.id, title: name }} onClose={() => setOpen(null)} />}
      </>
    )
  };
}

/**
 * At the end of the window and of the page of a person. Not before others (a class, a live lesson, a presentation): whom I want no
 * conversation with is nobody else's business. Nothing here for my own person.
 */
export function PersonActions({ refs, name, own, from }: { refs: readonly PersonRef[]; name: string | null; own: boolean; from?: PersonFrom | null }) {
  const t = useT();
  const rules = useContactRules();
  const [open, setOpen] = useState<'rule' | 'report' | null>(null);
  const known = refs.filter((r) => r.kind === 'person' || r.kind === 'seat');
  if (rules === null || !rules.ready || own || known.length === 0 || (from !== undefined && from !== null)) return null;

  const standing = rulesOn(rules.rules, known.map(refKey));
  const target: RuleTarget = { name: name ?? '', refs: known };
  const first = known[0]!;

  return (
    <section className="wk-side-section" data-person-actions="">
      <h3 className="wk-h3">{t('contactRules.section')}</h3>
      {standing.length > 0 && (
        <p className="wk-side-quiet" data-rule-stands="">
          {t('contactRules.stands')} <a className="wk-link" href={rulesPath()} onClick={closeSheet}>{t('contactRules.toList')}</a>
        </p>
      )}
      <div className="wk-side-actions">
        {standing.length > 0
          ? <button type="button" className="wk-btn wk-btn-line wk-btn-small" data-rule-lift="" onClick={() => void askLift(standing.map((r) => r.id), name)}>{t('contactRules.actionLift')}</button>
          : <button type="button" className="wk-btn wk-btn-line wk-btn-small" data-rule-ask="" onClick={() => setOpen('rule')}>{t('contactRules.action')}</button>}
        <button type="button" className="wk-btn wk-btn-line wk-btn-small" data-person-report="" onClick={() => setOpen('report')}>{t('contactRules.report')}</button>
      </div>
      {open === 'rule' && <RuleDialog target={target} onClose={() => setOpen(null)} />}
      {open === 'report' && <ReportDialog what={{ itemKind: first.kind === 'seat' ? 'seat' : 'person', itemId: first.id, title: name }} onClose={() => setOpen(null)} />}
    </section>
  );
}
