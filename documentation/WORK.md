# Works — from the whole down to the smallest unit

Status: built 2026-11-15 (no migration: everything is entries in the Scriptorium's sealed store and in knowledge
bases). Code: `frontend/src/app/scriptorium/work/`. Checks: `scripts/app-work-check.mjs`. Part of the Scriptorium
([SCRIPTORIUM.md](SCRIPTORIUM.md)); the knowledge of a work lives in Cogita ([COGITA.md](COGITA.md)); an agent reads it
over MCP ([MCP.md](MCP.md)).

A **work** is a Scriptorium project built from the general to the specific: the whole, its parts, ever smaller
sections, down to the units the author writes — each with a purpose and a role before any prose exists. Persons,
places, terms and ideas stay consistent because they live in a knowledge base, everything is introduced before it is
used, and every section either brings something new or says what else it is. The same machinery serves a book, a
scholarly article, a cycle of 500 short sermons, lessons of a school program and a collection.

## The way of working: a top-down conversation (2026-12-06)

The author works **from the whole to the detail, one level at a time, in conversation with an AI agent**, and writes
the text last. What is stored in Recreatio is the truth; the conversation is how it gets there. Per level: the agent
reads the stored level (`get_work_level`, paged, with `roundTrip` = the stored entries in the import shape) → discusses
with the author → writes JSON for this level only → the author imports and checks it in **Poziomy** (it reads like a
document, with "what the last import changed") and accepts → the agent reads it back → next level. Text only when the
plan is accepted down to its lowest level; then reading (**Czytanie**, each paragraph with its purpose, role, key
thought, concepts and findings) and comments → revisions. A sermon has one level (topic → parts → text), a book many;
starting shapes (sermon, lesson, article, book, cycle — `workShapes.ts`) set only the levels a work needs.

Design decisions (as built):

- **Stages = the review verdict** (`stageOf`): none → *proposed* (waiting for the author), revise → *in discussion*,
  accepted → *accepted*, remove → *to remove*; accepting stores the shape of the description (`acceptedSig`,
  `describeSig`: title, purpose, synopsis, why, role, brings, marks) — when it changes later the node is *changed* and
  everything below shows "above not accepted" (`unsettledAbove`). Per level: units, described, accepted, in discussion,
  changed, proposed (`stageProgress`); the **working level** is the topmost not fully accepted. The whole (the project)
  has the same verdict, conversation and description fields (audience, purpose, synopsis, approach, decisions,
  questions). **Accepted is protected from imports** (`scriptoriumJson.ts`, 2026-12-06): an import never sets
  `review`/`acceptedSig`, never changes the description of an accepted node or project (only `thread`, `text` and
  `status` pass; the rest is kept and named in a warning) and never deletes an accepted node. To change it the author
  reopens it.
- **A node records the conversation in fields**: purpose, key thought, `why` (why here), role, brings, the concept plan
  with **how** (`marks[].how`: definition, example, story, contrast, source, image, question, explanation), `sources`,
  budget (words / minutes / `targetPages`), `decisions` (text, why, at), open `questions`; `notes` stays free text.
  None of it is printed. Roles cover the lowest level too: define, develop, argue, narrate, correct, cite.
- **One marking system, two sources** (`analyseConcepts`): node `marks` are the **plan**; links and recognised forms in
  the prose are **found**. Without prose the plan counts. With prose the text decides: a planned introduction stands
  where the entry first occurs in the node's text — or is **not delivered** (`plannedNotDelivered`) and does not count;
  an explicit introduction the plan of a planned node does not foresee is reported (`unplannedIntro`, info). Before
  any prose the checks judge only the plan ("never used" waits for prose after the introduction). Word lists in text
  types are migrated into marks.
- **Inflection** (`workInflect.ts`): forms of an entry match inflected (pl: vowels dropped, the last consonant of long
  words free for alternations, ó/o, ą/ę, up to six letters of ending; de: -e/-en/-er/-es/-n/-s, umlauts; en: -s, -es,
  -ies, -ed, -ing). Language = the work's. **The rule only suggests** (owner's decision 2026-12-06): without a link,
  only the entry's own forms and words the author confirmed count (`exactPattern`); a word that merely looks like a
  form is a suggestion (`analysis.similar`, "Is „anamnezie” a form of „anamneza”?" in the checks tab,
  `SimilarWords.tsx`). Yes / no is stored on the project (`wordForms`: word, entry, join yes|no; "no" is never asked
  again; undo in the folded list). Imports never set `wordForms`. The migration lists similar words with a tick box;
  only ticked ones become marks (and are stored as joined).
- **The text exists once, on the lowest node that carries it.** A node in an import may bring its text inline
  (`"text": { "body": … }`): the linked text is updated (its id stays, so earlier versions remain comparable) or a new
  one (`<node key>-text`) is made. Reading a larger unit assembles the text from its parts.
- **Imports per level**: only the sent entries and fields change; `{"key": …, "remove": true}` deletes a node (only with
  its children) — the preview names every deletion; thread notes are added, never replaced. After each import an
  `importlog` entry per work records every new, changed (with fields) and removed entry.
- **Language of the work**: checks, role labels (`roleLabel`) and print follow the project's `lang` (`inWorkLang`).
- **Rules → checks**: `suggestCheck` reads a rule's wording (forbidden quoted words, "at most N words", sentence length,
  "every concept defined", "one new thought") and offers the automatic check.
- **MCP** (`AiMcp.Level.cs`): `get_work_level` (paged level with chain, rules in scope, introduced before, roundTrip);
  `get_work_briefing` carries only the top level and numbers for works over 200 nodes.
- **Migration with a dry run** (`workMigrate.ts`): attaches texts to their nodes (title, or key without "text/tekst"),
  deletes duplicate whole-chapter texts in the same confirmed save (only when nothing else points to them; those are
  kept and listed), turns word lists of
  text types and labelled note lines into marks (resolved on the knowledge by its forms; inflected look-alikes only
  with the author's tick; unresolved words are listed), maps a catch-all role to each paragraph's function, removes copies of the purpose, moves labelled note lines
  into fields, offers checks for rules. Nothing changes before the author confirms; nothing is lost.

## Review: one screen for the everyday flow (2026-12-06, C51)

The owner's day: the AI proposes a level → he goes through it item by item and decides → when all are decided, the AI
prepares the next level down. The work opens on **Review** (`ReviewView.tsx`, tab `przeglad`; old `poziomy` addresses
open it too). On top one sentence with one owner (`workTurn.ts` `turnOf`): *your turn* („Part II: 3 of 5 waiting for
your decision") or *the AI's turn* (propose the next level, revise the items marked revise / not satisfied, write the
text) with a ready **request for the AI** and Copy — the author never gets a „plan the parts" button. Below, in their
own section (`ReviewQuestions.tsx`, 2026-12-13), the open **questions and decisions** of the scope (the chosen node
and everything under it; on the whole also the whole), grouped by item in reading order: questions open, each with
*Answer* (the answer goes into the item's conversation as the author's note and the question is done; empty = only
done), decisions made folded. Then the card of the chosen node itself (its description, like its parts) and the cards of
its parts **in the order of the document** — waiting items open, decided ones one line. Each card is fully readable
(`ReviewCard.tsx`: purpose, key thought, why here, brings, role, budget, concepts and how, sources, and the
conversation with the AI folded with its count) with one action row ✓ Accept · ✎ Revise ·
↻ Not satisfied · ✕ Remove · 💬 Comment (Revise / Comment open a field inline; keys A R N X C, J/K, Ctrl+Enter saves);
a decided item collapses to one line with one mark and focus moves on; one bar „4 of 5 decided"; a complete level ends
with „… now the AI prepares the <next level>" and the request. Breadcrumb and a collapsible tree with one mark per node;
going into a part shows its children. The AI's answer comes in through the fold „Import the AI's answer" under the
queue; „what the last import changed" (`ImportChanges.tsx`) is one line, grouped by kind with human titles, rules
folded, never technical keys. Tabs: **Review · Read · Plan** (the progress tree) and one **More** menu for the rest.
**AI-improved, not checked** (2026-12-13): when an import changes the description of an existing node or of the whole
(any field except conversation, text, status, passages and the author's own fields), it sets `aiUnchecked: "yes"` and
`aiFields` (merged over imports; the AI cannot set or clear them); the card and the tree show the mark with the fields;
any verdict clears it, and so does *Checked*; the author can also set it by hand.
Decisions as built: Revise / Not satisfied store the description's shape (`acceptedSig`), so a re-import that changes
the item, or an AI note, counts as the AI's answer; accepting closes the item's open notes; level names have no plural
form, so counts read „Part: 5". Walk-through of five parts (`app-work-review-check.mjs`): 8 keystrokes and no scrolling
instead of 9 clicks and 7 scrolls.

**One language** (C51): everything around the author's content follows the UI language — roles (`roleLabel(model, v,
lang)`), findings (`useWork(…, uiLang)` → `CheckInput.lang`); print and the AI snapshot stay in the work's language. The
option „interface in the work's language" (per device and work) wraps the view in `LangScope`.

**Knowledge base, honestly** (`KnowledgeBox.tsx`): the old banner „could not be created" fired for every imported work
with `workTemplate` and no `knowledge` (the owner's „Wewnątrz liturgii" was imported — nothing ever tried to create a
base). Now: no base → a calm offer (create it with the kinds of the work's template, or connect an existing base of the
area); a real failure → its reason (`knowledgeProblem` on the project) and „Try again". `createWorkBase` links the base
to the work right after creating it (before, a failure in the schema or settings step left an orphan base and a retry
made a second one) and retries the settings once after a sync. Check: `app-work-knowledge-check.mjs`.

## The guided way and the overview (2026-12-06, C49)

A Scriptorium opens on its **works**; texts of a work are reached through the work, the general list shows loose texts
(everything on request). A work opens on **Przegląd** (overview): on top the **guide** (`workGuide.ts`) — where the work
stands and ONE next action as a button (describe the whole, review it, name the core vocabulary, review a level, plan
below, write, read, answer notes, rework what the author marked "not satisfied", check sources, fix findings, done) —
below it the **progress tree** (`workProgress.ts`). Tabs follow the workflow: Przegląd · Poziomy · Czytanie · Źródła ·
Przebieg · Pojęcia · Kontrola, then the tools (Struktura · Tabela · Reguły · Szablony · Druk · Ustawienia · Dane); a
hidden tab stays reachable by address.

- **Node states**, derived from what is stored, never set by hand except "not satisfied": notStarted · proposed ·
  discussion (to revise, or open notes) · again (the author's verdict `again`: done but not satisfied) · accepted ·
  changed · written (has prose) · read (`readAt` + `readSig` = the signature of the current text — editing the text
  makes it unread again) · remove. Groups for the balance bars: done (accepted, written, read), working, open.
- **Active vs resting**: changed in the last 14 days, open notes, or a stage in discussion / again / changed. "Last
  worked on" comes from the entry's, the text's and the newest note's times.
- **Balance** per branch and per level (done / working / open), so a book with part I accepted, part II in discussion
  and III–IV untouched shows it at a glance; a sermon of three parts fits one small view.
- The AI reads the same: `get_work_progress` (states in reading order, recent activity, what is open, the guide's next
  step) — it is told to call it first and say where it continues.

## Sources and passages (one model for plan and text)

A **passage** (`passages` of a node, `workPassages.ts`) is a stand-off record: kind, `at` (its own exact words), `says`,
refs (to a Library source with a place, to a part of the work, to a knowledge entry), the author's verdict and an AI
proposal. The same record serves the **plan** (`plan: yes`, no `at`: "this part will report from source X at place Y
that …") and the **text** (anchored).

- **Why stand-off and anchored by words**: the Zapis stays plain prose — print, pages, pulpit and Library show normal
  text; ids, refs and verdicts need state the text should not carry. The anchor is searched on every read: exact in the
  plain text of the node's akapity, then whitespace/quote-normalised and case-insensitive ("moved"), "beginning … end"
  inside one akapit; a passage equal to a whole akapit is a paragraph passage. So a passage **survives every edit
  around it**; when its own words change it is **detached** — kept with refs and verdicts until the author re-anchors or
  deletes it.
- **Kinds are data of the work** (`passageKinds` on the project, from its template or the author): what each needs
  (source / place / full text in the Library, an earlier part, an entry introduced before), how many refs, what is
  forbidden (quotation marks, `[@…]`). Unmarked text counts as `defaultKind`. Nothing about "source / recall / own" is
  hard-coded.
- **Plan → text**: a plan passage is delivered when an anchored passage of the same kind with a shared source (or, with
  no refs, just the kind) stands in the same node; otherwise `passageNotDelivered`.
- **Verdicts**: confirmed / unsupported / contradicts / check, by the author, with `verdictSig` = the passage's words and
  refs at that time; when they change the check state is `stale`. An import may set only `proposal*` (an AI never gives
  a verdict); ids persist across imports and author verdicts are never lost.
- **Checks** (per path, with why and fix): source missing, place missing, no full text (fix: the Library import "Dzieło
  z tekstem"), source unresolved, place not found in the full text, source outside the sources listed for the node, its
  ancestors or the whole, part not earlier, entry not introduced before, forbidden quote/cite, plan not delivered,
  detached, too many refs, claim unsupported / contradicts (must), stale (should), proposal waiting (info).
- **Źródła** tab and the reading view check a paragraph's claims side by side with the Library's full text; the AI does
  the same over MCP (`get_work_sources` → `read_text`) and answers with proposals.

## Work templates

`recreatio/work-template` v1 (`workTemplate.ts`, MCP format `work-template`): levels, roles, first parts, passage kinds
and the default kind, rules with reasons, unit templates, LaTeX class and citation style, and the **knowledge kinds**
(`recreatio.cogita.schema` kinds, purpose "work"). Ready ones (sermon, lesson, article, book, scholarly work, novel,
cycle) are built in code from locale keys in the work's language and also written as Polish files
`templates/scriptorium/<key>.json` (MCP `example-work-<key>`). Own templates are Scriptorium entries `worktemplate`
(`doc` = the JSON); "save as template" takes the shape of a work without its content. Starting a work from a template
creates the project, its first nodes, rules, unit templates **and its knowledge base** at once.

## Scriptorium and Cogita: what lives where

| part | holds |
|---|---|
| **Scriptorium** | the work: project, nodes, passages (plan and text), rules, unit templates, work templates, texts, the import log |
| **Cogita** | the knowledge base of the work: entries of the kinds the template brought (persons, places, terms, ideas, phases …), purpose "the knowledge of a work" |
| **Library** | sources and their full texts (the Bible, documents, books), cited by passages and nodes |

**Links**: node and project `marks` and passage refs `{"to": "entry"}` point at Cogita entries; passage refs
`{"to": "source"}` and `sources` point at the Library; a Cogita entry points back at nodes and texts when its base lists
the Scriptorium as a source (the template does that). Visibility stays per store: what a reader cannot open shows nothing.

**Where the knowledge appears at each step** (owner's text):

1. **Starting the work**: the template creates the knowledge base with its kinds.
2. **Describing the whole**: central concepts as entries (core vocabulary = project marks).
3. **Planning each level**: concept plans point at entries, new concepts are created in the same import, prerequisites
   are checked against the planned order.
4. **Writing**: beside the unit the entries to introduce and those available (definitions, phase).
5. **Reading**: hover a term → definition and where it is introduced; the side panel follows concepts as it follows
   sources.
6. **Checking**: the register.
7. **Sources**: an entry can carry its own sources, a passage can point at a source and an entry.
8. **After the work**: the same base can become learning material (switch its purpose).

**One import for both parts** (`combinedImport.ts`): a `recreatio/scriptorium` document may carry `"knowledge": {
"base": "<id | handle | name>", …course content (kinds?, entities[]) }`. It is planned in one go and synchronously —
the Scriptorium's lens has every readable knowledge base open already, so the base is opened as a `CogitaLibrary` over
that store and planned with Cogita's own `planImport`; the new entries' ids go into the Scriptorium planner through its
`entryRef` (marks) and, because passage refs are plain text, are written into `{"to": "entry"}` targets directly. Base:
the named one, else the project's first `knowledge` base. One preview list (knowledge first, then Scriptorium). A
document may carry only the section (no `entries`) — then it needs `"base"`. Lasting names `@work/term` are found
again by a repeated import; short names would be created again — the preview warns. `wholeWorld` is never taken from
this section. `check_import` (`scriptorium`) plans the section against the named knowledge base's snapshot, else an
empty base.

**Both parts always in step** (2026-12-08, owner: "one import shot, changes in the one forced in the other"):

- **One transaction.** Every import that touches both parts saves them in ONE transaction across libraries —
  `POST /workspace/library/save-together` (`Library.Batch.cs`: 1–8 libraries, each checked like `…/entries/save`:
  write right, epoch, every entry's version, room; an entry in two parts is refused; a big part goes as its staged
  pieces at its own library and is named by its token). Browser: `LibraryStore.prepareSave` (sealed, not sent) +
  `saveTogether` (`libraryStore.ts`; one part → the old endpoint), `CogitaLibrary.prepareBatch`,
  `applyImport(lib, plan, stage, also)` (`cogita/json.ts`). The import log goes in the same save. No fallback to
  saving one by one when two libraries are involved: both or nothing. A plain Scriptorium import that touches no base
  keeps the old path (incl. its fallback).
- **Nothing points into nothing** (`work/linkedImport.ts`, pure; planned in `planCombinedImport`):
  - a mark or a `{"to": "entry"}` passage ref of the document that resolves nowhere (Scriptorium, the open bases incl.
    lasting names, the section) **blocks** the import (`blocked`; before, the planner dropped the mark with a warning);
  - a knowledge entry deleted by the section (`{"ref", "remove": true}`) is removed from the work in the same save:
    marks and passage refs drop, links `[[word|@id]]` become the bare word (`unlinkMarkup`), drafts of the same
    document included; a **rule** whose scope is that entry **blocks** (clearing it would widen the rule to the whole
    work) — delete or change the rule in the same document;
  - a node (text, rule, template) deleted by the Scriptorium part is removed from every base linked to this
    Scriptorium — the section's base (inside its own plan, so an entry stands once in the save) and every open base
    that lists this Scriptorium as a source (`follows`): any value naming the node drops (fields with `_` untouched);
  - a new entry of the section no mark of the document names is a warning (the work does not introduce it yet).
- **From the knowledge base** (`cogita/CogitaJson.tsx`, `work/linkedWorks.ts`): a course import in Knowledge that
  deletes entries looks up every readable Scriptorium (sources + all writing libraries of the account, like "W dziele"),
  and changes each work that uses them in the same transaction; a Scriptorium the account can only read blocks the
  deletion. The preview shows it once the Scriptoria are loaded.
- Not covered: changes that are not deletions need no follow-up (all links are by id); other import paths of Cogita
  (forms, schema editor, new work) do not delete entries and keep their single save.

Checks: `scripts/app-work-import-check.mjs` (62), Api.Tests LibraryChecks (together: parts, limits, cross-part ids).

## Data

All of it is ordinary sealed entries of the Scriptorium (`library/libraryKinds.ts`):

| kind | what |
|---|---|
| `project` | the work. New fields: `lang` (pl/de/en — of the work and its print), `levels` (`{name, latex}` per depth: "Part / Chapter / Section", "Cycle / Month / Sermon"), `dimensions`, `paths`, `roles` (own roles with `brings`), `knowledge` (the knowledge bases of the work), `latexClass` (book / article / booklet / handout), `citationStyle` (notes / authorYear). The old `outline` stays. |
| `node` | one node of the structure tree: `project`, `parent`, `order` (a number; moving rewrites only the moved node), `title`, `purpose`, `synopsis`, `role`, `brings`, `targetWords` / `targetMinutes`, `status`, `notes`, `text` (the prose — an ordinary text, so editor, plan, deliveries, pages and archive keep working), `split` / `variant` / `skip` (dimensions), `template` + `templateSig`, `marks`. Its id never changes, so links, marks and deliveries never break. |
| `rule` | the rulebook: `rule`, `why`, `weight` (must / should), scope fields that must all hold (`node` subtree, `role`, `template`, `dimension` + `value`, `entity`), `good` / `bad` examples, `check` + `param`. Without `project` it is the **own rulebook**, inherited by every project of the Scriptorium. |
| `unittemplate` | the inner shape of a kind of unit: `parts` (`{id, title, kind, words, minutes, note}`), role, targets. |

**Shared parts of sermon structures** (2026-12-20, [SCRIPTORIUM.md](SCRIPTORIUM.md) "Structures"): `project` (types `retreat`,
`roraty` beside `series`) and `node` also hold `intro`, `konspekt`, `readings`, `terms` (`{term, kind, says}`) and
`materials`; a project `kinds` and `topics`, a node `tags` (only for these listeners). They are read down the chain and
never copied. They do not enter the checks, the briefing or the print of a work.

Roles: new (must bring something), summary (brings nothing; recalls), introduction, transition, example /
application, exercise / review, conclusion — plus own roles of the project, each saying whether it must bring something
new, brings nothing new, or may. Spoken targets count 130 words a minute. Lengths more than 25 % off the target are
reported.

**Old projects** (a flat `outline`, no nodes) show their outline as a tree of virtual nodes; one click converts it
(`outlineToNodes`, headings → top nodes, texts → nodes under them). The outline itself is kept, and readers of
outlines (school programs, the old book print) read the tree through `projectOutline` once nodes exist.

## Dimensions and paths

A project declares dimensions (audience, level, viewpoint …), ordered or not. **Any node can split** by one
(`split`): its children carry `variant` — a value, or empty for the **shared core** read on every path. Splits nest (a
part split by audience, a section inside split again by viewpoint). A **path** (an edition) chooses one value per
dimension (`paths`; without paths: the first value of each) and reads as one linear work: through unsplit parts
unchanged, through each split part along its value (`linear`). Checks, the context of a unit, LaTeX and the MCP
briefing all work per path.

The **table** (`dimensionTable`) shows rows (the nodes of a tree level, or the values of a second dimension) ×
the values of a column dimension, filters for the others; a cell lists the nodes that stand specifically for that
value with their status, the shared core stands beside; a split without a child for a value is a **gap**, unless the
value is marked deliberately not needed (`skip`, with a note).

*Why not Cogita's axes and matrices:* they group entries by reference fields — good for an archive, but a work needs
order (reading order per path) and the shared core, which a reference axis cannot express. The table reuses the idea
(rows × columns × filters) on the tree.

## The knowledge of a work lives in Cogita

Persons, places, terms, ideas, motifs, objects, events are built with the Cogita schema machinery in a knowledge
base whose settings say **purpose: the knowledge of a work** — Nauka does not offer it as a course (it can be switched
back to learning at any time; nothing is deleted). Ready kinds: `templates/cogita/dzielo.json`. The Scriptorium reads
fields by their **role** (`cogita/schema.ts` `FIELD_ROLES`, `work/workKnowledge.ts`):

- `forms` (forms recognised in the text without a link), `forbidden` (forbidden synonyms / wrong forms),
  `preferred`, `definition`, `usage`, `description`; prerequisites are the usual „Kolejność nauki" fields
  (`prerequisite: "up"`);
- a **phase** is an entry with `phaseOf` (whose phase), `validFrom` / `validUntil` (a node or text of the work — the
  phase holds from the first place of `from` to the last of `until` on the path) and `storyFrom` / `storyUntil`.
  Wherever one writes, the description valid there is shown.

**Two-way links.** A text, plan point or node points at Cogita entries; a Cogita entry may point at texts and nodes
(Cogita knows `node` as a built-in kind) when its base lists the Scriptorium as a source (the work's settings offer to
add it). Visibility stays exactly as strict as before: targets are resolved only through stores the reader opened —
whoever cannot open the Scriptorium sees nothing of it, not even a title. An entry's page in Cogita shows "In the work":
where it is introduced, defined, exemplified, used and recalled, linking back.

## Introduced before used: marks

Occurrences have a role: `intro`, `def`, `ex`, `use`, `recall`. They come from

- the node (`marks`) — works before any prose;
- the Zapis of its text, in plan points and body: `[[Anna|@anna|intro]]` (without a role: used) — the parser keeps
  the role on the link (`library/libraryMarkup.ts` `splitMark`);
- unmarked mentions: a word of the text that is a form of an entry (label, preferred form, `forms`) counts as *used* —
  only for entries marked explicitly somewhere in the work.

The register (`registerOf`) orders them per path — node by node and, inside a node, **akapit by akapit**: every block of
the body (paragraph, heading, quote, list) is an akapit (`unitsOf`); a text that has only a plan counts its points.
An occurrence carries its akapit (`para`); a mark on the node, or a plan point beside a body, holds for the whole node.
A use before its introduction (`beforeIntro`) is a use in an earlier node, or in an earlier akapit of the same node;
inside the akapit that introduces a word the word may be used freely. The matrix entities × nodes shows them in
reading order.

## The course of the work (Przebieg)

The first tab of a work (`CourseView.tsx`, data `workCourse.ts`): the whole book from the chapters down to every akapit,
for the author of a very large book who must see the explanation step by step.

- **Rows** in reading order with the level's name, role, words and akapity, and under the title its key thought (or
  purpose). "Show down to": chapters, sub-chapters, paragraphs … or akapity; every row opens and closes on its own,
  and an open row can show its own akapity.
- **Words** at every place: introduced (green), defined, example, used, recalled; italic when recognised without a
  link; **red when used before it is introduced**, with where it is introduced. A closed row sums up its whole part
  ("Introduces 5: …", "Uses 12: …").
- **The summary on top**: counts per level, akapity, words, introduced words, places used too early — and "Next
  problem" walks through them one by one, opening the tree and scrolling to the akapit. "Only places with problems"
  filters.
- **The vocabulary beside** in the order the reader acquires it (where introduced, defined or not, uses, uses too
  early), the words used but never introduced on top. Clicking a word (anywhere) follows it through the work: a bar
  with its introduction, definition, uses and the uses too early; the tree shows only the parts where it occurs.
- Per path (edition), like everything else; the same rule as the checks, so the view and the report never disagree.

## Checks — a report, never a block

`work/workChecks.ts`, per path; every finding has the place (node, entity, rule), the message, **why** and the
**fix**, in the app's language: used before introduced · not introduced on this path (only in another version) ·
never introduced · introduced but never used · introduced twice · a prerequisite introduced later · no definition /
no example where a rule demands one · a phase not valid here · a forbidden synonym or form · a *new* node that
introduces nothing · a summary that introduces something or recalls what was never introduced · length far from the
target · no purpose / no role · a gap in the dimension table · template changed / parts missing · rule checks on the
wording (sentence length, max / min words, forbidden / required words, exactly one new thing) · an unresolved
citation · a quote that does not match the full text in the Library (where it is open). Explicit uses before the
introduction are *must*, unmarked ones *should*.

## Reviewing a structure (with the AI)

A structure often comes from an AI. The author reads it in **Przebieg** part by part — "Under each title" can show the
key thought, the purpose and what the part brings together — and gives every node a verdict (`review`): **accepted**,
**to revise**, **to remove** (or none yet). Each node has a **conversation** (`thread`): notes for the AI on the whole
node or on one akapit (`para`, 1-based; a speech-bubble beside each akapit starts one), replies, "settled", deletion of
one's own notes (`ReviewBox.tsx`). On top: how much is reviewed, the counts, "Next to review"; a filter shows only the
unreviewed, the parts to revise or remove, or those with open notes (with the way down to them).

The AI reads it over MCP: `get_work_review` (all verdicts and notes in reading order, filtered), `get_work_context`
(the node's `review` and `thread`, the verdict of the parts above in `chain`), the brief's `review` summary. It answers
in the `scriptorium` import: thread items with `"by": "ai"` and `"reply"` — **an import adds notes to the
conversation, it never replaces it** (`planScriptoriumImport`), and it leaves the verdict to the author. Guide:
`guide-work` §2a.

## Templates and cycles

A unit template gives the plan of a new text (`tpl-<part>` point ids) and its rules (rules with `template`). A
**cycle** (`cycleFrom`) makes N units in one save — numbered titles, every n-th a summary, optionally split by a
dimension (a head, the shared core and a variant per value) and with texts. Each node keeps the template's shape
(`templateSig`); a changed template is reported, and applying it again adds the missing parts to the plan without
losing anything.

## Context at hand

`work/workContext.ts` — the same for the app (beside the text editor) and the agent: purpose, role, synopsis, the
chain above, the synopses before and after, the neighbouring cells (the same place for other values), what is already
introduced on this path (and whether defined), what this unit must deliver, the rules in scope with their reasons, the
phases valid here, the open findings.

## LaTeX

`work/workLatex.ts` — the whole work along one path, one node's subtree, or one unit. Levels map to their command
(`\part` … `\paragraph`; what the class lacks moves down), class from `latexClass` (book; booklet = book on A5;
article; handout = compact article), labels `\label{n:<id>}`, summaries marked, glossary (terms with definition and
the page of their introduction), an index of persons / places / terms by kind built by hand (`\pageref`, no makeindex
run), sources from the Library, citation style notes or author–year, optional table of the dimensions. **Draft**:
role, purpose, synopsis framed under each heading, unwritten units as placeholders, findings as margin notes; **final**
is clean. The language of the document is the project's (`withLang`, babel). Standard packages only; pdflatex uses T1 + Latin Modern, lualatex fontspec (`iftex` in the shared preamble, so the old text and pulpit prints compile with lualatex too).

**Compiled for real** by `npm run app:work-tex` (`scripts/app-work-tex.mjs`, not in `app:check` — it needs pdflatex and lualatex in the PATH, e.g. MiKTeX): every document `app-work-check` produces — book pl/de/en final and draft, one chapter, handout, catechesis booklets, the sermon booklet, the split book, the article pl/de, the old text and pulpit prints — with pdflatex (twice) and lualatex; it fails on any error, undefined reference or missing glyph. 2026-11-15: 28 of 28.

## The agent over MCP

The browser that builds the Scriptorium's AI snapshot adds `works` (`work/workBrief.ts`): the rulebook with reasons,
the tree, templates, the knowledge (only from bases inside the same AI link), every occurrence, and per path the
reading order, first introductions, the findings and per-node context (rules, phases, what to deliver). The service
does not run checks: `get_work_briefing`, `get_work_context` and `get_work_checks` (AiMcp.Works.cs) filter what the
app computed, so the agent sees exactly the app's findings. 2026-12-06 (C49): the brief also carries the progress
(state, active, last change, balance — at each node, so 1 000 nodes stay small), the guide's step, the passage kinds,
the passages per node (with anchoring, check state, proposal), the sources and core vocabulary of the whole, and a
`sourceIndex` (each cited source resolved to its Library entry and work, a quote with its place). The briefing shows only
`passageCount` per node; `get_work_level` / `get_work_context` carry the passages; `get_work_progress` and
`get_work_sources` (AiMcp.Progress.cs) are new. Writing back follows the app's principle: the agent
prepares JSON in the `scriptorium` and `knowledge-base` formats, the owner reviews and imports; the guide
`guide-work` (`templates/cogita/dzielo-AI.md`) describes the workflow read rules → read the node's context → write →
self-check. No write tools: the content is sealed in the browser, and the reviewed import is the one path that keeps
it so.

**When the AI sees what** (2026-12-06, `aiAccess/aiAccess.ts`, `snapshotFormat.ts`): a collection's snapshot is built
right after the collection is created (`ensureAiSnapshot`, retried up to four times — the first try can come before the
new collection is synced), **right after every import** (Scriptorium, Library, Cogita: `store.refreshAiNow`; the
import report says it), 45 s after other writes, and when a writer first opens the collection in a tab (`aiCatchUp`)
if its snapshot is missing, stale or from an **older snapshot format**. The format travels in the stored stand
(`<mark>:f<SNAPSHOT_FORMAT>`); the service compares only the stand (`AiAccess.MarkBase`), the browser also the format.
Raise `SNAPSHOT_FORMAT` whenever the shape of a snapshot changes — `app-ai-snapshot-check.mjs` measures the shape and
fails until the format is raised (`--update-shape` records it). The work view shows the state on top ("AI sees the
state of 17:31", "changed since", "in an older form — being rebuilt", "not yet built", a failure with its reason) with
"Refresh for the AI now" (`AiSnapshotState.tsx`). Works that cannot be computed no longer vanish silently: the snapshot
carries `worksFailed` and `get_work_briefing` names the reason. "entries: 0, ready: false" over MCP meant: no snapshot
at all — the count comes from the uploaded snapshot, not from the database.

**Imports change only their own collection** (2026-12-06, `libraryJson.ts` `ImportBase.own/ownByKey`): an id or key that
belongs to another collection (a neighbour Scriptorium, a library) is never an "existing" entry to update — the entry is
new here, references by key still find it. A deleted collection leaves the tab at once (`deleteLibrary` →
`forgetLibrary`, also its device copy) and whenever the account's list no longer names it in an area it lists
(deleted elsewhere); a deleted entry's key is free (another entry with that key takes it over).

## In the app

A project opens as its work (`WorkView.tsx`, address `#/workspace/scriptorium/<lib>/<project>/<tab>/<node>`; since 2026-12-06 on **Przegląd**, see "The guided way"), with
the tabs **Struktura** (the tree per path or all versions, progress per level, add / move / indent / split / merge /
delete, the node panel with autosave, marks, "Write the text", "Apply the template" and the context box), **Tabela**
(the dimension table), **Pojęcia** (the register per entity and the matrix), **Reguły** (the work's rules and the own
rulebook), **Kontrola** (findings per path), **Szablony** (templates, changed units, the cycle generator), **Druk**
(LaTeX), **Ustawienia** (language, class, citation style, levels, dimensions, paths, own roles, knowledge bases — with
"add this Scriptorium as a source" of a base) and **Dane** (the old project fields and outline). The Scriptorium got the
tabs **Reguły** and **Szablony**; a text that belongs to a node shows "In the work" beside the editor. In Cogita: the
setting "What this base is for", the banner of a work's knowledge, Nauka hiding such bases (a button shows them), and
"In the work" on an entry's page (`cogita/WorkBox.tsx`).

## Decisions taken without the owner (product)

- A rule scoped to a value of a dimension ("for children") applies on every path that chooses it — also to the shared
  core children read on it — and nowhere else.
- The own rulebook is per Scriptorium (rules without a project); to reuse it elsewhere, export / import the rules.
- Unmarked mentions count only for entries marked somewhere; before the introduction they are *should*, not *must*.
- Old outlines are converted on request, not automatically.

## Verification (`app-work-check.mjs`, 137)

1. **Book** — 3 parts, 12 chapters, 60 sections; Anna as a child (ch. 1–4) and an adult (ch. 5–12) as two phases;
   a term introduced and defined in 2.1, used in 3.2, used too early in 1.3 (found, only that one); the summary at the
   end of part I recalls only earlier things (no finding; a summary recalling something later is reported); the adult
   phase in ch. 2 reported; a forbidden synonym found; the context of 2.3; the register of the term; LaTeX book with
   part → chapter → section, labels, glossary with page refs, index, summary marked, draft notes only in the draft,
   German when the work is German, one chapter alone.
2. **Catechesis** — 12 topics × children / youth / adults with a shared core: the youth path reports the term
   introduced only in the adults' version; the children-only rule fires only on the children path (also in the shared
   core); the table shows a gap and a "not needed" cell with its note; the youth booklet holds the youth and shared
   texts only, with the dimension overview.
3. **Split sub-part** — one line except chapter 7 (beginners / advanced) with 7.3 split by viewpoint: both paths read
   every other chapter; each path goes through its variants; the check follows each path (the beginners' path reports a
   use in ch. 8 of a term introduced only for the advanced).
4. **Sermon cycle** — 100 five-minute sermons (650 words) from one template, every tenth a recap; series rules (one
   new thought, ≤ 750 words) plus the own rulebook: no findings; the MCP data says that before sermon 37 33 thoughts are
   introduced and that the series rules and the rulebook apply; a changed template is reported on all 100 and applying
   it adds the new part. The brief stays small.
5. **Scholarly article** — author–year citations from the Library, the bibliography, an unresolved citation reported,
   a term without definition reported under the rule "every concept defined", a quote checked against the full text.
6. **Lessons and learning** — a school program's lessons are the same before and after converting its outline to a
   tree; Zapis links without a role are unchanged; the JSON of a work (nodes by @key, marks on Cogita entries by their
   lasting name, rules, templates) plans without a warning; `app-cogita-check`, `app-duty-check` (school),
   `app-library-check`, `app-tex-check`, `app-platform-check` stay green.
7. **Course of a liturgy book** — Mistagogy, History, Celebrating the Mass, Serving at Mass; chapters → sub-chapters →
   paragraphs → akapity: a term introduced in 3.1.1 ¶2 is reported in ¶1 of the same paragraph and, without a link, in
   1.2.1 ¶1 (with "introduced in 3.1.1 ¶2"); use and definition inside the introducing akapit are fine; chapters sum up
   what they introduce; the vocabulary in order of introduction; a word never introduced; plan points as akapity; the
   view rendered (chapters and sub-chapters shown, the problem count, the vocabulary).
