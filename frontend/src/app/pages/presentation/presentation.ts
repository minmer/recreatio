/**
 * PREZENTACJA (0085) — die dritte Art einer Seite: SZENEN, auf denen die
 * Bausteine frei stehen.
 *
 * <code>
 *   Seite (slug.page_mode)   'page' — Raster · 'slides' — je Baustein ein Bildschirm · 'presentation'
 *   Aussehen (page_theme)    die Farben wie bei den Slajdy, dazu "show": Format, Schriften, Szenen
 *   Baustein (layout.show)   wo er auf welcher Szene steht, wie er aussieht, wie er kommt
 * </code>
 *
 * <b>Der Grundstein ist die Startseite des Altbestands</b> (`legacy/public/
 * pages/FrontPage.tsx`): ein Raum, durch den die Kamera fliegt, Szenen, auf
 * denen mehrere Blasen an einem Faden hängen und die Betonung von einer zur
 * nächsten wandert, vier Viertel, die von den Seiten hereinfahren, ein Kreis,
 * der zum Grund des letzten Bildes wächst, und ein Zeichen, das dabei in die
 * Ecke wandert. Alles davon ist hier ALLGEMEIN gesagt — eine Szene hat
 * Schritte, ein Baustein einen Platz je Szene —, damit dieselben Regler eine
 * Startseite, einen Vortrag oder eine Andacht tragen.
 *
 * <b>Eine Szene ist eine Strecke, kein Punkt</b> (wie im Altbestand): sie hat
 * `steps` Stellen. Gerastet wird an ihrem Anfang; dazwischen läuft es frei, und
 * die Betonung wandert über die Bausteine, die einen Schritt tragen.
 *
 * <b>Ein Baustein steht auf einer Szene</b> (ein Platz) und kommt und geht mit
 * ihr — oder er WANDERT (Plätze auf mehreren Szenen, oder `hold`): dann steht
 * er über den Szenen und gleitet von Platz zu Platz.
 *
 * <b>Duldsam wie alles, was als Zeichenkette vom Dienst kommt</b>: was nicht
 * passt, nimmt die Vorgabe an; geworfen wird nie.
 *
 * <b>2026-10-19 — BILDER IN EINER SZENE</b> (Hortus Dei): ein Platz kann
 * Klatki tragen (`frames`), die nicht der Uhr folgen, sondern dem FORTSCHRITT
 * der Szene (`by`: ihr Inneres, ihr Kommen, ihr Gehen — je 0–1). Zurückrollen
 * zeigt das Bild davor, Stillstand ein stehendes Bild; Rad, Finger, Tasten und
 * Vortrag bewegen dieselbe Zahl. Dazu je Platz der Mittelpunkt eines Ausschnitts
 * (`crop`, auch hochkant und in Klatki) und eine Maske (`mask`: Kreis,
 * Ellipse, Rechteck); je Baustein, ob er zwischen nicht benachbarten Szenen
 * gleitet oder geht und wiederkommt (`between`); je Präsentation ein Klang
 * der Umgebung (`sound`, nur auf Wunsch) und je Szene seine Lautstärke.
 */

import { readSpace, spaceJson, type Space } from './space';
import { texts } from '../../core/i18n';
import { safeHref } from '../../library/libraryMarkup';
import type { Layout } from '../layout';
import { motionsJson, readMotions, type MotionUse } from '../motion/motion';
import { COLOR_KEYS, type SlideColors } from '../slides/slides';
import { layersJson, readLayers, type Layer } from '../slides/slideLook';
import { readStory, storyJson, type Story } from './story';

/* -- Wörterbücher ------------------------------------------------------------------ */

/**
 * WIE EINE SZENE DIE VORIGE ABLÖST. Gerechnet aus der Stelle der Bahn, nicht
 * aus einer Uhr (wie 0084): wer langsam zieht, sieht es langsam.
 *
 * `fly` ist der Flug des Altbestands: die Kamera fährt durch die VORIGE Szene
 * (deren Bausteine mit Tiefe und Wortwolke vorbeiziehen), während diese darunter
 * aufgeht.
 */
export const SCENE_CHANGES = ['fade', 'build', 'fly', 'rise', 'zoom', 'cover', 'reveal', 'side', 'cut', 'dissolve', 'travel'] as const;
export type SceneChange = (typeof SCENE_CHANGES)[number];

export const SCENE_CHANGE_LABEL: Record<SceneChange, string> = texts({
  fade: 'pagePresentation.sceneChange.fade',
  build: 'pagePresentation.sceneChange.build',
  fly: 'pagePresentation.sceneChange.fly',
  rise: 'pagePresentation.sceneChange.rise',
  zoom: 'pagePresentation.sceneChange.zoom',
  cover: 'pagePresentation.sceneChange.cover',
  reveal: 'pagePresentation.sceneChange.reveal',
  side: 'pagePresentation.sceneChange.side',
  cut: 'pagePresentation.sceneChange.cut',
  /* 0108 — der Wechsel des Pokaz von Cogita (.cogita-intro-slide: 480 ms, 12 px, Unschärfe 2 px). */
  dissolve: 'pagePresentation.sceneChange.dissolve',
  /* 2026-11-28 — die Kamera fährt weiter in den nächsten Raum (`space.ts`). */
  travel: 'pagePresentation.sceneChange.travel'
});

/** Wie ein Baustein erscheint, wenn seine Szene kommt (oder er seine erste erreicht). */
export const ARRIVALS = ['none', 'fade', 'rise', 'zoom', 'grow', 'left', 'right', 'from-left', 'from-right', 'from-top', 'from-bottom'] as const;
export type Arrival = (typeof ARRIVALS)[number];

export const ARRIVAL_LABEL: Record<Arrival, string> = texts({
  none: 'pagePresentation.arrival.none',
  fade: 'pagePresentation.arrival.fade',
  rise: 'pagePresentation.arrival.rise',
  zoom: 'pagePresentation.arrival.zoom',
  grow: 'pagePresentation.arrival.grow',
  left: 'pagePresentation.arrival.left',
  right: 'pagePresentation.arrival.right',
  'from-left': 'pagePresentation.arrival.fromLeft',
  'from-right': 'pagePresentation.arrival.fromRight',
  'from-top': 'pagePresentation.arrival.fromTop',
  'from-bottom': 'pagePresentation.arrival.fromBottom'
});

/** Wie der Baustein auf der Szene aussieht — die Hülle, nicht der Inhalt. */
export const SKINS = ['plain', 'card', 'bubble', 'pill', 'panel'] as const;
export type Skin = (typeof SKINS)[number];

export const SKIN_LABEL: Record<Skin, string> = texts({
  plain: 'pagePresentation.skin.plain',
  card: 'pagePresentation.skin.card',
  bubble: 'pagePresentation.skin.bubble',
  pill: 'pagePresentation.skin.pill',
  panel: 'pagePresentation.skin.panel'
});

/** Wie ein TEXT darauf steht. `auto`: wie auf der Seite (der Baustein selbst). */
export const TEXT_TYPES = ['auto', 'display', 'title', 'heading', 'kicker', 'body', 'close', 'note'] as const;
export type TextType = (typeof TEXT_TYPES)[number];

export const TEXT_TYPE_LABEL: Record<TextType, string> = texts({
  auto: 'pagePresentation.textType.auto',
  display: 'pagePresentation.textType.display',
  title: 'pagePresentation.textType.title',
  heading: 'pagePresentation.textType.heading',
  kicker: 'pagePresentation.textType.kicker',
  body: 'pagePresentation.textType.body',
  close: 'pagePresentation.textType.close',
  note: 'pagePresentation.textType.note'
});

/**
 * WELCHER PUNKT DES BAUSTEINS auf `x`, `y` steht — die Mitte (Vorgabe) oder
 * eine Ecke, eine Kante. Ein Text, der oben links unter einem Zeichen anfängt,
 * steht mit seiner Ecke dort, gleich wie lang er wird.
 */
export const ORIGINS = ['center', 'top-left', 'top', 'top-right', 'left', 'right', 'bottom-left', 'bottom', 'bottom-right'] as const;
export type Origin = (typeof ORIGINS)[number];

export const ORIGIN_LABEL: Record<Origin, string> = texts({
  center: 'pagePresentation.origin.center', 'top-left': 'pagePresentation.origin.topLeft', top: 'pagePresentation.origin.top', 'top-right': 'pagePresentation.origin.topRight', left: 'pagePresentation.origin.left',
  right: 'pagePresentation.origin.right', 'bottom-left': 'pagePresentation.origin.bottomLeft', bottom: 'pagePresentation.origin.bottom', 'bottom-right': 'pagePresentation.origin.bottomRight'
});

/** Wo der Punkt im Baustein liegt — Anteile seiner Breite und Höhe. */
export const ORIGIN_AT: Record<Origin, { readonly x: number; readonly y: number }> = {
  center: { x: 0.5, y: 0.5 }, 'top-left': { x: 0, y: 0 }, top: { x: 0.5, y: 0 }, 'top-right': { x: 1, y: 0 }, left: { x: 0, y: 0.5 },
  right: { x: 1, y: 0.5 }, 'bottom-left': { x: 0, y: 1 }, bottom: { x: 0.5, y: 1 }, 'bottom-right': { x: 1, y: 1 }
};

/** Wie ein wandernder Baustein von einem Platz zum nächsten gleitet. */
export const EASES = ['inOut', 'linear', 'in', 'out'] as const;
export type Ease = (typeof EASES)[number];

export const EASE_LABEL: Record<Ease, string> = texts({
  inOut: 'pagePresentation.ease.inOut',
  linear: 'pagePresentation.ease.linear',
  in: 'pagePresentation.ease.in',
  out: 'pagePresentation.ease.out'
});

/**
 * DAS FORMAT. `screen` füllt das Fenster (eine Startseite — auf dem Telefon
 * hochkant, mit eigenen Plätzen); `wide` und `classic` sind feste Bilder
 * (16 : 9, 4 : 3), die wie eine Folie mit dem Fenster wachsen — für Vorträge.
 */
export const FORMATS = ['screen', 'wide', 'classic'] as const;
export type Format = (typeof FORMATS)[number];

export const FORMAT_LABEL: Record<Format, string> = texts({
  screen: 'pagePresentation.format.screen',
  wide: 'pagePresentation.format.wide',
  classic: 'pagePresentation.format.classic'
});

/** Das Seitenverhältnis eines festen Formats — `null`: das Fenster. */
export const ASPECT: Record<Format, number | null> = { screen: null, wide: 16 / 9, classic: 4 / 3 };

/** Schriftpaare — von Google Fonts, erst geladen, wenn eine Präsentation sie nimmt. */
export const FONT_PAIRS = ['app', 'spectral', 'cormorant', 'plex'] as const;
export type FontPair = (typeof FONT_PAIRS)[number];

export const FONT_LABEL: Record<FontPair, string> = texts({
  app: 'pagePresentation.font.app',
  spectral: 'pagePresentation.font.spectral',
  cormorant: 'pagePresentation.font.cormorant',
  plex: 'pagePresentation.font.plex'
});

/** Welche Familien ein Paar braucht, und für welche Rolle. */
export const FONT_FACES: Record<FontPair, { readonly display: string; readonly text: string; readonly ui: string; readonly load: string | null }> = {
  app: { display: "'Cormorant Garamond', Georgia, serif", text: "'Segoe UI', system-ui, sans-serif", ui: "'Segoe UI', system-ui, sans-serif", load: null },
  spectral: {
    display: "'Spectral', 'Iowan Old Style', 'Palatino Linotype', Georgia, serif",
    text: "'Spectral', 'Iowan Old Style', 'Palatino Linotype', Georgia, serif",
    ui: "'IBM Plex Sans', system-ui, -apple-system, 'Segoe UI', sans-serif",
    load: 'family=Spectral:ital,wght@0,300;0,400;0,600;1,300;1,400&family=IBM+Plex+Sans:wght@400;500;600'
  },
  cormorant: {
    display: "'Cormorant Garamond', Georgia, serif",
    text: "'Source Sans 3', system-ui, sans-serif",
    ui: "'Source Sans 3', system-ui, sans-serif",
    load: 'family=Cormorant+Garamond:ital,wght@0,400;0,500;0,600;0,700;1,400&family=Source+Sans+3:wght@400;500;600'
  },
  plex: {
    display: "'IBM Plex Sans', system-ui, sans-serif",
    text: "'IBM Plex Sans', system-ui, sans-serif",
    ui: "'IBM Plex Sans', system-ui, sans-serif",
    load: 'family=IBM+Plex+Sans:ital,wght@0,300;0,400;0,500;0,600;1,300;1,400'
  }
};

export const THREADS = ['none', 'line', 'dots'] as const;
export type Thread = (typeof THREADS)[number];

export const THREAD_LABEL: Record<Thread, string> = texts({ none: 'pagePresentation.thread.none', line: 'pagePresentation.thread.line', dots: 'pagePresentation.thread.dots' });

/** Die Leiste der Szenen oben. */
export const NAVS = ['labels', 'dots', 'none'] as const;
export type Nav = (typeof NAVS)[number];
/** 2026-11-29 — wie man sich bewegt: "scroll" frei durch die Schritte, "scenes" eine Geste = ein ganzer Schritt oder Wechsel, der von selbst zu Ende läuft. */
/** 2026-11-29 — eine ruhige Fahrt: lang genug, dass das Auge die Tiefe sieht. */
export const TRAVEL_MS = 2200;
export const NAVIGATES = ['scroll', 'scenes'] as const;
export type Navigate = (typeof NAVIGATES)[number];

export const NAV_LABEL: Record<Nav, string> = texts({ labels: 'pagePresentation.nav.labels', dots: 'pagePresentation.nav.dots', none: 'pagePresentation.nav.none' });

/**
 * 2026-10-19 — WOVON DIE KLATKI EINES PLATZES ABHÄNGEN, je 0–1:
 *
 * <code>
 *   scene   das Innere der Szene: 0 an ihrem ersten Schritt, 1 an ihrem letzten
 *           (eine Szene mit einem Schritt hat kein Inneres — dort steht 0)
 *   enter   ihr Kommen: 0, wenn der Wechsel herein beginnt, 1, wenn sie da ist (die erste Szene ist immer da)
 *   leave   ihr Gehen: 0 an ihrem letzten Schritt, 1, wenn die nächste da ist (die letzte geht nie)
 * </code>
 */
export const PROGRESS = ['scene', 'enter', 'leave'] as const;
export type Progress = (typeof PROGRESS)[number];

export const PROGRESS_LABEL: Record<Progress, string> = texts({
  scene: 'pagePresentation.progress.scene',
  enter: 'pagePresentation.progress.enter',
  leave: 'pagePresentation.progress.leave'
});

/** 2026-10-19 — die Form einer Maske: was vom Baustein zu sehen ist. */
export const MASK_SHAPES = ['circle', 'ellipse', 'inset'] as const;
export type MaskShape = (typeof MASK_SHAPES)[number];

export const MASK_LABEL: Record<MaskShape, string> = texts({
  circle: 'pagePresentation.mask.circle', ellipse: 'pagePresentation.mask.ellipse', inset: 'pagePresentation.mask.inset'
});

/**
 * 2026-10-19 — WIE EIN BAUSTEIN MIT PLÄTZEN AUF NICHT BENACHBARTEN SZENEN
 * dazwischen ist: er GLEITET über die Szenen dazwischen (wie bisher), oder er
 * GEHT mit seiner Szene und KOMMT mit der nächsten, auf der er steht — dasselbe
 * Bild am Anfang und am Ende, ohne dass es dazwischen herumschwebt.
 */
export const BETWEENS = ['glide', 'leave'] as const;
export type Between = (typeof BETWEENS)[number];

export const BETWEEN_LABEL: Record<Between, string> = texts({
  glide: 'pagePresentation.between.glide',
  leave: 'pagePresentation.between.leave'
});

/* -- Ein Platz ------------------------------------------------------------------------ */

/**
 * WO EIN BAUSTEIN AUF EINER SZENE STEHT. `x`, `y` — seine Mitte in Prozent
 * der Bühne; `w` — Breite in Prozent ihrer Breite; `h` — Höhe in Prozent
 * ihrer Höhe (`null`: so hoch, wie der Inhalt ist); `max` — höchstens so breit
 * (in rem: eine Blase bleibt auf einem grossen Schirm eine Blase, auf dem
 * Telefon nimmt sie `w` Prozent); `z` — Tiefe im Raum in
 * Pixeln (0 flach, −1000 weit hinten — nur wo die Kamera fliegt, sieht man es).
 * `step` — der Schritt der Szene, in dem er betont ist (`null`: keiner).
 * `tall` — andere Werte auf einem hohen, schmalen Bild (Telefon hochkant).
 *
 * 2026-10-19 — `crop`: wo der Mittelpunkt des Ausschnitts eines Bildes sitzt
 * (das Feuer bleibt im Bild, wenn der Kasten schmaler wird); `mask`: was vom
 * Baustein zu sehen ist; `frames`: Klatki nach dem Fortschritt `by` der Szene;
 * `still`: wo sie bei „weniger Bewegung" stehen (fehlt: am Ende — beim Gehen am Anfang).
 */
export interface Place {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number | null;
  readonly max: number | null;
  readonly rotate: number;
  readonly scale: number;
  readonly opacity: number;
  readonly z: number;
  readonly step: number | null;
  readonly tall: TallPlace | null;
  readonly crop: string | null;
  readonly mask: Mask | null;
  readonly frames: readonly Frame[];
  readonly by: Progress;
  readonly still: number | null;
}

export interface TallPlace {
  readonly x?: number;
  readonly y?: number;
  readonly w?: number;
  readonly h?: number | null;
  readonly max?: number | null;
  readonly scale?: number;
  readonly rotate?: number;
  readonly crop?: string;
  readonly mask?: Mask | null;
}

/**
 * 2026-10-19 — EINE MASKE in Prozent des Kastens: ein Kreis (`r` — 71 reicht
 * aus der Mitte bis in die Ecken eines Quadrats), eine Ellipse (`rx` der Breite,
 * `ry` der Höhe; 71 und 71 decken den Kasten aus der Mitte), oder ein
 * Rechteck, von den Rändern her eingerückt (`round`: Ecken in rem).
 */
export interface Mask {
  readonly shape: MaskShape;
  readonly x: number;
  readonly y: number;
  readonly r: number;
  readonly rx: number;
  readonly ry: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
  readonly left: number;
  readonly round: number;
}

export const MASK: Mask = { shape: 'circle', x: 50, y: 50, r: 71, rx: 71, ry: 71, top: 0, right: 0, bottom: 0, left: 0, round: 0 };

/** Was eine Klatka ändern kann — jeder Schlüssel ist freiwillig; was fehlt, bleibt, wie es in der Klatka davor war. */
export interface FrameValues {
  readonly x?: number;
  readonly y?: number;
  readonly w?: number;
  readonly h?: number | null;
  readonly max?: number | null;
  readonly rotate?: number;
  readonly scale?: number;
  readonly opacity?: number;
  readonly z?: number;
  readonly crop?: string;
  readonly mask?: Mask | null;
}

/**
 * 2026-10-19 — EINE KLATKA: an der Stelle `at` (0–1 des Fortschritts) — oder
 * am Schritt `step` der Szene (dann gilt `at` nicht) — steht der Baustein so;
 * `ease` sagt, wie er von der Klatka davor hierher kommt; `tall` — andere Werte
 * auf einem hohen Bild.
 */
export interface Frame extends FrameValues {
  readonly at: number;
  readonly step: number | null;
  readonly ease: Ease;
  readonly tall: FrameValues | null;
}

/** Höchstens so viele Klatki an einem Platz. */
export const MAX_FRAMES = 16;

export const PLACE: Place = {
  x: 50, y: 50, w: 30, h: null, max: null, rotate: 0, scale: 1, opacity: 1, z: 0, step: null, tall: null,
  crop: null, mask: null, frames: [], by: 'scene', still: null
};

/** Grenzen — weit genug für einen Kreis, der zum Grund wächst (×26), eng genug, dass nichts ins Unendliche geht. */
export const LIMITS = {
  x: [-100, 200], y: [-100, 200], w: [1, 300], h: [1, 300], max: [1, 200], rotate: [-360, 360], scale: [0, 40], opacity: [0, 1], z: [-5000, 900], step: [0, 49]
} as const;

/** Das Bild in einem Feld oder einer Tafel: neben dem Text (danach, davor) oder dahinter. */
export interface Media {
  readonly url: string;
  /** Wo der Ausschnitt sitzt (`57% 50%`). */
  readonly at: string;
  readonly fit: 'cover' | 'contain';
  /** Bei `contain`: wie gross, in Prozent des Platzes — und höchstens so breit (rem; `null`: ohne Grenze). */
  readonly size: number;
  readonly max: number | null;
  readonly opacity: number;
  /** Weich in den Text übergehen (die Naht wird ausgeblendet). */
  readonly fade: boolean;
  readonly side: 'after' | 'before' | 'behind';
}

export const MEDIA: Media = { url: '', at: 'center', fit: 'cover', size: 60, max: null, opacity: 1, fade: true, side: 'after' };

export type Align = 'start' | 'center' | 'end';
export const ALIGNS: readonly Align[] = ['start', 'center', 'end'];

/**
 * EIN BAUSTEIN IN DER PRÄSENTATION (`layout.show`): seine Plätze je Szene
 * (nach der Kennung der Szene), seine Hülle, wie er kommt, wie er wandert.
 */
export interface Piece {
  readonly places: Readonly<Record<string, Place>>;
  readonly skin: Skin;
  readonly type: TextType;
  /** Farbe des Grundes, der Schrift und des Akzents (Verweise, Pointe) — `#rrggbb`, `hell|dunkel`, oder `accent`, `ink`, `ground`, `muted`. */
  readonly fill: string | null;
  readonly ink: string | null;
  readonly accent: string | null;
  /** Welcher Punkt auf `x`, `y` steht. */
  readonly origin: Origin;
  readonly media: Media | null;
  readonly align: Align;
  readonly valign: Align;
  readonly arrive: Arrival;
  /** Wann im Übergang er anfängt (0–1) und wie lange er braucht (Anteil des Übergangs). */
  readonly delay: number;
  readonly span: number;
  readonly ease: Ease;
  /** Bleibt vor seinem ersten und nach seinem letzten Platz stehen (statt zu kommen und zu gehen). */
  readonly hold: boolean;
  /** Vor und hinter anderen: höher steht vorn. */
  readonly layer: number;
  /**
   * 0089 — EIN KNOPF: je Szene (nach ihrer Kennung), wohin ein Klick auf ihn
   * führt — eine Szene, `end` oder `link:<id>`; leer: noch nirgends hin.
   * Steht eine Szene hier, ist er auf ihr ein Ausgang (`showPaths.ts`).
   */
  readonly go: Readonly<Record<string, string>>;
  /**
   * 0108 — SEINE BEWEGUNGEN nach der Uhr (`motion.ts`): ein Auftritt, wenn
   * seine Szene erreicht ist (der Text steigt auf), eine Schleife, solange er
   * zu sehen ist. Das Kommen mit der Bahn (`arrive`) bleibt davon unberührt.
   */
  readonly motion: readonly MotionUse[];
  /** 2026-10-19 — zwischen Plätzen auf nicht benachbarten Szenen: gleiten oder gehen und wiederkommen. */
  readonly between: Between;
}

export const PIECE: Piece = {
  places: {}, skin: 'card', type: 'auto', fill: null, ink: null, accent: null, origin: 'center', media: null, align: 'start', valign: 'start',
  arrive: 'fade', delay: 0, span: 0.6, ease: 'inOut', hold: false, layer: 0, go: {}, motion: [], between: 'glide'
};

/* -- Eine Szene ---------------------------------------------------------------------- */

/** Die Wortwolke einer Szene — Wörter im Raum, durch die die Kamera fliegt (Altbestand: „RE…"). */
export interface Words {
  readonly list: readonly string[];
  /** Vor jedes Wort, gross und aufrecht (das RE). */
  readonly prefix: string;
  /** Wie viele im Raum stehen — ein Vielfaches der Liste, damit keines häufiger ist. */
  readonly count: number;
  readonly seed: number;
  readonly color: string | null;
}

export const WORDS: Words = { list: [], prefix: '', count: 30, seed: 7, color: null };

/** Die Kamera einer Szene: wie tief der Raum ist und wie weit sie beim Flug hindurch fährt. */
export interface Depth {
  readonly perspective: number;
  readonly travel: number;
  /** Unterwegs innehalten, dort, wo der tiefste Baustein allein und gross steht. */
  readonly linger: boolean;
}

export const DEPTH: Depth = { perspective: 1000, travel: 2200, linger: true };

export interface Scene {
  /** Eigene Kennung — die Plätze der Bausteine zeigen darauf. */
  readonly key: string;
  readonly label: string;
  /** Wie viele Stellen (Schritte) die Szene hat — mindestens eine. */
  readonly steps: number;
  readonly change: SceneChange;
  /**
   * Die vorige bleibt darunter stehen, bis der Wechsel vorbei ist (statt zu
   * verblassen) — der Kontakt legt sich über die Viertel, der Kreis deckt sie zu.
   */
  readonly keep: boolean;
  /** Wie lange der Sprung in diese Szene dauert, wenn man ihn auslöst (ms). */
  readonly duration: number;
  /** Eigene Farben; `ground` ist ihr Grund (sonst scheint der der Seite durch). */
  readonly colors: SlideColors | null;
  readonly layers: readonly Layer[];
  /** Die Szene wächst über ihre Lebenszeit — vom Kommen bis zum letzten Schritt. */
  readonly grow: { readonly from: number; readonly to: number } | null;
  /** Wie stark die Szene dem betonten Baustein nachgeht (0–1), breit und hoch. */
  readonly follow: { readonly wide: number; readonly tall: number };
  /** Die Schritte betonen ihre Bausteine (die anderen werden blasser und weichen aus). */
  readonly emphasis: boolean;
  readonly thread: Thread;
  /** Ein kleiner Hinweis unten („Przewiń") — verschwindet, sobald es losgeht. */
  readonly hint: string;
  readonly words: Words | null;
  readonly depth: Depth;
  /**
   * 0089 — WOHIN „DALEJ" FÜHRT (Pfeile, Rad, Finger, Leertaste): eine Szene,
   * `end` oder `link:<id>`. `null`: zur nächsten in der Liste — wie bisher.
   */
  readonly next: string | null;
  /** 2026-10-19 — wie laut der Klang der Umgebung (`show.sound`) auf dieser Szene ist (0–1); `null`: ganz. */
  readonly volume: number | null;
  /**
   * 2026-11-03 (G) — WORÜBER DIESE SZENE IST: Einträge der Baza der Erzählung (Kennung oder @name). Die Ścieżka der
   * Erzählung stellt die Szene dorthin (neben dem, wofür ihre Fragen zählen) — so stehen auch Einführung und Treffpunkt
   * ohne eigene Frage auf der Karte.
   */
  readonly about?: readonly string[];
  /** 2026-11-28 — DER RAUM der Szene: Ebenen in der Tiefe, durch die EINE Kamera fährt (`space.ts`). */
  readonly space?: Space | null;
}

export const SCENE: Omit<Scene, 'key'> = {
  label: '', steps: 1, change: 'fade', keep: false, duration: 700, colors: null, layers: [], grow: null,
  follow: { wide: 0.45, tall: 1 }, emphasis: true, thread: 'none', hint: '', words: null, depth: DEPTH, next: null, volume: null
};

/**
 * 2026-10-19 — DER KLANG DER UMGEBUNG: eine Aufnahme (ein Feuer, Blätter), die
 * in Schleife läuft — aber erst, wenn der Zuschauer es will (ein Knopf). Die
 * Szenen sagen, wie laut (`volume`); dazwischen geht es fliessend über.
 */
export interface Sound {
  readonly url: string;
  readonly label: string;
  readonly volume: number;
}

/** 0089 — EIN WEG HINAUS: eine Seite im Netz oder hier (`#/…`), auf die ein Ausgang führen kann. */
export interface ShowLink {
  readonly id: string;
  readonly label: string;
  readonly href: string;
}

/** Die ganze Präsentation (im Aussehen der Seite, unter "show"). */
export interface Show {
  readonly format: Format;
  readonly fonts: FontPair;
  readonly nav: Nav;
  readonly navigate: Navigate;
  readonly scenes: readonly Scene[];
  /** 0089 — die Wege hinaus. */
  readonly links: readonly ShowLink[];
  /** 0089 — wo die Knoten in der Karte der Wege stehen (Szene, `link:<id>`, `end`) — nur für den Editor. */
  readonly map: Readonly<Record<string, { readonly x: number; readonly y: number }>>;
  /**
   * 0108 — DAS GEMEINSAME TUCH: Schichten hinter ALLEN Szenen, die stehen
   * bleiben (Nici, Fale, Dunst). Sind welche da, sind die Szenen durchsichtig,
   * und ihre eigenen Schichten liegen darin: beim Wechsel gehen sie fliessend
   * ineinander über (so lagen bis 2026-10-24 auch die eigenen Schichten der Slajdy;
   * seither gehen sie mit ihrem Slajd, `slideSheets.ts`).
   */
  readonly backdrop: readonly Layer[];
  /** 0108 — wie breit die Bühne höchstens ist (rem): die Plätze rechnen darin, der Hintergrund bleibt ganz. `null`: das Fenster. */
  readonly width: number | null;
  /** 2026-10-19 — der Klang der Umgebung, nur auf Wunsch — `null`: keiner. */
  readonly sound: Sound | null;
  /**
   * 2026-10-21 — DER PRZEBIEG (`story.ts`): Werte, Tore, wohin die Antworten
   * gehen. `null`: eine Präsentation ohne Logik — sie läuft wie bisher.
   */
  readonly story: Story | null;
}

export const NO_SHOW: Show = { format: 'screen', fonts: 'app', nav: 'labels', navigate: 'scroll', scenes: [], links: [], map: {}, backdrop: [], width: null, sound: null, story: null };

/* -- Duldsame Leser ------------------------------------------------------------------- */

const record = (value: unknown): Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value) ? value as Record<string, unknown> : {};

const str = (value: unknown, fallback = ''): string => (typeof value === 'string' ? value : fallback);

const num = (value: unknown, fallback: number): number =>
  typeof value === 'number' && Number.isFinite(value) ? value : fallback;

const within = (value: unknown, [min, max]: readonly [number, number], fallback: number): number =>
  Math.min(max, Math.max(min, num(value, fallback)));

const oneOf = <T extends string>(value: unknown, list: readonly T[], fallback: T): T =>
  (list as readonly string[]).includes(str(value)) ? str(value) as T : fallback;

/** Eine Farbe: `#rrggbb`, ein Name, `hell|dunkel`, oder einer der vier Namen des Themas. Leer: keine. */
export const colorOrNull = (value: unknown): string | null => {
  const text = typeof value === 'string' ? value.trim() : '';
  return text === '' || text.length > 80 ? null : text;
};

function readTall(value: unknown): TallPlace | null {
  if (typeof value !== 'object' || value === null) return null;
  const one = record(value);
  const out: { -readonly [K in keyof TallPlace]: TallPlace[K] } = {};
  if (typeof one.x === 'number') out.x = within(one.x, LIMITS.x, 50);
  if (typeof one.y === 'number') out.y = within(one.y, LIMITS.y, 50);
  if (typeof one.w === 'number') out.w = within(one.w, LIMITS.w, 30);
  if (one.h === null || typeof one.h === 'number') out.h = one.h === null ? null : within(one.h, LIMITS.h, 30);
  if (one.max === null || typeof one.max === 'number') out.max = one.max === null ? null : within(one.max, LIMITS.max, 20);
  if (typeof one.scale === 'number') out.scale = within(one.scale, LIMITS.scale, 1);
  if (typeof one.rotate === 'number') out.rotate = within(one.rotate, LIMITS.rotate, 0);
  const crop = readCrop(one.crop);
  if (crop !== null) out.crop = crop;
  const mask = readMaskValue(one.mask);
  if (mask !== undefined) out.mask = mask;
  return Object.keys(out).length === 0 ? null : out;
}

/* -- 2026-10-19: Ausschnitt, Maske, Klatki --------------------------------------------------------- */

/** Ein Wort eines Ausschnitts: wo es hingehört (waagrecht, senkrecht, beides) und wie viel. */
const CROP_WORDS: Readonly<Record<string, { readonly axis: 'x' | 'y' | 'any'; readonly at: number }>> = {
  left: { axis: 'x', at: 0 }, right: { axis: 'x', at: 100 }, top: { axis: 'y', at: 0 }, bottom: { axis: 'y', at: 100 }, center: { axis: 'any', at: 50 }
};

const cropWord = (word: string): { axis: 'x' | 'y' | 'any'; at: number } | null => {
  const known = CROP_WORDS[word];
  if (known !== undefined) return known;
  const m = /^(-?\d+(?:\.\d+)?)%$/.exec(word);
  return m === null ? null : { axis: 'any', at: Math.min(200, Math.max(-100, Number(m[1]))) };
};

/**
 * 2026-10-19 — DER MITTELPUNKT EINES AUSSCHNITTS, wie ihn CSS kennt
 * („57% 40%", „center", „left top", „30%") — immer als zwei Prozente
 * gespeichert, damit sich zwei Ausschnitte mischen lassen. Was nicht passt: keiner.
 */
export function readCrop(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const words = value.trim().toLowerCase().split(/\s+/).filter((w) => w !== '');
  if (words.length === 0 || words.length > 2) return null;
  const parts = words.map(cropWord);
  if (parts.some((p) => p === null)) return null;
  const [a, b] = parts as { axis: 'x' | 'y' | 'any'; at: number }[];
  let x = 50, y = 50;
  if (b === undefined) {
    if (a.axis === 'y') y = a.at; else x = a.at;
  } else if (a.axis === 'y' || b.axis === 'x') {
    if (a.axis === 'x' || b.axis === 'y') return null;
    x = b.at; y = a.at;
  } else {
    x = a.at; y = b.at;
  }
  return `${roundTo(x)}% ${roundTo(y)}%`;
}

/**
 * Eine Maske aus dem Gespeicherten. `undefined`: keine Angabe (oder eine, die
 * nicht passt); `null`: ausdrücklich keine (`null` oder `"none"` — ab hier ist
 * alles zu sehen).
 */
export function readMaskValue(value: unknown): Mask | null | undefined {
  if (value === null || value === 'none') return null;
  if (typeof value !== 'object' || Array.isArray(value)) return undefined;
  const one = record(value);
  const shape = (MASK_SHAPES as readonly string[]).includes(str(one.shape)) ? str(one.shape) as MaskShape : null;
  if (shape === null) return undefined;
  return {
    shape,
    x: within(one.x, [-100, 200], MASK.x),
    y: within(one.y, [-100, 200], MASK.y),
    r: within(one.r, [0, 150], MASK.r),
    rx: within(one.rx, [0, 300], MASK.rx),
    ry: within(one.ry, [0, 300], MASK.ry),
    top: within(one.top, [0, 100], 0),
    right: within(one.right, [0, 100], 0),
    bottom: within(one.bottom, [0, 100], 0),
    left: within(one.left, [0, 100], 0),
    round: within(one.round, [0, 20], 0)
  };
}

/** Eine Maske knapp: nur, was ihre Form braucht und von der Vorgabe abweicht. */
export function maskJson(mask: Mask | null): Record<string, unknown> | null {
  if (mask === null) return null;
  const out: Record<string, unknown> = { shape: mask.shape };
  const put = (key: keyof Mask, fallback: number) => { if (mask[key] !== fallback) out[key] = roundTo(mask[key] as number); };
  if (mask.shape === 'circle') { put('r', MASK.r); put('x', MASK.x); put('y', MASK.y); }
  if (mask.shape === 'ellipse') { put('rx', MASK.rx); put('ry', MASK.ry); put('x', MASK.x); put('y', MASK.y); }
  if (mask.shape === 'inset') { put('top', 0); put('right', 0); put('bottom', 0); put('left', 0); put('round', 0); }
  return out;
}

/** Was eine Klatka (oder ihre Werte hochkant) ändert — nur, was dasteht und passt. */
function readFrameValues(one: Record<string, unknown>): FrameValues {
  const out: { -readonly [K in keyof FrameValues]: FrameValues[K] } = {};
  if (typeof one.x === 'number' && Number.isFinite(one.x)) out.x = within(one.x, LIMITS.x, 50);
  if (typeof one.y === 'number' && Number.isFinite(one.y)) out.y = within(one.y, LIMITS.y, 50);
  if (typeof one.w === 'number' && Number.isFinite(one.w)) out.w = within(one.w, LIMITS.w, 30);
  if (one.h === null || (typeof one.h === 'number' && Number.isFinite(one.h))) out.h = one.h === null ? null : within(one.h, LIMITS.h, 30);
  if (one.max === null || (typeof one.max === 'number' && Number.isFinite(one.max))) out.max = one.max === null ? null : within(one.max, LIMITS.max, 20);
  if (typeof one.rotate === 'number' && Number.isFinite(one.rotate)) out.rotate = within(one.rotate, LIMITS.rotate, 0);
  if (typeof one.scale === 'number' && Number.isFinite(one.scale)) out.scale = within(one.scale, LIMITS.scale, 1);
  if (typeof one.opacity === 'number' && Number.isFinite(one.opacity)) out.opacity = within(one.opacity, LIMITS.opacity, 1);
  if (typeof one.z === 'number' && Number.isFinite(one.z)) out.z = within(one.z, LIMITS.z, 0);
  const crop = readCrop(one.crop);
  if (crop !== null) out.crop = crop;
  const mask = readMaskValue(one.mask);
  if (mask !== undefined) out.mask = mask;
  return out;
}

/** Eine Klatka — ohne `at` und ohne `step` keine. */
function readFrame(value: unknown): Frame | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const one = record(value);
  const step = typeof one.step === 'number' && Number.isFinite(one.step) ? Math.round(within(one.step, LIMITS.step, 0)) : null;
  const at = typeof one.at === 'number' && Number.isFinite(one.at) ? within(one.at, [0, 1], 0) : null;
  if (step === null && at === null) return null;
  const tall = typeof one.tall === 'object' && one.tall !== null && !Array.isArray(one.tall) ? readFrameValues(record(one.tall)) : null;
  return {
    ...readFrameValues(one),
    at: step === null ? at ?? 0 : 0,
    step,
    ease: oneOf(one.ease, EASES, 'inOut'),
    tall: tall === null || Object.keys(tall).length === 0 ? null : tall
  };
}

/** Die Klatki eines Platzes — eine Liste; was keine Klatka ist, fällt weg. */
export function readFrames(value: unknown): Frame[] {
  return (Array.isArray(value) ? value : []).slice(0, MAX_FRAMES).map(readFrame).filter((f): f is Frame => f !== null);
}

/** Die Werte einer Klatka knapp. */
function frameValuesJson(values: FrameValues): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const key of ['x', 'y', 'w', 'rotate', 'opacity'] as const) if (values[key] !== undefined) out[key] = roundTo(values[key]!);
  if (values.h !== undefined) out.h = values.h === null ? null : roundTo(values.h);
  if (values.max !== undefined) out.max = values.max === null ? null : roundTo(values.max);
  if (values.scale !== undefined) out.scale = roundTo(values.scale, 3);
  if (values.z !== undefined) out.z = Math.round(values.z);
  if (values.crop !== undefined) out.crop = values.crop;
  if (values.mask !== undefined) out.mask = maskJson(values.mask);
  return out;
}

/** Die Klatki knapp: `at` (oder `step`), was sich ändert, `ease`, wenn nicht die Vorgabe, `tall`. */
export function framesJson(frames: readonly Frame[]): Record<string, unknown>[] {
  return frames.map((f) => ({
    ...(f.step === null ? { at: roundTo(f.at, 4) } : { step: f.step }),
    ...frameValuesJson(f),
    ...(f.ease !== 'inOut' ? { ease: f.ease } : {}),
    ...(f.tall === null ? {} : { tall: frameValuesJson(f.tall) })
  }));
}

/** Die Werte hochkant knapp. */
function tallJson(tall: TallPlace): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const key of ['x', 'y', 'w'] as const) if (tall[key] !== undefined) out[key] = tall[key];
  if (tall.h !== undefined) out.h = tall.h;
  if (tall.max !== undefined) out.max = tall.max;
  for (const key of ['scale', 'rotate'] as const) if (tall[key] !== undefined) out[key] = tall[key];
  if (tall.crop !== undefined) out.crop = tall.crop;
  if (tall.mask !== undefined) out.mask = maskJson(tall.mask);
  return out;
}

export function readPlace(value: unknown): Place | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const one = record(value);
  const step = typeof one.step === 'number' && Number.isFinite(one.step) ? Math.round(within(one.step, LIMITS.step, 0)) : null;
  return {
    x: within(one.x, LIMITS.x, PLACE.x),
    y: within(one.y, LIMITS.y, PLACE.y),
    w: within(one.w, LIMITS.w, PLACE.w),
    h: typeof one.h === 'number' && Number.isFinite(one.h) ? within(one.h, LIMITS.h, 30) : null,
    max: typeof one.max === 'number' && Number.isFinite(one.max) ? within(one.max, LIMITS.max, 20) : null,
    rotate: within(one.rotate, LIMITS.rotate, PLACE.rotate),
    scale: within(one.scale, LIMITS.scale, PLACE.scale),
    opacity: within(one.opacity, LIMITS.opacity, PLACE.opacity),
    z: within(one.z, LIMITS.z, PLACE.z),
    step,
    tall: readTall(one.tall),
    crop: readCrop(one.crop),
    mask: readMaskValue(one.mask) ?? null,
    frames: readFrames(one.frames),
    by: oneOf(one.by, PROGRESS, PLACE.by),
    still: typeof one.still === 'number' && Number.isFinite(one.still) ? within(one.still, [0, 1], 1) : null
  };
}

function readMedia(value: unknown): Media | null {
  if (typeof value !== 'object' || value === null) return null;
  const one = record(value);
  const url = str(one.url).trim();
  if (url === '') return null;
  return {
    url,
    at: str(one.at, MEDIA.at).trim().slice(0, 40) || MEDIA.at,
    fit: one.fit === 'contain' ? 'contain' : 'cover',
    size: within(one.size, [5, 100], MEDIA.size),
    max: typeof one.max === 'number' && Number.isFinite(one.max) ? within(one.max, [1, 200], 20) : null,
    opacity: within(one.opacity, [0, 1], MEDIA.opacity),
    fade: one.fade !== false,
    side: oneOf(one.side, ['after', 'before', 'behind'] as const, 'after')
  };
}

/** Ein Baustein der Präsentation aus dem, was gespeichert liegt (oder im Dokument steht). */
export function readPieceValue(value: unknown): Piece {
  const one = record(value);
  const places: Record<string, Place> = {};
  for (const [key, raw] of Object.entries(record(one.places))) {
    const place = readPlace(raw);
    if (place !== null && key.trim() !== '' && key.length <= 64) places[key.trim()] = place;
  }
  return {
    places,
    skin: oneOf(one.skin, SKINS, PIECE.skin),
    type: oneOf(one.type, TEXT_TYPES, PIECE.type),
    fill: colorOrNull(one.fill),
    ink: colorOrNull(one.ink),
    accent: colorOrNull(one.accent),
    origin: oneOf(one.origin, ORIGINS, PIECE.origin),
    media: readMedia(one.media),
    align: oneOf(one.align, ALIGNS, PIECE.align),
    valign: oneOf(one.valign, ALIGNS, PIECE.valign),
    arrive: oneOf(one.arrive, ARRIVALS, PIECE.arrive),
    delay: within(one.delay, [0, 0.95], PIECE.delay),
    span: within(one.span, [0.05, 1], PIECE.span),
    ease: oneOf(one.ease, EASES, PIECE.ease),
    hold: one.hold === true,
    layer: Math.round(within(one.layer, [-20, 20], PIECE.layer)),
    go: readGo(one.go),
    motion: readMotions(one.motion),
    between: oneOf(one.between, BETWEENS, PIECE.between)
  };
}

/** 0089 — die Ausgänge eines Knopfes: Szene → Ziel (Kennungen kurz, Ziele kurz). */
function readGo(value: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, target] of Object.entries(record(value))) {
    if (key.trim() === '' || key.length > 64 || typeof target !== 'string') continue;
    out[key.trim()] = target.trim().slice(0, 80);
  }
  return out;
}

export const readPiece = (layout: Layout): Piece => readPieceValue(layout.show);

const roundTo = (value: number, digits = 2): number => {
  const f = 10 ** digits;
  return Math.round(value * f) / f;
};

/** Ein Platz KNAPP: was der Vorgabe entspricht, fehlt. */
export function placeJson(place: Place): Record<string, unknown> {
  const out: Record<string, unknown> = { x: roundTo(place.x), y: roundTo(place.y), w: roundTo(place.w) };
  if (place.h !== null) out.h = roundTo(place.h);
  if (place.max !== null) out.max = roundTo(place.max);
  if (place.rotate !== 0) out.rotate = roundTo(place.rotate);
  if (place.scale !== 1) out.scale = roundTo(place.scale, 3);
  if (place.opacity !== 1) out.opacity = roundTo(place.opacity);
  if (place.z !== 0) out.z = Math.round(place.z);
  if (place.step !== null) out.step = place.step;
  if (place.tall !== null) out.tall = tallJson(place.tall);
  if (place.crop !== null) out.crop = place.crop;
  if (place.mask !== null) out.mask = maskJson(place.mask);
  if (place.frames.length > 0) out.frames = framesJson(place.frames);
  if (place.by !== PLACE.by) out.by = place.by;
  if (place.still !== null) out.still = roundTo(place.still, 3);
  return out;
}

/** Der Baustein, wie er gespeichert wird und im JSON steht — knapp. */
export function pieceJson(piece: Piece): Record<string, unknown> {
  const out: Record<string, unknown> = {
    places: Object.fromEntries(Object.entries(piece.places).map(([key, place]) => [key, placeJson(place)]))
  };
  if (piece.skin !== PIECE.skin) out.skin = piece.skin;
  if (piece.type !== PIECE.type) out.type = piece.type;
  if (piece.fill !== null) out.fill = piece.fill;
  if (piece.ink !== null) out.ink = piece.ink;
  if (piece.accent !== null) out.accent = piece.accent;
  if (piece.origin !== PIECE.origin) out.origin = piece.origin;
  if (piece.media !== null) {
    const m = piece.media;
    out.media = {
      url: m.url,
      ...(m.at !== MEDIA.at ? { at: m.at } : {}),
      ...(m.fit !== MEDIA.fit ? { fit: m.fit } : {}),
      ...(m.size !== MEDIA.size ? { size: m.size } : {}),
      ...(m.max !== null ? { max: m.max } : {}),
      ...(m.opacity !== MEDIA.opacity ? { opacity: m.opacity } : {}),
      ...(m.fade !== MEDIA.fade ? { fade: m.fade } : {}),
      ...(m.side !== MEDIA.side ? { side: m.side } : {})
    };
  }
  if (piece.align !== PIECE.align) out.align = piece.align;
  if (piece.valign !== PIECE.valign) out.valign = piece.valign;
  if (piece.arrive !== PIECE.arrive) out.arrive = piece.arrive;
  if (piece.delay !== PIECE.delay) out.delay = roundTo(piece.delay, 3);
  if (piece.span !== PIECE.span) out.span = roundTo(piece.span, 3);
  if (piece.ease !== PIECE.ease) out.ease = piece.ease;
  if (piece.hold) out.hold = true;
  if (piece.layer !== PIECE.layer) out.layer = piece.layer;
  if (Object.keys(piece.go).length > 0) out.go = piece.go;
  const motion = motionsJson(piece.motion);
  if (motion !== undefined) out.motion = motion;
  if (piece.between !== PIECE.between) out.between = piece.between;
  return out;
}

/** Den Baustein in die Anordnung schreiben — ohne Plätze fällt er aus der Präsentation (und `show` weg). */
export function withPiece(layout: Layout, piece: Piece): Layout {
  if (Object.keys(piece.places).length === 0) {
    const { show: _show, ...rest } = layout as Layout & { show?: unknown };
    return rest;
  }
  return { ...layout, show: pieceJson(piece) };
}

function readWords(value: unknown): Words | null {
  if (typeof value !== 'object' || value === null) return null;
  const one = record(value);
  const list = (Array.isArray(one.list) ? one.list : [])
    .filter((w): w is string => typeof w === 'string')
    .map((w) => w.trim().slice(0, 40))
    .filter((w) => w !== '')
    .slice(0, 60);
  if (list.length === 0) return null;
  return {
    list,
    prefix: str(one.prefix).trim().slice(0, 12),
    count: Math.round(within(one.count, [1, 120], WORDS.count)),
    seed: Math.round(within(one.seed, [0, 1_000_000], WORDS.seed)),
    color: colorOrNull(one.color)
  };
}

function readColors(value: unknown): SlideColors | null {
  const c = record(value);
  const colors: SlideColors = { accent: colorOrNull(c.accent), ink: colorOrNull(c.ink), ground: colorOrNull(c.ground), muted: colorOrNull(c.muted) };
  return COLOR_KEYS.some((k) => colors[k] !== null) ? colors : null;
}

/** Eine Szene aus dem Gespeicherten — ohne Kennung bekommt sie eine aus ihrer Stelle. */
export function readScene(value: unknown, index: number): Scene {
  const one = record(value);
  const key = str(one.key).trim().slice(0, 64) || `scena-${index + 1}`;
  const change = oneOf(one.change, SCENE_CHANGES, SCENE.change);
  const grow = record(one.grow);
  const follow = record(one.follow);
  const depth = record(one.depth);
  return {
    key,
    label: str(one.label).trim().slice(0, 80),
    steps: Math.round(within(one.steps, [1, 50], SCENE.steps)),
    change,
    keep: one.keep === true,
    duration: Math.round(within(one.duration, [0, 5000], change === 'fly' ? 1700 : change === 'travel' ? TRAVEL_MS : SCENE.duration)),
    colors: readColors(one.colors),
    layers: readLayers(one.layers),
    grow: typeof one.grow === 'object' && one.grow !== null
      ? { from: within(grow.from, [0.1, 3], 1), to: within(grow.to, [0.1, 3], 1) }
      : null,
    follow: {
      wide: within(follow.wide, [0, 1], SCENE.follow.wide),
      tall: within(follow.tall, [0, 1], SCENE.follow.tall)
    },
    emphasis: one.emphasis !== false,
    thread: oneOf(one.thread, THREADS, SCENE.thread),
    hint: str(one.hint).trim().slice(0, 60),
    words: readWords(one.words),
    depth: {
      perspective: within(depth.perspective, [200, 4000], DEPTH.perspective),
      travel: within(depth.travel, [0, 8000], DEPTH.travel),
      linger: depth.linger !== false
    },
    next: typeof one.next === 'string' && one.next.trim() !== '' ? one.next.trim().slice(0, 80) : null,
    volume: typeof one.volume === 'number' && Number.isFinite(one.volume) ? within(one.volume, [0, 1], 1) : null,
    ...(() => { const space = readSpace(one.space, mediaUrl); return space === null ? {} : { space }; })(),
    ...(Array.isArray(one.about) && one.about.some((x) => typeof x === 'string' && x.trim() !== '')
      ? { about: one.about.filter((x): x is string => typeof x === 'string' && x.trim() !== '').map((x) => x.trim().slice(0, 160)).slice(0, 12) }
      : {})
  };
}

/** 0089 — die Wege hinaus: jeder mit Kennung und einer Adresse, die ein Verweis sein darf (`textLink`). */
function readLinks(value: unknown): ShowLink[] {
  const seen = new Set<string>();
  const out: ShowLink[] = [];
  for (const raw of Array.isArray(value) ? value.slice(0, 40) : []) {
    const one = record(raw);
    const id = str(one.id).trim().slice(0, 40);
    const href = textLink(str(one.href));
    if (id === '' || seen.has(id) || href === null) continue;
    seen.add(id);
    out.push({ id, label: str(one.label).trim().slice(0, 80), href });
  }
  return out;
}

/** 0089 — wo die Knoten der Karte stehen. */
function readMap(value: unknown): Record<string, { x: number; y: number }> {
  const out: Record<string, { x: number; y: number }> = {};
  for (const [key, raw] of Object.entries(record(value)).slice(0, 200)) {
    const at = record(raw);
    if (key.length > 90 || typeof at.x !== 'number' || typeof at.y !== 'number') continue;
    out[key] = { x: Math.round(within(at.x, [-20000, 20000], 0)), y: Math.round(within(at.y, [-20000, 20000], 0)) };
  }
  return out;
}

/**
 * 2026-10-19 — eine Adresse, unter der ein Bild, ein Film oder ein Klang liegen
 * darf: eine Datei dieser Seite (`page-image:<id>`), eine Adresse im Netz, ein
 * Pfad hier. Alles andere (`javascript:`, `data:`) nicht.
 */
export function mediaUrl(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const t = value.trim();
  if (t === '' || t.length > 500) return null;
  if (/^page-image:[0-9a-f-]{36}$/i.test(t)) return t;
  if (/^https?:\/\/[^\s"'<>]+$/i.test(t)) return t;
  if (/^\/[^\s"'<>]*$/.test(t) && !t.startsWith('//')) return t;
  return null;
}

/** 2026-10-19 — der Klang der Umgebung — ohne gültige Adresse keiner. */
function readSound(value: unknown): Sound | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const one = record(value);
  const url = mediaUrl(one.url);
  if (url === null) return null;
  return { url, label: str(one.label).trim().slice(0, 60), volume: within(one.volume, [0, 1], 0.6) };
}

/** Die Präsentation aus dem, was im Aussehen der Seite unter "show" liegt. */
export function readShow(value: unknown): Show {
  const one = record(value);
  const seen = new Set<string>();
  const scenes: Scene[] = [];
  (Array.isArray(one.scenes) ? one.scenes : []).slice(0, 60).forEach((raw, index) => {
    let scene = readScene(raw, index);
    /* Zwei Szenen mit derselben Kennung wären ein Platz für zwei Orte — die zweite bekommt eine eigene. */
    while (seen.has(scene.key)) scene = { ...scene, key: `${scene.key}-${index + 1}` };
    seen.add(scene.key);
    scenes.push(scene);
  });
  return {
    format: oneOf(one.format, FORMATS, NO_SHOW.format),
    fonts: oneOf(one.fonts, FONT_PAIRS, NO_SHOW.fonts),
    nav: oneOf(one.nav, NAVS, NO_SHOW.nav),
    navigate: oneOf(one.navigate, NAVIGATES, NO_SHOW.navigate),
    scenes,
    links: readLinks(one.links),
    map: readMap(one.map),
    backdrop: readLayers(one.backdrop),
    width: typeof one.width === 'number' && Number.isFinite(one.width) ? Math.min(240, Math.max(20, one.width)) : null,
    sound: readSound(one.sound),
    story: readStory(one.story)
  };
}

/** Eine Szene knapp — was der Vorgabe entspricht, fehlt. */
export function sceneJson(scene: Scene): Record<string, unknown> {
  const out: Record<string, unknown> = { key: scene.key, label: scene.label };
  if (scene.steps !== 1) out.steps = scene.steps;
  if (scene.change !== SCENE.change) out.change = scene.change;
  if (scene.keep) out.keep = true;
  if (scene.duration !== (scene.change === 'fly' ? 1700 : scene.change === 'travel' ? TRAVEL_MS : SCENE.duration)) out.duration = scene.duration;
  if (scene.colors !== null) {
    out.colors = Object.fromEntries(COLOR_KEYS.filter((k) => scene.colors![k] !== null).map((k) => [k, scene.colors![k]]));
  }
  if (scene.layers.length > 0) out.layers = scene.layers;
  if (scene.grow !== null) out.grow = { from: roundTo(scene.grow.from, 3), to: roundTo(scene.grow.to, 3) };
  if (scene.follow.wide !== SCENE.follow.wide || scene.follow.tall !== SCENE.follow.tall) {
    out.follow = { wide: roundTo(scene.follow.wide), tall: roundTo(scene.follow.tall) };
  }
  if (!scene.emphasis) out.emphasis = false;
  if (scene.thread !== SCENE.thread) out.thread = scene.thread;
  if (scene.hint !== '') out.hint = scene.hint;
  if (scene.words !== null) {
    out.words = {
      list: scene.words.list,
      ...(scene.words.prefix !== '' ? { prefix: scene.words.prefix } : {}),
      count: scene.words.count,
      seed: scene.words.seed,
      ...(scene.words.color !== null ? { color: scene.words.color } : {})
    };
  }
  if (scene.depth.perspective !== DEPTH.perspective || scene.depth.travel !== DEPTH.travel || scene.depth.linger !== DEPTH.linger) {
    out.depth = {
      ...(scene.depth.perspective !== DEPTH.perspective ? { perspective: scene.depth.perspective } : {}),
      ...(scene.depth.travel !== DEPTH.travel ? { travel: scene.depth.travel } : {}),
      ...(scene.depth.linger !== DEPTH.linger ? { linger: scene.depth.linger } : {})
    };
  }
  if (scene.next !== null) out.next = scene.next;
  if (scene.volume !== null) out.volume = roundTo(scene.volume, 3);
  if (scene.about !== undefined && scene.about.length > 0) out.about = [...scene.about];
  if (scene.space !== null && scene.space !== undefined) out.space = spaceJson(scene.space);
  return out;
}

export function showJson(show: Show): Record<string, unknown> {
  return {
    format: show.format,
    ...(show.fonts !== NO_SHOW.fonts ? { fonts: show.fonts } : {}),
    ...(show.nav !== NO_SHOW.nav ? { nav: show.nav } : {}),
    ...(show.navigate !== NO_SHOW.navigate ? { navigate: show.navigate } : {}),
    scenes: show.scenes.map(sceneJson),
    ...(show.links.length > 0 ? { links: show.links.map((l) => ({ id: l.id, label: l.label, href: l.href })) } : {}),
    ...(Object.keys(show.map).length > 0 ? { map: show.map } : {}),
    ...(show.backdrop.length > 0 ? { backdrop: layersJson(show.backdrop) } : {}),
    ...(show.width !== null ? { width: show.width } : {}),
    ...(show.sound !== null ? { sound: { url: show.sound.url, ...(show.sound.label !== '' ? { label: show.sound.label } : {}), volume: roundTo(show.sound.volume, 3) } } : {}),
    ...(show.story !== null ? { story: storyJson(show.story) } : {})
  };
}

/** Eine neue Szene — `key` vom Aufrufer (eine frische Kennung). */
export const blankScene = (key: string, label: string): Scene => ({ ...SCENE, key, label });

/* -- Für die Darstellung ---------------------------------------------------------------- */

/**
 * Der Platz, der gerade gilt — auf einem hohen Bild mit seinen eigenen Werten
 * (2026-10-19: auch Ausschnitt und Maske, und jede Klatka mit ihren eigenen).
 */
export function placeFor(place: Place, tall: boolean): Place {
  if (!tall) return place;
  const frames = place.frames.some((f) => f.tall !== null)
    ? place.frames.map((f) => (f.tall === null ? f : { ...f, ...f.tall, tall: null }))
    : place.frames;
  const t = place.tall;
  if (t === null) return frames === place.frames ? place : { ...place, frames };
  return {
    ...place,
    x: t.x ?? place.x,
    y: t.y ?? place.y,
    w: t.w ?? place.w,
    h: t.h === undefined ? place.h : t.h,
    max: t.max === undefined ? place.max : t.max,
    scale: t.scale ?? place.scale,
    rotate: t.rotate ?? place.rotate,
    crop: t.crop === undefined ? place.crop : t.crop,
    mask: t.mask === undefined ? place.mask : t.mask,
    frames
  };
}

/**
 * 2026-10-17 — HOCHKANT BLEIBT EIN TEXT AUF DER BÜHNE: auf dem Telefon ragten
 * Blasen über den Rand (ihr Platz war für das breite Bild gesetzt, oder das
 * Ausweichen schob sie hinaus). Die Stelle `x` rückt waagrecht nach innen,
 * Breite und Höhe bleiben; ist er breiter als die Bühne, steht er mittig.
 * `stageW` in px, `rem` die Grösse eines rem in px.
 */
export function insideX(place: Place, origin: Origin, stageW: number, x = place.x, rem = 16, margin = 4): number {
  if (stageW <= 0) return x;
  const w = (place.max === null ? place.w : Math.min(place.w, (place.max * rem * 100) / stageW)) * place.scale;
  const pin = ORIGIN_AT[origin].x;
  const left = w >= 100 - 2 * margin ? (100 - w) / 2 : Math.min(Math.max(x - pin * w, margin), 100 - margin - w);
  return left + pin * w;
}

export function keepInside(place: Place, origin: Origin, stageW: number): Place {
  const x = insideX(place, origin, stageW);
  return Math.abs(x - place.x) < 0.01 ? place : { ...place, x };
}

/**
 * WANDERT ER? Plätze auf mehr als einer Szene — oder er bleibt vor dem ersten
 * und nach dem letzten stehen. Dann steht er über den Szenen statt in einer.
 */
export const travels = (piece: Piece): boolean => piece.hold || Object.keys(piece.places).length > 1;

/** Wie viele Schritte eine Szene mindestens braucht, damit jeder Baustein seinen bekommt. */
export function stepsNeeded(sceneKey: string, pieces: readonly Piece[]): number {
  let most = 0;
  for (const piece of pieces) {
    const step = piece.places[sceneKey]?.step;
    if (step !== null && step !== undefined) most = Math.max(most, step + 1);
  }
  return Math.max(1, most);
}

/**
 * EINE FARBE AUFLÖSEN: `hell|dunkel` nach dem Gerät, die vier Namen des Themas
 * als Variable der Bühne (sie gehen zwischen den Szenen mit), alles andere,
 * wie es dasteht.
 */
export function resolveColor(value: string | null, dark: boolean): string | null {
  if (value === null) return null;
  const pair = value.split('|').map((one) => one.trim());
  const chosen = pair.length === 2 ? (dark ? pair[1] : pair[0]) : value.trim();
  if (chosen === 'accent' || chosen === 'ink' || chosen === 'ground' || chosen === 'muted') return `var(--pz-${chosen})`;
  if (chosen === 'paper') return 'var(--pz-paper)';
  return chosen === '' ? null : chosen;
}

/**
 * Was ein Verweis in einem Text sein darf: eine Adresse im Netz, eine Seite
 * hier (`#/…`), eine Szene (`#name`), eine E-Mail, ein Telefon. Alles andere
 * (`javascript:` und dergleichen) bleibt Text.
 */
export function textLink(href: string): string | null {
  /* 2026-10-22 — dieselbe Regel wie in jedem Text (`safeHref` im einen Leser): ins Netz, hier, Szene, E-Mail, Telefon. */
  return safeHref(href);
}
