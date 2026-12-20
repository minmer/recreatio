/**
 * Der eigene Kalender — die Rechnerei, getrennt vom Zeichnen, damit sie sich
 * prüfen lässt: welche Tage eine Ansicht zeigt, was ein Termin für eine Farbe
 * hat, und wie sich Termine, die sich überschneiden, eine Spalte teilen.
 *
 * <b>Termine und Reservierungen sind hier EIN Ding</b> (`CalEvent`): etwas,
 * das zu einer Zeit ist und Leuten gehört. Woher es kommt, sagt `source` —
 * gezeichnet wird es gleich, bedient verschieden.
 *
 * <b>Aufgaben sind es nicht</b> (0057). Ein Gebet mit einem Fenster von
 * sechs Stunden ist kein Termin, der sechs Stunden dauert: als Kasten im
 * Raster nahm es den Terminen den Platz, und an einem Tag mit fünf Horen
 * bestand die Woche aus Gebetszeiten. Aufgaben sind darum Marken
 * (`TaskMark`): eine schmale Schiene am Rand des Tages, eine Zeile mit dem
 * Stand je Tag — und die Liste zum Abhaken, wenn man sie aufmacht. Wer die
 * Schiene anklickt, tauscht (2026-10-17): die Aufgaben bekommen die Breite
 * (`laneDay`), die Termine werden zur Schiene.
 */

import type { AgendaClaim, OpenedItem } from './agenda';
import {
  sameInstant, type AgendaBookings, type AgendaOffer, type BookingResource, type HeldClaim
} from './calendarBookings';
import { addDays, addMonths, firstOfMonth, mondayOf, startOfDay } from '../core/dayMath';
import { afterState, windowState, type OpenTask, type TaskOccurrence, type WindowState } from './tasks';

export type CalView = 'day' | 'week' | 'month' | 'list';

export interface CalEvent {
  readonly key: string;
  /**
   * <code>
   *   item      ein Termin
   *   offer     ein angebotener Termin eines Dings — mit dem, was an ihm hängt
   *   booking   eine frei gewählte Zeit an einem Ding (ein Haus, ein Saal)
   *   claim     meine eigene Reservierung
   * </code>
   */
  readonly source: 'item' | 'offer' | 'booking' | 'claim';
  readonly title: string;
  readonly start: Date;
  readonly end: Date;
  readonly allDay: boolean;

  /** Wer es sieht. */
  readonly areaId: string;

  /** 0058 — in welchem Kalender (daran hängen Farbe und Filter); Buchungen ohne Kalender: fehlt. */
  readonly calendarId?: string;

  /** 0058 — eine meiner Rollen muss da sein (die Messe, die ICH feiere). */
  readonly mine?: boolean;
  readonly cancelled: boolean;

  readonly item?: OpenedItem;
  /** 0074 — Teil welches Termins (auf einer Seite, ohne `item`; im Arbeitsplatz steht es am Termin). */
  readonly program?: ProgramPlace;
  /** 0073 — wohin „Więcej informacji" führt (auf einer Seite, ohne `item`). */
  readonly link?: { readonly url: string; readonly label: string | null };
  readonly claim?: AgendaClaim;
  readonly offer?: AgendaOffer;
  readonly booking?: HeldClaim;
  readonly resource?: BookingResource;
}

/** 0074 — wo ein Termin im Programm steht: er selbst, sein Ganzes, seine Stelle. */
interface ProgramPlace {
  readonly itemId: string;
  readonly parentItemId: string | null;
  readonly position: number | null;
}

export const programOf = (e: CalEvent): ProgramPlace | null =>
  e.program ?? (e.item === undefined ? null : {
    itemId: e.item.occurrence.itemId,
    parentItemId: e.item.occurrence.parentItemId ?? null,
    position: e.item.occurrence.position ?? null
  });

/**
 * 0074 — DIE TERMINE EINES TAGES ALS BAUM: jedes Ganze, darunter seine Teile
 * (nach Stelle, dann Zeit), beliebig tief. Ein Teil, dessen Ganzes an diesem
 * Tag nicht dasteht, steht für sich. Für Liste und Monat.
 */
export function treeOrder(events: readonly CalEvent[]): { event: CalEvent; depth: number; parts: number }[] {
  const ids = new Set(events.map((e) => programOf(e)?.itemId).filter((id): id is string => id !== undefined));
  const childrenOf = new Map<string, CalEvent[]>();
  const roots: CalEvent[] = [];
  for (const e of events) {
    const parent = programOf(e)?.parentItemId ?? null;
    if (parent !== null && ids.has(parent) && parent !== programOf(e)?.itemId) {
      childrenOf.set(parent, [...(childrenOf.get(parent) ?? []), e]);
    } else {
      roots.push(e);
    }
  }
  const byPlace = (a: CalEvent, b: CalEvent) =>
    ((programOf(a)?.position ?? 1e9) - (programOf(b)?.position ?? 1e9)) || a.start.getTime() - b.start.getTime();
  const count = (e: CalEvent): number => {
    const id = programOf(e)?.itemId;
    return id === undefined ? 0 : (childrenOf.get(id) ?? []).reduce((n, c) => n + 1 + count(c), 0);
  };
  const out: { event: CalEvent; depth: number; parts: number }[] = [];
  const walk = (e: CalEvent, depth: number, seen: Set<string>) => {
    out.push({ event: e, depth, parts: count(e) });
    const id = programOf(e)?.itemId;
    if (id === undefined || seen.has(id)) return;
    seen.add(id);
    for (const child of [...(childrenOf.get(id) ?? [])].sort(byPlace)) walk(child, depth + 1, seen);
  };
  /* Gleich früh: das längere zuerst — wie im Raster, wo es links steht. */
  for (const root of [...roots].sort((a, b) => Number(wholeDay(b)) - Number(wholeDay(a)) || a.start.getTime() - b.start.getTime() || b.end.getTime() - a.end.getTime())) walk(root, 0, new Set());
  return out;
}

/** Der Link eines Termins — aus dem geöffneten Termin oder vom Baustein mitgegeben. */
export const linkOfEvent = (e: CalEvent): { url: string; label: string | null } | null =>
  e.link ?? (e.item?.link != null ? { url: e.item.link, label: e.item.linkLabel } : null);

/** Welche Tage eine Ansicht zeigt. Das Ende ist ausschliesslich. */
export function viewRange(view: CalView, anchor: Date): { from: Date; to: Date } {
  const at = startOfDay(anchor);
  switch (view) {
    case 'day': return { from: at, to: addDays(at, 1) };
    case 'week': return { from: mondayOf(at), to: addDays(mondayOf(at), 7) };
    case 'month': {
      const start = mondayOf(firstOfMonth(at));
      return { from: start, to: addDays(start, 42) };
    }
    case 'list': return { from: at, to: addDays(at, 30) };
  }
}

/** 2026-12-20 — die Tage, mit denen der Kalender aufgeht (für das Holen im Voraus, `workspace/workspaceAhead.ts`). */
export const openingRange = (view: string, narrow: boolean, now = new Date()): { from: Date; to: Date } =>
  viewRange((['day', 'week', 'month', 'list'] as const).includes(view as CalView) ? view as CalView : narrow ? 'list' : 'week', now);

/**
 * 2026-10-17 — DER MONAT, AUFGEDECKT: `before` Monate davor und `after`
 * danach dazu — ganze Wochen, mindestens die sechs des Monatsblatts.
 */
export function monthsRange(anchor: Date, before: number, after: number): { from: Date; to: Date } {
  const from = mondayOf(addMonths(anchor, -before));
  const lastDay = addDays(addMonths(anchor, after + 1), -1);
  const to = addDays(mondayOf(lastDay), 7);
  return { from, to: to.getTime() < addDays(from, 42).getTime() ? addDays(from, 42) : to };
}

/** Ein Schritt vor oder zurück: ein Tag, eine Woche, ein Monat, dreissig Tage. */
export function stepView(view: CalView, anchor: Date, direction: 1 | -1): Date {
  switch (view) {
    case 'day': return addDays(startOfDay(anchor), direction);
    case 'week': return addDays(startOfDay(anchor), direction * 7);
    case 'month': return addMonths(anchor, direction);
    case 'list': return addDays(startOfDay(anchor), direction * 30);
  }
}

/**
 * DIE FARBE EINER GRUPPE — aus ihrer Kennung, also immer dieselbe, auf jedem
 * Gerät, ohne dass sie irgendwo gespeichert wäre. Nur der Farbton; Helligkeit
 * und Sättigung setzt das Thema (hell oder dunkel).
 */
export function hueOf(areaId: string): number {
  /*
   * FNV-1a, nicht die einfache Summe (0058): Kennungen, die kurz nacheinander
   * entstehen (UUIDv7), unterscheiden sich nur in den letzten Zeichen — mit
   * der Summe bekamen zwei Kalender derselben Gruppe fast dieselbe Farbe.
   */
  let hash = 0x811c9dc5;
  for (let i = 0; i < areaId.length; i++) {
    hash ^= areaId.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0) % 360;
}

/**
 * Alles, was zu einer Zeit ist, in eine Liste: Termine, angebotene Termine mit
 * ihren Reservierungen, frei gewählte Zeiten an Dingen, meine eigenen
 * Reservierungen.
 *
 * <b>Ein angebotener Termin ist der Termin selbst</b> — er steht nicht ein
 * zweites Mal da. Heisst er nur „Termin", bekommt er den Namen seines Dings
 * („Spotkanie z księdzem"). Meine eigene Reservierung auf ihm steht nicht
 * doppelt: sie ist schon unter seinen Plätzen.
 */
export function buildEvents(
  items: readonly OpenedItem[], claims: readonly AgendaClaim[], reservations: AgendaBookings
): CalEvent[] {
  const out: CalEvent[] = [];
  const resources = new Map(reservations.resources.map((r) => [r.resourceId, r]));
  const used = new Set<AgendaOffer>();

  for (const one of items) {
    const o = one.occurrence;
    const offer = reservations.offers.find((x) => x.itemId === o.itemId && sameInstant(x.occurrenceAt, o.occurrenceAt));
    const resource = offer === undefined ? undefined : resources.get(offer.resourceId);
    if (offer !== undefined) used.add(offer);

    out.push({
      key: `i:${o.itemId}:${o.occurrenceAt}`,
      source: offer === undefined ? 'item' : 'offer',
      title: !one.named && resource !== undefined ? resource.name : one.title,
      start: new Date(o.startsAt),
      end: new Date(o.endsAt),
      allDay: o.allDay,
      areaId: o.visibilityAreaId,
      calendarId: o.calendarId,
      mine: o.mine === true,
      cancelled: o.status === 'cancelled',
      item: one,
      offer,
      resource
    });
  }

  /* Angebote in einem Terminarz, den ich nicht halte, aber am Ding lesen darf. */
  for (const offer of reservations.offers) {
    if (used.has(offer)) continue;
    const resource = resources.get(offer.resourceId);
    if (resource === undefined) continue;
    out.push({
      key: `o:${offer.itemId}:${offer.occurrenceAt}`,
      source: 'offer',
      title: resource.name,
      start: new Date(offer.startsAt),
      end: new Date(offer.endsAt),
      allDay: false,
      areaId: resource.areaId,
      calendarId: resource.calendarId ?? undefined,
      cancelled: false,
      offer,
      resource
    });
  }

  for (const { resourceId, claim } of reservations.bookings) {
    const resource = resources.get(resourceId);
    if (resource === undefined) continue;
    out.push({
      key: `b:${claim.claimId}`,
      source: 'booking',
      title: resource.name,
      start: new Date(claim.startsAt),
      end: new Date(claim.endsAt),
      allDay: false,
      areaId: resource.areaId,
      cancelled: false,
      booking: claim,
      resource
    });
  }

  const shown = new Set([
    ...reservations.offers.flatMap((o) => o.claims.map((c) => c.claimId)),
    ...reservations.bookings.map((b) => b.claim.claimId)
  ]);

  for (const claim of claims) {
    if (shown.has(claim.claimId)) continue;
    out.push({
      key: `c:${claim.claimId}`,
      source: 'claim',
      title: claim.resourceName,
      start: new Date(claim.startsAt),
      end: new Date(claim.endsAt),
      allDay: false,
      areaId: claim.areaId,
      cancelled: false,
      claim
    });
  }

  return out.sort((a, b) => a.start.getTime() - b.start.getTime() || b.end.getTime() - a.end.getTime());
}

/* -- Aufgaben: Marken, keine Termine (0057) ------------------------------------------- */

type TaskState = WindowState | 'due' | 'late';

export interface TaskMark {
  readonly key: string;
  readonly task: OpenTask;
  /** Das Vorkommen eines Fensters — `null` bei „co pewien czas" (after). */
  readonly occurrence: TaskOccurrence | null;
  readonly start: Date;
  /** Ende des Fensters; bei „after" gleich dem Anfang. */
  readonly end: Date;
  readonly state: TaskState;
  readonly areaId: string;

  /**
   * 0088 — AN WELCHEM TAG ES STEHT. Meist der Tag seines Anfangs; was vorbei ist
   * und weder erledigt noch abgesagt, steht HEUTE — gleich wie lange es her ist
   * (`carried`), bis jemand es abhakt oder auslässt.
   */
  readonly on: Date;
  readonly carried: boolean;
}

/** Erledigt oder abgesagt — dann drängt es nicht mehr. */
export const settled = (mark: TaskMark): boolean => mark.state === 'done' || mark.state === 'skipped';

/** Jetzt dran — offen im Fenster, oder fällig. */
export const pressing = (mark: TaskMark): boolean => mark.state === 'open' || mark.state === 'due';

/** Versäumt — das Fenster ist vorbei, oder es ist überfällig. */
export const behind = (mark: TaskMark): boolean => mark.state === 'missed' || mark.state === 'late';

export function taskMarks(tasks: readonly OpenTask[], now: Date, range: { from: Date; to: Date }): TaskMark[] {
  const out: TaskMark[] = [];
  const today = startOfDay(now);
  /* Heute steht im gezeigten Zeitraum — dann gehört das Liegengebliebene dorthin. */
  const todayShown = today < range.to && addDays(today, 1) > range.from;

  for (const task of tasks) {
    if (task.kind !== 'after') {
      for (const occurrence of [...(task.overdue ?? []), ...task.occurrences]) {
        const start = new Date(occurrence.at);
        const state = windowState(occurrence, now);
        /*
           0088 — VORBEI, ABER NICHT ENTSCHIEDEN: es steht heute, nicht an seinem
           Tag — auch nach Wochen. Wer in eine vergangene Woche blättert, sieht
           es dort, solange heute nicht im Bild ist.
        */
        const carried = state === 'missed' && start < today && todayShown;
        if (state === 'missed' && start < today && !todayShown && (start < range.from || start >= range.to)) continue;
        out.push({
          key: `t:${task.taskId}:${occurrence.at}`,
          task, occurrence, start,
          end: new Date(Math.max(new Date(occurrence.endsAt).getTime(), start.getTime())),
          state,
          areaId: task.areaId,
          on: carried ? today : startOfDay(start),
          carried
        });
      }
    } else {
      const { due, late } = afterState(task, now);
      /* Ist sie überfällig, steht sie HEUTE da — nicht an einem vergangenen Tag, den niemand mehr ansieht. */
      const carried = late && due < today;
      const shown = carried ? now : due;
      if (shown >= range.from && shown < range.to) {
        out.push({
          key: `a:${task.taskId}`, task, occurrence: null, start: shown, end: shown, state: late ? 'late' : 'due', areaId: task.areaId,
          on: startOfDay(shown), carried
        });
      }
    }
  }

  return out.sort((a, b) => a.start.getTime() - b.start.getTime());
}

/** Die Aufgaben EINES Tages — nach ihrem Anfang; ein Fenster über Mitternacht gehört zu dem Tag, an dem es aufgeht. */
export const marksOn = (marks: readonly TaskMark[], day: Date): TaskMark[] => {
  const from = startOfDay(day).getTime();
  return marks.filter((m) => m.on.getTime() === from);
};

/** Der Stand eines Tages, für die Zeile über dem Raster und die Monatszelle. */
export function tally(marks: readonly TaskMark[]): { total: number; settled: number; pressing: number; behind: number } {
  return {
    total: marks.length,
    settled: marks.filter(settled).length,
    pressing: marks.filter(pressing).length,
    behind: marks.filter(behind).length
  };
}

interface Railed {
  readonly mark: TaskMark;
  /** Minuten ab Mitternacht dieses Tages. */
  readonly top: number;
  readonly height: number;
  readonly lane: number;
}

/** Wie viele Fenster nebeneinander auf der Schiene stehen — mehr passt in ihre Breite nicht. */
const RAIL_LANES = 3;

/**
 * DIE SCHIENE eines Tages: jedes Fenster ein Strich am Rand, nebeneinander,
 * wenn sie sich überschneiden — höchstens `RAIL_LANES`, dann teilen sie sich
 * einen. Ein Fenster über Mitternacht steht an beiden Tagen, jeweils bis zum Rand.
 */
export function railDay(marks: readonly TaskMark[], day: Date): Railed[] {
  const from = startOfDay(day).getTime();
  const to = addDays(startOfDay(day), 1).getTime();
  const ends: number[] = [];
  const out: Railed[] = [];

  for (const mark of marks) {
    /* Was von früher heute steht, hat heute keine Uhrzeit — es steht in der Zeile des Tages, nicht auf der Schiene. */
    if (mark.carried) continue;
    const start = mark.start.getTime();
    const end = Math.max(mark.end.getTime(), start + 20 * 60_000);
    if (end <= from || start >= to) continue;

    const top = (Math.max(start, from) - from) / 60_000;
    const bottom = (Math.min(end, to) - from) / 60_000;

    let lane = ends.findIndex((until) => until <= top);
    if (lane < 0) lane = ends.length < RAIL_LANES ? ends.length : out.length % RAIL_LANES;
    ends[lane] = Math.max(ends[lane] ?? 0, bottom);

    out.push({ mark, top, height: Math.max(bottom - top, 10), lane });
  }

  return out;
}

export interface Laned {
  readonly mark: TaskMark;
  /** Minuten ab Mitternacht dieses Tages. */
  readonly top: number;
  readonly height: number;
  /** Lage als Anteil der Breite (0…1). */
  readonly x: number;
  readonly w: number;
}

/** Wie hoch ein Kasten einer Aufgabe mindestens ist — Häkchen und Name brauchen eine Zeile. */
const TASK_MIN = 30;

/**
 * 2026-10-17 — DIE AUFGABEN BREIT. Wer auf ihre Schiene klickt, gibt ihnen den
 * Tag: dann stehen sie als Kästen im Raster (und die Termine als Schiene).
 * Was sich überschneidet, steht nebeneinander, wie bei Terminen. Was von
 * früher heute steht (`carried`), hat heute keine Uhrzeit — es bleibt in der
 * Zeile des Tages.
 */
export function laneDay(marks: readonly TaskMark[], day: Date): Laned[] {
  const from = startOfDay(day).getTime();
  const to = addDays(startOfDay(day), 1).getTime();
  const timed = marks
    .filter((mark) => !mark.carried)
    .map((mark) => {
      const start = mark.start.getTime();
      const end = Math.max(mark.end.getTime(), start + TASK_MIN * 60_000);
      return { mark, top: (Math.max(start, from) - from) / 60_000, bottom: (Math.min(end, to) - from) / 60_000, inside: end > from && start < to };
    })
    .filter((one) => one.inside)
    .sort((a, b) => a.top - b.top || b.bottom - a.bottom);

  const out: Laned[] = [];
  let group: { mark: TaskMark; top: number; bottom: number; column: number }[] = [];
  let groupEnd = -1;
  const flush = () => {
    const columns = Math.max(1, ...group.map((g) => g.column + 1));
    for (const g of group) out.push({ mark: g.mark, top: g.top, height: Math.max(g.bottom - g.top, 15), x: g.column / columns, w: 1 / columns });
    group = [];
  };
  for (const one of timed) {
    if (one.top >= groupEnd && group.length > 0) flush();
    if (group.length === 0) groupEnd = one.bottom;
    const taken = new Set(group.filter((g) => g.bottom > one.top).map((g) => g.column));
    let column = 0;
    while (taken.has(column)) column++;
    group.push({ mark: one.mark, top: one.top, bottom: one.bottom, column });
    groupEnd = Math.max(groupEnd, one.bottom);
  }
  if (group.length > 0) flush();
  return out;
}

/** Ob etwas an diesem Tag stattfindet — auch ein Stück eines mehrtägigen. */
export const onDay = (event: CalEvent, day: Date): boolean => {
  const from = startOfDay(day).getTime();
  const to = addDays(startOfDay(day), 1).getTime();
  return event.start.getTime() < to && Math.max(event.end.getTime(), event.start.getTime() + 1) > from;
};

/** Ganztägig — oder so lang, dass es im Tagesraster nichts zu suchen hat (über einen Tag). */
export const wholeDay = (event: CalEvent): boolean =>
  event.allDay || event.end.getTime() - event.start.getTime() >= 24 * 3600_000;

export interface Placed {
  readonly event: CalEvent;
  /** Minuten ab Mitternacht dieses Tages. */
  readonly top: number;
  readonly height: number;
  readonly column: number;
  readonly columns: number;
  /** 0074 — Lage als Anteil der Tagesbreite (0…1); Teile stehen IN ihrem Ganzen, eingerückt. */
  readonly x: number;
  readonly w: number;
  /** 0 — ein Termin für sich; 1 — ein Teil; 2 — ein Teil eines Teils … */
  readonly depth: number;
  /** Stehen Teile in ihm? Dann trägt er Zeit und Titel in EINER Kopfzeile. */
  readonly nested: boolean;
}

/** Wie weit ein Teil in seinem Ganzen eingerückt ist — als Anteil der Breite des Ganzen. */
const PART_INSET = 0.12;

/**
 * WER NEBEN WEM STEHT. Termine eines Tages, die sich überschneiden, bilden
 * eine Gruppe und teilen sich die Breite: jeder bekommt die erste Spalte, in
 * der gerade nichts ist. So bleibt jeder lesbar, und keiner liegt über dem
 * anderen — wie in jedem Kalender, den man kennt.
 */
/**
 * 2026-10-17 — `inset`: wie weit Teile eingerückt sind (Anteil der Breite des
 * Ganzen). Mit `headerMinutes = 0` und einem breiten `inset` steht das Ganze
 * mit Zeit und Titel in einem Streifen LINKS, und seine Teile stehen rechts
 * daneben genau zu ihrer Zeit — ohne Kopfzeile, die den ersten Teil
 * zusammendrückt (Tagesansicht mit Platz, `CalendarApp.tsx`).
 */
export function placeDay(events: readonly CalEvent[], day: Date, headerMinutes = 0, inset = PART_INSET): Placed[] {
  const from = startOfDay(day).getTime();
  const to = addDays(startOfDay(day), 1).getTime();

  const timed = events
    .filter((e) => !wholeDay(e) && onDay(e, day))
    .map((event) => {
      const start = Math.max(event.start.getTime(), from);
      const end = Math.min(Math.max(event.end.getTime(), event.start.getTime() + 15 * 60_000), to);
      return { event, top: (start - from) / 60_000, bottom: Math.max((end - from) / 60_000, (start - from) / 60_000 + 20) };
    })
    .sort((a, b) => a.top - b.top || b.bottom - a.bottom);

  /*
   * 0074 — TEILE STEHEN IN IHREM GANZEN. Ein Termin, dessen Ganzes an diesem
   * Tag dasteht und dessen Zeit es berührt, bekommt keine eigene Spalte neben
   * ihm, sondern steht eingerückt darin — und seine Teile wieder in ihm.
   */
  type Timed = (typeof timed)[number];
  const byItem = new Map<string, Timed>();
  for (const one of timed) {
    const id = programOf(one.event)?.itemId;
    if (id !== undefined && !byItem.has(id)) byItem.set(id, one);
  }
  const parentOf = (one: Timed): Timed | null => {
    const place = programOf(one.event);
    const parent = place?.parentItemId == null ? undefined : byItem.get(place.parentItemId);
    if (parent === undefined || parent === one) return null;
    return parent.top < one.bottom && one.top < parent.bottom ? parent : null;
  };
  const children = new Map<Timed, Timed[]>();
  const roots: Timed[] = [];
  for (const one of timed) {
    const parent = parentOf(one);
    if (parent === null) roots.push(one);
    else children.set(parent, [...(children.get(parent) ?? []), one]);
  }

  const placed: Placed[] = [];

  /** Geschwister nebeneinander, wo sie sich überschneiden — in der Breite `w0` ab `x0`. */
  const layout = (siblings: readonly Timed[], x0: number, w0: number, depth: number, floor: number, seen: Set<Timed>) => {
    const list = [...siblings].sort((a, b) => a.top - b.top || b.bottom - a.bottom);
    let group: { one: Timed; top: number; bottom: number; column: number }[] = [];
    let groupEnd = -1;

    const flush = () => {
      const columns = Math.max(1, ...group.map((g) => g.column + 1));
      for (const g of group) {
        const x = x0 + (w0 * g.column) / columns;
        const w = w0 / columns;
        /* Ein Teil, das mit seinem Ganzen beginnt, rückt unter dessen Kopfzeile. */
        const top = Math.max(g.top, Math.min(floor, g.bottom - 15));
        const inner = children.get(g.one) ?? [];
        placed.push({ event: g.one.event, top, height: g.bottom - top, column: g.column, columns, x, w, depth, nested: inner.length > 0 });
        if (inner.length > 0 && !seen.has(g.one)) {
          seen.add(g.one);
          const indent = w * inset;
          layout(inner, x + indent, w - indent, depth + 1, top + headerMinutes, seen);
        }
      }
      group = [];
    };

    for (const one of list) {
      if (one.top >= groupEnd && group.length > 0) flush();
      if (group.length === 0) groupEnd = one.bottom;
      const taken = new Set(group.filter((g) => g.bottom > one.top).map((g) => g.column));
      let column = 0;
      while (taken.has(column)) column++;
      group.push({ one, top: one.top, bottom: one.bottom, column });
      groupEnd = Math.max(groupEnd, one.bottom);
    }
    if (group.length > 0) flush();
  };

  layout(roots, 0, 1, 0, -Infinity, new Set());
  return placed;
}
