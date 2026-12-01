/**
 * 0133 — DAS WERKZEUG „Termin i program" eines Wydarzenie: der Haupttermin (Zeit, Ort, wohin er veröffentlicht wird) und die
 * Punkte des Programms darunter. Aus `AreaKindPanel.tsx`; es zeigt nur, was `Ctx` ihm gibt.
 */

import { useEffect, useState } from 'react';

import { draftOf, loadAgenda, openAgenda, saveEvent, type OpenedItem } from '../calendar/agenda';
import { createCalendar } from '../calendar/calendar';
import { type ProgramNode } from '../calendar/program';
import { type T } from '../core/i18n';
import { keysFor } from '../core/ringOf';
import { WorkspaceError } from '../core/session';
import { whenText } from '../events/events';
import { mainTermOf } from '../events/mainTerm';
import { readConfig } from '../modules/module';
import { viewPath } from '../routes';
import { ask } from '../ui/dialogs';
import { Loading } from '../ui/Loading';
import { Segment } from '../ui/Segment';
import { saveProfile } from './profile';
import { savePublishedItem } from './profileItem';
import { addToPage, type Held, type Ctx, nameOf, Tool, isPublic } from './kindBase';
import { WherePick } from './KindCard';
import { dayOf } from './school';

interface TermDraft {
  readonly title: string;
  readonly date: string;
  readonly time: string;
  readonly endDate: string;
  readonly endTime: string;
  readonly place: string;
  /* Die Notiz geht unverändert mit — sonst nähme das Speichern sie weg. */
  readonly notes: string;
  readonly where: string;
}

interface PointDraft {
  readonly title: string;
  readonly date: string;
  readonly time: string;
  readonly endTime: string;
  readonly place: string;
}

const two = (n: number): string => String(n).padStart(2, '0');

const timeOf = (d: Date): string => `${two(d.getHours())}:${two(d.getMinutes())}`;

function termDraft(ctx: Ctx): TermDraft {
  const node = ctx.world.program;
  const where = ctx.profile.item?.visibilityAreaId ?? ctx.publishTo;
  if (node === null) return { title: ctx.title, date: '', time: '', endDate: '', endTime: '', place: '', notes: '', where };
  const last = node.allDay ? new Date(node.end.getTime() - 1) : node.end;
  return {
    title: node.title,
    date: dayOf(node.start),
    time: node.allDay ? '' : timeOf(node.start),
    endDate: dayOf(last) === dayOf(node.start) ? '' : dayOf(last),
    endTime: node.allDay ? '' : timeOf(node.end),
    place: node.location ?? '',
    notes: node.notes ?? '',
    where
  };
}

const pointWhen = (root: ProgramNode, p: ProgramNode, t: T): string => {
  const time = (d: Date) => d.toLocaleTimeString(t.locale, { hour: '2-digit', minute: '2-digit' });
  const day = dayOf(p.start) === dayOf(root.start) && dayOf(root.end) === dayOf(root.start) ? ''
    : `${p.start.toLocaleDateString(t.locale, { weekday: 'short', day: 'numeric', month: 'short' })} `;
  return p.allDay ? day.trim() || t('areasKind.term.allDay') : `${day}${time(p.start)}–${time(p.end)}`;
};

export function TermTool({ ctx }: { ctx: Ctx }) {
  const { t } = ctx;
  const has = ctx.profile.itemId !== null;
  const node = ctx.world.program;
  const editing = !has || ctx.open === 'term';
  const [draft, setDraft] = useState<TermDraft>(() => termDraft(ctx));
  const [point, setPoint] = useState<PointDraft | null>(null);
  const [mode, setMode] = useState<'new' | 'pick'>('new');
  const set = (change: Partial<TermDraft>) => setDraft((was) => ({ ...was, ...change }));
  const vis = ctx.profile.item?.visibilityAreaId ?? null;
  const itemId = ctx.profile.itemId;
  const programShown = itemId !== null && (ctx.world.page?.parts ?? []).some((p) => p.kind === 'program' && readConfig(p.config).item === itemId);
  /* Ein Termin mit Link oder ohne lesbare Felder: hier gespeichert, ginge etwas verloren. */
  const here = node !== null && node.link === null && node.linkLabel === null;

  if (!editing) {
    const when = ctx.profile.item?.startsAt == null ? null
      : whenText({ id: itemId ?? '', startsAt: ctx.profile.item.startsAt, endsAt: ctx.profile.item.endsAt, allDay: ctx.profile.item.allDay, status: null, fields: [] });
    return (
      <Tool id="term" name={t('areasKind.term.title')} ok
        says={<>{when ?? t('areasKind.term.term')}{node?.location ? ` · ${node.location}` : ''}{vis !== null ? ` · ${isPublic(ctx, vis) ? t('areasKind.term.seenAll') : t('areasKind.term.seenOnly', { name: nameOf(ctx, vis) })}` : ''}</>}>
        <div className="wk-actions">
          {here ? (
            <button type="button" className="wk-btn wk-btn-line wk-btn-small" disabled={ctx.busy} onClick={() => ctx.setOpen('term')}>{t('areasKind.term.change')}</button>
          ) : (
            <a className="wk-btn wk-btn-line wk-btn-small" href={viewPath('calendar')}>{t('areasKind.term.changeInCalendar')}</a>
          )}
          {ctx.main !== null && itemId !== null && !programShown && (
            <button type="button" className="wk-btn wk-btn-line wk-btn-small" disabled={ctx.busy}
              onClick={() => void ctx.run(t('areasKind.term.placing'), t('areasKind.term.placed'), () => placeProgram(ctx))}>
              {t('areasKind.term.show')}
            </button>
          )}
        </div>
        {node !== null && node.children.length > 0 && (
          <ol className="wk-kind-points">
            {node.children.map((p) => (
              <li key={p.itemId}>
                <span className="wk-kind-point-when">{pointWhen(node, p, t)}</span> {p.title}{p.location !== null && p.location !== '' ? ` · ${p.location}` : ''}
              </li>
            ))}
          </ol>
        )}
        {node !== null && (point === null ? (
          <div className="wk-actions">
            <button type="button" className="wk-link-btn" disabled={ctx.busy}
              onClick={() => setPoint({ title: '', date: dayOf(node.start), time: '', endTime: '', place: '' })}>
              {t('areasKind.term.addPoint')}
            </button>
          </div>
        ) : (
          <form className="wk-kind-form" onSubmit={(e) => {
            e.preventDefault();
            const wanted = point;
            void ctx.run(t('areasKind.term.addingPoint'), t('areasKind.term.pointAdded'), async (held) => { await addPoint(ctx, held, wanted); setPoint(null); });
          }}>
            <label className="wk-field">
              <span>{t('areasKind.term.point')}</span>
              <input value={point.title} maxLength={200} disabled={ctx.busy} placeholder={t('areasKind.term.pointPlaceholder')} onChange={(e) => setPoint({ ...point, title: e.target.value })} />
            </label>
            <div className="wk-kind-row">
              <label className="wk-field">
                <span>{t('areasSchool.class.day')}</span>
                <input type="date" value={point.date} disabled={ctx.busy} onChange={(e) => setPoint({ ...point, date: e.target.value })} />
              </label>
              <label className="wk-field">
                <span>{t('common.from')}</span>
                <input type="time" value={point.time} disabled={ctx.busy} onChange={(e) => setPoint({ ...point, time: e.target.value })} />
              </label>
              <label className="wk-field">
                <span>{t('common.to')}</span>
                <input type="time" value={point.endTime} disabled={ctx.busy || point.time === ''} onChange={(e) => setPoint({ ...point, endTime: e.target.value })} />
              </label>
            </div>
            <label className="wk-field">
              <span>{t('areasKind.term.placeOptional')}</span>
              <input value={point.place} maxLength={200} disabled={ctx.busy} onChange={(e) => setPoint({ ...point, place: e.target.value })} />
            </label>
            <div className="wk-actions">
              <button type="submit" className="wk-btn wk-btn-small" disabled={ctx.busy || point.title.trim() === '' || point.date === ''}>{t('areasKind.term.addPointButton')}</button>
              <button type="button" className="wk-link-btn" disabled={ctx.busy} onClick={() => setPoint(null)}>{t('common.cancel')}</button>
            </div>
          </form>
        ))}
      </Tool>
    );
  }

  if (has && !here) {
    return (
      <Tool id="term" name={t('areasKind.term.title')} ok says={t('areasKind.term.linked')}>
        <div className="wk-actions">
          <a className="wk-btn wk-btn-line wk-btn-small" href={viewPath('calendar')}>{t('areasKind.term.openCalendar')}</a>
          <button type="button" className="wk-link-btn" onClick={() => ctx.setOpen(null)}>{t('common.close')}</button>
        </div>
      </Tool>
    );
  }

  return (
    <Tool id="term" name={t('areasKind.term.title')} ok={has ? true : false}
      says={has ? undefined : t('areasKind.term.says')}>
      <Segment
        now={mode}
        options={[{ value: 'new', label: has ? t('areasKind.term.changeThis') : t('areasKind.term.new') }, { value: 'pick', label: t('areasKind.term.pickExisting') }]}
        busy={ctx.busy}
        onPick={setMode}
      />
      {mode === 'pick' ? <PickTerm ctx={ctx} /> : (
      <form className="wk-kind-form" onSubmit={(e) => {
        e.preventDefault();
        const wanted = draft;
        void ctx.run(t('areasKind.term.saving'), has ? t('areasKind.term.saved') : t('areasKind.term.ready'), async (held) => {
          await saveTerm(ctx, held, wanted);
          ctx.setOpen(null);
        });
      }}>
        <label className="wk-field">
          <span>{t('areasKind.term.titleField')}</span>
          <input value={draft.title} maxLength={200} disabled={ctx.busy} placeholder={ctx.title} onChange={(e) => set({ title: e.target.value })} />
        </label>
        <div className="wk-kind-row">
          <label className="wk-field">
            <span>{t('areasKind.term.start')}</span>
            <input type="date" value={draft.date} disabled={ctx.busy} data-kind-date="" onChange={(e) => set({ date: e.target.value })} />
          </label>
          <label className="wk-field">
            <span>{t('areasKind.term.time')}</span>
            <input type="time" value={draft.time} disabled={ctx.busy} onChange={(e) => set({ time: e.target.value })} />
          </label>
        </div>
        <div className="wk-kind-row">
          <label className="wk-field">
            <span>{t('areasKind.term.end')}</span>
            <input type="date" value={draft.endDate} min={draft.date === '' ? undefined : draft.date} disabled={ctx.busy} onChange={(e) => set({ endDate: e.target.value })} />
          </label>
          <label className="wk-field">
            <span>{t('areasKind.term.endTime')}</span>
            <input type="time" value={draft.endTime} disabled={ctx.busy || draft.time === ''} onChange={(e) => set({ endTime: e.target.value })} />
          </label>
        </div>
        <label className="wk-field">
          <span>{t('areasKind.term.place')}</span>
          <input value={draft.place} maxLength={200} disabled={ctx.busy} placeholder={t('areasKind.term.placePlaceholder')} onChange={(e) => set({ place: e.target.value })} />
        </label>
        <WherePick ctx={ctx} label={t('areasKind.term.where')} value={draft.where} onPick={(where) => set({ where })} />
        <div className="wk-actions">
          <button type="submit" className="wk-btn wk-btn-small" disabled={ctx.busy || draft.date === ''} data-kind-term="">{has ? t('areasKind.term.save') : t('areasKind.check.addTerm')}</button>
          {has && <button type="button" className="wk-link-btn" disabled={ctx.busy} onClick={() => ctx.setOpen(null)}>{t('common.cancel')}</button>}
        </div>
      </form>
      )}
    </Tool>
  );
}

/** Ein Termin, der Haupttermin werden kann: einzeln, kein Punkt eines anderen, von mir änderbar. */
interface TermChoice {
  readonly item: OpenedItem;
  /** Steht er schon im Kalender dieses Bereichs — sonst zieht er beim Wählen um. */
  readonly here: boolean;
}

/**
 * EINEN VORHANDENEN TERMIN WÄHLEN. Haupttermin kann nur ein Termin im Kalender
 * des Bereichs sein (der Dienst prüft es); einer aus einem anderen Kalender zieht
 * dafür um — wer ihn sieht, bleibt gleich, seine Punkte gehen über ihren Termin mit.
 */
function PickTerm({ ctx }: { ctx: Ctx }) {
  const { t } = ctx;
  const [choices, setChoices] = useState<readonly TermChoice[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [all, setAll] = useState(false);
  const [find, setFind] = useState('');

  useEffect(() => {
    let live = true;
    void (async () => {
      try {
        const ring = (await keysFor(ctx.who)).ring;
        if (ring === null) throw new WorkspaceError(t('areasKind.pick.keysClosed'));
        const now = Date.now();
        /* Der Dienst gibt höchstens 400 Tage: einen Monat zurück, knapp ein Jahr voraus. */
        const { occurrences } = await loadAgenda(new Date(now - 30 * 86_400_000), new Date(now + 365 * 86_400_000));
        const seen = new Set<string>();
        const single = occurrences.filter((o) => {
          if (seen.has(o.itemId) || o.itemId === ctx.profile.itemId) return false;
          seen.add(o.itemId);
          return o.kind === 'appointment' && o.series.repeatKind === 'none' && (o.parentItemId ?? null) === null;
        });
        const opened = (await openAgenda(ring, single, ctx.areas)).filter((o) => o.editable);
        const list = opened
          .map((item) => ({ item, here: item.occurrence.areaId === ctx.area.areaId }))
          .sort((a, b) => Number(b.here) - Number(a.here) || Date.parse(a.item.occurrence.startsAt) - Date.parse(b.item.occurrence.startsAt));
        if (live) setChoices(list);
      } catch {
        if (live) setFailed(true);
      }
    })();
    return () => { live = false; };
  }, [ctx.who, ctx.areas, ctx.area.areaId, ctx.profile.itemId]);

  if (failed) return <p className="wk-kind-small">{t('areasKind.pick.failed')}</p>;
  if (choices === null) return <Loading lines={2} />;
  const own = choices.filter((c) => c.here);
  if (choices.length === 0) {
    return <p className="wk-kind-small">{t('areasKind.pick.none')}</p>;
  }
  const words = find.trim().toLocaleLowerCase(t.locale).split(/\s+/).filter(Boolean);
  const shown = (all ? choices : own).filter((c) => {
    const text = `${c.item.title} ${c.item.location ?? ''} ${nameOf(ctx, c.item.occurrence.areaId)}`.toLocaleLowerCase(t.locale);
    return words.every((w) => text.includes(w));
  });

  const pick = async (choice: TermChoice) => {
    const o = choice.item.occurrence;
    if (!choice.here) {
      const yes = await ask({
        title: t('areasKind.pick.moveAsk'),
        body: t('areasKind.pick.moveBody', { title: choice.item.title, from: nameOf(ctx, o.areaId), to: ctx.area.name }),
        confirm: t('areasKind.pick.moveAndPick')
      });
      if (!yes) return;
    }
    void ctx.run(t('areasKind.pick.setting'), t('areasKind.pick.set'), async (held) => {
      if (!choice.here) {
        held.step(t('areasKind.pick.moving'));
        const calendar = await createCalendar({ areaId: ctx.area.areaId, title: ctx.area.name, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone });
        /* Das Schema gehört dem alten Kalender — im neuen gilt das universelle (der Dienst setzt es so). */
        await saveEvent(held.ring, { ...draftOf(choice.item), calendarId: calendar.calendarId, schemeId: undefined, values: undefined }, o.itemId);
      }
      await saveProfile(ctx.area.areaId, { itemId: o.itemId });
      ctx.setOpen(null);
    });
  };

  return (
    <>
      {(all ? choices : own).length > 8 && (
        <label className="wk-field">
          <span>{t('common.search')}</span>
          <input value={find} placeholder={t('areasKind.pick.findPlaceholder')} onChange={(e) => setFind(e.target.value)} />
        </label>
      )}
      {!all && own.length === 0 && <p className="wk-kind-small">{t('areasKind.pick.noneHere')}</p>}
      {all && shown.length === 0 && <p className="wk-kind-small">{t('areasKind.pick.noMatch')}</p>}
      <ul className="wk-kind-roles" data-kind-term-pick="">
        {shown.map((c) => {
          const o = c.item.occurrence;
          const when = whenText({ id: o.itemId, startsAt: o.startsAt, endsAt: o.endsAt, allDay: o.allDay, status: null, fields: [] });
          return (
            <li key={o.itemId}>
              <span className="wk-kind-role-name">
                <b>{c.item.title}</b> · {when}{c.item.location ? ` · ${c.item.location}` : ''}
                {!c.here && <span className="wk-kind-small"> · {t('areasKind.pick.calendar', { name: nameOf(ctx, o.areaId) })}</span>}
              </span>
              <div className="wk-actions">
                <button type="button" className="wk-btn wk-btn-line wk-btn-small" disabled={ctx.busy} onClick={() => void pick(c)}>
                  {c.here ? t('common.select') : t('areasKind.pick.moveAndPick')}
                </button>
              </div>
            </li>
          );
        })}
      </ul>
      {own.length < choices.length && (
        <div className="wk-actions">
          <button type="button" className="wk-link-btn" onClick={() => setAll(!all)}>
            {all ? t('areasKind.pick.onlyHere') : t('areasKind.pick.others', { count: choices.length - own.length })}
          </button>
        </div>
      )}
    </>
  );
}

async function saveTerm(ctx: Ctx, held: Held, draft: TermDraft): Promise<void> {
  const term = mainTermOf(draft);
  if (term === null) throw new WorkspaceError(ctx.t('areasKind.act.needStart'));
  const itemId = ctx.profile.itemId;
  const was = ctx.profile.item;
  const saved = await savePublishedItem(held.ring, {
    areaId: ctx.area.areaId,
    visibilityAreaId: draft.where,
    /* Wem der Termin gehört und sein Status bleiben. */
    ownerRoleId: (itemId === null ? null : was?.ownerRoleId) ?? held.person.id,
    status: itemId === null ? null : was?.status ?? null,
    /* Er bleibt im Kalender des Bereichs, auch wenn ihn ein anderer Bereich zeigt. */
    calendarId: itemId === null ? null : was?.calendarId ?? ctx.world.calendarId,
    item: { title: draft.title.trim() || ctx.title, location: draft.place, notes: draft.notes, ...term },
    ...(itemId === null ? {} : { itemId })
  });
  if (itemId === null) await saveProfile(ctx.area.areaId, { itemId: saved });
}

async function addPoint(ctx: Ctx, held: Held, point: PointDraft): Promise<void> {
  const itemId = ctx.profile.itemId;
  if (itemId === null) throw new WorkspaceError(ctx.t('areasKind.act.termFirst'));
  const term = mainTermOf({ date: point.date, time: point.time, endDate: point.date, endTime: point.endTime });
  if (term === null) throw new WorkspaceError(ctx.t('areasKind.act.needPointDay'));
  await savePublishedItem(held.ring, {
    areaId: ctx.area.areaId,
    visibilityAreaId: ctx.profile.item?.visibilityAreaId ?? ctx.publishTo,
    ownerRoleId: held.person.id,
    item: { title: point.title.trim(), location: point.place, ...term },
    parentItemId: itemId
  });
}

async function placeProgram(ctx: Ctx): Promise<void> {
  if (ctx.main === null || ctx.profile.itemId === null) throw new WorkspaceError(ctx.t('areasKind.act.mainAndTermFirst'));
  await addToPage(ctx.main, [{ kind: 'program', config: { title: ctx.t('areasKind.act.programTitle'), calendar: ctx.world.calendarId ?? '', item: ctx.profile.itemId }, box: { colSpan: 6, rowSpan: 5 } }]);
}
