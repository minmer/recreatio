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
