# Reading: Lexicon, references, layers, deleting, AI write access

Read from the worktree on 2026-12-29. Paths: `F/` = `frontend/src/app/`, `B/` = `backend/Api/Library/`.
"Not verified" marks what was not checked.

## 1. Lexicon: what `knowledge` collections give today

Already there:
- **Kinds are data.** A `kind` doc declares fields; types `FIELD_TYPES` (`F/cogita/schema.ts`), incl. `ref` with `to`, `multi`, `inverse`,
  `locator` (value = `{value, locator}`, schema.ts:157, 422), `prerequisite`, `structure`, `part`, `tag`, `external`; `uncertain`
  values carry state + source `{work, locator}` + note. Built-ins: person, work, quote, text, … + Pytanie (`F/cogita/kinds.ts` BASE).
- **Templates** import kinds (`templates/cogita/*.json`, `recreatio.cogita.schema`), lasting `ref` names.
- **Several bases per area**: yes (unique-per-area indexes found only for `notes` and `studio`). A base draws from other bases,
  libraries, Scriptoria, Liturgia (`readSources`, store.ts:283; max 20), so several Lexica per world already works.
- **Back links** between entries (`refIndex`, schema.ts:1175), search, merge, history, AI snapshot, JSON import/export.
- **Near relatives**: `wywod.json` (step with role, place as `ref`+`locator` to work, element = concept/person/place),
  `fakty.json` (fact with source, assessment), `tablice.json` (kind "Myśl": one thought with role, explains, source;
  `KindDef.boards`), `slownik.json` (one Word entry per language).

Missing:
- **Multilingual values**: none. A value is one string; `settings.language` is one of pl/de/en for the whole base (store.ts:108);
  the label pattern is one. Per-language fields (`definition_pl` …) are possible as data, but the label, search result
  and reader-language choice then need code.
- **Short definition**: `FieldDef` has no maximum length and no `required` (tablice.json writes `required`, the model lacks it).
- Onto a base entry an upper layer cannot add anything (no `addition` entries in knowledge, see 3).

Data or code:
| wish | data (template) | code |
|---|---|---|
| term, person, place, event | yes, ordinary kinds (`@lexicon/...`) | a "Lexicon" shelf that knows them by role; link to the Library `person` instead of a second person (a `ref` to `person`) |
| thought: statement | yes (`markup`/`blocks`) | |
| sources with place and role | yes: three fields `supports` / `contradicts` / `explains`, each `ref`, `multi`, `locator: true`, `to: [work, quote]`, with `inverse` words | one mixed list with a role per item needs a new field type; or a second kind "source link" (thought, work+place, role), also data but clumsy |
| multilingual entry with reader's language | only as separate fields | yes |
| length limit / required | no | yes |
| fixed direction, delete warning, review log, "Earlier worlds" shelf | no | yes |

A template must be imported into each Lexicon separately (kinds live per base, or one shared base used as a source).

## 2. References between the parts

| from → to | stored | resolved | shown as back link | new rule |
|---|---|---|---|---|
| Lexicon → Bibliotheca | ref field `{value: workId, locator}`; uncertain source `{work, locator}`; markup `[@key, place]`; `anchor` doc `{work, locator, entry, view}` (`F/cogita/anchors.ts`); question `passage` | base `sources` of kind `books` (store.ts); place read by `library/locations.ts` `parsePlace/formatPlace` with the work's scheme | `library/refIndex.ts:132 refsOf` over stores open in the tab ("Powiązania", `refLabels.ts` `hitTitle/whereText/hitHref`); anchors as "W Wiedzy" buttons (`anchorHits.ts`) | allowed |
| Lexicon → Scriptorium (and its text types) | ref fields to texts; `sources` kind `writing`; text types become kinds of the base | same | refIndex | **contradicts** (stays valid; stop offering it in Lexicon forms) |
| Lexicon → Liturgia | `sources` kind `liturgy` | projected entries | refIndex | Liturgia is inside Bibliotheca: allowed |
| Lexicon → Lexicon / earlier world | plain id of a source base; `@@handle:@name` (`worlds/outerRefs.ts`, `worlds.ts`); home (`circle` entry) | declared sources; `settings.worlds` | schema `refIndex` in the base; `incomingLinksFor` (`worldsImport.ts`) scans all readable bases | silent |
| Scriptorium → Bibliotheca | `[@key, place]`, plan `![@..]`, materials `ref`, sourceItem → work/quote | open libraries | refIndex | allowed |
| Scriptorium → Lexicon | text/node `about` (`refs`, `to: []`), project `knowledge` items, `boards`/`issues` | open stores | `TextsHere`, `BoardsHere` in `EntityEditor.tsx` | allowed |
| Bibliotheca → others | person/work/quote fields stay in Library kinds; `work.words` → `lit_text` | | | no field into knowledge or Scriptorium found; whether markup in a Library entry can resolve into a base: not verified |
| Cantorium → Bibliotheca | session names entry + file + SHA-256; mix `MixDoc.voices` | circle / same area (`ui/libraryScores.ts isBaseFor`) | score page's session list | silent |
| Orbis → Lexicon / Bibliotheca | does not exist | | | new |

So the only existing direction against the rule is Lexicon → Scriptorium.

**"Public points only at public"**: the written rule is "Public is the base" (`documentation/ARCHITECTURE.md:26`): the base never
knows who builds on it. It is **not enforced** generally. What exists: a warning list in the editor (`inwardLinks`,
additions.ts:219, shown by `CircleTools.tsx:44/91`); move-outwards drops or names such links (`movePlan.ts leaveLinksOut`);
`BaseWho.tsx` moves needed entries along (`needsOf`, visibility.ts); a home that names its addition holds the import
(`homeChecks.ts`); `visitorSees.ts` keeps private *parts* of an entry out of public areas (not links). No check on save or
import of a public entry pointing into a closed collection. The service cannot check (sealed).

## 3. Layers today

**Circles (Library, Scriptorium, Liturgia)**: sealed `circle` entry `{wider: [libraryId…]}` in the narrower collection
(`circles.ts:75 circleSets`): any depth, several wider ones, cycle cut. Upper layer: own entries, plus one `addition` per
base thing (`{of, fields, items, fill, note}`) limited by the table `ADDABLE` (additions.ts:45; never title or words). Base
reader sees nothing of it (LIBRARY.md:785). Base change: the addition stays; a vanished named place lists the filling as
"without a place". Base delete: nothing checks; no handling of an addition whose thing is gone was found by search
(not verified in the UI).

**Home / addition (knowledge)**: `worlds/home.ts`: exactly one home, **no chains** (`homeChoice`, home.ts:46), additions on a
home are siblings. `worlds/joined.ts` `JoinedLibrary` (:228) = home + **one** addition, read-only, only when the addition has
no other knowledge source (`homeSource`, :54). The addition adds entries, kinds, templates, paths, stories, media; it can
change nothing and nothing that would make a home tower need/contain/prove something of the addition (`additionPart` :96);
learner records split by allow-list (`homeGuard.ts`). Base change: seen live (no copy), nothing reported. Base delete:
references of the addition go `broken`; checks `worlds/outerChecks.ts` report it.
Separately, **sources** ("a base that builds on others", `documentation/COGITA.md:40-50`): any base reuses kinds, entries,
templates of up to 12 bases, no circles of sources.

**Cantorium**: a studio has no belongs-to of its own (`BelongsBox` only in `LibraryView.tsx:498`, `ScriptoriumView.tsx:572`);
a Library all studio members read is its base. Adds takes, voices, mixes; a base recording gets an addition. Newer file
version is offered, a removed voice is named and silent (`CANTORIUM.md:360`).

Against order §5:
| part | lacks | verdict and size |
|---|---|---|
| Bibliotheca | delete/change warning across the author's areas; "upper layer is told" on opening; report of changed base; `ADDABLE` is narrower than "everything technically possible" (e.g. work: only libraryNumber, url, files, tracks) | **Extend.** Model, depth, privacy are already right; missing pieces are a check and a few table rows. Small to medium. |
| Scriptorium | the same | **Extend.** Same circle code. Small (shares Bibliotheca's work). |
| Cantorium | warning before deleting base music; deeper stacks only through Library circles | **Extend.** "Base = Library circle, studio adds" already follows §5. Small. |
| Lexicon | several depths; per-entry additions onto a base entry; several bases under one (today through `sources`, not `home`); multilingual, limits | **Extend** storage, schema, import: kinds as data carry the model. Layering should be `sources` + the generic `addition` entry rather than growing `home`/`joined` (built for learning two worlds, which stays with "Earlier worlds"). Medium to large: additions in knowledge (ADDABLE per user kind, forms, combine in labels/search/snapshot/export), direction rule, shelf. |

## 4. Deleting: is there a check across the author's areas?

No general one. Today:
- Library: `LibraryEntryBoxes.tsx DeleteBox` counts `store.backlinks` = this store + other **loaded** stores
  (libraryStore.ts:505). `EntryPick.tsx:68`, duplicates and area-box likewise.
- Cogita: `EntityEditor.tsx:170` and `EntitySelection.tsx:75` call `incomingLinksFor` (opens every readable base, but only
  `@@` links) and, in the selection, `lib.backlinks` (ref **fields** of this base and its knowledge sources only: misses
  markup, blocks, anchors, documents).
- Collection deletion (LibraryView/ScriptoriumView settings): typed confirmation, no dependents.
- Import removals go through `saveAll` with deletions, past all of the above.

Hook: one pure `dependantsOf(ids, stores)` on `refsOf` (refIndex.ts:132, sees every reference shape; add `addition.of`, `@@`,
sessions of studios), and one loader that opens all readable collections (pattern: `incomingLinksFor`, `loadLibraries`).
Call it from: the delete boxes above; `CogitaLibrary.remove` callers (store.ts:1128); `libraryStore.remove/removeMany/forget`
(:1269, :1412, :1327) callers; the import preview for rows with removals or changes; circle moves (`CircleMove.tsx`);
collection deletion. Cost: it opens everything; do it lazily with progress. Others' worlds are invisible by design; for
"message on opening", detect missing targets when the upper layer loads (`library/MissingLinks.tsx` exists).

## 5. AI: one tool call today

1. Token: `rcm~<secret>` (connection) or a dot list of link secrets / `/mcp/{link}`. `GateAsync` (`B/AiMcp.cs:111`).
2. Connection: `AiMcpConnections.OpenAsync` (:227): row in `app.ai_mcp_connection` by token hash; private RSA key opened
   with HKDF(token); each `app.ai_mcp_link` checked (owner still admin of the area, link works) → list of link secrets.
   Put into `HttpContext.Items`.
3. Tool: a static method with `[McpServerTool(Name, ReadOnly…)]` + `[Description]` in the partial class `AiMcpTools`
   (`AiMcp*.cs`); registered by `.WithTools<AiMcpTools>` (AiMcp.cs:86). Server instructions at AiMcp.cs:41-83.
4. `AiMcpTools.OpenAsync` (AiMcp.cs:245): per secret `AiAccess.OpenLinkAsync` (`AiAccess.Read.cs:1004`): row `app.ai_access` by
   hash, not expired, creator still admin, 120 calls/min; **C** = open `key_wrapped` with HKDF(secret, accessId); snapshots
   (`app.ai_access_part`) opened and parsed; C zeroed (a clone lives until dispose for text pieces). `Opened.Combine` (:539)
   merges links: identity of the link is lost in the result.
5. Rights: only "which collections are in the link" and "is the link alive". No per-connection or per-tool right. OAuth scope
   is the single `recreatio.read`. Tables: `0126`, `0127_ai_oauth.sql`, `0138_ai_mcp_connections.sql`.
   One non-read-only tool exists: `start_upload` (`AiMcp.Upload.cs:62`).

Keys the service can open during a request: the connection's private key, each link's secret, its snapshot key C. **Never**
an epoch key, role key or content key of the app.

### Adding a right per connection
- Migration (next number, `IF COL_LENGTH` guard as for `whole_area`): `app.ai_mcp_link.may_review bit NOT NULL DEFAULT 0`
  (per area of a connection; old tokens and `/mcp/{link}` stay read-only by construction).
- `AiMcpConnections`: set it in `CreateAsync`/`AddAsync` (:159, :412) and return it from `OpenAsync`; keep
  (accessId, areaId, mayReview, secret) instead of bare secrets.
- Consent: `AiOAuth.ApproveRequest(Grant, Secrets)` (AiOAuth.cs:290) gains the flags (the grant row or the connection rows
  must carry them); UI `aiAccess/AiConnect.tsx:114` and `AiConnections.tsx` ("Account → AI access"): an explicit tick, off.
- Check in each of the four tools, per area of the target, plus "the collection is in that link".

### Writing a sealed record without permanent reading
| mechanism | who can open | fit |
|---|---|---|
| **seal under the link's snapshot key C** (new AAD field) | the service only during a call with the secret; every writer of the area (`ai_access_key` lies under the epoch key; `accessKey()` in `aiAccess.ts:200`) | **best**: exists, symmetric, the same trust as reading, no new keys |
| area intake key (`app.intake`, public key open, private under the office role) | that role (+ `app.intake_holder`) | wrong reading rights; not every area has one |
| role `wrap_public_key` + `Crypto.WrapKey` (as `Reports`: `reports.ts sealForOperator`) | that role's holders only | right pattern for a letter to one person, not for "same reading rights as the content" |
| new RSA pair per collection, private under the epoch key | area readers who write/read | clean but new keys, and the service can never read back, so agents could not read the pending log |

Recommended: new table(s), not `library_entry`: `review_record(id, library_id, access_id, connection_id, target, sealed,
created_at, taken_in_at)` and a claim with a unique filtered index on `(library_id, target)` (target an id or opaque hash;
the service grants once without content). The agent's record is sealed under C. A writer's browser later opens C, re-seals
each record as an ordinary entry under the epoch key (the public-form-answer pattern), and the next snapshot shows it to every
agent and reader. Limits to state in DECISIONS.md: until taken in, records are readable only through the same link and by
writers (not read-only members); deleting a link cascades `ai_access` — do **not** cascade pending records with it, or they
are lost (without C they are unreadable anyway: warn before deleting a link with pending records); the service could forge a
record (it knows C during a call), so keep connection id/client name visible and treat records as hints.

## 6. Traps
- "Thought" already means two things: a plan/unit segment `kind: 'thought'` (libraryKinds.ts, unit template) and the board
  card "Myśl" (`tablice.json`). A kind with `boards` is excluded from learning, maps and progress (schema.ts `boards`).
- `refsOf` treats **any UUID anywhere** as a reference (also `needsOf`): a review record stored as an entry would show up in back
  links and be dragged along by moves; add its kind to `SKIP_KINDS` (refIndex.ts:61).
- A new Cogita doc kind must be added to `DOC_KINDS`/`DOC_LABEL` and excluded from JSON export/history (`cogita/json.ts:269,
  2054`), AI snapshot and settings copies; every new `library_entry` changes `MarkSql`, so snapshots go stale (another reason
  for a separate table).
- `lib.backlinks` (schema) and `store.backlinks` (library) are different indexes with different coverage; neither is global.
- A snapshot shape change needs `SNAPSHOT_FORMAT` (now 7, `aiAccess/snapshotFormat.ts`) raised; snapshots appear only when a
  writer's browser builds them.
- Server instructions and MCP.md say everything is read-only; clients may ask the user to confirm non-read-only tools.
  Existing tool names/inputs/outputs must not change (order §2); add tools in new files.
- Per link 120 calls/min; a connection 20 areas (`MaxLinks`), a link 20 collections (`MaxParts`), snapshot 32 MB.
- Old service / no migration: follow `ReadyAsync`/`COL_LENGTH` guards so consent and reading keep working.
- AAD `Field` values exist twice (C# `Kernel/Aad.cs`, TS `core/crypto`); never reuse `ai_snapshot`/`ai_access_wrap`.
- Order §4.1 says 50,000 entries per collection; the code limit is 200,000 (`B/Library.Room.cs:24`).
- `homeGuard` is an allow-list: any new learner-record field goes to the addition unless named.
