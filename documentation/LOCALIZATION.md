# Localization

REcreatio speaks three languages: **English (the default)**, **German** and **Polish**. Every text the app shows
lives in one folder, [frontend/src/locales/](../frontend/src/locales/); translating the app means translating the
files of that folder. Nothing a person reads is written in the code.

These rules hold for every part of the app, old and new. `npm run app:i18n` (part of `npm run app:check`) enforces
them.

## Where the texts are

```
frontend/src/locales/
  en/  <file>.json     English — the original; every key exists here first
  de/  <file>.json     German  — same files, same keys
  pl/  <file>.json     Polish  — same files, same keys
  index.ts             loader: a build fetches the words in parts (below)
  bundle-<lang>.ts     collects the JSON files of one language
```

## How a build loads them

A build does not load a language as one bundle (dev, the Node checks and esbuild bundles still do). `vite.words.ts`
groups the files by the chunks that name them (`scripts/lib/words-scan.mjs`), writes `assets/words-<lang>-<hash>.json`,
and every `import()` fetches the words of the chunk before that chunk is evaluated. Small groups are joined; what one first
picture brings (the program, a public page) counts as one user, so no foreign words come with it. `t()` stays synchronous. So:

- a key in code **starts in the source** with its file: `t(\`chat.${x}\`)`, or through a `const` of the same file that
  is the file name. A file name that only arrives from elsewhere is not seen (`npm run app:i18n` fails on it);
- `node scripts/app-weight-check.mjs` builds, loads three start views and fails on a key
  asked for without its words and when the start grows past its limits (a limit is only ever lowered);
- a CSS file imported by a component comes with that component's chunk: a class used elsewhere needs its own import.

**Which language can hold up a part** (2027-01-02): only the one on the screen. The words of every other language somebody
asked for (the AI copies and the previews ask for all three) come beside it, four files at a time, and a fault there stops
nothing. A language that stands on the screen beside the app's own (`LangScope`) gets 2.5 s; after that the text shows in
the app's language and is drawn again when the words are here. A refusal for a moment (429, 502, 503, 504, no network) is
tried again with growing pauses, or after the time the server names (`Retry-After`): `fetchPatiently` in
`core/missingPart.ts`. Words that are gone after a release (404) are a **missing part** like a missing chunk: the new version
is offered. The page never loads itself anew while an import runs or files are chosen (`core/useKeepPage.ts`).
Check: `node scripts/app-words-check.mjs`.

**The release before** stays online for a while: `scripts/docs-keep.mjs` (called by `docs-case.mjs`) puts the files of the
releases of the last 3 days, at most 150 MB, back into `docs/assets`, so an open page still finds its parts. They come from
git, unchanged, so the repository does not grow. `docs/assets/former.json` says since when each is only kept.

## Rules of the files

- **One file per part of the app** (a domain folder of `src/app/`, or a big sub-part of it): `calendarApp.json`,
  `chat.json`, `cogitaLearn.json` … File names are camelCase words. The file name is the first part of every key:
  `t('calendarApp.dayHead.today')` reads `dayHead.today` from `<lang>/calendarApp.json`.
- `common.json` holds the words every part needs (Save, Cancel, Delete, Loading…, Today …). Use them before adding
  your own; don't put part-specific text into it.
- `i18n.json` holds the language settings themselves.
- Inside a file, group keys by screen or component (`"dayHead": { "today": … }`). Keys are short English camelCase
  names of what the text *is*, not the text itself (`saveFailed`, not `couldNotSaveTheEntry`).

### Values

| Kind | JSON | Call |
|---|---|---|
| Plain text | `"title": "Calendar"` | `t('calendar.title')` |
| With values | `"hello": "Hello, {name}"` | `t('calendar.hello', { name })` |
| Plural | `"cards": { "one": "{count} card", "other": "{count} cards" }` | `t('cogita.cards', { count: n })` |
| Marked parts | `"note": "Press <b>Save</b> to keep it"` | `rich(t('x.note'), { b: (s) => <strong>{s}</strong> })` |

- **Plurals** use the forms of `Intl.PluralRules`: `en` and `de` need `one` + `other`; `pl` needs `one`, `few`,
  `many` and `other` (`other` is the fraction form: „1,5 dnia"). The count goes in as `count`.
- Placeholders `{name}` and tags `<b>…</b>` must be the same in all three languages (the check compares them).
- Whole sentences, never glued fragments: `"{count} left"` — not `t('left')` after a number. Word order differs
  between the languages.
- Texts in Polish keep the platform's Polish names where they are names (Cogita, Scriptorium); in English and
  German, translate descriptive names (Kalendarz → Calendar / Kalender).

## In the code

```tsx
import { useT, t, tIn, rich, fmtDate } from '../core/i18n';

function DayHead({ day }: { day: Date }) {
  const t = useT();                       // follows the nearest language scope
  return <h2>{t('calendar.dayHead.title', { date: fmtDate(day, { weekday: 'long', day: 'numeric' }, t.lang) })}</h2>;
}

export const saveError = () => t('calendar.saveFailed');   // outside components: language of the app
```

- **In components: `const t = useT()`** — it follows a page's, a part's or a section's own language. Name it `t`
  (the check finds keys by `t('…')`).
- **Outside components: `t(key)`** (the language spoken right now: that of the open part or page, otherwise the app's) or **`tIn(lang, key)`** (a given language). Helpers that
  build text for a scoped part take a `t: T` or `lang: Lang` parameter.
- **Never call `t()` at module top level** (`const LABELS = { a: t('x.a') }`): it would run once, before a scope
  or a changed language. Keep keys in constants and translate when drawing: `const LABELS = { a: 'x.a' }` …
  `t(LABELS.a)`, or make it a function. A table that other modules import and read as text keeps its shape with
  `texts()`: `export const VIEWS = texts({ calendar: 'workspace.view.calendar' })` — each property is translated
  when it is read.
- **Don't change exported signatures** just to pass a language through; a helper that returns text uses `t()`
  inside, or takes an optional `lang` / `t` as its last parameter.
- **Keys from data** (`t(\`calendar.kind.${kind}\`)`) are fine; the check then requires the group `calendar.kind`
  to exist. Use `tOr(key, fallback)` when the value may be unknown.
- **Dates and numbers**: `fmtDate(d, opts, t.lang)`, `fmtNumber(n, opts, t.lang)`, or `toLocaleString(t.locale)`.
  Never a hard-coded `'pl-PL'`. Weekday and month names come from `Intl`, not from lists in the code.
- **Error messages shown to people** (`WorkspaceError`, `toast`, `setFailed`) are texts like any other.
- **Not translated** (stays in the code): JSON field names and enum values of formats, address words in routes
  (`#/workspace/account/jezyk`), CSS classes, ids, data content written by people, and language-specific logic
  (Polish plural rules, PESEL, address norms). Mark a line that looks like text but is data with
  `// i18n-ignore`; a whole data file with `/* i18n-ignore-file */` at the top.
- **Content belongs to its author.** A page, a knowledge base, a form, a calendar entry is written in whatever
  language its author writes; the app does not translate it. Only the app's own words around it change.

## Choosing the language

Three levels, the most specific wins:

1. **The app** — chosen on *Account → Language* (`#/workspace/account/jezyk`); without a choice, the
   browser's language when it is one of the three, otherwise English. Stored as `recreatio.lang`; changing it
   reloads the page. A choice of the device: the account only fills it in where nobody has chosen yet.
2. **A part of the app** — on the same page, each section (Calendar, Learning, Library …, `SECTIONS` in
   `core/i18n.tsx`) may have its own language (`recreatio.lang.sections`). The workspace wraps every view in
   `<LangScope section=…>`, title and tabs included; a new view gets an entry in `SECTION_OF` (`workspace/Workspace.tsx`), a new section
   an id in `SECTIONS` and a name in `i18n.section.*`.
3. **A page and a module of a page** — the page's author sets `"lang"` on the page and, if needed, on single
   modules (page editor: under the page kind and in each module's settings; page JSON: `"lang"` on the page and
   on modules, `null` removes it). Stored without a migration: the page's in its look (`look.lang` in
   `page_theme`, next to `look.style`), a module's in its layout (`layout.lang`, `pages/layout.ts`). Rendering
   goes through `InLang` (`pages/pageLang.tsx`). Visitors see that language whatever their own is. The editor saves
   the language at once, alone; whatever else is unsaved stays unsaved and is not lost by saving something else. A
   knowledge base speaks its `language` setting on the learning screens — unless the person chose a language for
   Learning (or Knowledge) themselves: that goes first (`baseLang`, `cogita/lang.ts`). The content keeps the language
   of the base (`contentLangOf`: words in drawings, checks of texts, the export).

**What is spoken right now** (2026-12-26). `<LangScope section>` and a page with its own language (`main`) also set the
language of the bare `t()`, `appLang()`, `fmtDate` and `fmtNumber`, so a part is whole in its language, including texts
from helpers. There is one such scope at a time. The frame (menu, search, breadcrumbs) uses `useT()` and stays with the
app; `<LangHere>` gives questions and messages the language of what caused them.

**The choices belong to the account** (2026-12-26, `core/langSync.ts`). Each part's choice is remembered on the device and,
sealed, in the account (`core/prefs.ts`, `lang.<part>` = `de@<time>`); the newest wins. Another browser, the phone or an
emptied storage takes them over after sign-in. Check: `node scripts/app-language-check.mjs`.

Any subtree can get its own language with `<LangScope lang={…}>`; the language is loaded on demand and the
subtree gets `lang="…"` for screen readers and hyphenation. `<LangScope bare>` sets only the language, without
the extra element — for places where CSS rules with `>` hang on the children (page modules).

**Data that stays stable across languages.** When the app writes words into a person's data (a requirement's
options in a form, a starter's names in a knowledge base), the text is written once, in the language of that
moment, and code that recognises it later must accept it in all three languages (`inAnyLang` in
`forms/needs.ts`, `readBool` in `cogita/schema.ts`) — never only in the current one.

## Adding a new part

1. Create `en/<part>.json`, `de/<part>.json`, `pl/<part>.json` with the same keys. English first; German and
   Polish complete — the check fails on a missing key in any language.
2. Write every visible text through `t(…)`: headings, buttons, labels, placeholders, `title`/`aria-label`,
   empty states, confirmations, toasts, error messages, units, export/print sheets, notifications.
3. Run `npm run app:i18n`. It fails when a key is missing, a placeholder differs, a plural lacks a form, a key
   named in code does not exist — or when a file has more hard-coded text than before.
4. A new file must have **no** hard-coded text. Old files have a per-file allowance in
   `scripts/i18n-baseline.json`; it may only go down. After removing text from a file, lower it with
   `node scripts/app-i18n-check.mjs --update`. See what is left in a file with
   `node scripts/app-i18n-check.mjs --list <part of the path>`.

## Scripts and checks in Node

Check scripts and generators bundle app modules with esbuild; the dictionaries live on `globalThis`, so call
`await useLocale('pl')` from `scripts/i18n-node.mjs` before importing a bundle (every script that bundles app code
already does — checks compare Polish texts). The preview (`preview.html`) takes `?lang=en|de|pl`.

## Translating

Translators edit only `frontend/src/locales/<lang>/*.json`. Keep the keys, the `{placeholders}` and the
`<tags>`; translate the rest. Adding a fourth language: a folder `xx/` with all files, `bundle-xx.ts`, an entry in
`locales/index.ts`, and `'xx'` in `Lang`, `LANGS`, `LANG_NAME`, `localeOf` (`core/i18n.tsx`) and `FORMS`
(`scripts/app-i18n-check.mjs`).
