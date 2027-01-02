# A sermon comes in

*Guide `guide-sermon` for every AI that prepares a sermon for Recreatio: from the recording and its VTT to one JSON with cards, boards, issues and passages. Read it completely before you begin, then `guide-boards`. The exact keys stand in the formats `scriptorium`, `knowledge-base` and `collection-set`. "The author" is the one whose sermon it is.*

**Examples here are examples.** They show the way of thinking. Take the content always from the author's own texts.

---

## 1. What it is for

Somebody has a question, for example: *why does the Church care whether we live together before marriage?* He finds the subject, sees the author's answer as a blackboard, hears exactly the passages that answer it, and can go deeper into what stands behind it. If the author spoke of it in five sermons, he sees five answers side by side.

For the author it is a way to see his own theology as a whole: where he is consistent, where he says something differently than years ago, where a piece is missing.

**Three things that must not be mixed**

| | Example |
|---|---|
| **the subject** | what somebody types into the search; neutral |
| **the way in** | how he comes to it in this sermon: a story, a provocation, a doctor |
| **the day** | the feast, the readings, the parish; belongs to the calendar, is no subject |

## 2. The principles

1. **The lesson with enough time.** The board is prepared as if there had been time for everything. What he did not get to stands there too.
2. **The board is general, the sermon decorates it.** Example: the board says "shared debts", the sermon says "400 thousand".
3. **One thought exists once.** It may have another name on another board. Change it, and it changes everywhere.
4. **Only what was said is marked as said.** Everything else is the author's knowledge of the subject, and what he has not confirmed is visibly a proposal.
5. **Nothing is invented for him.** Content comes from his texts and recordings. If a piece is missing, the board gets a card with the role *gap*.
6. **No scheme that is filled in.** Every sermon is looked at anew: what is its centre?
7. **A sermon is never complete.** Three sermons on one subject help each other.
8. **The author's time is scarce.** Do everything you can do alone, check yourself, and show him what he can judge in a minute.

## 3. Once at the beginning: the whole map

Do **not** work through the sermons one after another. Look at all of them first, then draft one large map: the issues, the questions beneath them, the thoughts that return. Then hang the sermons in, in rounds.

- The map is a **net, not a tree**. Example: "What matters in a marriage?" stands under "living together" and under "wedding" and is the same question.
- The map is alive. If after two or three more sermons a question turns out badly worded, change the question; the old sermons follow by themselves.
- After that assume that **no change is needed**. Change an old board only when the new sermon really makes it better, and then only a little.
- The transcripts and texts themselves are never "improved". If a passage is easily misunderstood, it gets a context note.

## 4. What the author hands over

- the recording and its **VTT** (with start and end of each line; times per word if there are any);
- date, place, occasion, for whom;
- if he likes, a few spoken words: what he had no time for, what he said in the same sermon the day before, what he said to the people afterwards.

These spoken words are worth much: they belong on the board, marked as not said in this recording.

## 5. What you do, step by step

### Step 1: read
First the whole map (over MCP: `get_boards`, all pages; without a connection it stands in the file the author gave you, after the guides), the vocabulary and the context notes (`get_sermons`), then the transcript twice: once for the thought, once for the words. Collect misheard words, above all where a missing "not" turns the meaning.

### Step 2: understand
Answer for yourself in one sentence each:
- What is this sermon **about**, so that somebody who searches for it and listens would say: yes, that was treated?
- What is its **centre**? A subject, the Gospel, one verse, a feast, a rite, a person?
- Which subjects are really **discussed**, and which are only touched? Only the first become issues of the sermon; one that merely flashes by stays out.
- Which questions are answered **without ever being asked**?

There may be two main subjects, but there is always **one main board** (step 5). Subjects are labels, not necessarily headings.

### Step 3: cut into passages
From the times of the VTT, exactly: `from` is the start of the first word, `to` the end of the last (over MCP: `get_cues`; without a connection: from the VTT itself, `00:04:12.500` is 252.5). The app itself adds half a second of air on both sides when it plays. **The end of a VTT line is not the end of speaking:** a line usually ends where the next one begins. Do not read pauses out of it, and do not plan the boards around pauses. Each passage gets labels, and they may lie on top of each other:

| Label | Says |
|---|---|
| **what it does** | explanation, example, witness, question, thesis, story, appeal, attention |
| **which thought** | the card on the board |
| **which issue, and how important for it** | *core*: without it one does not understand the answer · *support*: helps · otherwise it belongs elsewhere |
| **what it needs** | the passage without which it would be misunderstood: usually an earlier one, for a provocation its later resolution |

- **The board grows in the order of the passages.** At the beginning only its bones are there (the title, the names of rows, the ends of a scale); each passage brings what its `on` and `links` name, and it stays. So each passage names **what it introduces, not what comes later**. If he announces three things and explains them one after another, the passage of the announcement names the thing they hang on, and each of the three comes with its own passage. What nobody names comes by itself with the last passage; there is no field for "appear at".
- **Hardly anything goes away.** What was only a help and would now be in the way (an example, a refuted objection, a first wrong picture) may be hidden with `hide`; what has done its work but is worth looking back to stands back with `back`. In doubt `back`, mostly neither. Never hide what the board is about, nor something he speaks of again shortly after.
- One explanation may be scattered: it starts, ten sentences of something else follow, it goes on.
- One and the same passage is core for one issue and unimportant for another.
- One thought has **a list of places**, all equal.
- **Provocation and resolution.** Many preachers provoke first and resolve afterwards. The sentence that makes people sit up and its resolution belong into one passage; if too much lies between them, make two and let the provocation name its resolution in `needs`. Such a sentence is never offered alone, and gets a context note (11).

### Step 4: hang it into the map
For every thought ask first: does it exist already? Under another name? Only then make a new card. An example belongs to the statement behind it, not to its costume: for example, a doctor with a hard diagnosis and a plumber with an expensive bill are the same card in two dresses (*the truth is needed so that something can become better*).

### Step 5: choose or build the boards
With `guide-boards`: first the relation between the thoughts, then the template, then the drawing.

**a) Begin with the one main board.** It is the thought of the **whole** sermon in five to seven things and the words between them, usually a `net`. It is complete from the first second, and the listener comes back to it again and again. Read it aloud along the arrows: it must be the sermon in four or five sentences. If it is not, change the board, not the sentences.

**b) Then at most five or six boards beneath it.** Each is a child of the main board, or of one of its children, so that everybody can go there and back. A new board only when the sermon **stays** there; for a thought that passes by, a mark on the board that is already open is enough. As a measure: no change of board more often than every 40 seconds, no board for less than 8 seconds. When a passage is too short for the way, the app stays and marks the thing where it can already be seen.

**c) An example that is told does not move the board.** The examples stand behind an `aside` ("Examples"). The passage points at it (`"@tab/…#examples"`), not into the list, and `own` says the concrete word beneath the board.

- Choose the depth this sermon needs: the simple board of a subject, the closer one, or the full one.
- Keywords, not sentences.
- Objections and arguments that do not hold: a board of their own, with the author's answer, so that the picture stays calm. On the main board only the thing they object to, as a child.
- Every board stands alone and has a short version (`short`).

### Step 6: say how a child looks in its parent (`inside`)
What does this parent need of the child? Often only three or four elements, in another order or form, with **additional connections** to what stands beside it. When the child is opened, none of that counts any more.

### Step 7: connect
Name the connections and their kind. Mark which of them are really **spoken** in this sermon, with the passage; these grow on the board while they are said.

### Step 8: check yourself
- Every passage against the words of the VTT at its place.
- Every card marked as said: did he really say that, or is it your conclusion?
- Does the general wording fit his other sermons on it?
- Listen in your mind to the core passages alone: is the answer understandable, and is it still what he meant?
- `check_import`, until nothing is left. Without a connection the app runs the same check when the author imports the file; then go once more through every `ref`, every place of a form, every `id` in `on`, `links` and `needs`, and every quote with its time.

### Step 9: hand over
One JSON (`collection-set`), and at most ten lines for the author: main and side subjects, what is new on the map, what you were unsure of, where a piece is missing.

## 6. What you decide, and what you ask

| Alone | Ask the author |
|---|---|
| cutting, labels, order, template, wording of labels | is this thought his? |
| core and support | delicate places, words easily misused |
| which board, which depth | new thoughts that no text of his carries |
| obvious misheard words, as proposals | misheard words that change the meaning |

If something was not discussed, take the most probable and say so. Do not ask him about form.

## 7. What the author does: one minute

1. The main board, the new things marked: *is this the way your sermon goes?* Fits / change.
2. The subjects: fits / change.
3. The places to listen to: one tap plays exactly that place, he answers, the next one comes.
4. What is not from him: mine / not mine / I say it differently.

So prepare the import for this minute: few open points, each with its exact place. The app offers the answers itself (as it stands, the likely words, his own words).

## 8. What the listener sees

- **The board of the subject**, two levels, everything readable.
- **What was said here**, at the press of a button.
- **The walk:** the sermon begins on its main board. Before going in, the thing we go into is marked; it becomes the title, and the way back leads out again, always over the board both have in common. The board grows: what is spoken of for the first time comes, in the way of its form, and is underlined; what was there before stands still and helps to understand. Whoever prefers the whole board from the beginning switches "Build up" off. Without sound and by hand it is the same way, board after board.
- **The concrete words** of this sermon (`own`, `caption`) stand in one line beneath the board, never on it.
- **Only what he needs:** the core passages of one question, one after the other, also across several sermons, with the hint on what occasion each was said.
- Always one tap to the whole sermon. Most people will simply choose by date, and that stays the simplest way.

## 9. How it grows

- The next sermon on the subject adds an argument: it is hung in at its place, the structure stays.
- The same subject may have several boards with different pictures. The one chosen in a sermon is **one** way to show it, not the subject itself.
- If a question is split or joined, only the passages that hung there are looked at again.

## 10. Example: one sermon taken apart

> **This is an example.** A generalised sermon on living together before marriage, with invented times. It shows how to think, not what to write. Do not take over its content, its subjects or its templates; every author and every sermon is different.

**Subjects.** Main: living together before the wedding · sex before the wedding. Two different subjects that were treated together. Side: when is a decision free? · conflict in a family · why the Church speaks of sin. The feast of the day is no subject.

**What was found honestly.** The first subject is argued at length, the second is named and hardly argued. So most of the second board is marked "not said here". That goes into the ten lines for the author.

| The thought | What was done with it | Why |
|---|---|---|
| A doctor who must tell of a serious illness | card with the role *picture*; behind it: *the truth is needed so that something can become better*; variant: a plumber. Template `ways`: honest → unpleasant now, therapy possible; glossed over → feels good, the illness stays | it can be exchanged; each way has its good and its hard side, and the good feeling **is** something good |
| Living together | template `balance`: good (cheaper, near each other, not alone) · price (bound before the decision, a yes with a return ticket) | good and price of one thing |
| Sex before the wedding | the same template, because it is the same pattern of thought; the price as a `chain` going down | the parallel is seen at once |
| "400 thousand in debts" | card "shared debts", with `own`: "400 thousand". It hangs under "bound before the decision", **and** in the table of the free yes | one card on two boards |
| "We slipped into it" | a `chain` of four steps; in the parent only two of them, with a line to "decided" on the other side | `inside` |
| When is a yes free? | one board for this decision, one general board "What is a free decision?" as a `scale`, with the addition that none is completely free, and a *gap*: what makes it free? | the general board serves many sermons |
| "We must test it first", "only a piece of paper" | a board "Objections", reachable from both subjects, with a reply to each | the main picture stays calm; one objection stands on two boards and is one card |
| A sentence that shocks and is resolved three sentences later | one passage with both, and a context note | never alone |

**Passages** (times invented):

| From – to | Does | On the card | Living together | Free decision |
|---|---|---|---|---|
| 1:10 – 1:45 | example, attention | the doctor | support | – |
| 1:45 – 2:20 | explanation | the Church recognises, it does not invent | core | – |
| 4:00 – 5:30 | explanation | evil is not yet sin | – | – |
| 8:15 – 9:40 | explanation | I give my life | support | **core** |
| 9:40 – 10:05 | question, example | shared debts | **core** | **core** |
| 10:05 – 10:35 | explanation | being able to say no until the last day | core, needs the one before | **core** |

Whoever asks about living together hears four of these, one after the other, and not the part on evil and sin.

**A child within its parent, as data:**

```json boards
{ "boards": [
  { "ref": "@tab/wslizgnac-sie", "name": "Jak się w to wślizguje", "short": "Małe kroki, żadnej decyzji",
    "form": "chain", "items": [
      { "id": "kroki",  "card": "@mysl/male-kroki",       "place": "step" },
      { "id": "nigdy",  "card": "@mysl/nigdy-nie-wybrane", "place": "step" },
      { "id": "tak",    "card": "@mysl/tak-juz-jest",     "place": "step" },
      { "id": "przyjac","card": "@mysl/przyjac",          "place": "step" } ] },
  { "ref": "@tab/wolne-tak", "name": "Wolne „tak”", "short": "Czy mogę się dać, czy jestem już związany?",
    "form": "table",
    "columns": [ { "id": "secure", "name": "zabezpieczyć" }, { "id": "give", "name": "dać siebie" } ],
    "rows": [ { "id": "what", "name": "Co nas trzyma?" }, { "id": "how", "name": "Jak do tego doszło?" } ],
    "items": [
      { "id": "dlugi",  "card": "@mysl/wspolne-dlugi", "place": "what/secure" },
      { "id": "osoba",  "card": "@mysl/ta-jedna-osoba", "place": "what/give" },
      { "id": "slizg",  "board": "@tab/wslizgnac-sie", "place": "how/secure", "label": "tak wyszło",
        "inside": { "form": "chain", "items": [
          { "id": "a", "of": "kroki" }, { "id": "b", "of": "nigdy", "label": "nikt nie zdecydował" } ] } },
      { "id": "wybor",  "card": "@mysl/wybrane", "place": "how/give" } ],
    "links": [ { "id": "l1", "from": "slizg/b", "to": "wybor", "kind": "opposite" } ] } ] }
```

In the parent one sees two steps and a line to the other side. Opened, the board has its four steps, and the line is gone.

**Places to listen to.** A transcription sometimes loses small words. *"This does not leave me indifferent"* had become *"this leaves me indifferent"*. Such a place turns the meaning, so it is asked, with its exact time and the likely words.



---

## 11. Writing it down

One file in the format `collection-set`: the part `knowledge` with cards, issues and boards (`guide-boards` 10), the part `scriptorium` with the sermon. 

**The whole file, as small as it can be.** `circles` says for whom; `suggest` is `public`, `members` or `private`; the author chooses the real place at the import. One circle is enough for one sermon. If the base is still empty, the part `knowledge` also carries `kinds`.

```json set
{ "format": "recreatio/collection-set", "version": 1, "name": "One sermon",
  "circles": [ { "id": "all", "name": "Everybody", "suggest": "public", "belongsTo": [] } ],
  "parts": [
    { "circle": "all", "part": "knowledge", "document": {
        "format": "recreatio.cogita.course", "version": 1, "name": "Boards",
        "entities": [
          { "ref": "@zag/mapa", "kind": "@tablice/zagadnienie", "data": { "pytanie": "Po co mapa, skoro znam drogę?", "szukane": ["zgubić się"] } },
          { "ref": "@mysl/znana-droga", "kind": "@tablice/mysl", "data": { "nazwa": "znam drogę", "rola": "zarzut" } },
          { "ref": "@mysl/objazd", "kind": "@tablice/mysl", "data": { "nazwa": "aż do objazdu", "rola": "odpowiedz" } } ],
        "boards": [
          { "ref": "@tab/mapa", "name": "Po co mapa?", "short": "Znana droga kończy się przy pierwszym objeździe", "about": ["@zag/mapa"], "depth": 1,
            "form": "question", "items": [
              { "id": "znam", "place": "usual", "card": "@mysl/znana-droga" },
              { "id": "objazd", "place": "answer", "card": "@mysl/objazd" } ] } ] } },
    { "circle": "all", "part": "scriptorium", "document": {
        "format": "recreatio/scriptorium", "version": 1,
        "entries": [
          { "kind": "text", "key": "kazanie-mapa", "data": {
              "title": "Mapa", "date": "2031-01-05", "status": "final", "kinds": ["sunday"], "audience": ["adults"], "topics": ["droga"], "summary": "Po co mapa komuś, kto zna drogę.",
              "boards": [ { "board": "@tab/mapa", "role": "main" } ], "issues": [ { "issue": "@zag/mapa", "role": "main" } ] } },
          { "kind": "delivery", "key": "mapa-niedziela", "data": {
              "texts": ["@kazanie-mapa"], "date": "2031-01-05", "occasion": "Niedziela", "audience": "dorośli",
              "transcript": "[0:01] Mapy nie potrzebuję, przecież znam drogę. Tak mówi każdy, aż do pierwszego objazdu.",
              "cues": "WEBVTT\n\n00:00:01.200 --> 00:00:04.000\nMapy nie potrzebuję, przecież znam drogę.\n\n00:00:04.300 --> 00:00:07.900\nTak mówi każdy, aż do pierwszego objazdu.",
              "passages": [
                { "id": "p1", "from": 1.2, "to": 4.0, "quote": "Mapy nie potrzebuję", "on": ["@tab/mapa#znam"], "kinds": ["attention"], "issues": [ { "issue": "@zag/mapa", "role": "support" } ], "needs": ["p2"] },
                { "id": "p2", "from": 4.3, "to": 7.9, "quote": "Tak mówi każdy", "on": ["@tab/mapa#objazd"], "kinds": ["explanation"], "issues": [ { "issue": "@zag/mapa", "role": "core" } ] } ],
              "corrections": [ { "id": "c1", "at": "0:01", "quote": "Mapy nie potrzebuję", "was": "Alone it sounds like his own opinion", "right": "He repeats what others say; the next sentence answers it", "kind": "context" } ] } } ] } } ] }
```

The words of the fields are in the author's language, as his cards are, and so are the ten lines. The `name` of a document only names the file; the author chooses the base when he imports.

Values of `kinds`: <!--sermon-kinds-->. Of `audience`: <!--audiences-->. For a sermon that is stored already, send only its `id` (or `key`) with the new fields; everything else stays.

**On the text**: `title`, `date`, `status` (`idea`, `draft`, `revision`, `final`), `summary` in a sentence or two, `topics` as the author writes them, `boards` and `issues`. Of the `boards` **exactly one** is `"main"`; the others the passages point to follow as `"side"`, in the order in which the sermon comes to them, and each can be reached from the main one through its children. Of the `issues`, `"main"` is a centre of the sermon, `"side"` is discussed as well, or helps; there may be two centres.

**On the delivery**: `texts` with the text it belongs to, `date`, `occasion`, `place`, `audience`, `transcript` (paragraphs that begin with their time, `[4:12]`), `cues` = the subtitle file as text (or `vttPackage` with a ZIP), `passages`, in `corrections` the context notes (`"kind": "context"`; `at`: the second in which the quoted words begin, `"6:12"`, from the cues; `was`: how the words sound alone, `right`: what was meant), and in `questions` the misheard words.

| A passage | |
|---|---|
| `id` | lasting, unique in this delivery |
| `from`, `to` | seconds with decimals, from the cues |
| `quote` | its first words exactly as they stand in the cues; the check compares them with the time |
| `on` | what is being spoken of: `"@tab/…#item"`, or `"@tab/…#item/element"` for an element of `inside` (also of a `flat` block); several are allowed, usually one to three. An example that is told: the `aside` |
| `kinds` | <!--spoken-kinds--> |
| `issues` | `[{ "issue": "@zag/…", "role": "core" }]`: `core` or `support` |
| `needs` | ids of passages without which this one is misunderstood; they are played with it, and what those need too, in the order of the recording |
| `own` | the concrete words of this sermon for the card, short: "400 thousand". With several places in `on` they belong to the first card |
| `links` | connections that grow while this is said: `"@tab/…#l1"`. A connection brings both its ends; one that nobody names comes as soon as both ends are there |
| `back` | seldom: what stands back from this passage on, quiet and still readable; written as in `on` |
| `hide` | the exception: what is gone from this passage on, its place stays empty; written as in `on`. Spoken of again, it comes back to the same place |
| `caption` | a few words while it is said. `own` and `caption` share one line beneath the board; `own` goes first |
| `doubt` | only when you are not sure: one sentence, what the author should listen for. It becomes a place to listen to |

A misheard word is an open point of the delivery: `{ "id", "text", "from", "to", "heard", "likely" }`. `heard` stands exactly so in the transcript, `likely` is what was probably said. The author hears the place and chooses; the transcript changes only then. Never correct a transcript by yourself.

```json delivery
{ "passages": [
    { "id": "p1", "from": 12.4, "to": 21.9, "quote": "And then somebody asks me", "on": ["@tab/razem#l"], "kinds": ["question", "attention"],
      "issues": [ { "issue": "@zag/przyklad", "role": "support" } ] },
    { "id": "p2", "from": 22.3, "to": 48.75, "quote": "The answer is short", "on": ["@tab/razem#m", "@tab/razem#skad/y"], "kinds": ["explanation"],
      "issues": [ { "issue": "@zag/przyklad", "role": "core" } ], "needs": ["p1"], "own": "a short answer", "links": ["@tab/razem#l1"] } ],
  "questions": [ { "id": "h1", "text": "Is a small word missing here?", "from": 30.1, "to": 33.4, "heard": "it leaves me cold", "likely": "it does not leave me cold" } ] }
```

**How the author's minute is built from this.** The main board and its children come from `boards`, the subjects from `issues`, the places to listen to from `doubt` and the misheard words, "what is not from him" from cards that no passage carries. So set `doubt` rarely and precisely, and let no card stand without a passage unless the author's other texts carry it. The passages need not cover the whole recording, and one that answers no issue has no `issues`.

**When he speaks about a gap.** If this sermon says what a `gap` was waiting for, make an ordinary card of his words, with its passage, and name it in the ten lines; the gap itself stays until he removes it. If he only says that he does not know, hang the passage on the gap with a `doubt`.

**Check it** with `check_import` (format `collection-set`, `collection` = the base when several are shared). It compares every quote with its time, every item and connection with its board, and says when the core of an answer needs a passage that is missing. It also names every board that cannot be reached from the main board, several main boards, more than six boards, too many changes and stays that are too short. A complete made-up example: `example-sermon-boards`.
