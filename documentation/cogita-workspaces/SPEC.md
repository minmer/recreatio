# Cogita: problem-solving workspaces (owner's spec, 2026-12-13, verbatim)

Generalize Cogita's existing worksheet mechanism into a domain-independent problem-solving workspace.

The distinction between the three learning layers is fundamental:

- Knowledge worlds organize knowledge and conceptual prerequisites.
- Episodes organize events and narrative progression.
- Workspaces organize problems, actions, evidence and results.

A workspace must support chemistry laboratories, physics engineering missions, historical investigations, literary analysis, mathematics and other disciplines without subject-specific application logic.

Implement a generic model consisting of:

- **Brief:** role, objective, context, constraints and success criteria.
- **Resources:** documents, source passages, datasets, measurements, images, diagrams and reference materials, either initially available or unlocked during the work.
- **Methods:** explanations of investigative methods, tools and links to existing knowledge towers and library sources.
- **Tasks:** independently accessible activities, organized through explicit prerequisites and required findings. Each task may contain an ordered sequence of explanatory slides, questions, feedback and conclusions.
- **Findings:** persistent, verified outputs of completed tasks, including numerical values, facts, observations, classifications, evidence and conclusions.
- **Deliverable:** the final problem solution, report, reconstruction, interpretation or design.
- **Assessment:** automatic grading using existing Cogita question infrastructure, with separate tracking of independent success and assistance.

The central mechanism is a directed acyclic dependency graph: tasks consume resources and previous findings and produce new findings. Independent tasks may be completed in any order. Locked tasks remain visible with clear explanations of their prerequisites.

Provide a persistent, mobile-first workspace where learners can freely revisit the brief, tasks, resources, methods and notebook without losing progress. Keep submitted answers distinct from verified findings used downstream, preventing cascading errors.

Reuse existing worksheet, flow, question, scope, owner, knowledge-group and library infrastructure. Extend JSON import/export, validation, authoring UI and MCP documentation. Preserve compatibility with existing worksheets and printable representations.

Keep the implementation domain-neutral. Physics calculations, chemical measurements, historical evidence and literary arguments are different content types within the same problem-solving architecture.

Inspect the existing implementation before choosing the concrete schema. Validate the design with examples from physics, chemistry, history and literature.

---
Standing context (coordinator): documents live in `documentation/cogita-workspaces/` (never `docs/`); finish with
`SUMMARY.md` here. Examples are small validation fixtures, not full courses (owner rule). JSON first, files optional.
