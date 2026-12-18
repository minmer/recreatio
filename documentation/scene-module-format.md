# Scene module — format (2026-12-18)

A scene is the `world` of an interactive drawing with a few more keys. There is no second engine: elements are the world's
things, connections are things of a `link` kind. Everything is optional and read tolerantly
(`frontend/src/app/pages/motion/scene/model.ts`); old drawings read exactly as before.

| Where | Key | Meaning |
| --- | --- | --- |
| kind | `ports` | `[{ "name", "x", "y", "sort", "max" }]` docking points relative to the element; none → the element is one port of sort `port` (default `node`) |
| kind | `box` | `[w, h]` of the default card (an element without `shapes` is drawn as a card with its `text`) |
| kind | `net` | `{ "type": "source"\|"resistor"\|"lamp"\|"switch"\|"ammeter"\|"voltmeter"\|"wire"\|"currentSource", "value": expr, "r": expr, "a": port, "b": port }` — the element as a branch of the network kernel |
| kind | `link` | `{ "sort": "wire"\|"pipe"\|"bond"\|"arrow"\|"plus"\|"minus"\|"relation", "pairs": [["pole","pole"]] }` — the kind is a connection |
| kind | `can` | plus `"connect": true` (dock / draw by hand), `"drag": true` (move; in ring/grid/layers: reorder) |
| thing | `a`, `b` | ends of a connection: `"id.port"` or `"id"` |
| thing | `text`, `data` | the element's words; words/dates for the rule kernel (`{ "date": "0030-03-25" }`) |
| thing | `x`, `y` | an author pin (the layout goes around it) |
| world | `space` | `{ "kind": "free"\|"ring"\|"grid"\|"strip"\|"levels"\|"layers"\|"tree"\|"radial"\|"flow", "box": [x,y,w,h], … }` — rest goes to `scene/layout.ts` |
| world | `kernel` | `{ "type": "network", "units": {…}, "labels": {…} }` or `{ "type": "rules", "transitions": […], "transforms": […], "states": { "name": { "label", "tone" } } }` |
| world | `look` | `flow`, `color` (`scheme`, `legend`), `width` (`from`, `to`), `number` (`unit`, `digits`) — each `{ "value": expr, "min", "max", "on": "links"\|"elements"\|"all"\|[kinds] }` |
| world | `callouts` | `[{ "id", "to", "at": [x,y], "text", "blank": true, "show": expr }]` — leader lines; blank = a slot for a card |
| world | `cards` | `[{ "id", "text" }]` cards the learner puts on blank callouts |
| world | `history` | `[{ "value": expr, "label", "unit" }]` small graphs under the drawing |
| world | `steps` | `[{ "show": [ids], "hide": [ids], "highlight": [ids], "focus": id\|[ids], "zoom", "say", "compare": { "a": { "label", "set": {…} }, "b": {…} } }]` |
| world | `allow.connect` | `false`: no new connections in this puzzle |
| drawing | `at` | the step to start at (a show step: `{ "graphic": "@x", "set": { "at": 2 } }`) |

The kernel writes `through`, `across` (drop a→b), `reading` (meters), `level`, `power` and `state` (`short`, `open`,
`floating`, or the rule kernel's state) into every thing, and the scene's overall `state` into the drawing — readable in
expressions, rules, goals and the look. Steps follow the presentation's position (`step`, fluid camera) or get ◀ ▶ under
the drawing. Network states show as line style/colour plus one word at the top; rule-kernel states as pills.

## Example (a lamp circuit, page module "animation" or a slide graphic)

```json
{
  "size": [360, 260], "elements": [{ "type": "world" }],
  "vars": [{ "name": "U", "value": 6, "min": 0, "max": 12, "step": 0.5, "unit": "V" }],
  "controls": [{ "type": "slider", "var": "U" }],
  "world": {
    "kinds": [
      { "name": "bateria", "label": "Battery", "box": [80, 30], "can": { "connect": true },
        "ports": [{ "name": "minus", "x": -40, "y": 0, "sort": "pole" }, { "name": "plus", "x": 40, "y": 0, "sort": "pole" }],
        "net": { "type": "source", "value": "U", "a": "minus", "b": "plus" } },
      { "name": "lampa", "label": "Lamp", "box": [80, 30], "can": { "connect": true },
        "props": [{ "name": "R", "value": 4 }],
        "ports": [{ "name": "a", "x": -40, "y": 0, "sort": "pole" }, { "name": "b", "x": 40, "y": 0, "sort": "pole" }],
        "net": { "type": "lamp", "value": "R" } },
      { "name": "przewod", "label": "Wire", "link": { "sort": "wire", "pairs": [["pole", "pole"]] }, "can": { "connect": true, "remove": true } }
    ],
    "things": [
      { "id": "bat", "kind": "bateria", "x": 90, "y": 60 },
      { "id": "lamp", "kind": "lampa", "x": 270, "y": 200 },
      { "id": "w1", "kind": "przewod", "a": "bat.plus", "b": "lamp.a" }
    ],
    "kernel": { "type": "network", "units": { "through": "A", "across": "V" } },
    "look": { "flow": { "value": "through" }, "number": { "value": "abs(through)", "unit": "A", "on": ["lampa"] } },
    "callouts": [{ "id": "c1", "to": "lamp", "blank": true }],
    "cards": [{ "id": "k1", "text": "Lamp" }],
    "steps": [{ "say": "Close the circuit." }, { "focus": "lamp", "zoom": 2, "highlight": ["lamp"], "say": "Current flows." }]
  },
  "rules": [{ "when": "lamp.through > 0.1", "goal": true, "say": "It lights." }]
}
```

The learner draws the missing wire `lamp.b → bat.minus` (drag between the two points, or tap both); the kernel
recomputes and the goal is reached. Grading for question tasks reads `scene/task.ts` (`sceneState`, `diffShots`).

## Tasks (question form `interactive`, 2026-12-18)

A task on a scene is graded by the STATE of the scene — never by pixels — so every correct solution counts. It is one
optional key of the question, `sceneTask` (additive; without it the question is graded as before). The question's group
is the group of the evidence as for every question. Code: `frontend/src/app/cogita/sceneTask.ts`; the explanation:
`sceneExplain.ts` + `SceneExplainView.tsx`. Fixtures with all of this: `frontend/scripts/fixtures/scenes/*.json`;
check: `scripts/app-scene-tasks-check.mjs`.

The answer carries `given.scene = { tapped, cards }` next to `vars` and `world` (built wires with ends, element order);
grading replays `world` through the world's rules, then reads `scene/task.ts` (`sceneState`).

| `kind` | The learner | Keys | Right when |
| --- | --- | --- | --- |
| `point` | taps a part | `"answer": "nukleoid"` (or a list: any of them) | the tapped id is in `answer` |
| `error` | taps the wrong part | `"answer": "w3"` (or a list) | same grader, same keys |
| `label` | puts name cards on blank callouts | `"cards": { "c_sciana": "k_sciana", "c_x": ["k_a", "k_b"] }` callout id → card id (or any of several) | every listed callout has an accepted card (share = right/all) |
| `order` | puts elements in order (drag in ring, layers, grid) | `"order": [ids]`, `"orders": [[ids]]` more accepted orders, `"cyclic": true` (a ring: any rotation), `"of": [ids]` (only these count) | the elements named by `of` stand in an accepted order |
| `connect` | draws or removes connections | `"goal": expr` over kernel values (any correct circuit passes), and/or `"edges": [{ "a", "b", "sort", "sign", "kind" }]` | the goal holds after the kernel ran, and/or the connections the learner ADDED equal `edges` (wires have no direction; `sort`, `sign` only when given) |

Every kind accepts `"solved": { "connect": [{ "kind", "a", "b" }], "remove": [ids] }` (how the author's solution is built, for
the explanation and the check; `connect` with `edges` that have a `kind` needs none) and `"explain": "@name"` (a named
scene of `graphics` for the explanation; it must hold the same element ids as the question's scene).

Examples (full questions in the fixtures):

```json
{ "form": "interactive", "group": "komorka-wskaz", "prompt": "Stuknij nukleoid.", "drawing": { "…": "scene with part things" },
  "sceneTask": { "kind": "point", "answer": "nukleoid" } }

{ "sceneTask": { "kind": "error", "answer": ["w3", "w4"] } }

{ "sceneTask": { "kind": "label", "cards": { "c_nukleoid": "k_nukleoid", "c_wicz": "k_wicz" } } }

{ "sceneTask": { "kind": "order", "order": ["rubp", "pga", "bpg", "g3p", "ru5p"], "cyclic": true } }

{ "sceneTask": { "kind": "connect",
    "goal": "abs(abs(a1.reading) - abs(r2.through)) < 0.0001 && abs(r2.through) > 0.05",
    "solved": { "remove": ["w4"], "connect": [{ "kind": "przewod", "a": "r2.b", "b": "a1.a" }, { "kind": "przewod", "a": "a1.b", "b": "bat.minus" }] } } }

{ "sceneTask": { "kind": "connect", "edges": [{ "a": "a", "b": "b", "sort": "plus", "kind": "plus" }, { "a": "b", "b": "c", "sort": "minus", "kind": "minus" }] } }
```

For an `order` task the scrambled start is the order of the things in the scene; give the elements `can: { "drag": true }`
and `data: { "role": "station" }` in a ring. For `connect` goals write `abs(…)` where an ammeter may be turned round.

### The scene in the explanation

After the answer the same scene shows the solution state (the kernel runs, the dots flow). Where the learner built,
connected, ordered or labelled something, their version and the correct one stand side by side (stacked under 480 px),
with what differs highlighted: `point`/`error` the tapped and the right part, `label` the parts with a wrong card,
`order` the elements out of place, `connect` `diffShots(mine, solution)`. A correct answer that differs from the author's
(another correct circuit) is shown beside the author's; the same one shows once.

### A question points to a named scene

`"drawing": "@name"` (or `{ "graphic": "@name", "add", "change", "hide", "set" }`, as on a slide) in a question of any form uses the
base graphic `name` (`graphics`) — one scene for a slide, a question and the explanation. Resolved when the card is built
(`GenWorld.graphic`, `CogitaLibrary.namedGraphic`), graded with the resolved drawing, and in the import check first among the
imported document's own graphics, then the library's; an unknown name is warned ("Nie ma grafiki o nazwie …") and gives no card.
A self-contained drawing (object or JSON text) is never touched. Limits: the card carries the resolved drawing, so editing the
graphic later changes the card's fingerprint; questions built outside the library (FlowPlayer's `questionCard(e,'flow')`) and the
picture check of non-interactive forms (`questionDrawingCheck`) do not resolve names yet.
