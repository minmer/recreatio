# The common goal: one app in which everything has its place

**This text goes unchanged to three Claude Codes** that work on this repository at the same time, so that all three know
the same:

| Called here | Looks after | Main documents |
|---|---|---|
| **People & Groups** | areas, roles, links, communities, person window and group window, contacts, SMS, calendar, forms, sign-in | `documentation/PEOPLE-AND-GROUPS.md` |
| **Library & Scriptorium** | Library, Scriptorium, sermons, music | `one-place-before-import.md` and `music-task.md`, both still drafts (6.2) |
| **Cogita** | knowledge bases, learning, world map, guardians | `documentation/COGITA.md`, `documentation/world-map/` |

**Build nothing from this text yet: no code, no migration.** Finish what you are in the middle of, as ordered. Then read
this, compare it with your part, and answer section 9. I bring the three answers together. After that each of you gets
its own task, and the three tasks will fit together.

I want your judgement, not your agreement. Where something here is wrong, too big, or already solved better, say so.
**Decided is only what stands in section 8. Everything else is a proposal for you to test.** Statements about the code
were checked on 24 December 2026 at commit `06f91a85`. If one is not true, tell me.

---

## 1. What I want

I do many things at once: parish, school, groups, sermons, books, music. I cannot keep in my head where something is and
who is who. The app should carry that for me, and I must be able to trust it.

**Three situations that must work:**

1. **Remembering.** On 25 December a text message arrives from a man I know by name. We last wrote on his name day. I no
   longer know who he is or what it was about. One tap on his name, and I see: in one line who he is to me; when we last
   had contact, and about what; the appointment we had; his groups; what I wrote down about him. I do not search in five
   places, and nobody but me can see it.
2. **Organising.** I make a new class. I say what kind of group it is and what it is called. Its roles, its place under
   the school, its chat and its calendar are there and fit together. I have not thought about areas, roles or keys. When
   I want to see who does what in this class, I see that and nothing else.
3. **Finding.** „Why does the priest kiss the altar? I explained that once.” There is one place to look, and it plays me
   the passage.

**What follows from them:**

- I always know where something is, and where something new belongs.
- Everything is connected, and nothing exists twice.
- A slightly different situation does not need a programmer.
- I can always see who can read something, and why. What is private stays private, in the future too: nobody may be able
  to work out anything about a person from the database.
- The workspace is clearly laid out. Areas and roles carry everything but stay in the background. When something is
  wrong, I can look there and see why.

## 2. The rules

They decide whenever something is unclear.

1. **One job per part, one home per thing.** A thing is stored once. Everywhere else it is shown or pointed at. Before
   you add a field, kind, view, list, player or page, look for what already does that job, and extend it.
2. **Information stays where it arises.** An appointment stays in the calendar, a message in its conversation, an answer
   in its form. An overview is computed, never kept. If computing is too slow, a sealed cache is allowed that can be
   thrown away and built again at any time.
3. **A new situation is new data, not new code.** Kinds, fields, words, templates, stages and the names of connections
   are data that I change in the app or by JSON import. Nothing in the code knows a concrete group, class, feast or
   connection. (You have this rule already: PEOPLE-AND-GROUPS §13.4, MAP-USE-ORDER §2.)
4. **But no construction kit for everything.** Behaviour stays code: sealing, rights, sending, playing, repeating. Make
   something general only when at least two real cases of today need it.
5. **The backbone is strict, and nobody has to look after it.** Areas, roles, certificates and keys are made and kept
   right by the app. In daily work I never edit them. They become visible when I ask „why?”.
6. **Not everything at once.** One view answers one question.
7. **What the service does not need, it cannot read.**
8. **Nothing about a person arises by itself.** No profile, no score, no judgement, no text about a person written by an
   AI. There is only what I write, and what lies in its own place anyway.
9. **Nothing old breaks.** Addresses, files and imports keep working. No script deletes, moves, merges or publishes my
   data. Where cleaning up is needed, the app offers it with a preview, and I press the button.

## 3. What each part is for

| Part | Its job | Lives here | Does not live here |
|---|---|---|---|
| **Recreatio** (groups, contacts, calendar, Masses, bookings, forms, chat, register, pages) | Organise life together: who, when, where, who may do what | Of a person: name, ways to reach them, roles, groups, dates, consents | What I know or think about someone; works; anything to learn |
| **Scriptorium** | The workshop: what I am building or changing | Plans, drafts, works in progress, new versions, open points | Copies of finished things |
| **Library** | The shelf: what is finished and can be used, mine and others' | Books, sermons with recordings, booklets, articles, explanations, all music, quotations | Drafts, notes to improve |
| **Cogita** | What one knows: connected, remembered, learned | Knowledge, questions, paths; also my private notes about people | The finished works; it points at them |

For anything new, ask in this order: Does it organise who, when, where? *Recreatio.* Am I still working on it?
*Scriptorium.* Is it finished, to be used? *Library.* Is it knowledge, to be connected, remembered or learned? *Cogita.*

| Example | Home |
|---|---|
| The organist's telephone number; the date of the rehearsal | Recreatio |
| That the organist studied in Rome and prefers Bach | Cogita, my private notes about people |
| Next Sunday's sermon | Scriptorium |
| Last Sunday's sermon with its recording | Library |
| The musical: plan, scenes, what is still missing | Scriptorium |
| Its scores, practice recordings, a hymn by someone else | Library |
| What „anamnesis” means | Cogita |

This table should exist **once** in the code, and feed the help page „Gdzie co jest”, the import formats and the MCP
instructions. My assistants write most imports; that is how new doubles come in.

---

## 4. How it fits together

### 4.1 Five things, and connections between them

| Thing | What it is | Home | Its variants are data (exists today) |
|---|---|---|---|
| **Person** | one human, however he came in: contact, account, personal link, form entry | Recreatio | |
| **Group** | people with something in common: a class, the confirmation candidates, Oaza, a choir. Technically always an area | Recreatio | area kinds, community blueprints |
| **Event** | something with a time: Mass, lesson, meeting, visit | calendar | appointment schemes |
| **Work** | something written or composed, mine or others' | Scriptorium, then Library | text types, work templates |
| **Knowledge** | something I know or want to know | Cogita | Cogita kinds |

Conversations, forms, tasks, pages and files always belong to one of these, mostly to a group.

**A connection** says how two of them belong together: „mother of”, „organist of”, „preached at”, „is about”.

- Its word is data. I type a new one, together with its way back („child of”). It can carry a date, and a place in the
  target: a verse, a bar, a second.
- It is stored **once**, inside the sealed content of the thing that points. It never becomes a readable row in the
  database, except where the service needs it to do its work (rights, delivery).
- The way back is computed in the browser, from what this reader can open. `library/refIndex.ts` does this for Library,
  Scriptorium and Cogita; `people/where.ts` with `people/sections.ts` does it for persons.

Today there are several ways to point: `@name` and `@@handle:@name` in works and knowledge, `person:` / `seat:` /
`link:` + id in `people/refs.ts`, `about`, `materials.ref`, ids inside documents. **My question to you: what is the
smallest common address with which any of the five things can point at any other, without rewriting what works?**

One documented rule changes with the new line: COGITA.md §2.1 says that the Library points only at itself. Finished texts
now stand in the Library and point at knowledge. So the direction has to follow the kind of thing (a work points at
knowledge), not the place where it stands.

### 4.2 A person

- **Recreatio keeps** what is needed to reach people and to organise, and „the same person” / „not the same”.
- **Cogita keeps** what I know: one line „who is this to me”, dated notes, connections to other people and things. As
  little as possible.
- **The person window shows** both, and the traces: messages, conversations, appointments, form entries and notes, newest
  first, each read from its own place. The window itself stores nothing.
- It opens from **every** place where a name or a number stands.

How far this is from situation 1 today:

| Needed | Today |
|---|---|
| A window that collects everything | Exists since 24 December, with eight sections that the modules register themselves. A good base |
| Opens from a text message, a contact, the register | No. `phone/` and `registry/` do not use `PersonName`; an SMS leads only to the contact card |
| Knows a contact | No. `people/refs.ts` has person, seat and link |
| „When did we last have contact, about what” | No common view by time |
| An appointment with someone who has no account | Not possible. `calendar/PeoplePicker.tsx` offers only the people of the group. Such a private „with whom” should lie sealed inside the appointment; `calendar_presence` stays for those who must be there |
| The appointment appears at the person | No. „Next meeting” looks only at form entries and tasks |
| One place for notes | Three: `people/notesDoc.ts`, the note in the contact, the note in the register |

### 4.3 A group

- **Made from a blueprint:** its kind, its roles and what they may do, its place in the tree, chat, calendar, forms, page,
  and a knowledge base if it learns. One step makes all of it, coherent, or nothing. A blueprint is data, and I can save
  any group I have as a new one.
- **One way instead of several.** PEOPLE-AND-GROUPS §4.1 counts the ways a group arises. Three of them make a class, and
  they do not know each other.
- **„Who does what”** is a view of its own: the roles of this group and the people in them, nothing else. There I say
  „she leads from now on” or „he has left”; the app does the rest with roles, links and keys.
- Three things look alike and stay apart: **the group** (Oaza 2026/27, with its people and dates) in Recreatio; **its
  history**, what one should still know in ten years, as knowledge in Cogita; and **for whom a text is** („for
  confirmation candidates”), a word on the text.

### 4.4 Works

- Finished is a **state, not a copy**. „Gotowe” takes a text from the workshop to the shelf. „Nowa wersja” opens a working
  copy inside the same entry, while the finished version stays in use.
- Three marks are never mixed: **finished** (where it stands), **read by me** (whether it may go public), **area** (who
  reads it).
- All music, mine and others', lives in the Library only. A work in the Scriptorium points at its score.
- A work points at the knowledge it speaks about. Neither copies the other.

### 4.5 Knowledge: one engine, two uses

- **Learning**: worlds with towers, paths, stories and guardians.
- **Memory**: my private notes about people.

Both use the same store, entries, kinds, connections and search. Memory never gets anything of learning: no map, tower,
guardian, question, review, course, class or contest.

### 4.6 The workspace

Today my menu has 20 entries. „Obszary”, „Wspólnoty” and „Role” are three doors to the same thing. The search (Ctrl K)
finds groups, modules, pages, conversations and the contents of open libraries, but no people, contacts or appointments.

| Block | What stands there |
|---|---|
| **Today** | Start, Kalendarz, Rozmowy, SMS |
| **People** | **Osoby**: one list, contacts and everyone from my groups. **Grupy**: instead of Obszary, Wspólnoty and Role |
| **Parish** | Msze, Rezerwacje, Kartoteka, Formularze, Strony |
| **My work** | Skryptorium (I build), Biblioteka (I use), Wiedza and Nauka (I know, I learn) |
| **Settings** | Moduły, Adresy, everything technical |

- One search over everything I can read: people, groups, events, works, knowledge.
- Areas, roles, links and keys stand behind the gear of the group they belong to („Settings → Access and keys”, built on
  24 December).
- Someone who leads nothing sees only what he needs, as now.

---

## 5. Who can read what, and why

### 5.1 How it is today

- **Sealed in the browser** under the key of the area (AES-256-GCM), so that the service keeps only an envelope: texts,
  books, notes and files of Library and Scriptorium, all Cogita entries, conversations, contacts, the SMS archive, form
  answers, households, names of people.
- **A public area is public.** Its key is published, and everyone can read what lies there.
- **An AI access** reads a sealed copy that the browser makes. The service opens it only while a request with the link
  runs.

### 5.2 Gaps

| | Gap | Target |
|---|---|---|
| 1 | **Sign-in.** At every sign-in the browser sends the service the password key, and that key alone opens `master_key_sealed`, and with it everything of the account. At registration the service even makes the master key and the first role's keys (`core/session.ts`; `Identity/Auth.cs:116, 211`; S7 in PEOPLE-AND-GROUPS, given to nobody so far). A stolen database shows no content, but whoever controls the running service could open everything the account can open | The service never receives anything that opens content. For example: two keys derived from the password, one to sign in, one to open, and the second never leaves the browser; a new master key, made in the browser, once for every existing account |
| 2 | **The future.** Contents lie under AES-256. The keys to them lie in RSA envelopes (`key_grant.sealed_blob`), beside the public halves. Migration 0037 explains why a copied database could one day be opened there, and prepared `sealed_held`. It was never connected (TRANSFER.md) | RSA only for handing a key over. Afterwards it is sealed symmetrically, and the RSA envelope goes |
| 3 | **Readable words.** For example `area.name`, `calendar.title` and `description`, `resource.name`, `invitation.label`. A group's name alone can already say something about a person | Every readable column has a reason. What the service does not need gets sealed |
| 4 | **The web of relations.** Who holds which role, who is pinned to which appointment (`calendar_presence`), who wrote when, who said yes or no (`task_presence`), where a player stands while a game runs (`cogita_game_position`). Only ids, times and places, but whoever knows one id can conclude a lot | Keep only what rights and delivery need |
| 5 | **Files on pages** (`page_image`) are stored openly, even on a sealed page | Sealed, wherever the page is |
| 6 | **Deleted is not gone.** A deleted entry keeps its last envelope as an old version (`TombstoneSql` in `Library/Library.cs`), until the whole library is deleted | For notes about people: a final „forget” |
| 7 | **An AI access to a whole area** takes in every new base by itself (`FollowAreaAsync`). The service cannot know what a base is for, because its settings are sealed | A base about people is never taken in by itself |

### 5.3 The target

**A copy of the database, today's or one kept for twenty years, tells nobody anything about a person: no content, no name,
no meaning. And the running service never holds a key.** Honestly said: whoever can change the program that the browser
loads can read along from then on. So the code, and the way it is published, belong to what we protect.

**And I can see it.** Every thing says in one line who reads it and why: „Only you”, „The 14 people of Oaza, because it
lies in this group”, „Everyone, because this area is public”. One function for the whole app (`audienceWords` in
`library/LibraryAreaBox.tsx` is a small beginning). On request the chain behind it: person, role, group, key, since when,
given by whom.

---

## 6. What this means for each of you

### 6.1 People & Groups

You are already going in this direction: person window, group window, „Grupy”, „daily work never shows keys”, the signed
record. New or changed:

1. The person window opens from SMS, contacts, register, Masses and bookings. A contact becomes something that can be
   joined with the other entries of the same person.
2. A view by time comes first in the window. Every module delivers: what happened with this person, when, in one line.
3. An appointment can name anyone I know, privately.
4. The note about a person moves to Cogita (4.5). My decision 1 (§13.1) stays in what matters: only its maker can read
   it. „Same” and „not the same” stay with you.
5. One blueprint for every group, classes included, and the view „who does what”. How much of your Phase 3 could come
   earlier?
6. „Who reads this, and why” for the whole app, and the menu (4.6).
7. Proposed as yours, because you know roles and keys best: gaps 1 to 4.

### 6.2 Library & Scriptorium

1. `one-place-before-import.md` is your **draft** (you get it, and `music-task.md`, separately): the line between Library
   and Scriptorium moves from „by whom” to „finished or being built”. Do not build it before your own task comes. If you
   have already begun, stop at a clean point and tell me how far you are. Tell me now what you think of it.
2. **My archive waits for this.** It is ready: 689 texts since 2017, 252 recordings (2.2 GB), and the world for
   Cogita. Before the import comes only what changes the data: finished or not, the index of my seven questions, open
   points, recordings stored in small pieces, scores as Library entries. Everything else can follow.
3. `music-task.md` is built in the Library, not in the Scriptorium.
4. Phase 5 of your draft (notes about people) goes to Cogita and People & Groups.

### 6.3 Cogita: what I am going to do, concretely

You are changing the map and building the guardians. Nothing here changes those orders. This is what will be built on
your part, so that you can plan for it:

1. **The world „Ze skarbca”.** I import it with the format `recreatio.cogita.course`, handle `ze-skarbca`: 27 towers in 6
   regions, 931 slides, 917 questions, 30 paths, 3 stories. It passes today's import check. Improved versions will be
   imported over it.
2. **Texts point at towers.** 648 of my 689 texts carry `about: ["@zs/t/krzyz"]` and the like. So the lasting names of
   entries must survive every rebuild. I need two things from you: an **address that opens the world at one tower** and
   stays valid; and at a tower the way back, „where I spoke about this”. The page of an entry already lists what points
   at it; the map does not.
3. **My seven questions.** The Library gets an index of seven questions, such as „What happens at Mass?”. Each names its
   towers. „Ucz się” leads from the question into the world, and back again. The index is not a copy of your regions, and
   the world does not copy the texts.
4. **A private base about people.** A new `purpose` beside `work` (`cogita/store.ts`).
   - One entry per person: one line „who is this to me”, dated notes, connections in my own words, and the entries of
     Recreatio it belongs to. The kinds are data, as in every base.
   - It lies in my own area („Tylko ja”), so nobody can be let in.
   - I read and write it in the person window and at the contact, without opening Cogita. So People & Groups needs a
     small interface from you: the entry for this person; add a note; what points at this person.
   - It appears nowhere in learning (4.5). It never gets a world index (`worldIndexKeeper.ts`), never by itself a copy
     for an AI (`aiAccess/aiAccess.ts` makes them today; see section 8), is never public, never shared, never moved as a
     whole.
   - „Forget” removes an entry with all its old versions.
5. **Your player and your timing will serve sermons and music too:** `cogita/media/` (player, pieces, offline copies) and
   `cogita/story/sync.ts` with `Karaoke.tsx`. One player and one model of timed text for the whole app. Tell the others
   before you change how these are called.
6. **A class is a group** like every other. Cogita adds learning and progress, and has no list of people of its own.

### 6.4 Places that more than one of you touches

The keeper decides there. The others ask first, or say what they need.

| Place | Proposed keeper |
|---|---|
| `core/`, `backend/Kernel`, `backend/Api/Identity`; `people/`; `shell/` with menu and search | People & Groups |
| `library/libraryStore.ts`, `refIndex.ts`, `libraryMarkup.ts` (one store under Library, Scriptorium and Cogita) | Library & Scriptorium |
| `cogita/media/`, `cogita/story/sync.ts`, `Karaoke.tsx` | Library & Scriptorium, because the largest change comes from there. Cogita, do you agree? |
| `ImportFormats.json`, `ImportCheck.js`, MCP texts | Nobody edits them by hand. Whoever comes second generates them again |
| Migrations | Say the number before you write the file. The last one is 0150 |

## 7. While you work at the same time

- Stay in your part. In someone else's file only small, targeted changes, after reading it again.
- No large renaming and no tidying across the parts.
- When a step is done, give me a commit message that names your part and what changed.
- If you see that another part is building the same thing as you, stop and tell me.

## 8. Decided, and open

**Decided:**

- Finished things live in the Library; the Scriptorium is where one builds.
- Music has one home, not two.
- Every part has a clearly described job.
- Recreatio keeps only the necessary data about a person. Notes about people belong to Cogita, not to a new structure.
- No double structures. As general as possible, so that a slightly different case needs no code.
- Areas and roles are the foundation and stay in the background. Making a class gives it its roles by itself.
- What is private is encrypted in the database, and it is always clear who can read what, and why.
- No podcast feed.
- My earlier decisions stand, above all PEOPLE-AND-GROUPS §13. Where this text changes one, it says so.

**Open; I decide this myself. Tell me only what each answer would mean technically:**

- May an AI access ever read my notes about people? Either never, technically impossible. Or closed, but I can open it for
  a single occasion.

## 9. What I need from you now

1. **What do you look after right now**, in plain words? What is finished, half finished, not yet pushed? Correct the
   table at the top if it is wrong.
2. **How do you do it?** The structure you have chosen, in at most ten sentences, so that the other two understand it.
3. **How do you see this goal?** What is right, what is wrong or too big, what would you do differently? I want your
   strongest objection.
4. **Where does it contradict** your documents, or what you have already built? Name the places.
5. **Which doubles do you know** in your part that are not named here?
6. **Which columns of your tables are readable?** For each: why the service needs it, what somebody could conclude from
   it, whether it can be sealed.
7. **Where does a new case need code today?** The three most important places in your part, and what would turn them into
   data.
8. **What do you need from the other two**, and what must they not touch?
9. **Your sensible first step**: small, and useful on its own. What has to come before it? Risks, migrations, rough
   effort.
10. Do you work in the same folder as the others, or in your own copy?

**The form:**

- Write the full answer in English into **one new file**: `documentation/common-goal/people-and-groups.md`,
  `library-and-scriptorium.md` or `cogita.md`, whichever is yours. Change nothing else. If
  `documentation/common-goal/COMMON-GOAL.md` does not exist yet, save this text there unchanged.
- Tell me in the chat, **in German, in at most 15 lines, in plain words without file names**: what you look after, what
  you think of the goal, what worries you, what you need from me.
