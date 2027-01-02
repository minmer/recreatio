/**
 * 2026-11-22 (A1) — EINE PRÜFUNG FÜR JEDEN IMPORT. Je Format (die Kennungen von `list_import_formats`,
 * `frontend/scripts/import-formats.mjs`) ein Adapter, der den Planer der App aufruft — derselbe Code wie die Vorschau neben
 * dem Import. Gebraucht von:
 *   - der App und den Prüfskripten (`checkImport`),
 *   - der Vorschau-MCP (`frontend/mcp`),
 *   - dem Dienst: `frontend/scripts/import-check-bundle.mjs` bündelt `server.ts` (dieses Register) zu
 *     `backend/Api/Library/ImportCheck.js`; das MCP-Werkzeug `check_import` führt es mit Jint aus (AiMcp.ImportCheck.cs).
 *
 * <b>Ein neuer Import</b> = eine Zeile in `CHECKERS` (Kennung des Formats → Adapter). Ein Adapter gibt `RawCheck` zurück
 * (Zeilen der Vorschau, Löschungen, Fehler, Warnungen, ein Satz, wogegen geprüft wurde) und wirft nie; was er nicht
 * prüfen kann, sagt er im `note`. Dann `node scripts/import-check-bundle.mjs` (das Bündel des Dienstes) und
 * `node scripts/app-import-registry-check.mjs` (je Adapter ein gutes und ein schlechtes Dokument).
 */

import { t } from '../core/i18n';
import { isObject } from '../core/jsonKit';
import { finishCheck, thrown, type ImportCheck, type RawCheck } from './check';
import { baseFor, checkKnowledge, checkKnowledgeForms, readDoc, type CheckedBase, type KnowledgeSnapshot } from './knowledge';
import type { WorldRefs } from './outer';
import { checkOrbis, type Around } from '../orbis/import/check';
import { isOrbisFormat } from '../orbis/import/formats';
import { checkCollectionSet } from './collectionSetCheck';
import {
  checkAddresses, checkArea, checkBookings, checkCalendar, checkChat, checkCommunity, checkContacts, checkEntries, checkForm,
  checkLamps, checkLibrary, checkLiturgy, checkMasses, checkPage, checkPersons, checkPlan, checkProgress, checkQuotes,
  checkRegistry, checkRights, checkRoles, checkScheme, checkScriptorium, checkSourceText, checkTasks, checkWorkspaceView, checkWorkTemplate, checkWorkWithText
} from './parts';

/** Was eine Prüfung ausser dem Dokument bekommen kann. */
interface CheckContext {
  /** Die Abschrift der Baza wiedzy, in die importiert würde (nur `knowledge-base`, `knowledge-forms`). */
  readonly base?: KnowledgeSnapshot;
  /** 2026-12-10 — die gespeicherten Texte, die ein Dokument `source-text` ändert (storedTexts.ts). */
  readonly texts?: unknown;
  /** 2026-12-11 (Schichten) — die Pfade der Dateien eines ZIP-Pakets (`media/…`): ein Medium, dessen "package" darin steht, gilt als da. */
  readonly packageFiles?: readonly string[];
  /** 2026-12-13 (Geschichten, S7) — die Texte der VTT-Dateien eines ZIP-Pakets (Pfad → Text): der Import liest sie in "sync". */
  readonly packageTexts?: ReadonlyMap<string, string>;
  /** 2026-12-20 — run every scene of the document for so many seconds and say what came out (`cogita/sceneRuns.ts`). */
  readonly run?: number;
  /** 2026-12-26 — what the binding references into other worlds lead to, as far as they are shared with the same access (`outer.ts`). */
  readonly worldRefs?: WorldRefs;
  /** 2027-01-01 — the Orbis world a document belongs to, as far as it is known here. */
  readonly orbis?: Around;
}

type Checker = (doc: unknown, ctx: CheckContext) => RawCheck | Promise<RawCheck>;

/** Format → Adapter. Die Kennungen sind die von `list_import_formats` (ohne Leitfäden und Beispiele). */
export const CHECKERS: Readonly<Record<string, Checker>> = {
  'knowledge-base': (doc, ctx) => checkKnowledge(doc, ctx.base, ctx.packageFiles, ctx.packageTexts, ctx.run, ctx.worldRefs),
  'knowledge-forms': (doc, ctx) => checkKnowledgeForms(doc, ctx.base),
  'learn-progress': checkProgress,
  page: checkPage,
  form: checkForm,
  area: checkArea,
  community: checkCommunity,
  addresses: checkAddresses,
  library: checkLibrary,
  /* 0172 — what is said about the rights of sources (`library/rights/`). */
  rights: checkRights,
  'work-with-text': checkWorkWithText,
  'source-text': (doc, ctx) => checkSourceText(doc, ctx.texts),
  quotes: checkQuotes,
  liturgy: checkLiturgy,
  /* 2026-12-06 (C49) — mit dem Abschnitt `knowledge`: gegen die genannte Baza (`collection`), sonst eine leere. */
  /* 2026-12-23 — with a ZIP package (`scriptorium.json` + files): the files it names that are missing, and those nobody names. */
  scriptorium: (doc, ctx) => checkScriptorium(doc, ctx.base, ctx.packageFiles, ctx.packageTexts),
  /* Der Plan eines Textes kommt als Dokument „scriptorium" zurück. */
  'text-plan': (doc) => checkScriptorium(doc),
  /* 2026-12-06 (C49) — eine Vorlage eines Werks; die fertigen heissen `example-work-<key>`. */
  'work-template': checkWorkTemplate,
  calendar: checkCalendar,
  'calendar-scheme': checkScheme,
  'calendar-plan': checkPlan,
  tasks: checkTasks,
  masses: checkMasses,
  bookings: checkBookings,
  registry: checkRegistry,
  'form-entries': checkEntries,
  contacts: checkContacts,
  roles: checkRoles,
  chat: checkChat,
  lamps: checkLamps,
  persons: checkPersons,
  'workspace-view': checkWorkspaceView,
  /* 2026-12-29 — Orbis: the world, a region with its towers, one tower, filters (`orbis/import/`), each checked by itself. */
  'orbis-world': (doc, ctx) => checkOrbis(doc, 'world', ctx.orbis, ctx),
  'orbis-region': (doc, ctx) => checkOrbis(doc, 'region', ctx.orbis, ctx),
  'orbis-tower': (doc, ctx) => checkOrbis(doc, 'tower', ctx.orbis, ctx),
  'orbis-filter': (doc, ctx) => checkOrbis(doc, 'filter', ctx.orbis, ctx),
  'orbis-story': (doc, ctx) => checkOrbis(doc, 'story', ctx.orbis, ctx),
  /* 2026-12-25 (order „Circles”, package 5) — a whole set of circles: every part with its own check, per circle. */
  /* 2026-12-27 — the parts meet each other as in the app: a knowledge base of the set is laid out in memory (the given one first, when there is one), so the boards a sermon names are really looked up. */
  'collection-set': async (doc, ctx) => {
    const bases = new Map<string, CheckedBase>();
    let stopped = false;
    return checkCollectionSet(doc, async (format, part, circle) => {
      if (format === 'knowledge-base') {
        const into = bases.get(circle) ?? await baseFor(bases.size === 0 ? ctx.base : undefined);
        bases.set(circle, into);
        const said = await checkKnowledge(part, undefined, undefined, undefined, undefined, undefined, into);
        /* a base that cannot come in is not there for the sermons either: they are not told that every board is missing */
        if ((said.errors ?? []).length > 0) stopped = true;
        return said;
      }
      if (format !== 'scriptorium') return CHECKERS[format]!(part, {});
      if (bases.size === 0 && ctx.base !== undefined) bases.set('', await baseFor(ctx.base));
      return checkScriptorium(part, undefined, undefined, undefined, stopped ? [] : [...bases.values()].map((b) => b.lib));
    }, (path) => ctx.packageTexts?.get(path), ctx.packageFiles);
  }
};

export const CHECK_FORMATS: readonly string[] = Object.keys(CHECKERS);

/** Die Beispiele und Schemata, die als „knowledge-base" (oder „page") importiert werden — dieselbe Prüfung. */
const ALIAS: Readonly<Record<string, string>> = {
  'example-world-page': 'page', 'example-story-page': 'page', 'example-liturgy': 'liturgy', 'example-collection-set': 'collection-set', 'example-sermon-boards': 'collection-set'
};

const formatOf = (id: string): string => {
  const clean = id.trim().toLowerCase();
  if (CHECKERS[clean] !== undefined) return clean;
  if (ALIAS[clean] !== undefined) return ALIAS[clean]!;
  if (clean.startsWith('example-work-')) return 'work-template';
  if (clean.startsWith('kit-') || clean.startsWith('scheme-') || (clean.startsWith('example-') && !clean.startsWith('example-community-'))) return 'knowledge-base';
  if (clean.startsWith('example-community-')) return 'community';
  return clean;
};

/** 2026-12-20 — a kit of scenes sent alone (`kit-electronics`, copied and changed): the same as a course with this one kit. */
const kitAlone = (format: string, doc: unknown): unknown =>
  (format.trim().toLowerCase().startsWith('kit-') && isObject(doc) && doc.format === undefined && doc.kits === undefined ? { format: 'recreatio.cogita.course', version: 1, kits: [doc] } : doc);

/**
 * DAS DOKUMENT PRÜFEN — ohne zu schreiben. `format`: eine Kennung aus `list_import_formats` (auch ein Beispiel oder ein
 * Schemat — sie werden geprüft wie ihr Format). Alle Fehler auf einmal; eine Ausnahme eines Planers ist ein Fehler des
 * Dokuments, keine der Prüfung.
 */
export async function checkImport(format: string, doc: unknown, ctx: CheckContext = {}): Promise<ImportCheck> {
  const id = formatOf(format);
  const checker = CHECKERS[id];
  if (checker === undefined) return finishCheck(format, { errors: [t('importCheck.unknownFormat', { format, known: CHECK_FORMATS.join(', ') })] });
  /* 2026-12-29 — an Orbis document given to another part is sent to its world, whatever that part would say about it. */
  const read = id.startsWith('orbis-') ? null : readDoc(doc);
  if (read !== null && 'value' in read && isObject(read.value) && isOrbisFormat(read.value.format)) return finishCheck(id, { errors: [t('orbisImport.refused', { format: String(read.value.format) })] });
  let raw: RawCheck;
  try {
    raw = await checker(kitAlone(format, doc), ctx);
  } catch (e) {
    raw = { errors: [thrown(e)] };
  }
  return finishCheck(id, raw);
}
