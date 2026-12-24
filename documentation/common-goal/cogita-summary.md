# Cogita and the common goal: summary

Short form of `cogita.md` in the same folder, which has the full answer with file and line references. Checked against
commit `06f91a85` and the uncommitted working tree of 24 December 2026.

## What Cogita looks after

- **Finished and committed:**
  - the world map rebuild: one map, 3D, the box above the thing, travel book, chapters and one next step;
  - the guardians challenge, which replaced attack and shields;
  - people on the map with lock and bubble;
  - the laboratory workbench and lab screen;
  - story player changes.
- **In progress, uncommitted, same folder (`main`):**
  - The owner's „motion order”: fixed movement rules for every control (`ui/moves.css`) and for the world renderer.
    It is app-wide: it changes the shared UI kit and makes one-line control edits in chat, forms, Masses, register,
    Library, Scriptorium and communities screens. Other sessions should read those files again before editing them.
  - Owner feedback queued for the story player: speed choice, the next recording opened about 1 s early so there is no
    gap, „start again” at the top, no gap above the top bar, only a pause control and only when there is sound.
  - Owner feedback queued for the map: three symbol choices in the tower box, soft paths, a name hint at the centre
    tower, a selection that stays while zooming, an invitation from the next step.
  - Owner feedback queued for the guardians: an arena in 3D apart from the map, with guardian shapes for tower,
    region and centre.
- **Open:** the camera is not restored after the lab Help detour. The proposals on groups and on a Cogita workspace
  refresh wait for the owner.
- **Also Cogita's**, missing from the table in the goal:
  - stories and their player;
  - labs;
  - classes, lessons, contests and live sessions;
  - the world import format and its check;
  - the world tools of the MCP;
  - two sections in the person and group windows.

## How it is built

A knowledge base is a library of kind `knowledge` in the one sealed store that the Library and the Scriptorium also
use: one sealed document per entry, old versions, sync. Kinds, entries, questions and 27 kinds of documents (paths,
stories, views, labs, media) are all entries. The world map is computed from the base, never stored. Towers test,
paths lead to one tower, stories span several. Progress is kept in sealed batches outside the base and computed in the
browser.

Content comes by JSON import. Lasting names (with „/”) stay inside the sealed entry, so an improved file updates the
same entries. References are UUIDs. Between bases they are written as `@@handle:@name`.

## Judgement

The goal is right: one home per thing, overviews computed, nothing stored twice.

**Strongest objection: computed overviews will quietly show less than there is.** Because nothing is readable on the
service, every overview is a join in one browser over what it has opened. Today:

- the way back („what points here”) covers only libraries loaded in the tab;
- the Library import drops a reference it cannot resolve and only warns.

An answer that looks complete and is not destroys trust. **Proposed rule:** every overview says what it did not look
at, and loading the rest is one button. Design the allowed sealed cache once, for all parts.

**On notes about people:** right for the store, wrong for Cogita's code. Cogita treats every `knowledge` library as
something to learn from, in 35 frontend files, and AI links that follow their area take every such library. A
`purpose` setting would be sealed, so it can only be remembered, never enforced. **Proposal:** the same store with
**its own library kind**. Learning lists skip it by default, and the service can keep it out of AI links. The cost is
one readable word: „this account has a notes collection”.

**Also:**

- No new common address is needed. Entries already share one UUID space, and people have `person:` / `seat:` / `link:`
  ids. Use `<thing>:<uuid>` plus an optional place, and add only the missing prefixes (`contact:`, appointment).
- „The direction follows the kind” is wrong. „This text is about this tower” and „this fact comes from this book” point
  in opposite directions and mean different things. The rule should be: the thing whose author makes the claim stores
  the connection.
- „Ucz się” from one of the seven questions should open the first unconquered tower of that question. That is the
  owner's own one-next-step rule, and it needs no new address.

## Statements in the goal that are not quite true

- **The tower address** (6.3.2) **already exists**: `#/workspace/learn/<base>/swiat/wieza/<id>`. It accepts a lasting
  name too, percent-encoded because of the „/”; that is untested. It stays valid only if improved versions are always
  imported into the same base.
- **The 648 `about` links would be lost by today's Library import.** It cannot resolve names of knowledge entries and
  drops them. The Scriptorium import resolves them, but a plain `@zs/t/krzyz` takes whichever readable base has that
  name first. Texts should use `@@ze-skarbca:@zs/t/krzyz`, and both imports must understand it.
- **„Improved versions over it”:** a whole-world import removes towers the file no longer names. It does not know that
  texts point at them.
- **„Never by itself to an AI”:** the danger is real today. AI links follow every new library of their area, and the
  personal area („Tylko ja”) can be connected to an AI.
- **„Forget”:** every save keeps old versions, and a deletion keeps the last envelope. Device copies, AI snapshots
  (kept 30 days after expiry) and database backups hold more. „Forget” can reach all except backups.
- **„A class is a group”:** not yet. Cogita still makes its own classes (an area of kind `class` with its own role,
  intake and link). It has no list of people of its own.
- **COGITA.md §2.1** („the Library points only at itself”) is already contradicted by the code, not only by the goal.
- The keeper table has no keeper for `ui/`, which the motion order is changing now.

## Doubles not named in the goal

- three backlink indexes;
- two timed-text models (story sync and sermon transcript);
- at least five players (story, sermon, chat, music, presentation), over storage that is already shared;
- three ways to say „this work is about this knowledge” (`about`, „Wejścia z Biblioteki”, Scriptorium marks);
- four places for notes about a person, if the move is not one way;
- „audience” meaning three things;
- „memory” already naming the preview store;
- two ways to make a class;
- Cogita's documentation spread over six sets.

## Readable columns (main ones)

| Where | What the service sees | Risk | Sealable? |
|---|---|---|---|
| entries | id, base, version, times; kind (27 document kinds) | the size and make-up of a world; in a notes collection, how many people and when | the kind: yes for notes |
| old public copies | plaintext from before 22 October, if never withdrawn | real content | clear them |
| learning batches | who, which base, which area, when, what kind | who learns what and when | partly |
| due times | each learner's next due time | learning schedule | maybe drop the table: devices could compute it |
| sessions and events | area, base, host, page, times; contests: who answered which question | who met and answered when | page and contest fields probably |
| game positions | GPS of players while a game runs (deleted at the end) | positions of children | only by checking triggers in the host's browser |

## Where a new case needs code

1. Everything a world can say goes through the import code in about eight places. Make it one description per
   document kind, from which the check, the format text and the guide are generated.
2. Session kinds are a closed list in the database, so each new kind needed a migration. Keep a few rules per session
   and make the kind a free word.
3. The look and the words of the world are fixed in code. Give the world settings a small set of named choices, once
   a second real world needs it.

## What Cogita needs, and what others must not touch

- **From Library & Scriptorium:**
  - knowledge names resolved at import, loudly, before the archive import;
  - entry ids kept by „Gotowe” and „Nowa wersja”;
  - loading a library on request for backlinks;
  - the player storage moved to a neutral place now; playback merged only after the owner's current player feedback
    is done.
- **From People & Groups:**
  - three calls from the person window (entry for these people, add a note, what points at them);
  - guards so that the personal area never gives a link or an AI link to the notes;
  - the group blueprint replacing Cogita's own class creation;
  - Ctrl K calling Cogita's search.
- **Both:** a „Forget” that deletes old versions.
- **Do not touch without Cogita:**
  - lasting names (`_ref` / `_refs`) and the `@@handle:@name` form;
  - the import check and the format files, which are only ever regenerated;
  - the world index;
  - the meaning of the learning tables and the holder names `r:` / `s:`;
  - the words of the tower address;
  - the media piece format;
  - Cogita's sections inside the person and group windows.

## Proposed first step: „the tower knows who points at it”

- „Where I spoke about this” in the tower's „More”, saying plainly when a library was not loaded.
- The whole-world import keeps, by default, a tower that texts point at, and says how many do.
- The tower address documented, with a „copy address” button.

**Before it:** the current map orders finished and committed; „Ze skarbca” in its final base; the import change by
Library & Scriptorium. **Risks:** speed on phones with 689 long texts; the same lasting names in several bases.
**Migration:** none. **Effort:** about 1–1.5 days for Cogita and half a day for Library & Scriptorium.

**Next, for planning:** the notes collection. It needs one migration (the new library kind), „Forget”, the guards, and
moving today's notes with a preview. That is about 4–6 days over the three parts.

## Questions for the owner

1. Notes about people as their own library kind (one readable word) instead of a sealed `purpose`?
2. An AI and the notes:
   - **never:** enforced by the service and the browser;
   - **open once:** a short link for this collection only, deleted at expiry, but what the AI read has left the app.
3. Split the player keeper: storage to Library & Scriptorium now, playback after the current feedback?
4. Should texts point at towers as `@@ze-skarbca:@…`, with „Ze skarbca” always imported into the same base?
5. Game positions: keep the exception, or check triggers in the host's browser at some cost in robustness?
6. May the first step come before the archive import, and Cogita's own class creation retire once the blueprint
   exists?
