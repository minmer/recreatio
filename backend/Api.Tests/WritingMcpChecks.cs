using System.Text.Json;
using System.Text.Json.Nodes;
using Api;
using ModelContextProtocol;

/// <summary>
/// 2026-12-23 — <c>get_writings</c> and <c>get_block_usage</c>: the whole archive of a Scriptorium as the browser writes it into the
/// snapshot (<c>scriptorium/sermons/sermonBrief.ts</c>; the same shape as <c>frontend/scripts/app-ai-snapshot-check.mjs</c> §5 makes),
/// and <c>get_sermons</c> with the archive's facts per sermon. Pure: no service, no database.
/// </summary>
internal static class WritingMcpChecks
{
    public static void Run(Action<bool, string> check)
    {
        static AiAccess.Snapshot Part(string name, string sermons)
        {
            var id = Guid.NewGuid();
            using var doc = JsonDocument.Parse($$"""{ "v": 2, "library": "{{id}}", "part": "writing", "name": "{{name}}", "madeAt": "2026-12-23T10:00:00Z", "entries": [], "sermons": {{sermons}} }""");
            return AiAccess.ReadSnapshot(id, "writing", JsonDocument.Parse(doc.RootElement.GetRawText()).RootElement)!;
        }
        var archive = Part("Archiwum", """
        { "sermons": [
            { "id": "k26", "title": "Pozłacani", "date": "2026-06-07", "kinds": ["sunday"], "place": "Zielonki", "updatedAt": "2026-12-01T10:00:00Z" },
            { "id": "k20", "title": "Dawniej", "date": "2020-03-01", "kinds": ["sunday"] } ],
          "structures": [], "vocabulary": { "kinds": [], "audience": [], "topics": [] }, "published": [],
          "writings": [
            { "id": "d1", "key": "dzien-1", "title": "Dzień 1", "kinds": ["booklet"], "textType": "Rozważanie dnia", "fiction": "story", "fictionNote": "Opowiadanie literackie", "lang": "pl",
              "in": [{ "project": "p1", "structure": "Książeczka", "node": "n1", "nodeTitle": "Dzień 1", "position": "Dzień 1/24" }], "strands": ["slowa-mszy", "teresa"],
              "picture": { "level": "project", "of": "p1", "package": "roraty-2024.jpg" }, "companions": [{ "role": "card", "label": "Karta", "text": "q1", "at": "node" }], "counts": { "bodyWords": 8, "improveOpen": 1 } },
            { "id": "r19", "key": "rekopis-2019", "title": "Rękopis", "date": "2019-05-12", "kinds": ["sunday"], "sermon": true, "lang": "pl", "place": "Kraków-Mistrzowice", "placeDerived": true, "station": { "id": "s1", "name": "Kraków-Mistrzowice, św. Maksymiliana" } },
            { "id": "q1", "key": "cudzy", "title": "Żywot", "origin": "quoted", "source": "Żywot św. X", "lang": "de" },
            { "id": "k26", "key": "k-2026", "title": "Pozłacani", "date": "2026-06-07", "kinds": ["sunday"], "sermon": true, "place": "Zielonki", "lang": "pl", "includes": ["b1"] },
            { "id": "k20", "key": "k-2020", "title": "Dawniej", "date": "2020-03-01", "kinds": ["sunday"], "sermon": true, "place": "Kraków-Mistrzowice", "placeDerived": true, "station": { "id": "s1", "name": "Kraków-Mistrzowice, św. Maksymiliana" }, "includes": ["b1"] } ],
          "projects": [{ "id": "p1", "key": "ksiazeczka", "title": "Książeczka Roraty 2024", "type": "book", "strands": [{ "key": "teresa", "name": "Opowieść" }], "picture": { "package": "roraty-2024.jpg" }, "texts": 1 }],
          "stations": [{ "id": "s1", "place": "Kraków-Mistrzowice", "from": "2018-08-01", "to": "2021-06-30", "role": "vicar", "writings": 2 }, { "id": "s2", "place": "Gość", "from": "2021-06-01", "to": "2021-08-01" }],
          "stationOverlaps": [["s1", "s2"]],
          "blocks": [
            { "id": "b1", "key": "mango", "title": "Historia o mango", "topics": ["cierpliwość"], "points": [{ "id": "t1", "text": "Drzewo" }, { "id": "t2", "text": "Czekanie" }, { "id": "t3", "text": "Owoc" }], "usedIn": 2, "deliveries": 2,
              "uses": [
                { "text": "k26", "title": "Pozłacani", "date": "2026-06-07", "point": "z5", "skip": ["t3"], "place": "Zielonki",
                  "deliveries": [{ "id": "dl1", "date": "2026-06-07", "points": [{ "point": "t1", "state": "said", "from": 240, "to": 490, "n": 2 }, { "point": "t2", "state": "skipped" }, { "point": "t3", "state": "left" }] }] },
                { "text": "k20", "title": "Dawniej", "date": "2020-03-01", "point": "p1", "place": "Kraków-Mistrzowice", "placeDerived": true,
                  "deliveries": [{ "id": "dl2", "date": "2020-03-01", "points": [{ "point": "t1", "state": "short", "from": 60, "n": 1 }] }] } ],
              "repeats": [{ "text": "k26", "earlier": "k20", "delivery": "dl2", "date": "2020-03-01", "place": "Kraków-Mistrzowice", "why": "audience", "points": ["t1"] }], "lastUsed": "2026-06-07" },
            { "id": "b2", "key": "kielich", "title": "Pozłacany kielich", "points": [{ "id": "t1", "text": "Kielich" }], "usedIn": 0, "uses": [], "repeats": [] } ] }
        """);
        var open = Part("Publiczne", """{ "sermons": [], "structures": [], "vocabulary": {}, "published": [{ "of": "text", "source": "d1", "title": "Dzień 1", "at": "2026-12-20T10:00:00Z" }] }""");
        static JsonObject Row(AiMcpTools.WritingsResult r, int i) => (JsonObject)r.Writings[i]!;
        static string? Id(JsonNode? n) => n?["id"]?.GetValue<string>();

        /* get_writings */
        var all = AiMcpTools.WritingsOf([archive, open], null, null, null, null, null, null, null, 0, 50);
        check(all.Collection == "Archiwum" && all.Total == 5 && all.PublicationsKnown, "get_writings: the Scriptorium with writings is found by itself; the public edition is not a second one");
        check(Id(all.Writings[0]) == "k26" && Id(all.Writings[^1]) == "q1", "get_writings: the newest first, undated last");
        check(all.Writings.OfType<JsonObject>().Single(w => Id(w) == "d1")["public"]!.GetValue<bool>() && Row(all, 0)["public"]!.GetValue<bool>() == false, "get_writings: says what is public");
        check(all.Stations.Count == 2 && all.StationOverlaps.Count == 1 && all.Projects.Count == 1 && all.Kinds.OfType<JsonObject>().First()["word"]!.GetValue<string>() == "sunday", "get_writings: stations with overlaps, projects, kinds in use (most used first)");
        check(AiMcpTools.WritingsOf([archive], null, "booklet", null, null, null, null, null, 0, 50).Total == 1
            && AiMcpTools.WritingsOf([archive], null, "Rozważanie dnia", null, null, null, null, null, 0, 50).Total == 1
            && AiMcpTools.WritingsOf([archive], null, "sermon", null, null, null, null, null, 0, 50).Total == 3, "get_writings: by kind word, by text type name, or sermons");
        check(AiMcpTools.WritingsOf([archive], null, null, "ksiazeczka", "teresa", null, null, null, 0, 50) is { Total: 1, Projects.Count: 1 } byStrand && Id(byStrand.Writings[0]) == "d1"
            && AiMcpTools.WritingsOf([archive], null, null, "Roraty 2024", null, null, null, null, 0, 50).Total == 1, "get_writings: by project (key or title) and strand");
        check(AiMcpTools.WritingsOf([archive], null, null, null, null, "de", null, null, 0, 50).Total == 1
            && AiMcpTools.WritingsOf([archive], null, null, null, null, null, "quoted", null, 0, 50).Total == 1
            && AiMcpTools.WritingsOf([archive], null, null, null, null, null, "own", null, 0, 50).Total == 4, "get_writings: by lang and origin (own is the default)");
        var derived = AiMcpTools.WritingsOf([archive], null, null, null, null, null, null, "mistrzowice 2019", 0, 50);
        check(derived.Total == 1 && Row(derived, 0)["placeDerived"]!.GetValue<bool>() && Row(derived, 0)["station"]!["id"]!.GetValue<string>() == "s1", "get_writings: words find the derived station; it is marked as derived");
        check(AiMcpTools.WritingsOf([archive], null, null, null, null, null, null, null, 0, 2).NextOffset == 2 && AiMcpTools.WritingsOf([archive], null, null, null, null, null, null, null, 4, 2).NextOffset is null, "get_writings: pages end");
        check(Fails(() => AiMcpTools.WritingsOf([open], null, null, null, null, null, null, null, 0, 1), "not_found")
            && Fails(() => AiMcpTools.WritingsOf([archive], null, null, "brak", null, null, null, null, 0, 1), "not_found"), "get_writings: says when there is nothing");
        check(all.Note.Contains("placeDerived") && all.Note.Contains("quoted") && all.Note.Contains("get_block_usage"), "get_writings: the note explains derived places, quoted texts and leads to the blocks");

        /* An old snapshot (before 2026-12-23): the sermons stand in, and the note says so. */
        var old = Part("Stare", """{ "sermons": [{ "id": "s1", "title": "Pięć chlebów", "date": "2026-08-02", "kinds": ["sunday"] }], "structures": [], "vocabulary": {}, "published": [] }""");
        var fromOld = AiMcpTools.WritingsOf([old], null, null, null, null, null, null, null, 0, 50);
        check(fromOld.Total == 1 && Row(fromOld, 0)["sermon"]!.GetValue<bool>() && fromOld.Note.Contains("before the whole archive"), "get_writings: an old snapshot still answers with its sermons and asks for a rebuild");

        /* get_block_usage */
        var list = AiMcpTools.BlockUsageOf([archive], null, null, null, 0, 50);
        check(list.Total == 2 && list.Block is null && Id(list.Blocks[0]) == "b1" && list.Blocks[0]!["points"]!.GetValue<int>() == 3 && list.Blocks[0]!["usedIn"]!.GetValue<int>() == 2, "get_block_usage: all blocks, the most used first, with counts");
        check(AiMcpTools.BlockUsageOf([archive], null, null, "kielich", 0, 50).Total == 1, "get_block_usage: words find a block");
        check(list.Blocks[0]!["repeats"]!.GetValue<int>() == 1 && AiMcpTools.BlockUsageOf([archive], null, "mango", null, 0, 50).Block!["repeats"]![0]!["why"]!.GetValue<string>() == "audience", "get_block_usage: the list counts repeat warnings, the block gives them with their reason");
        var mango = AiMcpTools.BlockUsageOf([archive], null, "@mango", null, 0, 50);
        var uses = (JsonArray)mango.Block!["uses"]!;
        check(mango.Total == 2 && uses[0]!["text"]!.GetValue<string>() == "k20" && uses[1]!["skip"]![0]!.GetValue<string>() == "t3", "get_block_usage: a block by @key, its uses the oldest first with what they skip");
        var cells = (JsonArray)uses[1]!["deliveries"]![0]!["points"]!;
        check(cells[0]!["from"]!.GetValue<int>() == 240 && cells[1]!["state"]!.GetValue<string>() == "skipped" && cells[2]!["state"]!.GetValue<string>() == "left", "get_block_usage: per delivery each point said with its stretch, skipped, or left out by the plan");
        check(AiMcpTools.BlockUsageOf([archive], null, "b1", null, 0, 50).Total == 2 && AiMcpTools.BlockUsageOf([archive], null, "historia o", null, 0, 50).Total == 2, "get_block_usage: also by id and by part of the title");
        check(AiMcpTools.BlockUsageOf([archive], null, "mango", null, 0, 1).NextOffset == 1, "get_block_usage: uses come in pages");
        check(Fails(() => AiMcpTools.BlockUsageOf([archive], null, "brak", null, 0, 1), "not_found"), "get_block_usage: a missing block says so and names the blocks");
        check(mango.Note.Contains("left (left out") && mango.Note.Contains("repeats"), "get_block_usage: the note explains the cells and repeats");
        check(AiMcpTools.BlockUsageOf([old], null, null, null, 0, 50) is { Total: 0 } none && none.Note.Contains("before building blocks"), "get_block_usage: an old snapshot says it has no blocks yet");

        /* The public Scriptorium of a new snapshot carries empty archive lists — and its published copies as writings: never "ambiguous". */
        var openNew = Part("Publiczne", """{ "sermons": [], "structures": [], "vocabulary": {}, "published": [{ "of": "text", "source": "d1", "title": "Dzień 1", "at": "2026-12-20T10:00:00Z" }], "writings": [{ "id": "pub1", "title": "Dzień 1" }], "projects": [], "stations": [], "blocks": [], "writingsTotal": 1, "blocksTotal": 0, "truncated": false }""");
        check(AiMcpTools.BlockUsageOf([openNew, archive], null, null, null, 0, 50).Collection == "Archiwum" && AiMcpTools.WritingsOf([openNew, archive], null, null, null, null, null, null, null, 0, 50).Collection == "Archiwum",
            "get_block_usage / get_writings: the Scriptorium with blocks and own writings is chosen; the public one with empty lists is no second candidate");
        var plain = Part("Bez bloków", """{ "sermons": [], "structures": [], "vocabulary": {}, "published": [], "writings": [{ "id": "w1", "title": "Tekst" }], "blocks": [], "writingsTotal": 1, "blocksTotal": 0, "truncated": false }""");
        check(AiMcpTools.BlockUsageOf([openNew, plain], null, null, null, 0, 50) is { Collection: "Bez bloków", Total: 0 }, "get_block_usage: when no Scriptorium has blocks, the own one answers (with none), not the public one");
        check(AiMcpTools.BlockUsageOf([openNew], "Publiczne", null, null, 0, 50).Collection == "Publiczne", "get_block_usage: a named Scriptorium is taken as asked");

        /* A cut archive says so. */
        var cut = Part("Duże", """{ "sermons": [], "structures": [], "vocabulary": {}, "published": [], "writings": [{ "id": "w1", "title": "Tekst", "date": "2026-01-01" }], "writingsTotal": 4000, "blocks": [{ "id": "b9", "key": "duzy", "title": "Duży", "points": [], "usedIn": 150, "deliveries": 150, "uses": [{ "text": "w1", "date": "2026-01-01" }], "usesTotal": 150, "repeats": [] }], "blocksTotal": 700, "truncated": true }""");
        var cutWritings = AiMcpTools.WritingsOf([cut], null, null, null, null, null, null, null, 0, 50);
        var cutList = AiMcpTools.BlockUsageOf([cut], null, null, null, 0, 50);
        var cutBlock = AiMcpTools.BlockUsageOf([cut], null, "duzy", null, 0, 50);
        check(cutWritings.Note.Contains("1 of 4000 writings") && cutList.Note.Contains("1 of 700 building blocks") && cutBlock.Note.Contains("1 of the 150 uses")
            && !all.Note.Contains("size budget") && !mango.Note.Contains("size budget"), "get_writings / get_block_usage: a snapshot cut to its budget says how much it holds; a whole one says nothing");

        /* get_sermons gains the archive's facts per sermon and stays as it was otherwise. */
        var sermons = AiMcpTools.SermonsOf([archive], null, null, null, null, 0, 50);
        var k20 = sermons.Sermons.OfType<JsonObject>().Single(s => Id(s) == "k20");
        check(sermons.Total == 2 && k20["placeDerived"]!.GetValue<bool>() && k20["place"]!.GetValue<string>() == "Kraków-Mistrzowice" && k20["includes"]![0]!.GetValue<string>() == "b1", "get_sermons: a sermon without place shows the station of its date, marked as derived, and its blocks");
        check(AiMcp.Instructions.Contains("get_writings") && AiMcp.Instructions.Contains("get_block_usage"), "the instructions lead to get_writings and get_block_usage");
        var format = string.Join("\n", ImportFormats.Find("scriptorium")!.Parts);
        /* A Scriptorium package: scriptorium.json is the document, every other file is listed (paths and sizes). */
        var zip = new MemoryStream();
        using (var archiveZip = new System.IO.Compression.ZipArchive(zip, System.IO.Compression.ZipArchiveMode.Create, leaveOpen: true))
        {
            using (var w = new StreamWriter(archiveZip.CreateEntry("scriptorium.json").Open())) w.Write("""{ "format": "recreatio/scriptorium", "version": 1, "entries": [] }""");
            using (var w = new StreamWriter(archiveZip.CreateEntry("roraty/2024-12-06.mp3").Open())) w.Write("mp3");
            using (var w = new StreamWriter(archiveZip.CreateEntry("roraty/2024-12-06.vtt").Open())) w.Write("WEBVTT");
        }
        zip.Position = 0;
        var (packDoc, packFiles, packError) = AiMcpTools.ReadPackage(zip);
        check(packError is null && packDoc!.Contains("recreatio/scriptorium") && packFiles.Count == 2 && packFiles.Any(f => f.Path == "roraty/2024-12-06.vtt" && f.Text == "WEBVTT"), "a ZIP with scriptorium.json is a Scriptorium package: its document and its files (.vtt read)");
        check(format.Contains("scriptorium.json") && format.Contains("pominięte") && format.Contains("{strand=") && format.Contains("z5/t3"), "the scriptorium import format documents the package, the omission block, strands and block point ids");
    }

    private static bool Fails(Action action, string code)
    {
        try { action(); return false; } catch (McpException e) { return e.Message.StartsWith(code + ":", StringComparison.Ordinal); }
    }
}
