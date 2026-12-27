/**
 * „Druk" — der Bogen einer Woche mit den Intentionen.
 *
 * <b>0163 — was abgesagt ist, entscheidet die Kanzlei je Messe.</b> Der Bogen
 * nennt eine abgesagte Messe als abgesagt; hier stehen die abgesagten der
 * gewählten Tage, und ein Häkchen nimmt eine ganz vom Blatt.
 */

import { useCallback, useEffect, useRef, useState } from 'react';

import { setOccurrence } from '../calendar/calendar';
import { useT } from '../core/i18n';
import { WorkspaceError } from '../core/session';
import { dayLabel, hour, isMass, loadPlan, type PublicMass } from './mass';
import { printIntentions, sheetWeek } from './sheet';

/* -- Der Bogen ------------------------------------------------------------- */

const massKey = (mass: PublicMass): string => `${mass.itemId}-${mass.occurrenceAt}`;

export function PrintSheet({ calendarId, onChanged }: { calendarId: string; onChanged?: () => void }) {
  const t = useT();
  const [week, setWeek] = useState(() => sheetWeek(new Date()));
  const [failed, setFailed] = useState<string | null>(null);

  /* Die abgesagten Messen der gewählten Tage — aus demselben Plan, aus dem der Bogen kommt. */
  const [off, setOff] = useState<readonly PublicMass[]>([]);
  const [saving, setSaving] = useState<string | null>(null);
  const asked = useRef(0);

  const look = useCallback(async () => {
    const mine = ++asked.current;
    const start = new Date(`${week.from}T00:00:00`);
    const end = new Date(`${week.to}T23:59:59`);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) { setOff([]); return; }

    /* Ohne Netz oder bei einem zu langen Zeitraum: keine Liste. Der Druck selbst sagt, was fehlt. */
    const found = await loadPlan(calendarId, start, end, true).then((plan) => plan.masses, () => []);
    if (mine === asked.current) setOff(found.filter((m) => isMass(m) && m.skipped === true && m.offPaper !== undefined));
  }, [calendarId, week.from, week.to]);

  useEffect(() => { void look(); }, [look]);

  const choose = async (mass: PublicMass, offPaper: boolean) => {
    setFailed(null);
    setSaving(massKey(mass));
    try {
      await setOccurrence(mass.itemId, mass.occurrenceAt, { offPaper });
      setOff((now) => now.map((m) => (massKey(m) === massKey(mass) ? { ...m, offPaper } : m)));
      onChanged?.();
    } catch (e) {
      setFailed(e instanceof WorkspaceError ? e.message : t('masses.print.choiceFailed'));
    } finally {
      setSaving(null);
    }
  };

  const print = async () => {
    setFailed(null);

    try {
      const start = new Date(`${week.from}T00:00:00`);
      const end = new Date(`${week.to}T23:59:59`);

      /*
       * Frisch geholt und nicht aus dem Fenster genommen: das Blatt geht an die
       * Wand und soll den Stand von jetzt zeigen, nicht den von vorhin. Und aus
       * dem ÖFFENTLICHEN Plan — genau das, was auch vorgelesen wird.
       */
      const found = await loadPlan(calendarId, start, end, true);
      if (!printIntentions(found.masses, start, end, t.lang)) {
        setFailed(t('masses.print.blocked'));
      }
    } catch (e) {
      setFailed(e instanceof WorkspaceError ? e.message : t('masses.print.failed'));
    }
  };

  return (
    <section className="wk-form">
      <h4 className="wk-h2">{t('masses.print.title')}</h4>

      <div className="wk-mo-top">
        <label className="wk-field">
          <span>{t('common.from')}</span>
          <input
            type="date" value={week.from}
            onChange={(e) => setWeek({ ...week, from: e.target.value })}
          />
        </label>

        <label className="wk-field">
          <span>{t('common.to')}</span>
          <input
            type="date" value={week.to}
            onChange={(e) => setWeek({ ...week, to: e.target.value })}
          />
        </label>
      </div>

      <p className="wk-hint">
        {t('masses.print.hint')}
      </p>

      {off.length > 0 && (
        <fieldset className="wk-field wk-mo-off">
          <legend>{t('masses.print.cancelledTitle')}</legend>
          {off.map((mass) => (
            <label key={massKey(mass)} className="wk-check">
              <input type="checkbox" checked={mass.offPaper === true} disabled={saving !== null}
                onChange={(e) => void choose(mass, e.target.checked)} />
              <span>
                {t('masses.print.leaveOut', { when: `${dayLabel(mass.startsAt, new Date(), t.lang)} ${hour(mass.startsAt)}` })}
                {(mass.title ?? '') === '' ? '' : ` (${mass.title})`}
              </span>
            </label>
          ))}
        </fieldset>
      )}

      {failed !== null && <p className="wk-error">{failed}</p>}

      <div className="wk-actions">
        <button type="button" className="wk-btn" onClick={() => void print()}>
          {t('masses.print.print')}
        </button>

        <button
          type="button"
          className="wk-link-btn"
          onClick={() => {
            const next = new Date(`${week.from}T00:00:00`);
            next.setDate(next.getDate() + 7);
            setWeek(sheetWeek(next));
          }}
        >
          {t('masses.print.nextWeek')}
        </button>
      </div>
    </section>
  );
}
