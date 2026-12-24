/**
 * Ein Formular, wie es der Mensch sieht — mit seinem Aufbau und seiner Logik
 * (0043).
 *
 * <b>Rein zeichnend.</b> Was gezeigt wird, entscheidet `evaluate` in
 * `formDesign.ts`; hier wird nur gezeichnet, was dabei herauskam. So lässt
 * sich dieselbe Auswertung im Editor als Vorschau benutzen, ohne dass sie
 * zweimal geschrieben steht.
 *
 * <b>Seiten und Reiter entstehen aus Nachbarn.</b> Stehen mehrere Gruppen der
 * Art „page" hintereinander, sind sie ein Blätterwerk: eine nach der anderen,
 * und die nächste geht erst auf, wenn die sichtbaren Pflichtfragen der
 * vorigen beantwortet sind. Stehen mehrere „tab" hintereinander, sind sie
 * Reiter: alle zugleich erreichbar. Eine „group" ist eine Überschrift über
 * ihren Fragen. Alle drei liegen ineinander, so tief man will.
 */

import { useState, type ReactNode } from 'react';

import { useT } from '../core/i18n';

import { consentGiven, consentValue, isYes, YES, type OpenField } from './form';
import { MoreText } from './FormInfo';
import { missingIn, type GroupItem, type LayoutItem, type Outcome } from './formDesign';
import { peselDigits, peselValid } from './pesel';
import { Phones } from './Phones';
import { PostalInput } from '../registry/PostalInput';
import { Marker } from '../ui/useMarker';

interface FlowProps {
  readonly items: readonly LayoutItem[];
  readonly fields: ReadonlyMap<string, OpenField>;
  readonly answers: Readonly<Record<string, string>>;
  readonly outcome: Outcome;
  readonly onAnswer: (fieldId: string, value: string) => void;
}

/** Ist diese Frage gerade Pflicht — von sich aus oder durch die Logik? */
export const isRequired = (fields: ReadonlyMap<string, OpenField>, outcome: Outcome) =>
  (fieldId: string): boolean => fields.get(fieldId)?.isRequired === true || outcome.required.has(fieldId);

/** Eine Liste — und darin die Läufe von Seiten und Reitern zusammengefasst. */
export function FormFlow(props: FlowProps) {
  const { items, outcome } = props;
  const t = useT();
  const visible = items.filter((item) => !outcome.hidden.has(item.id));

  /* 2026-12-04 — Zustimmungen hintereinander (ab zwei): mit einem Kästchen „allen zustimmen" davor (`ConsentRun`). */
  const isConsent = (item: LayoutItem): boolean => { const f = item.type === 'field' ? props.fields.get(item.id) : undefined; return f?.kind === 'consent' && f.label !== null; };
  const runs: (LayoutItem | { run: 'page' | 'tab'; groups: GroupItem[] } | { consents: string[] })[] = [];
  for (const item of visible) {
    const last = runs[runs.length - 1];
    if (isConsent(item)) {
      if (last !== undefined && 'consents' in last) last.consents.push(item.id);
      else runs.push({ consents: [item.id] });
      continue;
    }
    if (item.type === 'group' && (item.kind === 'page' || item.kind === 'tab')) {
      if (last !== undefined && 'run' in last && last.run === item.kind) last.groups.push(item);
      else runs.push({ run: item.kind, groups: [item] });
    } else {
      runs.push(item);
    }
  }

  return (
    <>
      {runs.map((one) => {
        if ('consents' in one) {
          return one.consents.length >= 2
            ? <ConsentRun key={`consents-${one.consents[0]}`} {...props} ids={one.consents} />
            : <FieldRow key={one.consents[0]} {...props} fieldId={one.consents[0]!} />;
        }
        if ('run' in one) {
          return one.run === 'page'
            ? <Pager key={`pages-${one.groups[0].id}`} {...props} pages={one.groups} />
            : <Tabs key={`tabs-${one.groups[0].id}`} {...props} tabs={one.groups} />;
        }

        if (one.type === 'field') return <FieldRow key={one.id} {...props} fieldId={one.id} />;

        if (one.type === 'text') {
          if (one.text.trim() === '') return null;
          /* 0087 — eine Erklärung zum Unterschreiben: lesen, nicht ankreuzen; unterschrieben wird auf dem Ausdruck. */
          return one.sign === true ? (
            <div className="wk-form-sign" key={one.id}>
              <p>{one.text}</p>
              <span className="wk-hint">{t('forms.flow.signHint')}</span>
            </div>
          ) : (
            <MoreText key={one.id} text={one.text} />
          );
        }

        return (
          <fieldset className="wk-form-group" key={one.id}>
            {one.title.trim() !== '' && <legend>{one.title}</legend>}
            <FormFlow {...props} items={one.items} />
          </fieldset>
        );
      })}
    </>
  );
}

/**
 * 2026-12-04 — MEHRERE ZUSTIMMUNGEN: ein Kästchen „Ich stimme allen zu" setzt jede einzeln (mit IHREM Wortlaut,
 * `consentValue`); jede bleibt darunter für sich an- und abwählbar — eine freiwillige muss man nicht mitnehmen.
 */
function ConsentRun(props: FlowProps & { ids: readonly string[] }) {
  const { ids, fields, answers, onAnswer } = props;
  const t = useT();
  const all = ids.every((id) => consentGiven(answers[id] ?? ''));
  const setAll = (on: boolean) => {
    for (const id of ids) {
      const f = fields.get(id);
      if (f === undefined || f.label === null) continue;
      onAnswer(id, on ? consentValue(f.help ?? f.label) : '');
    }
  };
  return (
    <div className="wk-consent-run" data-consents={ids.length}>
      <label className="wk-check wk-consent-all">
        <input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} data-consent-all="" />
        <strong>{t('forms.flow.acceptAll')}</strong>
      </label>
      <div className="wk-consent-list">
        {ids.map((id) => <FieldRow key={id} {...props} fieldId={id} />)}
      </div>
    </div>
  );
}

/**
 * 0083 — EINE ZUSTIMMUNG: das Kästchen und ihr Name; 2026-12-04 der GANZE Wortlaut (die Podpowiedź der Frage) hinter
 * „Treść" — einen Klick entfernt, nicht weg. Angekreuzt trägt die Antwort genau diesen Wortlaut (`consentValue`): ändert die
 * Kanzlei später den Text, bleibt nachweisbar, wozu DIESER Mensch ja sagte. „Wymagane" heisst: ohne sie geht das Formular nicht ab.
 */
function ConsentRow({ f, label, required, value, set, messages }: { f: OpenField; label: string; required: boolean; value: string; set: (v: string) => void; messages: ReactNode }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const statement = f.help ?? f.label ?? '';
  return (
    <div className={f.isHalfWidth ? 'wk-field wk-field-half wk-consent' : 'wk-field wk-consent'} data-consent={f.fieldId}>
      <div className="wk-consent-line">
        <label className="wk-check wk-consent-row">
          <input type="checkbox" checked={consentGiven(value)} onChange={(e) => set(e.target.checked ? consentValue(statement) : '')} />
          <strong>{label}{required && ' *'}</strong>
        </label>
        {f.help !== null && (
          <button type="button" className="wk-link-btn wk-consent-read" aria-expanded={open} onClick={() => setOpen((was) => !was)}>
            {open ? t('forms.flow.readLess') : t('forms.flow.readConsent')}
          </button>
        )}
      </div>
      {open && f.help !== null && <span className="wk-consent-text">{f.help}</span>}
      {messages}
    </div>
  );
}

/**
 * SEITEN: eine nach der anderen.
 *
 * <b>Zurück geht immer, vor nur mit erfüllter Seite.</b> „Erfüllt" heisst: jede
 * SICHTBARE Pflichtfrage darin hat eine Antwort — auch die, die erst die Logik
 * zur Pflicht gemacht hat. Was die Logik verborgen hat, hält niemanden auf.
 */
function Pager(props: FlowProps & { pages: readonly GroupItem[] }) {
  const { pages, fields, answers, outcome } = props;
  const [at, setAt] = useState(0);
  const t = useT();

  const need = isRequired(fields, outcome);
  const open = pages.map((page) => missingIn(page.items, need, answers, outcome));
  const now = Math.min(at, pages.length - 1);
  const page = pages[now];

  /* Eine Seite ist erreichbar, wenn alle davor erfüllt sind. */
  const reachable = (i: number) => open.slice(0, i).every((m) => m.length === 0);

  return (
    <section className="wk-form-pages">
      <ol className="wk-form-steps">
        {pages.map((one, i) => (
          <li key={one.id}>
            <button
              type="button"
              className={i === now ? 'wk-form-step wk-form-step-on' : 'wk-form-step'}
              aria-current={i === now ? 'step' : undefined}
              disabled={i !== now && !reachable(i)}
              onClick={() => setAt(i)}
            >
              {one.title.trim() === '' ? t('forms.flow.page', { n: i + 1 }) : one.title}
            </button>
          </li>
        ))}
      </ol>

      <FormFlow {...props} items={page.items} />

      <div className="wk-actions">
        {now > 0 && (
          <button type="button" className="wk-link-btn" onClick={() => setAt(now - 1)}>{t('common.back')}</button>
        )}
        {now < pages.length - 1 && (
          <button
            type="button" className="wk-btn"
            disabled={open[now].length > 0}
            onClick={() => setAt(now + 1)}
          >
            {t('common.next')}
          </button>
        )}
        {open[now].length > 0 && now < pages.length - 1 && (
          <span className="wk-blocker">
            {t('forms.flow.first', { list: open[now].map((id) => outcome.labels.get(id) ?? fields.get(id)?.label ?? t('forms.flow.field')).join(', ') })}
          </span>
        )}
      </div>
    </section>
  );
}

/** REITER: alle zugleich — wer will, springt; ein Punkt zeigt, wo noch etwas fehlt. */
function Tabs(props: FlowProps & { tabs: readonly GroupItem[] }) {
  const { tabs, fields, answers, outcome } = props;
  const [at, setAt] = useState(0);
  const now = Math.min(at, tabs.length - 1);
  const need = isRequired(fields, outcome);
  const t = useT();

  return (
    <section className="wk-form-tabs">
      <div className="wk-tabs mo-bar" role="tablist">
        {tabs.map((tab, i) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={i === now}
            className={i === now ? 'wk-tab wk-tab-on' : 'wk-tab'}
            onClick={() => setAt(i)}
          >
            {tab.title.trim() === '' ? t('forms.flow.tab', { n: i + 1 }) : tab.title}
            {missingIn(tab.items, need, answers, outcome).length > 0 && <span className="wk-form-dot" aria-label={t('forms.flow.tabMissing')}> •</span>}
          </button>
        ))}
        <Marker on={now} />
      </div>

      <FormFlow {...props} items={tabs[now].items} />
    </section>
  );
}

/** Eine Frage — mit dem Namen, den die Logik ihr gibt, und den Hinweisen darunter. */
function FieldRow({ fieldId, fields, answers, outcome, onAnswer }: FlowProps & { fieldId: string }) {
  const f = fields.get(fieldId);
  const t = useT();
  if (f === undefined) return null;

  const value = answers[fieldId] ?? '';
  const label = outcome.labels.get(fieldId) ?? f.label ?? t('forms.card.sealed');
  const required = f.isRequired || outcome.required.has(fieldId);
  const set = (next: string) => onAnswer(fieldId, next);
  const messages = (outcome.messages.get(fieldId) ?? []).map((text, i) => <span className="wk-form-msg" key={i}>{text}</span>);

  /*
   * 0071 — EINE ADRESSE in Teilen, mit Vorschlägen. Gespeichert wird die
   * Zeile wie bisher; die Teile machen sie vergleichbar (Kolęda, Verzeichnis).
   */
  if (f.identityRole === 'address' && f.label !== null && f.kind !== 'text' && f.kind !== 'choice') {
    return (
      <div className={f.isHalfWidth ? 'wk-field wk-field-half' : 'wk-field'}>
        <span>{label}{required && ' *'}</span>
        <PostalInput value={value} onChange={set} />
        {f.help !== null && <span className="wk-hint">{f.help}</span>}
        {messages}
      </div>
    );
  }

  /*
   * 0083 — EINE ZUSTIMMUNG: das Kästchen, der Name fett, darunter der GANZE
   * Wortlaut (die Podpowiedź der Frage) — gelesen wird, bevor angekreuzt wird.
   * Angekreuzt trägt die Antwort genau diesen Wortlaut (`consentValue`): ändert
   * die Kanzlei später den Text, bleibt nachweisbar, wozu DIESER Mensch ja sagte.
   * „Wymagane" heisst: ohne sie geht das Formular nicht ab.
   */
  if (f.kind === 'consent' && f.label !== null) {
    return <ConsentRow f={f} label={label} required={required} value={value} set={set} messages={messages} />;
  }

  /*
   * 0077 — „TAK / NIE" IST EIN KÄSTCHEN. Bis hierher war diese Frage ein
   * Textfeld: man tippte „tak" — oder „Tak", „x", „jest". Angekreuzt trägt sie
   * `YES`, sonst nichts; was früher getippt wurde, liest `isYes` duldsam.
   * „Wymagane" heisst hier: muss angekreuzt sein (eine Zustimmung).
   */
  if (f.kind === 'checkbox' && f.label !== null) {
    return (
      <div className={f.isHalfWidth ? 'wk-field wk-field-half' : 'wk-field'}>
        <label className="wk-check">
          <input type="checkbox" checked={isYes(value)} onChange={(e) => set(e.target.checked ? YES : '')} />
          <span>{label}{required && ' *'}</span>
        </label>
        {f.help !== null && <span className="wk-hint">{f.help}</span>}
        {messages}
      </div>
    );
  }

  return (
    <label className={f.isHalfWidth ? 'wk-field wk-field-half' : 'wk-field'}>
      <span>{label}{required && ' *'}</span>

      {f.label === null ? (
        <p className="wk-card-muted">{t('forms.flow.unreadable')}</p>
      ) : f.kind === 'text' ? (
        <textarea rows={4} value={value} onChange={(e) => set(e.target.value)} />
      ) : f.kind === 'choice' ? (
        <select value={value} onChange={(e) => set(e.target.value)}>
          <option value="">—</option>
          {f.options.map((o) => <option key={o} value={o}>{o}</option>)}
        </select>
      ) : f.kind === 'pesel' ? (
        /*
         * 0083 — ELF ZIFFERN, mit Prüfziffer. Gesagt wird es, sobald elf
         * dastehen (oder mehr) — nicht beim Tippen der dritten.
         */
        <>
          <input
            inputMode="numeric" autoComplete="off" maxLength={13} value={value}
            onChange={(e) => set(peselDigits(e.target.value))}
          />
          {value.length >= 11 && !peselValid(value) && (
            <span className="wk-form-msg">{t('forms.flow.peselWrong')}</span>
          )}
        </>
      ) : f.kind === 'phone' ? (
        /*
         * Eine Nummer wird zum Plättchen, sobald sie fertig ist — und das `+48`
         * schreibt die Maschine. Mehrere Nummern in einem Feld sind der
         * Normalfall, nicht die Ausnahme: Mutter, Vater, Kind.
         */
        <Phones value={value} onChange={set} />
      ) : (
        <input
          type={f.kind === 'date' ? 'date' : f.kind === 'number' ? 'number' : f.kind === 'email' ? 'email' : 'text'}
          value={value}
          onChange={(e) => set(e.target.value)}
        />
      )}

      {f.help !== null && <span className="wk-hint">{f.help}</span>}

      {messages}
    </label>
  );
}

