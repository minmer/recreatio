# The Guardians of Knowledge, people one can talk to, the house, and two buttons instead of a menu

*(The owner's order of 2026-12-24, kept as given. It continues [MAP-USE-ORDER.md](MAP-USE-ORDER.md); where the two disagree, this one
wins. The reference page `waechter-beispiel.html` named below did not reach the repository with the order.)*

You are working in the repository `minmer/recreatio`, in the Cogita world map (`frontend/src/app/cogita/worldmap/`). Build all of this in one go and check it in a real browser before you report.

This order was written against commit `bda4480d`. It continues `documentation/world-map/MAP-USE-ORDER.md`. If parts of that order are still open, finish them first. Where the two disagree, this one wins. If the code has moved on, trust the code and keep the intent.

**Reference:** `waechter-beispiel.html` (attached). Open it at 390 x 844 and at 1280 x 800 and play it once before you start: challenge the region, answer wrongly once, retreat, talk to both people. It shows the *behaviour and the mood* the owner accepted. Its world, texts and drawing code are only an example. Do not copy them. Build it with the existing renderer, terrain and figures of the app.

---

## 1. The rules (they decide whenever something below is unclear)

1. **It looks like a challenge, but the words stay peaceful.** No "attack", "enemy", "battle", "lost" in any visible text.
2. **The guardians are people. Their strength is their knowledge.** No shields, weapons, armour or monsters.
3. **Who knows it gets through quickly. Who does not finds out what is missing.** Nobody loses anything he already had.
4. **Every question counts.** A tower is won in the normal way, when nothing is missing any more.
5. **The question has the whole screen.** What the answer does is shown on the map, briefly and calmly.
6. **Subtle.** Small movements, soft light, few words. If an effect draws attention to itself, it is too strong.
7. **Nothing is hard-coded.** Everything comes from the data of the world.

## 2. Words

Put them into the locale files, in all three languages.

| Meaning | German | Polish |
|---|---|---|
| The one who guards a tower | Wächter des Wissens | Strażnik wiedzy |
| Challenge (instead of attack) | Herausfordern | Podejmij wyzwanie |
| Get to know (instead of train) | Kennenlernen | Poznaj |
| He gives way (instead of defeated) | Er gibt den Turm frei | Strażnik ustępuje |
| Retreat | Zurückziehen | Wycofaj się |
| He is still there | Er wartet auf dich | Strażnik czeka |

Write the English words in the same spirit. Replace the old words everywhere in the visible texts of the map. Internal names in the code may stay.

## 3. The guardians on the map

- Inside a region, one guardian stands on every tower that is not won. On higher levels none are drawn.
- He is a small person made of the four round forms that exist (`gl/models/figure.ts`), with empty hands, in quiet blue and violet tones, a little different from tower to tower. People who tell stories have clearly different colours.
- **His life hangs above his head as small soft lights: one light for each question that is still missing.** Up to seven single lights. From eight on, one short line of light that gets shorter. The exact number is in his box.
- Lights that he won back through wrong answers have a slightly warmer tone.
- A tower that has faded gets its guardian back, half transparent, with only the questions that are missing now.
- The box above a tower says how many questions are still missing.

## 4. The three challenges

| Start | Who takes part | Where they gather |
|---|---|---|
| Centre of a region | all guardians of this region | round the centre, to protect it |
| A tower: "Challenge" | only this guardian | he comes down and stands in front of his tower |
| A tower: "With foundation" | he and all unconquered towers he stands on | round his tower |

- **They come down from their towers and walk there.** They step down, walk over the ground, stand in a loose circle and look outwards. All of them within about three seconds, not exactly at the same time. A tap skips it.
- One quiet line says what is happening, for example "Die Wächter kommen zusammen und schützen ihr Zentrum".
- Before the start the box says honestly how much is still new: "Hier ist noch alles neu. Kennst du es schon? Dann zeig es." Next to it is always "Kennenlernen".
- **A region made of regions** (as built 2026-12-25, owner: "for every tower a separate guardian … let the user make this decision"): every guardian of the region stands in the arena from the start, one sector per direct sub-region in world order, then the region's own towers as one more sector (`model/challenge.ts`; there is no hidden cut). With more than 12 guardians or more than one sector, the start offers a choice in the card's place: "All at once (40)" or "In groups", plus which group begins. Groups are the sectors; a sector of more than 12 is split into equal parts named after it with a number ("Powstanie 2"). The device keeps the last choice and offers it as the default ("your last choice"); it is never forced.
- **Groups mode:** only the active group asks. The others stand dimmed in their sectors (greyer, their life one short bar). A right answer still counts at every guardian who holds the question, waiting ones included. The group bar above the arena stays for the whole run: "Gruppe 2 von 5 · Powstanie · 6 Wächter", with one segment per group (name, how many still stand, asking / waiting / done ✓). A tap on a segment, or a double click on a waiting guardian, switches the group. While a question is open the switch waits for "Dalej" (the segment shows a still "next"); during a moment it happens at once. When a group is done, the one chosen next asks, otherwise the next open group. All at once: the bar says "Alle auf einmal · 40 Wächter". The tries are the distinct missing questions of the whole run, whatever the mode.
- Drop the prediction ("Ile wież utrzymasz?"), the self-rating and the page with the size of the battle. One tap starts.
- The helpers that walk to a chosen tower are not shown during a challenge.

## 5. How a challenge works

**Life.** At the start a guardian has as many lights as his tower has question groups without fresh evidence. What was already proven elsewhere (review, laboratory) is not asked again.

**A right answer** puts out the light of this question. If the answer also contains easier knowledge, their lights go out too, also at other guardians. Whoever knows how Josef is related to Abraham does not have to say who Isaak's father is.

- New optional key on a question: `"covers": ["@question", …]`, the easier questions that a right answer contains. Follow it through several steps, without loops.
- Two questions with the same `"fact"` already count as one. Keep that.
- Without `covers`, an answer counts only for its own question. **Never guess it from the prerequisites of the towers.**
- A covered question counts as evidence, but it comes up for review earlier than one that was really answered.

**A wrong answer** makes the guardian stronger: this question stays, and he gets one more light. So two questions are needed now. He also grows a little, up to a fixed limit. Then:

1. Show the right answer and one line of explanation, with "Weiter".
2. Next comes an easier question: one that this question covers, otherwise one from the foundation of the tower.
3. Then the same guardian asks again.

When the questions of a tower run out while he still has extra lights, ask those that were answered wrongly again, with another variant if there is one.

**The order.** First the question that puts out the most lights at once. With equal numbers the deeper tower first. The learner may tap a guardian at any time; then this one asks next.

**It has no end of its own.** No number of questions, no limit of mistakes. It ends when all guardians have given way or when the learner retreats.

**A guardian without lights gives way.** He bows a little and goes. His tower sinks, his land becomes the learner's, and small flowers come up there. This cannot be undone by the rest of the challenge.

**Retreat.** Always possible, without a warning.

- What is won stays won.
- Every other guardian has the same life as before the challenge. The extra lights are gone, and half-finished work does not count for the tower.
- Say what was close: "Isaak: Es fehlte nur 1 Frage." At most two such lines. The first button leads to learning exactly what was missing.
- The answers themselves stay recorded as ordinary answers. They move the review clock, and people know them (section 7).

For this, answers from an unfinished challenge must not win a tower through `towers.ts`. Mark the towers that were won in the run, and let answers with the `via` of this run count as tower evidence only for those towers. Sampling (`SAMPLE_STEP`: two right answers hold a tower) and derived evidence from towers above no longer win a tower for new answers. Towers that are already won stay won. Write a check for all of this.

**Time.** A late answer is no longer wrong. Remove the visible countdown. Whoever answers quickly gets a slightly brighter light. At the end the learner sees his own time. Nothing else depends on speed.

## 6. What one sees

**The question** fills the screen. At the top left there is only the circle: the guardian, and round him a ring with his lights. A tap on it leads to the map with all guardians, "Weiter" and "Zurückziehen". The question uses the ordinary `CardFace`.

**After a right answer** the map appears for about two seconds:

1. The camera shows the towers that are concerned and the guardians.
2. The light starts at the tower of the question and runs **along the paths** to the towers whose easier knowledge was contained. So one sees where it comes from.
3. The lights above these guardians go out. Only their names are shown.
4. The next question comes by itself. A tap skips the map.

**After a wrong answer** one sees the guardian grow and get his light, with one line. Then it goes on.

**The rules are never written on the screen.** They are part of the guide behind "?".

**The mood of the world.** The owner wants it to be beautiful and subtle:

- Warm, low sun with long soft shadows. Calm colours, clearly less saturated than today. The colours of the regions stay recognisable but let the grass through.
- Shallow, brighter water along the coast that slowly becomes deep.
- Trees in small groups with small differences, not evenly spread.
- Paths belong to the ground, with soft edges, but are clearly visible. Borders stay clear thin lines. The frontier of one's own land is a soft, warm orange, not a thick band.
- Light is small and warm. No flashes, no explosions, no shaking camera, no counters flying around.
- Everything also has to work in the simple 2D picture, with reduced motion and in the dark look. Measure the frame rate before and after on the weakest graphics tier. It must not get noticeably slower.

## 7. People who tell stories

The coloured circles with initials above the walking people go away (`mark` in `m3Walkers.ts`, the badge in `Map3D.tsx`, `rg-walker-badge` in `MapView.tsx`). Instead:

- **A small speech bubble:** one can talk to this person now. It is visible on every level.
- **A small lock:** not yet. It is visible only inside the region the story belongs to, or when one is close.

A tap on somebody with a lock opens his box above him. He speaks himself, one or two sentences: "Bevor wir reden: Zeig mir, was du schon weißt." Buttons: "2 Fragen beantworten" and "Kennenlernen".

- **He asks only what his story really needs, and only what is not known yet.** Everything the learner has already answered correctly is skipped, wherever that was, as long as it is fresh. If nothing is left, he has a speech bubble from the start.
- `"needs"` of an episode may now also name single questions (`"@question"`). Then exactly these are asked. For a needed tower without named questions, take its widest questions, at most three.
- Questions look the same as in a challenge, with this person in the circle. A wrong answer has no consequence: show the right one and ask again later. One can leave at any time and keep what was answered.
- At the end the lock turns into a speech bubble, he says a friendly sentence, and the button is "Zuhören".
- New optional keys on an episode: `"before"` (what he says with a lock) and `"welcome"` (what he says afterwards). Without them use a general sentence from the locale files.

This replaces the rule that the beginning of every story is open to everybody. Stories with `"needs": []` stay open to everybody.

## 8. The house says what to do now

A tap on the house opens its box, for everybody and at any time. It uses the same function as the next step (`model/nextStep.ts`), so the house, the glowing thing and the travel book never say different things.

- **Somebody who has already begun** reads the next step: what, why, about how long. "Weiter" goes there and starts it at once.
- **A new person** reads where to begin: the region that needs nothing before it, with its question. "Anfangen" starts its first existing step.
- **If several regions are equally good to begin with,** show two or three with their questions, each as a button.
- **"Etwas anderes"** shows at most two other sensible things, and "Das kenne ich schon", which leads to the challenge.
- **If everything is done,** say so and offer a workshop or a story to hear again.
- It never shows only numbers or a list of towers.

## 9. The menu: two buttons, nothing else

Today the map has a title bar with "back" and full screen, "Ogólny", the breadcrumb, "2 sytuacje", "Mapa ▾", "?", full screen again, and the light. On the map there remain:

1. **The circle at the top left:** the travel book.
2. **"?" at the top right:** the help.

| Today | New place |
|---|---|
| Situations | gone: the house and the next step |
| Breadcrumb | travel book, regions |
| "Ogólny" (switch map) | travel book, view. Only if there is more than one map |
| "Mapa ▾" (layers) | travel book, view |
| Light, graphics | travel book, view. Automatic unless one chooses |
| Full screen (twice) | travel book, view, once |
| Title bar and "back" | gone. "Welt verlassen" at the end of the travel book. The back gesture works as before |
| Compass | appears only while the map is turned |

- **"?" is always closed at first.** Remove `legendShownOnce`, the state `'auto'` and `LEGEND_AUTO_MS` in `MapView.tsx`. It opens only on a tap, and closes on a tap anywhere else or on Escape.
- Inside "?": "Einführung starten" (the existing tour, extended by the guardians in three short steps), and below it the few signs that are really on the map now. Nothing more.
- "?" replaces the rule "at the top there is only one circle" for the map. In the laboratory nothing changes.
- **The arrow to the house for new people stays.** The guide no longer has to be a button in the box of the house.
- During a question, "?" and the travel book are not visible.
- Go through every entry of the old bars and show in your report where it is now. Nothing may get lost.

## 10. How to work

- Never commit, push or deploy. Never write to a production database. Do not touch `docs/`.
- Follow `CLAUDE.md`: every text in English, German and Polish. Run `npm run app:i18n`, `npm run app:style` and `npm run app:check`.
- Keep the logic pure and separate from the picture: who asks next, life, covering, retreat. Test it without a screen, also with random answers.
- Remove what this order replaces. Update the `app-wm-*` checks to the new behaviour. Do not weaken a check only to make it pass.
- Add the new keys (`covers`, questions in `needs`, `before`, `welcome`) to the import format, the import check, the export and the guides in `templates/cogita/`. Explain to authors when a question really covers another one.
- Record in `documentation/world-map/map-decisions.md` and `documentation/cogita-world-concept.md` which older decisions are replaced: the attack as a sample with 12 to 20 questions, two right answers hold a tower, derived evidence wins the towers below, a late answer is wrong, the prediction, the beginning of every story is open, the legend opens by itself, one circle at the top.

**Check in a real browser** at 390 x 844 with touch and at 1280 x 800 with a mouse, in 3D and in 2D:

1. Open the map: two buttons, "?" is closed. Reload several times: it stays closed.
2. Challenge a region and answer everything correctly: with `covers` fewer questions than there are, without it all of them.
3. Always answer wrongly: the guardian grows up to his limit, and the game neither ends nor gets stuck.
4. Win two towers, half-finish a third, retreat, reload: two are won, the third has its full life.
5. The same with review and laboratory answers in between.
6. Challenge a single tower, and a tower with its foundation.
7. Let a guardian ask next by tapping him, on the map and in the circle.
8. A region with 30 towers and one with three nested levels: never a crowd.
9. A person with a lock: only the missing questions. Answer one of them elsewhere first: it is no longer asked.
10. A person whose knowledge is complete has a speech bubble at once.
11. The house for a new person, in the middle, and when everything is done.
12. A tower with 20 questions: the life above the head stays small and readable.
13. Class view, picking for a class, following a teacher and playback still work.

## 11. Report

Write the report in simple German. Say first what works now. Then name what you checked, what you could not check, where you deviated from this order and why, and which questions are left for me. Add screenshots of the phone and the computer for: the open map, the guardians at the centre, a question, the light on the paths, a won tower, a person with a lock and with a speech bubble, the house, the travel book. Also list the worlds in which no question has `covers` yet.
