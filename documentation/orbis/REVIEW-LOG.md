# Review log and AI access to Orbis (contract)

The order: ORBIS-ORDER.md section 6. It records what was checked, when, by whom, with what result and at which state of the content.
It serves authors and AI agents. Nothing happens by itself.

## Keys

- Every collection has its own **review key R**, random, one per epoch of the area key. A writer's browser makes it the first time and
  after a new epoch, sealed with the area key (`app.review_key`). So the log has the same readers as the content, and someone who leaves
  the area cannot read what is written later.
- For a link that **may review**, the browser puts the present R into the link's snapshot, under the link's snapshot key C as everything
  there. The service can open C, and therefore R, only during a call that carries the token. It stores neither.
- A record is sealed with R (AES-GCM, new AAD `aad('review','note',<note id>,<library id>,1)`). Existing seals and AADs are untouched.
- What the service sees: collection, human or AI, which link, time, size, and the state of a reservation. Not what was checked, and not
  what about it was found.
- What the service could do: during a call it could read or invent a record, as it can read the snapshot today. Therefore records are
  hints for people and agents, never orders, and nothing is changed because of them.

## Tables (0168, only adds)

```
app.review_key   (library_id, epoch, sealed, created_at)                                PK (library_id, epoch)
app.review_note  (id, library_id, epoch, actor 'human'|'ai', access_id null, role_id null, sealed, created_at)     only INSERT
app.review_hold  (id, library_id, slot binary(32), actor, access_id null, role_id null, state, until, created_at, changed_at)
                 unique (library_id, slot) while open
app.ai_mcp_link.may_review bit NOT NULL DEFAULT 0
```

- `slot` = HMAC-SHA-256(R0, target id), R0 = the review key of the first epoch, which stays part of what readers get. The service can
  grant a reservation once without knowing for what. Two agents, or an agent and a person, asking for the same target meet the same slot.
- States: free (no row or run out), `taken`, `waiting` (a JSON is ready for the author to import), `imported`. `taken` runs out after 48
  hours, `waiting` after 30 days; the holder may prolong or give back; an author may free anything.

## A record (sealed JSON)

```jsonc
{ "v": 1, "kind": "check" | "message", "targets": ["<id>" …], "names": ["newton/inertia"],
  "result": "good" | "changes" | "problem" | "open", "text": "…", "by": { "name": "…", "model": "…" },
  "state": 12, "prints": { "<target id>": "<fingerprint>", "<lexicon entry id>": "<fingerprint>" }, "to": "<note id or slot>" }
```

`prints` are fingerprints of the content as the browser computed them for the snapshot (SHA-256 of the exported JSON of a tower or entry,
first 16 hex digits), of the target and of everything it rests on. So "changed since the last check" is a comparison, also when only a
Lexicon entry has changed that a tower builds on. Checks by people and by AI are counted separately.

## Tools (MCP)

Four new tools, listed only when at least one link of the connection may review: `review_read` (what is free, in progress, waiting,
imported; what changed since the last check; records and messages, newest first, in pages), `review_take` (take over, prolong, give back),
`review_record` (record a result; may set `waiting`), `review_message`. Names, inputs and outputs of all present tools stay as they are;
present connections stay read-only and see the same list as today. The permission is given per access, on the consent page and in
Account → AI access, off by default, in plain words.

## Orbis over MCP

- A link may name Orbis layers. The browser builds the snapshot **per region**: the exported JSON of the region with its towers
  (`orbis/import/export.ts`) plus fingerprints, and one small part with the world, the regions and the skeleton. Only parts whose
  fingerprint changed are sealed and sent again. A layer above a base brings only its own content and the names of what it builds on.
- Present tools show an Orbis collection where they list collections; one new read tool `get_orbis` gives world, region or tower as the
  author's JSON, so that what an agent reads is what it writes. `check_import` gets the names it needs from there when it is told the
  collection.

## In the app

A page "Review log" in every author's view: what needs checking (changed since the last check, never checked), in progress, waiting for
import with a way to the import page, messages; a person can record a check, answer, free a reservation. After an import the app offers
to mark what was waiting as imported.
