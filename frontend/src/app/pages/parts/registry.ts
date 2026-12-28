/**
 * Alle Bausteine, aus denen eine Seite gebaut werden kann.
 *
 * <b>Die EINZIGE Stelle, die sie alle kennt.</b> Die Zeichnung fragt hier nach,
 * der Editor holt hier die Liste, der Bausteinverwalter auch. Eine neue Art
 * hinzuzufügen heisst: eine Datei schreiben und sie hier eintragen.
 *
 * <b>Die Reihenfolge ist die der Liste „Baustein hinzufügen"</b> und damit
 * ungefähr die, in der man sie braucht: erst was jede Seite trägt, dann was
 * lebt, zuletzt was nur hinter einem persönlichen Link etwas zeigt.
 *
 * <b>0063 — die Bausteine der Ereignisseiten</b> sind herübergekommen: Tytuł,
 * Krótkie informacje, Plan, Mapa, Koszty, Pytania, Osoby, Pliki, Galeria
 * (`event/kit.tsx`). Was dort an einem eigenen Dienst hing — Zgłoszenia,
 * Karta uczestnika, Lista, Tematy —, hat im Neubau seine Entsprechung schon:
 * Formularz, Twoje zgłoszenie, Kroki, Rozmowa. Memy und die Bilder, die
 * Teilnehmer selbst in die Galerie legen, warten auf einen eigenen Dienst.
 *
 * <b>0064 — aus der Bibliothek:</b> Tekst z biblioteki (eine Predigt mit
 * Fussnoten und Quellen), Archiwum tekstów, Zbiór cytatów. Sie zeigen, was
 * in der Bibliothek veröffentlicht ist (`LibraryPublic.tsx`).
 *
 * <b>Nur, was sich heute zeigen lässt.</b> Der Altbestand hatte zwölf Arten;
 * mehrere hingen an Quellen, die es im Neubau nicht gibt. Eine Kachel
 * anzubieten, die dauerhaft leer bleibt, ist keine Vorbereitung, sondern ein
 * Versprechen, das die Seite nicht hält.
 */

import { appLang, hasKey, langLoaded, t } from '../../core/i18n';
import type { FieldDef, PartJson, PartModule } from '../part';

import { animationPart } from './animation';
import { calendarPart } from './calendar';
import { chatPart } from './chat';
import { cogitaChoosePart } from './choose';
import { cogitaPlayPart } from './play';
import { cogitaClassPart, cogitaFlowPart, cogitaLandscapePart, cogitaSettingsPart, cogitaLivePart, cogitaLiveStatsPart, cogitaRevisionPart, cogitaRewardsPart, cogitaTeacherPart, entityCardPart, entityTablePart, knowledgeMapPart, seatLearnPart, topicExplorerPart } from './cogita';
import { contactPart } from './contact';
import { costsPart } from './costs';
import { entryListPart, entryPanelPart } from './entries';
import { eventPart, eventsPart } from './events';
import { factsPart } from './facts';
import { faqPart } from './faq';
import { filesPart } from './files';
import { galleryPart } from './gallery';
import { heroPart } from './hero';
import { hoursPart } from './hours';
import { imagePart } from './image';
import { layersPart } from './layers';
import { linksPart } from './links';
import { mapPart } from './map';
import { formPart, massesPart, slotsPart } from './live';
import { noticePart } from './notice';
import { peoplePart } from './people';
import { particlesPart } from './particles';
import { lab2dPart } from './lab2d';
import { physicsPart } from './physics';
import { planPart } from './plan';
import { programPart } from './program';
import { questionPart } from './question';
import { shapePart } from './shape';
import { seatAskPart, seatChatPart, seatSharedPart, seatStepsPart, seatSubmissionPart, seatTasksPart } from './seat';
import { textPart } from './text';
import { quotesPart } from './quotes';
import { writingPart } from './writing';
import { writingsPart } from './writings';
import { sermonsPart } from './sermons';
import { sermonShowcasePart } from './sermonShowcase';
import { viewPart } from './view';
import { pathPart } from './path';

/**
 * 2026-10-22 (Schritt 10) — WAS MAN HINZUFÜGEN KANN: alle ausser den
 * ausgemusterten (`retired`). Gezeichnet, gelesen und beschrieben werden
 * weiter alle (`PARTS`) — eine Seite, die einen ausgemusterten trägt, bleibt,
 * wie sie ist, bis ihr Autor ihn ersetzt (der Grund sagt womit).
 */
export const palette = (): readonly PartModule[] => PARTS.filter((one) => one.retired === undefined);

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

export const PARTS: readonly PartModule[] = ([
  /* Was auf jeder Seite steht. */
  textPart,
  noticePart,
  hoursPart,
  contactPart,
  linksPart,

  /* 0085 — ein Bild und eine Fläche: gebraucht von der Präsentation, auf jeder Seite zu haben. */
  imagePart,
  shapePart,

  /* 0107 — aus dem Pokaz von Cogita: ein Bild aus Ebenen mit eigener Bewegung, und die bewegten Bilder selbst. */
  layersPart,
  animationPart,

  /* 2026-10-18 — Laboratorium fizyki: ein fest eingebauter Motor, der Versuch als Dokument (Fizyka 2D). */
  physicsPart,

  /* 2026-10-19 — Laboratorium cząstek: eine Partikel-Engine (documentation/particles/), der Aufbau als Dokument. */
  particlesPart,

  /* 2026-10-20 — Laboratorium 2D: die Lab-Engine v2 (Gitter, APIC-Wasser, Blasen; documentation/lab2d/). */
  lab2dPart,

  /* Was eine Ereignisseite trägt (0063, aus dem Altbestand). */
  heroPart,
  factsPart,
  planPart,
  mapPart,
  costsPart,
  faqPart,
  peoplePart,
  filesPart,
  galleryPart,

  /* Was aus der Bibliothek kommt (0064): Predigten mit ihren Quellen, das Archiv, die Zitate. */
  writingPart,
  writingsPart,
  sermonsPart,
  sermonShowcasePart,
  quotesPart,

  /* 2026-10-21 — eine Frage zum Prüfen; in einer Präsentation ein Schritt des Przebiegs (dobrze / źle). */
  questionPart,

  /* 0109 — Cogita: was eine Bibliothek zum Lernen veröffentlicht — ohne Konto, Fortschritt im Browser. */
  cogitaRevisionPart,
  cogitaFlowPart,
  /* 2026-11-02 — Nagrody: punkty, seria, cel dnia, poziomy, odznaki — i statystyki na żywo (`cogita/rewards.ts`). */
  cogitaRewardsPart,
  cogitaLiveStatsPart,
  knowledgeMapPart,
  entityCardPart,
  entityTablePart,
  topicExplorerPart,
  /* 2026-10-22 (Schritt 9) — ein gespeicherter Widok einer Baza: Tabela oder Drzewo, der Zustand je Baustein in der Adresse. */
  viewPart,
  /* 2026-11-05 — der Krajobraz wiedzy als eigener Baustein, mit der Wahl „Jak często pytać" für den Lernenden. */
  cogitaLandscapePart,
  /* 2026-11-05 — die eigenen Einstellungen des Lernenden (Jak często pytać) als eigener Baustein. */
  cogitaSettingsPart,
  /* 2026-11-03 (F) — die Ścieżka als Karte: einer Erzählung, einer Einheit, eines Widoku, der ganzen Baza. */
  pathPart,
  /* 2026-12-13 — Wybór nauki: Odkrywaj świat, Opowieści, Karty pracy — grosse Kacheln, jede öffnet im ganzen Fenster. */
  cogitaChoosePart,
  cogitaPlayPart,

  /* Was seinen Inhalt woanders herholt. */
  massesPart,
  calendarPart,
  /* 0070 — ein Termin mit seinen Teilen (Rekolekcje, Pielgrzymka, Festyn). */
  programPart,
  /* 0131 — Wydarzenia als Karten: eine Liste (nach Bereichen und auf Bitte) und eines. */
  eventsPart,
  eventPart,
  formPart,
  slotsPart,
  chatPart,
  /* 0109 — an einer Sitzung teilnehmen: Code oder Link. */
  cogitaLivePart,

  /* 0082 — für die Kanzlei: alle Menschen eines Formulars, und einer davon (oben auf der Seite gewählt). */
  entryListPart,
  entryPanelPart,

  /* Was nur hinter einem persönlichen Link etwas zeigt (0028). */
  seatSubmissionPart,
  seatStepsPart,
  /* 0098 — Aufgaben mit Zeitraum. */
  seatTasksPart,
  seatSharedPart,
  seatChatPart,
  seatAskPart,
  /* 0109 — die Powtórki eines Kurses für den Menschen hinter dem Link. */
  seatLearnPart,
  /* 2026-11-24 — die Konsole der Lehrerin und eine Klasse auf einer Seite (`cogita/classes/`). */
  cogitaTeacherPart,
  cogitaClassPart
] as readonly PartModule[]).map(localized);

const BY_KIND = new Map(PARTS.map((one) => [one.kind, one]));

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

/** Erzeugt diese Art Plätze? Dann muss dastehen, wem sie gehören (0038). */
export const takesEntries = (kind: string): boolean => partOf(kind)?.takes === true;
