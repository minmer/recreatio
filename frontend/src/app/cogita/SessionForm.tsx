/**
 * 2026-12-06 (Eigentümer: „keine parallele Struktur — wie eine Sitzung entsteht, soll für alle Wege gleich sein") — DAS EINE
 * FORMULAR EINER NEUEN SITZUNG.
 *
 * <code>
 *   gemeinsam     Art · Titel · für welche Klasse / wo · wer mitmacht (die Klasse von selbst, Link, Code) · sofort oder später
 *   je Art        live: Powtórka + Regeln · im eigenen Tempo: Powtórka + Frist · an einem Gerät: Powtórka · Erzählung, Spiel,
 *                 Stunde: die Erzählung — die Zawody, „Prowadź tutaj" und „Zadaj" hängen ihren eigenen Teil darunter (`children`)
 *   anlegen       `createFromDraft` (die Arten dieses Formulars) oder der eigene Weg einer Art — alle über `sessionCore.ts`
 * </code>
 *
 * Wo es steht: „Neue Sitzung" in den Sitzungen (`NewSessionPanel`, auch „Nowa sesja dla klasy" von der Karte der Klasse), das
 * Fenster der Zawody (`contest/ContestSetup.tsx`), „Prowadź tutaj" und „Zadaj" auf der Karte (`lesson/MapClassTools.tsx`) und ein
 * Punkt „Sitzung" einer Stundenplanung (`lesson/LessonPlanner.tsx`).
 */

import { useEffect, useState, type ReactNode } from 'react';

import { loadAreas, type AreaRow } from '../areas/area';
import { AreaPick } from '../areas/AreaPick';
import { useT } from '../core/i18n';
import type { Me } from '../core/me';
import { SESSION_KIND_LABEL, type SessionKind } from './live';
import { createLesson } from './lesson/lessonApi';
import { NEW_TOGETHER } from './lesson/together';
import { TogetherFields } from './lesson/TogetherFields';
import { NEW_RULES, PRESETS, readRules, type LiveRules } from './rules';
import { createSessionFrom } from './sessionCore';
import {
  areaOf, DEFAULT_PRESET, draftProblem, endsOf, FORM_KINDS, joinable, joinOf, linkMinutesOf, newDraft, pickClass, plainConfig, titleOf, usesFlow, usesRevision, usesRules, usesUntil,
  type SessionDraft
} from './sessionDraft';
import { clampJoinMinutes } from './sessionLink';
import { LifetimeSelect } from './SessionLinkPanel';
import type { CogitaLibrary } from './store';
import { useBusy, useCtx } from './ui';

/** Eine Klasse (oder ein Bereich, in dem geleitet wird) zur Wahl. */
export interface ClassChoice { readonly areaId: string; readonly name: string }

/** Die Regeln eines Entwurfs: eine Vorlage oder eigene Regeln der Baza (`doc:<id>`). */
export function rulesOf(lib: CogitaLibrary, d: SessionDraft): LiveRules {
  if (d.rules.startsWith('doc:')) return readRules(lib.docs('rules').find((e) => `doc:${e.id}` === d.rules)?.data.rules);
  return d.rules === DEFAULT_PRESET ? NEW_RULES : PRESETS.find((p) => p.id === d.rules)?.rules ?? NEW_RULES;
}

/** Ein Entwurf mit dem, was die Baza zuerst anbietet (die erste Powtórka, die erste Erzählung). */
export const draftFor = (lib: CogitaLibrary, o: { kind?: SessionKind; classId?: string; areaId?: string }): SessionDraft =>
  newDraft({ kind: o.kind, areaId: o.areaId ?? lib.areaId, classId: o.classId, revision: lib.docs('revision')[0]?.id ?? '', flow: lib.docs('flow')[0]?.id ?? '' });

/**
 * EINE SITZUNG AUS DEM ENTWURF ANLEGEN (die Arten dieses Formulars: live, Stunde, im eigenen Tempo, an einem Gerät, Erzählung,
 * Spiel). Gibt die Kennung zurück.
 */
export async function createFromDraft(lib: CogitaLibrary, me: Me, d: SessionDraft, fallbackTitle: string, problem: (p: string) => string): Promise<string> {
  const wrong = draftProblem(d);
  if (wrong !== null) throw new Error(problem(wrong));
  const title = titleOf(d, fallbackTitle);
  /* 2026-11-22 (Part B) — eine Stunde: dieselbe Sitzung, angelegt wie vom Turm aus (`lesson/lessonApi.ts`). */
  /* 2026-12-23 (§14.6) — eine Stunde hat immer Link und Code: ihre Zeit gilt auch ohne Häkchen. */
  if (d.kind === 'lesson') return createLesson(lib, me, { areaId: areaOf(d), title, parts: [{ flow: d.flow }], together: d.together ?? NEW_TOGETHER, joinMinutes: clampJoinMinutes(d.joinMinutes) });
  const { config, meta } = plainConfig(d, rulesOf(lib, d), title, lib.libraryId);
  const row = await createSessionFrom(lib, me, { areaId: areaOf(d), kind: d.kind, title, ...joinOf(d), endsAt: endsOf(d), deliver: d.classId !== '', joinMinutes: linkMinutesOf(d) }, config, meta);
  return row.sessionId;
}

/**
 * DIE FELDER EINER NEUEN SITZUNG. `kinds`: welche Arten (eine: keine Wahl); `classes`: die Klassen zur Wahl; `areas`: dazu andere
 * Bereiche (ohne Klasse) — fehlt es, nur die Klassen; `needClass`: keine Wahl „ohne Klasse"; `join`: wählbar, fest (Link und Code,
 * Zawody, Stunde) oder keins (Zadanie); `later`: sofort oder später; `own`: die Felder der Art hier zeigen (sonst bringt sie der
 * Aufrufer als `children`).
 */
export function SessionFields({ value: d, onChange, kinds, classes, areas, needClass = false, join, later = false, own = true, lifetime = false, titleData = 'sess-title', titlePlaceholder, children }: {
  value: SessionDraft;
  onChange: (d: SessionDraft) => void;
  kinds: readonly SessionKind[];
  classes: readonly ClassChoice[];
  areas?: readonly AreaRow[] | null;
  needClass?: boolean;
  join: 'choose' | 'fixed' | 'none';
  later?: boolean;
  own?: boolean;
  /** 2026-12-23 (§14.6) — bei `join="fixed"`: die Zeit des Links wählen lassen (der Aufrufer gibt `joinMinutes` beim Anlegen weiter). Bei `choose` immer. */
  lifetime?: boolean;
  titleData?: string;
  titlePlaceholder?: string;
  children?: ReactNode;
}) {
  const t = useT();
  const { lib } = useCtx();
  const set = (patch: Partial<SessionDraft>) => onChange({ ...d, ...patch });
  const klass = classes.find((c) => c.areaId.toLowerCase() === d.classId) ?? null;
  const fixedClass = needClass && classes.length === 1 ? classes[0]! : null;
  const titleMark = { [`data-${titleData}`]: '' };
  /* 2026-12-23 (§14.6) — wie lange Link und Code leben: wo es sie gibt (eine Stunde hat beide immer). */
  const lifeChoice = (
    <>
      <LifetimeSelect value={d.joinMinutes} onChange={(joinMinutes) => set({ joinMinutes })} label={t('cogitaViewsStats.sess.link.lifetime')} />
      <p className="cg-muted">{t('cogitaViewsStats.sess.link.lifetimeHint')}</p>
    </>
  );
  return (
    <div className="cg cg-sess-fields" data-sess-fields={d.kind}>
      {kinds.length > 1 && (
        <label className="wk-field"><span>{t('cogitaViewsStats.sess.kind')}</span>
          <select value={d.kind} onChange={(e) => set({ kind: e.target.value as SessionKind })} data-sess-kind="">{kinds.map((k) => <option key={k} value={k}>{SESSION_KIND_LABEL[k]}</option>)}</select>
        </label>
      )}
      <label className="wk-field"><span>{t('cogitaViewsStats.sess.title')}</span>
        <input value={d.title} maxLength={120} onChange={(e) => set({ title: e.target.value })} placeholder={titlePlaceholder ?? t('cogitaViewsStats.sess.titleHint')} {...titleMark} />
      </label>
      {fixedClass === null && (classes.length > 0 || needClass) && (
        <label className="wk-field"><span>{t('cogitaClass.session.forClass')}</span>
          <select value={d.classId} onChange={(e) => onChange(pickClass(d, e.target.value))} data-sess-class="">
            {!needClass && <option value="">{t('cogitaClass.session.noClass')}</option>}
            {classes.map((c) => <option key={c.areaId} value={c.areaId.toLowerCase()}>{c.name}</option>)}
          </select>
        </label>
      )}
      {klass !== null && <p className="wk-hint" data-sess-class-hint="">{t('cogitaClass.session.forClassSays', { name: klass.name })}</p>}
      {klass === null && areas != null && (
        <label className="wk-field"><span>{t('cogitaViewsStats.sess.inArea')}</span>
          <AreaPick label={t('cogitaViewsStats.sess.inAreaLabel')} areas={areas} value={d.areaId} onChange={(areaId) => set({ areaId })}
            only={areas.filter((a) => a.areaId !== lib.areaId && (a.myLevel === 'write' || a.myLevel === 'admin'))}
            extras={[{ value: lib.areaId, label: t('cogitaViewsStats.sess.baseArea') }]} />
        </label>
      )}
      {own && <KindFields d={d} set={set} />}
      {children}
      {join === 'choose' && joinable(d.kind) && (
        <fieldset className="wk-field cg-sess-join" data-sess-join="">
          <legend>{t('cogitaViewsStats.sess.form.join')}</legend>
          {klass !== null && <p className="cg-muted">{t('cogitaViewsStats.sess.form.classJoins')}</p>}
          <div className="cg-row">
            <label className="pe-check"><input type="checkbox" checked={d.link} onChange={(e) => set({ link: e.target.checked })} /><span>{t('cogitaViewsStats.sess.qrLink')}</span></label>
            <label className="pe-check"><input type="checkbox" checked={d.code} onChange={(e) => set({ code: e.target.checked })} /><span>{t('cogitaViewsStats.sess.typedCode')}</span></label>
          </div>
          {(d.link || d.code || d.kind === 'lesson') && lifeChoice}
        </fieldset>
      )}
      {join === 'fixed' && <p className="cg-muted" data-sess-join="fixed">{klass !== null ? t('cogitaViewsStats.sess.form.fixedJoinClass') : t('cogitaViewsStats.sess.form.fixedJoin')}</p>}
      {join === 'fixed' && lifetime && lifeChoice}
      {(join === 'none' || (join === 'choose' && !joinable(d.kind))) && klass !== null && <p className="cg-muted" data-sess-join="class">{t('cogitaViewsStats.sess.form.classJoins')}</p>}
      {later && (
        <label className="wk-field"><span>{t('cogitaViewsStats.sess.form.start')}</span>
          <select value={d.start} onChange={(e) => set({ start: e.target.value === 'later' ? 'later' : 'now' })} data-sess-start="">
            <option value="now">{t('cogitaViewsStats.sess.form.startNow')}</option>
            <option value="later">{klass !== null ? t('cogitaViewsStats.sess.form.startLaterClass') : t('cogitaViewsStats.sess.form.startLater')}</option>
          </select>
        </label>
      )}
    </div>
  );
}

/** Die Felder der Art (die Arten dieses Formulars). */
function KindFields({ d, set }: { d: SessionDraft; set: (patch: Partial<SessionDraft>) => void }) {
  const t = useT();
  const { lib } = useCtx();
  /* 2026-12-07 — keine fertigen Voreinstellungen mehr: die Standardregeln und die eigenen Vorlagen; eine alte Kennung bleibt lesbar. */
  const legacy = d.rules !== DEFAULT_PRESET && !d.rules.startsWith('doc:') ? PRESETS.find((p) => p.id === d.rules) : undefined;
  return (
    <>
      {usesRevision(d.kind) && (
        <label className="wk-field"><span>{t('cogitaViewsStats.sess.revision')}</span>
          <select value={d.revision} onChange={(e) => set({ revision: e.target.value })} data-sess-revision="">{lib.docs('revision').map((e) => <option key={e.id} value={e.id}>{String(e.data.name ?? t('cogitaViewsStats.sess.revisionDefault'))}</option>)}</select>
        </label>
      )}
      {usesFlow(d.kind) && (
        <label className="wk-field"><span>{t('cogitaViewsStats.sess.flow')}</span>
          <select value={d.flow} onChange={(e) => set({ flow: e.target.value })} data-sess-flow="">{lib.docs('flow').map((e) => <option key={e.id} value={e.id}>{String(e.data.name ?? t('cogitaViewsStats.sess.flow'))}</option>)}</select>
        </label>
      )}
      {usesRules(d.kind) && (
        <label className="wk-field"><span>{t('cogitaViewsStats.sess.rules')}</span>
          <select value={d.rules} onChange={(e) => set({ rules: e.target.value })} data-sess-rules="">
            <option value={DEFAULT_PRESET}>{t('contestRules.templates.standard')}</option>
            {legacy !== undefined && <option value={legacy.id}>{legacy.label}</option>}
            {lib.docs('rules').map((e) => <option key={e.id} value={`doc:${e.id}`}>{String(e.data.name ?? t('cogitaViewsStats.sess.ownRules'))}</option>)}
          </select>
        </label>
      )}
      {usesUntil(d.kind) && d.kind === 'async' && <label className="wk-field"><span>{t('cogitaViewsStats.sess.until')}</span><input type="datetime-local" value={d.until} onChange={(e) => set({ until: e.target.value })} data-sess-until="" /></label>}
      {d.kind === 'lesson' && <p className="cg-muted">{t('cogitaLesson.newSays')}</p>}
      {d.kind === 'lesson' && <TogetherFields value={d.together ?? NEW_TOGETHER} onChange={(together) => set({ together })} />}
    </>
  );
}

/** Was der Entwurf an Fehlern sagt, in Worten. */
export const problemText = (t: ReturnType<typeof useT>) => (p: string): string =>
  (p === 'noFlow' ? t('cogitaViewsStats.sess.noFlow') : t('cogitaViewsStats.sess.noAreaKey'));

/**
 * „NEUE SITZUNG" in den Sitzungen — auch „Nowa sesja dla klasy" (`forClass`: das Formular offen, die Klasse gewählt). Sofort: zum
 * Pult; später: sie steht in der Liste und wartet.
 */
export function NewSessionPanel({ onMade, classes, forClass, classOnly = false }: {
  onMade: (id: string, open: boolean) => void; classes: readonly ClassChoice[]; forClass?: string;
  /** 2026-12-26 — nur für eine meiner Klassen (wer in der Baza nicht schreibt): die erste ist gewählt, kein anderer Bereich steht zur Wahl. */
  classOnly?: boolean;
}) {
  const t = useT();
  const { lib, me } = useCtx();
  const [areas, setAreas] = useState<readonly AreaRow[]>([]);
  const [draft, setDraft] = useState<SessionDraft>(() => draftFor(lib, { classId: forClass ?? (classOnly ? classes[0]?.areaId : undefined) }));
  const [note, setNote] = useState<string | null>(null);
  const { busy, failed, run } = useBusy();
  useEffect(() => { void loadAreas().then((r) => setAreas(r.areas)).catch(() => undefined); }, []);
  if (me === null) return null;
  return (
    <details className="cg-card" open={forClass !== undefined ? true : undefined} data-sess-new="">
      <summary>{t('cogitaViewsStats.sess.new')}</summary>
      <div className="cg">
        <SessionFields value={draft} onChange={(d) => { setDraft(d); setNote(null); }} kinds={FORM_KINDS} classes={classes} areas={classOnly ? undefined : areas} needClass={classOnly} join="choose" later />
        <button type="button" className="wk-btn" disabled={busy} data-sess-create="" onClick={() => void run(async () => {
          const id = await createFromDraft(lib, me, draft, SESSION_KIND_LABEL[draft.kind], problemText(t));
          if (draft.start === 'later') { setNote(t('cogitaViewsStats.sess.form.made')); setDraft((was) => ({ ...was, title: '' })); }
          onMade(id, draft.start !== 'later');
        })}>{busy ? t('cogitaViewsStats.sess.creating') : t('cogitaViewsStats.sess.create')}</button>
        {note !== null && <p className="wk-done" role="status" data-sess-made="">{note}</p>}
        {failed !== null && <p className="wk-error">{failed}</p>}
      </div>
    </details>
  );
}
