# Orbis: decisions

One line of reasoning each. **(P)** = the owner should confirm it. The proposals of the order itself are built as written and listed in REPORT.md.

## Parts and names

- **D1 View ids stay** (`library`, `knowledge`, `learn` …). They are stored in link aims, QR codes, language settings and MCP addresses.
- **D2 New addresses are an additional way in** (`#/workspace/cogita/<part>/…`), built only by navigation; `viewPath` keeps the old form, because older apps do not know the new one. (P)
- **D3 The switch for Orbis is per device**, on "This device", shown only to the operator. It hides, it does not protect: the code is public anyway.
- **D4 `app.view.learn` keeps its words for pupils**; "Earlier worlds" is a name of its own, used where the full menu stands.

- **D5 Bibliotheca, Lexicon, Scriptorium and Cantorium are extended, none is rebuilt** (facts: reading/lexicon-ai.md). Bibliotheca and Scriptorium already have layers of any depth ("circles") that only add, with a base that knows nothing; the Cantorium stands on them. The Lexicon's kinds are data, so term, person, place, event and thought fit in; it lacks layers of any depth, values per language and the rule for definitions, which are additions, not another structure. A rebuild would cost every address, answer and format of the running worlds and would not carry the new model any better.
- **D6 Lexicon layers stand on `sources` and additions**, not on "home/joined": that code allows one level only and forbids what a layer must be able to do.

## Storage

- **D10 Index as entries, content as sealed files.** Entries are atomic but uncompressed, at most 4 MiB, and every old version stays in the database for ever; files are compressed, can be kept on the device and cost no history.
- **D11 No new seal and no new AAD.** Files and entries of Orbis are sealed exactly as today, so nothing existing changes and no key is handled anew. What a file is, is checked by its hash in the sealed index.
- **D12 The limit of 50,000 entries in the order is out of date** (200,000 since 0166). The design would not need either: 100,000 towers make about 1,100 entries.
- **D13 Several Orbis layers per area** are allowed, because a world on another world is a collection of its own.
- **D14 Numbers inside, names outside.** An answer has to find its question after a renaming.
- **D15 Answers go only to the learner's own area.** Otherwise the owner of a public base could see from an answer in which private world it was given.

## Core

- **D20 Partly right without a mistake table** loses that share of the unknown loss: `min(1, 2/n) × (1 − right)`. Fully wrong and fully right are its two ends. (P)
- **D21 Covers count the question as a whole:** right 1, partly right its share, wrong 0.
- **D22 Dates count down to the last moment** at which the threshold still holds, found on the exact sum to the millisecond.
- **D23 A win stores until when it held.** If the author changes shares later, the tower falls at the later of the two dates, so nobody loses it through the change.

## Working

- **D30 A local check guards every start of the service** (a hook of Claude Code on the owner's computer): only with a LocalDB in the same command. It holds for the main session and all agents.
