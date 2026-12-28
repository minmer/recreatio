# The guide: kits and laboratories — how to write a kit, a scene, a lab task

*Guide `guide-kits` for every AI agent that prepares interactive scenes in Recreatio/Cogita: circuits, solutions, concept maps, tables on the board, texts, programs, anything with parts — and the workbench they lie on. State: 23 December 2026. The seventeen textbook forms and their spaces are in `guide-visuals` §10; how to design a laboratory is in `guide-workspaces`; this guide says how the parts behave, how a learner builds with them, which tools he has and how it is judged. 26 December 2026: only the tools the open tasks need, no last task `"alone"`. Every complete example below is run by the app's own checks — copy it and change it.*

> **In progress (26 December 2026).** The full explanation of how a good laboratory is built is still being written. This guide gives the valid syntax and a general description of kits, scenes and tasks; it is not the finished method yet. What to do until then: `guide-good-world` 1.7a.

## 1. The idea

The app knows **no subject**. It knows parts with values and ports, connections, places, time, one solver and one way of drawing. Everything else is written in **kits**: JSON documents that say which parts there are, what flows between them, which equations hold, what changes in time, at which limit something burns. A circuit, a titration, a concept map and a table on the board are four kits on the same engine.

Three levels of writing:

| Level | Says | Where it stands |
|---|---|---|
| **kit** | kinds of parts, how they behave, the box of parts, sources of the values | `"kits"` at the top of a course or page; shipped ones have plain names |
| **scene** | which parts stand where, what is fixed, what may be moved, the steps of a demonstration | `"world"` of a drawing (a graphic, a question, a slide, the module "Animacja") |
| **task** | when the learner's work is right | `"sceneTask"` of a question, `accept`/`check`/`wanted` on the elements |

The same scene serves twice: in a **story** the teacher shows (steps that do something, time that runs), in a **laboratory** the learner builds and tries. Nothing in the kit changes.

**The workbench is written the same way** (since 22 December 2026): the tools in the learner's hand, the toolbox, the marks he makes, the constraints that judge, the statements of a program, a whole method used again with other material, the keys of the calculator — all kits, part 13. Only a short alphabet of steps is code.

**Who answers?** That is the difference between a lab and a story with questions. In a story the learner chooses an answer and a key judges it. In a lab the learner acts on an object that stays, and the **object** answers — by equations, by limits, by counted words. So a lab has five things: an object of parts that stays for the whole worksheet; a few handgrips, the same in every subject; a kit that answers; goals about the state of the object, reached in many ways; and a trace — the thing built, compared at the end with one possible solution. **If a task can only be written as "the right answer is X", it belongs in a tower, not in a lab.**

**Never** write a behaviour into the prompt or the picture ("when the LED lights, show …"). Write the equation into a kit; what happens follows.

## 2. Using the shipped kits

`"world": {"kits": ["electronics"], "things": [...]}` — the kinds are then simply there. Read a kit in full with `get_import_format` (`kit-electronics`, `kit-heat`, `kit-solutions`, `kit-concepts`, `kit-board`, `kit-network`).

| Kit | Kinds (ports; values you may set) |
|---|---|
| `electronics` | `battery` (minus, plus; U, Ri) · `acsource` (a, b; U0, f) · `resistor` (a, b; R, Pmax) · `capacitor` electrolytic, µF (plus, minus; C, Umax) · `foilcap` µF (a, b; C) · `coil` mH (a, b; L, Rw) · `led` red (anode, cathode; Imax) · `lamp` (a, b; Un, In) · `transistor` NPN (b, c, e; Bf) · `switch` (a, b; on) · `ammeter`, `voltmeter` (a, b) · `joint` (p) a knot of wires · `socket` (a, b) a place a part is plugged into · `wire` |
| `heat` | `body` (hot; m, c, T0, air, heating) · `reservoir` (hot; temp) · `contact` (G). Together with `electronics` resistor, lamp and transistor get a port `hot` and a temperature |
| `solutions` | `beaker` (V, size; amounts in mmol: acid, base, acetic, acetate, salt; temp) · `dropper` (btb, phph, mo). Actions `pour`, `drip`, `empty` |
| `concepts` | `concept` · `card` · `node` a place for a card · `dated` a place with a date field · connections `after` (years, months, days) · `relation` · `more` (+) · `less` (−) |
| `board` | `cell` (row, col) · `word` a card · `head` (row, col) · `counter` (row, col) counts the filled cells of its column |
| `network` | no kinds: ready behaviours (`source`, `currentSource`, `resistor`, `lamp`, `wire`, `switch`, `ammeter`, `voltmeter`) for kinds you draw yourself — `"model": {"use": "resistor", "params": {"value": "R"}}` |

Values of a thing stand directly on it (`"R": 150`) or in `"set"`. Starting values of a quantity that changes over time too (`"set": {"acid": 50}`, `"uc": 3`).

**Two kits in one scene** work together: `"kits": ["electronics", "heat"]`. What one kit adds to the kinds of another stands in its `"extend"`. A name that comes twice counts once — the scene's own words first, then the kits in their order — and the check says so.

**A kit of your own** stands in the list `"kits"` of the course (or page) and is named with `@`: `"kits": ["@lab/water"]`. A small change needs no new kit: `"extend": [{"kind": "led", "props": [{"name": "Imax", "value": 0.02}]}]` in the world itself.

## 3. Writing a kit: two tanks, step by step

Water flows through a tube from the higher level to the lower one. No part of the app knows water; this is the whole kit:

```json kit
{"ref": "@example/water", "name": {"en": "Water", "de": "Wasser", "pl": "Woda"},
 "about": "Tanks and tubes: the flow follows the difference of the levels.",
 "sources": [{"what": "Conductance of the tube", "value": "2 cm³/s per cm", "source": "chosen for the lesson", "verified": false}],
 "domains": {"water": {
   "across": {"name": "h", "label": {"en": "Level", "de": "Füllhöhe", "pl": "Poziom"}, "unit": "cm"},
   "through": {"name": "q", "label": {"en": "Flow", "de": "Durchfluss", "pl": "Przepływ"}, "unit": "cm³/s"},
   "sorts": ["water"]}},
 "time": {"step": 0.02, "speed": 2, "auto": true},
 "kinds": [
  {"name": "tank", "label": {"en": "Tank", "de": "Behälter", "pl": "Zbiornik"}, "box": [60, 80], "caption": "{fmt(full, 1)} cm",
   "props": [{"name": "A", "label": "A", "value": 20, "min": 1, "unit": "cm²"}, {"name": "h0", "value": 10, "min": 0, "max": 20, "unit": "cm", "quiet": true},
             {"name": "top", "value": 20, "unit": "cm", "quiet": true}],
   "ports": [{"name": "out", "x": 0, "y": 40, "sort": "water"}],
   "can": {"connect": true, "drag": true},
   "state": [{"name": "full", "value": "h0", "rate": "out.q/A"}],
   "model": {"equations": ["out.h = full"], "reading": "full"},
   "readouts": [{"label": {"en": "Water", "de": "Wasser", "pl": "Woda"}, "value": "A*full", "unit": "cm³", "digits": 0}],
   "states": [{"name": "over", "label": {"en": "overflows", "de": "läuft über", "pl": "przelewa się"}, "tone": "warn", "when": "full > top"}],
   "shapes": [{"type": "group", "x": "=x", "y": "=y", "children": [
     {"type": "rect", "x": -30, "y": "=40 - 76*min(full, top)/top", "w": 60, "h": "=76*min(full, top)/top", "fill": "accent", "opacity": 0.45},
     {"type": "path", "d": "M-30 -40 V40 H30 V-40", "fill": "none", "stroke": "ink", "width": 2}]}]},
  {"name": "tube", "label": {"en": "Tube", "de": "Schlauch", "pl": "Wąż"}, "link": {"sort": "pipe", "pairs": [["water", "water"]]},
   "props": [{"name": "K", "value": 2, "min": 0.1, "max": 20, "unit": "cm²/s"}], "can": {"connect": true, "remove": true, "edit": ["K"]},
   "model": {"branches": [{"from": "a", "to": "b", "through": "q", "across": "dh"}], "equations": ["q = K*dh"]}}],
 "look": {"flow": {"value": "through", "scale": 0.1, "on": ["tube"]}}}
```

How to think it through, in this order:

1. **What flows, and what drives it?** → `domains`. Electric: current and voltage. Heat: heat flow and temperature. Water: flow and level. `sorts` are the sorts of ports it flows through. If nothing flows (a concept map, a board), leave `domains` out.
2. **Which parts, with which values?** → `kinds` with `props`, `ports`, `can`, and how they look (`shapes`, else a card with words).
3. **Which equation makes a part what it is?** → `model`. The tube: `q = K*dh`. The tank says its level at the port: `out.h = full`.
4. **What changes by itself?** → `state` with a `rate` per second. The tank fills with what flows in: `out.q/A`. **Into the part is positive** at every port.
5. **Where are the limits?** → `states` (`over`, or a damage that stays).
6. **Where do the numbers come from?** → `sources`, each with `"verified": true` only when you opened the source.

The balance — what flows into a joint flows out of it — is never written: the engine keeps it at every joint. That is the one law it knows.

A scene with it, and a question:

```json question
{"form": "interactive", "group": "woda-poziom", "prompt": "Połącz zbiorniki tak, żeby woda stanęła w obu na tym samym poziomie.",
 "drawing": {"size": [330, 200], "alt": "Dwa zbiorniki o różnych poziomach wody", "elements": [{"type": "world"}],
  "world": {"kits": ["@example/water"],
   "things": [{"id": "left", "kind": "tank", "h0": 15, "x": 90, "y": 80}, {"id": "right", "kind": "tank", "h0": 3, "A": 40, "x": 240, "y": 80}],
   "scopes": [{"label": "Poziomy", "window": 40, "unit": "cm", "traces": [{"value": "left.full", "label": "lewy"}, {"value": "right.full", "label": "prawy"}]}]}},
 "sceneTask": {"kind": "build", "run": 60, "goal": "abs(left.full - right.full) < 0.1", "solved": {"connect": [["left.out", "right.out"]]}},
 "explanation": "Prawy zbiornik jest dwa razy szerszy, dlatego wspólny poziom to 7 cm, a nie środek między 15 i 3."}
```

## 4. The kit, key by key

Texts may be a string or `{"en", "de", "pl"}`. Names: letters, digits, `_`, at most 32 characters; **reserved** are `t time step i n u px py edits nthings held tries`, `x y state filled index selected parent things children` and the results of the scene `through across reading level power damaged placed nright nwrong nopen nchecks` (only `i` and `u` may name the flow and the difference of a branch). The check names every clash.

| Key | What it says |
|---|---|
| `ref`, `name`, `about` | the lasting name (`@lab/water`), the name and two sentences for people. A kind may have its own `about` — it stands on the "?" card of the part |
| `version`, `basedOn` | `"version": "1.2"`; a copy of a shipped kit says what it was made from: `"basedOn": {"kit": "electronics", "version": "2026-12-20"}` — the app then shows what the copy has differently and never changes anything by itself |
| `sources` | `[{"what", "value", "source", "url", "verified"}]` — every measured value; a kit with curves or constants and no source gets a warning |
| `domains` | `{"name": {"across": {"name", "label", "unit", "start"}, "through": {"name", "label", "unit", "scale"} \| null, "sorts": ["pole"], "relative": true}}`. `relative`: only differences count (voltage), one joint is the zero. `through: null`: joined ports only share a value |
| `constants`, `functions` | `[{"name": "Vt", "value": 0.02585, "unit": "V"}]`, `[{"name": "ph_of", "args": ["c"], "value": "-log(c)"}]` |
| `curves` | `[{"name": "led_red", "points": [[1.6, 0.003], [1.8, 0.01], …], "between": "log", "beyond": "flat"}]` — a table from a datasheet, used like a function: `led_red(u)`. `"between": "log"` for values that grow by powers of ten; without `"beyond": "flat"` it goes on with the last slope |
| `models` | behaviours several kinds share: `{"ohm": {…}}`, used with `"model": {"use": "ohm", "params": {"R": "R20*(1 + 0.004*(temp - 20))"}}` |
| `kinds` | the parts (below) |
| `extend` | `[{"kind": "resistor", "ports": […], "props": […], "state": […], "model": {…}}]` — added to a kind of another kit; what has the same name is replaced, equations are added |
| `actions` | what the learner can do with one or two parts (§4.3) |
| `rules` | `{"transitions": […], "transforms": […]}` — whole parts appear, vanish, turn into others (§4.4) |
| `states` | words for the state of the whole scene: `{"word": {"label", "tone"}}` (used by `rules.transitions`) |
| `units`, `labels` | unit and label per quantity in the panel of a part: `{"power": "W"}` |
| `look` | `flow`, `color`, `width`, `number` — each `{"value", "on": [kinds], "min", "max", "scale", "scheme", "unit", "digits"}` |
| `time` | `{"step": 0.005, "speed": 1, "auto": true}` — the step of the display (0.0002–0.05 s; the solver takes smaller ones by itself), how fast the scene's time goes, whether it starts by itself. Left out: 0.005 s, starts by itself as soon as a part has a `state`; `"time": false` in a world: it stands |
| `parts` | the box of parts this kit suggests (§5.2) |

### 4.1 A kind

| Key | What it says |
|---|---|
| `name`, `label`, `box` | `box` `[w, h]` is the room it takes; without `shapes` it is a card with its words |
| `caption` | the words under it: `"{R} Ω"` — expressions in braces, `\n` breaks the line |
| `props` | `[{"name", "label", "value", "min", "max", "unit", "step", "quiet"}]`. `quiet`: not shown to the learner |
| `let` | `[{"name", "value"}]` — a calculation used several times |
| `ports` | `[{"name", "x", "y", "sort", "max"}]` in units from the middle of the part; `max` connections |
| `can` | `connect`, `drag`, `turn`, `remove`, `edit: [props]` — what the learner may do. Nothing is allowed by itself |
| `state` | `[{"name", "value", "rate", "scale"}]` — changes by `rate` per second, begins at `value` (a number or an expression over the props) |
| `model` | the equations (§4.2) |
| `states` | `[{"name", "label", "tone", "when", "for", "stays", "damage", "quiet", "say"}]` — words for what is happening. `tone`: ok, warn, danger, info, muted. `for`: the condition must hold so many seconds. `damage`: stays until the part is replaced, and `name` becomes 1 in the equations (`burnt ? 0 : …`). `quiet`: the picture already shows it. `say`: the sentence for the learner |
| `readouts` | `[{"label", "value", "unit", "digits", "show"}]` in the panel of the part |
| `slot` | `{"accepts": ["card"], "max": 1, "at": [0, -14]}` — a place other things can lie in |
| `fields` | `[{"name", "type": "text"\|"number"\|"date"\|"choice", "label", "options", "at", "width", "unit", "check"}]` — written by the learner |
| `check` | an expression: is this part right? `''` = not yet |
| `link` | `{"sort": "wire"\|"pipe"\|"bond"\|"arrow"\|"plus"\|"minus"\|"relation", "pairs": [["pole", "pole"]], "corners": true}` — this kind **is** a connection; its two ends are called `a` and `b`. Without a `model` it is ideal |
| `shapes` | the picture, the same shapes as in a drawing (`guide-visuals` §9), inside `{"type": "group", "x": "=x", "y": "=y", "rotate": "=turn", "children": […]}`; everything may depend on what is computed (`"opacity": "=min(1, light)"`). Colour always together with a form or a word |

### 4.2 The equations

```json part
{"model": {"branches": [{"from": "anode", "to": "cathode", "through": "i", "across": "u", "closes": "!burnt"}],
           "equations": ["i = (burnt ? 0 : led_red(u)) + u/1e7"]}}
```

- A **branch** is a way through the part: `through` is what flows from `from` to `to`, `across` the difference between the two (`from` minus `to`). One equation per branch.
- A port without a branch is written with its own names: `out.h`, `out.q` (across and through of the domain), **into the part positive**. One equation for each port whose value you state or whose flow you use — the transistor has three ports and three equations.
- `unknowns: [{"name": "pH", "start": 7, "scale": 1}]` — a quantity that must be solved for, with one equation more.
- An equation is `left = right`, any expression, not necessarily solved for anything: `"u - uc - 2.7*i = 0"`. Case by case: `"(on ? u : i) = 0"`.
- **As many equations as branches + used ports + unknowns.** The check counts and says both numbers.
- `reference` / `ground`: the port that is the zero (a battery's minus). `closes`: when this way does *not* close a circuit (an open switch), only for the words "open circuit". `reading`: what a meter shows.

Write it so the solver can follow: no division by a value that can be 0, `limexp` instead of `exp` in diode equations, a tiny leak (`+ u/1e7`) where a part blocks completely, a real inner resistance in a battery. Jumps belong into `states` and `rules`, not into an equation.

A part between time and equations — a capacitor: the charge is a `state` (`uc`, rate `i/(C*1e-6)`), the equation says `u - uc - 2.7*i = 0`. Cooling, reactions, filling, an oscillating circuit are written the same way.

A behaviour that several kinds share stands once under `models`; the kind says what its values are. Here a wire whose resistance grows with its temperature:

```json kit
{"ref": "@example/heater", "name": "Heater", "sources": [{"what": "Temperature coefficient of copper", "value": "0.0039 per K", "source": "put your source here", "verified": false}],
 "domains": {"electric": {"across": {"name": "v", "unit": "V"}, "through": {"name": "i", "unit": "A"}, "sorts": ["pole"], "relative": true}},
 "models": {"ohm": {"branches": [{"from": "a", "to": "b", "through": "i", "across": "u"}], "equations": ["u = R*i"]}},
 "kinds": [{"name": "heater", "box": [70, 30], "caption": "{fmt(temp, 0)} °C", "can": {"connect": true, "drag": true},
   "ports": [{"name": "a", "x": -35, "y": 0, "sort": "pole"}, {"name": "b", "x": 35, "y": 0, "sort": "pole"}],
   "props": [{"name": "R20", "value": 10, "min": 0.1, "unit": "Ω"}],
   "state": [{"name": "temp", "value": 20, "rate": "(u*i - 0.05*(temp - 20))/2"}],
   "model": {"use": "ohm", "params": {"R": "R20*(1 + 0.0039*(temp - 20))"}}}]}
```

### 4.3 Actions: pour, drip, replace

```json part
{"actions": [{"name": "pour", "label": "Pour into …", "on": ["beaker"], "with": ["beaker"], "when": "a.V > 0 && b.V < b.size",
  "ask": {"name": "v", "label": "How much", "unit": "ml", "min": 1, "max": "min(a.V, b.size - b.V)", "value": 10, "step": 1},
  "set": {"b.temp": "(b.V*b.temp + v*a.temp)/(b.V + v)"}, "move": {"share": "v/a.V", "props": ["V", "acid", "base"]}}]}
```

`a` is the part it starts with, `b` the other one (leave `with` out for an action on one part). `set` is worked out with the values **before**; `move` takes the same share of every named quantity from `a` to `b`, so nothing is lost. `do`: `"renew"` (as good as new — "replace the part") or `"remove"`. The learner drags one part onto the other, or uses the button in the panel; the amount is asked for.

What happens **after** pouring is no action but a `rate`: acid and base react as long as both are there (`rate: "-min(acid, base)/0.4"`), and the heat of the reaction is in the rate of `temp`.

### 4.4 Rules between whole parts

```json part
{"rules": {"transforms": [{"id": "falls out", "from": ["s:silver", "c:chloride"], "consume": true, "make": [{"id": "salt#", "props": {"kind": "precipitate", "text": "AgCl"}}]}],
           "transitions": [{"to": "cloudy", "when": "count.precipitate > 0"}]},
 "states": {"cloudy": {"label": "cloudy", "tone": "info"}}}
```

For what comes into being or vanishes: ions that form a solid, gametes that make a cell, a step of a derivation. `from` lists ids or kinds (`"s:silver"` calls it `s` in `when` and `set`), `"consume": true` uses all of them up, `"remove": ["s"]` takes single ones away, `"change": [{"target": "s", "set": {"n": "s.n - 1"}}]` sets values, `make` creates (`#` becomes a number, `dates` work out dates), `count.precipitate` is how many there are. Every rule fires as soon as its condition holds, once per step. Amounts and flows belong into `state` and `model`, not here.

### 4.5 What an expression may say

Arithmetic `+ - * / % ^`, comparison, `&& || !`, `condition ? a : b`, text in `'…'`. `get_import_format page` lists every function; the most useful here: `min max clamp abs sign sqrt exp limexp ln log(x) (base 10) sin cos between(x, a, b) fmt(x, digits) rand(seed)`; dates `addmonths(d, n) adddays(d, n) sameday(a, b) dayno(d)`.

**Other parts.** Inside a kit an expression sees its own values by name and its ports as `plus.v`, `plus.i`. From the scene: `led1.i`, `c1.plus.v`. Sets: `things`, `contents` (what lies in this place), `linked`, `incoming`, `outgoing` (connections), or the name of a kind — with `count(set, condition)`, `any(set, condition)`, `all(set, condition)`, `sum(set, value)`, `min/max/avg(set, value)`. Single ones: `content` (the first thing in this place), `place`, `from`, `to`, `outer` (the part whose expression this is, inside a set): `count(cell, col == outer.col && filled)`.

**Looking back over time** — in goals, checks, displays and scopes:

| Word | Is |
|---|---|
| `min(x)` `max(x)` `avg(x)` `rms(x)` `now(x)` | smallest, largest, mean, effective value, the value now |
| `period(x)` `freq(x)` | length of one swing (s), swings per second; 0 = it does not swing. Needs about three full swings |
| `high(x)` `low(x)` | how long the last whole phase above / below the middle lasted |
| `above(x, level)` | how many seconds x was above the level |
| `happened(c)` `times(c)` `since(c)` | was it ever true, how often did it become true, for how long has it been true |

They count from the last change of the build (a new wire, another value) or from the beginning of the run — from `after` on when a task says so.

**What the engine writes into every part:** `through`, `across`, `power`, `level`, `reading`, the words of its `states` as 0/1 (`led1.burnt`), `damaged`, `filled`, `placed`; for the whole scene `state`, `nright`, `nwrong`, `nopen`, `nchecks`.

### 4.6 Limits

8 kits, 6 domains, 40 constants, 40 functions, 24 curves with 200 points, 40 models, 24 actions in a scene; per kind 4 branches, 12 unknowns, 16 equations, 8 states, 8 fields. Sixty parts with a running clock are no problem on a phone; several hundred are.

## 5. The scene

### 5.1 Things

`{"id", "kind", "x", "y", "turn": 0|90|180|270, "text", "set": {…}}`; a connection has `"a": "bat.plus", "b": "r1.a"`. Besides:

- `"lock": true` — stays as it is (the learner may still dock wires to it with `"connect": true`);
- `"tray": true` — lies in the box at first (a card, a part); `"place": "s1"` — lies in that place;
- `"accept": ["wisdom", "k3"]` — what is right in this place: the words on the card, its id, its `data.key` or its kind. `[]`: the place must stay empty. Places that take several cards: all of them;
- `"check": "…"` — a condition of this one part or place;
- `"fields": {"date": {"value": "25 March", "given": true}}` — written by the author; or `{"date": {"accept": ["25 December"]}}`, `{"n": {"accept": ["12"], "tolerance": 0.5}}`. Words count without capitals, accents and end marks; numbers with comma or point; dates as `25 March`, `25.3.`, `03-25` or with a year.

### 5.2 The box of parts

```json part
{"parts": [{"kind": "resistor", "prop": "R", "values": [10, 12, 15, 18, 22, 27, 33, 39, 47, 56, 68, 82], "times": [1000, 10000]},
           {"kind": "led", "count": 2}, {"kind": "capacitor", "label": "47 µF", "set": {"C": 47}}]}
```

`"parts": true` takes the boxes of the kits. `values` × `times` is the series the learner chooses from; `count` how many there are. Give only what the task is about — six sensible values teach more than sixty.

### 5.3 What the learner may do

By the kind (`can`), then the scene: `"allow": {"connect": false}` — no new connections; `"lock"` on single things. Three designs, from easy to free:

1. **left to fill** — everything stands, places (`socket`, `node`, `cell`) are empty, `"allow": {"connect": false}`;
2. **left to finish** — half is built and locked, the learner adds the missing part;
3. **free** — two or three parts on an empty table and a box.

### 5.4 Right, wrong, not yet — for every element

Conditions stand where they belong: on the place (`accept`), the field (`fields.*.accept`), the kind (`check` — a rule of the kit, e.g. "this date follows from the one before"), the scene (`"wanted": [{"a": "cause", "b": "effect", "kind": "relation"}]` — the connections there should be; others the learner drew are wrong; `"order": ["a", "b", "c"]` with `"cyclic": true`). The app marks each with ✓, ✗ or – and counts them.

`"marks"`: `"live"` at once while building, `"check"` after the button "Check" (a mark goes when its element is changed), `"submit"` with the answer of a question, `"off"`. Without the key: `check` on a slide and in a lab, `submit` in a question.

### 5.5 Curves over time, readouts

```json part
{"scopes": [{"label": "Voltages", "window": 4, "unit": "V", "traces": [{"value": "g.b.v - g.a.v", "label": "source"}, {"value": "c.u", "label": "capacitor"}]}]}
```

At most three scopes with six traces. Values as numbers stand in `"controls": [{"type": "readout", "label", "value": "max(c.u)", "unit", "digits"}]` of the drawing, sliders in `vars` + `controls` — a value of a part follows a slider with `"f": "=f"`. Whenever something moves, the learner has run, pause, a single step and slow motion.

### 5.6 Steps: the teacher shows

```json part
{"steps": [{"say": "On the left 50 ml of acid, in the middle 40 ml of lye."},
           {"do": {"act": [{"name": "drip", "a": "ind", "b": "base"}]}, "highlight": ["base"], "say": "Three drops of indicator: blue."},
           {"do": {"act": [{"name": "pour", "a": "acid", "b": "base", "value": 20}]}, "pace": 0.5, "say": "Twenty millilitres — it warms up."},
           {"do": {"connect": [["r1.b", "led1.anode"]]}, "run": true, "say": "Now the circuit is closed."}]}
```

`do` speaks the same words as `solved` (§6): `add`, `remove`, `connect`, `put`, `write`, `set`, `order`, `act`. It is done with the learner's hands — what he could not do, a step cannot do either. `pace` makes the time of this step slower or faster, `run` `true`/`false` lets it go or holds it. `show`, `hide`, `highlight`, `focus`, `zoom`, `compare` as in `guide-visuals` §10. Going back undoes the steps.

On a slide: `{"type": "show", "config": {"drawing": {"graphic": "@lab/pouring", "set": {"at": 2}}}}` shows the scene at its second step — with everything the steps up to there have done. Several slides with the same graphic and a growing `at` tell the demonstration one slide after the other.

## 6. The task

```json part
{"sceneTask": {"kind": "build", "run": 6, "after": 1,
  "goal": "between(period(led1.i), 0.8, 1.2) && max(led1.i) <= 0.02 && !happened(any(things, damaged))",
  "solved": {"add": [{"id": "r1", "kind": "resistor", "set": {"R": 18000}, "place": "s1"}], "connect": [["r1.b", "led1.anode"]],
             "put": {"card3": "node1"}, "write": {"node1.date": "25 March"}, "set": {"r2.R": 33000}, "act": [{"name": "pour", "a": "acid", "b": "base", "value": 30, "t": 1}]}}}
```

- The answer is judged by a **fresh run**: the parts as good as new, what the learner built, `run` seconds from the beginning; what looks back counts from `after` on. Then the `goal` must hold **and** every element with a condition must be right. Without `goal` the elements decide alone (a concept map).
- **The goal in lines**: `"goal": [{"when": "between(period(led1.i), 0.8, 1.2)", "label": "blinks about once a second"}, {"when": "!happened(any(things, damaged))", "label": "nothing burns"}]` — all must hold. Each line stands on the workbench and says ✓, ✗ or "measuring…" while the learner works; write a `label` for every one.
- **A line may say more** (`goal.ts`, `bench/verdict.ts`): `id`; `about` — when it applies at all (before that it is *not yet*); `close` — a looser condition, *nearly right*, worth `closePoints` or half of `points`; `level` — `must` (the default: needed to be done), `should` (counts, never blocks), `bonus` (can be got, never in the denominator: "7 of 8" and "+1" beside it), `never` (if it holds, something is wrong; it blocks); `points` (default 1); `live` — ticks by itself while one works (default: yes for what is measured, no for judgements of a text or a calculation — those wait for *Check*); `say` — help in steps, from vague to concrete: `[{"text": "…"}, {"place": {"text": "lk", "loc": "Łk 4,28"}}]`, up to six. A line without the new keys is a `must` with one point.
- **Check** says one thing at a time: a `never` that holds, then the first `must`, then `should` — and first what is already right. The next step of `say` comes only after the learner has changed something; pressing Check again on the same state gives the same answer, and a line goes grey when the state changed since it was judged. Without any `say` the app's own sentences speak ("two words too many at the beginning", "one place is still missing"); the words of the solution never appear before the end.
- Groups and places of a text, constraints by name, samples: **13.5**; how to write them well: **part 14**. A question that asks for a number says whether the calculator is there: **13.8**.
- **The bench stays.** Within one worksheet the scenes with the same `"world": {"bench": "blinker"}` are one workbench: what the learner built in one task is there in the next. So use the same ids and the same fixed parts in all of them. A task of the worksheet with `"fresh": true` starts as written. Without a name only the same scene is taken up again.
- A goal is a condition on computed values — never on positions, ids of the learner's parts or the author's one solution. Ask for a range (`between`), allow every way to get there, and forbid damage with `!happened(any(things, damaged))`.
- `solved` is needed: the explanation shows it beside the learner's version with the differences marked, and the checks prove that the goal can be reached. Parts the learner adds get their id here only.
- Choose `run` long enough for `period` (three swings after `after`) and as short as possible: the check on the server computes it too.
- The other kinds (`point`, `error`, `label`, `order`, `connect`) stay as they are (`guide-visuals` §10); they also take `run` and `after`.

**In a laboratory** (a worksheet, `guide-workspaces`) these questions are the tasks: question → finding. `"take"` says what the finding carries on from the scene: `{"id": "f-t", "name": "Period", "type": "number", "unit": "s", "task": "t5", "question": "@lab/q/blinker-5", "take": "period(led1.i)"}`; `"take": "n1.content.text"` takes the words in a place. Like every finding it carries the value of the author's solution; with `"verify": "own"` the learner's own — what he measured in his own circuit, as long as his answer was right.

**In a story** the same scene stands on the slides with steps; a question of a tower may use it, an invitation into the lab follows from it. Show first, let build afterwards — with fewer parts than the demonstration had.

## 7. Checking before the import

1. `check_drawing` with `question` (or `drawing`), your `kits`, and `run`: `{"seconds": 6, "after": 1, "measure": ["period(led1.i)", "max(led1.i)"]}`. A question's own task gives `run`, `after`, `goal` and `solved` by itself.
2. Read `Trial`: `begin` (the untouched scene) and `solution`, each with `values` (now, min, max, avg, period), `events` (which state began and ended when — `burnt` at 0.1 s!), `marks` per element, `goal`, `problems`; `reachable: true` means the solution reaches the goal and the untouched scene does not.
3. `check_import` with `run` does the same for every scene of a whole course.
4. Compare with a calculation by hand (the example blinker: 0.69·2·18 kΩ·47 µF ≈ 1.17 s in the simple formula, 0.93 s computed — the base current recharges the capacitor earlier). A value you cannot explain is a mistake in the kit.

What the problems mean: *"as many equations as unknowns"* — count branches, used ports, unknowns; *open / short / floating* — a state of the scene, a mistake only when nothing is left for the learner to do; *unknown name* — a part that is not in the scene, or a kit that is missing; *goal already fulfilled* — the untouched scene solves the task.

## 8. Five complete examples

They stand together as one course, ready to import: `example-scenes` (a laboratory "Blinker" with six tasks, a story with two demonstrations, the questions below).

### 8.1 A blinker with two transistors — the laboratory

Kit `electronics`, LED and transistor with the curves of their datasheets. Six tasks, each a question with `build`: an LED with its resistor · a transistor as a switch · a capacitor makes time · finish the blinker · choose the period · make it uneven. Two of them in full:

<!--scene-question:blinker/0-->

<!--scene-question:blinker/4-->

`socket` is the place a part is plugged into: the wires stand already (`"allow": {"connect": false}`), the learner chooses only values. Every task starts from another half-built table, so these scenes name no `bench`. The demonstration is the same circuit with fixed parts — slow it down with `pace` to see one transistor switch the other off.

### 8.2 Alternating current: the capacitor lags behind

No line of code and no new kit: source, resistor and capacitor of `electronics`, a slider for the frequency, a scope with two traces.

<!--scene:alternating/lag-->

### 8.3 Pouring: acid, base, indicator

Kit `solutions`: amounts in mmol, pH from the charge balance (an equation with one unknown), warming from the heat of neutralisation. The colour of the indicator is an expression in the picture of the beaker.

<!--scene:pouring/mix-->

<!--scene-question:pouring/0-->

### 8.4 A concept map that can be right or wrong: the date of Christmas

Kit `concepts`: the rule "date + 9 months" stands in the connection `after`; a date is right when it follows from the one before it, whatever the learner wrote there first.

<!--scene-question:christmasdate/0-->

### 8.5 A table on the board: the gifts of the Holy Spirit

Kit `board`: word cards into cells, a counter under every column, `"accept": []` where the cell must stay empty. The words are the owner's matter — the mechanism is what this example shows.

<!--scene-question:gifts/0-->

## 9. Values in the shipped kits that are not verified

Taken from datasheets and checked there: LED curve and limits (Vishay TLHR5400), transistor gain, voltages and limits (BC547B), series resistance and reverse voltage of the electrolytic capacitor (Vishay 013 RLC), inner resistance of AAA cells (Energizer), 0.25 W resistors (Yageo), specific heat of water.

**Teaching assumptions** — good for the picture, not for a measurement: how long a part bears too much before it is damaged (LED 0.1 s above 60 mA, resistor 1 s above 1 W, capacitor 0.5 s reversed, battery above 2 A); base resistance, reverse gain and junction capacitance of the transistor and the ±5 % between two of them (without it two equal halves of a blinker would never start); the bulb; warming of parts and loss to the air; mixing time and cooling in the beaker. Each stands in the kit under `sources` with `"verified": false`. When you write for a class that will measure, replace them by measured values in a copy of the kit.

## 10. Checklist

- The object answers, not a key (§1); every line of the goal has a label; the scenes of one worksheet share one `bench`.
- Every behaviour is in a kit; nothing in the prompt says what "will happen".
- Every value from outside has a source; `verified` is honest.
- The untouched scene does not reach the goal, `solved` does, the goal accepts other right ways.
- The learner sees why it is wrong: a state with `say`, a mark on the element, the comparison.
- The box holds what the task needs and a few tempting wrong values.
- Every colour comes with a word or a form; words at least 12 px on a phone (330 px); one action per task (§12).
- `check_drawing` with `run`: no problems on a phone, the numbers are what a calculation says.
- Places with a margin, judged by content (part 14); every target has a sample that is only nearly right; `solved` reaches the full score.
- Every question that asks for a number says `"calculator"` (13.8); the import check then gives no advice.

## 11. A text as the object: the text kit

The text is laid on the workbench like a circuit: it stays for the whole worksheet, the learner **colours** words, **links** passages, **builds** a structure out of them and reads **rule layers** — the text's measuring instruments. No question asks "what is the right answer"; the text itself answers with counted words, shared words, words left out. A verse of Luke, a paragraph of a constitution and a poem are the same to the app; what is there to do with them stands in the kit.

### 11.1 The kit

```json kit
{"ref": "@school/text", "name": "Reading a poem", "about": "Colour, link and stack the lines of a short text.", "kind": "text", "unit": "word", "split": true,
 "categories": [{"id": "deed", "label": "What is done", "color": "accent", "letter": "D", "line": "solid"},
                {"id": "quote", "label": "Taken from elsewhere", "color": "info", "letter": "Q", "line": "double"}],
 "linkKinds": [{"id": "source", "label": "taken from", "color": "info", "noShared": "An allusion? Say why."}, {"id": "mirror", "label": "mirrors", "color": "accent", "mutual": true}],
 "ruleLayers": [{"id": "repeat", "rule": "sameForm", "min": 2, "show": "underline", "label": "Repeated words"},
                {"id": "shared", "rule": "sharedWordsAcrossLink", "of": "source", "show": "mixColor", "label": "Shared words"},
                {"id": "omitted", "rule": "unlinkedWordsInTarget", "of": "source", "show": "strike", "label": "Left out"}],
 "structures": [{"id": "tower", "type": "concentric", "label": "Tower", "pairLink": "mirror"}],
 "readouts": [{"id": "coverage", "of": "tower", "value": "wordsCovered / wordsInRange", "label": "Covered"}]}
```

| Key | What it says |
|---|---|
| `unit` | what one tap takes: `word` or the whole `verse` (a block of the text with its place) |
| `split` | may the learner cut segments (default yes); a new colour over an old one then cuts it back |
| `categories` | what one may colour with. `color` a colour of the app (`accent`, `info`, `warn`, `danger`, `ok`), `letter` the badge, `line` the line under the words (`solid`, `double`, `dotted`, `dashed`, `wavy`): never colour alone. At most 12 — three are better. A category is a group the author prepared; groups the learner makes and names himself come from a `marks` kit (13.4) |
| `linkKinds` | connections between two segments, also of two texts; each gets a number shown on both sides, its line runs in the margin beside the texts. **An arrow points at the place that carries** (what the other one rests on, is taken from): between two texts always the place in the text that stands later in `"texts"` — so list the text that takes something up first, the text it rests on after it; in one text the place touched second. The label reads that way: "taken from", "answers", "rests on". `"mutual": true`: the link joins equals ("mirrors", "is like") and has no arrow; so does the `pairLink` of a structure (unless it says `"mutual": false`). `noShared`: what a link says that shares no word — it is **flagged, not refused**; a note on a side answers it |
| `ruleLayers` | `sameForm` (a word form that occurs at least `min` times in one text) · `sharedWordsAcrossLink` (words both sides of a link have) · `unlinkedWordsInTarget` (words of the linked places that no link takes up). `of`: only links of this kind. `show`: `underline`, `mixColor`, `strike`. They compare words; with a dictionary (`forms`, below) the forms of one word count as one. `"by": "form"`: this layer compares as written all the same. The three are presets of one language: a layer may give `"words": "<expression over a word>"` instead of `rule` — `"it.repeats >= 3"`, `"any(it.links, it.kind == 'source' && it.shared)"`. A word has `text loc n word form lemma repeats repeatsWritten groups group marks links` (each link `id kind n side shared sharedWritten`) |
| `overlap` | `true`: pieces of different groups may lie over each other; without it a new piece cuts the others back |
| `options` | what is offered on a touched thing of the text, by tool name: `{"mark": ["give", "noteOn", "split", "remove"], "link": ["remove"], "word": ["markIn", "same", "noteOn"]}` (also `phrase`, `verse`; these are the defaults). A category or a link kind may carry its own `options` |
| `forms` | the dictionary of this kit: `{"bell": ["bells"], "rise": ["rises", "rose", "risen"]}` — a headword and the forms that count as the same word. Also written in the scene (`"world": {"forms": …}`) for the words of its own texts; it goes before the kit's |
| `structures` | `concentric`: one stone on top, below it pairs — the tower; with `pairLink` the learner must also have linked each pair with this kind. `list`: levels in order, an outline |
| `readouts` | a value of a structure out of `levels`, `stones`, `pairs`, `top`, `mirrored`, `wordsCovered`, `wordsInRange` |

### 11.2 The scene

`"texts": [{"id": "lk", "work": "<the work in the Library>", "loc": "Łk 4,16-30", "label": "…"}, …]` — at most four texts; `work` is written as in a reading question (the work's id or lasting name). **Never copy a text that stands in the Library**: name the place, the words are fetched when the lab opens. Only a text of your own is written out, with `verses`: `[{"loc", "text"}]`.

- `"layout"`: `columns` (side by side on a wide screen, under each other on a phone) or `stack`.
- **A segment is an address**, never copied words: `{"text": "lk", "loc": "Łk 4,18", "words": [1, 5]}` — the first and the last word, counted from 1; without `words` the whole place; over several places the first number counts in the first, the second in the last. The numbers come from `read_text` with `words: true` (the Library keeps them per edition); never count by hand.
- `"segments"`: what is already coloured or cut at the beginning (`cat`, `id`). `"structures": [{"id": "tower", "text": "lk", "range": "Łk 4,16-20"}]`: over which part a structure is built.
- `"offer": {"categories": ["deed"], "linkKinds": [], "layers": ["repeat"], "structures": []}`: what this task unlocks. A list that is missing: everything; an empty one: nothing.

### 11.3 The goal

The same language as for a circuit. In `count`, `all`, `filter` the element is `it`; "has" is written `contains(list, value)`.

| Name | Gives |
|---|---|
| `segments(lk, 'Łk 4,16-20')` | the learner's segments that touch the range: `id text loc cat words note links kinds first last` |
| `links('source')` | the links: `kind n shared flagged noted` |
| `words(lk, 'Łk 4,18')` | the words: `loc n word form lemma` (`lemma`: the headword from `forms`, else the form) |
| `repeat`, `shared`, `omitted` | a rule layer by its id: the words it marks (whether it is switched on or not) |
| `tower` | a structure by its id: the values above and its readouts (`tower.coverage`) |
| `stones('tower')` | the segments in it |

- `count(segments(lk, 'Łk 4,16-20'), it.cat == 'deed') >= 6`
- `all(links('source'), it.shared > 0 || it.noted)`
- `tower.coverage == 1 && tower.mirrored && contains(tower.top, 'source')` — `top` holds the colour and the kinds of link of the top stone.

Findings `take` from it like from a circuit: `"take": "count(omitted)"`, `"take": "tower.levels"`. `solved` and the `do` of a step say what is done as data: `"text": {"segments": […], "links": [["q", "i61", "source"]], "builds": {"tower": [["q"], ["a", "b"]]}, "layers": ["omitted"]}` (levels from the top down; the ids are those given to the segments here). A segment's `cat` names its group: a category of the kit or, where the learner makes the groups, any group id (`"g1"`) — the constraints of 13.5 match groups by what they cover, never by their name.

### 11.4 A whole example

The five lines are built around a bell. Runs as it stands; the words are written for this guide.

```json question
{"form": "interactive", "group": "poem-tower", "prompt": "Build the poem as a tower: what stands on top, what mirrors what?",
 "drawing": {"size": [360, 640], "alt": "A poem of five lines beside a line of an old chronicle", "elements": [{"type": "world"}],
  "world": {"kits": ["@school/text"], "bench": "poem", "layout": "columns",
   "texts": [{"id": "poem", "loc": "1-5", "label": "The poem", "verses": [
      {"loc": "1", "text": "At dawn the gate opens."}, {"loc": "2", "text": "A boy carries water in."}, {"loc": "3", "text": "The bell rings once."},
      {"loc": "4", "text": "The boy pours the water out."}, {"loc": "5", "text": "At dusk the gate closes."}]},
     {"id": "old", "loc": "c 1", "label": "The chronicle", "verses": [{"loc": "c 1", "text": "The bell rings once, and nobody answers."}]}],
   "structures": [{"id": "tower", "text": "poem", "range": "1-5"}]}},
 "sceneTask": {"kind": "build",
  "goal": [{"when": "tower.coverage == 1", "label": "Every word of the poem stands in the tower"},
           {"when": "tower.mirrored", "label": "Each level is a pair that mirrors"},
           {"when": "contains(tower.top, 'source')", "label": "On top stands the line taken from the chronicle"}],
  "solved": {"text": {
    "segments": [{"id": "l1", "text": "poem", "loc": "1", "cat": "deed"}, {"id": "l2", "text": "poem", "loc": "2", "cat": "deed"}, {"id": "l3", "text": "poem", "loc": "3", "cat": "quote"},
                 {"id": "l4", "text": "poem", "loc": "4", "cat": "deed"}, {"id": "l5", "text": "poem", "loc": "5", "cat": "deed"}, {"id": "c", "text": "old", "loc": "c 1", "words": [1, 4], "cat": "quote"}],
    "links": [["l3", "c", "source"], ["l2", "l4", "mirror"], ["l1", "l5", "mirror"]],
    "builds": {"tower": [["l3"], ["l2", "l4"], ["l1", "l5"]]}, "layers": ["omitted"]}}}}
```

### 11.5 How to cut a text lab

**A dictionary only for what the task needs.** The app knows no grammar: list the forms that stand in these texts and matter for the task — ten lines are often enough. One headword may join two languages: `{"wolność": ["wolnych", "wolności", "libertatem", "liberos"]}` lets a translation and its source share a word. A form belongs to one headword; a line of the scene's dictionary that meets no word of its texts is reported as a slip of the pen. Say in the task when forms are joined, else the learner wonders why "rose" and "rises" are marked together.

One worksheet, one `bench`, one text state, a new verb per task: **observe** (colour; two categories unlocked) → **link** (the source; switch on "shared", then "left out" — the differences ask for the explanation) → **build** the tower → **take** what was measured into the notebook → **write**, with segments cited by tapping. By hand first, the rule layer afterwards. The author's tower is one possible reading; the goal asks for coverage and mirrored pairs, never for the author's cuts. The same scene with `steps` is the teacher's demonstration in a story.

Limits: 4 texts, 200 places and 4 000 words together, 400 segments, 120 links, 1 500 headwords with 60 forms each. Without `forms`, "bell" and "bells" are two words.

`check_import` and `check_drawing` fetch the texts a scene names from the collections this access may read, and try the segments, the goal and the solution on the real words — as the import in the app does. A text that cannot be read there (the work is in a collection that is not shared with this access, the place does not exist) is named with the reason: "the solution was not tried". Then nothing is said about the solution; do not take it for right.

## 12. A lab on a phone

Most learners open the lab on a phone. A worksheet that works on a bench — it writes `bench`, a task has goal lines, a `check` or `lay`, or a question is answered with the hands — stands on ONE workbench for the whole worksheet (`worksheet/bench/WorksheetBench.tsx`; `guide-workspaces` 18): the six tabs are gone; the task circle opens the task panel (List, Tree, Materials) with the brief on top, materials, methods, the notebook and the deliverable under Materials; the other questions of a task rise in the box one at a time. A lab question anywhere else — a review, a story, a contest, a class — IS the bench (`cogita/LabQuestionBench.tsx`): it opens at once, full screen on the same frame, with this one task; Check gives its one answer. Only inside a module of a page (a presentation, slides, a widget) and where an answer is shown again it stands in its place — live when there is room, else a calm picture with Enter.

The frame that draws the kits of part 13 (`bench/ui/Workbench.tsx`, 2026-12-24) gives the **object at least 90 % of the height**; below it stands only the **message line** (the state as icon and word, one sentence, at most one action). Everything else floats in the corners as circles: the **task circle** top left (one segment per task, done / can be done now / started / locked; it opens the task panel), **Undo** (and **Run**, when an object runs) bottom left, the **tool circle** bottom right; the object is told which corners are covered and keeps its parts clear of them. There are **five states** — hand, box, tool, pick, tasks — and the way out of each stands in the same place in the message line (Close, Put away, Back to the bench); Esc does the same. **One box** rises over the lower edge for everything that is chosen, at most `boxMax` of the height: the tool circle opens **all tools at once** under the headings of their categories ("+ New group" last under its heading, a search field only above `searchFrom` tools, keys 1–9, `/` searches); one tap takes a tool and closes the box, a held tool fills the circle, and when only one tool can be used the circle takes it at once. A tap on a thing opens its **properties** in the same box: values as tiles with the present one filled (a change keeps the box open), actions as tiles (an action closes it), "Link to …". A link or wire is chosen with a tap (drawn thicker; Delete or the box removes it, what the author locked offers nothing). Measurements stand in one narrow line at the top right (at most `measuresShown` values; a tap opens them all in the box). A second object lies below the first on an upright phone, beside it on a wide screen. Nothing moves by itself.

**The author never writes rows, positions or screen sizes** — the app does the layout; the author decides whether it is a pleasure:

- **One action per task.** "Put in the resistor" — not "put in the resistor, change the capacitor and read the period". The sentence of the task fits in two lines.
- **Few parts, large places.** At most about twelve parts in sight, places at least 44 units apart in a scene 360 wide, terminals of neighbours not closer than 30. Draw upright or square; a scene twice as wide as high is small on a phone.
- **A short box.** Three to six tiles with the values that matter; `offer` and `parts` unlock what this task needs.
- **Only the tools the open tasks need.** Never the whole standard toolbox: take away the categories no task uses, let the tools of a later task wait for it (`"from": "<task id>"`), five categories at most (13.3). Each tool says in one sentence what it does and what it is for. An unusable tool says why (`why`).
- **Every line of the goal has a `label`** in the learner's words — without one the condition itself stands there. Two to four lines; they tick off one by one.
- **Tap works everywhere a drag does**: a part from the box and then its place, port and then port, a colour and then words. Never write "drag" into a prompt; write "put", "connect", "colour".
- **What the goal talks about must be in the picture** — not off the edge, not only in a slide.
- Captions are laid out anew at every zoom, 12 px at least and never on top of each other or of a part; seen from far away only the chosen part and the states keep theirs. A part must be known by its form.

## 13. Kits of the workbench

Everything on the workbench that is not the material — what the learner can do, how the tools are sorted, how he marks, what judges, the statements of a program, a whole method, the keys of the calculator — is a kit: a JSON document under `"kits"` of the course, used by its lasting name like the scene kits of parts 2–5 (`pages/motion/bench/benchKits.ts`).

### 13.1 Kinds, names, nearest wins

- **Seven kinds**: `"kind": "tools"` (what can be done), `"toolbox"` (how the tools are sorted), `"marks"` (ways of marking into groups), `"checks"` (constraints by name), `"program"` (statements of a program), `"lab"` (a whole method with open places for the material), `"calculator"` (a key set). A document without `kind` is a scene kit; `"kind": "text"` is the text kit of part 11.
- **One document, several kinds**: what belongs together stands in one document, `"kits": [ … ]` inside, each with the document's name; a bare id then finds its neighbour (13.2–13.4 fill the three lists):

```json part
{"kits": [
  {"take": "bench-text"},
  {"take": "checks-base"},
  {"ref": "@lab/reading", "version": 1, "name": {"en": "Reading: persons", "de": "Lesen: Personen", "pl": "Czytanie: osoby"},
   "kits": [{"kind": "tools", "tools": []}, {"kind": "marks", "marks": []}, {"kind": "toolbox", "extend": "bench-text", "categories": []}]}]}
```

- **Names**: a tool, a mark, a check, a statement is called `"<kit>#<id>"` — `"lab/reading#forms"`, `"bench-base#give"`. A bare id is looked for in its own kit, then in the kits that kit extends, then in any kit.
- **The originals** come with the app: `bench-base` (tools `markIn`, `give`, `noteOn`, `notebook`, `remove`, `only`, `all`, `check`, `connect`, `open`, `calculator`; the mark `group`; categories Group · Connect · Beside · Note), `bench-text` (`find`, `same`, `split`; category Find), `bench-scene` (`insert`, `value`, `turn`, `toBox`, `renew`; category Parts), `bench-program` (`block`, `up`, `down`; category Blocks), `checks-base` (`every-place`, `both-ends`, `at-least`, `in-order`, `between-over-time`, `in-calculation`, `calculation-way`), `program-base` (`set`, `wait`, `until`, `repeat`, `always`, `if`, `otherwise`, `end`) and the key sets `basic`, `school`, `science`. A laboratory reads only the kits of its world: `{"take": "bench-text"}` copies an original into the world with `"basedOn"` (and what it names — `bench-text` brings `bench-base`), `{"take": "bench-text", "as": "@my/text"}` under another name; a kit the world already has is never doubled. When the app's original changes later, the import says what changed and takes nothing over by itself. Only a laboratory whose world has no bench kit at all (every one made before the workbench) still reads the originals directly.
- **`"extend": "bench-base"`** changes the kit of the same kind it names: the same id → changed (the keys written; the others stay), a new id → added, `{"id": "connect", "remove": true}` → gone. A toolbox may also say `"order": ["find", "group", "note"]`. Circles and chains longer than eight are refused.
- **Nearest wins**: the kits of the world → the laboratory → the worksheet → the task. A task never changes the kit. The box shows what the open tasks need: a tool goes with its last open task, but never the one in the hand.
- **A laboratory only narrows** the kits of its world: its scene may `limit` (values, parts, what is fixed, hidden, offered) and say in `extend` only `kind`, `label`, `about` and abilities taken away (`"can": {"turn": false}`). A kind written again, `rules`, `actions`, `unit` or `kernel` in a world that has bench kits are refused: the import names them and saves nothing.
- **Numbers of taste** (`"defaults"`, in any kit, a laboratory, a worksheet or a task): `fit` 0.6, `slack` 2, `closeShare` 0.5, `groupsMax` 12, `trayMax` 0.4, `objectMin` 0.5, `objectMinCalc` 0.33, `optionsShown` 4, `boxMax` 0.45 (the one box), `measuresShown` 3, `dropWhenDone` true (a task done puts the tool away), `searchFrom` 12 (a search above the tools only above this many), `searchAllFrom` 25, `offerHelpAfter` 3, `help` `["place", "find", "hint", "show"]`, `colors`. A value outside its range is refused with a note.
- **No layout**: keys such as `row`, `column`, `x`, `width`, `size`, `phone`, `layout` are refused in a kit (the material — drawings, texts, targets — is not concerned).

### 13.2 Tools

A tool is a short sentence of steps. The first works on a word of a text, the second on a part of a scene (a kit of its own):

```json part
{"kind": "tools", "tools": [
  {"id": "forms", "label": {"en": "All forms of this word", "de": "Alle Formen dieses Wortes", "pl": "Wszystkie formy tego słowa"}, "icon": "copy",
   "on": ["word"], "when": "a.repeats > 1", "why": {"en": "This word stands only once.", "de": "Dieses Wort steht nur einmal da.", "pl": "To słowo występuje tylko raz."},
   "ask": [{"name": "who", "label": {"en": "Which group?", "de": "Welche Gruppe?", "pl": "Która grupa?"}, "choose": "groups", "new": true}],
   "do": [{"find": "it.lemma == a.lemma", "as": "all"}, {"mark": "all", "in": "who"}],
   "say": {"en": "Every form of the word is in the group.", "de": "Jede Form des Wortes ist in der Gruppe.", "pl": "Każda forma słowa jest w grupie."}}]}
```

```json part
{"ref": "@lab/circuit-tools", "kind": "tools", "tools": [
  {"id": "ohm", "label": {"en": "Resistance", "de": "Widerstand", "pl": "Opór"}, "icon": "value", "on": ["resistor"],
   "ask": [{"name": "R", "label": "R", "number": true, "unit": "Ω", "from": "E12", "min": 10, "max": 1000000, "value": "a.R"}],
   "do": [{"set": {"a.R": "R"}}]}]}
```

| Key | Meaning |
| --- | --- |
| `id`, `label`, `icon` | the lasting name is `<kit>#<id>`; words in three languages |
| `about` | one sentence, what the tool does and what it is for (en, de, pl), e.g. "Marks every form of this word at once, so that none is missed." It stands on the tile and in the message line when the tool is taken. Without it the app says a sentence after the tool's first step |
| `on` | what it works on: places of a text (`word`, `phrase`, `verse`, `line`), kinds of parts (`resistor`; `part` = any), `mark`, `link`, `"*"` = anything; without `on` it works on the bench itself (Check, the notebook) |
| `with` | the second thing, when it needs one (`connect`: two places) |
| `when`, `why` | a condition over `a` (and `b`); while it does not hold the tool stays visible and says `why` |
| `ask` | the choices, one row for all tools: `"choose"` `"groups"` (with `"new": true` the learner may make one), `"linkKinds"`, `"stock"`, `"shelf"` or a list `[{"id", "label"}]`; `"number"` with `unit`, `min`, `max`, `step`, `from` (a series, `"E12"`), `value` (the first value, an expression); `"text"`; `"place"` (a tap on the object); `"yes"` |
| `do` | the steps, in order |
| `keep` | stays in the hand after use; default: yes when its first step marks or connects |
| `say` | the sentence after use |

**The alphabet** — the only steps there are (`bench/alphabet.ts`); everything else is a kit:

| Step | Does |
| --- | --- |
| `{"mark": "a", "in": "who"}` (`"fields": {…}`) | puts the places `a` into the group `who` |
| `{"connect": ["a", "b"], "as": "kind"}` | a link of a link kind |
| `{"insert": "part", "at": "where"}` | a thing of the stock at a place |
| `{"set": {"a.R": "R"}}` | values (expressions) |
| `{"move": "a", "to": "b", "as": "pour"}` | an action of a scene kit |
| `{"remove": "a"}`, `{"renew": "a"}` | takes it away; as good as new |
| `{"write": "a", "text": "text"}` | a note on the thing |
| `{"run": "start"}` (`pause`, `step`, `reset`) | the object's time |
| `{"find": "it.lemma == a.lemma", "as": "all"}` (`"in"`) | names what the object finds; `it` is each word or part (the word fields of 11.1) |
| `{"show": "only", "what": "who"}` (`all`, `layer`, `zoom`) | the view only: never stored, no undo |
| `{"open": "what"}`, `{"take": "text"}` | lays a thing of the shelf beside; into the notebook |
| `{"check": true}`, `{"calculate": true}`, `{"say": "…"}` | Check; the calculator; a sentence |

Names in a step: `a` (the touched thing), `b` (the second), the `name` of an `ask`, what an earlier `find` called `as`. A step no object on the bench can perform, an unknown name and an expression that does not compile are named by the import check.

### 13.3 The toolbox

```json part
{"kind": "toolbox", "extend": "bench-text", "categories": [
  {"id": "group", "label": {"en": "Persons", "de": "Personen", "pl": "Osoby"}, "icon": "group",
   "nodes": [{"each": "groups"}, {"new": "person"}, "forms",
             {"id": "view", "label": {"en": "View", "de": "Ansicht", "pl": "Widok"}, "icon": "eye", "nodes": ["only", "all"]},
             "check"]}]}
```

This toolbox keeps `bench-text`'s five categories (Find · Group · Connect · Beside · Note) and changes only Group, which is now called Persons.

- **Categories → groups → tools**: at most five categories and three levels; a sixth category or a fourth level is refused. A category or a group lists its entries under `"nodes"`: a tool by name (`"forms"`, `{"tool": "bench-base#check"}`), a group `{"id", "label", "icon", "nodes"}`, a heading `{"heading": "…"}` (a box of more than twelve entries needs headings), `{"each": "groups"}` (or `"linkKinds"`, `"layers"`, `"stock"`: one entry per group, link kind, layer, stock item), `{"new": "<mark>"}` ("+ New group" of that kind of mark). A group with only one tool is named.
- Write `"nodes"`, as the originals do: `"tools"` is read too, but a category that changes one of the kit it extends would keep the original's `"nodes"` over it.
- `"from": "<task id>"` on a category or a group: it is there while an open task stands at it or after it and needs it. Write it on everything only a later task needs.
- The toolbox is chosen by the laboratory or the worksheet (`"toolbox": "<kit>"`, or written there); else the first kit the bench names that has one. Without any, the import says so.
- **Choose, never take over.** `bench-text` and `bench-base` hold tools for many tasks and levels. A laboratory writes its own small toolbox on top and takes away what none of its tasks uses — part 15 does it with `{"extend": "bench-text", "categories": [{"id": "connect", "remove": true}, …]}`; a shorter `"nodes"` list does the same inside a category.

### 13.4 Marks, and what is offered on a touched thing

```json part
{"kind": "marks", "marks": [
  {"id": "person", "label": {"en": "Person", "de": "Person", "pl": "Osoba"}, "takes": ["word", "phrase", "verse"],
   "look": {"fill": true, "badge": "letter"}, "named": "learner", "overlap": true, "max": 8,
   "fields": [{"name": "sure", "label": {"en": "How sure?", "de": "Wie sicher?", "pl": "Jak pewnie?"},
               "choose": [{"id": "yes", "label": {"en": "sure", "de": "sicher", "pl": "pewnie"}}, {"id": "no", "label": {"en": "unsure", "de": "unsicher", "pl": "niepewnie"}}]}],
   "options": ["give", "noteOn", "split", "remove"]}]}
```

- `takes`: kinds of places or parts (`word`, `phrase`, `verse`, `line`, `resistor`; `part` = any part).
- `look`: `fill`, `line`, `frame`, `strike`, `badge` (`"letter"` or `"none"`).
- `named`: `"learner"` — the learner makes and names the groups (the normal case); `"author"` — only the groups the author prepared (the categories of 11.1).
- `overlap`: different groups may share words; the same group overlapping itself merges. `false` keeps one group per word.
- `max`: groups of this kind at most (else `groupsMax`). `fields`: what the learner says about each marked place (`choose` or `"text": true`).
- `options`: the tools offered on a touched mark, in this order — the first `optionsShown` stand, the rest behind *More*; never reordered by use. Kinds of parts, link kinds and categories carry `"options"` the same way (11.1). A kind of part without `options` gets the tools its `can` allows (a value, turn, to the box, renew, remove — the rule `fromCan` of `bench-scene`), and every `action` of a scene kit is a tool of the same name.

### 13.5 Constraints: targets, lines, checks, samples

A task on the bench is judged by **what the learner's groups cover** — never by their names, colours, letters or order.

- **`"targets"`** of the `sceneTask`: `{"<id>": {"label", "places", "also", "not", "fit", "slack", "whole"}}`, up to 24 targets of 60 places. A place is `{"id", "text", "loc", "words": [first, last]}` (words of that verse, counted from 1; stops, commas and spaces never count), `{"part": "<id>"}` or `{"line": "<id>"}`.
- **How a group meets a target**: each target gets the group that covers it best (an exact assignment over at most twelve groups; no group serves two targets). A place is *found* from `fit` (common words ÷ all words of both; default 0.6) and *nearly* found from half of it; up to `slack` words too many at each end are free (default 2). A piece that is exactly the whole verse a smaller place lies in is found when the target is `"whole": true` (or the kit works by verses), else nearly. Touching a `not` place — more than `slack` of its words, or lying wholly in it — makes the target nearly right and says its `why`. What lies outside every place, `also` and `not` is not judged.
- **Lines** (6) may read: `groups()`, `members(g)`, `made(t)` (a group was matched to t: 1 or 0), `found(t)`, `nearly(t)`, `places(t)`, `missing(t)`, `groupOf(t)` (that group's name), `ordered(t)`, `linked(a, b, kind)`, and the calculator's `lines()`, `appears(value, tol)`, `wrongStep(…)`.
- **Checks by name**: `"check": {"use": "every-place", "params": {"of": "son"}, "points": 2}` (or a list; also `fit`, `slack`, `level`, `label`, `id`) puts in a constraint of a `checks` kit. An own one has open places in braces:

```json part
{"ref": "@lab/checks", "kind": "checks", "checks": [
  {"id": "most-places", "label": {"en": "Most places of a target", "de": "Die meisten Stellen eines Ziels", "pl": "Większość miejsc celu"},
   "params": [{"name": "of", "type": "target"}, {"name": "share", "default": 0.75}],
   "lines": [{"label": {"en": "{of}: most places", "de": "{of}: die meisten Stellen", "pl": "{of}: większość miejsc"},
              "about": "made('{of}')", "when": "found('{of}') >= ceil(places('{of}') * {share})", "close": "found('{of}') + nearly('{of}') >= 1"}]}]}
```

- **`"samples"`**: small states with the verdict expected per target or line id — `"right"`, `"close"`, `"wrong"`, `"not yet"`, `"not judged"`. A text state is written like `solved.text`, a scene state as `"world"`. The import dialog replays them and names a sample that does not give what it expects, a target without a sample that is only nearly right, and a `solved` short of the full score.
- A task whose goal lines all read the bench (targets, `check`) also needs one line that reads the object itself — `"marked"` below; without it the import says "The task has nothing to check".

The whole question — two targets, a line with `about` and `close`, a check by name, the solution and two samples:

```json question
{"form": "interactive", "prompt": "Who acts in the two lines? Make a group for each one and mark what they do.",
 "drawing": {"size": [360, 360], "alt": "Two lines about a bakery", "elements": [{"type": "world"}],
  "world": {"texts": [{"id": "p", "loc": "1-2", "label": "The bakery", "verses": [
   {"loc": "1", "text": "At five the baker lights the oven."},
   {"loc": "2", "text": "Her son carries the trays and the cat watches."}]}]}},
 "sceneTask": {"kind": "build",
  "targets": {
   "baker": {"label": "The baker", "places": [{"id": "lights", "text": "p", "loc": "1", "words": [4, 7]}]},
   "son": {"label": "The son", "places": [{"id": "carries", "text": "p", "loc": "2", "words": [2, 5]}],
           "not": [{"id": "cat", "text": "p", "loc": "2", "words": [7, 9], "why": "The cat only watches."}]}},
  "goal": [
   {"id": "baker", "about": "made('baker')", "when": "found('baker') >= 1", "close": "nearly('baker') >= 1", "label": "The baker and what she does", "points": 2},
   {"id": "marked", "when": "len(segments(p, '1-2')) >= 2", "label": "Two places are marked"}],
  "check": {"use": "every-place", "params": {"of": "son"}, "points": 2},
  "solved": {"text": {"segments": [{"id": "b", "text": "p", "loc": "1", "words": [4, 7], "cat": "g1"}, {"id": "s", "text": "p", "loc": "2", "words": [2, 5], "cat": "g2"}]}},
  "samples": [
   {"name": "too short", "text": {"segments": [{"id": "b", "text": "p", "loc": "1", "words": [4, 5], "cat": "g1"}]}, "expect": {"baker": "close", "son": "not yet"}},
   {"name": "the cat too", "text": {"segments": [{"id": "s", "text": "p", "loc": "2", "words": [2, 9], "cat": "g2"}]}, "expect": {"son": "close"}}]}}
```

`"cat": "g1"` names a group, not a category: any id; the targets find the groups by what they cover.

### 13.6 A program

```json part
{"ref": "@lab/lights", "kind": "program", "version": 1, "statements": [
  {"id": "on", "label": {"en": "switch on", "de": "einschalten", "pl": "włącz"}, "words": {"en": "switch {target} on", "de": "{target} einschalten", "pl": "włącz {target}"}, "icon": "power",
   "ask": [{"name": "target", "label": {"en": "What", "de": "Was", "pl": "Co"}, "choose": "targets"}], "do": [{"set": "target", "to": "1"}]}],
 "runs": [{"name": {"en": "The lamp is on at the end", "de": "Am Ende leuchtet die Lampe", "pl": "Na końcu lampa świeci"},
           "table": [{"name": "lamp", "value": 0}], "lines": [{"st": "lab/lights#on", "v": {"target": "lamp"}}], "seconds": 2, "expect": {"end": {"lamp": 1}}}]}
```

- A statement is words with places (`{target}`) and what it does, described like a tool: `ask` (`"choose": "targets"`, `"values"` with `"of"`, `"conditions"`, a list, or a number) and `do` in the program's own alphabet — `{"set": "target", "to": "value"}`, `{"wait": "s"}`, `{"until": "<condition>"}`, `{"repeat": "n"}` or `"always"`, `{"if": "<condition>"}`, `{"otherwise": true}`, `{"end": true}`, `{"say": "…"}`. Values and conditions are expressions over the names of the places.
- `runs` prove the kit: a table of values, lines (`"st"` is the statement's lasting name without `@`, `"v"` its places), `seconds`, and `expect` (`end` values, `goal` lines). The import dialog runs them.

### 13.7 A whole method: `lab`

A `lab` kit holds a method — its tasks, toolbox, kits, defaults and help — with **open places for the material** (`params`). A worksheet names it and fills them (`"use"`, `"params"`); the lab is named, never copied, so a better version reaches every worksheet that uses it. The whole example is part 15.

- `"params"`: `[{"name", "type", "default"}]`. `type`: a thing laid on the bench — `"text"`, `"scene"`, `"program"` (`{"label", "drawing"}`) — or `"targets"` (one target of 13.5), `"value"`, `"number"`, `"words"`, `"list"`.
- In the lab's words `{main.label}` puts in a value of the material (dotted paths).
- `"tasks"` (or `"phases"`) keep the lab's ids: progress is kept by them, so a new version of the lab loses nobody's work. Every task needs an `id`, and no two share one. `"lay": ["main"]` says what lies on the bench. Help is there in every task, and the learner may do every task again on an empty bench for a higher level (`guide-workspaces` 18.5) — you write nothing for it; `"alone": true` is still read, not built any more.
- Written out, a worksheet that uses a lab is the lab's tasks with the material put in, a bench with the objects of the params, the lab's kits and toolbox, the targets and `"basedOn": {"lab", "version"}`; the worksheet's own keys win.
- The import check refuses an unknown lab and a kit that is not a lab, and warns about a missing, an unknown or a wrongly sorted parameter; the import dialog writes every such worksheet out and tries its tools on its own objects, and the worksheet screen and the world map write it out the same way with the kits of the base (so the map places the laboratory by the towers of its written-out tasks).

### 13.8 The calculator

- `"calculator"` stands on a question, a task, a laboratory, a worksheet or in the base's `settings`: `true` (there; keys from further out, else `school`), `false` (not there), a key set's name (`"science"`, `"@lab/keys"`), or `{"keys": [ … ], "also": [ … ], "constants": [ … ]}`.
- **Written down, nearest wins**: question → task → laboratory → worksheet → base. Where nothing is written anywhere, a question that asks for a number — form `number`, or a gap whose answer is a number and not a choice — has one with the `school` keys; any other has none.
- **`"mode"`** (optional, on a question whose number is **worked out**) says how it is meant; the learner reads it as a quiet word beside the field: `"estimate"` ("Estimate"), `"mental"` ("In your head"), `"calculator"` ("With the calculator"). Where `"calculator"` is not written on the question itself, `"estimate"` and `"mental"` mean no calculator and `"calculator"` means one. The import check warns about another value (then no word is shown) and about a `"calculator"` that says the opposite of the mode. Without `"mode"` there is no word and nothing changes. A question that asks for a known amount (how old, which year, how many) has nothing to calculate: `"calculator": false` and no `"mode"`.
- **On the screen** the calculator has no field of its own: its keys write into the question's field. Every question starts with an empty calculator; in a laboratory the lines stay for all its tasks.
- **Key sets**: `basic` (`sq`, `sqrt`), `school` (`sq`, `pow`, `sqrt`, `pct`, `pi`, `sin`, `cos`, `tan`, `log`; degrees), `science` (all twenty: also `cbrt`, `root`, `e`, `asin`, `acos`, `atan`, `ln`, `exp`, `abs`, `fact`, `binom`). An original comes with `{"take": "school"}`; an own one is a kit of kind `calculator` (at most 12 constants, names up to 12 characters, `"angle": "deg"` or `"rad"`):

```json part
{"ref": "@lab/keys", "kind": "calculator", "name": {"en": "Per cent and roots", "de": "Prozent und Wurzeln", "pl": "Procenty i pierwiastki"},
 "keys": ["sq", "sqrt", "pct"], "constants": [{"name": "g", "value": 9.81, "unit": "m/s²"}], "angle": "deg"}
```

- The import check warns about keys no calculator has, a key set that is not there (the `school` keys are used) and keys a `solution` or `let` needs that the calculator in reach lacks (`sqrt(…)`, `^`, `pi` …), and advises once: "N questions ask for a number and do not say whether a calculator is allowed; they have one." Write `"calculator"` on every question that asks for a number, and `"mode"` with it where something is calculated.

### 13.9 Proving a kit

- **`"trials"`** in a kit run when it is brought in or changed: `{"name", "on": "text" | "scene" | "program" | "any" | {"<sort>": <object>}, "do": [{"tool", "at", "b", "choose", "new", "again"}], "undo": true, "expect": "<expression>", "kits": [ … ]}` — `bench-base` has `{"on": "any", "do": [{"tool": "markIn", "new": "who"}], "undo": true, "expect": "len(groups()) >= 1"}`. A scene kit's trial runs its scene: `{"on": {"drawing": …}, "seconds": 3, "expect": "<goal>"}`.
- **The import dialog** (in the browser, before anything is saved) runs the trials, **tries** every tool of a laboratory's toolbox and options on its objects (a place to work on, every choice, the steps, undo), **replays** every laboratory question of the base that names a kit the import changes, and replays the `samples` of 13.5. A sort of object without a maker is "not tried", with the reason — never passed.
- **The import check** (`check_import`, on the server) stays static and speaks on three levels: **error** — nothing is saved (a sixth category, a fourth level, a circle of `extend`, an unknown lab, a laboratory that changes how its world works); **warning** — saved, but tell the owner (an unknown tool or mark, a step no object performs, a missing parameter, a calculator key the set lacks); **advice** — said once per import (a question that asks for a number without `"calculator"`).

## 14. How to write good constraints

A constraint is fair when every right answer passes and every wrong one is told what is wrong.

- **By content, never by name.** Places in words; the groups, their names, colours and letters are the learner's.
- **The shortest stretch that says it**: "son carries the trays", not the whole verse. Keep `fit` 0.6 and `slack` 2 unless the exact words are the answer.
- **A `not` for the likely mistake**, longer than `slack`, with a `why` in the learner's words. `also` for what may stand in the group without counting.
- **`about`**, so that nothing is wrong before the learner has begun on it; **`close`** for the half-way state; **`never`** only for what is really wrong.
- **For every target one sample that is only nearly right**, and `solved` at the full score. A check of `checks-base` by name rather than the same line written again.

Three versions of the son of 13.5:

**Right.**

```json part
{"son": {"label": "The son", "places": [{"id": "carries", "text": "p", "loc": "2", "words": [2, 5]}], "not": [{"id": "cat", "text": "p", "loc": "2", "words": [7, 9], "why": "The cat only watches."}]}}
```

The place is the shortest stretch that says the deed, the margin is the default, and the likely mistake is a `not` of three words — more than the slack — so whoever marks the cat too is told why.

**Nearly right.**

```json part
{"son": {"label": "The son", "places": [{"id": "carries", "text": "p", "loc": "2", "words": [2, 5]}], "not": [{"id": "cat", "text": "p", "loc": "2", "words": [8, 9], "why": "The cat only watches."}]}}
```

Two words lie within the slack: "son carries the trays and the cat watches" never touches them and counts as right — the sample "the cat too" shows it ("expects son: close ≠ right").

**Wrong.**

```json part
{"id": "named", "when": "groupOf('son') == 'Son'", "label": "The group is called Son"}
```

It judges the name the learner chose, not what the group covers: "the boy" fails, and so does the author's own solution ("The solution does not reach the full score (5/6)").

## 15. One method, two texts

The method `@demo/deeds` is written once — two tasks, the check `every-place`, a small toolbox made from `bench-text` (Find and Group; nobody connects, compares or notes here) — with three open places: `main` (a text), `deeds` and `others` (one target each). Two worksheets fill them with two short texts. Nothing else is needed: copy it, change the texts and the places, and the import check and the import dialog say whether it holds.

```json course
{"format": "recreatio.cogita.course", "version": 1, "name": "One method, two texts",
 "kits": [
  {"take": "bench-text"},
  {"take": "checks-base"},
  {"ref": "@demo/deeds", "kind": "lab", "version": 1,
   "name": {"en": "What does the main person do?", "de": "Was tut die Hauptperson?", "pl": "Co robi główna postać?"},
   "toolbox": {"extend": "bench-text", "categories": [{"id": "connect", "remove": true}, {"id": "beside", "remove": true}, {"id": "note", "remove": true}]},
   "kits": ["bench-text"],
   "params": [{"name": "main", "type": "text"}, {"name": "deeds", "type": "targets"}, {"name": "others", "type": "targets"}],
   "tasks": [
    {"id": "deeds", "lay": ["main"], "check": {"use": "every-place", "params": {"of": "deeds"}},
     "text": {"en": "{main.label}: who is the main person? Make one group and mark every place where this person acts.",
              "de": "{main.label}: Wer ist die Hauptperson? Mach eine Gruppe und markiere jede Stelle, an der diese Person handelt.",
              "pl": "{main.label}: kto jest główną postacią? Utwórz jedną grupę i zaznacz każde miejsce, w którym ta postać działa."}},
    {"id": "others", "needs": ["deeds"], "lay": ["main"], "check": {"use": "every-place", "params": {"of": "others"}},
     "text": {"en": "{main.label}: who else does something? Make a second group and mark what they do.",
              "de": "{main.label}: Wer tut noch etwas? Mach eine zweite Gruppe und markiere, was diese anderen tun.",
              "pl": "{main.label}: kto jeszcze coś robi? Utwórz drugą grupę i zaznacz, co robią ci inni."}}]}],
 "worksheets": [
  {"ref": "@demo/ark/bakery", "name": "The bakery", "use": "@demo/deeds",
   "params": {
    "main": {"label": "The bakery", "drawing": {"size": [360, 360], "elements": [{"type": "world"}], "world": {"texts": [{"id": "p", "loc": "1-2", "label": "The bakery", "verses": [
     {"loc": "1", "text": "At five the baker lights the oven."},
     {"loc": "2", "text": "Then she carries the bread to the shop while the cat watches."}]}]}}},
    "deeds": {"label": "What the baker does", "places": [
     {"id": "oven", "text": "p", "loc": "1", "words": [4, 7]},
     {"id": "bread", "text": "p", "loc": "2", "words": [2, 8]}],
     "not": [{"id": "cat", "text": "p", "loc": "2", "words": [9, 12], "why": "The cat only watches."}]},
    "others": {"label": "What the cat does", "places": [{"id": "watch", "text": "p", "loc": "2", "words": [10, 12]}]}}},
  {"ref": "@demo/ark/harbour", "name": "The harbour", "use": "@demo/deeds",
   "params": {
    "main": {"label": "The harbour", "drawing": {"size": [360, 360], "elements": [{"type": "world"}], "world": {"texts": [{"id": "p", "loc": "1-2", "label": "The harbour", "verses": [
     {"loc": "1", "text": "At dawn the pilot steers the ship past the rocks."},
     {"loc": "2", "text": "Then he ties the rope while two boys count the boats."}]}]}}},
    "deeds": {"label": "What the pilot does", "places": [
     {"id": "ship", "text": "p", "loc": "1", "words": [4, 10]},
     {"id": "rope", "text": "p", "loc": "2", "words": [2, 5]}],
     "not": [{"id": "boys", "text": "p", "loc": "2", "words": [6, 11], "why": "The boys only count."}]},
    "others": {"label": "What the boys do", "places": [{"id": "count", "text": "p", "loc": "2", "words": [7, 11]}]}}}]
}
```

- Each worksheet is nine lines of material; a third text is a third worksheet.
- Written out, the bakery is the two tasks with "The bakery" put in, the text on the bench, the targets `deeds` (with its places and its `not`) and `others`, and `basedOn` with the lab and its version.
- Version 2 of the method (a third task, a better toolbox) reaches both worksheets at once; the task ids `deeds` and `others` stay, so nobody loses what was done.
- The places are chosen like part 14: the shortest stretch that says each deed, and the watcher as a `not` longer than the slack.
