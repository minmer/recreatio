/**
 * 0083 — DO PODPISU: das Ausgefüllte als Blatt, das man ausdruckt und mit der
 * Hand unterschreibt.
 *
 * <b>Warum Papier.</b> Ein Häkchen auf einer Webseite ist keine Unterschrift
 * eines Elternteils: niemand kann zeigen, wer an der Tastatur sass — keine
 * Schule, keine Pfarrei, kein Versicherer nimmt es als solche. Für einen
 * Minderjährigen unterschreibt der gesetzliche Vertreter (k.c. Art. 17), und
 * das auf Papier. Das Formular sagt am Formular, WANN (`after.paper`: immer,
 * oder wenn eine bestimmte Zustimmung angekreuzt ist — etwa die der Eltern,
 * die nur Minderjährige sehen).
 *
 * <b>Gedruckt wird, was gespeichert ist</b> — die Antworten, die eben
 * hinausgingen, die aus dem eigenen Link, die der Kanzlei. Ein Blatt, das vom
 * gespeicherten Stand abwiche, wäre schlimmer als keines. Die Zustimmungen
 * stehen mit IHREM Wortlaut darauf (dem in der Antwort), nicht mit dem, den die
 * Frage heute hat.
 *
 * <b>Ein Blatt A4.</b> Daten in zwei Spalten, die Erklärungen je eine Zeile,
 * die Hinweise klein am Ende — wer zehn Kinder anmeldet, druckt keine dreissig
 * Seiten.
 */

import { forgetOnLeaving } from '../core/leaving';
import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';

import { areaReader, type AccountWay } from '../areas/areaRead';
import { clauseText } from '../areas/clause';
import {
  consentGiven, consentText, isYes, loadForm, openFields, type AfterSend, type OpenField, type PublicForm
} from './form';
import { EMPTY_DESIGN, evaluate, layoutWith, openDesign, type FieldItem, type FormDesign, type LayoutItem } from './formDesign';
import { t, useT } from '../core/i18n';
import { moduleNameAad, openWith } from '../core/names';
import { ageOn, birthOf } from './pesel';

/* -- Ein öffentliches Formular, aufgemacht ------------------------------------------ */

interface OpenForm {
  readonly form: PublicForm;
  readonly fields: readonly OpenField[];
  readonly design: FormDesign | null;
  /** Wie das Konto beim Aufmachen mitwirkte (für die Erklärung, warum etwas zu bleibt). */
  readonly account: AccountWay | null;
  /** 0097 — der Name des Formulars, geöffnet mit dem Schlüssel seiner Fragen (oder `null`). */
  readonly name: string | null;
}

/**
 * Das Formular, wie es draussen steht — die Fragen aufgemacht auf jedem Weg,
 * den dieser Browser hat (`areaReader`: offengelegt, aus einem Link, aus der
 * eigenen Zuteilung). Dieselbe Stelle für das Formular selbst (`FormCard`) und
 * für den Ausdruck.
 */
export async function openPublicForm(partId: string): Promise<OpenForm> {
  const form = await loadForm(partId);
  const reader = areaReader();
  const keys = new Map<string, Uint8Array>();

  for (const f of form.fields) {
    const areaId = f.labelAreaId ?? f.areaId;
    if (keys.has(areaId)) continue;
    const key = await reader.key(areaId, f.labelEpoch ?? f.epoch);
    if (key !== undefined) keys.set(areaId, key);
  }

  const fields = await openFields(form.fields, keys);
  const design = await openDesign(
    form.design ?? null,
    form.design == null ? undefined : await reader.key(form.design.areaId, form.design.epoch),
    partId);

  /* 0097 — sein Name liegt unter demselben Schlüssel wie seine Fragen. */
  let name: string | null = null;
  if (form.nameSealed != null && form.nameEpoch != null && form.nameAreaId != null) {
    const key = await reader.key(form.nameAreaId, form.nameEpoch);
    name = key === undefined ? null : await openWith(key, moduleNameAad(partId), form.nameSealed);
  }

  return { form, fields, design, account: reader.account(), name };
}

/** Kurz behalten — ein Portal mit drei Einsendungen fragt nicht dreimal. */
const opened = new Map<string, { at: number; form: Promise<OpenForm> }>();

function openPublicFormKept(partId: string): Promise<OpenForm> {
  const was = opened.get(partId);
  if (was !== undefined && Date.now() - was.at < 120_000) return was.form;
  const form = openPublicForm(partId);
  opened.set(partId, { at: Date.now(), form });
  form.catch(() => { if (opened.get(partId)?.form === form) opened.delete(partId); });
  return form;
}

/**
 * 2026-10-24 — WER DAS FORMULAR FRISCH AUFGEMACHT HAT (das Formular selbst),
 * legt es hier ab: sonst entschiede der Knopf zum Drucken nach einem Aufbau
 * von vor zwei Minuten — etwa vor dem Umstellen der Minderjährigen — und
 * druckte ein anderes Blatt, als das Formular zeigt.
 */
export function keepOpenedForm(partId: string, form: OpenForm): void {
  opened.set(partId, { at: Date.now(), form: Promise.resolve(form) });
}

/* -- Wann auf Papier ----------------------------------------------------------------- */

/** Die Regel „niepełnoletni": Papier für jeden unter 18 — aus Geburtsdatum oder PESEL. */
export const PAPER_MINOR = 'minor';

/**
 * 2026-11-20 — „nigdy". Ohne Einstellung (`''`) druckt ein Minderjähriger die
 * Zustimmung seiner Eltern; wer das ausdrücklich nicht will, sagt es so.
 */
export const PAPER_NONE = 'none';

/**
 * 2026-10-24 — DIE REGEL „DO PODPISU, WENN ES ETWAS ZU UNTERSCHREIBEN GIBT":
 * Papier, sobald das Formular eine Erklärung zum Unterschreiben (`sign`)
 * zeigt. Die Logik entscheidet, wem — bei den Minderjährigen nur dem, der
 * allein mit der Zustimmung der Eltern kommt, gleich ob das Alter aus dem
 * Geburtsdatum folgt oder aus einem Kästchen.
 */
export const PAPER_SIGN = 'sign';

/** Steht eine Erklärung zum Unterschreiben gerade sichtbar im Formular? */
export function signsShown(layout: readonly LayoutItem[], hidden: ReadonlySet<string>): boolean {
  return layout.some((item) => !hidden.has(item.id)
    && ((item.type === 'text' && item.sign === true && item.text.trim() !== '') || (item.type === 'group' && signsShown(item.items, hidden))));
}

/** Dasselbe für ein Ausgefülltes — die Logik ausgewertet an seinem Tag (`on`). */
export function signsIn(open: Pick<OpenForm, 'fields' | 'design'>, values: ReadonlyMap<string, string>, on: string | null): boolean { // i18n-ignore
  if (open.design === null) return false;
  const layout = layoutWith(open.design.layout, [...open.fields].sort((a, b) => a.position - b.position).map((f) => f.fieldId));
  return signsShown(layout, evaluate({ ...open.design, layout }, Object.fromEntries(values), { on }).hidden);
}

/** Was eine Frage sein muss, damit aus ihr das Alter folgt. */
type AgeField = Pick<OpenField, 'fieldId' | 'kind' | 'identityRole'>;

/** Fragen, aus denen sich das Geburtsdatum ergibt: „Data urodzenia" (Rolle `born`), ein Datum dieser Rolle, ein PESEL. */
export const ageFields = (fields: readonly AgeField[]): AgeField[] =>
  fields.filter((f) => f.identityRole === 'born' || f.kind === 'pesel');

/** Das Geburtsdatum eines Ausgefüllten — das erste, das sich lesen lässt. */
function birthFrom(fields: readonly AgeField[], valueOf: (fieldId: string) => string | undefined): string | null {
  for (const f of ageFields(fields)) {
    const birth = birthOf(valueOf(f.fieldId));
    if (birth !== null) return birth;
  }
  return null;
}

/**
 * Muss DIESES Ausgefüllte auf Papier unterschrieben werden? `always` — immer;
 * `sign` — wenn das Formular eine Erklärung zum Unterschreiben zeigt (`signs`,
 * vom Aufrufer ausgewertet); `minor` — wenn der Mensch am Tag des Ausfüllens
 * (`on`, sonst heute) noch keine 18 ist (aus Geburtsdatum oder PESEL; ohne
 * eines davon nicht); die Kennung einer Frage — wenn sie angekreuzt ist (eine
 * Zustimmung, ein „Tak / nie"); sonst nicht.
 */
export function paperNeeded(
  after: AfterSend | null | undefined,
  valueOf: (fieldId: string) => string | undefined,
  person: { readonly fields?: readonly AgeField[]; readonly on?: string | null; readonly signs?: boolean } = {}
): boolean {
  const rule = after?.paper?.trim() ?? '';
  if (rule === PAPER_NONE) return false;
  /* 2026-11-20 — ohne Einstellung: ein Minderjähriger bringt die Unterschrift eines Elternteils mit. */
  if (rule === '') return minorIn(person.fields ?? [], valueOf, person.on ?? null);
  if (rule === 'always') return true;
  if (rule === PAPER_SIGN) return person.signs === true;
  if (rule === PAPER_MINOR) return minorIn(person.fields ?? [], valueOf, person.on ?? null);
  const value = valueOf(rule);
  return consentGiven(value) || isYes(value);
}

/** Unter 18 am Tag `on` (sonst heute) — aus Geburtsdatum oder PESEL; ohne eines davon nicht. */
function minorIn(fields: readonly AgeField[], valueOf: (fieldId: string) => string | undefined, on: string | null): boolean {
  const birth = birthFrom(fields, valueOf);
  const age = birth === null ? null : ageOn(birth, on);
  return age !== null && age < 18;
}

/**
 * EINE ZUSTIMMUNG DER ELTERN, die noch auf kein Papier führt? Für den Hinweis in
 * „Po wysłaniu": ein Formular, das nach der Zustimmung eines Elternteils fragt
 * (eine Zustimmung oder ein „Tak / nie", deren Wortlaut von Eltern oder
 * Erziehungsberechtigten und ihrer Zustimmung oder Unterschrift spricht), aber
 * nichts drucken lässt — wie die Zapisy, die vor 0083 entstanden sind.
 */
export function parentalConsentOf<F extends Pick<OpenField, 'fieldId' | 'kind' | 'label' | 'help'>>(fields: readonly F[]): F | null {
  const consent = /zgod|podpis|consent|sign/i;
  return fields.find((f) => (f.kind === 'consent' || f.kind === 'checkbox')
    && PARENT.test(`${f.label ?? ''} ${f.help ?? ''}`) && consent.test(`${f.label ?? ''} ${f.help ?? ''}`)) ?? null;
}

/** Der Tag aus einem Zeitpunkt (`2026-10-07T…`) — für das Alter am Tag des Ausfüllens. */
const dayOf = (iso: string | null): string | null => (iso === null ? null : /^\d{4}-\d{2}-\d{2}/.exec(iso)?.[0] ?? null);

/* -- Das Blatt ------------------------------------------------------------------------ */

const plDate = (iso: string): string => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  return m === null ? iso : `${m[3]}.${m[2]}.${m[1]}`;
};

const momentIn = (iso: string | null, locale: string): string => {
  if (iso === null) return '';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleString(locale, { dateStyle: 'short', timeStyle: 'short' });
};

/* -- Was auf das Blatt kommt (0087) ------------------------------------------------------ */

/**
 * <b>Das Blatt ist die Zustimmung, nicht das Formular.</b> Darauf gehört, worauf
 * sich die Unterschrift bezieht: wer teilnimmt (sein Name — nicht sein Alter),
 * wer unterschreibt und wie man ihn erreicht (Eltern, ihre Telefone), und das
 * Formale (Erklärungen, Zustimmungen, Hinweise zu den Daten, der Verantwortliche).
 * Schule, Interessen, die eigene Nummer des Kindes stehen in der Liste der
 * Kanzlei, nicht auf dem Papier. Wer es anders braucht, stellt es je Frage im
 * „Układ" um (`print`).
 */
const PARENT = /rodzic|opiekun|parent|guardian/i;

/** Ein „Tak / nie", das eine ERKLÄRUNG ist (ich bestätige, verpflichte mich, stimme zu …), keine Angabe. */
const DECLARES = /^(potwierdzam|zobowi[aą]zuj|o[sś]wiadczam|akceptuj|wyra[zż]am|zgadzam|przyjmuj|znam|zapozna)/i;

type Printable = Pick<OpenField, 'kind' | 'label' | 'identityRole'> & { readonly help?: string | null };

/** Über einen Elternteil (sein Name, seine Nummer) — nach der Beschriftung der Frage. */
const aboutParent = (f: Printable): boolean => PARENT.test(f.label ?? '');

/** Die Zustimmung der Eltern selbst: sie wird unterschrieben, nicht als „tak / nie" gedruckt. */
const parentsConsent = (f: Printable): boolean => f.kind === 'consent' && PARENT.test(`${f.label ?? ''} ${f.help ?? ''}`);

/** Kommt diese Frage ohne eigene Einstellung auf das Blatt? */
export function printedByDefault(f: Printable): boolean {
  if (f.identityRole === 'given_name' || f.identityRole === 'surname') return true;
  if (f.kind === 'consent') return true;
  if (f.kind === 'checkbox') return DECLARES.test((f.label ?? '').trim()) || /zgod/i.test(f.label ?? '');
  if (f.kind === 'line' || f.kind === 'phone' || f.kind === 'email') return aboutParent(f);
  return false;
}

/** Mit der Einstellung im Aufbau (`print`), sonst nach der Regel. */
const printedOn = (f: Printable, item?: Pick<FieldItem, 'print'>): boolean => item?.print ?? printedByDefault(f);

interface Row { readonly label: string; readonly value: string }
interface Block { readonly title: string; readonly rows: Row[] }
interface Statement { readonly label: string; readonly given: boolean; readonly text: string }

/** Was auf dem Blatt steht — in der Reihenfolge des Formulars, nur was sichtbar war (am Tag des Ausfüllens, `on`). */
export function sheetOf(open: OpenForm, values: ReadonlyMap<string, string>, on: string | null = null): {
  blocks: Block[]; statements: Statement[]; notes: string[];
  /** 0087 — Erklärungen, die hier unterschrieben werden (Texte `sign`, die sichtbar waren). */
  signed: string[];
  /** 2026-11-20 — der Teilnehmer ist minderjährig: es unterschreibt ein Elternteil. */
  minor: boolean;
} {
  const byId = new Map(open.fields.map((f) => [f.fieldId, f]));
  const sorted = [...open.fields].sort((a, b) => a.position - b.position);
  const layout = layoutWith(open.design?.layout ?? [], sorted.map((f) => f.fieldId));
  const answers: Record<string, string> = Object.fromEntries(values);
  const outcome = evaluate({ ...(open.design ?? EMPTY_DESIGN), layout }, answers, { on });

  const statements: Statement[] = [];
  const notes: string[] = [];
  const signed: string[] = [];

  /* 0087 — wer teilnimmt (der Name in einer Zeile), wer unterschreibt, und sonst nur, was eigens aufs Blatt gestellt ist. */
  const name: string[] = [];
  const person: Row[] = [];
  const parent: Row[] = [];

  const walk = (items: readonly LayoutItem[]) => {
    for (const item of items) {
      if (outcome.hidden.has(item.id)) continue;
      if (item.type === 'text') {
        if (item.text.trim() !== '') (item.sign === true ? signed : notes).push(item.text.trim());
        continue;
      }
      if (item.type === 'group') { walk(item.items); continue; }

      const f = byId.get(item.id);
      if (f === undefined || !printedOn(f, item)) continue;
      const value = values.get(f.fieldId) ?? '';
      const label = outcome.labels.get(f.fieldId) ?? f.label ?? t('forms.sheet.question');

      if (f.identityRole === 'given_name' || f.identityRole === 'surname') {
        if (value.trim() !== '') name.push(value.trim());
        continue;
      }
      if (f.kind === 'consent') {
        const given = consentGiven(value);
        const wording = given ? consentText(value) || (f.help ?? label) : (f.help ?? label);
        /* Die Zustimmung der Eltern ist, was hier unterschrieben wird — kein „NIE", weil das Kind nichts angekreuzt hat. */
        if (parentsConsent(f)) signed.push(`${label}.\n${wording}`);
        else statements.push({ label, given, text: wording });
        continue;
      }
      if (f.kind === 'checkbox') {
        statements.push({ label, given: isYes(value), text: '' });
        continue;
      }
      if (value.trim() === '') continue;
      (aboutParent(f) ? parent : person).push({
        label,
        value: f.kind === 'date' || f.identityRole === 'born' ? plDate(value) : value
      });
    }
  };
  walk(layout);

  /*
   * 2026-11-20 — EIN MINDERJÄHRIGER, und das Formular hat keine eigene Erklärung
   * zum Unterschreiben: dann die Zustimmung der Eltern zur Teilnahme — dafür ist
   * das Blatt da.
   */
  const minor = minorIn(open.fields, (id) => values.get(id), on);
  if (minor && signed.length === 0) {
    signed.push(t('forms.sheet.minorConsent', {
      name: name.join(' ') || t('forms.sheet.minorChild'),
      form: open.form.title ?? open.name ?? t('forms.sheet.form')
    }));
  }

  const blocks: Block[] = [
    { title: t('forms.sheet.participant'), rows: [...(name.length > 0 ? [{ label: t('forms.sheet.fullName'), value: name.join(' ') }] : []), ...person] },
    { title: t('forms.sheet.parent'), rows: parent }
  ];

  return { blocks: blocks.filter((b) => b.rows.length > 0), statements, notes, signed, minor };
}

function Sheet({ open, values, submittedAt }: { open: OpenForm; values: ReadonlyMap<string, string>; submittedAt: string | null }) {
  const { blocks, statements, notes, signed, minor } = useMemo(() => sheetOf(open, values, dayOf(submittedAt)), [open, values, submittedAt]);
  const c = open.form.controller;
  const t = useT();

  return (
    <div className="wk-print-sheet">
      <header>
        <h1>{open.form.title ?? open.name ?? t('forms.sheet.form')}</h1>
        {c !== null && (
          <p className="wk-print-org">{clauseText(c, 'collect')}</p>
        )}
      </header>

      <div className="wk-print-body">
        {blocks.map((b, i) => (
          <section key={i}>
            {b.title !== '' && <h2>{b.title}</h2>}
            <dl>
              {b.rows.map((r, j) => (
                <div key={j}><dt>{r.label}</dt><dd>{r.value}</dd></div>
              ))}
            </dl>
          </section>
        ))}

        {statements.length > 0 && (
          <section>
            <h2>{t('forms.sheet.statements')}</h2>
            <ul>
              {statements.map((s, i) => (
                <li key={i}><b>{s.given ? t('forms.sheet.yes') : t('forms.sheet.no')}</b> {s.text === '' ? s.label : <><strong>{s.label}:</strong> {s.text}</>}</li>
              ))}
            </ul>
          </section>
        )}
      </div>

      {/* 0087 — was hier unterschrieben wird, steht gross über der Linie. */}
      {signed.length > 0 && (
        <section className="wk-print-approval">
          {signed.map((text, i) => text.split(/\n+/).map((line, j) => <p key={`${i}-${j}`}>{line}</p>))}
        </section>
      )}

      {notes.length > 0 && (
        <section className="wk-print-notes">
          {notes.map((n, i) => <p key={i}>{n}</p>)}
        </section>
      )}

      <footer>
        <p className="wk-print-trace">
          {submittedAt !== null ? t('forms.sheet.traceAt', { at: momentIn(submittedAt, t.locale) }) : t('forms.sheet.trace')}
        </p>
        <div className="wk-print-sign">
          <span>{t('forms.sheet.placeDate')}</span>
          <span>{open.form.after?.signer ?? (minor ? t('forms.sheet.parentSignature') : t('forms.sheet.signature'))}</span>
        </div>
      </footer>
    </div>
  );
}

/**
 * „DRUKUJ DO PODPISU" — der Knopf und das Blatt dahinter.
 *
 * @param when `needed`: nur, wenn das Formular für DIESE Antworten Papier
 *   verlangt (der Mensch); `ruled`: wenn das Formular überhaupt eine Regel für
 *   Papier hat (die Kanzlei druckt auch für den, der sein Blatt vergessen hat).
 */
export function SignSheetButton({ formId, values, submittedAt, when = 'needed', className = 'wk-btn', label, disabled = false }: {
  formId: string;
  values: ReadonlyMap<string, string>;
  /** `null` — noch nicht abgeschickt (0087: am Ende des Formulars). */
  submittedAt: string | null;
  when?: 'needed' | 'ruled';
  className?: string;
  label?: string;
  /** 2026-10-24 — noch nicht zu drucken (das Formular ist nicht ausgefüllt): der Knopf steht da, gedruckt wird nicht. */
  disabled?: boolean;
}) {
  const [open, setOpen] = useState<OpenForm | null>(null);
  const [printing, setPrinting] = useState(false);
  const t = useT();

  useEffect(() => {
    let alive = true;
    openPublicFormKept(formId).then((one) => { if (alive) setOpen(one); }).catch(() => undefined);
    return () => { alive = false; };
  }, [formId]);

  useEffect(() => {
    if (!printing) return undefined;
    document.body.classList.add('wk-printing');
    const done = () => { document.body.classList.remove('wk-printing'); setPrinting(false); };
    window.addEventListener('afterprint', done, { once: true });
    /* Erst zeichnen lassen, dann drucken. */
    const timer = window.setTimeout(() => { window.print(); }, 50);
    return () => { window.clearTimeout(timer); window.removeEventListener('afterprint', done); document.body.classList.remove('wk-printing'); };
  }, [printing]);

  if (open === null) return null;
  const after = open.form.after ?? null;
  const on = dayOf(submittedAt);
  const rule = (after?.paper ?? '').trim();
  /* Ohne Einstellung gilt auch für die Kanzlei: nur bei einem Minderjährigen. */
  const show = when === 'ruled' && rule !== '' ? rule !== PAPER_NONE
    : paperNeeded(after, (id) => values.get(id), { fields: open.fields, on, signs: (after?.paper ?? '').trim() === PAPER_SIGN && signsIn(open, values, on) });
  if (!show) return null;

  return (
    <>
      <button
        type="button" className={className} disabled={disabled}
        title={disabled ? t('forms.sheet.fillFirst') : undefined}
        onClick={() => { if (!disabled) setPrinting(true); }}
      >
        {label ?? t('forms.sheet.print')}
      </button>
      {printing && !disabled && createPortal(<Sheet open={open} values={values} submittedAt={submittedAt} />, document.body)}
    </>
  );
}

/* Leaving the account (core/leaving.ts). */
forgetOnLeaving(() => {
  opened.clear();
});
