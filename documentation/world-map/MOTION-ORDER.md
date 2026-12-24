# Integrate animations into the Cogita world: fixed rules with exact values

(Owner's order of 2026-12-24, stored verbatim. Written against commit `bda4480d`; it comes after `MAP-USE-ORDER.md` and
`GUARDIANS-ORDER.md`. The reference `bewegung-beispiel.html` was not attached.)

You are working in the repository `minmer/recreatio`. Build all of this in one go and check it in a real browser before you report.

This order was written against commit `bda4480d`. It comes **after** `documentation/world-map/MAP-USE-ORDER.md` and after the order about the Guardians of Knowledge. Finish those first. This order adds movement. It does not change what things do, where they stand or what they say.

**Reference:** `bewegung-beispiel.html` (attached) shows rules M1, M2 and M4 to M8 with exactly the CSS from section 2. Try all three settings at its top. The values are tested. Its look is only an example.

---

## 1. Seven rules for every movement

1. **One reason.** A movement shows where something comes from, where it goes, what changed, or that something is running. If it shows none of these, there is no movement.
2. **It starts at once.** On the first frame after the tap. No delays, except the ones written below.
3. **It never blocks.** Every tap works during a movement. A new movement starts from the present position.
4. **One thing moves at a time.** Never two things that want attention. If several things change, they follow the order in section 4.
5. **Only `opacity`, `scale`, `translate` and `clip-path`.** Never `width`, `height`, `top`, `left`, `margin` or `box-shadow`. Never `transition: all`.
6. **Never `ease-in`, never bouncing, never a loop,** except for the two loops named below (M6 without a number, W8).
7. **The choice "Animacje" always applies** (`data-motion` from `ui/motion.ts`). *Reduced:* only fading, nothing moves. *Off:* the final state at once.

**Nothing moves:** while typing, while scrolling, with keyboard navigation, when a page is first shown, on the answers of a question, and on anything that is only touched by the mouse pointer.

## 2. The values

Put this into one new file `ui/moves.css`, loaded once for the whole app. These are the only times and curves for controls. Replace `bn-rise`, `rg-rise` and `rg-hint-in` with it.

```css
:root {
  --mo-press: 120ms;  --mo-change: 180ms;  --mo-open: 220ms;  --mo-close: 140ms;
  --mo-out: cubic-bezier(0.23, 1, 0.32, 1);      /* something appears or answers a tap */
  --mo-move: cubic-bezier(0.65, 0, 0.35, 1);     /* something travels from one place to another */
  --mo-from: 0.94;                                /* size a box starts from */
  --mo-give: 0.98;                                /* how far a button gives way */
}
:root[data-motion='reduced'] { --mo-from: 1; --mo-give: 1; }
:root[data-motion='off'] { --mo-press: 0ms; --mo-change: 0ms; --mo-open: 0ms; --mo-close: 0ms; --mo-from: 1; --mo-give: 1; }

/* M1 press */
.mo-press { transition: scale var(--mo-press) var(--mo-out); }
.mo-press:active:not(:disabled) { scale: var(--mo-give); }

/* M2 box above a thing: the outer element is placed by placeAbove, only the inner one (.mo-above) moves.
   Never both on one element: `scale` would also scale the `transform` of the placement, and the box would slide. */
.mo-above { transform-origin: 50% calc(100% + 16px); animation: mo-in var(--mo-open) var(--mo-out); }
.mo-above.is-leaving { animation: mo-out var(--mo-close) var(--mo-out) forwards; pointer-events: none; }
/* M3 menu: --mo-x / --mo-y = middle of its button, measured in the menu */
.mo-menu { transform-origin: var(--mo-x, 50%) var(--mo-y, 0); animation: mo-in var(--mo-change) var(--mo-out); }
@keyframes mo-in { from { opacity: 0; scale: var(--mo-from); } }
@keyframes mo-out { to { opacity: 0; scale: calc((1 + var(--mo-from)) / 2); } }

/* M4 marker: one layer as large as the bar, cut to the chosen option */
.mo-bar { position: relative; isolation: isolate; }
.mo-marker { position: absolute; inset: 0; z-index: -1; pointer-events: none;
  clip-path: inset(var(--t) var(--r) var(--b) var(--l) round 999px); }
.mo-marker.is-ready { transition: clip-path var(--mo-change) var(--mo-move); }
:root[data-motion='reduced'] .mo-marker.is-ready { transition: none; }

/* M5 switch */
.mo-knob { transform-origin: left; transition: translate var(--mo-change) var(--mo-move), scale var(--mo-press) var(--mo-out); }
[aria-checked='true'] > .mo-knob { translate: 18px 0; transform-origin: right; }
:root[data-motion='full'] [role='switch']:active > .mo-knob { scale: 1.18 1; }
:root[data-motion='reduced'] .mo-knob { transition: none; }

/* M6 progress in the button: --p = 0…1, a real number */
.mo-fill { position: absolute; inset: 0; transform-origin: left; scale: var(--p, 0) 1; transition: scale 240ms linear; }
.mo-fill.is-open { scale: 1 1; transition: none; animation: mo-breathe 1600ms ease-in-out infinite; }
@keyframes mo-breathe { 0%, 100% { opacity: 0.25; } 50% { opacity: 0.6; } }
:root[data-motion='off'] .mo-fill { transition: none; animation: none; }

/* M7 placeholder and content lie in the same grid cell */
.mo-swap { display: grid; }
.mo-swap > * { grid-area: 1 / 1; }
.mo-swap > .is-real { animation: mo-fade var(--mo-change) var(--mo-out); }
.mo-swap > .is-gone { opacity: 0; transition: opacity var(--mo-change) var(--mo-out); pointer-events: none; }
@keyframes mo-fade { from { opacity: 0; } }

/* M8 search field grows out of its symbol at the right edge */
.mo-search { clip-path: inset(0 0 0 0 round 999px); transition: clip-path var(--mo-open) var(--mo-out), visibility 0s; }
.mo-search.is-shut { clip-path: inset(0 0 0 calc(100% - 44px) round 999px); visibility: hidden; transition: clip-path var(--mo-close) var(--mo-out), visibility 0s var(--mo-close); }
:root[data-motion='reduced'] .mo-search, :root[data-motion='reduced'] .mo-search.is-shut { transition: none; }

/* M9 next question */
.mo-next { animation: mo-next var(--mo-change) var(--mo-out); }
@keyframes mo-next { from { opacity: 0; translate: 0 6px; } }
:root[data-motion='reduced'] .mo-next { animation-name: mo-fade; }
```

## 3. The rules for controls

| Rule | When | What moves | Values | Where |
|---|---|---|---|---|
| **M1 Press** | a button is pressed | it gives way and comes back | to 0.98, 120 ms | `.wk-btn`, `.wk-link-btn` with a surface, round buttons, tool tiles. Not on towers, people, answers |
| **M2 Box** | a thing is tapped | its box grows out of the tip of its pointer | 0.94 to 1 and fading in, 220 ms. Closing: 0.97 and fading out, 140 ms | everything placed by `ui/above.ts`: map and laboratory |
| **M3 Menu** | a menu, "?" or the travel book opens | it grows out of the button that opened it | 0.94 to 1, 180 ms | `PopMenu` in `chat/ChatKit`, help, travel book |
| **M4 Marker** | one of a few options is chosen | the marker glides to the new option | 180 ms | `ui/Segment.tsx`, `.cg-subtabs`, `.wk-tab` |
| **M5 Switch** | something is turned on or off | the knob slides, and stretches while pressed | 18 px in 180 ms, stretch 1.18 | new shared `ui/Switch.tsx`: sound, map layers, full screen, films on the device |
| **M6 Progress** | an action takes longer than 300 ms | the button fills from left to right | 240 ms from value to value | new shared `ui/WorkButton.tsx`: `WorldOnDevice.tsx`, opening a world, story or laboratory, import, saving in the Cogita editors |
| **M7 Placeholder** | content needs longer than 200 ms | the real content fades in over a placeholder of the same shape | 180 ms | `ui/Loading.tsx` gets shapes: question, story page, list, picture card, laboratory |
| **M8 Search** | the magnifying glass is tapped | the field grows out of the symbol to the left | 220 ms, closing 140 ms | only in the head of the travel book |
| **M9 Next question** | the next question comes | the new one fades in and rises 6 px, the old one is gone at once | 180 ms | challenge, people, review, laboratory questions |

**What must be exact:**

- **M2:** the placement and the movement need **two elements**. `placeAbove` writes `transform` on the outer one. Surface, pointer and movement belong to an inner one, so move the surface and `::after` from `.wk-above` to it. On one single element `scale` also scales the placement, and the box slides sideways (measured: up to 9 px). `placeAbove` keeps measuring the outer element, whose size never changes.
- **M2:** from one thing to the next: the old box is gone at once, only the new one grows. Never two boxes. A tap on a button works from the first frame.
- **M3:** windows in the middle of the screen (`Modal`) only fade in. They do not grow out of anything.
- **M4:** the marker is one layer behind the words, as large as the whole bar, and `clip-path` cuts out the chosen place. So nothing gets distorted. For `.wk-tab` cut out only the 2 px at the bottom. First showing, new language and changed size: put it in place without a movement. Several lines and sideways scrolling bars must work.
- **M6:** four states: *ready, running, done, failed*. The button never changes its size: reserve the width of its longest word. *Running* shows the real number ("4 z 12"). **Without a number, never invent one:** use the calm loop `is-open`. Once visible, it stays for at least 400 ms. *Done* shows a tick for 900 ms, then the button gets its next meaning. *Failed* says it in words, and a tap tries again. While running, more taps do nothing, and the state is read aloud (`aria-busy`, `aria-live`).
- **M7:** if it is shown, it stays for at least 300 ms. Placeholder and content lie in the same grid cell and have the same height. Nothing below may shift by a single pixel. The loading panel of the world stays as it is.
- **M8:** the cursor is in the field in the same tap, otherwise the keyboard does not open on the phone. It finds regions, towers, stories and laboratories by name, also without Polish diacritics. At most eight results. A tap goes there and opens the box.
- **M9:** after an answer only the colour of the chosen option changes (120 ms). Nothing changes its place.

## 4. The rules for the world

These run in the renderer (`map3d/m3Anim.ts`), not in CSS. The simple 2D picture shows the same with fading.

| Rule | When | What moves | Values |
|---|---|---|---|
| **W1 Camera** | one goes to a thing | it glides there, slow at the beginning and the end | 700 ms nearby, at most 900 ms. A touch stops it exactly where it is |
| **W2 Guardians gather** | a challenge begins | they step down and walk to the centre | 400 ms down, then at most 1.7 s walking, each 120 ms after the one before. Everything together at most 3.3 s |
| **W3 Knowledge spreads** | a right answer contains easier knowledge | light runs along the paths to the other towers | 1000 ms for every path, no matter how long |
| **W4 A light goes out** | a question is settled | the small light above the head grows a little and fades | 600 ms, to 2.4 times its size |
| **W5 A guardian gets stronger** | a wrong answer | he grows and gets one light | 13 % per mistake, at most 160 %, in 600 ms |
| **W6 A tower is won** | the last light is out | guardian, tower, land, flowers | guardian bows and fades 800 ms. After 200 ms the tower sinks for 900 ms and the land changes colour with it. Then the flowers come up in 600 ms |
| **W7 Lock becomes speech bubble** | the person is content | the lock fades, the bubble grows | 120 ms, then 0.6 to 1 in 220 ms |
| **W8 Next step** | always, at one thing only | a soft light breathes | 50 % to 100 %, one breath in 2.4 s. Draw it as a small page element with CSS above the map, so that the map itself stands still |
| **W9 The centre fills up** | a tower is won | the water in the basin of the region rises to the share of won towers | 800 ms, once, after W6. No waves |

**The order after a right answer:** W1, W4 at the guardian who asked, W3, W4 at the others, W6 for all who fall at the same time, W9, next question (M9). Without W3 and W6 this takes at most 1.5 s, with everything at most 5 s. **One tap anywhere jumps to the final state and to the next question.**

**The world rests.** When nothing happens, no frame is drawn. People who walk, and the movements above, are the only exceptions. When the question fills the screen, the map does not draw at all.

**Weak devices:** if a movement stays below 30 frames per second, shorten the order: leave out W3, the flowers and W9. Never slow down the answer.

## 5. What stays out

- **Hold to confirm:** holding has no meaning in this world. Dangerous things have a clear question (`ui/dialogs.tsx`).
- **Buttons that pull the pointer, and cards that tilt:** they exist only for the mouse, or make the map restless.
- **Hearts, confetti, counters that run up, shaking, flashing.**

## 6. For everything that comes later

Write sections 1 to 5 into `documentation/COGITA.md` under "Motion and rewards", and refer to them in `CLAUDE.md` in one line: *new movements use a rule M1 to M9 or W1 to W9. If none fits, there is no movement, or the owner is asked first.*

Add one check to `npm run app:style`: in the app's CSS no `transition: all`, no `ease-in` alone, no movement of `width`, `height`, `top` or `left`, and no new times outside `ui/moves.css`. Existing places that are not part of this order go into the baseline.

## 7. How to work

- Never commit, push or deploy. Never write to a production database. Do not touch `docs/`.
- Follow `CLAUDE.md`: every text in English, German and Polish. Run `npm run app:i18n`, `npm run app:style` and `npm run app:check`.
- Buttons, menus and tabs belong to the whole app. Look at chat, calendar and forms too. Nothing may change its size or place there.
- No new library.

**Check in a real browser** at 390 x 844 with touch and at 1280 x 800 with a mouse:

1. M2: stop the movement at 0, 60 and 219 ms. The tip of the pointer stands at the same place each time, with at most 1 px difference. Test it also while the map is being pushed.
2. Tap five towers quickly: always exactly one box.
3. M4: long words, three languages, several lines, a scrolling bar, turning the phone.
4. M6: with a number, without one, very fast, very slow, without network, with an error. Measure the size of the button in every state: it is the same.
5. M7: with a slow network, layout shift 0 for question, story and laboratory.
6. M8: "lodz" finds "Łódź" in a world with more than 500 towers, and the keyboard opens on the phone.
7. The order after a right answer: once completely, once with a tap in the middle of every step. The final state is the same each time.
8. Everything again with "ograniczone" (nothing moves, it only fades) and "wyłączone" (no movement at all). Nothing is missing.
9. Count the frames of the map at rest and during a question: zero.

## 8. Report

Write the report in english. Go through M1 to M9 and W1 to W9 one by one: done, where, checked how. Then say what you could not check, where you deviated and why, and which questions are left for me. Say honestly if one of the movements disturbs more than it helps.

What is very important for me, that the world should feel really interactive and viable. So it should be really live and not there. So think carefully how to implement small animations to give this feeling of interactive world.
