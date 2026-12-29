# Reading: JSON formats, import review, questions, slides, media

Read on 2026-12-29 from commit `3e0b9c9e5`. Nothing was run. `F/` = `frontend/src/app/`, `B/` = `backend/Api/`.
Order: `../ORBIS-ORDER.md` §4.1, §4.2, §7.

## 0. Things that differ from what the order assumes

- There are **17** question forms, not thirteen (`F/cogita/questionTypes.ts:58`).
- The limit of a collection is **200,000** living entries (`B/Library/Library.Room.cs:24`, `Cogita:LibraryMaxEntries`), not 50,000 (order §4.1). The argument against one entry per slide/question still holds.
- "One import page for all parts" does not exist. `F/cogita/importPage/ImportPage.tsx` serves knowledge bases only (`useCtx()`). Other parts use `F/ui/JsonPanel.tsx`.
- No format carries "the state the document is based on" (order §7). No generic undo of an import.

## 1. How a format is registered

One description source, one planner, two generated service files.

| What | Where |
| --- | --- |
| Description tree `JsonNode {key,title,text(),inside(),samples()}`; `describe()`, `samplesOf()`, `keyLines()`, `pretty()` | `F/core/jsonTree.ts` |
| Reader helpers (`isObject`, `str`, `trimmed`, `lazy`, `freeKey`) | `F/core/jsonKit.ts` |
| Tolerant parse of AI JSON (fences, single backslashes) | `F/core/jsonText.ts:22` `readJsonText` |
| Planner: pure `planX(doc, current) -> plan \| {error}` | per part; example `F/library/liturgy/liturgyJson.ts:198`, node at `:677` |
| Import box in the app | `F/ui/JsonPanel.tsx` (`description`/`format`, `preview`, `onImport`); example `F/library/liturgy/LiturgyJsonPanel.tsx` |
| MCP list/text | `frontend/scripts/import-formats.mjs`: export line in the esbuild entry (~l.54), field in `appTexts()` result, row `{id,group,title,what,where,text}` in `formats()` (~l.284) |
| Check adapter | `F/importCheck/registry.ts:47` `CHECKERS[id]`, adapter in `importCheck/parts.ts`; example ids in `ALIAS` `:106` |
| Service | `B/Library/ImportFormats.cs` (reads embedded JSON), tools `list_import_formats`/`get_import_format` `B/Library/AiMcp.cs:1036-1060`, also `AiAccess.Read.cs:886` |
| check_import | `B/Library/AiMcp.ImportCheck.cs:125` → `ImportCheck.cs` → `F/importCheck/server.ts` `recreatioImportCheck` (bundled) |

Generation:
- `node scripts/import-formats.mjs` writes `B/Library/ImportFormats.json` and `F/scriptorium/sermons/guides.json`. Texts are rendered in **Polish only** (`useLocale('pl')`). Split at headings into parts of ≤ 24,000 chars (`partsOf`); guides come from `templates/**/*.md`.
- `node scripts/import-check-bundle.mjs` writes `B/Library/ImportCheck.js` + `ImportCheck.locales.json`. `dotnet build` also runs it (`B/Api.csproj` target `ImportCheckBundle`; failure keeps the old file, silently).
- All three JSON/JS files are committed and embedded in the DLL: **MCP sees a new format only after a service deploy** (order "Working on main": website may be deployed alone).

Guards (`npm run app:check` runs every `scripts/app-*-check.mjs`):
- `app-json-check.mjs:773` ImportFormats.json equals what the app generates.
- `app-import-registry-check.mjs`: every listed id (except `guide-`,`example-`,`scheme-`,`kit-`) has an adapter; broken JSON = exactly one error; a good sample passes; bundle is current and runs in a bare VM.
- `app-i18n-check.mjs`: same keys in en/de/pl, no hard-coded text.

### Adding a new format (steps)
1. Planner module without DOM/network at import time; its `JsonNode` description and sample; texts in `frontend/src/locales/{en,de,pl}/<ns>.json`.
2. `import-formats.mjs`: export, `appTexts()` field, list row.
3. `importCheck/parts.ts` adapter returning `RawCheck`; line in `CHECKERS`.
4. Good sample in `app-import-registry-check.mjs`; own `scripts/app-<x>-check.mjs` (picked up automatically).
5. If the check needs stored state: the service must hand it in. Today only knowledge bases (AI snapshot, `AiMcp.ImportCheck.cs:118` `IsKnowledgeFormat`, `:182-205`), source texts and lab texts do.
6. Hand-edit the format lists written into C# descriptions (`AiMcp.cs:1037,1051`, `AiMcp.ImportCheck.cs:126`).
7. Run both generators, then `app:i18n`, the checks, `app:check`.

Small existing formats: `F/library/liturgy/liturgyJson.ts` (all five pieces: best template). `F/cantorium/store/studioJson.ts` (`recreatio.cantorium.session`: JSON + ZIP, ids → local names `@track-2`, one write, uploaded files removed on failure) is **not** registered in MCP/check.

## 2. Contracts of check and review

### Check result (format-independent, reusable)
`RawCheck {changes?, removals?, errors?, warnings?, advice?, note?, size?}` (`F/importCheck/check.ts:19`) → `finishCheck` `:60` → `{format, ok, changes[], removals[], messages[{level:'error'|'warning'|'advice',text}], groups[], note}`. All strings are finished sentences; there is **no structured place/reason/fix**. Grouping masks quoted names, `@names`, ids, `[n]` (`F/core/messageGroups.ts:35`). Adapters never throw meaningfully: a throw becomes one error. `checkImport(format, doc, ctx)` `registry.ts:129`; the format is the caller's id, **not detected from the document** (order §7 wants detection: new dispatcher on `doc.format`).

### JsonPanel (light, any storage)
`preview(doc) -> {lines[], warnings[], groups?[{key,title,lines}]} | {error}`; `onImport(doc, stage(what,done,total)) -> {lines, warnings}`. No per-change choice.

### Knowledge review (heavy, bound to CogitaLibrary)
- `planImport(lib, doc, {ids})` `F/cogita/json.ts:728` → `ImportPlan {kinds[], entities[{id,kinds,data,isNew,marks}], docs[{id,kind,data,isNew}], lines, warnings, removals?}` (`:488`). Accepts `recreatio.cogita.{course,schema,entities,flow}` only.
- `changesOf` `F/cogita/importReview.ts:238` → `ImportChange {id:'e:<id>[:field]'|'d:…'|'k:…'|'x:…', target:'entity'|'doc'|'kind', isNew, title, field?, beforeText, afterText, after?, edit, remove?, fills?, lost?, turns?, tied?}` (`:44`).
- Weights `plain|look` (`importPage/importSteps.ts:27`): new/plain pre-accepted; deletion, changed right answer, prerequisites, shortened list wait for the owner (`defaultDecisions` `:373`).
- `importSession(lib, doc)` `:533` plans once per document and revision, **same new ids** (`importIds`), so preview, choices and save agree. `decidedPlan` `:416` → `{plan, invalid, blocked, kept}`.
- Lasting names: `_ref` mark on entries; second import = no change; unnamed fields stay; delete only by `{"ref":…,"remove":true}`.
- Save: `applyImport(lib, plan, stage)` `json.ts:2143` — blocks on `importProblems` `:1876`, then one `lib.saveBatch` (staged, one DB transaction; several libraries: `saveTogether`). A lost answer is `verdict:'unsure'`: never claim "nothing saved". Max **20,000 items per save** (`Library.Batch.cs:44`).
- Undo: none here. Exists only for collection sets (`F/library/collectionSetUndo.ts`: record written before and after, per id `created/before/after`) — the pattern to copy for Orbis/transfer.

**Reuse by another storage:** `ImportChange.target` is the closed union kind/entity/doc, `changesOf`/`decidedPlan`/`ImportReviewPanel`/`ImportPage` read `CogitaLibrary`, `KindDef`, `FieldDef`, `DOC_KINDS`, world findings. A format with region/tower packages cannot use them without pretending to be a base. Reusable as is: `check.ts`, `messageGroups`, `jsonText`, `jsonTree`, `JsonPanel`, `ui/MessageList`, `ui/WorkButton`; as a design: change ids, plain/look weighting, stable ids across preview and save.

## 3. Questions

A question is `Entity {id, kinds:['question'], data}`; `data.form` chooses (missing → `text`).

```json
{"form":"text","prompt":"…?","answers":["izotopy","izotop"]}
{"form":"number","prompt":"…?","answers":["8"],"unit":"N·m","tolerance":0.5,"relative":false}
{"form":"date","prompt":"…?","answers":["1897"],"precision":"year","tolerance":0}
{"form":"gap","prompt":"Węgiel to 1s² 2s² [[2p²]].","answers":["2p²","2p2"],"choices":[["2p²","2p⁴"]]}
{"form":"one","prompt":"…?","options":["A","B"],"correct":[1],"tags":["wrong-a",""],"feedback":["why A is wrong",""]}
{"form":"many","prompt":"…?","options":["A","B","C"],"correct":[0,2],"tags":["","too-literal",""]}
{"form":"truefalse","prompt":"Atom jest niepodzielny.","value":false}
{"form":"match","prompt":"…","left":["proton","neutron"],"right":["+1","0"],"leftLabel":"…","show":4}
{"form":"order","prompt":"…","items":["1s","2s","2p"]}
{"form":"build","prompt":"…","items":["a","+","b"],"extra":["−"],"alternatives":[["b","+","a"]],"join":" "}
{"form":"lines","prompt":"…","passage":{"work":"@iliada","locator":"1, 1-20"},"lines":"3-5, 9"}
{"form":"label","prompt":"…","passage":{…},"roles":["Achilles","Hektor"],"labels":["3-4: Achilles"]}
{"form":"span","prompt":"…","passage":{…},"spans":"12-15; 30-31"}
{"form":"flash","prompt":"…","back":["…"]}
{"form":"point","prompt":"…","place":{"lat":53.49,"lon":20.1},"radius":20000}
{"form":"code","task":"…","starter":"def transform(x): …","tests":[{"input":1,"output":2}],"createInput":"def create_input(seed): …","reference":"def reference(x): …","cases":5}
{"form":"interactive","drawing":{…},"goal":"…","solution":"v0 = 12"}
```
Shared keys: `QUESTION_SHARED` (`questionTypes.ts:~75`): form, prompt, hints, explanation, explain, about, needs, covers, params, let, require, share, fact, core, use, time; also `difficulty`, `group`, `map`, `drawing`, `calculator`.

### Pure functions (no React; run in Node and Jint)
| Need | Function |
| --- | --- |
| Faults of a question (sentences) | `questionProblems(data)` `questionTypes.ts:200` |
| Clean option lists (empty ones drop, indices move) | `choicesOf(data)` `:110`, `pairsOf`, `tidyQuestion` |
| Question → askable card (`null` if not askable) | `questionCard(entity, seed, world?)` `F/cogita/cards.ts:518`. `seed` shuffles options. `world` only for `params` that draw entries, graphics, kits |
| Grade | `checkCard(card, given, rule?)` `cards.ts:117` → `Outcome {correct, correctness 0..1, answered, marks?, expected?, near?}`; per form in `F/cogita/check.ts` (`withHints` `:769`) |
| Which wrong answer | `answerSignals(card, data, given, outcome)` `F/cogita/adaptive.ts:231` → `{tags[], picks[]}` |
| Per part (pairs, sentences, gaps) | `answerFacts` `cards.ts:832` |

`given` (comment above `checkCard`): text/number/date/gap string (several gaps: string[]); one = shown index; many = indices, `[-1]` = "none of these"; truefalse boolean; order/build string[]; match `[left,right][]`; flash `'knew'|'partly'|'not'`; code `{passed,total}`; point `{lat,lon}`|`{x,y}`.

**Known-mistake tables:** only `one`/`many` report the chosen option (`picks`, indices into the filled `options` in authored order — match by text, so **two equal option texts are ambiguous**). Tags exist for one/many (per option), match (per pair), gap/order/build (per position), lines/label/span (per range). **text, number, date, truefalse, flash, point, code, interactive give no identification of a wrong answer** — Orbis must add its own matcher (or treat them as "unknown mistake"). `checkCard` knows no groups: per-group losses are new code. Note `checkMany`/`checkOrder` give partial credit; §4.2 defines loss per mistake instead.

### Components outside a knowledge base
```ts
CardFace({card, onAnswered(outcome, given, ms), lib?, lang?, rule?, onNext?, nextLabel?, head?, foot?,
          autoFocus?, stats?, onSkip?, skipExtra?, arranged?})            // F/cogita/CardFace.tsx:754
AnswerInput({card, onSubmit(given), reveal?:{outcome,given}, disabled?, onNext?, nextLabel?, lang?,
             chosen?, autoFocus?, calc?, onGraded?, hints?, arranged?})   // :264  (does not grade)
Verdict({card, outcome, given, lib?, showGiven?, marked?, extra?})        // :667
```
**Usable without a store: yes.** `lib` is optional and `CogitaContext` is read null-safe; used already by `ReviewStep.tsx`, `early/EarlyQuestion.tsx`. No provider needed; texts via global i18n. Without `lib`: links in text stay hidden, no `explain`/`about` entries under the verdict, no feedback button, no base calculator settings, language from the app (pass `lang`). `explanation`, `feedback`, hints, pictures, map still show.

Obstacles:
- `lines`/`label`/`span`: passage is loaded through `ctx.lib.markupLook` (`reading/PassageLines.tsx:22`); without context → "missing". Needs a `CogitaContext` or a changed loader.
- `interactive`/lab bench: `LabQuestionBench.tsx:134` works with `lib=null` but keeps work in a device bench store keyed by account/seat; world scenes need kits put into the drawing beforehand (`questionWithKits`).
- `code` loads Pyodide; `point`/`map` MapLibre (lazy).
- `CardFace` applies hint cost and grades itself; accounting runs after paint (`afterPaint`), flushed by "Next".
- Import weight: `CardFace` pulls `ui.tsx` (imports `cogita.css`, store). Fine inside the app bundle.

## 4. Slides

No "slide from JSON" component exists. A slide today = a flow step `show` whose config names an entry (`of`/`explain`) plus `drawing`, `drawingAt`, `media`, `audio`…; rendering `FlowPlayer.tsx:1189-1213` (`showBody`), text `:2070` (`EntityView`), `SlideView.tsx:28` (`SlideBody({lib,entity})`, needs store). Do not reuse `FlowPlayer`/`flow.ts`.

The pieces work from plain JSON:
```tsx
<WithSlideDrawing text={drawingJson | null} identity="t12:s3" broken="…" at="below"|"above">   // F/cogita/SlideDrawing.tsx:172
  <Markup text={slide.text} />                                                                 // F/cogita/ui.tsx:335
</WithSlideDrawing>
```
- `Markup({text, lib?, onEntity?})`: no context needed (references hidden). Parser `parseMarkup` `F/library/libraryMarkup.ts:409` (pure), renderer `Blocks({blocks, look, notes, prefix})` `F/library/markupView.tsx:498` with `countNotes`/`NoteList`; all its contexts have defaults. `look` = `{get(id), byKey(key)}` — an Orbis lookup can make `![@quote]` and `[[word|@id]]` resolve.
- Syntax: headings, paragraphs, lists, quotes (`> — author`), `$tex$`, footnotes, tables, fences `chart|plot|diagram|tree|timeline|map|board` (`F/library/visual.ts`), other fences = code. **No image syntax.**
- Drawing: JSON of `F/pages/motion/drawing.ts` (`SHAPE_TYPES` `:42`), parsed by `drawingOfText` (`cogita/interactive.ts`), drawn by `LiveDrawing` (lazy). `SlidePair` has full-screen via the global stage; its height fit looks for `.cg-flow-step .cg-flow-controls` and tolerates absence. CSS `slideDrawing.css` imported by it; `slides.css` by the caller.
- Shared graphic with per-slide changes and gliding: `slideGraphicOf(value, lookup, own, put)` + `morphGraphic` (`F/cogita/slideGraphics.ts:75,167`), pure, `lookup` is injectable.

## 5. Media

- `MediaRef {file, type:'image'|'audio'|'video'|'document', name?, mime?, library?, sha256?, seconds?, bytes?}` (`F/cogita/schema.ts:306`). Sealed with the area key, AAD bound to the file id only (`F/cogita/files.ts:27`).
- Show: `MediaView({media})` (`ui.tsx:365`) **requires `CogitaContext`** (`lib.fileOwner/areaOf/areaId`, `keyOf`, `keyIn`, `seat`). Without it: `fileUrl(libraryId, ref, keyOf, seat)` (`files.ts:161`, returns object URL) + own `<img>`. `MediaImage` (`cogita/media/MediaImage.tsx:71`) also reads the context.
- Upload: `uploadFile(libraryId, {epoch,key}, file)` `files.ts:67` (standalone, ≤ 50 MiB, `Library.Cogita.cs:35`); `uploadMedia(lib, file)` `media/mediaStore.ts:179` for pieced/long.
- In JSON a file is named by path: `media[] {ref, package:"media/x.png", …}`, never by `file` id; ZIP or files chosen beside; `uploadPackageMedia` (`media/mediaPackage.ts:135`, takes `lib`) turns them into `file`. Optional: JSON alone imports, files attach on a later import.
- **Inside a drawing** an `image` element accepts only `https://`, a root path, or `page-image:<uuid>` (`drawing.ts:152` `safeUrl`, `DrawingView.tsx:314`). A sealed library file cannot be referenced there; a picture on a slide is a separate field beside the text.

## 6. Traps

- **Guides are templates:** `<!--scene:kit/name-->`, `<!--scene-question:kit/n-->` and `<!--board-templates-->` etc. in `templates/**/*.md` are expanded at generation (`import-formats.mjs` `expandScenes`, `cogita/boards/guideParts.ts`). A wrong name throws. The app copy lives in generated `guides.json`.
- **Jint** (`B/Library/ImportCheck.cs`): doc ≤ 32 MiB; 180 s; 2 at once, 4 waiting else `busy`; recursion 4000 (own 64 MB stack); refuses to start near the memory ceiling; measured ~<1 s and ~30 MB per 1,000 entries of stored base (48,000: 35 s, 1.4 GB). Server request limit ~30 MB (IIS): long documents go in `part`s or `start_upload`.
- **No browser in the bundle** (`import-check-bundle.mjs` SHIMS): no DOM, `fetch`, `crypto.subtle`; `setTimeout` is a microtask; ids/random are `Math.random`; `Intl` partial (own plural rules); MapLibre/three stubbed. A planner that hashes with WebCrypto or reads `window` at import breaks check_import (and `import-formats`, which runs in Node).
- Locale files enter the bundle only if the code contains a literal `"<ns>.`, `'<ns>.` or `` `<ns>.``; a namespace built from a variable is lost.
- Descriptions are getters/functions over `t()` (`get title()`, `text: () => …`): evaluate late, never at module load. MCP gets Polish; check messages follow `language` (pl default, en, de).
- Comparing for "nothing changes": stored form drops empty strings, `[]`, `null` and trailing space (`importReview.ts` `stored`), except where empty is a statement (`correct: []` = none is right). An Orbis diff needs the same normalisation.
- Sizes: sealed entry ≤ **4 MiB** (`Library.cs:32`); batch request ≤ 64 MiB (`Library.Batch.cs:36`), 20,000 items per save; AI snapshot ≤ 32 MiB (`AiAccess.cs:42`). A package of ~100 towers × ~40 slides/questions must be measured against 4 MiB before choosing it as one entry.
- `questionCard` returns `null` silently for an unaskable question: an importer must run `questionProblems` **and** `questionCard`.
- Card `fingerprint` (`cards.ts:56` `expectedOf`) is how history resets when an answer changes; `params` questions use the authored data, not the drawn values.
- Option order is seeded: store the authored index or text with an answer, not the shown index.
- Check for `match` with `show` < pairs: one card per pair when learning (`questionCards` `cards.ts:901`); `questionCard` draws a random subset.

## Not determined
- Whether all `.cg*` styles of `CardFace` work without a surrounding `.cg`/page container (not rendered).
- Real size in bytes of a sealed tower package; behaviour of `InteractiveAnswer` for simple (non-bench) drawings outside a base (read only partly).
