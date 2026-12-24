# Cogita — answer to „The common goal”, section 9

Written on 24 December 2026 by the Cogita session, against commit `06f91a85` plus the uncommitted working tree of that
day. Every statement about the code below was checked in the code; file and line references are to that state. Nothing
was built, migrated or committed for this answer.

---

## 1. What Cogita looks after right now

**Finished and committed by you, up to `06f91a85`:**

- The world map rebuild: one map (`worldmap/regions/MapView.tsx`), 3D (`worldmap/map3d/`), the box above the thing
  (`ui/above.ts`), the travel book, regions as chapters with one next step (`worldmap/model/chapters.ts`, `nextStep.ts`).
- The guardians challenge, which replaced attack and shields (`worldmap/model/challenge.ts`, `play/ChallengeRun.tsx`),
  and the people on the map with lock and bubble (`model/person.ts`).
- The laboratory workbench and the rebuilt lab screen (`pages/motion/bench/`, scene kits).
- Story player changes (bar in the sticky header, side columns, walkers).

**Half finished, uncommitted, in the same folder:**

- Your „motion order” (`documentation/world-map/MOTION-ORDER.md`): fixed rules M1–M9 for controls in the new
  `ui/moves.css`, W1–W9 for the world renderer. At the time of writing the working tree has 43 changed and 10 new files.
  The order is app-wide: besides Cogita and the map, it touches the shared kit (`ui/above.ts`, `ui/kit.css`,
  `ui/components.css`, `ui/Modal.tsx`, `ui/Segment.tsx`, new `ui/Switch.tsx`, `ui/WorkButton.tsx`, `ui/useMarker.ts`) and
  makes small control changes in other parts' screens (`chat/ChatKit.tsx`, `forms/FormFlow.tsx`, `forms/FormOffice.tsx`,
  `masses/MassOffice.tsx`, `registry/Kartoteka.tsx`, `library/LibraryView.tsx`, `library/liturgy/LiturgyHome.tsx`,
  `scriptorium/ScriptoriumView.tsx`, `scriptorium/work/WorkView.tsx`, `communities/CommunityView.tsx`,
  `areas/AreaPage.tsx`, `workspace/Workspace.tsx`).
- Your fresh feedback, not yet built:
  - **Story player:** a speed choice; the next recording opened about one second before the current one ends, so that
    there is no gap (the hook exists: `onNearEnd` in `cogita/media/storyAudio.ts`); „start from the beginning” at the
    top; the top bar without a gap; instead of „Czytaj / Słuchaj” and play only a pause control, shown only when there
    is something to hear.
  - **Map:** in the tower box three clear symbol choices and „More” as a symbol; paths drawn as soft suggestions, not
    sharp lines; a name hint for the tower nearest the centre; a selection that stays while zooming (one tap deselects,
    then zoom works as now); an invitation from Start or the next step („come here, I have something for you”).
  - **Guardians:** the questions asked in an arena of their own, in 3D, apart from the map, with guardian shapes that
    differ between one tower, a region and the whole centre.

**Still open from before:** the camera is not restored after the Help detour in the laboratory. Your proposals on
groups and on refreshing the Cogita workspace are waiting for your choice.

**Corrections to the table at the top.** Cogita looks after more than „knowledge bases, learning, world map, guardians”:

- stories, episodes and their player (`cogita/story/`, `cogita/episode/`, `cogita/media/`);
- laboratories (workbench, scene kits, lab screen);
- classes, lessons, contests and live sessions (`cogita/classes/`, `lesson/`, `contest/`, `follow/`, backend `Cogita/`);
- the world import format and its check, the world tools of the MCP, and the preview MCP for knowledge bases;
- two sections inside People & Groups' windows (`cogita/personSection.tsx`, `cogita/groupThings.ts`).

The main documents are also `COGITA-WORLD.md`, `cogita-world-concept.md`, `cogita-layers/`, `cogita-stories/`,
`cogita-workspaces/`, `scene-module*.md` and `LAB.md`. See point 5: that is a double in itself.

## 2. How it is built

1. A knowledge base is a library of kind `knowledge` in the one sealed store of migration 0064
   (`library/libraryStore.ts`): one sealed document per entry under the area key, old versions, incremental sync.
   Cogita is a class over that store (`CogitaLibrary`, `cogita/store.ts`). It shares the engine with the Library and
   the Scriptorium, but not their kinds.
2. Everything an author defines is an entry: kinds, own entries (`entity`), questions, and 27 document kinds
   (`cogita/kinds.ts:65`). Among them are flows (paths and stories), views (one of them is the world map), templates,
   revisions, worksheets (labs), episodes and media.
3. The world map is computed, never stored. Towers are the entries of the kinds the world view names
   (`worldmap/wmInput.ts:23`). Their place comes from prerequisites and tags. Chapters, the next step and the guardians
   are computed in `worldmap/model/`, and one map draws them, in 2D or 3D.
4. There are three levels. Towers test and repeat. A path leads to one tower and repeats nothing. A story spans
   several towers and says what it needs and what it introduces.
5. Progress is never stored in the base. It goes into sealed batches (`app.learn_batch`) for the learner and for the
   answers area, and the browser computes knowness, levels and credits from them.
6. Content comes mostly by JSON import (`recreatio.cogita.course`, `cogita/json.ts`). A lasting name (one with „/”) is
   kept inside the sealed entry as `_ref`, and merged entries carry the old names as `_refs`. So an improved file
   changes the same entries. The same check runs on the service for assistants (`ImportCheck.js`).
7. Inside a base, and towards the Library and the Scriptorium, references are UUIDs. Towards another base they are text,
   `@@handle:@name`, resolved through `settings.worlds`. Backlinks are computed in the browser.
8. Sessions (live, lesson, task, contest, temporary) are one service table with a sealed event stream. A game is the
   one place where the service reads plain data, and only while it runs.
9. Media are sealed 4 MiB pieces, played through a service worker (`cogita/media/mediaStore.ts`). The story player has
   two channels (narration and music) and text timed to the sound (`media/storyAudio.ts`, `story/sync.ts`,
   `story/Karaoke.tsx`).
10. Whoever reads the area reads the base. An AI reads only through an explicit link, from a snapshot that a writer's
    browser builds.

## 3. How I see the goal

**What is right.** One home per thing. Information stays where it arises. Overviews are computed, not kept. The person
window stores nothing. A class is a group. One table says where things live. One player. I would sign all of it. Most
of it matches how Cogita already works: progress lives in batches and is computed, the map is computed, imports are
reviewed before they save.

**My strongest objection: computed overviews will silently show less than there is, and that breaks trust.** The goal
asks for overviews („when did we last have contact”, „where I spoke about this”, one search over everything). It also
says that nothing is readable on the service. Together this means that every overview is a join done in one browser,
over what that browser has opened. Today that join quietly returns less than there is:

- The way back (`library/refIndex.ts`) only covers the stores this tab has loaded (`loadedStores()`,
  `libraryStore.ts:1452`; used in `cogita/EntityEditor.tsx:569`). An entry whose Library is not open shows „nothing
  points here”.
- The Library import drops a reference it cannot resolve and only warns (`library/libraryJson.ts:263–282`).
- Finding another base by its handle opens every readable base in turn (`cogita/worlds.ts` `findWorld`).

You will not notice a missing feature. You will notice an answer that looks complete and is not, and after the second
time you stop trusting the app. So I would add one rule to section 2. **Every computed overview says what it looked at
and what it did not**, for example „The Library ‘Kazania’ was not opened. Open it to include it”, and loading the rest
is one button. Rule 2's sealed cache should also be designed once, as a sealed copy on the device that can be thrown
away and rebuilt. Each part should not invent its own. Cogita's world index (`cogita/worldIndex.ts`) is already one
such cache.

**Second objection, about Cogita itself: „notes about people belong to Cogita” is right for the store and wrong for
Cogita's code.** Cogita's code is a learning engine. It treats every library of kind `knowledge` as something to learn
from: the frontend compares a kind with `'knowledge'` 58 times, in 35 files. Among them are the Nauka list, the Scriptorium lens
(`scriptorium/lens.ts`, all readable bases), Ctrl K, the page-module pickers and the world index keeper
(`libraryStore.ts:883, 999`). On the service, AI links that follow their area take every such library
(`Library/AiAccess.cs:97`).

A new `purpose` in the sealed settings, made like `purpose: 'work'`, can only be enforced by remembering it in each of
those places, and the service can enforce nothing. `purpose: 'work'` is soft on purpose: Nauka still offers learning
from it on request (COGITA.md §14.0). For private notes, „soft” is not enough.

My proposal is the same store engine (0064) and the same entry and kind code, but **a library kind of its own** (for
example `people`). The person window opens it with Cogita's entry code on purpose. Every learning list skips it by
default, because each one asks for `knowledge`. The service leaves it out of AI links, because its allow-list names
`books`, `writing`, `knowledge` and `liturgy`. This keeps decision §8: it is not a new structure, it is one more value
in an existing column, like `writing` (0124) and `liturgy` (0139). The cost is one readable word: the service learns
that this account keeps a notes collection, how many entries it has and when they change. That says nothing about any
one person.

**Too big: a new common address for five things.** Do not build one. Works and knowledge already share one id space:
every entry of the Library, the Scriptorium and Cogita is a row of `app.library_entry` with a UUID, and
`LibraryStore.get` finds it across stores (`libraryStore.ts:316–326`). Persons have `person:` / `seat:` / `link:` plus
an id (`people/refs.ts`). The smallest common address is therefore **`<thing>:<uuid>`, with an optional place**
(verse, bar, second):

- Entries stay bare UUIDs, as they are today.
- People & Groups adds the prefixes it lacks (`contact:`, an appointment).
- `@name` and `@@handle:@name` stay what they are: names for import and export, and between bases.

Nothing that works needs rewriting.

**Wrong: „the direction follows the kind of thing (a work points at knowledge)” (4.1).** Both directions exist, and
they mean different things:

- A text says what it is about (`about`, text → knowledge).
- A knowledge entry names its source (`{work, locator}`, knowledge → work).
- A „Wejście z Biblioteki” (`cogita/anchors.ts`) says „this work is explained here, from this entry” (knowledge →
  work, shown in the Library as „W Wiedzy”).

The rule should be: **a connection is stored in the thing whose author makes the claim. Its word says what it means,
and the way back is computed.** Then the sentence in COGITA.md §2.1 goes, and nothing else has to change.

**Doing differently: the seven questions.** „Ucz się” from one of your seven questions should open the first tower of
that question that you have not yet conquered. That is your own rule „always exactly one next step”
(`MAP-USE-ORDER.md` §2.6), and it needs no new address for „several towers”.

**One player, yes, but not by declaring Cogita's the one.** Sermons built their own on 20–23 December (point 5).

## 4. Where it contradicts my documents or what is built

| The goal says | What I found | Places |
|---|---|---|
| 4.1: COGITA.md says the Library points only at itself | True of the document, and already false in the code. The text kind has a field „Knowledge entries” (`about`), and the store looks into knowledge bases by id. The document must change, not the code | `COGITA.md:36`; `library/libraryKinds.ts:911`; `library/libraryStore.ts:322` |
| 6.3.2: an address that opens the world at one tower is needed | **It exists since 22 December:** `#/workspace/learn/<base>/swiat[/<view>]/wieza/<id>`. It also takes a lasting name, resolved through `byImportRef`. A name with „/” must be percent-encoded (`@zs%2Ft%2Fkrzyz`, since each segment is decoded). I have not tested it with a name. It names the base by its UUID, so it stays valid as long as improved versions are imported into the same base | `ui/stage/stageModel.ts:133–162`; `worldmap/WorldScreen.tsx:62`; `worldmap/WorldLandscape.tsx:1370, 1407`; `routes.ts:258–261` |
| 6.3.2: the page of an entry lists what points at it | True, but only from the stores loaded in this tab (see point 3) | `cogita/EntityEditor.tsx:520–569` |
| 6.3.2: 648 texts carry `about: ["@zs/t/krzyz"]` | **Today's Library import would lose these links.** It resolves `@name` only within the Library and its peers, and peers exclude knowledge bases. An unresolved reference is dropped with the warning `refNotFound`. The Scriptorium import resolves through its lens, but a plain `@zs/t/krzyz` takes the first readable base that has this name. A test copy of „Ze skarbca” would make the result depend on order. Neither import understands `@@ze-skarbca:@…` in a field, and the reference index does not either | `library/libraryJson.ts:263–282`; `library/libraryStore.ts:272–285, 343–347`; `scriptorium/scriptoriumJson.ts:393–400`; `scriptorium/lens.ts` `entryRefIn`; `library/refIndex.ts:60, 77–80` |
| 6.3.1: improved versions are imported over it | With `"wholeWorld": true`, the import removes every entry of the base that the file neither names nor points at. It does not know what Library texts point at. A tower that is renamed or dropped breaks texts silently. The preview lists the removals and lets you untick them, so rule 9 holds, but it does not say who depends on them | `cogita/json.ts:597–669` |
| 6.3.4: never by itself a copy for an AI | Confirmed as a real danger for exactly this design. An AI link follows every new library of its area, and new links follow by default. The personal area is offered as „Tylko ja” in the AI connections. A notes base there would be copied on the next write | `Library/AiAccess.cs:90–111`; `aiAccess/AiConnections.tsx:111, 368`; `aiAccess/aiAccess.ts` `libraryWritten` |
| 6.3.4: „Forget” removes an entry with all old versions | Needed and not there. Every save keeps the old version, and a deletion keeps the last envelope. There are also copies the service never sees: the sealed copy on each device, kept world copies, AI snapshots (expired AI links are kept 30 more days), and the database backups. „Forget” can reach the first ones, never the backups | `0109_cogita.sql:27–38`; `Library/Library.cs:652–667`; `Library/AiAccess.cs:51, 245–257` |
| 6.3.4: it lies in my own area, so nobody can be let in | Membership is refused. I found no such guard for role links or AI links. People & Groups should check this | `Areas/Area.Members.cs:385–396`; `Roles/Roles.Invites.cs`; `Library/AiAccess.cs` |
| 6.3.6: a class is a group; Cogita has no list of people of its own | The second half is true: the roster is computed from the role and the seats. The first half is not true yet. Cogita makes its own classes (an area of kind `class`, role Uczniowie, an intake sealed only for the creator, a 365-day link). This is way 5 in PEOPLE-AND-GROUPS §4.1 | `cogita/classes/classes.ts:136–190` |
| 4.5: Memory never gets anything of learning | Consistent, but note that the person window already shows a person's *learning* (from `learn_batch`). There will be two Cogita sections in one window, and they must stay apart | `cogita/personSection.tsx`; `Areas/Where.cs:275` |
| 6.4: the table of keepers | `ui/` (the kit, `moves.css`, `above.ts`) has no keeper, and the motion order is changing it right now | working tree |
| COGITA.md itself | Outdated in places: „the interface is Polish only” (§1), and „this file is the only Cogita document” (its own header) | `COGITA.md:5, 16` |

## 5. Doubles in my part that the text does not name

1. **Three backlink indexes:**
   - `LibraryStore.backlinks` (`libraryStore.ts:455`);
   - Cogita's field index (`cogita/schema.ts:1125`, used by `lib.backlinks`, `store.ts:732`);
   - `library/refIndex.ts`.

   The entry page merges two of them by hand. The goal names only the last.
2. **Two models of text timed to sound:**
   - `cogita/story/sync.ts`: spans and WebVTT;
   - `scriptorium/sermons/transcript.ts`: SRT, VTT, „[12:30]” and Whisper JSON, built on 20 December.
3. **Several players:**
   - Cogita: `media/MediaPlayer.tsx`, `media/storyAudio.ts`, `story/Karaoke.tsx`;
   - sermons: `scriptorium/SermonParts.tsx` (`MediaPlayer`), `sermons/playerBus.ts`, `sermons/SermonPlayer.tsx`
     (23 December);
   - also `chat/mediaPlayer.ts`, `library/MusicFiles.tsx` and `pages/presentation/PresentationView.tsx`.

   The storage below them is already one: sermons use `mediaStore.ts` and `fileLimit.ts`. The models are close.
   `playerBus.play(delivery, from, to)` is the same as a story clip `[from, to)` of one long recording.
4. **„This work is about this knowledge” is stored in three places:**
   - `about` in the text;
   - `anchor` documents in the base;
   - `marks` on Scriptorium nodes (COGITA.md §14.0).

   Each has a reason, but without one word per meaning they will drift.
5. **Notes about one person:** `people/notesDoc.ts`, the note in the contact, the note in the register, and now the
   proposed Cogita entry. That makes four unless the move is one way, with a preview and a button.
6. **Two names for a whole base:** the UUID in every address, and the handle in `@@handle:`. The handle is sealed in
   the settings, nothing enforces that it is unique, and resolving it opens every base.
7. **„audience” means three things:**
   - the three accesses (`Audience.cs`);
   - whom a world is built for (`settings.audience`, free text);
   - the `audience` tags of a text (`libraryKinds.ts:909`).

   Goal 4.3 adds a fourth sense: „for whom a text is”.
8. **„Memory”:** `cogita/memoryBase.ts` already means the in-memory store of the preview MCP. Choose another code word
   for the notes collection.
9. **Two ways to make a class:** Cogita's (point 4), beside the school class (0134).
10. **Cogita's own documents:** COGITA.md (2 624 lines) beside the other sets listed in point 1, each with SPEC, DESIGN,
    DECISIONS and SUMMARY, and 197 files under `world-map/`, many of them round reports.

## 6. Readable columns

Only the tables Cogita uses. The shared library tables are listed for what Cogita puts into them.

| Table: columns | Why the service needs them | What someone could conclude | Can it be sealed? |
|---|---|---|---|
| `library`: `area_id`, `kind`, `created_at`, `updated_at`, `area_rule_at` | Rights, which engine, AI allow-list, sync | That an area keeps a knowledge base, and when it works on it | `kind` must stay readable, and must for a notes collection (point 3). The times could be coarsened |
| `library_entry`: `id`, `library_id`, `version`, `epoch`, `created_at`, `updated_at`, `deleted_at` | Sync, version conflicts (409), tombstones | How big a world is and the rhythm of work. In a notes collection: how many people, and when you wrote about them | Not without a new sync. The times could be coarsened |
| `library_entry`: `kind` (`entity` or one of 27 document kinds) | I found no place where the service decides by the entry kind of a knowledge base. The browser sorts by it before opening | The make-up of a world: number of questions, stories, labs, feedback | **Yes for the notes collection** (one constant kind). For worlds, at the price of opening every envelope before sorting |
| `library_entry`: `written_by_account_id` | Who wrote, for rights and the signed record | Who works on which base | Needed while signing works this way |
| `library_entry`: `published_*`, `public_*` | Nothing any more. Since 22 October nothing writes them, the code only clears them | **Rows from before may still hold readable copies**, until „Stare kopie publikacji” withdraws them | Clear them. You could count the rows that still hold one, by a query you run yourself |
| `library_entry_version`: `kind`, `written_at`, `written_by_account_id` | Restore, history | The editing history | „Forget” must delete these rows |
| `library_file`: `size`, `created_at`, `public_*` | Quota, pieces | The length of recordings, when media were added | Size could be padded |
| `learn_batch`: `library_id`, `area_id`, `holder_role_id`, `holder_access_id`, `kind`, `area_epoch`, `created_at` | Delivery to the learner and to the answers area, the teacher's progress, the person window | Who learns what, where, when and how often, and when someone tested at a tower (`run`) | `kind` could become one value (except the anonymous `flags` / `counts`). The holder is needed for delivery |
| `learn_due`: `holder`, `library_id`, `due_at`, `due_count` | The reminder „Powtórka czeka” without keys (`Notifications/Notify.cs:650`) | Each learner's learning schedule | **Possibly the whole table can go.** Notifications already only wake the device, which could compute what is due from its sealed batches. Worth a test |
| `cogita_session`: `area_id`, `library_id`, `kind`, `state`, `host_role_id`, `join_code`, `join_sha256`, `ends_at`, `join_until`, `join_round`, times | Joining, expiry, who hosts | When a class met and for how long | `title` is already sealed. `page_path` (which page hosts it) is only stored and returned, so it is probably sealable. Check whether joiners without a key need it |
| `cogita_session_event`: `kind`, `author_role_id`, `author_person_id`, `author_access_id`, `created_at`, `plain` | Order, rights, the author check. `plain` for game triggers and the contest limit | Who answered when. In contests also which question number (`contestApi.ts:219, 229`) | The contest's `plain` could be sealed to the host, since `cogita_contest_entrant` already enforces the limit of 30 |
| `cogita_session_key`: `access_id`, `sealed_by_role_id`, `sealed_at` | Key delivery to seats | Which seat took part | Needed |
| `cogita_game_state` (`rules_json`, `state_json`); `cogita_game_position` (`player`, `team`, `lat`, `lon`, `accuracy`, `at`) | Triggers checked on the service while a game runs (decision J2) | **Real positions of people, often children, during a game.** The strongest readable data in Cogita | Deleted at the end (`Cogita.Game.cs:315, 571`; `Cogita.Session.cs:609`), but a backup taken during a game keeps them. The alternative is triggers checked in the host's browser, with the service only relaying sealed positions. This costs robustness when the host's connection fails |
| `cogita_contest_entrant`: `participant` (hash), `joined_at`, `removed_at`, `posted` | The limit of 30 and of 260 events | How many took part | Fine |
| `cogita_session_temporary`: `host_sha256`, `module_id` | A session without an owner, for at most 2 h | Which page module ran a game | Fine, deleted with the session |
| `form_step`: `learn_library_id`, `learn_revision_id`, `learn_threshold` | The step „Naucz się” in a form (People & Groups' table) | That a form requires a given base | Probably sealable into the form's sealed definition |
| `library_save_stage`: `account`, `library`, `items`, `bytes` | Large imports, kept 1 h | That someone imported a lot | Fine |

## 7. Where a new case needs code today

Things that are already data: which kinds are towers (the world view), tags, conquest levels, generators, interactive
drawings, scene kits and lab kits. The 13 question types are code on purpose (rule 4).

The three places that matter:

1. **Everything a world can say goes through the import code.** A new thing in a world means code in many places:
   guardian words, a person's welcome line, chapters, the three ways after a story. The places are the document kinds
   (`cogita/kinds.ts:65`), the planner (`cogita/json.ts`), `WHOLE_WORLD_DOCS`, the export, the AI snapshot
   (`aiAccess/aiSnapshot.ts`), the world checks, the server-side check bundle, the regenerated `ImportFormats.json`,
   and the MCP guide texts. *What would make it data:* one description per document kind (its fields, which of them
   are references, which are lasting names, what „whole world” removes). The planner, the check, the format text and
   the guide would all be generated from it. The format texts are already generated (`frontend/scripts/
   import-formats.mjs`), so the step is to let the planner read the same description. What a guardian *does* stays
   code.
2. **Kinds of sessions.** They are a closed list in the database (`ck_cogita_session_kind`, changed by migrations 0144
   and 0146), in `cogita/live.ts`, and in code per kind on the service. So every new way of learning together needed a
   migration. *What would make it data:* the service needs only a few facts: lifetime, who may create (readers or
   writers), the participant limit, and whether plain events are allowed. Make those a small rule per session, and
   let the kind be a free word, as event kinds already are (`0109_cogita.sql:216`). The screens stay code.
3. **The look and the words of the world.** The map's words and figures are fixed in code and locale files: „Zdobądź”,
   guardians, tower and lab buildings, guardian shapes, path colour (`PATH_ORANGE`), grass. They are the same for a
   catechesis world for children and for „Ze skarbca”. Your current feedback (three symbols, shapes per tower, region
   and centre) will add more of them. *What would make it data:* a small `look` in the world settings with named
   choices the import can set (a set of figures, a set of words chosen by key from the locale files, a path style),
   never free CSS. By rule 4, only when a second real world needs a different one.

## 8. What Cogita needs from the other two, and what they must not touch

**From Library & Scriptorium:**

- **Before your archive import:** the Library and Scriptorium imports resolve knowledge names (`@name` and
  `@@handle:@name`) into UUIDs. They fail loudly instead of dropping a reference. A name that exists in two readable
  bases is an error, not a guess. Texts should write `@@ze-skarbca:@zs/t/krzyz`, which is unambiguous.
- „Gotowe” and „Nowa wersja” keep the entry's id. That is already the plan („finished is a state, not a copy”), and it
  is what keeps every `about` link alive.
- The seven questions name their towers. Their „Ucz się” uses the tower address from point 4.
- A way to load a library *for backlinks only, on request* (from the tower's „More”), and `kind` allow-lists that stay
  explicit, so that a new library kind is opt-in.
- Point 6.4, the keeper of the player: **I agree in part.**
  - The storage layer (`mediaStore.ts`, `mediaSeal.ts`, `fileLimit.ts`, `mediaOffline.ts`, `media-sw.js`) is shared
    already. It could move to a neutral place (`core/media/`) with Library & Scriptorium as keeper.
  - The playback (`storyAudio.ts`, `sync.ts`, `Karaoke.tsx`, `listenModel.ts`) stays with Cogita until your current
    player feedback (speed, preload, gapless) is done. Then one player is built from both, with an agreed interface,
    and Library & Scriptorium keeps it. Neither side changes how these are called before then.

**From People & Groups:**

- The person window calls Cogita through three functions: the entry for these person references; add a note; what
  points at these people. People & Groups provides the references (including a new `contact:` kind) and keeps „same /
  not the same”. Cogita never stores the pairs.
- Guards for the personal area: no role link, and no AI link that would take in the notes collection. The service's
  AI allow-list must not gain the new kind.
- The group blueprint makes classes. Cogita then only attaches a base to a group (the key `base-<id>` it uses today)
  and keeps sessions, lessons and progress. Cogita's own class creation (`classes.ts`) retires. The intake sealed only
  for the creator (PEOPLE-AND-GROUPS §2.1, co-teachers cannot see progress) must be fixed there.
- Search (Ctrl K) calls Cogita's search per base. The menu keeps two entries, Wiedza and Nauka, unless you decide
  otherwise.

**For both: „Forget”** is a new deletion in `Library/Library.cs`: remove the versions, and leave a tombstone without
kind or exact times. Library & Scriptorium keeps the file, People & Groups and Cogita use it.

**Must not be touched without asking Cogita:**

- lasting names: `_ref` and `_refs` in entry data, the „/” rule (`cogita/json.ts:531`), `byImportRef`;
- the `@@handle:@name` form, `settings.handle` and `settings.worlds`;
- `ImportCheck.js`, `ImportFormats.json` and the MCP texts: never by hand, always regenerated;
- the world index (`worldindex` documents, the format of `worldIndex.ts`);
- the meaning of `learn_batch` and `learn_due` and the holder names `r:` / `s:` (mirrored in `people/refs.ts`
  `refOfHolder`);
- the words of the tower address (`WORLD_WORDS`, `stageModel.ts:133`): texts will depend on them;
- the piece format of media (`mediaSeal.ts`, 4 MiB pieces): sermons depend on it too;
- `cogita/personSection.tsx` and `cogita/groupThings.ts`: they sit in People & Groups' windows, but they are Cogita's.

## 9. A sensible first step

**„The tower knows who points at it.”** It is small, it is useful on its own, and it should come before your archive
import.

1. A pure Cogita function: what points at these entries. It runs over the reference index, together with the list of
   readable libraries that were *not* loaded.
2. In the tower's „More”: „Where I spoke about this”, the texts with their place, newest first, each one a link. It
   says plainly when a library is not loaded, and offers to load it.
3. In the whole-world import preview: a tower that texts point at is kept by default, with the note „17 texts point
   here”. This is the same rule that already keeps what the file points at. You can still untick it.
4. The tower address is documented, with „copy address” in „More”, and checked with an encoded lasting name.

**What must come before it:**

- Your map orders (MAP-USE, GUARDIANS, MOTION) finished and committed, because the box and „More” are changing now.
- „Ze skarbca” imported into its final base. UUIDs live as long as you always import into the same base.
- Library & Scriptorium's import change (point 8). Without it the links are lost before anything can show them.

**Risks:**

- The index over 689 long texts on a phone. It is computed once per change, but on request only. It must be measured.
- The same lasting names in several bases: test copies, class sub-worlds.
- A „wholeWorld” import made before this step lands.

**Migration:** none. **Rough effort:** Cogita's part about 1–1.5 days with its checks. The import change on the
Library & Scriptorium side is about half a day.

**The second step, for planning:** the notes collection. It would need one migration (the new library kind in
`ck_library_kind`). It also needs the service's allow-lists, „Forget”, the three-function interface, and moving
today's notes with a preview. That is about 4–6 days across the three parts, after your decision below.

**Your open question (may an AI ever read the notes?), technically:**

- **„Never, technically impossible.”** The service refuses the kind in AI links (including following the area), the
  browser's snapshot builder refuses it, and the MCP never lists it. This needs the separate kind, because only then
  can the service enforce it. No assistant can ever help with these notes, which also makes rule 8 easy to keep.
  „Impossible” holds as long as the program the browser loads is honest (your own 5.3).
- **„Closed, but I can open it once.”** A separate link only for this collection: short (hours), never „whole area”,
  made only from the collection itself, after you type a confirmation. While requests run, the service can read the
  snapshot. At expiry the service must delete it at once (today expired links stay 30 days). What the assistant has
  read has left the app, and its provider may keep it. That part cannot be undone. This also needs the separate kind.

## 10. Folder

Cogita works in the same folder as the others, `C:\Users\AKM.LAPTOP-AKM\recreatio`, on `main`, uncommitted. You
commit. There is no copy, no worktree and no branch. The motion order in progress has changed one-line controls in
other parts' screens (point 1). The other sessions should read those files again before editing them.
