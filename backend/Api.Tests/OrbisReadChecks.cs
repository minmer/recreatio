using System.Diagnostics;
using System.Runtime.CompilerServices;
using System.Text.Json;
using System.Text.Json.Nodes;
using Api;
using ModelContextProtocol;

/// <summary>
/// 2027-01-01 — AN ORBIS WORLD READ THROUGH THE CONNECTOR (<c>AiMcp.Orbis.cs</c>, <c>AiMcp.OrbisRead.cs</c>), without a database: the tools over a
/// world the real app exported (frontend/scripts/fixtures/orbis-mcp.json, made by app-orbis-mcp-check.mjs) and over one of 16,000 towers.
/// Who may use them over the wire: <see cref="ReviewChecks"/>.
/// </summary>
internal static class OrbisReadChecks
{
    private static string PathOf(string path, [CallerFilePath] string here = "") => Path.Combine(Path.GetDirectoryName(here)!, path);

    private static AiAccess.Snapshot LayerOf(string name, JsonElement orbis, Func<string, JsonDocument?> piece) =>
        new() { LibraryId = Guid.NewGuid(), Part = "orbis", Name = name, Orbis = orbis, LoadPiece = (hash, _) => Task.FromResult(piece(hash)) };

    private static AiAccess.Opened Access(params AiAccess.Snapshot[] layers)
    {
        var o = new AiAccess.Opened { Id = Guid.NewGuid(), Expires = DateTimeOffset.MaxValue, Base = "http://zz", Area = "zz" };
        o.Parts.AddRange(layers);
        return o;
    }

    private static Task<AiOrbisTools.OrbisResult> Read(AiAccess.Opened o, string? collection = null, string? region = null, string? tower = null, string? find = null, int offset = 0, int? limit = null, string[]? towers = null, string? story = null) =>
        AiOrbisTools.ReadOrbisAsync(o, collection, region, tower, find, offset, limit, towers, default, story);

    private static async Task<string> ErrorOf(Func<Task> run) { try { await run(); return ""; } catch (McpException e) { return e.Message; } }

    public static async Task RunAsync(Action<bool, string> check)
    {
        using var file = JsonDocument.Parse(File.ReadAllText(PathOf("../../frontend/scripts/fixtures/orbis-mcp.json")));
        var orbis = file.RootElement.GetProperty("orbis");
        var pieces = file.RootElement.GetProperty("pieces").EnumerateArray().ToDictionary(p => p.GetProperty("hash").GetString()!, p => p.GetProperty("json").GetString()!);
        var layer = LayerOf("Motion", orbis, h => pieces.TryGetValue(h, out var json) ? JsonDocument.Parse(json) : null);
        using var o = Access(layer);
        var stored = file.RootElement.GetProperty("regions").EnumerateArray().ToDictionary(r => r.GetProperty("region").GetProperty("name").GetString()!, r => r);

        /* 1. Overview. */
        var world = await Read(o);
        var ramps = world.Regions.First(r => r.Name == "ramps");
        check(world.What == "world" && world.Regions.Count == 3 && ramps is { Towers: 2, Questions: 2, Minutes: 9, In: "mechanics" }, "overview: the tree of regions, each with towers, questions and minutes");
        using (var two = Access(layer, LayerOf("Other", orbis, _ => null)))
        {
            var worlds = await Read(two);
            check(worlds.What == "worlds" && worlds.Worlds!.Count == 2 && worlds.Worlds[0] is { Collection: "Motion", Towers: 5, Regions: 3 } && worlds.Document is null, "overview: several worlds and none named: all of them");
            check((await ErrorOf(() => Read(two, region: "ramps"))).StartsWith("which_collection: ", StringComparison.Ordinal), "a region of several worlds: asks which");
        }

        /* 2. Reading: what comes out is what the app exports, whole or in pages. */
        foreach (var (name, expected) in stored)
        {
            JsonObject? joined = null;
            var (at, pages) = (0, 0);
            for (int? next = 0; next is int n; pages++)
            {
                var page = await Read(o, region: name, offset: n, limit: 1);
                if (joined is null) joined = page.Document; else foreach (var t in page.Document!["towers"]!.AsArray().ToList()) joined["towers"]!.AsArray().Add(t!.DeepClone());
                (at, next) = (at + page.Towers.Count, page.NextOffset);
            }
            check(JsonNode.DeepEquals(joined, JsonNode.Parse(expected.GetRawText())), $"{name}: {pages} page(s) joined are the export of the app");
            var outcome = await ImportCheck.RunAsync("orbis-region", joined!.ToJsonString(), null, "en", default, orbisJson: AiOrbisTools.AroundOf(layer, false));
            using var said = JsonDocument.Parse(outcome.Json);
            check(said.RootElement.GetProperty("ok").GetBoolean(), $"{name}: passed on unchanged, check_import finds no error");
        }
        var some = await Read(o, towers: ["wedge", "friction", "slope"]);
        var documents = some.Document!["documents"]!.AsArray();
        check(some.Towers.Count == 3 && documents.Count == 2 && documents[0]!["towers"]!.AsArray().Count == 2 && documents[0]!["region"]!["name"]!.GetValue<string>() == "ramps", "several towers by name: one document per region");
        using (var said = JsonDocument.Parse((await ImportCheck.RunAsync("orbis-region", documents.ToJsonString(), null, "en", default)).Json)) check(said.RootElement.GetProperty("ok").GetBoolean(), "… and the list passes check_import");
        check((await ErrorOf(() => Read(o, towers: ["wedge", "nobody"]))).Contains("nobody", StringComparison.Ordinal), "a tower that is not there is named");

        /* 2b. Stories. */
        check(world.Stories is [{ Name: "night-rink", Sound: true, Questions.Count: 2 }] && world.Stories[0].Needs.SequenceEqual(["friction"]) && world.Stories[0].Introduces.SequenceEqual(["inertia"]), "overview: the stories with what they need, introduce and ask");
        var told = await Read(o, story: "night-rink");
        check(told.What == "story" && JsonNode.DeepEquals(told.Document, JsonNode.Parse(file.RootElement.GetProperty("story").GetRawText())), "a story: the export of the app");
        check((await ErrorOf(() => Read(o, story: "nobody"))).Length > 0, "a story that is not there is said");
        using (var said = JsonDocument.Parse((await ImportCheck.RunAsync("orbis-story", told.Document!.ToJsonString(), null, "en", default, orbisJson: AiOrbisTools.AroundOf(layer, false))).Json)) check(said.RootElement.GetProperty("ok").GetBoolean(), "… and passes check_import");
        using (var packed = new MemoryStream())
        {
            using (var zip = new System.IO.Compression.ZipArchive(packed, System.IO.Compression.ZipArchiveMode.Create, leaveOpen: true))
            {
                void Put(string path, string text) { using var w = new StreamWriter(zip.CreateEntry(path).Open()); w.Write(text); }
                Put("night/world.json", world.Document!.ToJsonString());
                Put("night/regions/newton.json", stored["newton"].GetRawText());
                Put("night/stories.json", told.Document!.ToJsonString());
                foreach (var path in new[] { "media/rink.mp3", "media/rink.png", "media/01-rink.mp3", "media/02-lena.mp3" }) Put($"night/{path}", "x");
            }
            packed.Position = 0;
            var (joined, beside, error) = AiMcpTools.ReadPackage(packed);
            check(error is null && JsonNode.Parse(joined!)!.AsArray().Count == 3 && beside.Count == 4 && beside.Any(f => f.Path == "media/01-rink.mp3"), "a ZIP of a world: its documents as one import, its sounds by their path");
            using var saidOfZip = JsonDocument.Parse((await ImportCheck.RunAsync("orbis-story", joined!, null, "en", default, packageFilesJson: JsonSerializer.Serialize(beside.Select(f => f.Path)))).Json);
            check(saidOfZip.RootElement.GetProperty("messages").EnumerateArray().Any(m => m.GetProperty("text").GetString()!.Contains("media/03-grandfather.mp3", StringComparison.Ordinal)), "… and check_import names the sound that is missing in it");
        }

        /* 3. Searching. */
        async Task<string> Where(string words) => string.Join(";", (await Read(o, find: words)).Towers.Select(t => $"{t.Name}={t.Found?.Split(':')[0]}"));
        check(await Where("A WEDGE") == "wedge=name or title" && await Where("steep push long") == "slope=slide why" && await Where("sledge snow") == "friction=question sledge" && await Where("zeppelin") == "", "search: title, slide, question, nothing");

        /* 4. Names, also out of a snapshot that does not say yet what a tower needs. */
        var names = await AiOrbisTools.NamesOfAsync(layer, 0, 100, default);
        check(names.Total == 5 && names.NextOffset is null && names.Towers.First(t => t.Name == "slope") is { Title: "A slope", Region: "ramps", Needs: ["friction", "inertia"] }, "names: name, title, region, needs");
        var before = JsonNode.Parse(orbis.GetRawText())!;
        foreach (var t in before["towers"]!.AsArray()) foreach (var key in new[] { "needs", "questions", "minutes" }) t!.AsObject().Remove(key);
        using (var old = JsonDocument.Parse(before.ToJsonString()))
        {
            var earlier = LayerOf("Motion", old.RootElement, h => JsonDocument.Parse(pieces[h]));
            check(JsonSerializer.Serialize((await AiOrbisTools.NamesOfAsync(earlier, 0, 100, default)).Towers) == JsonSerializer.Serialize(names.Towers), "names: the same out of an older snapshot");
            using var access = Access(earlier);
            check((await Read(access)).Regions.Where(r => r.Towers > 0).All(r => r.Questions is null && r.Minutes is null), "overview: an older snapshot does not guess questions and minutes");
            var lost = await AiOrbisTools.NamesOfAsync(LayerOf("Motion", old.RootElement, _ => null), 0, 100, default);
            check(lost.Towers.Count == 5 && lost.Note.Contains("5 tower(s)", StringComparison.Ordinal), "names: what is not known is said");
        }

        /* 5. What is open in the stored world. */
        var open = await AiOrbisTools.ChecksOfAsync(layer, null, 0, "en", default);
        check(open.Stories is null && open.Total == 2 && open.Regions.Count == 2 && open.NextOffset is null && open.Regions.All(r => r.ErrorCount == 0), "checks: every region with towers, no error in a stored world");
        var one = await AiOrbisTools.ChecksOfAsync(layer, "ramps", 0, "pl", default);
        check(one.Regions is [{ Region: "ramps", Towers: 2, WarningCount: > 0 }], "checks: one region; a tower of three minutes is a warning");

        /* 6. 16,000 towers. */
        const int many = 16_000, perPiece = 200;
        var texts = new Dictionary<string, byte[]>();
        for (var p = 0; p < many / perPiece; p++)
            texts[$"h{p}"] = JsonSerializer.SerializeToUtf8Bytes(new { towers = Enumerable.Range(p * perPiece, perPiece).Select(n => new { id = $"n:{n}", tower = new { name = $"tower-{n}", title = $"Tower {n}", slides = new[] { new { name = "s", text = n == 15_999 ? "A hidden zeppelin." : new string('x', 1500) } } } }) });
        using var large = JsonDocument.Parse(JsonSerializer.SerializeToUtf8Bytes(new
        {
            v = 1, handle = "large", state = 1, head = new { version = 1, part = "orbis", collection = "large", state = 1 }, regions = Enumerable.Range(0, 640).Select(r => new { id = $"r:{r}", name = $"region-{r}", title = $"Region {r}" }),
            towers = Enumerable.Range(0, many).Select(n => new { id = $"n:{n}", name = $"tower-{n}", title = $"Tower {n}", region = $"region-{n / 25}", print = "p", piece = $"h{n / perPiece}", needs = n == 0 ? [] : new[] { $"tower-{n - 1}" }, questions = 8, minutes = 7 })
        }));
        var big = LayerOf("Large", large.RootElement, h => JsonDocument.Parse(texts[h]));
        var clock = Stopwatch.StartNew();
        var got = new List<AiOrbisTools.OrbisNameRow>();
        var (calls, widest) = (0, 0);
        for (int? next = 0; next is int n; calls++)
        {
            var page = await AiOrbisTools.NamesOfAsync(big, n, 4000, default);
            got.AddRange(page.Towers);
            widest = Math.Max(widest, JsonSerializer.Serialize(page).Length);
            next = page.NextOffset;
        }
        var listing = clock.ElapsedMilliseconds;
        check(got.Count == many && got.Select(t => t.Name).Distinct().Count() == many && got.Skip(1).All(t => t.Needs.Count == 1) && calls == 4, "16,000 towers: the whole name list, every tower once");
        using var access16 = Access(big);
        clock.Restart();
        var found = await Read(access16, find: "zeppelin");
        check(found is { Total: 1 } && found.Towers[0].Name == "tower-15999", "16,000 towers: a word in one slide is found");
        var searching = clock.ElapsedMilliseconds;
        check((await Read(access16)).Regions is { Count: 640 } rs && rs.Sum(r => r.Questions) == many * 8, "16,000 towers: the overview");
        Console.WriteLine($"OrbisReadChecks: 16,000 towers: names in {calls} calls {listing} ms (widest {widest / 1000} kB), search {searching} ms.");

        /* 7. Nothing here: nothing is named. */
        using var empty = Access();
        check((await ErrorOf(() => Read(empty, collection: "Motion"))) is var no && no.StartsWith("not_found: ", StringComparison.Ordinal) && !no.Contains("ramps", StringComparison.Ordinal) && (await ErrorOf(() => Read(empty))).StartsWith("not_ready: ", StringComparison.Ordinal), "no world in this access: nothing is read");
    }
}
