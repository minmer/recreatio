using System.ComponentModel;
using System.Text.Json;
using System.Text.Json.Nodes;
using Kernel;
using ModelContextProtocol;
using ModelContextProtocol.Server;

namespace Api;

/// <summary>
/// 2026-12-29 — A LAYER OF ORBIS FOR ASSISTANTS (documentation/orbis/REVIEW-LOG.md): the world, a region or a tower exactly as the export of
/// the app writes it (<c>orbis/import/export.ts</c>), so what an assistant reads is what it writes. The browser puts an index into the
/// snapshot and the towers into pieces of their own (frontend/src/app/aiAccess/orbisSnapshot.ts); a call opens only the pieces it needs.
/// </summary>
public static partial class AiOrbisTools
{
    private const string RegionFormat = "recreatio/orbis-region", TowerFormat = "recreatio/orbis-tower", StoryFormat = "recreatio/orbis-story";
    /// <summary>A page of towers ends here (characters of JSON), so that an answer stays readable for an assistant.</summary>
    private const int PageSize = 120_000;

    public sealed record OrbisRegion(string Id, string Name, string? Title, string? Question, string? In, int Towers,
        [property: Description("Of its own towers together; null: an older snapshot does not say it yet.")] int? Questions = null,
        [property: Description("Of its own towers together, as their authors wrote them; null: an older snapshot does not say it yet.")] double? Minutes = null);
    public sealed record OrbisTower(string Id, string Name, string? Title, string? Region,
        [property: Description("Fingerprint of its content — for review_record.")] string Print,
        int? Questions = null, double? Minutes = null,
        [property: Description("Only with find: where the words stand (name, title, a slide or a question) and the text around them.")] string? Found = null);
    public sealed record OrbisStory(string Id, string Name, string? Title, string? Says, IReadOnlyList<string> Regions, IReadOnlyList<string> Towers, IReadOnlyList<string> Groups,
        IReadOnlyList<string> Needs, IReadOnlyList<string> Introduces, int Steps, [property: Description("The questions of towers it asks, as tower/question.")] IReadOnlyList<string> Questions, double Minutes, bool Sound, string Print);
    public sealed record OrbisWorld(string CollectionId, string Collection, string Area, string? Handle, int Regions, int Towers, int? Questions, double? Minutes, bool SnapshotCurrent);
    public sealed record OrbisBase(string? Handle, string? Title, [property: Description("Its collection id, if this connection reads it too.")] string? CollectionId);
    public sealed record OrbisName(string Id, string Name, string? Title, string Kind);
    public sealed record OrbisResult(
        string CollectionId, string Collection, string Area, string? Handle, long? State, string? SnapshotMadeAt, bool SnapshotCurrent,
        [property: Description("worlds, world, region, tower, towers, story or find.")] string What,
        [property: Description("The author's JSON as an export writes it. A region with nextOffset set holds only a part of its towers: join all pages before you hand it back for an import.")] JsonObject? Document,
        IReadOnlyList<OrbisRegion> Regions, IReadOnlyList<OrbisTower> Towers, int Total, int Offset, int? NextOffset,
        [property: Description("Only a layer that lies on a base: what it lies on.")] OrbisBase? Base,
        [property: Description("What this layer names in the layers beneath it.")] IReadOnlyList<OrbisName> BuildsOn, string Note,
        [property: Description("Only when several worlds are authorized and none is named: all of them.")] IReadOnlyList<OrbisWorld>? Worlds = null,
        [property: Description("The stories of this layer (with the world), or the one that was asked for.")] IReadOnlyList<OrbisStory>? Stories = null);

    /* -- The index, as the browser wrote it ------------------------------------------------------------------------- */

    private static string? Str(JsonElement e, string name) =>
        e.ValueKind == JsonValueKind.Object && e.TryGetProperty(name, out var v) && v.ValueKind == JsonValueKind.String && v.GetString() is { Length: > 0 } s ? s : null;

    /// <summary>A title is a word or words by language (<c>Words</c>): the first that is there.</summary>
    private static string? Words(JsonElement e, string name)
    {
        if (e.ValueKind != JsonValueKind.Object || !e.TryGetProperty(name, out var v)) return null;
        return v.ValueKind == JsonValueKind.String ? v.GetString()
            : v.ValueKind == JsonValueKind.Object ? v.EnumerateObject().Where(p => p.Value.ValueKind == JsonValueKind.String).Select(p => p.Value.GetString()).FirstOrDefault(s => !string.IsNullOrEmpty(s)) : null;
    }

    private static IEnumerable<JsonElement> List(JsonElement e, string name) =>
        e.ValueKind == JsonValueKind.Object && e.TryGetProperty(name, out var v) && v.ValueKind == JsonValueKind.Array ? v.EnumerateArray() : [];

    internal static int TowersIn(AiAccess.Snapshot p) => List(p.Orbis, "towers").Count();

    internal static List<AiMcpTools.KindCount> KindsIn(AiAccess.Snapshot p) =>
    [
        new("orbis-tower", "Tower", TowersIn(p)),
        new("orbis-region", "Region", List(p.Orbis, "regions").Count()),
        .. List(p.Orbis, "stories").Count() is > 0 and var stories ? [new AiMcpTools.KindCount("orbis-story", "Story", stories)] : Array.Empty<AiMcpTools.KindCount>()
    ];

    /// <summary>
    /// For a check of an import into this collection (<c>check_import</c>): what a document alone cannot know of its world. <c>null</c>: this access
    /// reads no such layer, or several and none is named.
    /// </summary>
    internal static (string Name, string Id, bool Current, string Around)? AroundFor(AiAccess.Opened o, string? collection) =>
        LayerOf(o, collection, false) is AiAccess.Snapshot p ? (p.Name, Ids.ToText(p.LibraryId), p.Current, AroundOf(p, false)) : null;

    private static AiAccess.Snapshot? LayerOf(AiAccess.Opened o, string? collection, bool needed)
    {
        var layers = o.Parts.Where(p => p.Part == "orbis" && p.Orbis.ValueKind == JsonValueKind.Object).ToList();
        if (string.IsNullOrWhiteSpace(collection))
        {
            if (layers.Count == 1) return layers[0];
            if (!needed) return null;
            throw new McpException(layers.Count == 0
                ? "not_ready: no Orbis collection has a snapshot yet — it is made as soon as somebody who writes in the area opens Recreatio."
                : $"which_collection: name one of them: {string.Join(", ", layers.Select(p => $"{p.Name} ({Ids.ToText(p.LibraryId)})"))}.");
        }
        var wanted = collection.Trim();
        return layers.FirstOrDefault(p => string.Equals(Ids.ToText(p.LibraryId), wanted, StringComparison.OrdinalIgnoreCase))
            ?? layers.FirstOrDefault(p => Str(p.Orbis, "handle") is string h && string.Equals(h, wanted.TrimStart('@').TrimEnd(':'), StringComparison.OrdinalIgnoreCase))
            ?? layers.FirstOrDefault(p => AiAccess.Fold(p.Name) == AiAccess.Fold(wanted))
            ?? (needed ? throw new McpException($"not_found: there is no Orbis collection „{wanted}” with a snapshot in this access. See list_collections.") : null);
    }

    private static JsonElement One(IEnumerable<JsonElement> list, string wanted, string what)
    {
        var w = wanted.Trim();
        var all = list.ToList();
        var found = all.Where(x => string.Equals(Str(x, "id"), w, StringComparison.OrdinalIgnoreCase)).Concat(all.Where(x => string.Equals(Str(x, "name"), w, StringComparison.OrdinalIgnoreCase))).ToList();
        return found.Count > 0 ? found[0] : throw new McpException($"not_found: there is no {what} „{w}” in this layer. get_orbis without arguments lists the regions, with find the towers.");
    }

    private static OrbisTower TowerOf(JsonElement t) => new(Str(t, "id") ?? "", Str(t, "name") ?? "", Words(t, "title"), Str(t, "region"), Str(t, "print") ?? "", Whole(t, "questions"), Number(t, "minutes"));

    private static OrbisStory StoryOf(JsonElement s) => new(Str(s, "id") ?? "", Str(s, "name") ?? "", Words(s, "title"), Words(s, "says"), Strings(s, "regions") ?? [], Strings(s, "towers") ?? [], Strings(s, "groups") ?? [],
        Strings(s, "needs") ?? [], Strings(s, "introduces") ?? [], Whole(s, "steps") ?? 0, Strings(s, "questions") ?? [], Number(s, "minutes") ?? 0, s.TryGetProperty("sound", out var v) && v.ValueKind == JsonValueKind.True, Str(s, "print") ?? "");

    private static double? Number(JsonElement e, string name) => e.ValueKind == JsonValueKind.Object && e.TryGetProperty(name, out var v) && v.ValueKind == JsonValueKind.Number && v.TryGetDouble(out var n) ? n : null;
    private static int? Whole(JsonElement e, string name) => Number(e, name) is double n ? (int)n : null;
    /// <summary>The sum, or <c>null</c> where one of them does not say it (a snapshot from before 2027-01-01).</summary>
    private static (int? Questions, double? Minutes) Sum(IReadOnlyCollection<JsonElement> towers) =>
        towers.Any(t => Whole(t, "questions") is null) ? (null, null) : (towers.Sum(t => Whole(t, "questions") ?? 0), Math.Round(towers.Sum(t => Number(t, "minutes") ?? 0), 1));

    [McpServerTool(Name = AiMcpExtra.Orbis, Title = "Orbis world", ReadOnly = true, Destructive = false, Idempotent = true, OpenWorld = false, UseStructuredContent = true)]
    [Description("Read a layer of an Orbis world as the author's JSON — the same documents an import takes (get_import_format orbis-world, orbis-region, orbis-tower, orbis-story), so you do not need to ask the user for an export. Without region, tower, towers, story and find: the world with the tree of its regions and how many towers, questions and minutes each holds (several worlds and none named: all of them). region: one region with its towers, in pages. tower: one tower; towers: several by name. story: one story with all its steps (the world lists its stories; the sounds and pictures themselves are not read here, only their paths). find: towers whose name, title, slides or questions hold all the words. Only names, titles, regions and needs of the whole world: get_orbis_names. What the import check says about the stored world: get_orbis_checks. A layer that lies on a base brings only what it says itself, and the names of what it builds on; read the base as its own collection. The fingerprints (print) go into review_record, if you may review.")]
    public static async Task<OrbisResult> GetOrbis(
        IHttpContextAccessor http, Db db, IConfiguration config,
        [Description("Collection id, handle or name; empty when there is only one Orbis collection.")] string? collection = null,
        [Description("Name or id of a region.")] string? region = null,
        [Description("Name or id of a tower.")] string? tower = null,
        [Description("Words to find in the names, titles, slides and questions of towers.")] string? find = null,
        [Description("How many towers to skip (from nextOffset).")] int offset = 0,
        [Description("Towers per page: with region 1–50 (default 10), with find 1–200 (default 50).")] int? limit = null,
        [Description("Names or ids of several towers, at most 50; they come as one document per region they stand in, in pages.")] string[]? towers = null,
        [Description("Name or id of a story.")] string? story = null,
        CancellationToken cancellationToken = default)
    {
        using var o = await AiMcpTools.OpenAsync(http, db, config, cancellationToken);
        return await ReadOrbisAsync(o, collection, region, tower, find, offset, limit, towers, cancellationToken, story);
    }

    /// <summary>The tool, over what this access has opened.</summary>
    internal static async Task<OrbisResult> ReadOrbisAsync(AiAccess.Opened o, string? collection, string? region, string? tower, string? find, int offset, int? limit, string[]? towers, CancellationToken cancellationToken, string? story = null)
    {
        if (string.IsNullOrWhiteSpace(collection) && string.IsNullOrWhiteSpace(region) && string.IsNullOrWhiteSpace(tower) && string.IsNullOrWhiteSpace(find) && string.IsNullOrWhiteSpace(story) && towers is not { Length: > 0 }
            && o.Parts.Where(p => p.Part == "orbis" && p.Orbis.ValueKind == JsonValueKind.Object).ToList() is { Count: > 1 } several)
            return new("", "", "", null, null, null, several.All(p => p.Current), "worlds", null, [], [], several.Sum(TowersIn), 0, null, null, [], "Name one of them as collection.",
                several.Select(p => { var (q, m) = Sum(List(p.Orbis, "towers").ToList()); return new OrbisWorld(Ids.ToText(p.LibraryId), p.Name, p.AreaName, Str(p.Orbis, "handle"), List(p.Orbis, "regions").Count(), TowersIn(p), q, m, p.Current); }).ToList());
        var wantedTowers = towers;
        var layer = LayerOf(o, collection, true)!;
        var orbis = layer.Orbis;
        offset = Math.Max(0, offset);
        var all = List(orbis, "towers").ToList();
        var inRegion = all.ToLookup(t => Str(t, "region"));
        var regions = List(orbis, "regions").Select(r => 
        {
            var here = inRegion[Str(r, "name")].ToList();
            var (questions, minutes) = Sum(here);
            return new OrbisRegion(Str(r, "id") ?? "", Str(r, "name") ?? "", Words(r, "title"), Words(r, "question"), Str(r, "in"), here.Count, questions, minutes);
        }).ToList();
        var lies = orbis.TryGetProperty("base", out var b) && b.ValueKind == JsonValueKind.Object
            ? new OrbisBase(Str(b, "handle"), Words(b, "title"), Str(b, "library") is string id && o.Parts.Any(p => string.Equals(Ids.ToText(p.LibraryId), id, StringComparison.OrdinalIgnoreCase)) ? id : null) : null;
        var builds = List(orbis, "buildsOn").Select(x => new OrbisName(Str(x, "id") ?? "", Str(x, "name") ?? "", Words(x, "title"), Str(x, "kind") ?? "tower")).ToList();
        long? state = orbis.TryGetProperty("state", out var s) && s.ValueKind == JsonValueKind.Number && s.TryGetInt64(out var n) ? n : null;
        var note = layer.Current ? "" : "This snapshot is older than the last change; it is renewed when somebody who writes in the area opens Recreatio.";

        OrbisResult Result(string what, JsonObject? document, IReadOnlyList<OrbisRegion> rs, IReadOnlyList<OrbisTower> ts, int total, int at, int? next) =>
            new(Ids.ToText(layer.LibraryId), layer.Name, layer.AreaName, Str(orbis, "handle"), state, layer.MadeAt, layer.Current, what, document, rs, ts, total, at, next, lies, builds, note);

        var pieces = new Dictionary<string, JsonDocument>(StringComparer.Ordinal);
        try
        {
            async Task<JsonNode> TowerAsync(JsonElement index)
            {
                var hash = Str(index, "piece") ?? "";
                if (!pieces.TryGetValue(hash, out var doc))
                    pieces[hash] = doc = (layer.LoadPiece is null ? null : await layer.LoadPiece(hash, cancellationToken))
                        ?? throw new McpException($"not_ready: the content of „{Str(index, "name")}” is not in the snapshot yet — the next one brings it (somebody who writes in the area opens Recreatio).");
                foreach (var one in List(doc.RootElement, "towers"))
                    if (Str(one, "id") == Str(index, "id") && one.TryGetProperty("tower", out var json)) return JsonNode.Parse(json.GetRawText())!;
                throw new McpException($"not_ready: „{Str(index, "name")}” is not in its piece of the snapshot — the next one repairs it.");
            }

            if (!string.IsNullOrWhiteSpace(story))
            {
                var one = One(List(orbis, "stories"), story, "story");
                var doc = Head(orbis, StoryFormat);
                doc["stories"] = new JsonArray(await StoryAsync(layer, one, cancellationToken) ?? throw new McpException($"not_ready: the content of „{Str(one, "name")}” is not in the snapshot yet — the next one brings it (somebody who writes in the area opens Recreatio)."));
                return Result("story", doc, [], [], 1, 0, null) with { Stories = [StoryOf(one)] };
            }

            if (!string.IsNullOrWhiteSpace(tower))
            {
                var one = One(all, tower, "tower");
                var doc = Head(orbis, TowerFormat);
                if (Str(one, "region") is string home) doc["region"] = home;
                doc["tower"] = await TowerAsync(one);
                return Result("tower", doc, regions.Where(r => r.Name == Str(one, "region")).ToList(), [TowerOf(one)], 1, 0, null);
            }

            if (!string.IsNullOrWhiteSpace(region))
            {
                var one = One(List(orbis, "regions"), region, "region");
                var here = inRegion[Str(one, "name")].ToList();
                var page = Math.Clamp(limit ?? 10, 1, 50);
                var list = new JsonArray();
                var shown = new List<OrbisTower>();
                var size = 0;
                foreach (var t in here.Skip(offset).Take(page))
                {
                    var json = await TowerAsync(t);
                    size += json.ToJsonString().Length;
                    if (shown.Count > 0 && size > PageSize) break;
                    list.Add(json);
                    shown.Add(TowerOf(t));
                }
                var doc = Head(orbis, RegionFormat);
                doc["region"] = one.TryGetProperty("json", out var head) ? JsonNode.Parse(head.GetRawText()) : new JsonObject { ["name"] = Str(one, "name") };
                if (list.Count > 0) doc["towers"] = list;
                var next = offset + shown.Count < here.Count ? offset + shown.Count : (int?)null;
                return Result("region", doc, regions.Where(r => r.Id == Str(one, "id")).ToList(), shown, here.Count, offset, next);
            }

            if (wantedTowers is { Length: > 0 })
            {
                if (wantedTowers.Length > 50) throw new McpException("invalid: at most 50 towers in one call.");
                var chosen = wantedTowers.Select(x => One(all, x, "tower")).DistinctBy(x => Str(x, "id")).ToList();
                var documents = new List<(string? Region, JsonArray Towers)>();
                var shown = new List<OrbisTower>();
                var size = 0;
                foreach (var one in chosen.Skip(offset))
                {
                    var json = await TowerAsync(one);
                    size += json.ToJsonString().Length;
                    if (shown.Count > 0 && size > PageSize) break;
                    var home = Str(one, "region");
                    if (documents.FirstOrDefault(d => d.Region == home).Towers is not JsonArray list) documents.Add((home, list = []));
                    list.Add(json);
                    shown.Add(TowerOf(one));
                }
                /* A list of documents is ONE import (documentation/orbis/FORMAT.md). */
                var joined = new JsonArray();
                foreach (var (home, list) in documents) { var d = Head(orbis, RegionFormat); d["region"] = new JsonObject { ["name"] = home }; d["towers"] = list; joined.Add(d); }
                var next = offset + shown.Count < chosen.Count ? offset + shown.Count : (int?)null;
                return Result("towers", new JsonObject { ["documents"] = joined }, [], shown, chosen.Count, offset, next) with { Note = $"document.documents is a list of region documents; an import and check_import take the list itself. {note}".TrimEnd() };
            }

            if (!string.IsNullOrWhiteSpace(find))
            {
                var terms = AiAccess.Terms(find);
                var page = Math.Clamp(limit ?? 50, 1, 200);
                var hits = new List<OrbisTower>();
                var unread = 0;
                /* By piece, so that each is opened once and only one lies open. */
                foreach (var group in all.GroupBy(t => Str(t, "piece") ?? ""))
                {
                    cancellationToken.ThrowIfCancellationRequested();
                    using var doc = layer.LoadPiece is null ? null : await layer.LoadPiece(group.Key, cancellationToken);
                    if (doc is null) unread += group.Count();
                    var content = doc is null ? [] : List(doc.RootElement, "towers").Where(x => Str(x, "id") is not null).DistinctBy(x => Str(x, "id")).ToDictionary(x => Str(x, "id")!, x => x);
                    foreach (var t in group)
                        if (FoundIn(t, content.TryGetValue(Str(t, "id") ?? "", out var c) && c.TryGetProperty("tower", out var j) ? j : default, terms) is string where)
                            hits.Add(TowerOf(t) with { Found = where });
                }
                return Result("find", null, [], hits.Skip(offset).Take(page).ToList(), hits.Count, offset, offset + page < hits.Count ? offset + page : null)
                    with { Note = unread == 0 ? note : $"{unread} tower(s) were searched by name and title only: their content is not in the snapshot yet. {note}".TrimEnd() };
            }

            var world = orbis.TryGetProperty("world", out var w) && w.ValueKind == JsonValueKind.Object ? JsonNode.Parse(w.GetRawText())!.AsObject() : null;
            var told = List(orbis, "stories").Select(StoryOf).ToList();
            return Result("world", world, regions, [], all.Count, 0, null) with { Stories = told.Count == 0 ? null : told };
        }
        finally { foreach (var doc in pieces.Values) doc.Dispose(); }
    }
}
