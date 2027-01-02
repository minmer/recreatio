using System.ComponentModel;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using Kernel;
using ModelContextProtocol;
using ModelContextProtocol.Server;

namespace Api;

/// <summary>
/// 2027-01-01 — AN ORBIS WORLD THAT EXISTS, AS A WHOLE: all its towers by name with what they need, where words stand in it, and what the
/// import check says about the stored world. Everything comes out of the snapshot (<c>AiMcp.Orbis.cs</c>); nothing is written.
/// </summary>
public static partial class AiOrbisTools
{
    public sealed record OrbisNameRow(string Name, string? Title, string? Region,
        [property: Description("The towers its entrances need, all entrances together.")] IReadOnlyList<string> Needs);
    public sealed record OrbisNames(string CollectionId, string Collection, string? Handle, bool SnapshotCurrent, IReadOnlyList<OrbisNameRow> Towers, int Total, int Offset, int? NextOffset, string Note);

    public sealed record OrbisRegionChecks(string Region, int Towers, int ErrorCount, IReadOnlyList<AiMcpTools.CheckGroupInfo> Errors, int WarningCount, IReadOnlyList<AiMcpTools.CheckGroupInfo> Warnings);
    public sealed record OrbisChecksResult(string CollectionId, string Collection, string? Handle, bool SnapshotCurrent, IReadOnlyList<OrbisRegionChecks> Regions,
        [property: Description("How many regions with towers there are.")] int Total, int Offset, int? NextOffset, string Note,
        [property: Description("On the last page of the whole world: each story with what the check says; only stories about which it says something.")] IReadOnlyList<OrbisStoryChecks>? Stories = null);
    public sealed record OrbisStoryChecks(string Story, int ErrorCount, IReadOnlyList<AiMcpTools.CheckGroupInfo> Errors, int WarningCount, IReadOnlyList<AiMcpTools.CheckGroupInfo> Warnings);

    /// <summary>At most so many characters of towers are checked in one call; a bigger region is checked alone.</summary>
    private const int CheckSize = 2_000_000;
    private const int NamesDefault = 1000, NamesMax = 4000;

    /// <summary>Where all the words stand: in name and title together, else in one slide, one question. <c>null</c>: nowhere.</summary>
    internal static string? FoundIn(JsonElement index, JsonElement tower, IReadOnlyList<string> terms)
    {
        bool Holds(string text) { var hay = AiAccess.Fold(text); return terms.All(x => AiAccess.Has(hay, x)); }
        if (Holds($"{Str(index, "name")} {Words(index, "title")}")) return "name or title";
        if (tower.ValueKind != JsonValueKind.Object) return null;
        string? In(string what, JsonElement thing)
        {
            var text = Spoken(thing);
            return Holds(text) ? $"{what} {Str(thing, "name")}: {AiAccess.Snippet(text, terms, 160)}" : null;
        }
        foreach (var slide in List(tower, "slides").Concat(List(tower, "entrances").Concat(List(tower, "bridges")).SelectMany(x => List(x, "slides"))))
            if (In("slide", slide) is string at) return at;
        foreach (var question in List(tower, "questions"))
            if (In("question", question) is string at) return at;
        return null;
    }

    /// <summary>The words of a slide or a question: every text except names, references and the program of a drawing.</summary>
    private static string Spoken(JsonElement thing)
    {
        var out_ = new StringBuilder();
        void Walk(JsonElement e)
        {
            if (e.ValueKind == JsonValueKind.String) out_.Append(e.GetString()).Append(' ');
            else if (e.ValueKind == JsonValueKind.Array) foreach (var x in e.EnumerateArray()) Walk(x);
            else if (e.ValueKind == JsonValueKind.Object) foreach (var p in e.EnumerateObject()) if (p.Name is not ("name" or "form" or "groups" or "covers" or "loses" or "drawing" or "params" or "let")) Walk(p.Value);
        }
        Walk(thing);
        return out_.ToString();
    }

    /// <summary>What the entrances of a tower need, as the tower writes it.</summary>
    private static List<string> NeedsOf(JsonElement tower) =>
        List(tower, "entrances").SelectMany(e => List(e, "needs")).Where(x => x.ValueKind == JsonValueKind.String).Select(x => x.GetString()!).Distinct(StringComparer.Ordinal).ToList();

    private static List<string>? Strings(JsonElement e, string name) =>
        e.ValueKind == JsonValueKind.Object && e.TryGetProperty(name, out var v) && v.ValueKind == JsonValueKind.Array ? v.EnumerateArray().Where(x => x.ValueKind == JsonValueKind.String).Select(x => x.GetString()!).ToList() : null;

    /// <summary>The towers of the index whose own facts are missing there (an older snapshot), read from their pieces, each piece once.</summary>
    private static async Task<Dictionary<string, JsonElement>> ReadAsync(AiAccess.Snapshot layer, IEnumerable<JsonElement> towers, CancellationToken ct)
    {
        var read = new Dictionary<string, JsonElement>(StringComparer.Ordinal);
        foreach (var group in towers.GroupBy(t => Str(t, "piece") ?? ""))
        {
            using var doc = layer.LoadPiece is null ? null : await layer.LoadPiece(group.Key, ct);
            if (doc is null) continue;
            var wanted = group.Select(t => Str(t, "id")).ToHashSet();
            foreach (var one in List(doc.RootElement, "towers")) if (Str(one, "id") is string id && wanted.Contains(id) && one.TryGetProperty("tower", out var tower)) read[id] = tower.Clone();
        }
        return read;
    }

    /// <summary>The story as its document writes it, out of its own piece; <c>null</c>: not in the snapshot.</summary>
    private static async Task<JsonNode?> StoryAsync(AiAccess.Snapshot layer, JsonElement index, CancellationToken ct)
    {
        using var doc = layer.LoadPiece is null ? null : await layer.LoadPiece(Str(index, "piece") ?? "", ct);
        return doc is not null && doc.RootElement.TryGetProperty("story", out var story) ? JsonNode.Parse(story.GetRawText()) : null;
    }

    [McpServerTool(Name = AiMcpExtra.OrbisNames, Title = "Names of an Orbis world", ReadOnly = true, Destructive = false, Idempotent = true, OpenWorld = false, UseStructuredContent = true)]
    [Description("All towers of an Orbis world, compact: name, title, region and what they need — to plan new towers, to choose names nobody has yet and to write needs that exist. In pages (limit 1–4000, default 1000); go on with nextOffset until it is null. The content of towers: get_orbis.")]
    public static async Task<OrbisNames> GetOrbisNames(
        IHttpContextAccessor http, Db db, IConfiguration config,
        [Description("Collection id, handle or name; empty when there is only one Orbis collection.")] string? collection = null,
        [Description("How many towers to skip (from nextOffset).")] int offset = 0,
        [Description("Towers per page, 1–4000 (default 1000).")] int? limit = null,
        CancellationToken cancellationToken = default)
    {
        using var o = await AiMcpTools.OpenAsync(http, db, config, cancellationToken);
        return await NamesOfAsync(LayerOf(o, collection, true)!, Math.Max(0, offset), Math.Clamp(limit ?? NamesDefault, 1, NamesMax), cancellationToken);
    }

    internal static async Task<OrbisNames> NamesOfAsync(AiAccess.Snapshot layer, int offset, int limit, CancellationToken ct)
    {
        var all = List(layer.Orbis, "towers").ToList();
        var page = all.Skip(offset).Take(limit).ToList();
        var old = await ReadAsync(layer, page.Where(t => Strings(t, "needs") is null), ct);
        var unread = 0;
        var rows = page.Select(t =>
        {
            var needs = Strings(t, "needs") ?? (old.TryGetValue(Str(t, "id") ?? "", out var tower) ? NeedsOf(tower) : null);
            if (needs is null) unread++;
            return new OrbisNameRow(Str(t, "name") ?? "", Words(t, "title"), Str(t, "region"), needs ?? []);
        }).ToList();
        var note = (layer.Current ? "" : "This snapshot is older than the last change. ") + (unread > 0 ? $"Of {unread} tower(s) here it is not known yet what they need: their content is not in the snapshot." : "");
        return new(Ids.ToText(layer.LibraryId), layer.Name, Str(layer.Orbis, "handle"), layer.Current, rows, all.Count, offset, offset + rows.Count < all.Count ? offset + rows.Count : null, note.Trim());
    }

    [McpServerTool(Name = AiMcpExtra.OrbisChecks, Title = "What is open in an Orbis world", ReadOnly = true, Destructive = false, Idempotent = true, OpenWorld = false, UseStructuredContent = true)]
    [Description("What the import check says about an Orbis world as it is stored: for each region, and for each story, its errors and warnings, the same words as check_import, equal ones grouped with examples. Without region the whole world, in pages of regions (nextOffset). Read it before you improve a world and again after the import. Orbis keeps no comments of learners on its questions, so there are none here.")]
    public static async Task<OrbisChecksResult> GetOrbisChecks(
        IHttpContextAccessor http, Db db, IConfiguration config,
        [Description("Collection id, handle or name; empty when there is only one Orbis collection.")] string? collection = null,
        [Description("Name or id of one region; empty: all of them, in pages.")] string? region = null,
        [Description("How many regions to skip (from nextOffset).")] int offset = 0,
        [Description("Language of the messages: en (default), pl or de.")] string? language = null,
        CancellationToken cancellationToken = default)
    {
        using var o = await AiMcpTools.OpenAsync(http, db, config, cancellationToken);
        var layer = LayerOf(o, collection, true)!;
        string? only = string.IsNullOrWhiteSpace(region) ? null : Str(One(List(layer.Orbis, "regions"), region, "region"), "name");
        return await ChecksOfAsync(layer, only, Math.Max(0, offset), language ?? "en", cancellationToken);
    }

    internal static async Task<OrbisChecksResult> ChecksOfAsync(AiAccess.Snapshot layer, string? only, int offset, string language, CancellationToken ct)
    {
        var inRegion = List(layer.Orbis, "towers").ToLookup(t => Str(t, "region"));
        var regions = List(layer.Orbis, "regions").Where(r => only is null ? inRegion[Str(r, "name")].Any() : Str(r, "name") == only).ToList();
        var around = AroundOf(layer, true);
        var told = new List<OrbisRegionChecks>();
        var unread = 0;
        long size = 0;
        foreach (var r in regions.Skip(offset))
        {
            var here = inRegion[Str(r, "name")].ToList();
            var content = await ReadAsync(layer, here, ct);
            unread += here.Count - content.Count;
            var doc = Head(layer.Orbis, RegionFormat);
            doc["region"] = r.TryGetProperty("json", out var head) ? JsonNode.Parse(head.GetRawText()) : new JsonObject { ["name"] = Str(r, "name") };
            doc["towers"] = new JsonArray([.. here.Where(t => content.ContainsKey(Str(t, "id") ?? "")).Select(t => JsonNode.Parse(content[Str(t, "id")!].GetRawText()))]);
            var text = doc.ToJsonString();
            if (told.Count > 0 && size + text.Length > CheckSize) break;
            size += text.Length;
            ImportCheck.Outcome outcome;
            try { outcome = await ImportCheck.RunAsync("orbis-region", text, null, language, ct, orbisJson: around); }
            catch (ImportCheck.BusyException busy) { throw new McpException(busy.Message); }
            var found = AiMcpTools.CheckResultOf(outcome.Json, null, null, null, outcome.Milliseconds);
            told.Add(new(Str(r, "name") ?? "", here.Count, found.ErrorCount, found.Errors, found.WarningCount, found.Warnings));
        }
        List<OrbisStoryChecks>? stories = null;
        if (only is null && offset + told.Count >= regions.Count)
            foreach (var s in List(layer.Orbis, "stories"))
            {
                if (await StoryAsync(layer, s, ct) is not JsonNode story) continue;
                var doc = Head(layer.Orbis, StoryFormat);
                doc["stories"] = new JsonArray(story);
                ImportCheck.Outcome outcome;
                try { outcome = await ImportCheck.RunAsync("orbis-story", doc.ToJsonString(), null, language, ct, orbisJson: around); }
                catch (ImportCheck.BusyException busy) { throw new McpException(busy.Message); }
                var found = AiMcpTools.CheckResultOf(outcome.Json, null, null, null, outcome.Milliseconds);
                if (found.ErrorCount + found.WarningCount > 0) (stories ??= []).Add(new(Str(s, "name") ?? "", found.ErrorCount, found.Errors, found.WarningCount, found.Warnings));
            }
        var note = (layer.Current ? "" : "This snapshot is older than the last change. ") + (unread > 0 ? $"{unread} tower(s) could not be checked: their content is not in the snapshot yet." : "");
        return new(Ids.ToText(layer.LibraryId), layer.Name, Str(layer.Orbis, "handle"), layer.Current, told, regions.Count, offset, offset + told.Count < regions.Count ? offset + told.Count : null, note.Trim(), stories);
    }

    /// <summary>The head every document of this layer has: format, version, part, collection, state.</summary>
    private static JsonObject Head(JsonElement orbis, string format)
    {
        var head = orbis.TryGetProperty("head", out var h) && h.ValueKind == JsonValueKind.Object ? JsonNode.Parse(h.GetRawText())!.AsObject() : [];
        var out_ = new JsonObject { ["format"] = format };
        foreach (var (key, value) in head) if (key != "format") out_[key] = value?.DeepClone();
        return out_;
    }

    /// <summary>
    /// What a document checked by itself cannot know of the world it belongs to (<c>orbis/import/check.ts</c> <c>Around</c>): its language, and of every
    /// tower the name, what it needs and the words it introduces. <paramref name="stored"/>: the document is the stored world itself.
    /// </summary>
    internal static string AroundOf(AiAccess.Snapshot layer, bool stored)
    {
        var world = layer.Orbis.TryGetProperty("world", out var w) && w.ValueKind == JsonValueKind.Object && w.TryGetProperty("world", out var inner) ? inner : default;
        var towers = new JsonArray();
        foreach (var t in List(layer.Orbis, "towers"))
        {
            var one = new JsonObject { ["name"] = Str(t, "name") };
            if (Strings(t, "needs") is { Count: > 0 } needs) one["needs"] = new JsonArray([.. needs.Select(x => (JsonNode?)x)]);
            if (Strings(t, "words") is { Count: > 0 } words) one["words"] = new JsonArray([.. words.Select(x => (JsonNode?)x)]);
            towers.Add(one);
        }
        return new JsonObject
        {
            ["stored"] = stored, ["handle"] = Str(layer.Orbis, "handle"), ["language"] = Str(world, "language"), ["towers"] = towers,
            ["regions"] = new JsonArray([.. List(layer.Orbis, "regions").Select(r => (JsonNode?)Str(r, "name"))])
        }.ToJsonString();
    }
}
