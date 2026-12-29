# Inventory of the five parts

What existed at commit 3e0b9c9e5, its place now, and what proves it. `node frontend/scripts/app-orbis-inventory-check.mjs` reads this file
(first cell = key, last cell = proof). "inventory check" = no other script or test names it. Not in the menu before and now added (Orbis, import
page, review log) is not listed. "Now: same" = nothing moved.

## Functions

Proof of a function = the named script or test (not run by the inventory check).

| Function | What it is | Before | Now | Proof |
|---|---|---|---|---|
| `libraries` | Collections: list, create, rename, delete, settings | view `library` | Bibliotheca, `cogita/bibliotheca` | app-library-check.mjs |
| `entries` | Works, quotes, persons: create, edit, delete, versions | view `library` | Bibliotheca, `cogita/bibliotheca` | app-library-check.mjs |
| `shelf` | One shelf: search, entrances, "where is what", check a sentence | view `library` | Bibliotheca, `cogita/bibliotheca` | app-shelf-check.mjs |
| `reader` | Full source texts and the reader | view `library` | Bibliotheca, `cogita/bibliotheca` | app-source-text-check.mjs |
| `text-edit` | Text objects, selections, tables, corrections | view `library` | Bibliotheca, `cogita/bibliotheca` | app-text-object-check.mjs |
| `quote-intake` | Quotes from JSON and photos, ISBN lookup | view `library` | Bibliotheca, `cogita/bibliotheca` | app-library-check.mjs |
| `music` | Scores, recordings, voice tracks, covers | view `library` | Bibliotheca, `cogita/bibliotheca` | app-voices-check.mjs |
| `media` | Long media: resumable upload, playback | view `library` | Bibliotheca, `cogita/bibliotheca` | app-library-resume-upload-check.mjs |
| `merge` | Duplicates and merging | view `library` | Bibliotheca, `cogita/bibliotheca` | app-library-merge-check.mjs |
| `circles` | Circles, additions, tidy-up, moving outwards | view `library` | Bibliotheca, `cogita/bibliotheca` | app-circles-check.mjs |
| `set-import` | Import of a set of collections | view `library` | Bibliotheca, `cogita/bibliotheca` | app-set-import-check.mjs |
| `liturgy` | Liturgia: resources, calendar, hours, import, screen | view `library` | Bibliotheca, `cogita/bibliotheca` | app-liturgy-check.mjs |
| `together` | Together: follow-along screen without account | view `library` | Bibliotheca, `cogita/bibliotheca` | app-liturgy-show-check.mjs |
| `songbooks` | Songs and song page | view `library` | Bibliotheca, `cogita/bibliotheca` | app-songbook-check.mjs |
| `notes` | Notes on passages | view `library` | Bibliotheca, `cogita/bibliotheca` | app-notes-check.mjs |
| `base-entries` | Entries: find, open, change, follow references | view `knowledge` | Lexicon, `cogita/lexicon` | app-cogita-check.mjs |
| `base-add` | Add entries and add forms | view `knowledge` | Lexicon, `cogita/lexicon` | app-cogita-check.mjs |
| `base-schema` | Kinds, add forms, views | view `knowledge` | Lexicon, `cogita/lexicon` | app-cogita-check.mjs |
| `base-views` | Saved views: table, tree, landscape | view `knowledge` | Lexicon, `cogita/lexicon` | app-wm-views-check.mjs |
| `boards` | Boards, issues, cards, walk | view `knowledge` | Lexicon, `cogita/lexicon` | app-boards-check.mjs |
| `anchors` | Entries from the Library (anchors) | view `knowledge` | Lexicon, `cogita/lexicon` | app-worlds-refs-check.mjs |
| `proposals` | Proposals and suggestions of readers, to-do | view `knowledge` | Lexicon, `cogita/lexicon` | inventory check |
| `base-json` | Knowledge base JSON import and export | view `knowledge` | Lexicon, `cogita/lexicon` | app-import-check.mjs |
| `base-menu` | Menu by person inside a base | view `knowledge` | Lexicon, `cogita/lexicon` | app-cogita-menu-check.mjs |
| `due` | What is due; revisions; answers kept and synced | view `learn` | Earlier worlds, `cogita/lexicon/earlier` | app-learn-sync-check.mjs |
| `offline` | Learning without network | view `learn` | Earlier worlds, `cogita/lexicon/earlier` | inventory check |
| `questions` | Question types, variants, generators, adaptive | view `learn` | Earlier worlds, `cogita/lexicon/earlier` | app-variants-check.mjs |
| `flows` | Flows and lessons of a world | view `learn` | Earlier worlds, `cogita/lexicon/earlier` | app-lesson-check.mjs |
| `worldmap` | World map, towers, arena, tour, daylight | view `learn` | Earlier worlds, `cogita/lexicon/earlier` | app-wm-map-check.mjs |
| `worlds` | Worlds that build on each other, cut, group map | view `learn` | Earlier worlds, `cogita/lexicon/earlier` | app-worlds-check.mjs |
| `stories` | Stories (episodes) | view `learn` | Earlier worlds, `cogita/lexicon/earlier` | app-story-check.mjs |
| `labs` | Laboratories: worksheets, scenes, kits | view `learn` | Earlier worlds, `cogita/lexicon/earlier` | app-worksheet-check.mjs |
| `lesson-prepare` | Teacher lessons: prepare, start, continue | view `learn` | Earlier worlds, `cogita/lexicon/earlier` | app-lesson-prepare-check.mjs |
| `classes` | Classes: QR join, progress, class questions | view `learn` | Earlier worlds, `cogita/lexicon/earlier` | app-class-check.mjs |
| `sessions` | Live sessions and joining by code | view `learn` | Earlier worlds, `cogita/lexicon/earlier` | app-session-host-check.mjs |
| `contests` | Contests | view `learn` | Earlier worlds, `cogita/lexicon/earlier` | app-contest-check.mjs |
| `rewards` | Rewards, points, series, badges, statistics | view `learn` | Earlier worlds, `cogita/lexicon/earlier` | app-rewards-check.mjs |
| `feedback` | Feedback on cards and slides | view `learn` | Earlier worlds, `cogita/lexicon/earlier` | app-feedback-check.mjs |
| `path-explore` | Learning path, explore | view `learn` | Earlier worlds, `cogita/lexicon/earlier` | app-path-check.mjs |
| `progress-json` | Own progress as JSON | view `learn` | Earlier worlds, `cogita/lexicon/earlier` | app-json-progress-check.mjs |
| `learner-shell` | Learning-only shell for pupils | view `learn` | Earlier worlds, `cogita/lexicon/earlier` | app-class-check.mjs |
| `texts` | Texts, deliveries, text types | view `scriptorium` | Scriptorium, `cogita/scriptorium` | app-scriptorium-fix-check.mjs |
| `works` | Works: structure, levels, review, reading, plan | view `scriptorium` | Scriptorium, `cogita/scriptorium` | app-work-check.mjs |
| `work-new` | Guided new work and templates | view `scriptorium` | Scriptorium, `cogita/scriptorium` | app-work-overview-check.mjs |
| `work-sources` | Sources, passages, checks | view `scriptorium` | Scriptorium, `cogita/scriptorium` | app-work-sources-check.mjs |
| `work-knowledge` | Work and knowledge base saved together | view `scriptorium` | Scriptorium, `cogita/scriptorium` | app-work-knowledge-check.mjs |
| `work-print` | Print and LaTeX export | view `scriptorium` | Scriptorium, `cogita/scriptorium` | app-tex-check.mjs |
| `trash` | Trash, undo of an import | view `scriptorium` | Scriptorium, `cogita/scriptorium` | app-scriptorium-fix-check.mjs |
| `workshop` | Workshop desks and finishing | view `scriptorium` | Scriptorium, `cogita/scriptorium` | app-workshop-check.mjs |
| `sermons` | Sermons: capture, write, describe, organize, publish | view `scriptorium` | Scriptorium, `cogita/scriptorium` | app-sermon-check.mjs |
| `sermon-page` | Sermon page, player, showcase | view `scriptorium` | Scriptorium, `cogita/scriptorium` | app-sermon-page-check.mjs |
| `archive` | Archive data | view `scriptorium` | Scriptorium, `cogita/scriptorium` | app-archive-data-check.mjs |
| `songbook-make` | Songbooks | view `scriptorium` | Scriptorium, `cogita/scriptorium` | app-songbook-check.mjs |
| `studios` | Studios and sessions (from a file or a Library score) | view `cantorium` | Cantorium, `cogita/cantorium` | app-cantorium-check.mjs |
| `record` | Recording takes, recovery of unfinished takes | view `cantorium` | Cantorium, `cogita/cantorium` | app-cantorium-check.mjs |
| `regie` | Control room | view `cantorium` | Cantorium, `cogita/cantorium` | app-cantorium-check.mjs |
| `edit-mix` | Editing and mixing | view `cantorium` | Cantorium, `cogita/cantorium` | app-cantorium-check.mjs |
| `models` | Sealed models and offers | view `cantorium` | Cantorium, `cogita/cantorium` | inventory check |
| `export-publish` | Exports, report, publishing per voice | view `cantorium` | Cantorium, `cogita/cantorium` | app-cantorium-check.mjs |
| `session-json` | Session export and import | view `cantorium` | Cantorium, `cogita/cantorium` | app-json-cantorium-check.mjs |
| `devices` | Devices and practice | view `cantorium` | Cantorium, `cogita/cantorium` | inventory check |
| `ai-access` | AI links and snapshots per area | shared | same | app-ai-snapshot-check.mjs |
| `ai-connect` | AI connections (MCP, OAuth) | shared | same | AiAccessChecks.cs |
| `import-preview` | Import preview and check_import | shared | same | app-import-registry-check.mjs |
| `search` | Search of the workspace (Ctrl K) finds entries of the parts | shared | same | inventory check |
| `pages` | Page modules showing content of the parts | shared | same | inventory check |
| `i18n` | Three languages | shared | same | app-i18n-check.mjs |

## Addresses

Placeholders: `<L>` collection, `<E>` entry, `<A>` area, `<q>` words. The bare form without `#/workspace/` was never a part (a public page) and stays one.

| Address (old, still valid) | What it opens | Before | Now | Proof |
|---|---|---|---|---|
| `#/workspace/library` | Libraries list | view `library` | `#/workspace/cogita/bibliotheca` | app-orbis-nav-check.mjs |
| `#/workspace/library/polka` | Shelf: one search over all | view `library` | `#/workspace/cogita/bibliotheca/polka` | inventory check |
| `#/workspace/library/polka/szukaj/<q>` | Shelf search | view `library` | `#/workspace/cogita/bibliotheca/polka/szukaj/<q>` | app-learn-here-check.mjs |
| `#/workspace/library/polka/temat` | Shelf by topic | view `library` | `#/workspace/cogita/bibliotheca/polka/temat` | app-learn-here-check.mjs |
| `#/workspace/library/polka/zdanie` | Shelf: check a sentence | view `library` | `#/workspace/cogita/bibliotheca/polka/zdanie` | app-sentence-check.mjs |
| `#/workspace/library/polka/gdzie` | Shelf: where is what | view `library` | `#/workspace/cogita/bibliotheca/polka/gdzie` | inventory check |
| `#/workspace/library/polka/dzien` | Shelf entrance: by day | view `library` | `#/workspace/cogita/bibliotheca/polka/dzien` | inventory check |
| `#/workspace/library/polka/droga` | Shelf entrance: the way | view `library` | `#/workspace/cogita/bibliotheca/polka/droga` | inventory check |
| `#/workspace/library/polka/spiewniki` | Shelf entrance: songbooks | view `library` | `#/workspace/cogita/bibliotheca/polka/spiewniki` | inventory check |
| `#/workspace/library/polka/dla-kogo` | Shelf by audience | view `library` | `#/workspace/cogita/bibliotheca/polka/dla-kogo` | inventory check |
| `#/workspace/library/<L>` | One library (default tab zrodla) | view `library` | `#/workspace/cogita/bibliotheca/<L>` | inventory check |
| `#/workspace/library/<L>/zrodla` | Tab: works | view `library` | `#/workspace/cogita/bibliotheca/<L>/zrodla` | inventory check |
| `#/workspace/library/<L>/muzyka` | Tab: music | view `library` | `#/workspace/cogita/bibliotheca/<L>/muzyka` | inventory check |
| `#/workspace/library/<L>/cytaty` | Tab: quotes | view `library` | `#/workspace/cogita/bibliotheca/<L>/cytaty` | inventory check |
| `#/workspace/library/<L>/osoby` | Tab: persons | view `library` | `#/workspace/cogita/bibliotheca/<L>/osoby` | inventory check |
| `#/workspace/library/<L>/mapa` | Tab: library map | view `library` | `#/workspace/cogita/bibliotheca/<L>/mapa` | inventory check |
| `#/workspace/library/<L>/json` | Tab: JSON import/export | view `library` | `#/workspace/cogita/bibliotheca/<L>/json` | inventory check |
| `#/workspace/library/<L>/ustawienia` | Tab: settings | view `library` | `#/workspace/cogita/bibliotheca/<L>/ustawienia` | inventory check |
| `#/workspace/library/<L>/duplikaty` | Tab: duplicates | view `library` | `#/workspace/cogita/bibliotheca/<L>/duplikaty` | inventory check |
| `#/workspace/library/<L>/stare` | Tab: old entries | view `library` | `#/workspace/cogita/bibliotheca/<L>/stare` | inventory check |
| `#/workspace/library/<L>/<E>` | Entry editor | view `library` | `#/workspace/cogita/bibliotheca/<L>/<E>` | inventory check |
| `#/workspace/library/<L>/<E>/tekst/<loc>` | Source reader at a place | view `library` | `#/workspace/cogita/bibliotheca/<L>/<E>/tekst/<loc>` | inventory check |
| `#/workspace/library/<L>/<E>/ekran` | Big screen of a piece or score | view `library` | `#/workspace/cogita/bibliotheca/<L>/<E>/ekran` | inventory check |
| `#/workspace/library/<L>/nowy/<kind>` | New entry of a kind | view `library` | `#/workspace/cogita/bibliotheca/<L>/nowy/<kind>` | inventory check |
| `#/workspace/library/<L>/resources` | Liturgia: resources | view `library` | `#/workspace/cogita/bibliotheca/<L>/resources` | inventory check |
| `#/workspace/library/<L>/songs` | Liturgia: songs | view `library` | `#/workspace/cogita/bibliotheca/<L>/songs` | inventory check |
| `#/workspace/library/<L>/calendar` | Liturgia: calendar reader | view `library` | `#/workspace/cogita/bibliotheca/<L>/calendar` | inventory check |
| `#/workspace/library/<L>/import` | Liturgia: import | view `library` | `#/workspace/cogita/bibliotheca/<L>/import` | inventory check |
| `#/workspace/library/<L>/history` | Liturgia: import history | view `library` | `#/workspace/cogita/bibliotheca/<L>/history` | inventory check |
| `#/workspace/library/<L>/settings` | Liturgia: settings | view `library` | `#/workspace/cogita/bibliotheca/<L>/settings` | inventory check |
| `#/workspace/library/<L>/resource/<E>` | Liturgia: one resource | view `library` | `#/workspace/cogita/bibliotheca/<L>/resource/<E>` | inventory check |
| `#/workspace/library/<L>/calendar/<day>` | Liturgia: calendar day | view `library` | `#/workspace/cogita/bibliotheca/<L>/calendar/<day>` | inventory check |
| `#/workspace/library/<L>/screen/text/<E>` | Liturgia: text on the screen | view `library` | `#/workspace/cogita/bibliotheca/<L>/screen/text/<E>` | inventory check |
| `#/workspace/library/<L>/screen/hour/<day>` | Liturgia: an hour on the screen | view `library` | `#/workspace/cogita/bibliotheca/<L>/screen/hour/<day>` | app-songbook-check.mjs |
| `#/workspace/knowledge` | Knowledge bases list (Wiedza) | view `knowledge` | `#/workspace/cogita/lexicon` | app-orbis-nav-check.mjs |
| `#/workspace/knowledge/<L>` | One base, Wiedza | view `knowledge` | `#/workspace/cogita/lexicon/<L>` | inventory check |
| `#/workspace/knowledge/<L>/wpisy` | Base: entries | view `knowledge` | `#/workspace/cogita/lexicon/<L>/wpisy` | app-cogita-check.mjs |
| `#/workspace/knowledge/<L>/dodaj` | Base: add | view `knowledge` | `#/workspace/cogita/lexicon/<L>/dodaj` | inventory check |
| `#/workspace/knowledge/<L>/schematy` | Base: schema | view `knowledge` | `#/workspace/cogita/lexicon/<L>/schematy` | app-cogita-check.mjs |
| `#/workspace/knowledge/<L>/do-zrobienia` | Base: to do | view `knowledge` | `#/workspace/cogita/lexicon/<L>/do-zrobienia` | inventory check |
| `#/workspace/knowledge/<L>/propozycje` | Base: proposals | view `knowledge` | `#/workspace/cogita/lexicon/<L>/propozycje` | inventory check |
| `#/workspace/knowledge/<L>/wejscia` | Base: entries from the Library | view `knowledge` | `#/workspace/cogita/lexicon/<L>/wejscia` | inventory check |
| `#/workspace/knowledge/<L>/zaproponuj` | Base: suggest (readers) | view `knowledge` | `#/workspace/cogita/lexicon/<L>/zaproponuj` | inventory check |
| `#/workspace/knowledge/<L>/json` | Base: Cogita JSON | view `knowledge` | `#/workspace/cogita/lexicon/<L>/json` | inventory check |
| `#/workspace/knowledge/<L>/tablice` | Base: boards | view `knowledge` | `#/workspace/cogita/lexicon/<L>/tablice` | inventory check |
| `#/workspace/knowledge/<L>/stare` | Base: old entries | view `knowledge` | `#/workspace/cogita/lexicon/<L>/stare` | inventory check |
| `#/workspace/knowledge/<L>/ustawienia` | Base: settings / set up | view `knowledge` | `#/workspace/cogita/lexicon/<L>/ustawienia` | app-worlds-map-check.mjs |
| `#/workspace/knowledge/<L>/wpisy/<E>` | One entry | view `knowledge` | `#/workspace/cogita/lexicon/<L>/wpisy/<E>` | app-cogita-check.mjs |
| `#/workspace/knowledge/<L>/dodaj/nowy/<kind>` | Add one entry of a kind | view `knowledge` | `#/workspace/cogita/lexicon/<L>/dodaj/nowy/<kind>` | inventory check |
| `#/workspace/knowledge/<L>/schematy/rodzaje` | Schema: kinds | view `knowledge` | `#/workspace/cogita/lexicon/<L>/schematy/rodzaje` | inventory check |
| `#/workspace/knowledge/<L>/schematy/dodawanie` | Schema: add forms | view `knowledge` | `#/workspace/cogita/lexicon/<L>/schematy/dodawanie` | app-cogita-check.mjs |
| `#/workspace/knowledge/<L>/schematy/wyswietlanie` | Schema: views | view `knowledge` | `#/workspace/cogita/lexicon/<L>/schematy/wyswietlanie` | inventory check |
| `#/workspace/knowledge/<L>/tablice/t` | Board: one board | view `knowledge` | `#/workspace/cogita/lexicon/<L>/tablice/t` | inventory check |
| `#/workspace/knowledge/<L>/tablice/z` | Board: one issue | view `knowledge` | `#/workspace/cogita/lexicon/<L>/tablice/z` | inventory check |
| `#/workspace/knowledge/<L>/tablice/m` | Board: one card | view `knowledge` | `#/workspace/cogita/lexicon/<L>/tablice/m` | inventory check |
| `#/workspace/learn` | Learning (Nauka): what is due | view `learn` | `#/workspace/cogita/lexicon/earlier` | app-orbis-nav-check.mjs |
| `#/workspace/learn/<L>` | One base, learning | view `learn` | `#/workspace/cogita/lexicon/earlier/<L>` | inventory check |
| `#/workspace/learn/<L>/nauka` | Learning: due now | view `learn` | `#/workspace/cogita/lexicon/earlier/<L>/nauka` | app-orbis-nav-check.mjs |
| `#/workspace/learn/<L>/swiat` | Learning: world map | view `learn` | `#/workspace/cogita/lexicon/earlier/<L>/swiat` | app-orbis-nav-check.mjs |
| `#/workspace/learn/<L>/swiaty` | Learning: group of worlds | view `learn` | `#/workspace/cogita/lexicon/earlier/<L>/swiaty` | app-worlds-map-check.mjs |
| `#/workspace/learn/<L>/lekcje` | Learning: lessons | view `learn` | `#/workspace/cogita/lexicon/earlier/<L>/lekcje` | inventory check |
| `#/workspace/learn/<L>/sciezka` | Learning: learning path | view `learn` | `#/workspace/cogita/lexicon/earlier/<L>/sciezka` | inventory check |
| `#/workspace/learn/<L>/grafiki` | Learning: graphics | view `learn` | `#/workspace/cogita/lexicon/earlier/<L>/grafiki` | inventory check |
| `#/workspace/learn/<L>/karty` | Learning: card templates | view `learn` | `#/workspace/cogita/lexicon/earlier/<L>/karty` | inventory check |
| `#/workspace/learn/<L>/powtorki` | Learning: revisions | view `learn` | `#/workspace/cogita/lexicon/earlier/<L>/powtorki` | inventory check |
| `#/workspace/learn/<L>/przebiegi` | Learning: flows | view `learn` | `#/workspace/cogita/lexicon/earlier/<L>/przebiegi` | inventory check |
| `#/workspace/learn/<L>/klasy` | Learning: classes | view `learn` | `#/workspace/cogita/lexicon/earlier/<L>/klasy` | inventory check |
| `#/workspace/learn/<L>/przeglad` | Learning: explore | view `learn` | `#/workspace/cogita/lexicon/earlier/<L>/przeglad` | inventory check |
| `#/workspace/learn/<L>/zawody` | Learning: contests | view `learn` | `#/workspace/cogita/lexicon/earlier/<L>/zawody` | inventory check |
| `#/workspace/learn/<L>/odcinki` | Learning: episodes (stories) | view `learn` | `#/workspace/cogita/lexicon/earlier/<L>/odcinki` | app-world-stage-check.mjs |
| `#/workspace/learn/<L>/arkusze` | Learning: worksheets (laboratories) | view `learn` | `#/workspace/cogita/lexicon/earlier/<L>/arkusze` | app-world-stage-check.mjs |
| `#/workspace/learn/<L>/zajecia` | Learning: class sessions | view `learn` | `#/workspace/cogita/lexicon/earlier/<L>/zajecia` | app-world-stage-check.mjs |
| `#/workspace/learn/<L>/sesje` | Learning: live sessions | view `learn` | `#/workspace/cogita/lexicon/earlier/<L>/sesje` | inventory check |
| `#/workspace/learn/<L>/postepy` | Learning: progress | view `learn` | `#/workspace/cogita/lexicon/earlier/<L>/postepy` | app-people-check.mjs |
| `#/workspace/learn/<L>/mapa` | Learning: exploration map | view `learn` | `#/workspace/cogita/lexicon/earlier/<L>/mapa` | app-world-stage-check.mjs |
| `#/workspace/learn/<L>/nagrody` | Learning: rewards | view `learn` | `#/workspace/cogita/lexicon/earlier/<L>/nagrody` | inventory check |
| `#/workspace/learn/<L>/przebiegi/<E>/graj` | Play a flow | view `learn` | `#/workspace/cogita/lexicon/earlier/<L>/przebiegi/<E>/graj` | inventory check |
| `#/workspace/learn/<L>/sesje/<E>/ekran` | Live session on the big screen | view `learn` | `#/workspace/cogita/lexicon/earlier/<L>/sesje/<E>/ekran` | inventory check |
| `#/workspace/learn/<L>/swiat/<E>/wieza/<E>` | A tower of a world (lasting address) | view `learn` | `#/workspace/cogita/lexicon/earlier/<L>/swiat/<E>/wieza/<E>` | app-orbis-nav-check.mjs |
| `#/workspace/learn/bez-sieci` | Learning without network | view `learn` | `#/workspace/cogita/lexicon/earlier/bez-sieci` | inventory check |
| `#/workspace/learn/bez-sieci/<L>:<E>` | Learning without network: one revision | view `learn` | `#/workspace/cogita/lexicon/earlier/bez-sieci/<L>:<E>` | inventory check |
| `#/workspace/knowledge/<L>/schemat` | Old address: schema | view `knowledge` | `#/workspace/cogita/lexicon/<L>/schemat` | inventory check |
| `#/workspace/learn/<L>/schemat/formularz/<E>` | Old address: add form | view `learn` | `#/workspace/cogita/lexicon/earlier/<L>/schemat/formularz/<E>` | inventory check |
| `#/workspace/learn/<L>/wpisy/dodaj/<E>` | Old address: add by form | view `learn` | `#/workspace/cogita/lexicon/earlier/<L>/wpisy/dodaj/<E>` | inventory check |
| `#/workspace/learn/<L>/wpisy/nowy/<kind>` | Old address: new entry | view `learn` | `#/workspace/cogita/lexicon/earlier/<L>/wpisy/nowy/<kind>` | inventory check |
| `#/workspace/scriptorium` | Scriptoria list | view `scriptorium` | `#/workspace/cogita/scriptorium` | app-orbis-nav-check.mjs |
| `#/workspace/scriptorium/<L>` | One scriptorium (workshop first) | view `scriptorium` | `#/workspace/cogita/scriptorium/<L>` | inventory check |
| `#/workspace/scriptorium/<L>/projekty` | Tab: works | view `scriptorium` | `#/workspace/cogita/scriptorium/<L>/projekty` | inventory check |
| `#/workspace/scriptorium/<L>/teksty` | Tab: texts | view `scriptorium` | `#/workspace/cogita/scriptorium/<L>/teksty` | inventory check |
| `#/workspace/scriptorium/<L>/wyglaszenia` | Tab: deliveries | view `scriptorium` | `#/workspace/cogita/scriptorium/<L>/wyglaszenia` | inventory check |
| `#/workspace/scriptorium/<L>/rodzaje` | Tab: text types | view `scriptorium` | `#/workspace/cogita/scriptorium/<L>/rodzaje` | inventory check |
| `#/workspace/scriptorium/<L>/reguly` | Tab: rulebook | view `scriptorium` | `#/workspace/cogita/scriptorium/<L>/reguly` | inventory check |
| `#/workspace/scriptorium/<L>/szablony` | Tab: unit templates | view `scriptorium` | `#/workspace/cogita/scriptorium/<L>/szablony` | inventory check |
| `#/workspace/scriptorium/<L>/wzory` | Tab: whole-work templates | view `scriptorium` | `#/workspace/cogita/scriptorium/<L>/wzory` | inventory check |
| `#/workspace/scriptorium/<L>/json` | Tab: JSON | view `scriptorium` | `#/workspace/cogita/scriptorium/<L>/json` | inventory check |
| `#/workspace/scriptorium/<L>/kosz` | Tab: trash | view `scriptorium` | `#/workspace/cogita/scriptorium/<L>/kosz` | inventory check |
| `#/workspace/scriptorium/<L>/ustawienia` | Tab: settings | view `scriptorium` | `#/workspace/cogita/scriptorium/<L>/ustawienia` | inventory check |
| `#/workspace/scriptorium/<L>/stare` | Tab: old entries | view `scriptorium` | `#/workspace/cogita/scriptorium/<L>/stare` | inventory check |
| `#/workspace/scriptorium/<L>/warsztat` | Workshop | view `scriptorium` | `#/workspace/cogita/scriptorium/<L>/warsztat` | inventory check |
| `#/workspace/scriptorium/<L>/warsztat/<ctx>/<E>` | Workshop: context desk | view `scriptorium` | `#/workspace/cogita/scriptorium/<L>/warsztat/<ctx>/<E>` | inventory check |
| `#/workspace/scriptorium/<L>/kazania` | Sermons home | view `scriptorium` | `#/workspace/cogita/scriptorium/<L>/kazania` | app-text-page-check.mjs |
| `#/workspace/scriptorium/<L>/kazania/droga` | Sermons: road | view `scriptorium` | `#/workspace/cogita/scriptorium/<L>/kazania/droga` | inventory check |
| `#/workspace/scriptorium/<L>/kazania/kalendarz` | Sermons: calendar | view `scriptorium` | `#/workspace/cogita/scriptorium/<L>/kazania/kalendarz` | inventory check |
| `#/workspace/scriptorium/<L>/kazania/cykle` | Sermons: cycles | view `scriptorium` | `#/workspace/cogita/scriptorium/<L>/kazania/cykle` | inventory check |
| `#/workspace/scriptorium/<L>/kazania/tematy` | Sermons: topics | view `scriptorium` | `#/workspace/cogita/scriptorium/<L>/kazania/tematy` | inventory check |
| `#/workspace/scriptorium/<L>/kazania/bloki` | Sermons: blocks | view `scriptorium` | `#/workspace/cogita/scriptorium/<L>/kazania/bloki` | inventory check |
| `#/workspace/scriptorium/<L>/kazania/szukaj` | Sermons: search | view `scriptorium` | `#/workspace/cogita/scriptorium/<L>/kazania/szukaj` | inventory check |
| `#/workspace/scriptorium/<L>/kazania/zapis` | Sermons: capture | view `scriptorium` | `#/workspace/cogita/scriptorium/<L>/kazania/zapis` | inventory check |
| `#/workspace/scriptorium/<L>/kazania/pisanie` | Sermons: write | view `scriptorium` | `#/workspace/cogita/scriptorium/<L>/kazania/pisanie` | inventory check |
| `#/workspace/scriptorium/<L>/kazania/opis` | Sermons: describe | view `scriptorium` | `#/workspace/cogita/scriptorium/<L>/kazania/opis` | inventory check |
| `#/workspace/scriptorium/<L>/kazania/porzadek` | Sermons: organize | view `scriptorium` | `#/workspace/cogita/scriptorium/<L>/kazania/porzadek` | inventory check |
| `#/workspace/scriptorium/<L>/kazania/publikacja` | Sermons: publish | view `scriptorium` | `#/workspace/cogita/scriptorium/<L>/kazania/publikacja` | inventory check |
| `#/workspace/scriptorium/<L>/kazania/sprawdz` | Sermons: review queue | view `scriptorium` | `#/workspace/cogita/scriptorium/<L>/kazania/sprawdz` | inventory check |
| `#/workspace/scriptorium/<L>/kazania/kazanie/<E>/transkrypt/z5%2Ft3` | One sermon page: view and point | view `scriptorium` | `#/workspace/cogita/scriptorium/<L>/kazania/kazanie/<E>/transkrypt/z5%2Ft3` | inventory check |
| `#/workspace/scriptorium/<L>/kazania/watek/<E>/<q>` | One strand of a booklet | view `scriptorium` | `#/workspace/cogita/scriptorium/<L>/kazania/watek/<E>/<q>` | inventory check |
| `#/workspace/scriptorium/<L>/nowy/<kind>` | New writing of a kind | view `scriptorium` | `#/workspace/cogita/scriptorium/<L>/nowy/<kind>` | inventory check |
| `#/workspace/scriptorium/<L>/nowe-dzielo/<preset>` | New work, guided | view `scriptorium` | `#/workspace/cogita/scriptorium/<L>/nowe-dzielo/<preset>` | inventory check |
| `#/workspace/scriptorium/<L>/<E>` | Writing editor / work view | view `scriptorium` | `#/workspace/cogita/scriptorium/<L>/<E>` | inventory check |
| `#/workspace/scriptorium/<L>/<E>/dane` | Data tab of a text or songbook | view `scriptorium` | `#/workspace/cogita/scriptorium/<L>/<E>/dane` | inventory check |
| `#/workspace/scriptorium/<L>/<E>/ekran` | Songbook: screen | view `scriptorium` | `#/workspace/cogita/scriptorium/<L>/<E>/ekran` | inventory check |
| `#/workspace/scriptorium/<L>/<E>/piesn` | Songbook: song | view `scriptorium` | `#/workspace/cogita/scriptorium/<L>/<E>/piesn` | inventory check |
| `#/workspace/scriptorium/<L>/<E>/przeglad` | Work tab: review | view `scriptorium` | `#/workspace/cogita/scriptorium/<L>/<E>/przeglad` | inventory check |
| `#/workspace/scriptorium/<L>/<E>/czytanie` | Work tab: reading | view `scriptorium` | `#/workspace/cogita/scriptorium/<L>/<E>/czytanie` | inventory check |
| `#/workspace/scriptorium/<L>/<E>/plan` | Work tab: plan | view `scriptorium` | `#/workspace/cogita/scriptorium/<L>/<E>/plan` | inventory check |
| `#/workspace/scriptorium/<L>/<E>/przebieg` | Work tab: process | view `scriptorium` | `#/workspace/cogita/scriptorium/<L>/<E>/przebieg` | inventory check |
| `#/workspace/scriptorium/<L>/<E>/pojecia` | Work tab: concepts | view `scriptorium` | `#/workspace/cogita/scriptorium/<L>/<E>/pojecia` | inventory check |
| `#/workspace/scriptorium/<L>/<E>/zrodla` | Work tab: sources | view `scriptorium` | `#/workspace/cogita/scriptorium/<L>/<E>/zrodla` | inventory check |
| `#/workspace/scriptorium/<L>/<E>/kontrola` | Work tab: checks | view `scriptorium` | `#/workspace/cogita/scriptorium/<L>/<E>/kontrola` | inventory check |
| `#/workspace/scriptorium/<L>/<E>/reguly` | Work tab: rules | view `scriptorium` | `#/workspace/cogita/scriptorium/<L>/<E>/reguly` | inventory check |
| `#/workspace/scriptorium/<L>/<E>/szablony` | Work tab: templates | view `scriptorium` | `#/workspace/cogita/scriptorium/<L>/<E>/szablony` | inventory check |
| `#/workspace/scriptorium/<L>/<E>/druk` | Work tab: print | view `scriptorium` | `#/workspace/cogita/scriptorium/<L>/<E>/druk` | inventory check |
| `#/workspace/scriptorium/<L>/<E>/ustawienia` | Work tab: settings | view `scriptorium` | `#/workspace/cogita/scriptorium/<L>/<E>/ustawienia` | inventory check |
| `#/workspace/scriptorium/<L>/<E>/struktura` | Work tab: structure | view `scriptorium` | `#/workspace/cogita/scriptorium/<L>/<E>/struktura` | inventory check |
| `#/workspace/scriptorium/<L>/<E>/tabela` | Work tab: table | view `scriptorium` | `#/workspace/cogita/scriptorium/<L>/<E>/tabela` | inventory check |
| `#/workspace/scriptorium/<L>/<E>/dane` | Work tab: data | view `scriptorium` | `#/workspace/cogita/scriptorium/<L>/<E>/dane` | inventory check |
| `#/workspace/scriptorium/<L>/<E>/poziomy` | Work tab: old alias of the review | view `scriptorium` | `#/workspace/cogita/scriptorium/<L>/<E>/poziomy` | inventory check |
| `#/workspace/cantorium` | Studio list (one studio: straight in) | view `cantorium` | `#/workspace/cogita/cantorium` | app-orbis-nav-check.mjs |
| `#/workspace/cantorium?wszystkie` | Studio list even with one studio | view `cantorium` | `#/workspace/cogita/cantorium?wszystkie` | inventory check |
| `#/workspace/cantorium/nowa?nuty=<L>~<E>~<E>` | New session from a Library score | view `cantorium` | `#/workspace/cogita/cantorium/nowa?nuty=<L>~<E>~<E>` | inventory check |
| `#/workspace/cantorium/<L>` | Studio home (sessions) | view `cantorium` | `#/workspace/cogita/cantorium/<L>` | inventory check |
| `#/workspace/cantorium/<L>/urzadzenia` | Studio: devices | view `cantorium` | `#/workspace/cogita/cantorium/<L>/urzadzenia` | inventory check |
| `#/workspace/cantorium/<L>/cwiczenie` | Studio: practice | view `cantorium` | `#/workspace/cogita/cantorium/<L>/cwiczenie` | inventory check |
| `#/workspace/cantorium/<L>/licencje` | Studio: licences | view `cantorium` | `#/workspace/cogita/cantorium/<L>/licencje` | inventory check |
| `#/workspace/cantorium/<L>/<E>` | Session (records by default) | view `cantorium` | `#/workspace/cogita/cantorium/<L>/<E>` | inventory check |
| `#/workspace/cantorium/<L>/<E>/nagrywanie` | Session mode: record | view `cantorium` | `#/workspace/cogita/cantorium/<L>/<E>/nagrywanie` | inventory check |
| `#/workspace/cantorium/<L>/<E>/rezyserka` | Session mode: control room | view `cantorium` | `#/workspace/cogita/cantorium/<L>/<E>/rezyserka` | inventory check |
| `#/workspace/cantorium/<L>/<E>/edycja` | Session mode: edit | view `cantorium` | `#/workspace/cogita/cantorium/<L>/<E>/edycja` | inventory check |
| `#/workspace/cantorium/<L>/<E>/miks` | Session mode: mix | view `cantorium` | `#/workspace/cogita/cantorium/<L>/<E>/miks` | inventory check |
| `#/workspace/klasa/<A>/<L>` | Class page (QR), with or without account | public or workspace | `same` | inventory check |
| `#/zawody` | Contest join by code | public or workspace | `same` | inventory check |
| `#/zawody?sesja=<E>&j=a&k=b&e=c` | Contest join by QR | public or workspace | `same` | inventory check |
| `#/razem` | Together: short code / leader page | public or workspace | `same` | inventory check |
| `#/razem?sesja=<E>&j=a&k=b&e=c&screen=1` | Together: QR, big screen | public or workspace | `same` | inventory check |
| `#/piesn/<L>/<E>?glosy=a` | Song page for readers | public or workspace | `same` | inventory check |

## Formats

Also kept: 69 files under `templates/` (proof: inventory check).

| Id | What (order in `list_import_formats`) | Before | Now | Proof |
|---|---|---|---|---|
| `liturgy` | #1 Liturgia — cały zbiór (dzieła, wydania, teksty, fragmenty, szablony, obchody, przypisania, reguły, profile) | Biblioteka — Liturgia | Bibliotheca (Liturgia) | app-import-registry-check.mjs |
| `example-liturgy` | #2 Przykład całej biblioteki liturgicznej | Biblioteka — Liturgia | Bibliotheca (Liturgia) | app-liturgy-check.mjs |
| `library` | #3 Biblioteka — wpisy (źródła, cytaty, osoby, muzyka) | Biblioteka | Bibliotheca | app-import-registry-check.mjs |
| `work-with-text` | #4 Dzieło z pełnym tekstem | Biblioteka | Bibliotheca | app-import-registry-check.mjs |
| `source-text` | #5 Tekst źródła — do istniejącego dzieła | Biblioteka | Bibliotheca | app-import-registry-check.mjs |
| `knowledge-base` | #6 Baza wiedzy (Cogita) — rodzaje, wpisy, pytania, powtórki | Cogita | Lexicon / Earlier worlds | app-import-registry-check.mjs |
| `knowledge-forms` | #7 Formularze dodawania (Cogita) | Cogita | Lexicon / Earlier worlds | app-import-registry-check.mjs |
| `scriptorium` | #8 Skryptorium — własne teksty, wygłoszenia, projekty | Skryptorium | Scriptorium | app-import-registry-check.mjs |
| `collection-set` | #9 Zestaw zbiorów — kręgi publiczne i prywatne w jednym pliku | Biblioteka | Bibliotheca | app-import-registry-check.mjs |
| `example-sermon-boards` | #10 Przykład: dwa kazania i ich tablice | Skryptorium | Scriptorium | app-boards-guide-check.mjs |
| `example-collection-set` | #11 Przykład zestawu z czterema kręgami | Biblioteka | Bibliotheca | inventory check |
| `page` | #12 Strona (JSON strony) | Strony | same | app-import-registry-check.mjs |
| `community` | #13 Wspólnota — drzewo jednostek z pozycjami, osobami i ustawieniami (grupa, szkoła z klasami, Domowy Kościół, oaza, turnus, chór, grupa nauki) | Obszary | same | app-import-registry-check.mjs |
| `area` | #14 Obszar z rodzajem (wydarzenie, grupa, parafia, kurs, szkoła, klasa) | Obszary | same | app-import-registry-check.mjs |
| `calendar` | #15 Terminy jednego kalendarza (pojedyncze, powtarzane, program, wartości schematu, dni serii) | Kalendarz | same | app-import-registry-check.mjs |
| `calendar-scheme` | #16 Schemat terminów kalendarza | Kalendarz | same | app-import-registry-check.mjs |
| `calendar-plan` | #17 Plan kalendarza | Kalendarz | same | app-import-registry-check.mjs |
| `tasks` | #18 Zadania (okno czasu, odstęp po wykonaniu, okres; przypomnienia) | Kalendarz | same | app-import-registry-check.mjs |
| `masses` | #19 Msze, nabożeństwa i intencje (księga intencji) | Parafia | same | app-import-registry-check.mjs |
| `bookings` | #20 Rezerwacje — zasoby, ich zasady i terminy do wzięcia | Parafia | same | app-import-registry-check.mjs |
| `registry` | #21 Kartoteka (adresy, domy, kolęda) | Parafia | same | app-import-registry-check.mjs |
| `form` | #22 Formularz (moduł „form”) — pytania, potrzeby, rozszerzenia, role | Formularze | same | app-import-registry-check.mjs |
| `form-entries` | #23 Lista osób formularza (zgłoszenia) — na przykładzie | Formularze | same | app-import-registry-check.mjs |
| `quotes` | #24 Cytaty jednej książki — na przykładzie | Biblioteka | Bibliotheca | app-import-registry-check.mjs |
| `contacts` | #25 Kontakty (książka adresowa) | Kontakty i konto | same | app-import-registry-check.mjs |
| `roles` | #26 Role konta (osoby, role, grupy, kto kogo trzyma) | Kontakty i konto | same | app-import-registry-check.mjs |
| `chat` | #27 Rozmowa (wiadomości, wątki) | Rozmowy | same | app-import-registry-check.mjs |
| `lamps` | #28 Lampy BLE — urządzenia, sygnały, timery | Lampy | same | app-import-registry-check.mjs |
| `persons` | #29 Moje dane (osoby konta) | Kontakty i konto | same | app-import-registry-check.mjs |
| `workspace-view` | #30 Powiadomienia: „Czeka na Ciebie” (kolejność i włączone rodzaje) | Kontakty i konto | same | app-import-registry-check.mjs |
| `addresses` | #31 Adresy i domeny (aliasy, własne domeny) | Strony | same | app-import-registry-check.mjs |
| `learn-progress` | #32 Moje postępy w bazie wiedzy (odpowiedzi) | Cogita | Lexicon / Earlier worlds | app-import-registry-check.mjs |
| `text-plan` | #33 Plan tekstu z jego treści — na przykładzie | Skryptorium | Scriptorium | app-import-registry-check.mjs |
| `guide-good-world` | #34 Przewodnik: dobry świat wiedzy — przeczytaj najpierw (po angielsku) | Przewodniki dla AI | same | AiAccessChecks.cs |
| `guide-where` | #35 Co gdzie należy — Recreatio, Skryptorium, półka, Biblioteka, Liturgia, Cogita | Przewodniki dla AI | same | app-archive-data-check.mjs |
| `guide-layers` | #36 Przewodnik: warstwy — podstawa, opowieści (odcinki, lekcje), laboratoria; przenoszenie istniejącego świata (po angielsku) | Przewodniki dla AI | same | app-layers-format-check.mjs |
| `example-layers` | #37 Przykład kursu: Misja ISS — warstwy (odcinek, film ze znacznikami, laboratorium do druku, lekcja jako opowieść z nauczycielem, media) | Przykłady | same | app-layers-format-check.mjs |
| `guide-source-text` | #38 Przewodnik: pełny tekst źródła (struktura, miejsca, strony, EPUB, PDF, przypisy, etykiety, lista kontrolna) | Przewodniki dla AI | same | inventory check |
| `guide-book` | #39 Przewodnik: książka → Biblioteka i baza wiedzy | Przewodniki dla AI | same | inventory check |
| `guide-argument` | #40 Przewodnik: rekonstrukcja wywodu dzieła (Wywód) | Przewodniki dla AI | same | inventory check |
| `guide-schemes` | #41 Przewodnik: jak budować schemat wiedzy | Przewodniki dla AI | same | app-good-world-check.mjs |
| `guide-visuals` | #42 Przewodnik: grafiki, rysunki i kolory (tabela, wykres, wykres funkcji, schemat, drzewo, oś czasu, mapa OpenStreetMap, rysunek z kształtów "drawing" z propozycjami, kolor tekstu) | Przewodniki dla AI | same | app-good-world-check.mjs |
| `guide-kits` | #43 Przewodnik: zestawy i laboratorium — jak napisać zestaw, scenę, która liczy, i zadanie (po angielsku) | Przewodniki dla AI | same | app-scene-guide-check.mjs |
| `guide-sermon` | #44 Przewodnik: kazanie z nagraniem — myśli, tablice, zagadnienia, fragmenty z czasem (po angielsku) | Przewodniki dla AI | same | app-boards-check.mjs |
| `guide-boards` | #45 Przewodnik: jak z myśli powstaje tablica (po angielsku) | Przewodniki dla AI | same | app-boards-check.mjs |
| `guide-parts` | #46 Przewodnik: pytania z części (wspólne fakty) | Przewodniki dla AI | same | inventory check |
| `guide-generators` | #47 Przewodnik: ćwiczenia generowane (nowe przy każdym pokazaniu) | Przewodniki dla AI | same | inventory check |
| `guide-stories` | #48 Przewodnik: ścieżki i opowieści, które liczą się w Cogicie | Przewodniki dla AI | same | app-good-world-check.mjs |
| `example-story` | #49 Przykład zapisu: „Herbata w schronisku” — odcinek na przebiegu (slajdy z mediami, rozmowa, pytanie w imieniu postaci, karaoke, punkt kontrolny) | Przykłady | same | app-layers-format-check.mjs |
| `guide-workspaces` | #50 Przewodnik: warsztaty — problemy, działania, dowody i wyniki (laboratorium, misja inżynierska, śledztwo historyczne, analiza literacka; po angielsku) | Przewodniki dla AI | same | app-workspace-print-check.mjs |
| `example-workspace` | #51 Przykład zapisu: „Deszczówka w ogrodzie” — warsztat (zlecenie, materiały, metoda, ustalenia, zadania z warunkami, wynik) | Przykłady | same | app-workspace-print-check.mjs |
| `guide-world-map` | #52 Przewodnik: mapa świata (miejsca, linie opowieści, węzły, bilety, poziomy) | Przewodniki dla AI | same | AiAccessChecks.cs |
| `guide-work` | #53 Przewodnik: dzieło od całości do jednostki (Skryptorium + wiedza dzieła) | Przewodniki dla AI | same | app-work-review-check.mjs |
| `guide-community` | #54 Przewodnik: wspólnota (struktura → pozycje → osoby → treści) | Przewodniki dla AI | same | inventory check |
| `example-community-szkola` | #55 Przykład wspólnoty: szkoła z klasami (plan budowy „klasa”, lekcje, Cogita) | Przykłady | same | inventory check |
| `example-community-dk-rejon-13` | #56 Przykład wspólnoty: Domowy Kościół: rejon z trzema kręgami i kręgiem rejonowym | Przykłady | same | inventory check |
| `example-community-dk-rejon-1` | #57 Przykład wspólnoty: Domowy Kościół: drugi rejon (potem oba pod diecezję) | Przykłady | same | inventory check |
| `example-community-dk-krakow` | #58 Przykład wspólnoty: Domowy Kościół: archidiecezja → rejony → kręgi (wzorzec, bez osób) | Przykłady | same | inventory check |
| `example-community-oaza` | #59 Przykład wspólnoty: oaza w parafii (grupy według stopnia same, schola, teatr) | Przykłady | same | inventory check |
| `example-community-turnus` | #60 Przykład wspólnoty: turnus rekolekcji (zapisy z limitem, grupy, obsada) | Przykłady | same | inventory check |
| `example-community-chor` | #61 Przykład wspólnoty: chór (głosy jako podgrupy, próby, występy) | Przykłady | same | inventory check |
| `example-community-grupa-nauki` | #62 Przykład wspólnoty: grupa ucząca się z Cogitą (online, zaproszenia) | Przykłady | same | inventory check |
| `kit-electronics` | #63 Zestaw scen „electronics” — Elektronika | Zestawy scen | same | app-import-registry-check.mjs |
| `kit-heat` | #64 Zestaw scen „heat” — Ciepło | Zestawy scen | same | app-import-registry-check.mjs |
| `kit-solutions` | #65 Zestaw scen „solutions” — Kwasy i zasady | Zestawy scen | same | app-import-registry-check.mjs |
| `kit-concepts` | #66 Zestaw scen „concepts” — Mapa pojęć | Zestawy scen | same | app-import-registry-check.mjs |
| `kit-board` | #67 Zestaw scen „board” — Tabela na tablicy | Zestawy scen | same | app-import-registry-check.mjs |
| `kit-network` | #68 Zestaw scen „network” — Sieć przepływów | Zestawy scen | same | app-import-registry-check.mjs |
| `kit-sermon` | #69 Zestaw scen „sermon” — Tafla kazania | Zestawy scen | same | app-import-registry-check.mjs |
| `example-scenes` | #70 Przykład kursu: sceny i laboratorium (migacz w sześciu krokach, prąd przemienny, zlewki, data Bożego Narodzenia, dary Ducha Świętego) | Przykłady | same | app-scene-guide-check.mjs |
| `scheme-fakty` | #71 Schemat: Fakty i źródła — co źródło mówi o świecie, kiedy i gdzie, i czy to się zgadza | Gotowe schematy baz wiedzy | same | app-import-registry-check.mjs |
| `scheme-zbior` | #72 Schemat: Zbiór — pozycje do rozpoznania i rozróżnienia (modlitwy, prefacje, pieśni, psalmy, artykuły, utwory, obrazy…) | Gotowe schematy baz wiedzy | same | inventory check |
| `scheme-boards` | #73 Schemat: Tablice | Gotowe schematy baz wiedzy | same | app-boards-guide-check.mjs |
| `scheme-wywod` | #74 Schemat: Opis dzieła — kroki (wywód, przebieg) i elementy stałe | Gotowe schematy baz wiedzy | same | inventory check |
| `scheme-podstawy` | #75 Schemat: Pojęcia z kolejnością nauki — od podstaw do szczegółów | Gotowe schematy baz wiedzy | same | inventory check |
| `scheme-dzielo` | #76 Schemat: Wiedza dzieła | Gotowe schematy baz wiedzy | same | inventory check |
| `scheme-pytania` | #77 Schemat: Pytania — jeden schemat, wiele rodzajów pytań | Gotowe schematy baz wiedzy | same | inventory check |
| `example-atom` | #78 Przykład kursu: Przykład: budowa atomu — od podstaw do orbitali | Przykłady | same | inventory check |
| `example-generators` | #79 Przykład kursu: Przykład: ćwiczenia generowane — fizyka, chemia, matematyka, daty | Przykłady | same | inventory check |
| `example-world` | #80 Przykład kursu: Przykład: świat wiedzy — matematyka i fizyka jako jeden krajobraz | Przykłady | same | inventory check |
| `example-story-unit` | #81 Przykład kursu: Skąd się bierze deszcz — opowieść | Przykłady | same | app-layers-format-check.mjs |
| `example-adaptive` | #82 Przykład kursu: Przykład: przebieg adaptacyjny — kto opowiada? | Przykłady | same | inventory check |
| `example-lesson` | #83 Przykład kursu: Przykład: jedna opowieść, sam albo z nauczycielem — która kula spadnie pierwsza? | Przykłady | same | inventory check |
| `example-unit` | #84 Przykład kursu: Przykład: jednostka lekcji (dwie lekcje, etapy, zadania domowe) — nadal czytana, już nie budowana | Przykłady | same | inventory check |
| `example-world-page` | #85 Przykład strony: Świat wiedzy (krajobraz i punkty) | Przykłady | same | inventory check |
| `example-story-page` | #86 Przykład strony: opowieść „Skąd się bierze deszcz” (prezentacja ze ścieżką) | Przykłady | same | app-import-registry-check.mjs |
| `guide-space` | #87 Przewodnik: przestrzeń w prezentacji (jedna kamera, płaszczyzny w głębi, brama) | Przewodniki dla AI | same | inventory check |
| `example-space-page` | #88 Przykład strony: droga do kościoła (przestrzeń, przenikanie w ruchu, brama do nawy) | Przykłady | same | inventory check |
| `work-template` | #89 Szablon dzieła — poziomy, role, rodzaje fragmentów, reguły, szablony jednostek, rodzaje wiedzy | Skryptorium | Scriptorium | app-import-registry-check.mjs |
| `example-work-article` | #90 Gotowy szablon dzieła: Artykuł | Skryptorium | Scriptorium | inventory check |
| `example-work-book` | #91 Gotowy szablon dzieła: Książka | Skryptorium | Scriptorium | inventory check |
| `example-work-cycle` | #92 Gotowy szablon dzieła: Cykl | Skryptorium | Scriptorium | inventory check |
| `example-work-lesson` | #93 Gotowy szablon dzieła: Lekcja | Skryptorium | Scriptorium | inventory check |
| `example-work-novel` | #94 Gotowy szablon dzieła: Powieść | Skryptorium | Scriptorium | inventory check |
| `example-work-scholarly` | #95 Gotowy szablon dzieła: Praca naukowa | Skryptorium | Scriptorium | inventory check |
| `example-work-sermon` | #96 Gotowy szablon dzieła: Kazanie | Skryptorium | Scriptorium | inventory check |
| `example-sermon-niedziela` | #97 Przykład kazań: niedziela | Skryptorium | Scriptorium | inventory check |
| `example-sermon-rekolekcje` | #98 Przykład kazań: rekolekcje | Skryptorium | Scriptorium | inventory check |
| `example-sermon-roraty` | #99 Przykład kazań: roraty | Skryptorium | Scriptorium | inventory check |
| `example-sermon-pogrzeb` | #100 Przykład kazań: pogrzeb | Skryptorium | Scriptorium | inventory check |
| `example-sermon-tafla-2026-06-07` | #101 Przykład kazań: tafla-2026-06-07 | Skryptorium | Scriptorium | inventory check |
| `example-sermon-droga` | #102 Przykład kazań: droga | Skryptorium | Scriptorium | inventory check |
| `example-sermon-rodzaje-tekstow` | #103 Przykład kazań: rodzaje-tekstow | Skryptorium | Scriptorium | inventory check |
| `recreatio.cantorium.models` | document format word | app | Cantorium | inventory check |
| `recreatio.cantorium.rec` | document format word | app | Cantorium | inventory check |
| `recreatio.cantorium.session` | document format word | app | Cantorium | app-import-one-check.mjs |
| `recreatio.cogita.course` | document format word | app | Lexicon / Earlier worlds | app-import-registry-check.mjs |
| `recreatio.cogita.entities` | document format word | app | Lexicon / Earlier worlds | app-tags-check.mjs |
| `recreatio.cogita.feedback` | document format word | app | Lexicon / Earlier worlds | inventory check |
| `recreatio.cogita.flow` | document format word | app | Lexicon / Earlier worlds | app-library-check.mjs |
| `recreatio.cogita.schema` | document format word | app | Lexicon / Earlier worlds | app-cogita-check.mjs |
| `recreatio/addresses` | document format word | app | same | app-json-addresses-check.mjs |
| `recreatio/area` | document format word | app | same | app-duty-check.mjs |
| `recreatio/bookings` | document format word | app | same | app-json-bookings-check.mjs |
| `recreatio/calendar` | document format word | app | same | app-json-calendar-check.mjs |
| `recreatio/chat` | document format word | app | same | app-import-one-check.mjs |
| `recreatio/collection-set` | document format word | app | Bibliotheca | app-circles-check.mjs |
| `recreatio/community` | document format word | app | same | app-json-community-check.mjs |
| `recreatio/contacts` | document format word | app | same | app-json-contacts-check.mjs |
| `recreatio/entries` | document format word | app | same | app-import-registry-check.mjs |
| `recreatio/form-export` | document format word | app | same | inventory check |
| `recreatio/lab2d` | document format word | app | same | inventory check |
| `recreatio/lab2d-clip` | document format word | app | same | inventory check |
| `recreatio/lamps` | document format word | app | same | app-json-lamps-check.mjs |
| `recreatio/learn-progress` | document format word | app | same | app-import-registry-check.mjs |
| `recreatio/library` | document format word | app | Bibliotheca | app-import-registry-check.mjs |
| `recreatio/liturgy` | document format word | app | Bibliotheca | app-json-liturgy-check.mjs |
| `recreatio/masses` | document format word | app | same | app-json-masses-check.mjs |
| `recreatio/module` | document format word | app | same | inventory check |
| `recreatio/page` | document format word | app | same | app-json-check.mjs |
| `recreatio/part` | document format word | app | same | inventory check |
| `recreatio/particles` | document format word | app | same | inventory check |
| `recreatio/persons` | document format word | app | same | app-json-persons-check.mjs |
| `recreatio/plan` | document format word | app | same | app-import-one-check.mjs |
| `recreatio/quotes` | document format word | app | Bibliotheca | app-import-registry-check.mjs |
| `recreatio/registry` | document format word | app | same | app-import-registry-check.mjs |
| `recreatio/roles` | document format word | app | same | app-json-roles-check.mjs |
| `recreatio/scheme` | document format word | app | same | app-import-one-check.mjs |
| `recreatio/scriptorium` | document format word | app | Scriptorium | app-import-registry-check.mjs |
| `recreatio/source-text` | document format word | app | Bibliotheca | app-import-registry-check.mjs |
| `recreatio/tasks` | document format word | app | same | app-import-one-check.mjs |
| `recreatio/work-template` | document format word | app | Scriptorium | app-import-one-check.mjs |
| `recreatio/workspace-view` | document format word | app | same | app-json-view-check.mjs |

## MCP tools

Name, flags, description beginning, inputs, result fields and order are frozen in `frontend/scripts/fixtures/orbis-inventory.json`.

| Tool | What (declaration order) | Before | Now | Proof |
|---|---|---|---|---|
| `get_boards` | #1 The map of thoughts of a knowledge base, compact: its issues (questions people come with, with other words for | Library/AiMcp.Boards.cs | same | BoardMcpChecks.cs |
| `get_cues` | #2 The exact times of a recording: every cue of its subtitle file with start and length in milliseconds, and the  | Library/AiMcp.Boards.cs | same | inventory check |
| `check_drawing` | #3 Check the LAYOUT of a drawing (the "drawing" of a slide — a show step of a flow —, a graphic, an interactive q | Library/AiMcp.Drawing.cs | same | inventory check |
| `get_feedback` | #4 Feedback that people left in the app on cards, questions and slides of the authorized knowledge bases (Cogita) | Library/AiMcp.Feedback.cs | same | inventory check |
| `check_import` | #5 A sermon with a recording or a VTT: read guide-sermon first, then guide-boards. | Library/AiMcp.ImportCheck.cs | same | AiAccessChecks.cs |
| `get_work_level` | #6 ONE LEVEL of a work, paged — use this instead of the whole briefing for large works. | Library/AiMcp.Level.cs | same | WorkMcpChecks.cs |
| `get_liturgy_library` | #7 Read a whole authorized liturgical Library collection exactly, as the app exports it (format recreatio/liturgy | Library/AiMcp.Liturgy.cs | same | LiturgyMcpChecks.cs |
| `list_pages` | #8 The web pages (recreatio.pl/<path>) of the authorized areas, read-only: access-only pages bound to an authoriz | Library/AiMcp.Pages.cs | same | AiAccessChecks.cs |
| `get_page` | #9 One page of an authorized area, read-only and in full: title, lead, mode, look (theme, cover, scenes of a pres | Library/AiMcp.Pages.cs | same | AiAccessChecks.cs |
| `get_work_progress` | #10 CALL THIS FIRST when you start or resume work on a work (a Scriptorium project): where it stands and where to  | Library/AiMcp.Progress.cs | same | WorkMcpChecks.cs |
| `get_work_sources` | #11 The passages of one node of a work for checking against their sources: each passage (kind with its requirement | Library/AiMcp.Progress.cs | same | WorkMcpChecks.cs |
| `get_work_review` | #12 The author's review of a work's structure, in reading order: per node the verdict (review: accepted = keep as  | Library/AiMcp.Review.cs | same | WorkMcpChecks.cs |
| `get_sermons` | #13 The author's sermons as the app sees them — read this before proposing a description, tags or a place. | Library/AiMcp.Sermons.cs | same | SermonMcpChecks.cs |
| `get_cantorium_sessions` | #14 The recording sessions of the shared Cantorium (studio), for coaching singers note by note. | Library/AiMcp.Studio.cs | same | StudioMcpChecks.cs |
| `export_text` | #15 Export a stored full text (list_texts) in the exact import format "recreatio/source-text", block for block as  | Library/AiMcp.TextExport.cs | same | inventory check |
| `start_upload` | #16 For a LARGE JSON document (more than ~100 kB) that check_import should check: returns a one-time address. | Library/AiMcp.Upload.cs | same | WorldChecksChecks.cs |
| `get_work_briefing` | #17 The whole briefing of a work (a Scriptorium project built from the whole down to its smallest unit): the ruleb | Library/AiMcp.Works.cs | same | inventory check |
| `get_work_context` | #18 Everything a writer needs at one node of a work on one path (edition) — exactly what the app shows beside the  | Library/AiMcp.Works.cs | same | WorkMcpChecks.cs |
| `get_work_checks` | #19 The check report of a work, exactly as the app computes it (one implementation): per path (edition) every find | Library/AiMcp.Works.cs | same | inventory check |
| `get_world_checks` | #20 Check a knowledge base (a Cogita world) against guide-good-world — exactly as the app computes it (one impleme | Library/AiMcp.WorldChecks.cs | same | AiAccessChecks.cs |
| `get_writings` | #21 Every writing of the author's Scriptorium, of any kind — sermons, articles, devotions (Way of the Cross, adora | Library/AiMcp.Writings.cs | same | WritingMcpChecks.cs |
| `get_block_usage` | #22 Building blocks of the author's Scriptorium — how he always explains something (a text with use = block, e.g. | Library/AiMcp.Writings.cs | same | WritingMcpChecks.cs |
| `list_collections` | #23 List the collections the user authorized: Libraries (sources: works, quotes, persons), Scriptoria (own texts,  | Library/AiMcp.cs | same | ReviewChecks.cs |
| `get_schema` | #24 The entry types (kinds) of the authorized collections with their fields: key, label, type (line, text, markup, | Library/AiMcp.cs | same | inventory check |
| `search_entries` | #25 Search or list entries. | Library/AiMcp.cs | same | ReviewChecks.cs |
| `get_entry` | #26 One complete entry by id, citation key, lasting name ("@bosko/turyn", also "@<id>") or a reference into anothe | Library/AiMcp.cs | same | inventory check |
| `get_related` | #27 Follow references from an entry to reconstruct a network, e.g. | Library/AiMcp.cs | same | inventory check |
| `list_texts` | #28 List the full texts of works in the authorized collections (a book, an article, the Bible, a Church document…) | Library/AiMcp.cs | same | inventory check |
| `read_text` | #29 Read a full text exactly as transcribed. | Library/AiMcp.cs | same | WorkMcpChecks.cs |
| `search_text` | #30 Search the words of full texts (all words must occur in one block; case and Polish letters do not matter; bloc | Library/AiMcp.cs | same | inventory check |
| `search` | #31 Standard search over all authorized Recreatio collections and the pages of the authorized areas: entries, pass | Library/AiMcp.cs | same | AiAccessChecks.cs |
| `fetch` | #32 Standard fetch: the full readable text of one entry by id (from search), with its references and the entries r | Library/AiMcp.cs | same | inventory check |
| `get_knowledge_setup` | #33 Everything that steers learning in a knowledge base (Cogita), in exactly the shape of its export "recreatio.co | Library/AiMcp.cs | same | AiAccessChecks.cs |
| `list_import_formats` | #34 The JSON formats the user can import into Recreatio — read this before preparing data for an import (every par | Library/AiMcp.cs | same | AiAccessChecks.cs |
| `get_import_format` | #35 One import format exactly as the app describes it next to its import: the document's keys, what each means, wh | Library/AiMcp.cs | same | AiAccessChecks.cs |
| `get_access_overview` | #36 What this access may read, as a tree: every authorized area (each checked on its own, right now) with its near | Library/AiMcpOverview.cs | same | ReviewChecks.cs |

## Endpoints

Of the five parts and the AI access. The check holds all 485 endpoints of the service.

| Endpoint | What | Before | Now | Proof |
|---|---|---|---|---|
| `DELETE /cogita/play/{id:guid}` | Delete temporary play | service | same | inventory check |
| `DELETE /workspace/ai-connections/{id:guid}` | Revoke connection | service | same | inventory check |
| `DELETE /workspace/ai-connections/{id:guid}/links/{accessId:guid}` | Remove link | service | same | inventory check |
| `DELETE /workspace/area/{areaId:guid}/ai-access/{id:guid}` | Delete link | service | same | inventory check |
| `DELETE /workspace/cogita/session/{id:guid}` | Delete session | service | same | inventory check |
| `DELETE /workspace/library/{id:guid}` | Delete | service | same | inventory check |
| `DELETE /workspace/library/{id:guid}/entry/{entryId:guid}` | Remove entry | service | same | inventory check |
| `DELETE /workspace/library/{id:guid}/file/{fileId:guid}` | Drop file | service | same | inventory check |
| `DELETE /workspace/library/{id:guid}/file/{fileId:guid}/public` | Unpublish file | service | same | inventory check |
| `GET /.well-known/oauth-authorization-server` | OAuth issuer metadata | service | same | inventory check |
| `GET /.well-known/oauth-authorization-server/mcp` | OAuth metadata | service | same | inventory check |
| `GET /.well-known/oauth-protected-resource` | OAuth resource metadata | service | same | inventory check |
| `GET /.well-known/oauth-protected-resource/mcp` | OAuth metadata | service | same | inventory check |
| `GET /cogita/clock` | Server clock (contests) | service | same | inventory check |
| `GET /cogita/session/{id:guid}` | One session | service | same | inventory check |
| `GET /cogita/session/{id:guid}/events` | Events | service | same | inventory check |
| `GET /cogita/session/{id:guid}/file/{fileId:guid}/{n:int}` | Get piece | service | same | inventory check |
| `GET /cogita/session/{id:guid}/game` | Game state | service | same | inventory check |
| `GET /library/catalog/{isbn}` | ISBN catalogue lookup | service | same | inventory check |
| `GET /library/where` | Where an entry lives (readable libraries) | service | same | inventory check |
| `GET /library/{id:guid}/file/{fileId:guid}/sealed` | Public read: sealed file | service | same | inventory check |
| `GET /library/{id:guid}/open` | Public read: open entries | service | same | inventory check |
| `GET /oauth/authorize` | Authorize page | service | same | inventory check |
| `GET /oauth/request/{id:guid}` | Request details | service | same | inventory check |
| `GET /seat/{token}/cogita/sessions` | Seat: sessions | service | same | inventory check |
| `GET /seat/{token}/learn/batches` | Seat: batches | service | same | OrbisChecks.cs |
| `GET /seat/{token}/library/{id:guid}` | Seat: library row | service | same | inventory check |
| `GET /seat/{token}/library/{id:guid}/entries` | Seat: entries | service | same | inventory check |
| `GET /seat/{token}/library/{id:guid}/file/{fileId:guid}` | Seat: file | service | same | inventory check |
| `GET /telemetry/map` | Map telemetry read | service | same | inventory check |
| `GET /workspace/ai-connections` | My AI connections | service | same | ReviewChecks.cs |
| `GET /workspace/area/{areaId:guid}/ai-access` | List AI links of an area | service | same | inventory check |
| `GET /workspace/area/{areaId:guid}/ai-access/{id:guid}/part/{libraryId:guid}/texts` | List text objects | service | same | inventory check |
| `GET /workspace/cogita/session/{id:guid}/seats` | Seats | service | same | inventory check |
| `GET /workspace/cogita/sessions` | List sessions | service | same | inventory check |
| `GET /workspace/cogita/together` | My together links | service | same | inventory check |
| `GET /workspace/learn/area/{areaId:guid}/batches` | Batches of an area | service | same | inventory check |
| `GET /workspace/learn/batches` | My batches | service | same | OrbisChecks.cs |
| `GET /workspace/learn/due` | Due reviews | service | same | OrbisChecks.cs |
| `GET /workspace/learn/features` | Feature flags | service | same | inventory check |
| `GET /workspace/learn/library/{id:guid}/areas` | Areas answering in the base | service | same | inventory check |
| `GET /workspace/learn/library/{id:guid}/reports` | Reports | service | same | inventory check |
| `GET /workspace/libraries` | List my libraries | service | same | OrbisChecks.cs |
| `GET /workspace/library/{id:guid}/entries` | List entries | service | same | inventory check |
| `GET /workspace/library/{id:guid}/entry/{entryId:guid}/version/{version:int}` | One version | service | same | inventory check |
| `GET /workspace/library/{id:guid}/entry/{entryId:guid}/versions` | Versions of an entry | service | same | inventory check |
| `GET /workspace/library/{id:guid}/file/{fileId:guid}` | Download file | service | same | inventory check |
| `GET /workspace/library/{id:guid}/files` | Files of a library | service | same | inventory check |
| `GET /workspace/library/{id:guid}/live` | Live grants of a base | service | same | inventory check |
| `GET /workspace/library/{id:guid}/room` | Entry room (capacity view) | service | same | inventory check |
| `GET /workspace/library/{id:guid}/voices` | Voices (singers) of a library | service | same | inventory check |
| `GET /workspace/publish/addresses` | My addresses | service | same | inventory check |
| `MCP /mcp` | service endpoint | service | same | ReviewChecks.cs |
| `MCP /mcp/{link}` | service endpoint | service | same | inventory check |
| `METHODS /ai/{token}` | Read-only AI access by link | service | same | inventory check |
| `METHODS /ai/{token}/entry/{entry}` | Read-only AI access by link | service | same | inventory check |
| `METHODS /ai/{token}/formats` | Read-only AI access by link | service | same | inventory check |
| `METHODS /ai/{token}/formats/{format}` | Read-only AI access by link | service | same | inventory check |
| `METHODS /ai/{token}/kinds` | Read-only AI access by link | service | same | inventory check |
| `METHODS /ai/{token}/openapi.json` | Read-only AI access by link | service | same | inventory check |
| `METHODS /ai/{token}/search` | Read-only AI access by link | service | same | inventory check |
| `METHODS /ai/{token}/search/{*q}` | Read-only AI access by link | service | same | inventory check |
| `POST /ai/upload/{token}` | Receive a large upload | service | same | inventory check |
| `POST /cogita/join` | Join by code | service | same | inventory check |
| `POST /cogita/play` | Temporary play | service | same | inventory check |
| `POST /cogita/session/{id:guid}/events` | Post events | service | same | inventory check |
| `POST /cogita/session/{id:guid}/game` | Game rules | service | same | inventory check |
| `POST /cogita/session/{id:guid}/game/value` | Game value | service | same | inventory check |
| `POST /cogita/session/{id:guid}/link/end` | End link | service | same | inventory check |
| `POST /cogita/session/{id:guid}/link/new` | New link | service | same | inventory check |
| `POST /cogita/session/{id:guid}/position` | Position | service | same | inventory check |
| `POST /cogita/session/{id:guid}/state` | State | service | same | inventory check |
| `POST /oauth/approve` | Approve | service | same | ReviewChecks.cs |
| `POST /oauth/deny` | Deny | service | same | inventory check |
| `POST /oauth/register` | Client registration | service | same | inventory check |
| `POST /oauth/token` | Token | service | same | inventory check |
| `POST /seat/{token}/learn/batches` | Seat: post batch | service | same | OrbisChecks.cs |
| `POST /seat/{token}/learn/due` | Seat: due | service | same | inventory check |
| `POST /seat/{token}/learn/library/{id:guid}/report` | Seat: report | service | same | inventory check |
| `POST /seat/{token}/library/{id:guid}/entries/pick` | Seat: pick entries | service | same | inventory check |
| `POST /telemetry/map` | Map load telemetry (anonymous) | service | same | inventory check |
| `POST /workspace/ai-connections/{id:guid}/links` | Add link | service | same | inventory check |
| `POST /workspace/area/{areaId:guid}/ai-access` | Create AI link | service | same | inventory check |
| `POST /workspace/area/{areaId:guid}/ai-access/{id:guid}` | Change link | service | same | inventory check |
| `POST /workspace/area/{areaId:guid}/ai-access/{id:guid}/part/{libraryId:guid}/texts/keep` | service endpoint | service | same | inventory check |
| `POST /workspace/cogita/session/{id:guid}/keys` | Session keys | service | same | inventory check |
| `POST /workspace/cogita/sessions` | Create session | service | same | inventory check |
| `POST /workspace/learn/batches` | Post learning batch (answers) | service | same | OrbisChecks.cs |
| `POST /workspace/learn/due` | Due (post) | service | same | OrbisChecks.cs |
| `POST /workspace/learn/library/{id:guid}/report` | Report progress | service | same | inventory check |
| `POST /workspace/libraries` | Create a library | service | same | OrbisChecks.cs |
| `POST /workspace/library/move-together` | Move entries to another base of the area | service | same | OrbisChecks.cs |
| `POST /workspace/library/save-together` | Save several libraries in one transaction | service | same | inventory check |
| `POST /workspace/library/voices/withdraw` | Withdraw voices | service | same | inventory check |
| `POST /workspace/library/{id:guid}` | Rename | service | same | inventory check |
| `POST /workspace/library/{id:guid}/area-rule` | Area rule for the library | service | same | inventory check |
| `POST /workspace/library/{id:guid}/entries/pick` | Pick entries | service | same | inventory check |
| `POST /workspace/library/{id:guid}/entries/remove` | Remove many | service | same | inventory check |
| `POST /workspace/library/{id:guid}/entries/save` | Save many entries (one transaction) | service | same | inventory check |
| `POST /workspace/library/{id:guid}/entries/save/stage` | Stage a batch of saves | service | same | inventory check |
| `POST /workspace/library/{id:guid}/entry/{entryId:guid}/move` | Move entry | service | same | inventory check |
| `POST /workspace/library/{id:guid}/forget` | Forget (drop local copy) | service | same | inventory check |
| `POST /workspace/library/{id:guid}/media/{fileId:guid}/finish` | Finish media upload | service | same | inventory check |
| `POST /workspace/library/{id:guid}/publish` | Publish | service | same | inventory check |
| `POST /workspace/library/{id:guid}/voices` | Declare voices | service | same | inventory check |
| `POST /workspace/publish/address` | Publish address | service | same | inventory check |
| `PUT /cogita/session/{id:guid}/file/{fileId:guid}/{n:int}` | Put piece of a together file | service | same | inventory check |
| `PUT /workspace/area/{areaId:guid}/ai-access/{id:guid}/key` | Finish link key | service | same | inventory check |
| `PUT /workspace/area/{areaId:guid}/ai-access/{id:guid}/part/{libraryId:guid}` | Upload a part | service | same | inventory check |
| `PUT /workspace/area/{areaId:guid}/ai-access/{id:guid}/part/{libraryId:guid}/text/{hash}` | service endpoint | service | same | inventory check |
| `PUT /workspace/library/{id:guid}/entry/{entryId:guid}` | Save entry | service | same | inventory check |
| `PUT /workspace/library/{id:guid}/entry/{entryId:guid}/live` | Set live grant | service | same | inventory check |
| `PUT /workspace/library/{id:guid}/file/{fileId:guid}` | Upload file | service | same | inventory check |
| `PUT /workspace/library/{id:guid}/media/{fileId:guid}/part/{n:int}` | Upload media part | service | same | inventory check |

## Page modules

`Now` = the part it reads from; pages and their addresses did not move.

| Kind | What (order) | Before | Now | Proof |
|---|---|---|---|---|
| `text` | #1 page module | pages/parts/hours | Bibliotheca | app-duty-check.mjs |
| `notice` | #2 page module | pages/parts/notice | same | app-json-check.mjs |
| `hours` | #3 page module | pages/parts/hours | same | inventory check |
| `contact` | #4 page module | pages/parts/contact | same | app-event-check.mjs |
| `links` | #5 page module | pages/parts/links | same | inventory check |
| `image` | #6 page module | pages/parts/image | same | app-json-check.mjs |
| `shape` | #7 page module | pages/parts/shape | same | inventory check |
| `layers` | #8 page module | pages/parts/layers | Earlier worlds | app-slides-check.mjs |
| `animation` | #9 page module | pages/parts/animation | same | app-duty-check.mjs |
| `physics` | #10 page module | pages/parts/physics | same | inventory check |
| `particles` | #11 page module | pages/parts/particles | same | inventory check |
| `lab2d` | #12 page module | pages/parts/lab2d | same | inventory check |
| `hero` | #13 page module | pages/parts/hero | same | app-slides-check.mjs |
| `shortinfos` | #14 page module | pages/parts/facts | same | inventory check |
| `plan` | #15 page module | pages/parts/plan | same | app-json-check.mjs |
| `map` | #16 page module | pages/parts/map | same | inventory check |
| `costs` | #17 page module | pages/parts/costs | same | inventory check |
| `faq` | #18 page module | pages/parts/faq | same | app-json-check.mjs |
| `people` | #19 page module | pages/parts/people | same | app-event-check.mjs |
| `files` | #20 page module | pages/parts/files | same | inventory check |
| `gallery` | #21 page module | pages/parts/gallery | same | app-json-check.mjs |
| `writing` | #22 page module | pages/parts/writing | Scriptorium | app-cogita-check.mjs |
| `writings` | #23 page module | pages/parts/writings | Scriptorium | inventory check |
| `sermons` | #24 page module | pages/parts/sermons | Scriptorium | inventory check |
| `sermon-showcase` | #25 page module | pages/parts/sermonShowcase | Scriptorium | inventory check |
| `quotes` | #26 page module | pages/parts/quotes | Bibliotheca | inventory check |
| `question` | #27 page module | pages/parts/question | Earlier worlds | app-play-check.mjs |
| `cogita-revision` | #28 page module | pages/parts/cogita | Earlier worlds | app-duty-check.mjs |
| `cogita-flow` | #29 page module | pages/parts/cogita | Earlier worlds | app-duty-check.mjs |
| `cogita-rewards` | #30 page module | pages/parts/cogita | Earlier worlds | inventory check |
| `cogita-stats` | #31 page module | pages/parts/cogita | Earlier worlds | inventory check |
| `knowledge-map` | #32 page module (retired) | pages/parts/cogita | Earlier worlds | inventory check |
| `entity-card` | #33 page module | pages/parts/cogita | Earlier worlds | inventory check |
| `entity-table` | #34 page module (retired) | pages/parts/cogita | Earlier worlds | inventory check |
| `topic-explorer` | #35 page module (retired) | pages/parts/cogita | Earlier worlds | inventory check |
| `view` | #36 page module | pages/parts/view | Earlier worlds | app-duty-check.mjs |
| `cogita-landscape` | #37 page module | pages/parts/cogita | Earlier worlds | inventory check |
| `cogita-settings` | #38 page module | pages/parts/cogita | Earlier worlds | inventory check |
| `path` | #39 page module | pages/parts/path | Earlier worlds | inventory check |
| `cogita-choose` | #40 page module | pages/parts/choose | Earlier worlds | inventory check |
| `cogita-play` | #41 page module | pages/parts/play | Earlier worlds | inventory check |
| `masses` | #42 page module | pages/parts/live | same | inventory check |
| `calendar` | #43 page module | pages/parts/calendar | same | app-duty-check.mjs |
| `program` | #44 page module | pages/parts/program | same | app-duty-check.mjs |
| `events` | #45 page module | pages/parts/events | same | inventory check |
| `event` | #46 page module | pages/parts/events | same | app-duty-check.mjs |
| `form` | #47 page module | pages/parts/entries | same | app-duty-check.mjs |
| `slots` | #48 page module | pages/parts/live | same | inventory check |
| `chat` | #49 page module | pages/parts/chat | same | app-platform-check.mjs |
| `cogita-live` | #50 page module | pages/parts/cogita | Earlier worlds | inventory check |
| `entry-list` | #51 page module | pages/parts/entries | same | inventory check |
| `entry-panel` | #52 page module | pages/parts/entries | same | inventory check |
| `seat-submission` | #53 page module | pages/parts/seat | same | inventory check |
| `seat-steps` | #54 page module | pages/parts/seat | same | inventory check |
| `seat-tasks` | #55 page module | pages/parts/seat | same | inventory check |
| `seat-shared` | #56 page module | pages/parts/seat | same | inventory check |
| `seat-chat` | #57 page module | pages/parts/seat | same | inventory check |
| `seat-ask` | #58 page module | pages/parts/seat | same | inventory check |
| `seat-learn` | #59 page module | pages/parts/cogita | Earlier worlds | app-duty-check.mjs |
| `cogita-teacher` | #60 page module | pages/parts/cogita | Earlier worlds | inventory check |
| `cogita-class` | #61 page module | pages/parts/cogita | Earlier worlds | inventory check |

## Kinds (collection, entry, document)

| Kind | What | Before | Now | Proof |
|---|---|---|---|---|
| `collection:books` | collection kind | `app.library.kind = books` | Bibliotheca | inventory check |
| `collection:knowledge` | collection kind | `app.library.kind = knowledge` | Lexicon | inventory check |
| `collection:writing` | collection kind | `app.library.kind = writing` | Scriptorium | inventory check |
| `collection:liturgy` | collection kind | `app.library.kind = liturgy` | Bibliotheca (Liturgia) | inventory check |
| `collection:notes` | collection kind | `app.library.kind = notes` | same | inventory check |
| `collection:studio` | collection kind | `app.library.kind = studio` | Cantorium | inventory check |
| `entry:text` | entry kind, 39 fields | libraryKinds | Scriptorium | app-scriptorium-fix-check.mjs |
| `entry:delivery` | entry kind, 24 fields | libraryKinds | Scriptorium | app-scriptorium-fix-check.mjs |
| `entry:project` | entry kind, 44 fields | libraryKinds | Scriptorium | app-work-check.mjs |
| `entry:texttype` | entry kind, 3 fields | libraryKinds | Scriptorium | app-cogita-check.mjs |
| `entry:node` | entry kind, 41 fields | libraryKinds | Scriptorium | app-work-check.mjs |
| `entry:rule` | entry kind, 14 fields | libraryKinds | Scriptorium | app-work-check.mjs |
| `entry:unittemplate` | entry kind, 6 fields | libraryKinds | Scriptorium | app-work-check.mjs |
| `entry:importlog` | entry kind, 6 fields | libraryKinds | Scriptorium | app-notes-check.mjs |
| `entry:worktemplate` | entry kind, 3 fields | libraryKinds | Scriptorium | inventory check |
| `entry:station` | entry kind, 7 fields | libraryKinds | Scriptorium | app-ai-snapshot-check.mjs |
| `entry:publication` | entry kind, 6 fields | libraryKinds | Bibliotheca | app-sermon-check.mjs |
| `entry:trash` | entry kind, 8 fields | libraryKinds | Scriptorium | app-scriptorium-fix-check.mjs |
| `entry:addition` | entry kind, 5 fields | libraryKinds | Scriptorium | app-boards-check.mjs |
| `entry:work` | entry kind, 54 fields | libraryKinds | Bibliotheca | app-library-check.mjs |
| `entry:quote` | entry kind, 5 fields | libraryKinds | Bibliotheca | app-library-check.mjs |
| `entry:person` | entry kind, 7 fields | libraryKinds | Bibliotheca | app-library-check.mjs |
| `entry:lit_work` | entry kind, 6 fields | libraryKinds | Bibliotheca (Liturgia) | inventory check |
| `entry:lit_edition` | entry kind, 6 fields | libraryKinds | Bibliotheca (Liturgia) | app-circles-check.mjs |
| `entry:lit_text` | entry kind, 6 fields | libraryKinds | Bibliotheca (Liturgia) | app-liturgy-check.mjs |
| `entry:lit_passage` | entry kind, 6 fields | libraryKinds | Bibliotheca (Liturgia) | inventory check |
| `entry:lit_template` | entry kind, 6 fields | libraryKinds | Bibliotheca (Liturgia) | inventory check |
| `entry:lit_observance` | entry kind, 6 fields | libraryKinds | Bibliotheca (Liturgia) | inventory check |
| `entry:lit_assignment` | entry kind, 6 fields | libraryKinds | Bibliotheca (Liturgia) | inventory check |
| `entry:lit_rule` | entry kind, 6 fields | libraryKinds | Bibliotheca (Liturgia) | inventory check |
| `entry:lit_calendar` | entry kind, 6 fields | libraryKinds | Bibliotheca (Liturgia) | inventory check |
| `doc:kind` | knowledge base document | cogita/kinds | Lexicon / Earlier worlds | app-cogita-check.mjs |
| `doc:template` | knowledge base document | cogita/kinds | Lexicon / Earlier worlds | app-cogita-check.mjs |
| `doc:revision` | knowledge base document | cogita/kinds | Lexicon / Earlier worlds | app-cogita-check.mjs |
| `doc:flow` | knowledge base document | cogita/kinds | Lexicon / Earlier worlds | app-worlds-check.mjs |
| `doc:look` | knowledge base document | cogita/kinds | Lexicon / Earlier worlds | app-worlds-joined-check.mjs |
| `doc:rules` | knowledge base document | cogita/kinds | Lexicon / Earlier worlds | inventory check |
| `doc:values` | knowledge base document | cogita/kinds | Lexicon / Earlier worlds | app-learn-sync-check.mjs |
| `doc:collection` | knowledge base document | cogita/kinds | Lexicon / Earlier worlds | app-cogita-check.mjs |
| `doc:view` | knowledge base document | cogita/kinds | Lexicon / Earlier worlds | app-duty-check.mjs |
| `doc:settings` | knowledge base document | cogita/kinds | Lexicon / Earlier worlds | app-cogita-check.mjs |
| `doc:merge` | knowledge base document | cogita/kinds | Lexicon / Earlier worlds | app-library-check.mjs |
| `doc:contribution` | knowledge base document | cogita/kinds | Lexicon / Earlier worlds | inventory check |
| `doc:addform` | knowledge base document | cogita/kinds | Lexicon / Earlier worlds | app-cogita-check.mjs |
| `doc:anchor` | knowledge base document | cogita/kinds | Lexicon / Earlier worlds | app-library-check.mjs |
| `doc:reward` | knowledge base document | cogita/kinds | Lexicon / Earlier worlds | inventory check |
| `doc:worldmap` | knowledge base document | cogita/kinds | Lexicon / Earlier worlds | inventory check |
| `doc:qpath` | knowledge base document | cogita/kinds | Lexicon / Earlier worlds | inventory check |
| `doc:feedback` | knowledge base document | cogita/kinds | Lexicon / Earlier worlds | app-import-page-check.mjs |
| `doc:unit` | knowledge base document | cogita/kinds | Lexicon / Earlier worlds | inventory check |
| `doc:graphic` | knowledge base document | cogita/kinds | Lexicon / Earlier worlds | app-scene-tasks-check.mjs |
| `doc:kit` | knowledge base document | cogita/kinds | Lexicon / Earlier worlds | app-bench-kits-check.mjs |
| `doc:worldindex` | knowledge base document | cogita/kinds | Lexicon / Earlier worlds | inventory check |
| `doc:benchshow` | knowledge base document | cogita/kinds | Lexicon / Earlier worlds | inventory check |
| `doc:media` | knowledge base document | cogita/kinds | Lexicon / Earlier worlds | app-copies-check.mjs |
| `doc:episode` | knowledge base document | cogita/kinds | Lexicon / Earlier worlds | app-class-layer-check.mjs |
| `doc:worksheet` | knowledge base document | cogita/kinds | Lexicon / Earlier worlds | app-bench-kits-check.mjs |
| `doc:classsession` | knowledge base document | cogita/kinds | Lexicon / Earlier worlds | inventory check |
| `doc:board` | knowledge base document | cogita/kinds | Lexicon / Earlier worlds | app-boards-scale-check.mjs |
| `doc:proposal` | knowledge base document | cogita/kinds | Lexicon / Earlier worlds | inventory check |
| `doc:entity` | entry of an own kind | cogita/kinds | Lexicon | app-cogita-check.mjs |
| `liturgy:lit_work` | liturgy kind | library/liturgy/names | Bibliotheca (Liturgia) | app-songbook-check.mjs |
| `liturgy:lit_edition` | liturgy kind | library/liturgy/names | Bibliotheca (Liturgia) | app-circles-check.mjs |
| `liturgy:lit_text` | liturgy kind | library/liturgy/names | Bibliotheca (Liturgia) | app-liturgy-check.mjs |
| `liturgy:lit_passage` | liturgy kind | library/liturgy/names | Bibliotheca (Liturgia) | inventory check |
| `liturgy:lit_template` | liturgy kind | library/liturgy/names | Bibliotheca (Liturgia) | inventory check |
| `liturgy:lit_observance` | liturgy kind | library/liturgy/names | Bibliotheca (Liturgia) | inventory check |
| `liturgy:lit_assignment` | liturgy kind | library/liturgy/names | Bibliotheca (Liturgia) | inventory check |
| `liturgy:lit_rule` | liturgy kind | library/liturgy/names | Bibliotheca (Liturgia) | inventory check |
| `liturgy:lit_calendar` | liturgy kind | library/liturgy/names | Bibliotheca (Liturgia) | inventory check |
| `studio:session` | studio entry kind | cantorium/store/model | Cantorium | inventory check |
| `studio:track` | studio entry kind | cantorium/store/model | Cantorium | inventory check |
| `studio:take` | studio entry kind | cantorium/store/model | Cantorium | inventory check |
| `studio:mix` | studio entry kind | cantorium/store/model | Cantorium | inventory check |
| `studio:voice` | studio entry kind | cantorium/store/model | Cantorium | inventory check |
| `studio:history` | studio entry kind | cantorium/store/model | Cantorium | inventory check |
| `studio:review` | studio entry kind | cantorium/store/model | Cantorium | inventory check |
| `studio:model` | studio entry kind | cantorium/store/model | Cantorium | inventory check |

## Screens

The check proves: the file exists, keeps its exports and is imported on the way from `main.tsx`.

| Component (frontend/src/app) | What | Before | Now | Proof |
|---|---|---|---|---|
| `library/LibraryView.tsx` | screen LibraryView | view `library` | Bibliotheca, `cogita/bibliotheca` | inventory check |
| `library/shelf/Shelf.tsx` | screen Shelf | view `library` | Bibliotheca, `cogita/bibliotheca` | app-shelf-check.mjs |
| `library/LibraryEditor.tsx` | screen LibraryEditor | view `library` | Bibliotheca, `cogita/bibliotheca` | inventory check |
| `library/LibraryMap.tsx` | screen LibraryMap | view `library` | Bibliotheca, `cogita/bibliotheca` | inventory check |
| `library/OldEntries.tsx` | screen OldEntries | view `library` | Bibliotheca, `cogita/bibliotheca` | inventory check |
| `library/TopicsToIndex.tsx` | screen TopicsToIndex | view `library` | Bibliotheca, `cogita/bibliotheca` | inventory check |
| `library/SourceReader.tsx` | screen SourceReader | view `library` | Bibliotheca, `cogita/bibliotheca` | inventory check |
| `library/QuoteIntake.tsx` | screen QuoteIntake | view `library` | Bibliotheca, `cogita/bibliotheca` | inventory check |
| `library/TidyUp.tsx` | screen TidyUp | view `library` | Bibliotheca, `cogita/bibliotheca` | inventory check |
| `library/MusicFiles.tsx` | screen MusicFiles | view `library` | Bibliotheca, `cogita/bibliotheca` | inventory check |
| `library/voices/SongPage.tsx` | screen SongPage | view `library` | Bibliotheca, `cogita/bibliotheca` | inventory check |
| `library/liturgy/LiturgyHome.tsx` | screen LiturgyHome | view `library` | Bibliotheca, `cogita/bibliotheca` | app-liturgy-hours-check.mjs |
| `library/liturgy/LiturgyJsonPanel.tsx` | screen LiturgyJsonPanel | view `library` | Bibliotheca, `cogita/bibliotheca` | inventory check |
| `library/liturgy/show/TogetherPage.tsx` | screen TogetherPage | view `library` | Bibliotheca, `cogita/bibliotheca` | inventory check |
| `library/CircleTools.tsx` | screen CircleTools | view `library` | Bibliotheca, `cogita/bibliotheca` | inventory check |
| `library/CircleMove.tsx` | screen CircleMove | view `library` | Bibliotheca, `cogita/bibliotheca` | inventory check |
| `library/CircleUi.tsx` | screen CircleUi | view `library` | Bibliotheca, `cogita/bibliotheca` | inventory check |
| `library/LibraryPublic.tsx` | screen LibraryPublic | view `library` | Bibliotheca, `cogita/bibliotheca` | inventory check |
| `cogita/CogitaHome.tsx` | screen CogitaHome | view `knowledge` | Lexicon, `cogita/lexicon` | app-cogita-menu-check.mjs |
| `cogita/EntityList.tsx` | screen EntityList | view `knowledge` | Lexicon, `cogita/lexicon` | inventory check |
| `cogita/EntityEditor.tsx` | screen EntityEditor | view `knowledge` | Lexicon, `cogita/lexicon` | inventory check |
| `cogita/EntityReading.tsx` | screen EntityReading | view `knowledge` | Lexicon, `cogita/lexicon` | inventory check |
| `cogita/EntitySelection.tsx` | screen EntitySelection | view `knowledge` | Lexicon, `cogita/lexicon` | inventory check |
| `cogita/KnowledgeParts.tsx` | screen KnowledgeParts | view `knowledge` | Lexicon, `cogita/lexicon` | inventory check |
| `cogita/KindForm.tsx` | screen KindForm | view `knowledge` | Lexicon, `cogita/lexicon` | inventory check |
| `cogita/AddFormEditor.tsx` | screen AddFormEditor | view `knowledge` | Lexicon, `cogita/lexicon` | inventory check |
| `cogita/AnchorList.tsx` | screen AnchorList | view `knowledge` | Lexicon, `cogita/lexicon` | inventory check |
| `cogita/boards/ui/BoardsPage.tsx` | screen BoardsPage | view `knowledge` | Lexicon, `cogita/lexicon` | inventory check |
| `cogita/CogitaJson.tsx` | screen CogitaJson | view `knowledge` | Lexicon, `cogita/lexicon` | inventory check |
| `cogita/CogitaMenu.tsx` | screen CogitaMenu | view `knowledge` | Lexicon, `cogita/lexicon` | inventory check |
| `cogita/CogitaSettings.tsx` | screen CogitaSettings | view `knowledge` | Lexicon, `cogita/lexicon` | inventory check |
| `cogita/LearnView.tsx` | screen LearnView | view `learn` | Earlier worlds, `cogita/lexicon/earlier` | app-wm-review-guard-check.mjs |
| `cogita/LearnPart.tsx` | screen LearnPart | view `learn` | Earlier worlds, `cogita/lexicon/earlier` | inventory check |
| `cogita/LandscapeView.tsx` | screen LandscapeView | view `learn` | Earlier worlds, `cogita/lexicon/earlier` | app-wm-review-guard-check.mjs |
| `cogita/LandscapeHome.tsx` | screen LandscapeHome | view `learn` | Earlier worlds, `cogita/lexicon/earlier` | inventory check |
| `cogita/worldmap/WorldScreen.tsx` | screen WorldScreen | view `learn` | Earlier worlds, `cogita/lexicon/earlier` | inventory check |
| `cogita/worlds/WorldsPage.tsx` | screen WorldsPage | view `learn` | Earlier worlds, `cogita/lexicon/earlier` | inventory check |
| `cogita/LearningPath.tsx` | screen LearningPath | view `learn` | Earlier worlds, `cogita/lexicon/earlier` | inventory check |
| `cogita/FlowEditor.tsx` | screen FlowEditor | view `learn` | Earlier worlds, `cogita/lexicon/earlier` | app-teacher-notes-check.mjs |
| `cogita/FlowPlayer.tsx` | screen FlowPlayer | view `learn` | Earlier worlds, `cogita/lexicon/earlier` | app-feedback-check.mjs |
| `cogita/GraphicsTab.tsx` | screen GraphicsTab | view `learn` | Earlier worlds, `cogita/lexicon/earlier` | inventory check |
| `cogita/classes/ClassPage.tsx` | screen ClassPage | view `learn` | Earlier worlds, `cogita/lexicon/earlier` | inventory check |
| `cogita/classes/LearnerHome.tsx` | screen LearnerHome | view `learn` | Earlier worlds, `cogita/lexicon/earlier` | inventory check |
| `cogita/contest/ContestPlay.tsx` | screen ContestPlay | view `learn` | Earlier worlds, `cogita/lexicon/earlier` | inventory check |
| `cogita/contest/ContestHost.tsx` | screen ContestHost | view `learn` | Earlier worlds, `cogita/lexicon/earlier` | inventory check |
| `cogita/Progress.tsx` | screen Progress | view `learn` | Earlier worlds, `cogita/lexicon/earlier` | inventory check |
| `cogita/ExploreMap.tsx` | screen ExploreMap | view `learn` | Earlier worlds, `cogita/lexicon/earlier` | inventory check |
| `cogita/AwayLearn.tsx` | screen AwayLearn | view `learn` | Earlier worlds, `cogita/lexicon/earlier` | inventory check |
| `cogita/Sessions.tsx` | screen Sessions | view `learn` | Earlier worlds, `cogita/lexicon/earlier` | inventory check |
| `scriptorium/ScriptoriumView.tsx` | screen ScriptoriumView | view `scriptorium` | Scriptorium, `cogita/scriptorium` | app-sermon-home-check.mjs |
| `scriptorium/WritingEditor.tsx` | screen WritingEditor | view `scriptorium` | Scriptorium, `cogita/scriptorium` | inventory check |
| `scriptorium/TextForm.tsx` | screen TextForm | view `scriptorium` | Scriptorium, `cogita/scriptorium` | inventory check |
| `scriptorium/TextArticle.tsx` | screen TextArticle | view `scriptorium` | Scriptorium, `cogita/scriptorium` | app-tex-check.mjs |
| `scriptorium/work/WorkView.tsx` | screen WorkView | view `scriptorium` | Scriptorium, `cogita/scriptorium` | app-sermon-home-check.mjs |
| `scriptorium/work/ReviewView.tsx` | screen ReviewView | view `scriptorium` | Scriptorium, `cogita/scriptorium` | app-work-review-check.mjs |
| `scriptorium/work/LevelView.tsx` | screen LevelView | view `scriptorium` | Scriptorium, `cogita/scriptorium` | inventory check |
| `scriptorium/work/OverviewView.tsx` | screen OverviewView | view `scriptorium` | Scriptorium, `cogita/scriptorium` | app-work-overview-check.mjs |
| `scriptorium/work/NewWork.tsx` | screen NewWork | view `scriptorium` | Scriptorium, `cogita/scriptorium` | inventory check |
| `scriptorium/work/SourcesView.tsx` | screen SourcesView | view `scriptorium` | Scriptorium, `cogita/scriptorium` | app-work-sources-check.mjs |
| `scriptorium/work/ReadView.tsx` | screen ReadView | view `scriptorium` | Scriptorium, `cogita/scriptorium` | app-work-sources-check.mjs |
| `scriptorium/work/CourseView.tsx` | screen CourseView | view `scriptorium` | Scriptorium, `cogita/scriptorium` | app-work-check.mjs |
| `scriptorium/work/WorkTree.tsx` | screen WorkTree | view `scriptorium` | Scriptorium, `cogita/scriptorium` | inventory check |
| `scriptorium/work/WorkTable.tsx` | screen WorkTable | view `scriptorium` | Scriptorium, `cogita/scriptorium` | inventory check |
| `scriptorium/work/WorkConcepts.tsx` | screen WorkConcepts | view `scriptorium` | Scriptorium, `cogita/scriptorium` | inventory check |
| `scriptorium/work/RulesPanel.tsx` | screen RulesPanel | view `scriptorium` | Scriptorium, `cogita/scriptorium` | inventory check |
| `scriptorium/work/ChecksPanel.tsx` | screen ChecksPanel | view `scriptorium` | Scriptorium, `cogita/scriptorium` | inventory check |
| `scriptorium/work/TemplatesPanel.tsx` | screen TemplatesPanel | view `scriptorium` | Scriptorium, `cogita/scriptorium` | inventory check |
| `scriptorium/work/WorkPrint.tsx` | screen WorkPrint | view `scriptorium` | Scriptorium, `cogita/scriptorium` | inventory check |
| `scriptorium/work/WorkSettings.tsx` | screen WorkSettings | view `scriptorium` | Scriptorium, `cogita/scriptorium` | inventory check |
| `scriptorium/songbook/SongbookView.tsx` | screen SongbookView | view `scriptorium` | Scriptorium, `cogita/scriptorium` | inventory check |
| `scriptorium/TrashView.tsx` | screen TrashView | view `scriptorium` | Scriptorium, `cogita/scriptorium` | inventory check |
| `scriptorium/workshop/Workshop.tsx` | screen Workshop | view `scriptorium` | Scriptorium, `cogita/scriptorium` | inventory check |
| `scriptorium/workshop/ContextDesk.tsx` | screen ContextDesk | view `scriptorium` | Scriptorium, `cogita/scriptorium` | inventory check |
| `scriptorium/workshop/FinishBar.tsx` | screen FinishBar | view `scriptorium` | Scriptorium, `cogita/scriptorium` | app-workshop-check.mjs |
| `scriptorium/sermons/CaptureMode.tsx` | screen CaptureMode | view `scriptorium` | Scriptorium, `cogita/scriptorium` | inventory check |
| `scriptorium/sermons/SermonsView.tsx` | screen SermonsView | view `scriptorium` | Scriptorium, `cogita/scriptorium` | inventory check |
| `scriptorium/sermons/SermonEditors.tsx` | screen SermonEditors | view `scriptorium` | Scriptorium, `cogita/scriptorium` | inventory check |
| `scriptorium/sermons/DescribeMode.tsx` | screen DescribeMode | view `scriptorium` | Scriptorium, `cogita/scriptorium` | inventory check |
| `scriptorium/sermons/OrganizeMode.tsx` | screen OrganizeMode | view `scriptorium` | Scriptorium, `cogita/scriptorium` | inventory check |
| `scriptorium/sermons/PublishMode.tsx` | screen PublishMode | view `scriptorium` | Scriptorium, `cogita/scriptorium` | inventory check |
| `scriptorium/sermons/SermonPage.tsx` | screen SermonPage | view `scriptorium` | Scriptorium, `cogita/scriptorium` | inventory check |
| `scriptorium/sermons/SermonPlayer.tsx` | screen SermonPlayer | view `scriptorium` | Scriptorium, `cogita/scriptorium` | inventory check |
| `scriptorium/sermons/RoomCard.tsx` | screen RoomCard | view `scriptorium` | Scriptorium, `cogita/scriptorium` | inventory check |
| `scriptorium/DeliveryForm.tsx` | screen DeliveryForm | view `scriptorium` | Scriptorium, `cogita/scriptorium` | inventory check |
| `scriptorium/TextTypeEditor.tsx` | screen TextTypeEditor | view `scriptorium` | Scriptorium, `cogita/scriptorium` | inventory check |
| `scriptorium/TypeFields.tsx` | screen TypeFields | view `scriptorium` | Scriptorium, `cogita/scriptorium` | inventory check |
| `scriptorium/ArchiveCard.tsx` | screen ArchiveCard | view `scriptorium` | Scriptorium, `cogita/scriptorium` | inventory check |
| `scriptorium/UndoImportPanel.tsx` | screen UndoImportPanel | view `scriptorium` | Scriptorium, `cogita/scriptorium` | inventory check |
| `scriptorium/PlanEditor.tsx` | screen PlanEditor | view `scriptorium` | Scriptorium, `cogita/scriptorium` | inventory check |
| `cantorium/ui/StudioList.tsx` | screen StudioList | view `cantorium` | Cantorium, `cogita/cantorium` | inventory check |
| `cantorium/ui/StudioHome.tsx` | screen StudioHome | view `cantorium` | Cantorium, `cogita/cantorium` | inventory check |
| `cantorium/ui/NewSession.tsx` | screen NewSession | view `cantorium` | Cantorium, `cogita/cantorium` | inventory check |
| `cantorium/ui/FromLibrary.tsx` | screen FromLibrary | view `cantorium` | Cantorium, `cogita/cantorium` | inventory check |
| `cantorium/ui/Recovery.tsx` | screen Recovery | view `cantorium` | Cantorium, `cogita/cantorium` | inventory check |
| `cantorium/ui/record/RecordMode.tsx` | screen RecordMode | view `cantorium` | Cantorium, `cogita/cantorium` | inventory check |
| `cantorium/ui/regie/RegieMode.tsx` | screen RegieMode | view `cantorium` | Cantorium, `cogita/cantorium` | inventory check |
| `cantorium/ui/edit/EditMode.tsx` | screen EditMode | view `cantorium` | Cantorium, `cogita/cantorium` | inventory check |
| `cantorium/ui/mix/MixMode.tsx` | screen MixMode | view `cantorium` | Cantorium, `cogita/cantorium` | inventory check |
| `cantorium/ui/session/SessionSettings.tsx` | screen SessionSettings | view `cantorium` | Cantorium, `cogita/cantorium` | inventory check |
| `cantorium/ui/session/SessionScreen.tsx` | screen SessionScreen | view `cantorium` | Cantorium, `cogita/cantorium` | inventory check |
| `cantorium/ui/devices/DevicesPage.tsx` | screen DevicesPage | view `cantorium` | Cantorium, `cogita/cantorium` | inventory check |
| `cantorium/ui/devices/ReadyList.tsx` | screen ReadyList | view `cantorium` | Cantorium, `cogita/cantorium` | inventory check |
| `cantorium/ui/practice/PracticePage.tsx` | screen PracticePage | view `cantorium` | Cantorium, `cogita/cantorium` | inventory check |
| `cantorium/ui/about/AboutPage.tsx` | screen AboutPage | view `cantorium` | Cantorium, `cogita/cantorium` | inventory check |
| `cantorium/models/ModelsPanel.tsx` | screen ModelsPanel | view `cantorium` | Cantorium, `cogita/cantorium` | inventory check |
| `cantorium/models/ModelsAccount.tsx` | screen ModelsAccount | view `cantorium` | Cantorium, `cogita/cantorium` | inventory check |
| `cantorium/models/ModelOffers.tsx` | screen ModelOffers | view `cantorium` | Cantorium, `cogita/cantorium` | inventory check |
| `cantorium/ui/exports/ExportsPanel.tsx` | screen ExportsPanel | view `cantorium` | Cantorium, `cogita/cantorium` | inventory check |
| `cantorium/ui/exports/PublishDialog.tsx` | screen PublishDialog | view `cantorium` | Cantorium, `cogita/cantorium` | inventory check |
| `cantorium/ui/exports/ReportPrint.tsx` | screen ReportPrint | view `cantorium` | Cantorium, `cogita/cantorium` | inventory check |
| `cantorium/ui/exports/SessionFile.tsx` | screen SessionFile | view `cantorium` | Cantorium, `cogita/cantorium` | inventory check |
| `cantorium/ui/exports/SessionImport.tsx` | screen SessionImport | view `cantorium` | Cantorium, `cogita/cantorium` | inventory check |
| `cantorium/links/ScoreRecordings.tsx` | screen ScoreRecordings | view `cantorium` | Cantorium, `cogita/cantorium` | inventory check |
