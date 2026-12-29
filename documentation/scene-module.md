# The scene module — one module for every schema

The owner's concept, 2026-12-18 (Part C of the spec "the new map becomes the only map, the world model and the scene module"). The JSON format as built: [scene-module-format.md](scene-module-format.md); report: [world-model-and-scenes-report.md](archive/world-model-and-scenes-report.md).

**Changed by the owner on 2026-12-20:** no built-in kernels (C4.2, C4.3, C7) — one engine, every behaviour and every computation unit in kits written as JSON, time as part of the engine. As built: [scene-module-format.md](scene-module-format.md) „Engine and kits”.

## C1. Goal
One scene module must be able to show every schema that school and university textbooks use, in every subject, and run it in three places: on a page or slide; in a question; in the explanation after the answer.
The app knows no subjects. It knows elements with properties and ports, connections, a space, a computing kernel and a fixed visual language. The world's author (also an AI agent) describes the elements as data. Nothing is hard-coded per subject.
**Extend the existing engine; do not build a second one.** The animation / "drawing" JSON already has a lot: shapes, frames with axes and symbols; `vars`, `let`, `sim` (Runge-Kutta with events), `controls`, `rules` with goals, `predict` and `task`; the buildable `world` with kinds, props, `let`, state, shapes, drag, tap, `can`, `allow` and `keep`; named base graphics (`graphics`) with add, change and hide across slides.
It already runs in: `show` steps; `interactive` questions with a goal; as a picture above any question; as `optionDrawings`; in the page module "animation". Text graphics (`chart`, `plot`, `diagram`, `tree`, `timeline`, `map`) work in every markup. The labs (`physics`, `particles`, `lab2d`) are page-only.

## C2. Six layers
| Layer | Contains | Status |
|---|---|---|
| 1 Elements | shapes, symbols, texts, images; properties; **ports** (docking points) | kinds exist; ports are new |
| 2 Connections | wire, pipe, bond, arrow "daraus folgt" (it follows), arrow + or −; the rule for what may connect to what | **new** (today a thing only hangs on one parent) |
| 3 Space | what a position means: free, real position, map, axis, ring, grid, layers, tree | free, frame with axes, tree exist; the rest is new |
| 4 Kernel (optional) | formulas, motion, **network**, **rules**; reads elements and connections, writes values back | formulas, motion and tree sums exist; network and rules are new |
| 5 Presentation | the visual language that turns values into something visible | mostly new as fixed means |
| 6 Sequence | steps: what is visible, what is highlighted, where the camera goes and how close | `step` and base graphics exist; camera flight is new |
**On top of the six layers sits the task:** what the learner may touch, and which state counts as correct.
Three levels of authoring: the **kit** (kinds of elements and connections, with their rules); the **scene** (which elements stand where, what is fixed and what is free, its steps); the **task** (the goal as a condition over the state).
The task is graded through the kernel, never through pixels. So every correct solution counts, not only the author's.

## C3. The 17 forms and 3 compositions
These come from about 1000 figures in textbooks in the library: Biochemia, Biologia molekularna, Genetyka, Mikrobiologia and Ekologia (PWN); Atkins "Reakcje"; Hewitt "Fizyka wokół nas"; plus a geology lab and studies of history textbooks. Form 17 came from teaching. Every form is a preset: a fixed choice of space, kernel and presentation that the author fills with the elements of the subject.

**A. Picture: the position in the image is the real position**
| # | Form | Examples | Space | Computes |
|---|---|---|---|---|
| 1 | Labelled structure | bacterial cell, light microscope, antibody, eye; castle, volcano | picture or drawing, parts with leader lines | nothing; parts are highlighted |
| 2 | Section and profile | rock layers with a fault, soil profile, mountain with rain shadow, cross-section of a cilium | layers top-down | order of layers; flow through the section |
| 3 | Map | wind belts, distribution of an allele, campaign, trade route | geographic | routes, areas, values as colour |
| 4 | Construction | forces and their sum, rays at a lens, Earth and Sun at the solstice | coordinates with scale | motion, forces, geometry |
| 5 | Particle picture | water and ice, salt solid and dissolved, precipitation of AgCl, gas in a flask | particles in space | rules between particles, motion |
| 6 | Structural formula and mechanism | nucleotides, amino acids, deamination of cytosine, steps of an organic reaction | atoms and bonds | bond rules, moving electron pairs |

**B. Connection: position is free, the lines carry the meaning**
| # | Form | Examples | Space | Computes |
|---|---|---|---|---|
| 7 | Procedure | PCR, cloning with plasmids, Southern blot; algorithm; chain of events in history | steps in one direction, branches | state after each step |
| 8 | Cycle | Calvin cycle, glyoxylate cycle, carbon and nitrogen cycle, rock cycle, cell cycle | stations on a ring, inputs and outputs outside | amounts going round |
| 9 | Transformation network | Entner–Doudoroff pathway, fermentations, food web, organic synthesis route | levels from start to end products | amounts and balance (ATP, NADH) |
| 10 | Influence diagram | osmotic pressure of blood, feedback inhibition, lac operon, thermostat, causes of a war | quantities with + and − arrows | signs, simple dynamics |
| 11 | Flow network | electric circuit, water pipes, heat, blood circulation, computer network, electron transport chain | nodes and lines | currents with strength and direction |
| 12 | Tree | tree of life, Linnaean system, pedigree with inheritance, dynasty, administration | levels from the root | sums over branches, inheritance probabilities |
| 17 | Concept network and derivation | mind map, concept map; the date of Christmas derived from the date of Jesus' death in West and East | free or radial nodes, named arrows ("daraus folgt", "ist Teil von") | usually nothing; where needed a check, e.g. a date plus nine months |

**C. Axis: the position is a quantity**
| # | Form | Examples | Space | Computes |
|---|---|---|---|---|
| 13 | Strip with sections | geological time scale (eon, era, period), timeline, exons and introns, circular plasmid map, borehole log | one axis (time, strand, depth), straight or as a ring, nested sections | lengths and positions of sections |
| 14 | Measured curve and measured picture | tolerance curve, Michaelis–Menten, energy profile of a reaction, growth curve, electrophoresis gel, UV spectrum | two axes, named regions | curve from formula or data; reading values off |
| 15 | Level scheme | energy levels, Z-scheme of photosynthesis, electron shells, food pyramid, pyramid of estates | one vertical quantity, steps, jumps as arrows | gaps between levels |
| 16 | Grid | Punnett square, periodic table, codon table, comparison table | rows and columns | cells from a rule, e.g. a cross |

**Compositions (they work on every form):**
- **Picture sequence:** the same scene in steps, or two scenes side by side (mutations a–d; lac operon without and with inducer; Gram-positive and Gram-negative wall; lock-and-key and induced fit).
- **Zoom and camera flight:** everything lies on one surface. The camera flies from node to node and goes into details, like Prezi (chromosome → 30 nm fibre → nucleosome; organ → tissue → cell; the Christmas derivation step by step).
- **Overlay:** layers over the same base, switchable one by one (temperature inside a plant, flow over a mountain profile, data over a map).

## C4. New parts to build
1. **Ports and connections.** Every kind may declare ports: position, sort, and how many connections each port takes. A connection is its own element between two ports. It has a sort (wire, pipe, bond, arrow, signed arrow, named relation) and properties (resistance, length, label). Allowed pairs are declared per kit. For concept maps, an element without ports acts as one port. The learner may drag connections where the scene allows it.
2. **Network kernel.** Solves the whole network at once (Kirchhoff / nodal analysis) and gives every line a **signed** current: strength and direction. Start linear: sources, resistors, switches, meters (an ammeter in series, a voltmeter in parallel, each with a realistic internal resistance). Must handle a bridge circuit: with balanced arms the middle current is exactly zero, and changing one value flips its sign. The same kernel computes water (pressure and flow), heat (temperature and heat flow) and data paths. Only the kit's units and words differ. Robust against floating nodes and short circuits: report them as states, never crash.
3. **Rule kernel (minimal in this run).** States and transitions with conditions. Transformations "from A and B comes C, if …", which may create, remove or change elements. Date arithmetic (a date plus N months) for derivations. Reactions with particles, inheritance over generations and probabilities are later.
4. **Spaces and layouts.** New spaces: ring, grid, strip (straight and circular, with nested sections), level axis, layers, tree and radial. The app computes the layout of connection forms automatically. The author may pin any element, and the app then only smooths around it. Layout is stable: small edits move only nearby things.
5. **Visual language (fixed means; the scene only maps values to them):** moving dots on connections: speed = strength, direction = sign, still at zero; colour by value with a legend; thickness by value; a number at an element; an **inspector** on tap: the values of one element, of one moving dot (an electron's energy from the potential at its place) or of one packet (sender, target, travel time); a small history graph; callouts with leader lines; highlight and dim; states shown as colour plus a word, never colour alone. Everything works in light and dark themes, at about 330 px drawing width, with text of at least 11 px on a phone. With reduced motion the dots stand still and show arrows.
6. **Sequence and camera.** Scene steps say what is visible, highlighted and focused. The camera flies between named elements and zooms into a part (Prezi-like) on a page, in a presentation scene and in a show step. A comparison step shows two states side by side. The steps are the same thing as today's `step`; extend it, do not duplicate it.
7. **Permissions.** Per element and property: fixed, adjustable, draggable, connectable, removable. Label cards that the learner can drag onto leader lines.
8. **One named scene, three places.** A named base graphic (`graphics`) is a scene that a slide, a question and the explanation can all point to. **New:** a scene in the explanation after the answer. It shows the solution state. If the learner built or connected something, it shows their version and the correct one side by side, with the differences highlighted.

## C5. Tasks on a schema
| Task | The learner | Graded by | Fits |
|---|---|---|---|
| Point | taps a part ("Wo wird ATP gebildet?") | id of the part | structure, section, map, cycle |
| Label | drags name cards onto leader lines | every card on the right part | structure, section, cycle, strip |
| Order | puts layers, steps or stations in order (e.g. rocks from youngest to oldest) | order of ids | section, procedure, cycle, strip, levels |
| Connect | draws lines or arrows, sets signs | a computed goal ("the ammeter measures the current through R2") or the set of edges | flow network, transformation network, influence diagram, tree, concept network |
| Set | moves a slider to a goal | goal rule via the kernel | exists |
| Build | assembles from the kit | goal rule | flow network, tree; particles and formulas later |
| Predict | estimates first, then runs | comparison with the computed result | exists |
| Read off | reads a value from a curve, gel or strip | number with tolerance | exists for charts; add it for strips and levels |
| Choose a picture | chooses between small scenes | chosen option | exists (`optionDrawings`) |
| Find the error | taps the wrong part: a wrong arrow, a swapped layer | id of the error | every form |
Every task binds to a question group, so its result is evidence in the sense of Part B.

## C6. Kits are data, written by the world
Ship these example kits and scenes as documented JSON in the guides (Polish texts), each checked with `check_drawing`:
1. **Circuit kit:** battery, resistor, lamp, switch, coil (as a resistor for now), ammeter, voltmeter, wire. Two scenes and one task: a free sandbox; a bridge with two batteries and a middle branch, where a slider moves the middle current through zero and reverses it; the task "Wstaw amperomierz tak, aby mierzył prąd płynący przez R2".
2. **Cycle:** the Calvin cycle with inputs (CO₂, ATP, NADPH) and outputs, and a task "order the stations".
3. **Section:** rock layers with a fault and a dyke, and the task "order the events from youngest to oldest".
4. **Labelled structure:** a bacterial cell with leader lines, with "point" and "label" tasks.
5. **Concept network:** the Christmas derivation in Polish. Steps: date of death (West 25 March, East 6 April) → conception on the same day → plus nine months → 25 December and 6 January → later feasts (Epiphany). Camera flight from node to node. The rule kernel checks "plus nine months".

## C7. Scope for this run
**Must:** ports and connections; the network kernel; the minimal rule kernel; the spaces ring, strip and grid, plus auto-layout for connection forms; moving dots, colour by value, the inspector and callouts; steps with camera flight and comparison; scenes in the explanation; the tasks point, label, order, connect and find the error; the five example kits; the docs: `page` format "animation", `knowledge-base`, `guide-visuals` with a new section for the scene module and one section per form; `check_drawing` and `check_import` extended for ports, connections, network results (floating node, short circuit), layouts and text overlap at every step and camera position.
**Later, do not build:** particle scenes inside questions, structural-formula mechanisms, inheritance over generations, the whole presentation as one canvas.
