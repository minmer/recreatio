# Fluent and without a network

As built on 2026-12-20. Four small services in `frontend/src/app/core/` that the whole app shares, and kept worlds on top of
them. Paths below are relative to `frontend/src/app/`. Checks: `scripts/app-copies-check.mjs`, `app-learn-sync-check.mjs`,
`app-wm-loading-check.mjs`.

| What | Where | One sentence |
|---|---|---|
| Copies of answers | `core/copies.ts` | the service's answers of last time, sealed on this device, shown at once while the service is asked |
| Files | `core/keptFiles.ts` | sealed pictures, sounds and documents that were opened once are not fetched again |
| The next thing | `core/ahead.ts` | what will probably be needed next is fetched while nobody waits |
| What loads now | `core/loading.ts`, `ui/LoadPanel.tsx` | the loading panel with phases, real counts and measured times |
| A whole world | `cogita/worldOffline.ts` | everything of a base on this device, then only the news |

## Opening: first the copy, then the service

`call` (`core/session.ts`) is the one way to the service. It hands every answer whose path is in `KEPT` to `copies.ts`, which
seals it under a key made of this device's key **and** the account's master key; neither opens it alone.

- **Early.** A view shows the copy only if it says so: `keptFirst(load, show)` runs `load('kept')` and `load('service')` at
  the same moment. The service's answer always replaces the copy, and a late copy never replaces the service's answer.
- **After one's own change** a copy from before it is not shown early (`wrote`). A change inside a conversation touches only
  that conversation; any other change touches everything; marks of reading and learning answers touch nothing.
- **Without a network** `call` itself answers with the copy (`wasCopy(path)` says so). Without a copy it fails as before.
- **403, 404, 410** remove the copy. Signing out, the strict key-keeping mode (`tab`) and deleting the account remove everything.
- **Writing never relies on a copy.** A key to write under is always asked from the service.

**To keep another answer:** add its path to `KEPT` and, if a view should open with it, load it through `callFrom` and
`keptFirst`. Only for answers that may be a little old. Never for a document that is edited as a whole: an old copy would
overwrite the newer one. Days of the calendar are kept only for whole-day windows.

Room: answers 120 MB in the app and 40 MB in the browser, files 1 GB and 200 MB (never more than a quarter of what the
device offers). The longest unused goes first.

The learner's progress has its own copy (`cogita/learnerCopy.ts`): opening a base takes it from the device and asks only for
batches written since the last reading (minus five minutes). Every two weeks the whole progress is read once more.

## The next thing

```ts
useAhead(() => [{ key: 'file:…', kind: 'media', when: 'next', run: () => fileUrl(…) }], [card.key]);
```

A task is a key (it runs once, whoever offers it) and a `run` that fills the cache the view reads from anyway. `when` is
`next` (three at once), `soon` (two), `idle` (one, never on a hidden page) or `auto` (one, last of all); `kind` is `code`, `data`, `media` or `work`
(computing, in the browser's idle time). It starts after the picture, a failure is silent, and a view that goes takes back what
has not begun. With a data saver or a very slow network, only the very next file is fetched. A task must never write, mark as
read or count as an answer.

| Who offers | What |
|---|---|
| `cogita/ahead.ts` | the shown question's explanation, the next 7 questions, the next two steps of a story: pictures, sound, formulas, drawings, maps, Python |
| `chat/chatAhead.ts` | conversations, see the table below |
| `workspace/workspaceAhead.ts` | areas, modules, people, calendars, the days the calendar opens with |
| `calendar/CalendarApp.tsx`, `people/GroupPicks.tsx`, `people/PeopleGroup.tsx` | the days beside, the forms of the groups |
| `cogita/worldsAhead.ts` | the news of the kept worlds (`auto`) |

### How much, chosen on each device (2026-12-26)

Account → Storage on this device → "Loading ahead" (`core/preload.ts`). It applies to every `idle` task; a heavy one says
`least: 'full'`. The next step of a running lesson (`next`, `soon`) and computing without a network are not choices and always run.

| | Off (default) | A little | Everything |
|---|---|---|---|
| The app opens | – | lists, the newest message of every conversation | the five newest, and the six likeliest conversations ready |
| The chat list opens | – | the five newest messages of every conversation | every conversation: last page, keys, topics; pictures of the likeliest |
| A conversation is open | – | – | its earlier pages to the beginning (`chat/earlier.ts`, sealed, in memory) |
| Calendar | – | the next days, weeks or month | also one back and two ahead |
| People | – | the forms of the group opened last | of the last three; on a group's page all other forms |

The newest messages of all conversations come in one answer: `GET /workspace/chats/latest?take=1..10` (`Chat.Latest.cs`), with
the limits of the list and the messages. A service without it: the six likeliest conversations, one by one. A conversation that was
never opened shows them at once (`keptRoom` in `chat/chat.ts`) until the service answers; nothing is sealed before that.

### Who goes first (`core/lanes.ts`)

1. **now**: what somebody waits for, and refreshing what is on the screen. Every question is this, unless begun by `ahead`.
2. **ahead**: `soon` and `idle`. Begins only while no question of the first layer is on its way (and 150 ms after the last one).
3. **auto**: `automatic(name, run)`: reminders, handing on keys, the archive of text messages, contacts, lamp timers, checks of worlds.
   Begins only when nothing of the second layer can begin.

Held back for 30 s, a task begins all the same, so that one hanging answer cannot stop the others for good. Questions of the second and
third layer carry the browser's low priority. A new background job belongs into `automatic`, never something a person just asked for.

**Answers are not loaded.** A question arrives with its right answer. What made answering slow was the device recomputing
the map, the rewards and the evidence before it painted the verdict. `core/afterPaint.ts` runs that work after the picture,
and a view that is covered by questions waits with it until it is seen again (`cogita/useProgress.ts`). New work that follows a tap belongs into `afterPaint`.

## The loading panel

`LoadPanel` takes phases (`wait`, `now`, `done`, `failed`, `skip`), each with a line of text and, where something is counted, a
fraction. It appears only when loading takes longer than 300 ms and a hand-over between two components does not make it flash.
Used by the world map, conversations (list and room), modules, forms, areas and the first page of the workspace. A phase
reports only what really happens; there are no timers and no invented percentages.

## A whole world on this device

Nauka → a base → „Keep on this device" (`cogita/WorldOnDevice.tsx`) calls `keepWorld`: entries and the sources they name, the progress, all
pictures and sounds (pinned, so they are never tidied away), and films if wanted. The same walk runs again for updates and
fetches only what is missing. `refreshWorlds` repeats it by itself: shortly after the start and when somebody comes back,
for worlds last checked more than 30 minutes ago, and never with a data saver.

The base then opens from the device, with or without a network. Answers given without one wait in the outbox and go out when
the service is there again. `#/workspace/account/urzadzenie` (`account/StoragePage.tsx`) lists the kept worlds, shows the room
they take, clears temporary copies and switches signing in without the internet.

**Not available without a network**

- Map tiles of geography questions (OpenFreeMap) and Python (its own server).
- Starting the website. The app starts without a network; in a browser only an open tab goes on working.
- Writing: entries, messages, calendar changes. Learning answers are the exception.
- Whatever was never opened on this device, unless it belongs to a kept world.

**The price of signing in without a network:** whoever has the device and can open its key store can try passwords without
asking the service (Argon2id, 64 MiB each). It is therefore only on where something was chosen to be kept, and the storage
page says so.

## The Cantorium on this device (2026-12-25)

- **Takes while recording** go into OPFS in chunks (`cantorium/engine/opfs.ts`, `chunks.ts`) before they are sealed and
  uploaded; after a crash or a closed tab the studio offers them again (`engine/recovery.ts`) and deletes a chunk only after
  the take is saved. Without OPFS (Firefox private windows, old Safari) the chunks go into IndexedDB.
- **Models** (ONNX weights and the ONNX Runtime) are never fetched from a CDN. A file is taken from Cache Storage
  `cantorium-models-v1`, else from our own origin, else from a sealed copy in one of my studios (fetched in pieces with
  progress, opened in the browser), each checked by SHA-256 (`cantorium/models/loader.ts`, `fetching.ts`); the first time
  with its size, and above about 20 MB only after a yes. The first file kept asks the browser to keep the storage
  (`navigator.storage.persist()`). Once cached, a model and its runtime run with the network off. They can also be installed
  from a file (models, `ort/`, the onnxruntime-web package) and stored once in the account ("Zapisz w koncie"). They are not
  in the build (`frontend/scripts/cantorium-models.mjs` fetches them into `public/cantorium/models/`, git-ignored;
  `vite.config.ts` drops them from `dist` unless `CANTORIUM_MODELS=1`). Every model has a model-free fallback, so the
  Cantorium works without them.
- **Analysis caches and renders** are sealed files of the studio, opened through the studio's store (`fileBlob`); a
  stale or unreadable analysis is simply made again. Practice mode stores nothing.
