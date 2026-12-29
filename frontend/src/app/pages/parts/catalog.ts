/**
 * 2026-12-29 — THE PARTS A PAGE STANDS ON, each fetched when a page has one. A visitor's page asks `loadParts` for the kinds
 * that stand on it (all at once, before its first picture) and then reads them with `partOf` as always. The editor and
 * everything that needs ALL kinds imports `registry.ts`, which brings every file and enters them here.
 *
 * A new kind: its file, its line in `FILES` below and its place in `registry.ts`.
 */

import { appLang, hasKey, langLoaded, t } from '../../core/i18n';
import type { FieldDef, PartJson, PartModule } from '../part';

const FILES: Readonly<Record<string, () => Promise<PartModule>>> = {
  'animation': () => import('./animation').then((m) => m.animationPart),
  'calendar': () => import('./calendar').then((m) => m.calendarPart),
  'chat': () => import('./chat').then((m) => m.chatPart),
  'cogita-choose': () => import('./choose').then((m) => m.cogitaChoosePart),
  'cogita-revision': () => import('./cogita').then((m) => m.cogitaRevisionPart),
  'cogita-flow': () => import('./cogita').then((m) => m.cogitaFlowPart),
  'cogita-live': () => import('./cogita').then((m) => m.cogitaLivePart),
  'entity-card': () => import('./cogita').then((m) => m.entityCardPart),
  'entity-table': () => import('./cogita').then((m) => m.entityTablePart),
  'topic-explorer': () => import('./cogita').then((m) => m.topicExplorerPart),
  'knowledge-map': () => import('./cogita').then((m) => m.knowledgeMapPart),
  'seat-learn': () => import('./cogita').then((m) => m.seatLearnPart),
  'cogita-teacher': () => import('./cogita').then((m) => m.cogitaTeacherPart),
  'cogita-class': () => import('./cogita').then((m) => m.cogitaClassPart),
  'cogita-rewards': () => import('./cogita').then((m) => m.cogitaRewardsPart),
  'cogita-stats': () => import('./cogita').then((m) => m.cogitaLiveStatsPart),
  'cogita-landscape': () => import('./cogita').then((m) => m.cogitaLandscapePart),
  'cogita-settings': () => import('./cogita').then((m) => m.cogitaSettingsPart),
  'contact': () => import('./contact').then((m) => m.contactPart),
  'costs': () => import('./costs').then((m) => m.costsPart),
  'entry-list': () => import('./entries').then((m) => m.entryListPart),
  'entry-panel': () => import('./entries').then((m) => m.entryPanelPart),
  'events': () => import('./events').then((m) => m.eventsPart),
  'event': () => import('./events').then((m) => m.eventPart),
  'shortinfos': () => import('./facts').then((m) => m.factsPart),
  'faq': () => import('./faq').then((m) => m.faqPart),
  'files': () => import('./files').then((m) => m.filesPart),
  'gallery': () => import('./gallery').then((m) => m.galleryPart),
  'hero': () => import('./hero').then((m) => m.heroPart),
  'hours': () => import('./hours').then((m) => m.hoursPart),
  'image': () => import('./image').then((m) => m.imagePart),
  'lab2d': () => import('./lab2d').then((m) => m.lab2dPart),
  'layers': () => import('./layers').then((m) => m.layersPart),
  'links': () => import('./links').then((m) => m.linksPart),
  'masses': () => import('./live').then((m) => m.massesPart),
  'form': () => import('./live').then((m) => m.formPart),
  'slots': () => import('./live').then((m) => m.slotsPart),
  'map': () => import('./map').then((m) => m.mapPart),
  'notice': () => import('./notice').then((m) => m.noticePart),
  'particles': () => import('./particles').then((m) => m.particlesPart),
  'path': () => import('./path').then((m) => m.pathPart),
  'people': () => import('./people').then((m) => m.peoplePart),
  'physics': () => import('./physics').then((m) => m.physicsPart),
  'plan': () => import('./plan').then((m) => m.planPart),
  'cogita-play': () => import('./play').then((m) => m.cogitaPlayPart),
  'program': () => import('./program').then((m) => m.programPart),
  'question': () => import('./question').then((m) => m.questionPart),
  'quotes': () => import('./quotes').then((m) => m.quotesPart),
  'seat-submission': () => import('./seat').then((m) => m.seatSubmissionPart),
  'seat-shared': () => import('./seat').then((m) => m.seatSharedPart),
  'seat-steps': () => import('./seat').then((m) => m.seatStepsPart),
  'seat-tasks': () => import('./seat').then((m) => m.seatTasksPart),
  'seat-chat': () => import('./seat').then((m) => m.seatChatPart),
  'seat-ask': () => import('./seat').then((m) => m.seatAskPart),
  'sermons': () => import('./sermons').then((m) => m.sermonsPart),
  'sermon-showcase': () => import('./sermonShowcase').then((m) => m.sermonShowcasePart),
  'shape': () => import('./shape').then((m) => m.shapePart),
  'text': () => import('./text').then((m) => m.textPart),
  'view': () => import('./view').then((m) => m.viewPart),
  'writing': () => import('./writing').then((m) => m.writingPart),
  'writings': () => import('./writings').then((m) => m.writingsPart)
};

/*
 * 2026-11-05 — DIE TEXTE EINER ART ALS SCHLÜSSEL. `definePart` kopiert Name,
 * Zweck, Felder und die Sätze des JSON beim Laden des Moduls — bevor ein
 * Wörterbuch da ist. Die Arten tragen deshalb Schlüssel (`moduleContent.text.label`),
 * und hier werden sie beim Lesen übersetzt, in der Sprache der Anwendung. Ein
 * Schlüssel kann auch mitten im Satz stehen (`flatJson` setzt „Feld — Art"
 * zusammen); was kein Schlüssel ist, bleibt, wie es ist.
 */
const KEY_IN = /\b[a-z][A-Za-z0-9]*(?:\.[A-Za-z0-9_]+)+/g;
const tx = (s: string): string => (s.includes('.') ? s.replace(KEY_IN, (k) => (hasKey(k) ? t(k) : k)) : s);

const exampleTx = (value: unknown): unknown =>
  typeof value === 'string' ? (/^[a-z][A-Za-z0-9]*(?:\.[A-Za-z0-9_]+)+$/.test(value) && hasKey(value) ? t(value) : value)
  : Array.isArray(value) ? value.map(exampleTx)
  : typeof value === 'object' && value !== null ? Object.fromEntries(Object.entries(value).map(([k, v]) => [k, exampleTx(v)]))
  : value;

function localized(def: PartModule): PartModule {
  /* Je Sprache (und ob ihr Wörterbuch schon da ist) einmal gerechnet — dieselben Objekte für React. */
  const memo = <V>(make: () => V): (() => V) => {
    let at = '';
    let value: V | undefined;
    return () => {
      const now = `${appLang()}:${langLoaded(appLang()) ? 1 : 0}`;
      if (value === undefined || at !== now) { value = make(); at = now; }
      return value;
    };
  };
  const fields = memo((): readonly FieldDef[] => def.fields.map((f) => ({
    ...f,
    label: tx(f.label),
    ...(f.hint === undefined ? {} : { hint: tx(f.hint) }),
    ...(f.none === undefined ? {} : { none: tx(f.none) }),
    ...(f.options === undefined ? {} : { options: f.options.map((o) => ({ ...o, label: tx(o.label) })) })
  })));
  const json = memo((): PartJson => ({
    ...def.json,
    /* Im Beispiel nur Werte, die ganz ein Schlüssel sind (der Titel eines Ereignisbausteins ist sein Name) — der Rest ist Inhalt. */
    example: exampleTx(def.json.example) as PartJson['example'],
    keys: Object.fromEntries(Object.entries(def.json.keys).map(([k, v]) => [k, tx(v)]))
  }));
  const strip = memo(() => (def.strip === null ? null : { title: tx(def.strip.title), open: tx(def.strip.open) }));
  const out = { ...def } as Record<string, unknown>;
  const lazy = (key: string, get: () => unknown) => Object.defineProperty(out, key, { get, enumerable: true, configurable: true });
  lazy('label', () => tx(def.label));
  lazy('use', () => tx(def.use));
  const retired = def.retired;
  if (retired !== undefined) lazy('retired', () => tx(retired));
  lazy('fields', fields);
  lazy('json', json);
  lazy('strip', strip);
  return out as unknown as PartModule;
}

const BY_KIND = new Map<string, PartModule>();

/** Enters a kind (translated on reading); the same kind entered again keeps its first object. */
export function register(def: PartModule): PartModule {
  let one = BY_KIND.get(def.kind);
  if (one === undefined) { one = localized(def); BY_KIND.set(def.kind, one); }
  return one;
}

/** Fetches the kinds named here that are not there yet. Unknown words are left alone: `partOf` says nothing for them. */
export async function loadParts(kinds: Iterable<string>): Promise<void> {
  const wanted = [...new Set(kinds)].filter((kind) => !BY_KIND.has(kind) && Object.prototype.hasOwnProperty.call(FILES, kind));
  await Promise.all(wanted.map((kind) => FILES[kind]!().then(register)));
}

/**
 * 2026-10-27 — DIE VORSCHAU FÜR ASSISTENTEN (`preview/`) zeichnet eine Art an
 * ihrer Stelle anders: ein Formular, dessen Fragen erst der Import anlegt, aus
 * dem Dokument. Ausserhalb der Vorschau ist die Tafel leer.
 */
const STAND_INS = new Map<string, PartModule>();

export function standIn(kind: string, def: PartModule | null): void {
  if (def === null) STAND_INS.delete(kind);
  else STAND_INS.set(kind, localized(def));
}

/**
 * Der Baustein zu einem Wort — oder nichts.
 *
 * <b>`undefined` ist ein echter Zustand.</b> Eine Seite kann eine Art tragen,
 * die diese Fassung des Browsers nicht kennt: sie wurde später hinzugefügt oder
 * früher entfernt. Sie wird dann NICHT gelöscht und nicht verschwiegen —
 * gezeigt wird, dass dort etwas steht, das hier niemand zeichnen kann.
 */
export const partOf = (kind: string): PartModule | undefined => STAND_INS.get(kind) ?? BY_KIND.get(kind);

/** Der Name einer Art — oder ihr Wort, wenn es sie hier nicht gibt. */
export const partLabel = (kind: string): string =>
  partOf(kind)?.label ?? (kind === 'blocked' ? t('moduleContent.blocked') : kind);


/** Does this kind make places? Then it must be said whose they are (0038). */
export const takesEntries = (kind: string): boolean => partOf(kind)?.takes === true;
