# Review log and AI access to Orbis (contract)

The order: ORBIS-ORDER.md section 6. It records what was checked, when, by whom, with what result and at which state of the content.
It serves authors and AI agents. Nothing happens by itself.

## Keys

- Every collection has its own **review key R**, random, one per epoch of the area key. A writer's browser makes it the first time and
  after a new epoch, sealed with the area key (`app.review_key`). So the log has the same readers as the content. After somebody left, see
  "When somebody leaves" for what exactly holds.
- For a link that **may review**, the browser puts the R of all epochs it holds and R0 into a **review part**, sealed with the link's key C
  and kept beside the snapshot, never in it. The service can open C, and therefore R, only during a call that carries the token. It stores
  neither. The review part is deleted when nobody may review through the link any more: the right taken back or the connection revoked - at
  once; the link or the connection run out, or the owner of the connection no longer leading the area - at the next thing anybody does
  that asks for it (a call of the assistant, the list of links or connections), not at a set hour.
- A key that opens for nobody (made by a browser that is gone) can be replaced by a leader who confirms it. What was sealed with the lost
  key stays closed.
- A record is sealed with R (AES-GCM, new AAD `aad('review','note-<library id>',<note id>,'review_note',1)`). Existing seals and AADs are untouched.
- What the service sees at rest: collection, human (with role) or AI (with link and connection), time, size, and the state of a reservation.
  Not what was checked, and not what about it was found. For a review part it also sees a digest of the marks of the collections the
  targets build on; the list itself lies sealed. The browser asks for the marks of those collections in a request of its own, which names
  no layer and is not stored, but whoever watched the running service could connect the two.
- What the service could do: during a call it could read or invent a record, as it can read the snapshot today. Therefore records are
  hints for people and agents, never orders, and nothing is changed because of them.
- Who wrote a record says the service (role or connection), and the page takes the name from the area's own list of names or from the
  connection. The name inside a record is only what its writer put there; the page never shows it. An assistant gets it for people, because
  the service knows no name of theirs.
- An assistant that may review reads the **whole** log with its names and messages, and what it reads goes to its provider. The consent text
  says so.

## When somebody leaves

The key C of a link lies under the area key of the epoch in which the link was made; whoever left still knows it. Therefore:

1. While the epoch of a link is older than that of its area, nothing new is taken in under C (no snapshot, no piece of a text, no review
   part), and no review part is opened. The tools answer "waits until a leader opens the app".
2. The browser of the next leader who opens the app makes a new C by itself. The bell names the area until then (`renewals.waiting`), and
   the pages that look at the links do it too. The secret of the link stays, so no connection has to be made again.
3. The old C is kept, wrapped under the link's secret, only to open what was made before until it is made anew. The review parts of before
   are deleted at once.

So whoever left opens, with the area key, R and C they had, nothing that is written after the renewal, neither records nor review parts
nor snapshots. What this does **not** promise:

- Somebody who **led** the area may have copied the link itself. Then the link has to be deleted and made anew.
- What was written before they left they could read, and may have kept.
- The area key itself does not change yet when somebody leaves: no code raises the epoch today (documentation/ARCHITECTURE.md). Until that
  is built, a person who left is kept out by the service, not by a key. The rules above take effect by themselves as soon as it is.

## The log file of the service

No message, argument or result of any tool, old or new, reaches a logger: it gets the name of the tool, the kind of the fault and a trace
number that the assistant is told too (`AiMcpLog.cs`). This is in the code, whatever level the settings open. It covers the calls, not the
addresses: a server that is told to log every request also logs the address of the old way `/ai/<link>`.

## Tables (0168, only adds)

```
app.review_key   (library_id, epoch, sealed, created_at)                                PK (library_id, epoch)
app.review_note  (id, library_id, epoch, actor 'human'|'ai', access_id null, role_id null, sealed, created_at)     only INSERT
app.review_hold  (id, library_id, slot binary(32), actor, access_id null, role_id null, state, until, created_at, changed_at)
                 unique (library_id, slot) while open
app.ai_mcp_link.may_review bit NOT NULL DEFAULT 0
app.ai_access_part.review_sealed, review_mark, review_at, review_rests     the review part, its mark, what its targets rest on (sealed)
app.ai_access.key_before                                                   the C before the last renewal, wrapped under the link's secret
```

- `slot` = HMAC-SHA-256(R0, target id), R0 = the review key of the first epoch, which stays part of what readers get. The service can
  grant a reservation once without knowing for what. Two agents, or an agent and a person, asking for the same target meet the same slot.
- States: free (no row or run out), `taken`, `waiting` (a JSON is ready for the author to import), `imported`. `taken` runs out after 48
  hours, `waiting` after 30 days; the holder may prolong or give back; an author may free anything. `waiting` and `imported` only follow
  on a reservation that is held: nothing can be marked that nobody took.
- Limits, counted while the callers stand in line, so they also hold for many at once: 50 open reservations per person or connection in a
  collection, 100 per connection everywhere, 200 by all assistants in a collection; 300 records a day per connection everywhere, 500 by all
  assistants and 2000 by all people in a collection. What ended is cleared away when somebody takes something: two days after it was freed
  or ran out, sixty days after it was imported. The service answers in pages of 500 reservations.

## A record (sealed JSON)

```jsonc
{ "v": 1, "kind": "check" | "message", "targets": ["<id>" …], "names": ["newton/inertia"],
  "result": "good" | "changes" | "problem" | "open", "text": "…", "by": { "name": "…", "model": "…" },
  "state": 12, "prints": { "<target id>": "<fingerprint>", "<lexicon entry id>": "<fingerprint>" }, "to": "<note id or slot>" }
```

`prints` are fingerprints of the content as the browser computed them for the snapshot (SHA-256 of the exported JSON of a tower or entry,
first 16 hex digits), of the target and of everything it rests on. So "changed since the last check" is a comparison, also when only a
Lexicon entry has changed that a tower builds on. Checks by people and by AI are counted separately.

An assistant gives back the print of **every** target it judged (`good`, `changes`, `problem`; an unfinished check, `open`, needs none).
The record is refused if a print is another one now, or if snapshot and review part were made from different states.

A changed Lexicon entry reaches the assistant when a browser makes the review part anew: after writing in the Lexicon (45 seconds of quiet
or the tab hidden) by anybody who also writes in the area of the layer, else when an author opens the layer or its log. Until then
`review_read` says that the fingerprints are old. Changes in more than 50 collections under one layer are not all watched.

## Tools (MCP)

Four new tools, listed only when at least one link of the connection may review: `review_read` (what is free, in progress, waiting,
imported; what changed since the last check; records and messages, newest first, in pages), `review_take` (take over, prolong, give back),
`review_record` (record a result; may set `waiting`), `review_message`. Names, order, inputs and outputs of all present tools stay as they are;
their descriptions and the instructions only got the names of the Orbis formats and one paragraph (compared with the commit before,
`backend/Api.Tests/fixtures/mcp-before-review.json`). An unexpected fault of any tool now also names a trace number. Present connections stay
read-only. The permission is given per access, on the consent page and in
Account → AI access, off by default, in plain words.

## Orbis over MCP

- A link may name Orbis layers. The browser builds the snapshot **per region**: the exported JSON of the region with its towers
  (`orbis/import/export.ts`) plus fingerprints, and one small part with the world, the regions and the skeleton. Only parts whose
  fingerprint changed are sealed and sent again. A layer above a base brings only its own content and the names of what it builds on.
- Present tools show an Orbis collection where they list collections; one new read tool `get_orbis` gives world, region or tower as the
  author's JSON, so that what an agent reads is what it writes. Since 2027-01-01 also `get_orbis_names` and `get_orbis_checks` (MCP.md). `check_import` gets the names it needs from there when it is told the
  collection.

## In the app

A page "Review log" in every author's view: what needs checking (changed since the last check, never checked), in progress, waiting for
import with a way to the import page, messages; a person can record a check, answer, free a reservation. After an import the app offers
to mark what was waiting as imported.

A link that shares a whole area also takes in a layer of Orbis made later. When such a layer is there, one line on its author's page says which
assistants read it, until somebody confirms it (`aiAccess/AlsoReadsWorld.tsx`). Orbis is offered to assistants only when the service has 0168.
