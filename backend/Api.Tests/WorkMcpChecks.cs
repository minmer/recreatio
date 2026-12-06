using System.Text.Json;
using Api;

/// <summary>
/// 2026-11-15 — DAS WERK ÜBER MCP: aus einer Abschrift mit <c>works</c> (so wie <c>workBrief.ts</c> sie schreibt) liest
/// der Dienst Odprawa, Kontext eines Knotens und Befunde — nur gefiltert, nie neu gerechnet.
/// </summary>
internal static class WorkMcpChecks
{
    public static void Run(Action<bool, string> check)
    {
        /* 2026-12-06 — der Stand trägt die Fassung des Inhalts (`<stand>:f<n>`); verglichen wird nur der Stand. */
        check(AiAccess.IsMark("12.345.2026-12-06T17:31:00.0000000+00:00.2026-12-06T17:00:00.0000000+00:00:f2"), "AI mark: a stand with its format is a valid mark");
        check(AiAccess.MarkBase("3.77.x.y:f2") == "3.77.x.y" && AiAccess.MarkBase("3.77.x.y") == "3.77.x.y", "AI mark: the format suffix is stripped for the comparison (and an old mark stays as it is)");
        check(AiAccess.MarkFormat("3.77.x.y:f12") == 12 && AiAccess.MarkFormat("3.77.x.y") == 0 && AiAccess.MarkFormat(null) == 0, "AI mark: the format of a stored stand (0 = older than formats)");
        using var doc = JsonDocument.Parse("""
            { "v": 1, "library": "01a16af6-5a94-718f-b8b5-abdb3ab69300", "name": "Skryptorium", "entries": [],
              "works": [ {
                "v": 1, "project": "p-1", "key": "ksiazka", "title": "Rzeka", "projectType": "book", "description": "", "lang": "pl",
                "levels": [], "dimensions": [ { "key": "audience", "name": "Odbiorcy", "ordered": false, "values": [ { "key": "adults", "name": "Dorośli" }, { "key": "youth", "name": "Młodzież" } ] } ],
                "roles": [], "bases": [], "fromOutline": false, "review": { "nodes": 5, "accepted": 1, "revise": 1, "remove": 0, "unreviewed": 3, "openNotes": 2 },
                "rules": [ { "id": "r-all", "scope": "rulebook", "rule": "Piszemy w czasie przeszłym.", "why": "Opowieść.", "weight": "must" },
                           { "id": "r-youth", "scope": "project", "rule": "Krótkie zdania.", "why": "Młodzież.", "weight": "should", "dimension": "audience", "value": "youth" } ],
                "templates": [],
                "nodes": [
                  { "id": "n1", "order": 1, "depth": 0, "title": "Dzieciństwo", "review": "accepted", "synopsis": "Anna nad rzeką.", "role": "new", "words": 0, "marks": [ { "entity": "e-anna", "role": "intro", "where": "node" }, { "entity": "e-term", "role": "intro", "where": "node" } ] },
                  { "id": "n2", "order": 2, "depth": 0, "title": "Przymierze", "split": "audience", "role": "new", "words": 0, "review": "revise",
                    "thread": [ { "id": "a1", "by": "author", "text": "Za mało o Noem.", "at": "2026-11-16T10:00:00Z", "para": 2, "done": false },
                                { "id": "b1", "by": "ai", "text": "Dopiszę akapit o Noem.", "at": "2026-11-16T11:00:00Z", "reply": "a1", "done": false } ], "marks": [ { "entity": "e-term", "role": "def", "where": "node" } ] },
                  { "id": "n2a", "parent": "n2", "order": 1, "depth": 1, "title": "Dla dorosłych", "variant": "adults", "words": 0, "marks": [] },
                  { "id": "n2y", "parent": "n2", "order": 2, "depth": 1, "title": "Dla młodzieży", "variant": "youth", "synopsis": "Prościej.", "words": 0, "marks": [ { "entity": "e-term", "role": "use", "where": "node" } ] },
                  { "id": "n3", "order": 3, "depth": 0, "title": "Dorosłość", "words": 0, "marks": [] }
                ],
                "knowledge": [ { "id": "e-anna", "label": "Anna", "kind": "Osoba", "phases": [ { "id": "ph-child", "label": "Anna — dziecko", "until": "n1", "description": "Mała, ciekawska." } ] },
                               { "id": "e-term", "label": "przymierze", "kind": "Termin" } ],
                "paths": [ {
                  "key": "youth", "name": "Młodzież", "choose": { "audience": "youth" },
                  "order": [ "n1", "n2", "n2y", "n3" ], "numbers": [ "1", "2", "2.1", "3" ],
                  "firstIntro": { "e-anna": "n1", "e-term": "n1" },
                  "findings": [ { "id": "f1", "code": "lengthOff", "weight": "should", "path": "youth", "node": "n2y", "message": "za krótko", "why": "rytm", "fix": "rozwiń" },
                                { "id": "f2", "code": "noPurpose", "weight": "info", "path": "youth", "node": "n3", "message": "bez celu", "why": "-", "fix": "-" } ],
                  "rulesEverywhere": [ "r-all", "r-youth" ],
                  "context": { "n1": { "phases": [ "ph-child" ], "deliver": [ "e-anna", "e-term" ] } }
                } ]
              } ] }
            """);
        var snap = AiAccess.ReadSnapshot(Guid.Parse("01a16af6-5a94-718f-b8b5-abdb3ab69300"), "writing", doc.RootElement)!;
        var work = AiMcpTools.FindWork([snap], "Rzeka");
        check(AiMcpTools.FindWork([snap], null).Brief["project"]?.GetValue<string>() == "p-1" && AiMcpTools.FindWork([snap], "ksiazka") is not null,
            "work MCP: a work is found by title, key or alone");

        var ctx = AiMcpTools.ContextOf(work, "2.1", "youth", null);
        check(ctx.NodeId == "n2y" && ctx.OnPath && ctx.Position == 2 && ctx.Number == "2.1"
            && ctx.Chain.Count == 1 && ctx.Chain[0]?["id"]?.GetValue<string>() == "n2"
            && ctx.Previous?["id"]?.GetValue<string>() == "n2" && ctx.Next?["id"]?.GetValue<string>() == "n3",
            "work MCP: a node by its number on the path, with its chain and the nodes before and after");
        check(ctx.Introduced.Count == 2 && ctx.Introduced.Any(i => i?["label"]?.GetValue<string>() == "przymierze" && i?["defined"]?.GetValue<bool>() == true),
            "work MCP: what is introduced before the node (and whether it is defined)");
        check(ctx.Cells.Count == 1 && ctx.Cells[0]?["id"]?.GetValue<string>() == "n2a" && ctx.Cells[0]?["value"]?.GetValue<string>() == "adults",
            "work MCP: the neighbouring cell for the other audience");
        check(ctx.Rules.Count == 2 && ctx.Rules.Any(r => r?["why"]?.GetValue<string>() == "Młodzież.") && ctx.Findings.Count == 1,
            "work MCP: rules in scope with their reasons, findings at the node");

        var first = AiMcpTools.ContextOf(work, "n1", null, null);
        check(first.Introduced.Count == 0 && first.Deliver.Count == 2 && first.Phases.Count == 1 && first.Phases[0]?["description"]?.GetValue<string>() == "Mała, ciekawska.",
            "work MCP: at the first node nothing is introduced yet; it must deliver two; the phase valid here is expanded");

        var off = AiMcpTools.ContextOf(work, "n2a", "youth", null);
        check(!off.OnPath && off.Position is null && off.Note.Contains("does not lie on path"), "work MCP: a version for others is shown without a place on the path");

        var checks = AiMcpTools.ChecksOf(work, null, null);
        var atNode = AiMcpTools.ChecksOf(work, "youth", "Dorosłość");
        check(checks.Paths.Count == 1 && checks.Paths[0].Should == 1 && checks.Paths[0].Info == 1
            && atNode.Paths[0].Findings.Count == 1 && atNode.Paths[0].Findings[0]?["id"]?.GetValue<string>() == "f2",
            "work MCP: the findings exactly as stored, counted and filtered by node");
        /* 2026-11-16 — die Durchsicht des Autors: Urteile und Notizen in Lesereihenfolge, gefiltert. */
        var review = AiMcpTools.ReviewOf(work, null, "youth");
        check(review.Nodes.Select(n => n.Id).SequenceEqual(["n1", "n2", "n2y", "n3", "n2a"]) && review.Nodes[1].Review == "revise" && review.Nodes[1].OpenNotes == 2
            && review.Nodes[1].Notes.Count == 2 && review.Summary["revise"]?.GetValue<int>() == 1,
            "work MCP: the review in reading order (other versions after), with verdicts and the conversation");
        check(AiMcpTools.ReviewOf(work, "notes", null).Nodes.Select(n => n.Id).SequenceEqual(["n2"]) && AiMcpTools.ReviewOf(work, "none", null).Total == 3,
            "work MCP: the review filtered by open notes and by not reviewed");
        check(ctx.Chain[0]?["review"]?.GetValue<string>() == "revise" && AiMcpTools.ContextOf(work, "n2", "youth", null).Node["thread"] is System.Text.Json.Nodes.JsonArray { Count: 2 },
            "work MCP: the context shows the verdict of the chapter above and the node's notes");
        check(AiMcp.Instructions.Contains("get_work_review"), "work MCP: the instructions name the review");

        /* 2026-12-06 — eine Ebene in Seiten, mit dem Gespeicherten in der Gestalt des Imports. */
        var stored = new Dictionary<string, (string, string?, JsonElement)>
        {
            ["p-1"] = ("project", "ksiazka", JsonDocument.Parse("""{ "title": "Rzeka" }""").RootElement.Clone()),
            ["n2"] = ("node", "przymierze", JsonDocument.Parse("""{ "title": "Przymierze", "project": "p-1", "split": "audience" }""").RootElement.Clone()),
            ["n2a"] = ("node", null, JsonDocument.Parse("""{ "title": "Dla dorosłych", "parent": "n2" }""").RootElement.Clone()),
            ["n2y"] = ("node", null, JsonDocument.Parse("""{ "title": "Dla młodzieży", "parent": "n2" }""").RootElement.Clone())
        };
        (string, string?, JsonElement)? Stored(string id) => stored.TryGetValue(id, out var e) ? e : null;
        var top = AiMcpTools.LevelOf(work, null, 1, "youth", 0, 2, false, Stored);
        check(top.Node is null && top.ChildrenTotal == 3 && top.Children.Count == 2 && top.NextOffset == 2
            && top.RoundTrip["entries"]!.AsArray()[0]!["kind"]!.GetValue<string>() == "project",
            "work MCP level: the whole and its top level, paged, the project in the round trip");
        var level = AiMcpTools.LevelOf(work, "2", 1, "youth", 0, 60, false, Stored);
        var entries = level.RoundTrip["entries"]!.AsArray();
        check(level.Node?["id"]?.GetValue<string>() == "n2" && level.Children.Count == 2 && level.Children[0]?["thread"] is null
            && entries.Count == 3 && entries[0]!["id"]!.GetValue<string>() == "n2" && entries[0]!["data"]!["split"]!.GetValue<string>() == "audience"
            && level.IntroducedBefore.Count == 2 && level.Rules.Count == 2,
            "work MCP level: a node with its children, the stored data as an import document, introduced before, rules");
        check(AiMcp.Instructions.Contains("get_work_level"), "work MCP: the instructions name the level tool");
        check(AiMcp.Instructions.Contains("get_work_context") && AiMcp.Instructions.Contains("guide-work"), "work MCP: the instructions name the work tools and the guide");
        RunProgressAndSources(check);
    }

    /// <summary>
    /// 2026-12-06 (C49) — wo das Werk steht (get_work_progress) und die Quellen eines Knotens (get_work_sources): ein Buch mit
    /// vier Teilen — Teil I angenommen, Teil II in Besprechung mit einem Kapitel „nicht zufrieden" (again), III–IV nicht begonnen;
    /// im Kapitel II.1 ein Abschnitt aus der Bibel (mit vollem Text), einer aus einem Dokument der Kirche (Werk ausserhalb des
    /// Zugangs), ein Urteil „nicht gestützt" und ein Vorschlag der KI.
    /// </summary>
    private static void RunProgressAndSources(Action<bool, string> check)
    {
        using var doc = JsonDocument.Parse("""
            { "v": 1, "library": "01a16af6-5a94-718f-b8b5-abdb3ab69301", "name": "Skryptorium", "entries": [],
              "works": [ {
                "v": 1, "project": "p-2", "key": "ksiega", "title": "Księga czterech części", "projectType": "book", "description": "", "lang": "pl",
                "levels": [ { "depth": 0, "name": "Część", "latex": "part" }, { "depth": 1, "name": "Rozdział", "latex": "chapter" } ], "dimensions": [],
                "roles": [], "bases": [], "fromOutline": false, "review": { "nodes": 6, "accepted": 1, "revise": 1, "remove": 0, "unreviewed": 4, "openNotes": 1 },
                "whole": { "stage": "accepted" }, "stages": [], "workingLevel": 0, "rules": [], "templates": [], "knowledge": [],
                "sources": [ { "source": "@bp", "locator": "", "note": "Pismo Święte" } ],
                "passageKinds": [ { "key": "zrodlo", "name": "Ze źródła", "color": "blue", "source": "required", "part": "optional", "entry": "optional", "sourcePlace": true, "sourceFullText": true },
                                  { "key": "wlasne", "name": "Własna interpretacja", "color": "green", "source": "none", "part": "optional", "entry": "optional" } ],
                "defaultKind": "wlasne",
                "progress": {
                  "whole": { "state": "accepted", "stage": "accepted", "active": true, "lastAt": "2026-12-05T10:00:00Z", "balance": { "done": 2, "working": 2, "open": 2, "total": 6 } },
                  "counts": { "notStarted": 2, "proposed": 0, "discussion": 1, "again": 1, "accepted": 2, "changed": 0, "written": 0, "read": 0, "remove": 0 },
                  "levels": [ { "depth": 0, "name": "Część", "balance": { "done": 1, "working": 1, "open": 2, "total": 4 } } ],
                  "recent": [ { "node": "c21", "at": "2026-12-05T10:00:00Z", "what": "node" }, { "node": "c22", "at": "2026-12-01T09:00:00Z", "what": "text" } ]
                },
                "guide": { "stand": { "wholeStage": "accepted", "depth": 0, "levelName": "Część", "accepted": 1, "total": 4, "written": 0, "units": 6 },
                           "next": { "action": "reviseAgain", "tab": "poziomy", "node": "c21", "number": "2.1", "title": "Przymierze" }, "also": [] },
                "passages": { "total": { "claims": 2, "withSource": 2, "confirmed": 0, "unsupported": 1, "contradicts": 0, "check": 0, "open": 1, "stale": 0, "proposals": 1, "detached": 0 }, "levels": [] },
                "sourceIndex": { "@bp": { "id": "w-bible", "kind": "work", "title": "Biblia Tysiąclecia", "work": "w-bible" },
                                 "@dv": { "id": "w-dv", "kind": "work", "title": "Dei Verbum", "work": "w-dv" },
                                 "@nikt": { "unresolved": true } },
                "nodes": [
                  { "id": "p1", "order": 1, "depth": 0, "title": "Część I", "stage": "accepted", "state": "accepted", "words": 0, "balance": { "done": 1, "working": 0, "open": 0, "total": 1 } },
                  { "id": "p2", "order": 2, "depth": 0, "title": "Część II", "stage": "discussion", "state": "discussion", "active": true, "words": 0, "review": "revise",
                    "thread": [ { "id": "t1", "by": "author", "text": "Za mało o Noem.", "at": "2026-12-04T10:00:00Z", "done": false } ],
                    "balance": { "done": 0, "working": 2, "open": 0, "total": 3 } },
                  { "id": "c21", "parent": "p2", "order": 1, "depth": 1, "title": "Przymierze", "stage": "again", "state": "again", "active": true, "lastAt": "2026-12-05T10:00:00Z", "words": 420, "prose": true,
                    "sources": [ { "source": "@dv", "locator": "n. 2", "note": "" } ],
                    "passages": [
                      { "id": "ps1", "kind": "zrodlo", "at": "Bóg zawarł przymierze z Noem", "refs": [ { "to": "source", "target": "@bp", "place": "Rdz 9,9" } ], "verdict": "unsupported", "anchoring": "ok", "check": "unsupported", "para": 1 },
                      { "id": "ps2", "kind": "zrodlo", "at": "Objawienie jest dialogiem", "refs": [ { "to": "source", "target": "@dv", "place": "n. 2" } ], "proposal": "confirmed", "proposalNote": "DV 2 mówi o rozmowie.", "anchoring": "ok", "check": "open", "para": 2 },
                      { "id": "ps3", "kind": "zrodlo", "plan": true, "says": "Coś z zaginionej księgi.", "refs": [ { "to": "source", "target": "@nikt" }, { "to": "part", "target": "c22" } ], "anchoring": "plan", "check": "open" } ] },
                  { "id": "c22", "parent": "p2", "order": 2, "depth": 1, "title": "Arka", "stage": "proposed", "state": "proposed", "lastAt": "2026-12-01T09:00:00Z", "words": 0 },
                  { "id": "p3", "order": 3, "depth": 0, "title": "Część III", "state": "notStarted", "words": 0 },
                  { "id": "p4", "order": 4, "depth": 0, "title": "Część IV", "state": "notStarted", "words": 0 }
                ],
                "paths": [ { "key": "main", "name": "Główna", "choose": {}, "order": [ "p1", "p2", "c21", "c22", "p3", "p4" ], "numbers": [ "1", "2", "2.1", "2.2", "3", "4" ],
                             "firstIntro": {}, "findings": [ { "id": "f1", "code": "claimUnsupported", "weight": "must", "path": "main", "node": "c21", "message": "nie gestytzone", "why": "-", "fix": "-" } ],
                             "rulesEverywhere": [], "context": {} } ]
              } ] }
            """);
        var snap = AiAccess.ReadSnapshot(Guid.Parse("01a16af6-5a94-718f-b8b5-abdb3ab69301"), "writing", doc.RootElement)!;
        var work = AiMcpTools.FindWork([snap], "ksiega");

        var progress = AiMcpTools.ProgressOf(work, null, null, 0, 100);
        check(progress.Nodes.Count == 6 && progress.Nodes[2]?["id"]?.GetValue<string>() == "c21" && progress.Nodes[2]?["number"]?.GetValue<string>() == "2.1"
            && progress.Nodes[2]?["state"]?.GetValue<string>() == "again" && progress.Nodes[2]?["passages"]?.GetValue<int>() == 3,
            "work progress: every node in reading order with number, state and passages");
        check(progress.Recent.Count == 2 && progress.Recent[0]?["title"]?.GetValue<string>() == "Przymierze" && progress.Recent[0]?["number"]?.GetValue<string>() == "2.1",
            "work progress: the most recent work first, with number and title");
        check(progress.Guide?["next"]?["action"]?.GetValue<string>() == "reviseAgain" && progress.Counts["again"]?.GetValue<int>() == 1
            && progress.Whole["balance"]?["open"]?.GetValue<int>() == 2,
            "work progress: the guide's next step, counts per state and the balance of the whole");
        check(progress.Open["again"]?.GetValue<int>() == 1 && progress.Open["discussion"]?.GetValue<int>() == 1 && progress.Open["openNotes"]?.GetValue<int>() == 1
            && progress.Open["findingsMust"]?.GetValue<int>() == 1 && progress.Open["passages"]?["unsupported"]?.GetValue<int>() == 1
            && progress.Open["units"]!.AsArray().Count == 2,
            "work progress: what is open — units in discussion and again, open notes, must-findings, unsupported passages");
        var openOnly = AiMcpTools.ProgressOf(work, null, "open", 0, 100);
        var active = AiMcpTools.ProgressOf(work, null, "active", 0, 100);
        var paged = AiMcpTools.ProgressOf(work, "main", "", 4, 1);
        check(openOnly.NodesTotal == 2 && openOnly.Nodes.All(n => n?["state"]?.GetValue<string>() == "notStarted") && active.NodesTotal == 2
            && paged.Nodes.Count == 1 && paged.Nodes[0]?["id"]?.GetValue<string>() == "p3" && paged.NextOffset == 5,
            "work progress: filtered by group and activity, paged");

        /* Die Quellen: die Bibel mit vollem Text, Dei Verbum ausserhalb des Zugangs, eine unbekannte. */
        System.Text.Json.Nodes.JsonObject? Resolve(string id, string? workId) => id == "w-bible"
            ? new System.Text.Json.Nodes.JsonObject { ["id"] = "w-bible", ["kind"] = "work", ["title"] = "Biblia Tysiąclecia", ["workId"] = "w-bible", ["hasFullText"] = true, ["textId"] = "t-bible" }
            : null;
        var sources = AiMcpTools.SourcesOf(work, "2.1", null, Resolve);
        var p1 = sources.Passages[0]!["refs"]![0]!["source"]!;
        check(sources.NodeId == "c21" && sources.Passages.Count == 3 && p1["hasFullText"]!.GetValue<bool>() && p1["locator"]!.GetValue<string>() == "Rdz 9,9"
            && p1["read"]!.GetValue<string>().Contains("read_text") && p1["read"]!.GetValue<string>().Contains("Rdz 9,9"),
            "work sources: a passage's Bible reference resolved to the work, the place and a read_text call");
        var p2 = sources.Passages[1]!["refs"]![0]!["source"]!;
        var p3 = sources.Passages[2]!["refs"]!;
        check(p2["unresolved"]!.GetValue<bool>() && p2["why"]!.GetValue<string>().Contains("not shared")
            && p3[0]!["source"]!["why"]!.GetValue<string>().Contains("Not found") && p3[1]!["title"]!.GetValue<string>() == "Arka" && p3[1]!["number"]!.GetValue<string>() == "2.2",
            "work sources: a source outside the access and an unknown one say why; a part reference gets its number and title");
        check(sources.Passages[0]!["kindRules"]!["sourceFullText"]!.GetValue<bool>() && sources.Passages[1]!["proposal"]!.GetValue<string>() == "confirmed"
            && sources.Counts["unsupported"]!.GetValue<int>() == 1 && sources.Counts["proposals"]!.GetValue<int>() == 1 && sources.Counts["withFullText"]!.GetValue<int>() == 2
            && sources.NodeSources.Count == 1 && sources.WholeSources.Count == 1 && sources.Note.Contains("proposal") && sources.Note.Contains("Never send verdict"),
            "work sources: the kind's requirements, the author's verdict and the AI proposal, the node's and the whole's sources, only proposals asked for");
        var whole = AiMcpTools.SourcesOf(work, null, null, Resolve);
        check(whole.NodeId is null && whole.Passages.Count == 0 && whole.WholeSources[0]!["resolved"]!["hasFullText"]!.GetValue<bool>(),
            "work sources: without a node, the sources of the whole");

        /* Die Odprawa trägt die Abschnitte nur als Zahl; Ebene und Kontext tragen sie ganz. */
        var briefing = AiMcpTools.BriefingOf(new AiAccess.Opened { Id = Guid.NewGuid(), Expires = DateTimeOffset.MaxValue, Base = "", Area = "", Parts = { snap } }, "ksiega", null);
        var bNodes = briefing.Work["nodes"]!.AsArray();
        check(briefing.Work["sourceIndex"] is null && bNodes[2]!["passages"] is null && bNodes[2]!["passageCount"]!.GetValue<int>() == 3
            && briefing.Work["guide"] is not null && briefing.Work["passageKinds"]!.AsArray().Count == 2,
            "work briefing: passages only counted per node, the guide and the passage kinds of the work");
        var ctx = AiMcpTools.ContextOf(work, "2.1", null, null);
        var level = AiMcpTools.LevelOf(work, "2", 1, null, 0, 60, false, _ => null);
        check(ctx.Node["passages"]!.AsArray().Count == 3 && ctx.Node["state"]!.GetValue<string>() == "again" && ctx.Note.Contains("get_work_sources")
            && level.Children[0]!["passages"]!.AsArray().Count == 3 && level.Children[0]!["state"]!.GetValue<string>() == "again" && level.Note.Contains("proposal"),
            "work context and level: passages and state at the node");
        check(AiMcp.Instructions.Contains("get_work_progress") && AiMcp.Instructions.Contains("get_work_sources") && AiMcp.Instructions.Contains("proposal"),
            "work MCP: the instructions say progress first, sources per node and verdicts only proposed");
        /* Ein Dokument für beide Teile: check_import prüft den Abschnitt "knowledge" gegen die Baza, die er nennt. */
        check(AiMcpTools.KnowledgeSectionBase("scriptorium", """{ "format": "recreatio/scriptorium", "knowledge": { "base": "dzielo" }, "entries": [] }""") == "dzielo"
            && AiMcpTools.KnowledgeSectionBase("scriptorium", """{ "knowledge": { "entities": [] } }""") == ""
            && AiMcpTools.KnowledgeSectionBase("scriptorium", JsonSerializer.Serialize("""{ "knowledge": { "base": "x" } }""")) == "x"
            && AiMcpTools.KnowledgeSectionBase("scriptorium", """{ "entries": [ { "kind": "project", "data": { "knowledge": [] } } ] }""") is null
            && AiMcpTools.KnowledgeSectionBase("page", """{ "knowledge": {} }""") is null && AiMcpTools.KnowledgeSectionBase("scriptorium", "{ broken") is null,
            "import check: a scriptorium document with a knowledge section names its knowledge base");
    }
}
