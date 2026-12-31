/**
 * 0133 — DAS GEMEINSAME der Werkzeuge eines Bereichs (`AreaKindPanel`, `KindTerm`, `SchoolTools`, `ClassTools`): was der Reiter
 * geladen hat (`World`), der Griff darauf (`Ctx`, `Held`), ein Werkzeug als Zeile (`Tool`) und Bausteine ans Ende einer Seite (`addToPage`).
 */

import { type ReactNode } from 'react';

import { type ChatRow } from '../chat/chat';
import { type ProgramNode } from '../calendar/program';
import { newId } from '../core/ids';
import type { Ring, SealedRole } from '../core/keys';
import { t as tApp, type T } from '../core/i18n';
import { WorkspaceError, type Who } from '../core/session';
import { type EventCard } from '../events/events';
import { type LibraryRow, type OpenLibrary } from '../library/library';
import { type ModuleRow } from '../modules/module';
import { BREAKPOINTS, COLUMNS, frameFor, snapColSpan, snapRowSpan, type Breakpoint, type Frame } from '../pages/layout';
import { loadPage, saveParts, toDraft, type DraftPart, type PageContent } from '../pages/page';
import { type PageImageRow } from '../pages/pageImages';
import { type PageCard } from '../workspace/desk';
import { docOrder, isDocPage, stack } from '../pages/doc/docModel';
import { type AreaRow } from './area';
import { type CourseBaseRef } from './courseBases';
import { type CardText, type Profile, type ProfileState } from './profile';

export const failure = (e: unknown, fallback: string): string => (e instanceof WorkspaceError ? e.message : fallback);

/** Ein Baustein, der auf eine Seite kommt — unter alles, was dort steht. */
export interface NewPart {
  readonly kind: string;
  readonly config: Record<string, string>;
  readonly box: { readonly colSpan: number; readonly rowSpan: number };
  readonly id?: string;
  readonly moduleId?: string | null;
  readonly audienceAreaId?: string | null;
}

/** Je Bildschirmgrösse ein Rahmen unter dem tiefsten Baustein. */
function below(parts: readonly DraftPart[], box: NewPart['box']): Partial<Record<Breakpoint, Frame>> {
  const out: Partial<Record<Breakpoint, Frame>> = {};
  for (const bp of BREAKPOINTS) {
    const bottom = parts.reduce((low, part) => {
      const frame = frameFor(part, bp);
      return Math.max(low, frame.position.row + snapRowSpan(frame.size.rowSpan));
    }, 1);
    out[bp] = { position: { row: bottom, col: 1 }, size: { colSpan: snapColSpan(box.colSpan, COLUMNS[bp]), rowSpan: snapRowSpan(box.rowSpan) } };
  }
  return out;
}

/** Bausteine ans Ende einer Seite — die anderen bleiben, wie sie sind. */
export async function addToPage(path: string, wanted: readonly NewPart[]): Promise<void> {
  const page = await loadPage(path);
  if (page.locked === true) throw new WorkspaceError(tApp('areasKind.pageSealed'));
  let parts: DraftPart[] = page.parts.map(toDraft);
  /* 2026-12-29 — an empty page becomes a document, and a document stays one: in order, without places. */
  if ((parts.length === 0 && (page.mode ?? 'page') === 'page') || isDocPage(parts)) {
    await saveParts(path, stack([...docOrder(parts), ...wanted.map((one): DraftPart => ({
      id: one.id ?? newId(), moduleId: one.moduleId ?? null, kind: one.kind, layout: {}, config: one.config,
      ...(one.audienceAreaId == null ? {} : { audienceAreaId: one.audienceAreaId })
    }))]));
    return;
  }
  for (const one of wanted) {
    parts = [...parts, {
      id: one.id ?? newId(),
      moduleId: one.moduleId ?? null,
      kind: one.kind,
      layout: below(parts, one.box),
      config: one.config,
      ...(one.audienceAreaId == null ? {} : { audienceAreaId: one.audienceAreaId })
    }];
  }
  await saveParts(path, parts);
}

export interface RoleSeen {
  readonly roleId: string;
  /** Der Schlüssel, unter dem der Bereich sie kennt (Reiter und JSON-Import teilen ihn: „participants"). */
  readonly key: string | null;
  readonly name: string | null;
  readonly level: 'read' | 'write' | 'admin';
  readonly mine: boolean;
  readonly wrapPublicKey: string;
}

export interface World {
  readonly card: CardText | null;
  /** Formulare des Bereichs (mit Unterformularen). */
  readonly forms: readonly ModuleRow[];
  readonly chats: readonly ChatRow[];
  /** Die Hauptseite, wie ihr Editor sie sieht. */
  readonly page: PageContent | null;
  /** Bilder der Hauptseite und der Seite danach. */
  readonly images: readonly PageImageRow[];
  readonly program: ProgramNode | null;
  readonly calendarId: string | null;
  /** Die Karte, wie sie draussen steht (`null`: nicht öffentlich). */
  readonly publicCard: EventCard | null;
  /** Meine Seiten (ohne zweite Namen). */
  readonly pages: readonly PageCard[];
  readonly roles: readonly RoleSeen[];
  /**
   * 2026-11-01 — DIE BAZY DES KURSES (`courseBases.ts`), beliebig viele: die des Bereichs, die gemerkten (Art
   * `library`) und die, aus denen die Hauptseite etwas zeigt. Jede bleibt, wo sie ist; keine wird dafür geändert.
   */
  readonly bases: readonly CourseBase[];
  /** Bestehende Bazy anderer Bereiche (mit Namen), die der Kurs noch nicht nutzt: „Dodaj istniejącą". */
  readonly otherBases: readonly OpenLibrary[];
  /** 2026-12-30 — the worlds of Orbis attached to it (`worldsIn`). `row`: `null`, I cannot read it (any more), or it is a public one of another group. */
  readonly worlds: readonly { readonly libraryId: string; readonly row: LibraryRow | null; readonly name: string | null }[];
  /** Worlds that are not attached yet. */
  readonly otherWorlds: readonly OpenLibrary[];
  /** Die Namen der Bazy, die geöffnet werden konnten. */
  readonly baseNames: ReadonlyMap<string, string>;
  /** Bereiche ausser dem Kurs, die die Rolle der Uczący się liest. */
  readonly learnersIn: ReadonlySet<string>;
}

/** 2026-11-01 — eine Baza des Kurses: wo sie liegt, warum sie dazugehört, was die Hauptseite von ihr zeigt. */
export interface CourseBase extends CourseBaseRef {
  /** Ihre Zeile — `null`: ich kann sie nicht (mehr) lesen. */
  readonly row: LibraryRow | null;
  readonly name: string | null;
}

export interface RoleDef {
  readonly key: string;
  readonly label: string;
  readonly capability: 'read' | 'write' | 'admin';
  readonly says: string;
  readonly link: string;
  /** Der polnische Name aus der Zeit vor den Sprachen — ältere Rollen heissen so. */
  readonly legacy?: string;
}

export interface Held {
  readonly ring: Ring;
  readonly person: SealedRole;
  readonly step: (what: string) => void;
}

/** Ein Handgriff — was er zurückgibt, steht danach als Hinweis da. */
export type Act = (held: Held) => Promise<string | void>;

export interface Ctx {
  readonly who: Who;
  readonly area: AreaRow;
  readonly areas: readonly AreaRow[];
  readonly state: ProfileState;
  readonly profile: Profile;
  readonly world: World;
  readonly busy: boolean;
  readonly run: (what: string, done: string, act: Act) => Promise<void>;
  /** Der Titel der Wizytówka, sonst der Name des Bereichs. */
  readonly title: string;
  readonly publishTo: string;
  readonly main: string | null;
  /** Das Formular zgłoszeń: das auf der Hauptseite, sonst das erste. */
  readonly signup: ModuleRow | null;
  readonly open: string | null;
  readonly setOpen: (id: string | null) => void;
  /** Die Wörter in der Sprache des Reiters. */
  readonly t: T;
}

export const nameOf = (ctx: Ctx, areaId: string): string =>
  areaId === ctx.area.areaId ? ctx.area.name : ctx.areas.find((a) => a.areaId === areaId)?.name ?? ctx.t('areasKind.otherArea');

export function Tool({ id, name, ok, says, children }: { id: string; name: string; ok: boolean | null; says?: ReactNode; children?: ReactNode }) {
  return (
    <li id={`kind-${id}`} className={`wk-kind-tool${ok === true ? ' is-ok' : ok === false ? ' is-missing' : ''}`} data-tool={id}>
      <span className="wk-kind-mark" aria-hidden="true">{ok === true ? '✓' : ok === false ? '+' : '·'}</span>
      <div className="wk-kind-tool-body">
        <h3 className="wk-kind-tool-name">{name}</h3>
        {says !== undefined && <p className="wk-kind-tool-says">{says}</p>}
        {children}
      </div>
    </li>
  );
}

/* == Rollen der Arten ============================================================ */

export const ORGANISERS: RoleDef = {
  key: 'organisers', capability: 'admin', legacy: 'Organizatorzy', // i18n-ignore — der Name älterer Rollen
  get label() { return tApp('areasKind.role.organisers.label'); }, get says() { return tApp('areasKind.role.organisers.says'); }, get link() { return tApp('areasKind.role.organisers.link'); }
};

export const HELPERS: RoleDef = {
  key: 'helpers', capability: 'write', legacy: 'Pomocnicy', // i18n-ignore — der Name älterer Rollen
  get label() { return tApp('areasKind.role.helpers.label'); }, get says() { return tApp('areasKind.role.helpers.says'); }, get link() { return tApp('areasKind.role.helpers.link'); }
};

export const PARTICIPANTS: RoleDef = {
  key: 'participants', capability: 'read', legacy: 'Uczestnicy', // i18n-ignore — der Name älterer Rollen
  get label() { return tApp('areasKind.role.participants.label'); }, get says() { return tApp('areasKind.role.participants.says'); }, get link() { return tApp('areasKind.role.participants.link'); }
};

export const MEMBERS: RoleDef = {
  key: 'members', capability: 'write', legacy: 'Członkowie', // i18n-ignore — der Name älterer Rollen
  get label() { return tApp('areasKind.role.members.label'); }, get says() { return tApp('areasKind.role.members.says'); }, get link() { return tApp('areasKind.role.members.link'); }
};

export const LEADERS: RoleDef = {
  key: 'leaders', capability: 'admin', legacy: 'Prowadzący', // i18n-ignore — der Name älterer Rollen
  get label() { return tApp('areasKind.role.leaders.label'); }, get says() { return tApp('areasKind.role.leaders.says'); }, get link() { return tApp('areasKind.role.leaders.link'); }
};

export const LEARNERS: RoleDef = {
  key: 'learners', capability: 'read', legacy: 'Uczący się', // i18n-ignore — der Name älterer Rollen
  get label() { return tApp('areasKind.role.learners.label'); }, get says() { return tApp('areasKind.role.learners.says'); }, get link() { return tApp('areasKind.role.learners.link'); }
};

/** Die Uczniowie einer Klasse (ClassTools) — 2026-11-22 hier, weil auch eine Klasse Bazy führt (B8). */
export const STUDENTS: RoleDef = {
  key: 'students', capability: 'read', legacy: 'Uczniowie', // i18n-ignore — der Name älterer Rollen
  get label() { return tApp('areasSchool.class.students'); }, get says() { return tApp('areasSchool.class.studentsSay'); }, get link() { return tApp('areasSchool.class.studentsLink'); }
};

/**
 * 2026-11-22 (Part B, B8) — WER DIE BAZY EINES BEREICHS LIEST: im Kurs die Uczący się, in einer Klasse die Uczniowie. Eine Klasse
 * führt eine Baza wie ein Kurs (`courseBases.ts`, Schlüssel `base-<id>`): die Uczniowie lesen ihren Bereich, die Lehrerin leitet
 * dort Stunden und gibt Zadania.
 */
export const readersOf = (kind: string | null): RoleDef => (kind === 'class' ? STUDENTS : LEARNERS);

export const holdsBases = (kind: string | null): boolean => kind === 'course' || kind === 'class';

/** Die Rolle einer Art — unter ihrem Schlüssel (auch aus einem JSON-Import), sonst an ihrem Namen („Uczestnicy: Rekolekcje 2027"). */
export const roleFor = (roles: readonly RoleSeen[], def: RoleDef): RoleSeen | null =>
  roles.find((r) => r.key === def.key)
  ?? roles.find((r) => r.name !== null && [def.label, def.legacy].some((n) => n !== undefined && (r.name === n || r.name!.startsWith(`${n}:`)))) ?? null;

export const isPublic = (ctx: Ctx, areaId: string): boolean => {
  if (areaId === ctx.area.areaId) return ctx.state.public;
  const row = ctx.areas.find((a) => a.areaId === areaId);
  return row !== undefined && row.publicLevel !== 'none';
};
