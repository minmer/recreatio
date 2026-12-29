# Order: review and tidy the whole of REcreatio

REcreatio has grown piece by piece. Many parts were built one after the other, and some of them now do the same thing in different places. This order has six goals, the most important first:

1. **Beautiful:** REcreatio gets a face of its own. Today it is beige and without character.
2. **A space for others:** a group such as confirmation candidates or an Oaza group gets its own simple entrance to everything meant for it, without the workspace of the administrator.
3. **Easier to look after:** pages are built from a few clear things instead of 61 modules.
4. **Clearer:** things that belong together stand together, and every thing has one place.
5. **Better connected:** from a person, a date, a group or a text one reaches everything that belongs to it.
6. **Lighter:** a page loads only what it shows.

It starts after the Orbis order (`documentation/orbis/ORBIS-ORDER.md`) is finished, in the same session, so that you can use what you have learned about the code and the new structure. The five parts of Cogita and their new arrangement are decided there. Do not decide them again. Here you look at everything around them, and at how they connect to it.

---

## 1. How to decide

The owner describes problems here, not solutions. He says himself that he does not have the solution. Ideas in this order marked **(idea)** are starting points: use them, improve them or drop them for something better, and say why. Finding the best way is your job.

**For every problem:** look at how it is today, think through at least three really different ways, weigh them from the point of view of the people who use it and of the owner who has to look after it. Write the result in a few lines into `documentation/recreatio/DECISIONS.md`. Then:

| Situation | What you do |
| --- | --- |
| One way is clearly the best, and the owner would very probably choose it too | Go this way. Build it completely, connect it with everything it touches, make it the standard, and finish it. |
| Two ways are about equally good, or it depends on taste or on something only the owner knows | Prepare the decision (section 8) so that he can see and try the choices. Build the common ground already. |
| It cannot be undone, or it concerns data, rights, encryption, or the content of somebody's page | Always prepare the decision. Never do it alone. |

The owner prefers a finished thing he can try, even if he later asks for parts of it to be changed or taken back, to a question. Half-finished work helps him least. So do fewer things completely rather than many things half.

**What always holds:**

- Everything that works today keeps working: addresses, links, rights, existing pages, imports, offline use, the learning of the pupils.
- When something new becomes the standard, the old can be brought back with one setting. Nothing that somebody could be using disappears without a replacement.
- All limits of the Orbis order stay valid (its section 2, "Working on main" and "Models and parallel work"). No access to the production database. Applied migrations are never edited. `deploy.bat` and the publish profiles are not changed.
- This order should need no migration. If one is truly unavoidable, prepare it, keep that part hidden, and write it at the top of STATUS.md.

**Publishing:** commit and push the source after every finished stage. The website is deployed once, at the end of this order, when section 10 is met, under the conditions the owner gave in his prompt.

---

## 2. Stage 1: look at everything

Read and use the whole application, not only the code. Start it with a local database and sample data, and go through it as five different people: a visitor without an account, a pupil, a parent or candidate with a link, somebody who leads a group, and the owner of a parish with everything switched on. Do it on a phone width and on a computer.

Write `documentation/recreatio/INVENTORY.md`:

- **Every view, dialog and page module:** what it is for, who needs it, how one gets there, what it shares with others.
- **Every main thing** (person, group, role, date, task, Mass, booking, form, page, message, text, source, Lexicon entry, tower, file): where it is created, shown, changed and deleted, and what it is linked with. Mark where one thing has two homes, and where a link that people would expect is missing.
- **What is no longer there:** links and menu entries that lead nowhere, texts and guides describing functions that have gone, settings without effect, notifications that open the wrong place, functions that only work half way.
- **What nobody reaches:** functions that exist but have no visible way in.

---

## 3. Stage 2: a face of its own

**The problem.** The owner says it plainly: the pages are boring, very beige, without character. It is not only the colour. It is also how things are shown and how they are connected with each other. This is work on the interface only.

**What was found.** The standard colour family is called `sand` (`core/theme.ts`, `ui/schemes.css`), the type is the system font, and almost everything is a card with the same weight. Ten other colour families exist but only change the hue.

**What the solution has to achieve:**

- Somebody who sees REcreatio for the first time remembers it. If a screen looks like any other web application, it is not finished.
- It fits what REcreatio is: a family and pastoral initiative with a centre being built in Limanowa in the mountains, with retreats, formation, education and rest, and with worlds, towers and maps on the side of knowledge. It has to be right for a parish as well as for fourteen-year-olds.
- One sees at once where one is, what matters most here and what one can do next.
- Things are shown in the form that suits them. Does a list have to be a list, or is it a timeline, a week, a map, a face, a picture? What does an empty place say?
- Related things show their connection: a date its people, a text its source, a group everything that belongs to it.

**How to work:**

1. Take pictures of twelve important screens as they are, on phone and computer, light and dark: a public parish page, an event, a page for candidates, sign-in, start page, calendar, a group, a conversation, Lexicon, an Orbis world, Scriptorium, settings. Say what makes each one dull or hard to grasp.
2. Design three clearly different directions, not three colours of one design, on the same four screens with realistic invented content.
3. Decide by section 1. If one is clearly the strongest, build it for the whole application as real tokens and components, not as patches on single pages. Keep the other two in the decision artifact, so that the owner can see what you turned down.
4. Take the same pictures again, put them side by side, and be strict with yourself. Improve until the difference is obvious.

**Rules:** Today's look can still be chosen, and pages with a design of their own keep it. Contrast at least WCAG AA, also in the dark. Text sizes, high contrast and reduced movement keep working. Movement only by the rules M1 to M9 and W1 to W12. Typefaces come from the site itself and contain all Polish letters. The look must not make the first load heavier than the targets in section 6. Pictures are your own or free to use, with the source noted.

---

## 4. Stage 3: how to give a group its access

**The problem.** The workspace contains everything, but it is built for the owner as administrator. When he wants to give access to confirmation candidates, an Oaza group or a class, he can only show them everything, or build something like a second workspace by hand. So he usually creates a new page and puts one single module on it, which is the entrance to all the rest. But such a module cannot create the pages beneath it.

**What he wants to be able to do:**

- Describe only: this is for this group or class, they have access to this, they should be able to do that. The rest comes by itself.
- Send one link. Whoever belongs to the group, is signed in and has been approved, gets in and can do everything a participant does there. Whoever does not belong yet can ask for access.
- An administrator finds there a way to the place where everything else for this group can be done.
- It is a real, well-made interface, not a grid of modules.

**What already exists:** a page can show one module over its whole area (`whole: true`, `pages/PageWhole.tsx`). `shell/LearnerShell.tsx` is already a small workspace with learning only. `#/moje` (`communities/MyUnits.tsx`) shows a person with a link their groups. Personal modules show steps, conversation, tasks and submissions (`pages/parts/seat.tsx`). Blueprints create a group with roles and things, among them a confirmation year, a class, a choir and a weekly group (`groups/blueprints/`). These may be several beginnings of the same thing.

**(idea)** One whole-page module, a "space", that is given a group and builds its subpages from what the group has: dates, learning, conversation, tasks, files, people. Each person sees what their rights allow, the start page says what is next, what is to be done and what is new, and a blueprint creates group and space together. Consider also other ways, for example that every group has such an entrance by itself without any page, or that the workspace itself becomes a set of spaces of which the owner's is the largest.

**What the solution has to achieve:**

- From an existing group to a working entrance in less than five minutes, without arranging anything.
- Candidate, parent, animator and administrator open the same address and each see what is theirs. Rights come only from the group. Hiding something is never the protection. No second system of rights.
- A personal link works without an account, as today.
- Somebody who is fourteen understands it on a phone without explanation.
- Whoever belongs to several groups can change between them.
- One mechanism in the end, not one more beside the existing ones.

Show it with invented data for confirmation candidates, an Oaza group and a school class with an Orbis world.

---

## 5. Stage 4: how pages are made

**The problem.** The owner calls the modules a huge disorder. When the site began, a grid of small modules was perhaps the simplest way. Now it has to be questioned from the ground up. He expects that most modules will be marked as obsolete and replaced, and he wants pages that are easier for him to look after.

**What was found.** `pages/parts/registry.ts` lists 61 kinds: 19 for learning alone, seven that only work behind a personal link, three different laboratories, separate modules for one event and for a list of events. Three are already marked `retired`. An author has to know which module shows what, set each one up and arrange it on a grid for several screen sizes. Of the seven pages visible to the owner's assistant, six carry exactly one module.

**First the review, technical and from the side of the user,** in `documentation/recreatio/MODULES.md`:

- Every kind: what it shows, where the content comes from, which settings it has, what it overlaps with, how many real pages use it if that can be found out without the production database.
- A verdict for each: keep, bring together, or retire, always with the replacement.
- How pages are stored, sealed, edited, imported and drawn, and what makes that hard to maintain, for the author and in the code.
- Go through it once as the owner: build a parish page, an event and an announcement the way it works today, and count the steps.

**(idea)** An author picks the thing and not the module: a date, a form, a text, a song, a world, a group. One single block knows how each is best shown. A public page is written like a document instead of being arranged on a grid. For the usual cases there are good starting points.

**What the solution has to achieve:**

- A good-looking page for the usual cases in a few minutes, right on every screen without being arranged for each.
- Whoever changes a date in the calendar changes it everywhere. Nothing is typed twice.
- A page says by itself when something on it is out of date, empty or gone.
- An untrained person changes a text or a picture on a phone in under a minute.
- Far fewer things to know than 61.

**The old pages:** Every existing page keeps working and can still be edited. Its layout may get better, its content is not touched. Retired kinds are no longer offered for new pages and say what replaces them; use the existing `retired` mark. An old page can be copied into the new form as a draft, and its author decides. Old page JSON can still be imported. The new grows beside the old and takes over when it is complete.

Show it with a parish page, a retreat and an announcement, each beside its old counterpart, with invented content.

---

## 6. Stage 5: make it lighter

These numbers were measured on 29 December 2026 from commit `0c96377d`, before the Orbis work. Measure again first; the sizes are compressed (gzip).

| Situation | Loaded today |
| --- | --- |
| Public page, first visit | about 1.5 MB: 594 kB program, 856 kB texts (Polish), 92 kB styles |
| Workspace, in addition | about 1.3 MB program in 158 files |

What stood out:

- **The texts are the largest file of all.** Each language is one bundle with the words of the entire application (`src/locales/bundle-*.ts`). A visitor of one parish page also loads the complete description of the import formats (`cogitaDataFormat.json`, 242 kB uncompressed). Split the texts by part and load them with the part that needs them. No text may flash as a key, and offline use must keep working.
- **The workspace loads almost all views at once.** `workspace/Workspace.tsx` imports about 16 views directly: calendar, Masses, bookings, library, page editor, roles, register, chat, forms and others. Learning, Scriptorium, Cantorium, SMS and people are already loaded on demand. Do the same for the rest, and fetch what is likely to be needed next while the browser is idle.
- **A public page loads things only editors need,** for example `library/libraryKinds.ts`, `library/libraryStore.ts`, `cogita/learn.ts`, the presentation view and the animation engine with its electronics kit. Page modules should load only when the page contains them.
- **One style file of 92 kB for everybody.** Split it along the parts.

Targets, to be confirmed or corrected by your own measurement: a simple public page below 500 kB in total, the start of the workspace below 1 MB in total. Also measure the time until something can be read and used, with a slowed-down phone profile, and the number of requests to the service at the start. Add a check that fails when the first load grows beyond a fixed limit, so that it stays light.

---

## 7. Stage 6: tidy the code

- **Unused things.** A first search with `knip` found 22 files under `src` that the application does not reach, and about 2,500 exports nobody imports. Some of them are used by check scripts or by the generated `ImportCheck.js`, so check each one. `src/legacy` holds only six content files for two generator scripts.
- **The same helper many times.** `clamp`, for example, is defined in more than 50 files.
- **Very large files.** Split those over about 1,500 lines where it makes them easier to understand, not for the number alone.
- **Old and new side by side.** Look for forms of the same thing: drawing and animation (`pages/motion`, `pages/presentation`, `pages/slides`, `lab`), several renderers of the world map (`cogita/worldmap`, `cogita/WorldMap.tsx`, `cogita/LandscapeView.tsx`), and roughly 40 separate boxes for JSON import and export beside the common import page.
- **Documents.** `documentation/` holds more than 2 MB of text. Reports of finished work and old plans go into an archive folder. What remains describes today's state, is short and is linked from `ARCHITECTURE.md`. Keep every rule that is still valid.
- **Checks.** More than 300 scripts. Bring together what overlaps, and never delete a check without showing that another one covers it.

Moving and changing belong in separate commits. After every step all checks pass that passed before.

---

## 8. Stage 7: one order for everything, and the decision artifact

**The problem.** Things have been added one after the other. Some belong together, some are no longer needed, and the workspace shows this history instead of a plan.

There are 26 views today. These places looked doubled or unclear from outside. Check them, correct them and add what you find. Decide each one by section 1: what is clear, you do; what is not, goes into the artifact.

1. **Groups:** `areas`, `wspolnoty` (communities) and `roles` are three views, although the menu already shows them as one entry "Groups". One view with overview, structure and rights?
2. **People:** `people`, `contacts` (phone) and `registry` (register and home visits) all list people. Which of them belong together?
3. **Time:** `calendar`, `tasks`, `masses` and `bookings` all deal with dates. One calendar with several layers, and the offices for Masses and bookings opening from it?
4. **Messages:** `chat` and `sms`. One place for conversations with two kinds?
5. **Building pages:** `pages`, `forms`, `modules` and `addresses`. "Modules" is a word from the inside. Can it disappear from the menu, with everything reachable from the page or form it belongs to?
6. **Things that wait:** `sprawy` (matters), notifications, tasks and alerts on the start page. One place that says what is to be done?
7. **Rare things:** lamps, view settings, transfer, AI access. Where do they belong so that they do not disturb and can still be found?
8. **Creating visual things:** slides, presentation, animation, laboratory, drawings. One common tool with the same operation, used in pages, Scriptorium and Orbis?
9. **Import and export:** one import page for the whole application, as the Orbis order builds it for the five parts of Cogita?
10. **Names:** Polish names, English names and Latin names stand side by side in the interface and in addresses. Which rule should hold?
11. **Start page:** what should a visitor, a pupil, a group leader and a parish see first?

When you bring views together: every old address opens the right place in the new one, nothing one could do before is lost, and the way there is not longer than before.

**The decision artifact.** For everything you could not decide by section 1, make one page the owner can open on his phone: `documentation/recreatio/entscheidungen.html`, a single file without outside parts. If you have a tool that publishes private pages, publish it there too and give him the link. It is in German, in plain words that can be read aloud, and holds at most ten decisions, the most important first. For each one:

- what it is like today, with a picture
- two or three ways, each to be seen as a picture or tried as a small sample, not only described
- your recommendation and why, what changes for whom, how much work it is, and whether it can be undone

Every decision can be answered with one short sentence. At the end the page lists what you decided yourself, one line each, with how to take it back. Never put real names, contents or addresses of people into this page.

---

## 9. Stage 8: connect and finish

Go through the whole application again as the five people of stage 1 and check that the new parts belong together: the look, the entrances for groups, the pages, the menu, Orbis and the other parts of Cogita. The same thing looks and works the same everywhere. From every main thing one reaches what belongs to it.

For what waits for a decision, write a short plan in `documentation/recreatio/PLAN.md`: steps, order, what stays valid of old addresses and data, how it is checked. After the owner's answer it must be possible to begin at once.

Then deploy the website, look at it live, and put it back if something is broken.

---

## 10. Done means

1. INVENTORY.md covers every view, module and address, and names what is missing, doubled or unreachable. Everything it lists still works.
2. All checks that passed at the beginning pass at the end, and every old address opens the right place.
3. For each problem in sections 3, 4, 5 and 8 there is either a finished solution that is the standard, or a decision the owner can see and answer. Nothing hangs in between.
4. The pictures before and after lie side by side, for phone and computer, light and dark.
5. The entrances for the three sample groups work for a candidate, a parent, an animator and an administrator, and nobody sees more than their rights allow. Checks prove this.
6. A new page works from empty to published, on a phone too. Every existing page works as before.
7. The first load is measured before and after, for a public page and for the workspace, with the same method.
8. The website is deployed and has been checked live.
9. `documentation/recreatio/STATUS.md` says what is done, what is left, what is uncertain and how to bring back the old look and the old order. Continue from it if you are interrupted.
10. A last message to the owner in German: what is new and where he finds it, what became faster in numbers, what you decided yourself and how he can take it back, and the decisions that wait for him.

