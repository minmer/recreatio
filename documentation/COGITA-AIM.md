# The aim: what each part of Cogita is for

This file says **where everything belongs and why**. It holds for every change, today and in later years.
It lies in `documentation/COGITA-AIM.md`. Other documents say how something is built; if one of them contradicts this file about the division, this file is right, and the contradiction is reported. The table "what belongs where" in the code (`library/belongs.ts`), the import guides and the help page say the same as this file and are changed together with it. Only the owner changes this file. **(P)** marks a proposal that he has not confirmed yet.

## 1. The aim

A person finds a text, understands it, makes something of it, and helps others to learn it. Cogita carries this whole way without a break:

> **source → meaning → learning**, and **source → new work → which is a source again**

- From every sentence one learns there is a way back to where it comes from.
- From every source one sees what has been made of it.
- Every thing stands in one place only. All others point at it.

If a change makes this trail longer, breaks it, or creates a second place for the same thing, it is the wrong change.

## 2. The parts

**Recreatio** arranges people: who, when, where, which group, who may do what. **Cogita** is the roof over five parts that work with knowledge. In daily speech "Cogita" often means the knowledge base; its name is **Lexicon**.

| Part | Its question | Its task | Smallest thing |
|---|---|---|---|
| **Bibliotheca** | What is there? | keeps what is finished and can be cited | a passage of a source |
| **Lexicon** | What does it mean, and is it true? | describes and orders knowledge | an entry: term, person, place, event, thought |
| **Orbis** | How does one learn it? | explains, lets practise and test | a question in a group of a tower |
| **Scriptorium** | What am I making of it? | the workshop: plans, drafts, new forms out of parts | a piece of a work in progress |
| **Cantorium** | How does it sound? | records, brings voices together, mixes | a track |

### Bibliotheca
**Holds:** sources, by others **and my own finished ones**: books, Scripture, the breviary, songs, sermons as written and as spoken, recordings with transcripts, pictures, maps, sheet music. Each whole and divided into parts. Authors, editions, rights. For each text its versions and the places where they stand.
**Never holds:** drafts, explanations and questions written for our learners, notes on what is still to be done. (A textbook with its own questions is of course a source.)

### Lexicon
**Holds:** short, exact entries that stand on their own, without any world. A **thought** is one statement with its sources, and each source says whether it supports, contradicts or explains. Several Lexica may describe the same field from different points of view.
**Never holds:** long explanations, questions for learners, whole texts, the author's work plan.

### Orbis
**Holds:** worlds with regions, towers, groups of questions, bridges, stories, laboratories, filters.
**Never holds:** a definition of its own that contradicts the Lexicon, whole source texts, somebody's learning progress. Answers belong to the learner and are kept once, with the question.

### Scriptorium
**Holds:** everything of mine that is not finished: plan, script, a sermon in preparation, a lesson plan, a book in work, a new order made of parts of other sources, points still open, what is to be improved.
**Never holds:** copies of sources. A form points at parts.

### Cantorium
**Holds:** sessions, tracks, mixes.
**Never holds:** the finished recording as its only home. When it is done it is a source in the Bibliotheca.

## 3. Rules that always hold

1. **Once.** One thing, one place, one address. Used elsewhere means pointed at.
2. **Pointing, not copying.** The one exception is a short quotation. It keeps its words, its version and its place, so that it stays right even if the source changes.
3. **Finished is a state, not a copy.** When a work is finished, the same thing with the same id stands on the shelf of the Bibliotheca. A new version is worked on in the Scriptorium and then takes its place; quotations go on naming the version they quoted.
4. **Text, version, place.** What is meant, one exact wording, and where it is printed or said are three things. The order SOURCES-SYSTEM.md says how this works.
5. **Direction.** See section 4. Links back are computed and shown, never stored.
6. **Public is the base.** The narrower circle points at the wider one and adds to it. The wider one never knows about it. Public things point only at public things.
7. **Rights travel with the text,** through every part, into every form, page, tower and export.
8. **The computer proposes, a person decides.** This holds for merging, matching, moving, deleting and for everything an AI prepares. The connector only reads.
9. **One way for one job.** One reader, one search over all parts, one model of places, one way to cite, one import with a preview. A part may add to it, but does not build its own.
10. **Each part is of use alone.** Somebody who only learns never has to know about the other four.
11. **Ids and addresses last.** They stand in books, QR codes and other people's texts.
12. **Learning does not break.** Nothing that is rebuilt may take a learner's answers or wins away.

## 4. Who points at whom

| From | may point at |
|---|---|
| Bibliotheca, sources by others | other sources |
| Bibliotheca, my own finished works | what they were made of, in any part |
| Lexicon | Lexicon, Bibliotheca |
| Orbis | Orbis, Lexicon, Bibliotheca |
| Scriptorium | everything |
| Cantorium | Cantorium, Bibliotheca |

- **Nothing unfinished is a foundation.** Lexicon and Orbis may rest on a work of mine when it is finished.
- **Each world and each Lexicon says in its settings what it may rest on.** The general world, the base for all others, rests only on sources that hold for everybody, not on my own sermons and texts. A world with a point of view of its own, built on top of it, may use them. The import warns when a source does not fit this setting.
- A thought rests on the source it comes from, not on a sermon that only repeats it (P).
- Orbis goes to the Bibliotheca directly when exactly this passage is meant, for example a verse on a slide. When a source supports a statement that holds without the slide, it hangs on the thought in the Lexicon.
- Orbis explains at length what the Lexicon defines in short. If a tower simplifies, it says so. If the definition changes, the author sees which towers build on it.

## 5. How the parts play together

| What happens | The way |
|---|---|
| I read a book and find a good sentence | Bibliotheca: the passage becomes a quotation → Lexicon: it supports a thought |
| I prepare a sermon | Scriptorium: plan from passages, thoughts and blocks → preached, recorded → finished: a source in the Bibliotheca, written and spoken version side by side |
| I pray the breviary | Bibliotheca: psalms, hymns, readings → a form whose order depends on the date |
| I build a world for class 7 | Orbis: towers, resting on Lexicon and Bibliotheca, with a filter for the class |
| A pupil does not understand a word in a tower | Orbis → the entry in the Lexicon → its source → back to the same place in the tower |
| Pupils compare two documents | Bibliotheca: two passages → Orbis: laboratory with tasks |
| I write a book out of sermons and lessons | Scriptorium: a form that points at finished works → finished: a new source |
| The choir learns a song | Bibliotheca: words and sheet music → Cantorium: tracks → finished recording in the Bibliotheca |
| All this for a group, on a day | Recreatio: who, when, who may see it |

**What one sees.** One entrance, one search. Each thing has one page with the same four answers in every part: what it is · what it rests on · where it stands · what has been made of it.

## 6. Where does a new thing belong?

Ask in this order. The first yes decides.

1. Does it arrange people, times, places or permissions? → **Recreatio**
2. Is it still being made? → **Scriptorium** (sound: **Cantorium**)
3. Is it a finished wording, sound or picture that somebody could cite? → **Bibliotheca**
4. Is it a statement or a description that holds on its own? → **Lexicon**
5. Is it there so that somebody learns, practises or is tested? → **Orbis**
6. No yes, or two? It is probably two things. Divide it. If that does not help, ask the owner and add the answer to this list.

| Thing | Place |
|---|---|
| Prayer book, songbook, breviary, collection of sermons | the texts in the Bibliotheca; the order is a form, made in the Scriptorium, finished on the shelf |
| Own translation | a version in the Bibliotheca, with "own translation" |
| Lesson plan | Scriptorium (P); it points at towers and sources |
| Worksheet | a form from Scriptorium parts; its questions stand in Orbis (P) |
| Exam task | the printed paper is a source; the question to practise is in Orbis and names it (P) |
| Core curriculum | the document is a source; what it demands becomes a filter in Orbis |
| Glossary in a book | stays in the book; the entry one works with is in the Lexicon and names it |
| Picture, map | Bibliotheca; a tower or an entry shows it |
| Laboratory, story | Orbis |
| Notes on a person, marks, attendance | Recreatio, never in the five parts |
| "This must still be improved" | Scriptorium, also when the work itself is already finished |

## 7. What is still different today

| Today | Aim |
|---|---|
| The Bibliotheca is described as "what others have written" | also my own finished works |
| Liturgia is a kind of collection of its own | sources in parts, and a form that depends on the date |
| Blocks of sermons, quotations, psalms and songs are four ways of doing the same | one way: text, version, place |
| A place is a page or a number of one edition | it can be cited exactly and found in any copy |
| Pictures in source texts are missing, some formulas are broken | the source is complete |
| Rights are recorded in the liturgy only | one record beside every version, one decision what somebody sees |
| Missing texts are only links | shown in our look, fetched from the source |
| Earlier worlds lie beside the Lexicon | knowledge in the Lexicon, learning in Orbis; later, together with the owner |

All but the last stand in one order, SOURCES-SYSTEM.md, with one sequence of steps.

Go there **in small steps, each of use by itself.** The parts are extended, not built anew. If a step would need a big rebuild, say so and wait.

## 8. Before anything new is built

Answer these in writing, a line each:

1. Which question of which part does it serve?
2. Which thing does it create, and where does it stand, once?
3. What does it point at, and is that direction allowed?
4. Does something like it exist already, in any part? Then extend that.
5. What happens to rights, to narrower circles, to old addresses?
6. Can it be explained to a user in one sentence?
7. Does the trail from section 1 become shorter or longer?

If an answer is missing, ask the owner first.
