# How pages are made today — a review

Stage 4 of `RECREATIO-ORDER.md`, "first the review". Read from the code at commit `81e342fc0`, 2026-12-29.

**Method and limits.** Everything here was read, nothing was started, built, tested or looked at in a browser. Steps are counted from the
code of the editor, not clicked. How many real pages use a kind **cannot be known without the production database**; the column "Used in the
repository" counts only code, templates, seeds and tests. The order says that of the seven pages visible to the owner's assistant six carry
exactly one module; that is the only hint about real use.

Paths: `F/` = `frontend/src/app/`, `B/` = `backend/Api/`. In the table a bare file name lies in `F/pages/parts/`.

**In one paragraph.** An author must choose among 58 offered kinds (61 minus 3 retired), drag each one onto a grid, set it up, and check three
arrangements. The grid shows names, never the page. There is no draft, no history and no undo after saving. Yet the storage below it is sound and more
general than the editor: the service has no list of kinds, keeps unknown keys, and hangs rights, reports, sign-up and lists on the single
part. So the way of making pages can be replaced completely, while the way of storing them can stay.

---

## 1. Every kind

Source: **T** typed into the module · **L** live. Who sees it: **P** public · **S** only with a personal link (seat) · **A** signed in, or by the right in a group.
"P" always means: whoever sees the page. A live source still checks its own rights, and any part can be limited to one group (`audienceAreaId`).
"Used": *code* = the application itself puts it on pages; *template*, *seed*, *test*; "–" = only its own definition, its tests or its documentation.

### 1.1 Typed content

| Kind | Shows | Source, settings | Overlaps with | Sees | Used | Verdict, and what would be lost |
|---|---|---|---|---|---|---|
| `text` (`text.tsx:80`) | heading, paragraphs, bold, links, quotations of a library | T: title, body, library | hero, notice, links, hours, faq | P | code, template, seed | **Keep.** The carrier of every page. Needs: folding headings, a highlighted note with a last day, buttons |
| `notice` (`notice.tsx:20`) | one loud sentence | T: body. No date, no end | text | P | – | **Retire → text, form "note".** Lost without it: loudness. Gained: an end date, which is missing today |
| `hours` (`hours.tsx:28`) | rows "day — hours", today marked | T: title, body | text, masses, calendar | P | seed | **Bring together → text, form "opening hours".** Lost: the mark on today's row. Must be carried over |
| `contact` (`contact.tsx:28`) | address, phone, e-mail as links, link to a map | T: title, body. Not connected to any group or data controller | people, map, the area's controller | P | seed | **Bring together → "contact".** Take the data from the group's controller, allow typed lines. Lost: nothing |
| `links` (`links.tsx:30`) | tiles leading to other pages | T: title, body | text, menu, events | P | – | **Retire → text with buttons.** Lost: tiles. **Broken today** for outside addresses, see 2.6 |
| `image` (`image.tsx:164`) | one picture or silent video, crop, caption, link | T: url, alt, caption, link, fit, position, video | gallery, hero, layers | P | template, seed | **Keep, one thing with `gallery`.** One picture is a gallery of one |
| `gallery` (`gallery.tsx:131`) | many pictures, viewer, shuffle | T: list, bulk upload | image | P | – | **Bring together → pictures.** Lost: nothing if viewer and bulk upload stay |
| `files` (`files.tsx:56`) | downloads | T: label, address, note, size | text with links | P | – | **Keep** as a thing "file", also inside a text |
| `shape` (`shape.tsx:70`) | a coloured area | T: fill, border, shape | page style | P | – | **Retire for pages**, keep in presentations. Lost on a page: decoration, which the page style does better |
| `layers` (`layers.tsx:133`) | picture of moving layers | T: JSON | image, animation | P | test | **Bring together → "drawing"**, offered only in presentations. Old ones keep moving |
| `animation` (`animation.tsx:563`) | animated drawing | T: JSON scene | layers, lab2d, drawings in Cogita | P | test | **Bring together → "drawing".** Lost: nothing if the player stays |
| `physics` (`physics.tsx:183`) | experiment, engine 1 | T: JSON | particles, lab2d | P | – | **Bring together → "laboratory"**, one entry; the document says which engine |
| `particles` (`particles.tsx:113`) | experiment, engine 2 | T: JSON | physics, lab2d | P | – | as above |
| `lab2d` (`lab2d.tsx:166`) | experiment, engine 3 | T: JSON | physics, particles | P | – | as above |
| `hero` (`hero.tsx:35`) | large opening: badge, headline, text, buttons | T: 6 fields | page title, lead, band of the page style | P | seed | **Bring together → head of the page.** Lost if the head does not get them: badge, buttons, footnote |
| `shortinfos` (`facts.tsx:17`) | tiles "date, place, cost" by hand | T | event card, program, costs | P | – | **Retire → live date block.** It is the main place where a date is typed twice. Lost: free tiles such as "bring: sleeping bag" → text |
| `plan` (`plan.tsx:66`) | stages with times, typed | T: JSON list | program | P | – | **Retire → program.** Lost: a plan without a calendar entry. The replacement must create the entry by itself |
| `map` (`map.tsx:206`) | OpenStreetMap, points, route (GPX) | T: points, file, zoom | ` ```map ` in texts, contact | P | – | **Keep.** Share one drawing with the map in texts |
| `costs` (`costs.tsx:152`) | budget, share for each person computed | T: JSON | table in a text | P | – | **Retire → table.** Lost: the computed share per person. Old pages keep it |
| `faq` (`faq.tsx:51`) | questions that open | T: list | text | P | test | **Retire → folding headings in text.** Lost without them: opening and closing |
| `people` (`people.tsx:32`) | cards: name, task, contact, picture | T | contact, group roles | P | test | **Bring together → "contact / people".** Stays typed: names in groups are sealed and must never appear by themselves |
| `question` (`question.tsx:193`) | one question to answer | T, or L from a base | worlds, revision | P | template | **Keep** as a thing; in presentations it is a step of the path |

### 1.2 From the Library and the Scriptorium

| Kind | Shows | Source, settings | Overlaps with | Sees | Used | Verdict, and what would be lost |
|---|---|---|---|---|---|---|
| `writing` (`writing.tsx:31`) | one text with sources | L: collection, entry | text | P if the collection is open, otherwise members, link | test | **Keep → "library text".** Add the song, which has no module today |
| `writings` (`writings.tsx:49`) | archive as list, table, tree | L: collection, project, form | sermons | as above | – | **Bring together → "library text", form "list".** Lost: the tree; keep it as a form |
| `sermons` (`sermons.tsx:34`) | sermons by kind, audience, topic, series | L: 9 settings | writings, showcase | as above | – | **Bring together**, form "sermons". Keep the filters |
| `sermon-showcase` (`sermonShowcase.tsx:35`) | one large sermon, others beside it | L, own editor | sermons | as above | – | **Bring together**, form "showcase" |
| `quotes` (`quotes.tsx:28`) | quotation of the day | L: collection, work | writing | as above | – | **Bring together**, form "quotation". Lost: change each day; keep it |

### 1.3 Learning (19 with `question` from 1.1)

All read the base through `F/cogita/pageBase.ts`.

| Kind | Shows | Settings | Overlaps with | Sees | Used | Verdict, and what would be lost |
|---|---|---|---|---|---|---|
| `view` (`view.tsx:45`) | a saved view: table, tree, matrix, map, progress, landscape | base, view, form | landscape, path, entity-table, knowledge-map | P if open | code, template | **Keep → core of the thing "world"** |
| `cogita-choose` (`choose.tsx:72`) | large tiles: explore, stories, worksheets, session | base, items; own editor | landscape, path, play, flow | P if open | – | **Keep → the start form of "world"** |
| `cogita-landscape` (`cogita.tsx:470`) | the map of the base | base, view, answers, rewards | `view` in form "krajobraz" shows the same | P | – | **Retire → world.** Lost: nothing |
| `path` (`path.tsx:33`) | a story or unit as a path | base, flow, entry or view | choose, flow | P | template | **Bring together → world**, choice "one story" |
| `cogita-flow` (`cogita.tsx:130`) | play one story | base, flow | path, choose | P | code | as above. The button "publish" in the story editor puts it on a page (`FlowEditor.tsx:414`) |
| `cogita-revision` (`cogita.tsx:99`) | repeat questions | base, revision, answers | world | P | code | **Bring together → world**, choice "repeat". `KindBases.tsx:208` and `RevisionEditor.tsx:228` create it |
| `cogita-play` (`play.tsx:73`) | a prepared session, alone or as a group | base, session; own editor | choose, live | P | – | **Bring together → world.** Careful: the service itself reads this kind (2.4). Old kind stays the stored one |
| `cogita-live` (`cogita.tsx:157`) | join a running session by code | title | the address of the session itself | P | – | **Retire → button in a text.** Lost: entering the code on the page |
| `entity-card` (`cogita.tsx:179`) | one entry of a base | base, entry, or the subject of the page | writing | P | – | **Bring together → world**, choice "one entry" |
| `cogita-rewards` (`cogita.tsx:400`) | points, series, badges | base, revision, hide | stats | P | template | **Bring together → world**, switch "progress" |
| `cogita-stats` (`cogita.tsx:429`) | learning figures | base, revision, hide | rewards | P | – | as above |
| `cogita-settings` (`cogita.tsx:508`) | "how often to ask" | base, answers | menu of the world | P | – | **Retire → menu inside the world.** Lost: nothing |
| `cogita-teacher` (`cogita.tsx:330`) | the teacher's view | base | Cogita classes | A | – | **Retire → class or group space** |
| `cogita-class` (`cogita.tsx:359`) | a class | base, group | Cogita classes | A | – | **Retire → class or group space** |
| `seat-learn` (`cogita.tsx:296`) | what this person is to learn | – | own learning page | S | – | **Retire → group space** (order, section 4) |
| `entity-table` (`cogita.tsx:209`) | table of a base | – | view | P | – | **Retired already** → view |
| `topic-explorer` (`cogita.tsx:240`) | only a hint to its replacement | – | view | P | – | **Retired already** → view |
| `knowledge-map` (`cogita.tsx:267`) | map of a base | – | view | P | – | **Retired already** → view |

### 1.4 Live: dates, groups, sign-up, conversation

| Kind | Shows | Settings | Overlaps with | Sees | Used | Verdict, and what would be lost |
|---|---|---|---|---|---|---|
| `calendar` (`calendar.tsx:26`) | next dates; in the whole window a calendar that can also be edited | title, calendars | masses, events | P for public dates; link and member see and do more | code | **Keep → thing "date", form "several"** |
| `program` (`program.tsx:157`) | one date with its parts | title, calendar, item, hide | plan, event | as the date | code, seed | **Bring together → "date", form "with its program"** |
| `masses` (`live.tsx:46`) | Mass times and intentions, 12 sizes | title, calendar, days | calendar | P only | – | **Bring together → "date", form "Mass times".** Lost if not kept: intentions, reason of a cancelled day, view of now and next |
| `event` (`events.tsx:524`) | card of one event | group, or from the address | hero, shortinfos, program | P if the card is public | code | **Bring together → thing "group", form "card"** |
| `events` (`events.tsx:317`) | cards of events, groups, courses, schools | type, groups, period, number; own editor | calendar, links | P | code | **Bring together → "group", form "list".** Careful: requests to be listed hang on this module's id (`B/Events/AreaEvent.cs:519`) |
| `form` (`live.tsx:83`) | form or sign-up | which form | – | P; the group sees the entries | code, everywhere in the service | **Keep** |
| `slots` (`live.tsx:165`) | free times to book | title, resource | calendar | P; booking by right | – | **Keep** as a thing "booking". Rare: not in the first row |
| `chat` (`chat.tsx:31`) | a conversation | title, chat | chat page | A, S | – | **Retire → group space**; on a public page a button. Lost: reading a channel directly on the page |

### 1.5 Office and personal link

| Kind | Shows | Settings | Overlaps with | Sees | Used | Verdict, and what would be lost |
|---|---|---|---|---|---|---|
| `entry-list` (`entries.tsx:163`) | entries of a form | form, page, columns | office of forms, People | A | – | **Retire → People and Forms.** Lost: own columns on an own page |
| `entry-panel` (`entries.tsx:271`) | everything about one entry | sections; needs a "page subject" | window of a person | A | – | **Retire → window of a person.** Its removal also makes the "page subject" unnecessary for new pages |
| `seat-submission` (`seat.tsx:222`) | own answers | form, show, title | personal place | S | – | **Retire → group space** |
| `seat-shared` (`seat.tsx:300`) | what was given to me | title | personal place | S | – | as above |
| `seat-steps` (`seat.tsx:404`) | my steps | title | personal place | S | – | as above. Steps come from the logic map of **this** page; the space needs another place for them |
| `seat-tasks` (`seat.tsx:516`) | my tasks | form, title | personal place | S | – | as above |
| `seat-chat` (`seat.tsx:571`) | my conversation | title | chat | S | – | as above |
| `seat-ask` (`seat.tsx:620`) | "Write to us" | – | contact, chat | S (visitor gets a hint) | code | **Bring together → "contact", button "Write to us".** The stored kind must stay `seat-ask`: the service looks for it (`B/Chat/Chat.Ask.cs`, `B/Areas/Audience.cs:72,151`) |

### 1.6 What remains

61 kinds become **ten things**: *text, pictures and files, date, form, group or event, library text or song, world, contact, map, drawing or laboratory*. Three rare
ones stay reachable by search: *question, booking, costs of an old page*. Everything personal moves into the group space.

"Bring together" means **one choice for the author**, not one stored kind. Each thing should go on writing the existing kinds, because old
clients can draw them and the service reads some of them (2.4, section 4).

Two gaps: there is **no module for a song** (only the address `#/piesn/…`, `F/library/voices/SongPage.tsx`), and **no announcement** anywhere in
pages. An announcement is a `notice` or `text` without an end, or a message in the channel of a group, which is no page.

---

## 2. How pages work

### 2.1 Storage

- Address, form of the page, look, logic, subject and seal lie at `app.slug`; title and lead in `app.slug_page`; one row for each place in
  `app.slug_part` (kind, layout, config); content in `app.module`, whose values win when a page is read (`B/Pages/Page.Parts.cs:469-531`).
- Layout is JSON with a frame for each of three screen sizes: 6, 4, 2 columns (`F/pages/layout.ts:30`). Slides and presentations keep their data
  in the same JSON under `slide` and `show`. Config is a flat table of strings (`F/modules/module.ts`, `readConfig` drops everything else).
- Limits: 60 parts, layout 8,000 characters, config 64,000, look 64,000, logic 200,000, title 200, lead 4,000 (`B/Pages/Page.cs:61-78`,
  `Page.Write.cs:342,519`). Sealed: four times as much plus 256 (`Page.Seal.cs:53`).

### 2.2 Saving, rights, versions

- Several separate saves: title and lead; the arrangement; look and form; logic; subject; menu. Each is signed (`B/Pages/Changes.cs`).
- The arrangement is saved **as a whole** in one transaction (`Page.Parts.cs:31-456`): right to write (`:107-120`), a part for one group only if one can
  read that group (`:128-156`), a public page only with somebody responsible for the data (`:159-161`, 409), blocked parts cannot be removed (`:238-257`).
- **No version check.** Whoever saves last wins. Two open editors overwrite each other without a word.
- **No history.** `app.change` keeps a signed record with a hash, who and when, not the content. Nobody can go back.
- **No draft.** Saving is publishing. A page can only be hidden by limiting its access.

### 2.3 Sealing

A page with limited access can be sealed: title, lead, look, logic, layout and config are stored as envelopes in the same columns, sealed and opened in the browser
(`F/pages/pageSealing.ts`, `F/pages/page.ts:233-300`). The configuration of a form stays open. Kinds stay readable for the service. Files of the page are sealed separately.
A module cannot stand on a sealed and on an open page (`Page.Parts.cs:183-193`).

### 2.4 What the service knows about kinds

It checks only the length of the name. But some functions look for certain kinds **as separate parts**:

| Function | Where |
|---|---|
| "Registration open" on cards: needs a part with this form on a public, unsealed page | `B/Areas/Profiles.cs:640-658` |
| "Write to us" | `B/Areas/Audience.cs:72,151`, `B/Chat/Chat.Ask.cs` |
| Group sessions of `cogita-play`, `cogita-choose` | `B/Cogita/Cogita.Temporary.cs:66-79,179-187` |
| Requests to be listed in an events list | `B/Events/AreaEvent.cs:305,454,475,517,633` |
| Reports and blocking of one part | `Reports.Items.cs:106-340`, `Takedowns.cs:42-51` |
| Reading pages by an assistant | `AiMcp.Pages.cs:185` |

### 2.5 Drawing

`PublicPage.tsx` chooses: grid (`PageParts.tsx`), one module over the window (`PageWhole.tsx`), slides, presentation. The grid is not the grid of the editor: cards are measured
and packed column by column (`PageParts.tsx:122-183`), with a guard against endless re-measuring. A card without content disappears silently for visitors (`hasContent`).
One part can stand on a foreign website (`Widget.tsx`, by the id of the part).

### 2.6 What makes it hard

**For the author**

1. 58 kinds in one list, most of them specialised. Names are technical, and several show the same.
2. Adding works **only by dragging** (`PageBuilder.tsx:122,344-352`); there is no click, no keyboard. The slide editor can add by click (`SlidesEditor.tsx:275`).
3. The grid shows names and sizes, not the page. To see it, one must save, which publishes it.
4. Three arrangements for each page. A new part goes to the first free cell on the other two sizes, often far from where it was meant.
5. Two or more save buttons on one page. Removing a tile asks nothing.
6. Nothing tells that a date is past, a form closed, a text gone (section 5).
7. **The date is copied as text.** The event starter writes date and place into the lead of the page and of the card (`Starters.tsx:238,252`, `events/mainTerm.ts:42`).
   Move the date in the calendar, and both leads still show the old one. This is the clearest case of "typed twice", and the application does it.
8. The same name is copied into group, card, page, date and form; only the page title follows, and only while unchanged (`KindCard.tsx:21-36`).

**In the code**

1. A change in how pages look touches four drawings (grid, whole, slides, presentation), each with its own handling of hidden, blocked and unknown parts.
2. 61 kinds times editor, view for each size, JSON, three languages. Every kind must look right in up to 12 sizes.
3. Content as strings in a flat table, with JSON inside strings for half of the kinds.
4. The JSON of pages knows each key by name and drops what it does not know (`pageJson.ts:99-126,688-697`), so each new key must be added in four places.
5. Large files: `pageJson.ts` 833 lines, `PageBuilder.tsx` 720, `PageLogicEditor.tsx` 667, `SlugTree.tsx` 672, `slides/useSlideScroll` 1,327, `presentation/` about 9,000.

**Defects found while reading** (not tried out)

- `links`: `https://…` becomes a dead inner address, because every line goes through `pagePath` (`links.tsx:64`, `routes.ts:351`), while its own JSON example contains such an address (`links.tsx:35`).
- `events.ts:164-179` writes dates always in Polish form (`pl-PL`), whatever the language.
- Failed loading looks like an empty or missing thing in several places, see section 5.
- Deleting a file of a page does not check whether it is still used (`PageImage.cs:601-626`).
- Files of a page are served by their id to anybody, also when the page has limited access; only sealed files are protected (`PageImage.cs:629`).

### 2.7 Import and export

`pageJson.ts` plans, `pageImportRun.ts` carries out: files, dates, title, parts, forms, look, menu, logic, subject. An import is live at once. It can create dates (`@name`)
and update parts by `id`. A **new** part of an unknown kind is left out with a warning (`:533-536`), an existing one stays. Retired kinds are still accepted, which the order asks for.

---

## 3. The walk of the owner

One action = one click, one drag, one choice or one field filled. Thinking, reading, scrolling and correcting are not counted. Assumed: signed in, main address exists. (A new
**main** address also needs a code from the operator.) Uncertain steps are marked **(?)**.

### 3.1 A parish page

| Step | Actions |
|---|---|
| Pages → "Tree" → Settings of the row → name, role, Add → Edit | 7 |
| Who is responsible for the data: open, choose, save (none if inherited) | 3 |
| Title, lead, own Save | 3 |
| Seven modules: picture 4, text 3, Mass times 4, events 4, office hours 3, contact 3, notice 2 | 23 |
| Size or place corrected, once for each | 7 |
| Look at tablet and phone arrangement | 2 |
| Save modules, View | 2 |
| **Together** | **about 47**, with corrections on two more sizes 55 to 65 |

Decisions: about 25. Which of 58 kinds (7 times), which size and place (7), settings (6), role, responsible group, form of the page, look, order on the phone.
At first saving the page is public, at the latest after "Title, lead, Save", still empty. If the parish is a group of kind "organisation", its tab creates the page and lists of events and groups with a few clicks
(`AreaKindPanel.tsx:670-770,1101`); Mass times, contact, hours, picture and notices remain work in the grid.

### 3.2 An event

| Way | Actions |
|---|---|
| New → New event → name, date, time, place → Create: page with card and form exists, public (if the page above or the group has somebody responsible for the data; otherwise that comes first) | **7** at least, 13 with all fields |
| Afterwards picture (first upload it to the files of the page, then choose it in the card), description, category, save | about 12 |
| Where it is published and listed | 2 to 3 |
| Program with four points, "Show on page" | about 15 |
| **A good event page** | **about 35 to 40** |

This starter is by far the best way of making a page today, and the pattern for the others. Its weak points: the date copied as text (2.6), and that picture, program and texts lie in three different places.

### 3.3 An announcement

| Step | Actions |
|---|---|
| Pages → Edit → drag "notice" → type → Save modules → View | **6** |
| Put it at the top: move other tiles, in up to three arrangements | 1 to 10 (?) |
| Take it away when it is over: Pages → Edit → × → Save | 4, by hand, and nobody reminds |

### 3.4 On a phone

The steps are the same, the way is much harder:

- 58 pills stand above the grid. Pills and tiles do not let the page scroll under the finger (`styles/pages.css:38-51,81-93`), so one has to find gaps.
- The target cell is several screens below the pill. The library scrolls by itself while dragging at the edge; whether this is reliable on a phone is uncertain (?).
- Handles for sizes are 12 pixels large.
- The settings of a tile open under the grid, not at the tile.
- **Changing one text:** Pages → Edit → scroll past everything → tap the tile → scroll to its settings → type → Save modules: 5 actions, three long scrolls. For somebody untrained in under a minute: unlikely.

---

## 4. A page like a document, without a migration

**Answer: yes**, best as ordinary parts in reading order with a small mark. A new form of page in the database is not possible.

### 4.1 What the service accepts

| Question | Answer | Where |
|---|---|---|
| Is there a list of kinds? | No. 1 to 40 characters when saving a page; the column and the creation of a module take **32**, so stay at 32 | `Page.Parts.cs:67-72`, `Module.Create.cs:68`, `Sql/0036_module.sql` |
| Required content? | Layout must not be empty, at most 8,000 characters. Config at most 64,000. Neither is checked further | `Page.Parts.cs:75,81-83` |
| Look? | Must be JSON, at most 64,000. Keys are free | `Page.Write.cs:543-618` |
| A new form of page? | **No.** The database allows only `page`, `slides`, `presentation`; the service turns anything else into `page` | `Sql/0085_presentation.sql:30-32`, `Page.Write.cs:526-531` |
| Sealing, signing, rights | Independent of kind and content | `Page.Seal.cs`, `Changes.cs` |

`whole: true` is the precedent: a view that the database knows as `page`, stored only as a key in the look (`F/pages/slides/slideLook.ts:390,475,487,497`, `PublicPage.tsx:250-256`, `PageWhole.tsx`, `pageJson.ts:669-674`).
`retired` lives only in the browser: `part.ts:211`, filtered by `palette()` (`registry.ts:78`), explained in `Modules.tsx:276-284`, set in `cogita.tsx:229,255,283`.

### 4.2 What an old website or an installed app does

| It meets | It does |
|---|---|
| a kind it does not know, on the grid | shows one sentence in that place, the rest normally (`PageParts.tsx:116-120,241-242`) |
| the same over the whole window | only the sentence (`PageWhole.tsx:59`) |
| the same on slides, in a presentation | a slide or a piece with the sentence (`PageSlides.tsx:95-137`, `PagePresentation.tsx:137-147`) |
| the same in the editor | a tile with the sentence; content is kept, it can be moved and removed (`PageBuilder.tsx:617-619`) |
| an unknown key in the **layout** | ignores it and **keeps** it when saving (`page.ts:334-352,361-381`) |
| an unknown key in the **config** | ignores and keeps it, if it is a string |
| an unknown key in the **look** | ignores it, but **drops** it when the look is saved (`slideLook.ts:482-499`) |
| an unknown form of page | draws a grid (`page.ts:176`) |

Nothing crashes. Two leaks remain for the layout key: the old JSON **export** leaves it out, and an import with a full layout replaces it. An import without layout keeps it (`pageJson.ts`, `keepPlace`).

### 4.3 The three ways

**A. Ordinary parts in reading order (recommended).** Text between live blocks is a `text` part, each live block an existing kind. The new editor writes frames of full width, one below the other, for all three sizes,
and a key such as `doc` in the layout of each part, optionally also in the look. Order comes from the frames, as today (`byReadingOrder`, `layout.ts:423`). New clients draw a document; old ones an ordinary, readable page in one column.

- Keeps everything: limits for one group, reports, blocking, open registration, lists, group sessions, embedding, sealing, signatures, import.
- New options go into additional config keys of existing kinds, so an old client still draws something sensible. A new kind only where nothing fits (song); until then a text with a link.
- Limits: 60 blocks for each page (neighbouring paragraphs are one block, so this is rarely reached). No history, last save wins, both as today; a check in the browser (load again before saving and compare) helps against the second without a change of the service.
  An old editor can still rearrange the page; the new one must put it in order again and must not lose blocks.
- Recognise a document if **any** part carries the mark, never by all. If the mark is lost, the page is a normal grid page, and "take over as a document" brings it back.

**B. One module that holds the whole document.** One part of a new kind, `config = { doc: "<JSON as string>" }`, possibly with `whole: true`. The service accepts, seals and signs it. But inside a string the service sees nothing: no "registration open",
no "write to us", no group sessions, no list requests, no limits, reports or blocking for one block, no embedding of one block; at most 64,000 characters. **Every old client shows only "unknown module" instead of the page.**

**C. A new form of page.** Not possible without a migration.

### 4.4 Drafts, and copying an old page

There is no place for a draft. Without a migration a draft can be (1) a subpage with limited access, which existing functions can make and which another device sees too, or (2) kept in the browser of the author, lost with the device. A copy must create **new** ids for typed parts, while
live parts point to the same source. The copy of a form must show the **same** form, not a second one. A module standing in two places does not take its content from saving the second page (`Page.Parts.cs:336-348`), so typed content must not be shared by both.

---

## 5. Live sources

"Gone" = deleted or not readable. The service often answers 404 to both on purpose, so that nobody learns what exists. **A page may therefore tell the author "gone or no longer public", and a visitor nothing.**

| Source | Visitor | With a link | Member | Gone | Empty | Past |
|---|---|---|---|---|---|---|
| **Dates, series** `F/calendar/CalendarPart.tsx` | `loadPublic`, `GET /calendar/{id}/public` (`calendar.ts:377`) | same call with proofs `links=` or `seat=` | `loadItems`, `GET /workspace/calendar/{id}/items` (`calendar.ts:365`) | service 404 (`Calendar.Read.cs:46-125`), but the module turns **every** failure into "nothing soon" | no occurrences in the period | end before now; the service computes a series; single cancelled days have status `cancelled` |
| **One date with program** `F/calendar/program.ts` | `loadProgram`, `GET /calendar/program/{id}` (`Calendar.Program.cs:207-277`) | same, `links=`; **no way for a seat** | same, with the session | 404 for gone and unreadable; module says "none" for each failure | no points | `end`; `cancelled`. For a series only the **first** date comes back, so "past" would be wrong: ask the calendar for the next one |
| **Mass times** `F/masses/MassCard.tsx` | `usePlan` (`MassParts.tsx:80`), `GET /masses` (`Mass.cs:49`) | none, only public | pages show the public plan; office `GET /workspace/masses` | failure has its own sentence; unknown calendar probably gives an empty plan (?) | no entries in the period | does not apply: always from today |
| **Form** `F/forms/FormCard.tsx` | `GET /form/{id}` (`Form.Public.cs:21-128`) | same; the seat decides who fills it in | same | 404, **the same for "no questions yet"** | see left | `closed: true`. A form has **no end date**; it is closed by hand or with its event |
| **Group, event, organisation** | `loadPublicProfile`, `GET /area/{id}/profile` (`Profiles.cs:677-736`); lists `GET /events` | same, with proofs | `GET /workspace/area/{id}/profile` | 404 | `card: null` | `ended`, `archived`, status `cancelled`. **The best source: it knows all states** |
| **Person as contact** | no public source. `GET /area/{id}/controller` gives the responsible body (`Controllers.cs:289`) | same | same | `controller: null`; `closed_at` | – | – |
| **Library text** `F/scriptorium/WritingCard.tsx` | `pageLibrary` → `GET /library/{id}/open` (`libraryOpen.ts:83-160`) | `/workspace/library/{id}/entries` with proofs; seat: `/seat/{token}/library/{id}/entries` | the copy of the account first, then as left | one sentence for all cases. `deletedAt` marks a removed entry; `/library/where` finds a moved one | list empty | does not apply |
| **Song** `F/library/voices/SongPage.tsx` | `usePageLibrary`, only the page `#/piesn/…`, no module | same | same | sentence "closed" | no released voices | does not apply |
| **Base, world** `F/cogita/pageBase.ts` | `usePageBase` → `pageLibrary` | same | same | `null`, loading is `undefined`; follows a world that was divided or moved (`movedTo`) | no questions | does not apply |
| **Album** `F/phone/SharedAlbum.tsx` | the secret is in the link: `GET /share/{id}/info`, `/share/{id}` | – | – | 404 | – | `expiresAt`: 1 to 400 days, 30 if nothing is said. **A link to an album on a page dies silently** |
| **Files, pictures of a page** | `GET /page-image/{id}` (`PageImage.cs:629`), without any check of rights | same; sealed files need the key of the page | same | 404; the page shows a broken picture | – | – |
| **Booking** `F/bookings/SlotCard.tsx` | `GET /resource/offers` (`Bookings.Offers.cs:359`) | same, `seat=` | same | 404 with a message | no free time in 60 days | does not apply |

What a common check for "gone, empty, past" needs:

1. **One answer for every source:** `loading`, `there`, `empty`, `past`, `cancelled`, `closed`, `gone`, `unreachable`. Today "unreachable" is mixed with "gone" in calendar, program and library text. With library texts one failed request is even
   remembered until the page is loaded again (`openOne(...).catch(() => null)`). A page that says "gone" because the network was away would be worse than one that says nothing.
2. **Ask as a visitor.** In the editor the author is signed in and sees more than the public. The state must be asked for without the session, or the author is told "all right" while visitors see nothing. For the group profile and the open library
   there are public calls; whether the common request helper can leave out the session is **not checked**.
3. **Nothing on the server.** All of this can be computed in the browser: in the editor, in the list of pages for the pages just opened, and for the visitor (a past date steps back, an ended note disappears). A reminder without opening the page would need work on the service.
4. **Typed content has no state.** Only an end date in the config can help: "show until".

---

## 6. Checks that exist

Not run. Pages: `app-json-check`, `app-json-parts-check`, `app-page-style-check`, `app-slides-check`, `app-presentation-check`, `app-group-blueprints-check`; kinds offered: `app-library-check`, `app-learn-choice-check`. Despite their names,
`app-import-page-check`, `app-text-page-check`, `app-sermon-page-check` and `app-worlds-cut-page-check` are about pages of the application, not pages made by an author. **No check found** builds a page in the editor from empty to published, on a phone, or compares what an old client makes of a new page. Both are needed.
Templates of ordinary pages are missing too: `templates/` holds three, all for a story in Cogita; the four group blueprints contain no page.

---

## 7. Three designs

| | 1. Document over ordinary parts | 2. One document module | 3. The page builds itself |
|---|---|---|---|
| Idea | write, insert things with "+"; stored as in 4.3 A | the same, stored as in 4.3 B | group, event or parish has a page made from its data; the author adds texts |
| Good | everything of the service goes on working; old clients readable | cleanest data, one save, moving is easy | least work, nothing twice, knows past and gone |
| Weak | the old grid stays underneath; mark can be lost through old JSON; 60 blocks; two editors for a long time | old apps show nothing; service blind; loses open registration, reports, limits | little freedom; needs a group with card and responsible body first; free pages need something else |

**Recommendation: 1 as the base, 3 as its starting points.** "New page → parish, event, announcement, group, empty" creates a document whose blocks point to live things, after the pattern of the event starter. The first block of an event is its live card, so the lead no longer needs a copied date.
