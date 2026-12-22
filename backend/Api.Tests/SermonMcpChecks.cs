using System.Text.Json;
using System.Text.Json.Nodes;
using Api;
using ModelContextProtocol;

/// <summary>2026-12-20 — <c>get_sermons</c>: die Kazania der Abschrift, verbunden mit dem, was im öffentlichen Skryptorium liegt.</summary>
internal static class SermonMcpChecks
{
    public static void Run(Action<bool, string> check)
    {
        static AiAccess.Snapshot Part(string name, string sermons)
        {
            var id = Guid.NewGuid();
            using var doc = JsonDocument.Parse($$"""{ "v": 2, "library": "{{id}}", "part": "writing", "name": "{{name}}", "madeAt": "2026-12-20T10:00:00Z", "entries": [], "sermons": {{sermons}} }""");
            return AiAccess.ReadSnapshot(id, "writing", JsonDocument.Parse(doc.RootElement.GetRawText()).RootElement)!;
        }
        var mine = Part("Moje", """
        { "sermons": [
            { "id": "s1", "title": "Pięć chlebów", "date": "2026-08-02", "kinds": ["sunday"], "litDayName": "XVIII Niedziela zwykła", "readings": "J 6,24-35", "missing": ["unchecked"], "updatedAt": "2026-12-03T10:00:00Z" },
            { "id": "s2", "title": "Dzień drugi", "kinds": ["retreat"], "audience": ["youth"], "in": [{ "project": "r", "structure": "Ty mnie znasz", "node": "n2", "position": "Dzień 2/4" }], "updatedAt": "2026-12-01T10:00:00Z" } ],
          "structures": [ { "id": "r", "key": "rekolekcje", "title": "Ty mnie znasz", "shared": [{ "id": "r", "at": "project", "intro": "Raz" }], "places": [{ "node": "n1", "free": true }, { "node": "n2", "sermon": "s2" }] } ],
          "vocabulary": { "kinds": [], "audience": [], "topics": [{ "word": "zaufanie", "count": 2 }] }, "published": [] }
        """);
        var open = Part("Publiczne", """{ "sermons": [], "structures": [], "vocabulary": {}, "published": [{ "of": "text", "source": "s1", "title": "Pięć chlebów", "at": "2026-12-02T10:00:00Z" }, { "of": "text", "source": "s2", "title": "x", "at": "2026-12-02T10:00:00Z" }] }""");
        static JsonObject Row(AiMcpTools.SermonsResult r, int i) => (JsonObject)r.Sermons[i]!;

        var all = AiMcpTools.SermonsOf([mine, open], null, null, null, null, 0, 50);
        check(all.Collection == "Moje" && all.Total == 2 && all.PublicationsKnown, "get_sermons: the Scriptorium that holds sermons is found by itself; the public edition is not a second one");
        check(Row(all, 0)["public"]!.GetValue<bool>() && Row(all, 0)["editedSincePublished"]!.GetValue<bool>() && Row(all, 1)["editedSincePublished"] is null, "get_sermons: says what is public and what was edited since");
        check(all.Structures[0]!["placesFree"]!.GetValue<int>() == 1 && ((JsonArray)all.Structures[0]!["places"]!).Count == 1 && all.Structures[0]!["shared"]![0]!["intro"]!.GetValue<string>() == "Raz", "get_sermons: the overview gives shared parts and the free places");
        var one = AiMcpTools.SermonsOf([mine, open], null, "rekolekcje", null, null, 0, 50);
        check(one.Total == 1 && ((JsonArray)one.Structures[0]!["places"]!).Count == 2, "get_sermons: one structure with all its places and only its sermons");
        check(AiMcpTools.SermonsOf([mine], "Moje", null, "j 6 niedziela", null, 0, 50) is { Total: 1, PublicationsKnown: false } found && Row(found, 0)["public"] is null && found.Note.Contains("unknown"), "get_sermons: words match reading and day; without the public Scriptorium it does not guess");
        check(AiMcpTools.SermonsOf([mine], null, null, null, "unchecked", 0, 50).Total == 1, "get_sermons: filtered by what is missing");
        check(AiMcpTools.SermonsOf([mine], null, null, null, null, 0, 1).NextOffset == 1 && AiMcpTools.SermonsOf([mine], null, null, null, null, 1, 1).NextOffset is null, "get_sermons: pages end");
        check(Fails(() => AiMcpTools.SermonsOf([open], null, null, null, null, 0, 1), "not_found") && Fails(() => AiMcpTools.SermonsOf([mine], null, "brak", null, null, 0, 1), "not_found"), "get_sermons: says when there is nothing");
        check(AiMcp.Instructions.Contains("get_sermons") && string.Join("\n", ImportFormats.Find("scriptorium")!.Parts).Contains("get_sermons"), "get_sermons: the instructions and the import format lead to it");
        /* 2026-12-23 — the old snapshot (without the archive) keeps every row as it was. */
        check(all.Sermons.OfType<JsonObject>().All(s => s["placeDerived"] is null && s["origin"] is null), "get_sermons: a snapshot without the archive gives the rows as before");
        /* 2026-12-23 — the whole archive: get_writings, get_block_usage (WritingMcpChecks.cs). */
        WritingMcpChecks.Run(check);
    }

    private static bool Fails(Action action, string code)
    {
        try { action(); return false; } catch (McpException e) { return e.Message.StartsWith(code + ":", StringComparison.Ordinal); }
    }
}
