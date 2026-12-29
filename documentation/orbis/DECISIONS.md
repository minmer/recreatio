# Orbis: decisions

One line of reasoning each. **(P)** = the owner should confirm it. The proposals of the order itself are built as written and listed in REPORT.md.

## Parts and names

- **D1 View ids stay** (`library`, `knowledge`, `learn` …). They are stored in link aims, QR codes, language settings and MCP addresses.
- **D2 New addresses are an additional way in** (`#/workspace/cogita/<part>/…`), built only by navigation; `viewPath` keeps the old form, because older apps do not know the new one. (P)
- **D3 The switch for Orbis is per device**, on "This device", shown only to the operator. It hides, it does not protect: the code is public anyway.
- **D4 `app.view.learn` keeps its words for pupils**; "Earlier worlds" is a name of its own, used where the full menu stands.

- **D5 Bibliotheca, Lexicon, Scriptorium and Cantorium are extended, none is rebuilt** (facts: reading/lexicon-ai.md). Bibliotheca and Scriptorium already have layers of any depth ("circles") that only add, with a base that knows nothing; the Cantorium stands on them. The Lexicon's kinds are data, so term, person, place, event and thought fit in; it lacks layers of any depth, values per language and the rule for definitions, which are additions, not another structure. A rebuild would cost every address, answer and format of the running worlds and would not carry the new model any better.
- **D6 Lexicon layers stand on `sources` and additions**, not on "home/joined": that code allows one level only and forbids what a layer must be able to do.

- **D7 Names in running text.** Polish says "w części Bibliotheca / Lexicon", German "im Lexicon", "Scriptorium" everywhere. The ordinary word for one collection stays (Library, Bibliothek, biblioteka); only the part of the app is called Bibliotheca. (P)
- **D8 Bare or unknown `cogita/…` addresses show the start of the workspace.** `cogita/lexicon/earlier/…` is written back to `learn/…` in the address bar, because the map of the earlier worlds reads its own address.

## Storage

- **D10 Index as entries, content as sealed files.** Entries are atomic but uncompressed, at most 4 MiB, and every old version stays in the database for ever; files are compressed, can be kept on the device and cost no history.
- **D11 No new seal and no new AAD.** Files and entries of Orbis are sealed exactly as today, so nothing existing changes and no key is handled anew. What a file is, is checked by its hash in the sealed index.
- **D12 The limit of 50,000 entries in the order is out of date** (200,000 since 0166). The design would not need either: 100,000 towers make about 1,100 entries.
- **D13 Several Orbis layers per area** are allowed, because a world on another world is a collection of its own.
- **D14 Numbers inside, names outside.** An answer has to find its question after a renaming.
- **D15 Answers go only to the learner's own area.** Otherwise the owner of a public base could see from an answer in which private world it was given.
- **D16 One counter per layer for everything inside a tower, and it never falls.** With counters inside the content, taking an import back would give a number a second time, and old answers would hang on a new question.
- **D17 The world entry is part of every save.** Its version is the lock: of two devices saving at once, one is refused as a whole.
- **D18 After an answer that got lost on the way (saved or not is unknown) no file is deleted**, because the entries may already name it; `sweep` clears up later, never younger than a day.
- **D19 Deleting a whole layer takes the answers to its questions with it**, as with every collection today (a foreign key says so). Its numbers never come back, so nothing could use the answers again. A removed tower or a question leaves them stored. (P)
- **D9 Entries never move out of a layer**, not even into another one.

## Core

- **D20 Partly right without a mistake table** loses that share of the unknown loss: `min(1, 2/n) × (1 − right)`. Fully wrong and fully right are its two ends. (P)
- **D21 Covers count the question as a whole:** right 1, partly right its share, wrong 0.
- **D22 Dates count down to the last moment** at which the threshold still holds, found on the exact sum to the millisecond.
- **D23 A win stores until when it held.** If the author changes shares later, the tower falls at the later of the two dates, so nobody loses it through the change.
  More exactly: that date counts until the first later answer that lowers a group of the tower; otherwise wrong answers could never fell it.
- **D24 A computed share below 0.1 percent ends there**; what the author wrote always stays. Otherwise long chains of covers make endless lists. (P)
- **D25 33.3 percent means a third** (also sixths, sevenths …): the share itself is evened out, because a tolerance in the sum would move every date.
- **D26 One wrong answer is one correction**, however many groups it concerns. A group that stood at 100 percent at the start counts as right until it is missed in the round. (P)
- **D27 Arena:** start at the deepest question, then climb 1, 2, 4 … storeys, always with more influence; after a mistake, or when nothing higher brings more, from the bottom again. Groups that covers have brought to 100 percent are left out; at the end they are asked only in towers not yet won. (P)
- **D28 Repetition** counts only what groups that are due gain. A question that also touches groups never asked comes only if a due group has no other.
- **D29 Tree:** a group is "shown" when it stands at 100 percent, or when its last own answer was right and it still stands above 10. The repetition inside the tree may ask groups never asked before, because the order limits only repetitions started elsewhere. (P)

## Layers and places

- **D40 A question must test at least one group of the tower it stands in** (`stray-question`). Direct groups in other towers are welcome beside it. Without this rule no region could be computed without opening all the others. (P)
- **D41 References are counted only downwards.** So a base looks and computes the same whatever lies above it.
- **D42 If the base closes a circle later**, the entrance of the upper layer that takes part in it is left out and reported to its author. Nothing is deleted.
- **D43 Places:** land is laid from the inside out, towers without prerequisites lean towards the coast, the others stand near what they need. A full region gets a further circle; nothing ever moves in its own layer.
- **D44 Base before upper layer:** if the base puts something where an upper layer has built, the upper layer's region or tower is shown at the nearest free place, in that upper world only; nothing is stored. So towers of the base never move, additions may. (P)
- **D45 Groups that lost their last independent question** because something below is gone do not count for winning until the author has repaired it.
- **D46 Import goes region by region.** Computing 800,000 questions in one go works (33 to 40 s) but needs 2.2 GB of memory.

## Import

- **D50 A list item named alone keeps its place.** Otherwise correcting one question would move it to the front.
- **D51 Lists without names (needs, groups of a question, covers, mistakes, rests) are replaced as a whole** when they are given.
- **D52 Removing something its own layer still uses is an error; something a layer above uses is a warning.** The author may do it anyway; the layer above is told on opening.
- **D53 A content file that cannot be read stops the import**, because what nobody can see could get lost.
- **D54 Unknown fields are a warning with the nearest known name; computed or misplaced fields are errors.**

## Review log and AI access

- **D60 The review log has a key of its own**, one per epoch, sealed with the area key and, for a link that may review, in its snapshot. Records under the key of the single link would be lost with the link and unreadable for read-only members. Details: REVIEW-LOG.md.
- **D61 Reservations by blind label:** the service sees an HMAC of the target, grants it once and learns nothing about the content.
- **D62 Reservations run out** (48 hours, waiting for import 30 days), so a broken agent never blocks an area for ever. (P)
- **D63 Agents read Orbis in the same JSON they write**, region by region, through one new read tool; all present tools stay unchanged.

## Working

- **D30 A local check guards every start of the service** (a hook of Claude Code on the owner's computer): only with a LocalDB in the same command. It holds for the main session and all agents.

**D70 Public things and hidden references.** Orbis and the new Lexicon kinds refuse a reference from something everybody reads into something not everybody reads. In all collections that exist today it is only a warning in the preview and beside the reference: refusing it would stop imports that work today, and nothing secret leaks by it (the visitor meets a closed door, not the content).

**D71 The new formats appear in the AI access only when the switch goes.** Until then the lists of formats of the service stay as they are; the documents of Orbis are already recognised by the website.
