/**
 * Was ein Baustein IST — an einer Stelle.
 *
 * <b>Vorher stand eine Art an vier Stellen.</b> Ihre Felder im Katalog, ihr
 * Aussehen in einer Verzweigung nach `kind`, die drei Platz-Bausteine in einer
 * ZWEITEN Verzweigung darin, ihre Grösse wieder im Katalog. Wer einen
 * Feldnamen umbenannte, bekam keine Fehlermeldung — er bekam eine Kachel, die
 * leer blieb, und zwar auf jeder Seite, auf der sie stand.
 *
 * <b>Hier gehört eine Art sich selbst.</b> Eine Datei sagt, wie sie heisst,
 * wozu sie da ist, was sie trägt, wann sie etwas zu zeigen hat, wie sie
 * aussieht und wie man sie füllt. Eine neue Art hinzuzufügen heisst: eine Datei
 * schreiben und sie in `parts/registry.ts` eintragen. Die Seite, der Editor und
 * der Dienst bleiben, wie sie sind.
 *
 * <b>Die Idee ist aus dem Altbestand.</b> Die Ereignisseiten machen es seit
 * Langem so (`definePart` in `legacy/pages/events/parts/contracts.ts`), und
 * dort steht der Satz, um den es geht: „Adding a part means writing one file
 * and adding it here." Der Neubau hatte das verloren.
 *
 * <b>Was gespeichert wird, bleibt eine flache Zeichenkettentafel.</b> So liegt
 * es in `slug_part.config`, so liegt es auf den Seiten, die es schon gibt. Der
 * Baustein LIEST daraus seine eigene Gestalt — `days` wird eine Zahl, `editable`
 * ein Ja oder Nein —, und dieses Lesen geschieht einmal und nicht in dem Zweig,
 * der es gerade braucht.
 */

import { createElement, type ComponentType } from 'react';

import { appLang, t, texts, type Lang } from '../core/i18n';
import { MapStart, mapStartOf } from './mapStart';

/* -- Wie gross er ist — in Worten ------------------------------------------ */

/**
 * DIE GRÖSSE EINES BAUSTEINS, als das, was sie für den Inhalt bedeutet.
 *
 * <b>Eine grössere Kachel ist nicht dieselbe Ansicht, aufgeblasen — und eine
 * kleinere nicht dieselbe, abgeschnitten.</b> Jede Grösse ist eine eigene
 * Zusage: ein Streifen sagt EINE Sache, ein Block eine Übersicht, eine hohe
 * Kachel das Ganze. Jede Art entscheidet selbst, was das für sie heisst, und
 * sagt es dem Editor (`shows`), damit man beim Ziehen an der Kante sieht, was
 * man gerade wählt.
 *
 * Die Stufen folgen dem Raster (`layout.ts`): Breiten rasten auf 2, 3, 4, 6
 * Spalten, Höhen auf 1, 3, 5 Zeilen. Eine Spalte ist auf jedem Gerät ungefähr
 * gleich breit — sechs am Schreibtisch, zwei auf dem Telefon —, also heisst
 * „schmal" überall ungefähr dasselbe: eine Handbreit Text.
 *
 * <code>
 *   Breite   narrow 2 · medium 3 · wide 4 · full 6
 *   Höhe     strip 1 (eine Zeile) · block 3 (eine Übersicht) · tall 5 (alles)
 * </code>
 *
 * Auf der Seite ist die Höhe keine feste Pixelzahl: die Kachel wächst mit
 * ihrem Inhalt. Die Zeilenzahl ist die Frage „wie viel davon" — und genau
 * deshalb muss jede Art sie beantworten.
 */
export type PartWidth = 'narrow' | 'medium' | 'wide' | 'full';
export type PartHeight = 'strip' | 'block' | 'tall';

export interface PartSize {
  readonly colSpan: number;
  readonly rowSpan: number;
  readonly width: PartWidth;
  readonly height: PartHeight;
}

export function partSize(box: { readonly colSpan: number; readonly rowSpan: number }): PartSize {
  const colSpan = Math.max(1, Math.trunc(box.colSpan));
  const rowSpan = Math.max(1, Math.trunc(box.rowSpan));

  return {
    colSpan,
    rowSpan,
    width: colSpan <= 2 ? 'narrow' : colSpan === 3 ? 'medium' : colSpan === 4 ? 'wide' : 'full',
    height: rowSpan <= 1 ? 'strip' : rowSpan <= 3 ? 'block' : 'tall'
  };
}

/** Wie die Grösse im Editor heisst — „wąski blok", „pełna szerokość · pasek". */
export const SIZE_WORD: { readonly width: Record<PartWidth, string>; readonly height: Record<PartHeight, string> } = {
  width: texts({ narrow: 'pages.size.narrow', medium: 'pages.size.medium', wide: 'pages.size.wide', full: 'pages.size.full' }),
  height: texts({ strip: 'pages.size.strip', block: 'pages.size.block', tall: 'pages.size.tall' })
};

/* -- Was ein Baustein über seine Umgebung wissen darf ----------------------- */

/**
 * Bewusst KLEIN.
 *
 * Was hier steht, kann ein Baustein nicht selbst herausfinden; alles andere
 * holt er sich (den Platz über `useSeat`, die Bildschirmgrösse über sein
 * eigenes Mass). Die Adresse der Seite steht ABSICHTLICH nicht darin: ein
 * Baustein ist dasselbe, gleich wo er hängt.
 */
export interface PartContext {
  /**
   * DER BAUSTEIN, nicht die Stelle, an der er steht.
   *
   * <b>Daran hängen die Fragen eines Bogens und die Antworten darauf.</b>
   * Bis eben war es dieselbe Kennung wie die der Stelle, und deshalb fiel
   * nicht auf, dass hier die falsche stand. Sobald derselbe Bogen auf einer
   * zweiten Seite liegt, sind es zwei Kennungen — und die der Stelle führt
   * zu einem Bogen ohne Fragen.
   */
  readonly moduleId: string;

  /** Wie gross er ist — und damit, WAS er zeigt, nicht nur wie gross. */
  readonly size: PartSize;

  /**
   * 0058 — IM VOLLBILD. Dieselbe Grösse wie eine 6×5-Kachel, aber mehr als
   * sie: hier darf ein Baustein mehr anbieten — der Kalender etwa das
   * Eintragen für die, die ihn führen.
   */
  readonly whole?: boolean;

  /**
   * 2026-12-25 — DIE GANZE SEITE (`PageWhole.tsx`): der Baustein IST die Seite. Wer kann, füllt den Platz selbst, ohne
   * Überschrift und Rahmen — eine Karte zeigt dann nur die Karte. Kommt immer mit `whole`.
   */
  readonly fill?: boolean;

  /**
   * Diesen Baustein ins ganze Fenster holen — wo er das kann. Der Kalender
   * bietet es dem an, der eintragen darf: eingetragen wird im Vollbild.
   */
  readonly openWhole?: () => void;
}

/* -- Die Felder, mit denen man ihn füllt ------------------------------------ */

/**
 * `resource` ist ein Ding aus den Rezerwacje, gewählt statt getippt: seine
 * Kennung ist eine UUID, und wer eine abtippen soll, schreibt stattdessen,
 * wie er das Ding nennt.
 */
/**
 * Wie ein Feld eingegeben wird.
 *
 * `form` wählt ein Formular (einen Baustein der Art `form`); `questions`
 * wählt dessen Fragen — welches Formular, steht im Feld, das `of` nennt.
 * Gespeichert wird `*` (alle, auch später hinzugefügte) oder die Kennungen,
 * durch Kommas getrennt.
 *
 * `chat` wählt eine Rozmowa einer Gruppe — dieselbe Überlegung wie bei
 * `calendar`: eine Kennung tippt niemand ab, also steht dort der Name der
 * Gruppe. Gewählt wird im Editor UND im Bausteinverwalter; beide zeichnen
 * dieselben Felder, und eine Art, die nur einer von beiden kennt, ist ein
 * Feld, das an der anderen Stelle zum Textkasten wird.
 */
type FieldKind = 'line' | 'text' | 'resource' | 'form' | 'questions' | 'calendar' | 'calendars' | 'chat' | 'library' | 'libraryEntry'
  /* 0110 — eine Baza wiedzy (Cogita), gewählt aus den eigenen; `library` wählt eine Bibliothek. */
  | 'knowledge'
  /* 2026-10-23 — ein Skryptorium (Texte, Wygłoszenia), gewählt aus den eigenen. */
  | 'scriptorium'
  /* 0070 — ein Termin eines Kalenders (`of` nennt das Feld mit dem Kalender). */
  | 'calendarItem'
  /* 0082 — eine Seite (ihr Pfad), gewählt aus den eigenen. */
  | 'page'
  /* 2026-10-25 — „Co pokazuje": Häkchen je Möglichkeit (`options`); gespeichert ist, was WEGBLEIBT, leer — alles (`HideField.tsx`). */
  | 'hide'
  /* 2026-11-01 — ein Bereich, den ich führe (`PickArea.tsx`): wohin die Antworten eines Lernbausteins gehen. */
  | 'area';

export interface FieldDef {
  readonly key: string;
  readonly label: string;
  readonly kind: FieldKind;

  /** Ein Beispiel, kein Vorgabewert — es wird nicht gespeichert. */
  readonly hint?: string;

  /** Bei `questions`: der Schlüssel des Feldes, das das Formular nennt. Bei `libraryEntry`: das die Bibliothek nennt. Bei `calendarItem`: das den Kalender nennt. */
  readonly of?: string;

  /** 0064 — bei `libraryEntry`: welche Arten von Einträgen zur Wahl stehen (`text`, `project`, `topic`). */
  readonly entryKinds?: readonly string[];

  /** Darf leer bleiben (dann: alle) — der Wähler bietet „wszystkie" an. */
  readonly optional?: boolean;

  /** 2026-11-05 — bei `libraryEntry`: mehrere Einträge (gespeichert mit Komma getrennt), z. B. Widoki zur Wahl im Baustein. */
  readonly multi?: boolean;

  /** 2026-11-02 — bei `optional`: was „leer" hier heisst, wenn nicht „wszystkie" (etwa „domyślne"). */
  readonly none?: string;

  /** 0104 — bei `questions`: auch die Fragen der Unterformulare (die Spalten der „Lista osób"). */
  readonly subforms?: boolean;

  /** 2026-10-25 — bei `hide`: was sich weglassen lässt, mit dem Satz am Häkchen. */
  readonly options?: readonly { readonly value: string; readonly label: string }[];
}

/* -- Ein Baustein, so wie ihn das Verzeichnis hält -------------------------- */

/** Die flache Tafel, wie sie gespeichert liegt. */
export type RawConfig = Record<string, string>;

export interface PartModule {
  readonly kind: string;
  readonly label: string;

  /**
   * 2026-10-22 (Schritt 10) — AUSGEMUSTERT, mit dem Grund in Worten (wohin er
   * gegangen ist). Er steht nicht mehr in den Listen zum Hinzufügen; wo er
   * schon steht, zeichnet er weiter — der Grund sagt, womit man ihn ersetzt.
   */
  readonly retired?: string;

  /**
   * WOZU er da ist, in einer Zeile.
   *
   * Der Editor zeigte bisher nur den Namen. „Formularz" sagt, was es ist, und
   * nicht, wann man es nimmt — und wer zwölf Namen nebeneinander sieht, rät.
   */
  readonly use: string;

  /** Vorgabegrösse im Raster. Abgelesen, nicht geraten: ein Text ist breit, ein Hinweis flach. */
  readonly box: { readonly colSpan: number; readonly rowSpan: number };

  /** Nimmt er Einsendungen an? Dann muss dastehen, wem sie gehören (0038). */
  readonly takes: boolean;

  readonly fields: readonly FieldDef[];

  /**
   * HAT ER ETWAS ZU ZEIGEN?
   *
   * <b>Das löst `live` ab.</b> Vorher galt: eine Kachel mit leerem `config`
   * verschwindet — ausser die Art trug das Merkmal `live`, dann nicht. Das war
   * eine Ausnahme von einer Regel, und beide standen woanders als die Art, für
   * die sie galten.
   *
   * Jetzt antwortet jede Art selbst. Ein Text hat etwas zu zeigen, wenn Text
   * dasteht; ein Messplan immer, weil sein Inhalt anderswo liegt. Dieselbe
   * Frage, und die Antwort steht bei dem, der sie geben kann.
   */
  readonly hasContent: (raw: RawConfig) => boolean;

  /**
   * WAS NOCH FEHLT, in Worten — oder `null`.
   *
   * `hasContent` fragt, ob die Kachel etwas zu zeigen hat; das hier, ob sie
   * vollständig eingestellt ist. Nicht dasselbe: ein Portalbaustein zeigt
   * immer etwas, muss aber sagen, AUS WELCHEM Formular. Der Editor schreibt
   * es an die Kachel („do uzupełnienia") und darüber, was zu tun ist.
   */
  readonly missing: (raw: RawConfig) => string | null;

  readonly View: ComponentType<{ readonly raw: RawConfig; readonly ctx: PartContext }>;

  /**
   * WAS ER IN DIESER GRÖSSE ZEIGT, in einem Satz — für den Editor, der ihn an
   * die Kachel schreibt. Wer an der Kante zieht, soll sehen, was er wählt, und
   * nicht erst auf der fertigen Seite.
   */
  readonly shows: (raw: RawConfig, size: PartSize) => string;

  /**
   * IN EINEN STREIFEN PASST ER NICHT — ein Formular, eine Buchung, eine
   * Rozmowa. Dann steht dort seine Überschrift und ein Knopf, der ihn an Ort
   * und Stelle aufklappt; `null`: er hat für den Streifen eine eigene Gestalt.
   */
  readonly strip: { readonly title: string; readonly open: string } | null;

  /**
   * 0102 — WAS IM STREIFEN NEBEN DER ÜBERSCHRIFT STEHT, solange er zu ist:
   * bei einer Rozmowa „3 nowe wiadomości". Fehlt es, nur Überschrift und Knopf.
   */
  readonly Peek?: ComponentType<{ readonly raw: RawConfig; readonly moduleId: string }> | null;

  /**
   * 0054 — KANN ER DAS GANZE FENSTER BRAUCHEN? Ein Messplan mit Kalender,
   * eine Buchung, ein langes Formular, eine Rozmowa, ein langer Text: an der
   * Kachel steht dann ein Knopf, und im ganzen Fenster zeigt er sich in seiner
   * grössten Gestalt — gleich, wie klein er auf der Seite steht.
   */
  readonly fullscreen: boolean;

  /**
   * 2026-10-17 — UND BRAUCHT ER ES HIER? Ein Text aus zwei Zeilen gewinnt im
   * ganzen Fenster nichts; an seiner Kachel stand trotzdem der Knopf (auf dem
   * Telefon an jeder Karte). Sagt die Art nichts Genaueres, gilt `fullscreen`.
   */
  readonly fullFor: (raw: RawConfig) => boolean;

  /**
   * 0081 — SEIN BEREICH GEHÖRT SEINEM EDITOR: „Napisz do nas" legt ihn selbst
   * an (die Rollen, die antworten). Die Auswahl „Obszar" der Moduleinstellungen
   * stünde dann daneben und könnte ihn wegnehmen — sie fehlt.
   */
  readonly ownArea: boolean;

  /**
   * Der duldsame Leser allein, Tafel hinein und Gestalt heraus.
   *
   * Er steht hier, damit sich prüfen lässt, was ein halb ausgefüllter Baustein
   * ergibt — ohne Browser. Genau dort verschwand im Altbestand einmal ein
   * frisch angelegter Eintrag, und der Knopf sah aus, als täte er nichts.
   */
  readonly read: (raw: RawConfig) => unknown;

  /**
   * 0063 — EIN EIGENER EDITOR, wo Felder nicht reichen.
   *
   * Die Bausteine aus den Ereignisseiten des Altbestands tragen Listen von
   * Listen: ein Plan hat Etappen, jede Etappe Punkte; eine Mapa Strecken und
   * Punkte. Das sind keine Zeilen einer Tafel. Ihr Editor schreibt dieselbe
   * Tafel (`onSet`) — nur eben nicht Feld für Feld. `null`: es reichen die
   * Felder (`fields`).
   */
  readonly Editor: ComponentType<EditorProps> | null;

  /**
   * 0064 — DER BAUSTEIN ALS JSON: was ein Export ausgibt, was ein Import
   * annimmt, und wie es beschrieben wird (`pageJson.ts`).
   *
   * <b>Pflicht für jede Art, und das ist der Punkt.</b> Die Beschreibung neben
   * jedem Import wird aus diesen Angaben erzeugt; eine Art, die hier nichts
   * sagt, liesse sich nicht übersetzen. `scripts/app-json-check.mjs` prüft,
   * dass jeder Schlüssel des Beispiels beschrieben ist und keiner beschrieben,
   * den es nicht gibt — eine neue Möglichkeit ohne Beschreibung fällt dort auf.
   */
  readonly json: PartJson;
}

/** 0064 — die Inhalte eines Bausteins als JSON (siehe `PartModule.json`). */
export interface PartJson {
  /** Ein ausgefülltes Beispiel, so wie es im JSON steht. */
  readonly example: Readonly<Record<string, unknown>>;

  /**
   * Was jeder Schlüssel bedeutet: `title`, `groups[]`, `groups[].rows[].time`
   * — ein Satz je Schlüssel. Daraus wird die Beschreibung neben dem Import.
   */
  readonly keys: Readonly<Record<string, string>>;

  /** Gespeicherte Tafel → JSON. Gibt nur aus, was gesetzt ist. */
  readonly toJson: (raw: RawConfig) => Record<string, unknown>;

  /**
   * JSON → gespeicherte Tafel. Duldsam: was nicht passt, fällt weg, und
   * geworfen wird nie — ein kaputtes Feld leert nur sich selbst.
   */
  readonly fromJson: (value: unknown) => RawConfig;

  /**
   * 2026-10-24 — SCHLÜSSEL, DIE DAS MODUL SELBST FÜHRT (die Sperren eines
   * Formulars, `needs`): sie stehen in keinem Export, kein Import setzt sie,
   * und ein Import, der die Tafel ersetzt, lässt sie stehen (`keepOwn`). Was
   * sie bedeuten, sagt das Dokument auf seine Weise (ein Formular: "needs").
   */
  readonly own: readonly string[];
}

/** Die eigenen Schlüssel eines Moduls (`PartJson.own`) aus der alten Tafel in die neue — ein Import ändert sie nie. */
export function keepOwn(json: Pick<PartJson, 'own'>, before: RawConfig, after: RawConfig): RawConfig {
  if (json.own.length === 0) return after;
  const out: RawConfig = { ...after };
  for (const key of json.own) {
    if (before[key] !== undefined && before[key].trim() !== '') out[key] = before[key];
    else delete out[key];
  }
  return out;
}

/**
 * WIE EIN SCHLÜSSEL DER TAFEL IM JSON STEHT.
 *
 * <code>
 *   line   eine Zeichenkette, wie sie gespeichert ist
 *   lines  eine Liste von Zeilen — ein mehrzeiliges Feld, Zeile für Zeile
 *   ids    eine Liste von Kennungen (oder "*": alle) — gespeichert mit Kommas
 *   json   ein Objekt oder eine Liste — gespeichert als JSON-Zeichenkette
 * </code>
 */
type JsonShape = 'line' | 'lines' | 'ids' | 'json';

/** Ein Schlüssel, den die Tafel trägt, ohne dass der Rastereditor ihn als Feld zeigt (etwa die Vorlagen eines Formulars). */
interface ExtraKey {
  readonly key: string;
  readonly shape: JsonShape;
  readonly says: string;

  /** Bei `json`: was die Einträge darin bedeuten — `[].label` → Satz. */
  readonly inside?: Readonly<Record<string, string>>;
}

/** Wie ein Feld der Tafel im JSON steht. */
const shapeOfField = (kind: FieldKind): JsonShape =>
  kind === 'text' ? 'lines' : kind === 'calendars' || kind === 'questions' || kind === 'hide' ? 'ids' : 'line';

/** Was eine Feldart im JSON heisst — für die Beschreibung. */
const FIELD_SAYS: Readonly<Record<FieldKind, string>> = texts({
  line: 'pages.fieldSays.line',
  text: 'pages.fieldSays.text',
  resource: 'pages.fieldSays.resource',
  form: 'pages.fieldSays.form',
  questions: 'pages.fieldSays.questions',
  calendar: 'pages.fieldSays.calendar',
  calendars: 'pages.fieldSays.calendars',
  chat: 'pages.fieldSays.chat',
  library: 'pages.fieldSays.library',
  scriptorium: 'pages.fieldSays.scriptorium',
  knowledge: 'pages.fieldSays.knowledge',
  libraryEntry: 'pages.fieldSays.libraryEntry',
  calendarItem: 'pages.fieldSays.calendarItem',
  page: 'pages.fieldSays.page',
  hide: 'pages.fieldSays.hide',
  area: 'pages.fieldSays.area'
});

/** Eine Zeile des JSON als gespeicherter Wert — oder `null`: nichts. */
function storedOf(value: unknown, shape: JsonShape): string | null {
  if (value === null || value === undefined) return null;
  if (shape === 'json') {
    if (typeof value === 'string') return value.trim() === '' ? null : value;
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    const parts = value.filter((one) => one !== null && one !== undefined).map((one) => (typeof one === 'string' ? one : JSON.stringify(one)));
    const joined = parts.join(shape === 'ids' ? ',' : '\n');
    return joined.trim() === '' ? null : joined;
  }
  if (typeof value === 'string') return value.trim() === '' ? null : value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return JSON.stringify(value);
}

/** Ein gespeicherter Wert als Zeile des JSON. */
function jsonOf(stored: string, shape: JsonShape): unknown {
  if (shape === 'lines') return stored.split('\n');
  if (shape === 'ids') return stored.trim() === '*' ? '*' : idsOf(stored);
  if (shape === 'json') {
    try { return JSON.parse(stored) as unknown; } catch { return stored; }
  }
  return stored;
}

/**
 * Das JSON einer Art mit flacher Tafel — aus ihren Feldern und den
 * zusätzlichen Schlüsseln. Unbekannte Schlüssel gehen unverändert mit: ein
 * Export verliert nichts, auch nicht, was diese Fassung nicht kennt.
 */
export function flatJson(fields: readonly FieldDef[], extra: readonly ExtraKey[], example: RawConfig, own: readonly string[] = []): PartJson {
  const shapes = new Map<string, JsonShape>([
    ...fields.map((f) => [f.key, shapeOfField(f.kind)] as const),
    ...extra.map((e) => [e.key, e.shape] as const)
  ]);
  const order = [...shapes.keys()];
  const mine = new Set(own);

  const toJson = (raw: RawConfig): Record<string, unknown> => {
    const out: Record<string, unknown> = {};
    const keys = [...order, ...Object.keys(raw).filter((key) => !shapes.has(key) && !mine.has(key)).sort()];
    for (const key of keys) {
      const stored = raw[key];
      if (stored === undefined || stored.trim() === '') continue;
      out[key] = jsonOf(stored, shapes.get(key) ?? 'line');
    }
    return out;
  };

  const fromJson = (value: unknown): RawConfig => {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) return {};
    const out: RawConfig = {};
    for (const [key, one] of Object.entries(value as Record<string, unknown>)) {
      if (mine.has(key)) continue;
      const stored = storedOf(one, shapes.get(key) ?? (Array.isArray(one) ? 'lines' : 'line'));
      if (stored !== null) out[key] = stored;
    }
    return out;
  };

  const keys: Record<string, string> = {};
  /* Getter: der Satz entsteht beim Lesen, in der Sprache von dann. */
  for (const f of fields) {
    Object.defineProperty(keys, f.key, {
      enumerable: true, configurable: true,
      get: () => `${f.label} — ${FIELD_SAYS[f.kind]}${f.hint === undefined ? '' : ` (${f.hint})`}`
        /* 2026-10-25 — die Möglichkeiten einer Auswahl, je mit ihrem Satz. */
        + (f.options === undefined || f.options.length === 0 ? '' : t('pages.fieldSays.options', { options: f.options.map((o) => `"${o.value}" (${o.label})`).join(', ') }))
    });
  }
  for (const e of extra) {
    keys[e.key] = e.says;
    for (const [path, says] of Object.entries(e.inside ?? {})) keys[`${e.key}${path}`] = says;
  }

  return { example: toJson(example), keys, toJson, fromJson, own };
}

/** 0063 — was ein eigener Editor über seine Umgebung wissen darf. */
export interface EditorContext {
  /**
   * Die Adresse der Seite, an der er steht — Bilder und Dateien gehören einer
   * Seite (`PageImage.cs`). `null`: im Bausteinverwalter, solange der
   * Baustein noch nirgends steht; dann lassen sich nur Adressen eintragen.
   */
  readonly path: string | null;

  /** 0081 — der Baustein dieser Stelle (`null`: noch nicht gespeichert) — „Napisz do nas" hängt seine Rollen und Formulare daran. */
  readonly moduleId?: string | null;
}

export interface EditorProps {
  readonly raw: RawConfig;
  readonly onSet: (patch: RawConfig) => void;
  readonly ctx: EditorContext;
  readonly busy: boolean;
}

/**
 * Eine Art beschreiben — getippt innen, austauschbar aussen.
 *
 * Der Blick und die Gestalt `C` bleiben im Baustein; das Verzeichnis sieht nur
 * die Tafel. Deshalb können zwölf Arten mit zwölf verschiedenen Gestalten
 * nebeneinander in einer Liste liegen.
 */
export function definePart<C>(spec: {
  kind: string;
  label: string;
  use: string;
  box: { colSpan: number; rowSpan: number };
  takes?: boolean;
  fields: readonly FieldDef[];
  read: (raw: RawConfig) => C;
  hasContent: (config: C) => boolean;
  missing?: (config: C) => string | null;
  View: ComponentType<{ config: C; ctx: PartContext }>;
  shows: (config: C, size: PartSize) => string;
  strip?: { title: string; open: string };
  /** 0102 — siehe `PartModule.Peek`. */
  peek?: ComponentType<{ config: C; moduleId: string }>;
  /** Kann er das ganze Fenster brauchen — immer, oder nur bei diesem Inhalt (`PartModule.fullFor`)? */
  fullscreen?: boolean | ((config: C) => boolean);
  ownArea?: boolean;
  Editor?: ComponentType<EditorProps>;

  /**
   * 0064 — EIN AUSGEFÜLLTES BEISPIEL der Tafel, wie sie gespeichert liegt.
   * Daraus entsteht das Beispiel in der Beschreibung des JSON. Pflicht: eine
   * Art ohne Beispiel ist eine Art, die niemand importieren kann.
   */
  example: RawConfig;

  /** Schlüssel, die die Tafel ohne eigenes Feld trägt — siehe `ExtraKey`. */
  extra?: readonly ExtraKey[];

  /** 2026-10-24 — Schlüssel, die das Modul selbst führt — siehe `PartJson.own`. */
  own?: readonly string[];

  /** Ein eigenes JSON statt des flachen (die Bausteine der Ereignisseiten). */
  json?: PartJson;
  /** 2026-10-22 (Schritt 10) — siehe `PartModule.retired`. */
  retired?: string;
}): PartModule {
  /*
   * Als echtes Bauteil eingehängt und nicht als Funktion aufgerufen: sonst
   * dürfte kein Baustein einen Haken benutzen, und drei von ihnen holen sich
   * den Platz über einen.
   *
   * 2026-12-25 (owner) — every module says how a world map in it starts (`mapStart.ts`): at once only on the whole page
   * (`ctx.fill`), everywhere else after a tap on its start card. One rule here, for every kind.
   */
  const View: PartModule['View'] = ({ raw, ctx }) =>
    createElement(MapStart.Provider, { value: mapStartOf(ctx) }, createElement(spec.View, { config: spec.read(raw), ctx }));

  View.displayName = `Part(${spec.kind})`;

  const peek = spec.peek;
  const Peek: PartModule['Peek'] = peek === undefined ? null
    : ({ raw, moduleId }) => createElement(peek, { config: spec.read(raw), moduleId });

  /*
   * 2026-11-05 — TEXTE ERST BEIM LESEN: Bezeichnung, Zweck, Felder und Streifen sind Getter (ein `texts()`-Getter
   * oder ein Schlüssel im spec bleibt lebendig), die Beschreibung im JSON entsteht je Sprache der App einmal.
   */
  let cached: { lang: Lang; json: PartJson } | null = null;
  const jsonNow = (): PartJson => {
    if (spec.json !== undefined) return spec.json;
    const lang = appLang();
    if (cached === null || cached.lang !== lang) cached = { lang, json: flatJson(spec.fields, spec.extra ?? [], spec.example, spec.own ?? []) };
    return cached.json;
  };

  return {
    kind: spec.kind,
    get label() { return spec.label; },
    ...(spec.retired === undefined ? {} : { retired: spec.retired }),
    get use() { return spec.use; },
    box: spec.box,
    takes: spec.takes ?? false,
    get fields() { return spec.fields; },
    hasContent: (raw) => spec.hasContent(spec.read(raw)),
    missing: (raw) => spec.missing?.(spec.read(raw)) ?? null,
    View,
    shows: (raw, size) => spec.shows(spec.read(raw), size),
    get strip() { return spec.strip ?? null; },
    Peek,
    fullscreen: spec.fullscreen !== undefined && spec.fullscreen !== false,
    fullFor: (raw) => {
      const full = spec.fullscreen;
      return typeof full === 'function' ? full(spec.read(raw)) : full === true;
    },
    ownArea: spec.ownArea ?? false,
    read: spec.read,
    Editor: spec.Editor ?? null,
    get json() { return jsonNow(); }
  };
}

/* -- Duldsame Leser --------------------------------------------------------- */

/*
 * Was hier ankommt, hat der Dienst als Zeichenkette durchgereicht: er liest es
 * nicht und prüft es nicht. Jeder Leser gibt deshalb einen brauchbaren Wert
 * zurück, statt zu werfen — ein kaputtes Feld darf nie eine Seite leeren.
 */

export const text = (raw: RawConfig, key: string): string => (raw[key] ?? '').trim();

/** Zeilen eines mehrzeiligen Feldes, ohne die leeren dazwischen. */
export const lines = (raw: RawConfig, key: string): readonly string[] =>
  text(raw, key).split('\n').map((one) => one.trim()).filter((one) => one !== '');

/**
 * Eine Zahl — oder `null`, wenn keine dasteht.
 *
 * <b>Kein Vorgabewert, und das ist der Punkt.</b> Wer hier eine Sieben
 * einsetzte, könnte nicht mehr unterscheiden zwischen „sieben Tage" und
 * „such dir aus, was passt" — und der Messplan macht daraus zwei verschiedene
 * Kacheln.
 */
export function maybeNumber(raw: RawConfig, key: string): number | null {
  const said = text(raw, key);
  if (said === '') return null;

  const parsed = Number.parseInt(said, 10);
  return Number.isFinite(parsed) ? parsed : null;
}

/** Der Baustein steht gross: ganz geöffnet oder in der hohen Grösse. */
export const isTall = (ctx: PartContext): boolean => ctx.whole === true || ctx.size.height === 'tall';

/** Eine kommagetrennte Liste von Kennungen, ohne Leeres. */
export const idsOf = (value: string): string[] => value.split(',').map((one) => one.trim()).filter((one) => one !== '');

/** Ein JSON-Feld (die Szene eines Labors) — `null`, wenn nichts dasteht oder es nicht lesbar ist. */
export const jsonOrNull = (value: string): unknown => {
  try { return value.trim() === '' ? null : JSON.parse(value) as unknown; } catch { return null; }
};

/**
 * Eine Auswahl von Kennungen (`questions`).
 *
 * `null` — nichts gewählt; `'all'` — alle, auch später hinzugefügte (`*`);
 * sonst die genannten. Leere Teile fallen weg: ein Komma zu viel ist kein
 * zusätzliches Feld.
 */
export function picked(raw: RawConfig, key: string): 'all' | ReadonlySet<string> | null {
  const said = text(raw, key);
  if (said === '') return null;
  if (said === '*') return 'all';

  const ids = idsOf(said);
  return ids.length === 0 ? null : new Set(ids);
}

/**
 * Ja oder Nein aus einem Textfeld.
 *
 * <b>Die Vorgabe zählt, und sie ist ein Argument.</b> „Darf man das berichtigen"
 * ist mit JA vorbelegt: die Angabe gehört dem Menschen, und wer sie festnageln
 * will, soll das ausdrücklich tun. Ein leeres Feld heisst deshalb nicht
 * „nein", sondern „wie vorgesehen".
 */
export function flag(raw: RawConfig, key: string, fallback: boolean): boolean {
  const said = text(raw, key).toLowerCase();
  if (said === '') return fallback;

  if (['tak', 'yes', 'true', '1'].includes(said)) return true;
  if (['nie', 'no', 'false', '0'].includes(said)) return false;

  return fallback;
}

/**
 * Eine Zeile „Beschriftung — pfad".
 *
 * Beide Striche gelten: der lange, den ein Textprogramm daraus macht, und der
 * kurze mit Leerzeichen, den man tippt. Wer sie unterscheidet, bestraft das
 * Abtippen.
 */
export function readLink(line: string): { label: string; path: string } | null {
  const text = line.trim();
  if (text === '') return null;

  const at = text.indexOf('—') >= 0 ? text.indexOf('—') : text.indexOf(' - ');
  if (at < 0) return { label: text, path: text };

  const label = text.slice(0, at).trim();
  const path = text.slice(at + (text[at] === '—' ? 1 : 3)).trim().replace(/^\/+/, '');

  return path === '' ? null : { label: label === '' ? path : label, path };
}
