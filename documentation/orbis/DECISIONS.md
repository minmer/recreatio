# Orbis: decisions

One line of reasoning each. **(P)** = the owner should confirm it. The proposals of the order itself are built as written and listed in REPORT.md.

## Parts and names

- **D1 View ids stay** (`library`, `knowledge`, `learn` …). They are stored in link aims, QR codes, language settings and MCP addresses.
- **D2 New addresses are an additional way in** (`#/workspace/cogita/<part>/…`), built only by navigation; `viewPath` keeps the old form, because older apps do not know the new one. (P)
- **D3 The switch for Orbis was per device** while it was being built. Taken out when Orbis was finished (2026-12-29). To hide Orbis again, undo the commit "Orbis: the switch is gone".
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

- **D60 The review log has a key of its own**, one per epoch, sealed with the area key and, for a link that may review, in a review part beside its snapshot. Records under the key of the single link would be lost with the link and unreadable for read-only members. Details: REVIEW-LOG.md.
- **D61 Reservations by blind label:** the service sees an HMAC of the target, grants it once and learns nothing about the content.
- **D62 Reservations run out** (48 hours, waiting for import 30 days), so a broken agent never blocks an area for ever. (P)
- **D63 Agents read Orbis in the same JSON they write**, region by region, through one new read tool; all present tools stay unchanged.
- **D64 A link gets a new key C after somebody left.** The weakness (since 0126, all snapshots): C lies under the area key of the epoch in
  which the link was made and was never changed. Whoever left while holding that area key can open C, and with C every snapshot and text
  made LATER, if they get at the stored bytes (a copy of the database; the service itself gives them nothing). The smallest safe fix, built:
  no upload under a C older than the area's epoch; the first leader who opens the app wraps a new C under the same link secret; the old C is
  kept for reading until everything is made anew. Existing connections go on without any step, because their secret does not change. It is not
  a full answer for somebody who led the area and copied the link: for them the link is made anew. And today no code raises the epoch of
  an area, so the rule waits for the day when leaving changes the area key; until then the weakness is the same for the content itself.
- **D65 Nothing of a tool call reaches the log of the service**, in code and not by a setting: the library that runs the tools writes the
  message of every expected refusal, and those repeat the caller's words. The price: a fault is looked up by its kind and trace number only.
- **D66 A check without the fingerprint of what was read is not taken.** Otherwise an old reading would count as a check of the new content.
- **D67 The service is not told which layer builds on which Lexicon.** The browser keeps the list sealed and asks for the marks separately.
  The mark of a review part therefore carries only a digest. (P)

## Working

- **D30 A local check guards every start of the service** (a hook of Claude Code on the owner's computer): only with a LocalDB in the same command. It holds for the main session and all agents.

**D70 Public things and hidden references.** Orbis and the new Lexicon kinds refuse a reference from something everybody reads into something not everybody reads. In all collections that exist today it is only a warning in the preview and beside the reference: refusing it would stop imports that work today, and nothing secret leaks by it (the visitor meets a closed door, not the content).

**D71 The new formats appear in the AI access only when the switch goes.** Until then the lists of formats of the service stay as they are; the documents of Orbis are already recognised by the website.

**D72 An unknown mistake never counts as right for winning**, however many groups share the loss. For a known mistake the author's loss per group holds: at most 10 percent is right for that group. How well a group is known stays as in the order (4.2). Otherwise one wrong answer to a question on 20 groups would win 20 groups.

**D73 An answer on a tower's own learning path never wins this tower**, also not by finding again a moment that an earlier answer brought. And nothing is won by the moment while all groups of the tower are below 10 percent.

**D74 Stored heights and covers hold for one state of every layer beneath**, not only of the next one. Learners compute what no longer holds themselves until the author has looked; they cannot store it, and waiting for the author would show wrong values. (P)

**D75 The heights of such a world are computed while opening, the covers in the background.** Heights need only the skeletons (about 0.2 s for 100,000 towers), and a map that jumps later would be worse. (P)

**D76 A win by the moment waits until the questions of all answers are known.** It is given then as of the last answer, if the tower still stands by it. A win can never be taken back, so it must not come from half of the answers.

**D77 An older state of the service is a fault, not a new truth.** Whoever wrote on it would give out numbers a second time, and old answers would hang on new questions. After a real restore of the database somebody has to decide which state counts; Orbis does not do that by itself.

**D78 Every entry names its collection inside its seal and must do so.** There were no real Orbis worlds yet, so nothing has to be read without it.

**D79 Without an account answers lie unsealed in this browser**, as today: there is no key that would not lie beside them.

**D80 A tower that has nothing left to ask does not fall and is not due.** Its value stays as it was won; it says "nothing to ask here any more".

**D81 Removing a region** is refused like removing a tower when something outside still uses one of its towers; otherwise the first line of the preview says how many towers and questions go. What a document empties (`needs: []`, `covers: {}`) is shown as "removes", with the names.

**D82 Knowledge bases that are no Lexicon keep every choice of today.** Section 6 of the order is about new references of the Lexicon and of Orbis. A Lexicon (only the ready-made kinds `lexicon/…`) is no longer offered a Scriptorium as a source, nor texts as the target of a field; every other base is, also a world that took the ready-made kinds beside its own. What a Lexicon names already stays.

**D83 The language of a text is said, not guessed.** An import writes over a text only in the same language. For a new text the language of the document holds, then that of the base. A text that is already here has the language of its own mark, then the one its base sets; if nobody has said it, it counts only when its words leave no doubt, else it is kept as `und` beside the new one, with a warning. The language a document sets never says anything about texts that were here before.

**D84 After a restored backup somebody decides, once.** A restored database is noticed because the world entry and the last save this device knows are asked for by name; asking only for what changed since would show nothing. Until somebody decides, learning goes on with the newer copy and nothing is saved, also not on a world above the layer concerned. Whoever may write sees how many towers and questions would be missing, can take the newer copy out as JSON first (regions that are not whole on the device are named), and then takes the state of the service after a question. Whoever only reads can go on with the state of the service in one step. The answers of the learners are never touched. Numbers are never given twice: the highest ones of the lost state stay with the device's copy and are written with its next save, `state` counts on above the lost one, and the world notes two numbers: `lost`, the highest state somebody saw and gave up, and `restored`, that one or the state the service had reached by then, whichever is higher. A device whose own state still belongs to what the service has follows by itself up to `restored`; one whose last save the service never had follows only up to `lost`, otherwise its author is asked too. So a second author with another lost state is told although the first has saved often, and nobody else is told anything. A tower imported again after that is a new one, and earlier answers do not hang on it.
  - *A copy goes only for a real no.* Only 403, 404 and 410 say that a world is not there or not for this person. Signed out (401), a fault of the service and no network may pass: they get a sentence of their own and "again", and nothing is dropped. A copy that is newer than the service, or that carries the numbers of a lost state, never goes by a refusal at all. If the world is missing while its area is still open to the account (deleted, or made after the backup), the copy stays, the start page lists it as "only on this device" for whoever may write there, and its page offers it as JSON and to remove it. What nobody opened for 60 days is still tidied away with all other copies of this browser.
  - *Answers go again.* Answers and wins sent between the backup and the restoring exist only on the devices. After every complete reading of everything, what the device holds and the service did not name goes into the waiting place again under its old ids. Everything is read once more when a layer is behind or its `restored` rose, when the newest batch the device knows is missing at the service (this also covers a world nobody changed), and every two weeks as before. **There is no way today for a learner to delete answers**; the service deletes them only with the person, the seat or the collection, and then there is nobody left to send them. Whoever builds such a deletion has to leave a mark at the service, and `sendLost` (`store/learner.ts`) has to ask for it; otherwise the devices would bring the answers back.
  - **Limit, for the owner to know:** a device that never saw the lost state cannot know which numbers were given out there. If it saves before somebody with the newer copy has decided, its new towers and questions get numbers that the lost ones had as well, and answers given to the lost ones then count for the new ones. The app cannot notice this. After restoring a backup the author with the newest state should therefore open the world first and decide, before anybody saves on it.
