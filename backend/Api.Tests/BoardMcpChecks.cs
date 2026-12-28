using System.Text.Json;
using System.Text.Json.Nodes;
using Api;
using ModelContextProtocol;

/// <summary>2026-12-27 — <c>get_boards</c>, <c>get_cues</c>: the map of a base with where each thought was said, and the exact times. Everything made up.</summary>
internal static class BoardMcpChecks
{
    public static void Run(Action<bool, string> check)
    {
        static AiAccess.Snapshot Part(string part, string name, string rest)
        {
            var id = Guid.NewGuid();
            using var doc = JsonDocument.Parse($$"""{ "v": 2, "library": "{{id}}", "part": "{{part}}", "name": "{{name}}", "madeAt": "2026-12-27T10:00:00Z", "entries": [], {{rest}} }""");
            return AiAccess.ReadSnapshot(id, part, doc.RootElement.Clone())!;
        }
        var map = Part("knowledge", "Mapa", """
        "setup": { "course": { "boards": [
              { "ref": "@b/a", "id": "B1", "name": "Pierwsza", "form": "poles", "about": ["@z/x"], "items": [
                  { "id": "l", "place": "left", "card": "@m/one" }, { "id": "r", "place": "right", "board": "@b/c", "inside": { "form": "row", "items": [{ "id": "k", "of": "deep" }] } }] },
              { "ref": "@b/c", "id": "B2", "name": "Druga", "form": "row", "items": [{ "id": "deep", "place": "item", "card": "@m/two" }] },
              { "ref": "@t/own", "id": "B3", "template": "own", "layout": "row" } ] },
            "boards": { "issues": [{ "id": "Z1", "ref": "@z/x", "name": "Po co?" }, { "id": "Z2", "ref": "@z/y", "name": "Kiedy?" }],
                        "cards": [{ "id": "C1", "ref": "@m/one", "name": "jedno" }, { "id": "C2", "ref": "@m/two", "name": "żółw", "gap": true }],
                        "boards": [{ "id": "B1", "ref": "@b/a" }, { "id": "B2", "ref": "@b/c", "state": "waits" }, { "id": "B3", "ref": "@t/own" }] } }
        """);
        var said = Part("writing", "Teksty", """
        "sermons": { "sermons": [], "structures": [], "spoken": [
            { "delivery": "d1", "sermon": "s1", "title": "Zmyślone", "date": "2031-02-03", "cues": true, "passages": [
                { "id": "p1", "from": 1.5, "to": 4.25, "on": [["b1", "l"]], "issues": [["z1", "core"]] },
                { "id": "p2", "from": 5, "to": 9, "on": [["b1", "r/k"]], "state": "waits" }] }] }
        """);
        static JsonObject Row(AiMcpTools.BoardsResult r, string reference) => r.Rows.OfType<JsonObject>().First(x => x["ref"]!.GetValue<string>() == reference);
        static string? Passages(JsonObject row) => row["said"] is JsonArray a ? string.Join(",", a.Select(x => x!["passage"]!.GetValue<string>())) : null;

        var all = AiMcpTools.BoardsOf([map, said], null, null, null, null, 0);
        check(all.Collection == "Mapa" && all.Total == 6 && all.NextOffset is null && all.Templates.Count == 1 && all.Counts["boards"]!.GetValue<int>() == 2, "get_boards: issues, cards and boards in one answer, own templates apart");
        check(Passages(Row(all, "@m/one")) == "p1" && Passages(Row(all, "@m/two")) == "p2" && Passages(Row(all, "@b/c")) == "p2" && Passages(Row(all, "@b/a")) == "p1,p2" && Passages(Row(all, "@z/x")) == "p1" && Passages(Row(all, "@z/y")) is null, "get_boards: where each card, board and issue was said, also through a board within a board");
        check(((JsonArray)Row(all, "@m/one")["said"]!)[0]!["from"]!.GetValue<double>() == 1.5 && all.Sermons["d1"]!["title"]!.GetValue<string>() == "Zmyślone" && Row(all, "@z/x")["said"]![0]!["role"]!.GetValue<string>() == "core", "get_boards: exact seconds, the sermon named once");
        check(Row(all, "@b/c")["state"]!.GetValue<string>() == "waits" && Row(all, "@m/two")["gap"]!.GetValue<bool>(), "get_boards: says what waits and what is missing");
        check(AiMcpTools.BoardsOf([map, said], "mapa", "cards", "zolw", null, 0).Total == 1, "get_boards: filtered by kind and words");
        check(AiMcpTools.BoardsOf([map, said], null, null, null, "@z/x", 0) is { Total: 3 } one && Row(one, "@m/one") is not null, "get_boards: one issue with its boards and cards");
        check(AiMcpTools.BoardsOf([map], null, null, null, null, 0).Note.Contains("unknown", StringComparison.Ordinal), "get_boards: without a Scriptorium it says that the places are unknown");
        check(Fails(() => AiMcpTools.BoardsOf([said], null, null, null, null, 0), "not_found") && Fails(() => AiMcpTools.BoardsOf([map], null, null, null, "@z/none", 0), "not_found"), "get_boards: says when there is nothing");

        var cues = "0 1500\tdzień dobry\t0 700\n1500 2000\tpo co prosić\n4000 1000\tkoniec";
        check(AiMcpTools.CuesOf("d1", null, cues, 0, null) is { Total: 3, NextFrom: null, Lines.Count: 3 }, "get_cues: every cue");
        check(AiMcpTools.CuesOf("d1", null, cues, 1.6, 4) is { Lines.Count: 1 } part && part.Lines[0].EndsWith("prosić", StringComparison.Ordinal), "get_cues: between two times");
        var many = AiMcpTools.CuesOf("d1", null, string.Join('\n', Enumerable.Range(0, 5000).Select(i => $"{i * 1000} 900\t{new string('a', 30)}")), 0, null);
        check(many.NextFrom is int next && AiMcpTools.CuesOf("d1", null, string.Join('\n', Enumerable.Range(0, 5000).Select(i => $"{i * 1000} 900\t{new string('a', 30)}")), next, null).Lines[0].StartsWith($"{next * 1000} ", StringComparison.Ordinal), "get_cues: a long recording goes on where it stopped");
        check(Fails(() => AiMcpTools.CuesOf("d1", null, null, 0, null), "not_found"), "get_cues: says when a delivery has none");
        check(AiMcpTools.SpeaksOfBoards("scriptorium", """{ "texts": [{ "boards": [] }] }""") && AiMcpTools.SpeaksOfBoards("scriptorium", "\"{ \\\"passages\\\": []\"") && !AiMcpTools.SpeaksOfBoards("scriptorium", """{ "texts": [] }""") && AiMcpTools.SpeaksOfBoards("collection-set", "{}") && !AiMcpTools.SpeaksOfBoards("page", """{ "boards": 1 }"""), "check_import: a sermon that names boards is checked against the base");
        check(AiMcp.Instructions.Contains("get_boards", StringComparison.Ordinal) && ImportFormats.Find("guide-sermon") is not null && ImportFormats.Find("guide-boards") is not null, "get_boards: the instructions and both guides lead to it");
    }

    private static bool Fails(Action action, string code)
    {
        try { action(); return false; } catch (McpException e) { return e.Message.StartsWith(code + ":", StringComparison.Ordinal); }
    }
}
