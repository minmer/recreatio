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
public static class AiOrbisTools
{
    private const string RegionFormat = "recreatio/orbis-region", TowerFormat = "recreatio/orbis-tower";
    /// <summary>A page of towers ends here (characters of JSON), so that an answer stays readable for an assistant.</summary>
    private const int PageSize = 120_000;

    public sealed record OrbisRegion(string Id, string Name, string? Title, string? Question, string? In, int Towers);
    public sealed record OrbisTower(string Id, string Name, string? Title, string? Region,
        [property: Description("Fingerprint of its content — for review_record.")] string Print);
    public sealed record OrbisBase(string? Handle, string? Title, [property: Description("Its collection id, if this connection reads it too.")] string? CollectionId);
    public sealed record OrbisName(string Id, string Name, string? Title, string Kind);
    public sealed record OrbisResult(
        string CollectionId, string Collection, string Area, string? Handle, long? State, string? SnapshotMadeAt, bool SnapshotCurrent,
        [property: Description("world, region, tower or find.")] string What,
        [property: Description("The author's JSON as an export writes it. A region with nextOffset set holds only a part of its towers: join all pages before you hand it back for an import.")] JsonObject? Document,
        IReadOnlyList<OrbisRegion> Regions, IReadOnlyList<OrbisTower> Towers, int Total, int Offset, int? NextOffset,
        [property: Description("Only a layer that lies on a base: what it lies on.")] OrbisBase? Base,
        [property: Description("What this layer names in the layers beneath it.")] IReadOnlyList<OrbisName> BuildsOn, string Note);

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
        new("orbis-region", "Region", List(p.Orbis, "regions").Count())
    ];

    /// <summary>
    /// For a check of an import into this collection (<c>check_import</c>): the names an author's JSON may use — the index of the layer as
    /// the browser wrote it (<c>world</c>, <c>regions</c>, <c>towers</c>, <c>base</c>, <c>buildsOn</c>), without the content of the towers.
    /// </summary>
    internal static JsonElement? IndexOf(AiAccess.Opened o, string collection) => LayerOf(o, collection, false) is AiAccess.Snapshot p ? p.Orbis : null;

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

    private static OrbisTower TowerOf(JsonElement t) => new(Str(t, "id") ?? "", Str(t, "name") ?? "", Words(t, "title"), Str(t, "region"), Str(t, "print") ?? "");

    [McpServerTool(Name = AiMcpExtra.Orbis, Title = "Orbis world", ReadOnly = true, Destructive = false, Idempotent = true, OpenWorld = false, UseStructuredContent = true)]
    [Description("Read a layer of an Orbis world as the author's JSON — the same documents an import takes (get_import_format orbis-world, orbis-region, orbis-tower), so you do not need to ask the user for an export. Without region, tower and find: the world with the list of its regions. region: one region with its towers, in pages. tower: one tower. find: towers whose title or name holds the words. A layer that lies on a base brings only what it says itself, and the names of what it builds on; read the base as its own collection. The fingerprints (print) go into review_record, if you may review.")]
    public static async Task<OrbisResult> GetOrbis(
        IHttpContextAccessor http, Db db, IConfiguration config,
        [Description("Collection id, handle or name; empty when there is only one Orbis collection.")] string? collection = null,
        [Description("Name or id of a region.")] string? region = null,
        [Description("Name or id of a tower.")] string? tower = null,
        [Description("Words to find in the titles and names of towers.")] string? find = null,
        [Description("How many towers to skip.")] int offset = 0,
        [Description("Towers per page: with region 1–50 (default 10), with find 1–200 (default 50).")] int? limit = null,
        CancellationToken cancellationToken = default)
    {
        using var o = await AiMcpTools.OpenAsync(http, db, config, cancellationToken);
        var layer = LayerOf(o, collection, true)!;
        var orbis = layer.Orbis;
        offset = Math.Max(0, offset);
        var towers = List(orbis, "towers").ToList();
        var regions = List(orbis, "regions").Select(r => new OrbisRegion(Str(r, "id") ?? "", Str(r, "name") ?? "", Words(r, "title"), Words(r, "question"), Str(r, "in"),
            towers.Count(t => Str(t, "region") == Str(r, "name")))).ToList();
        var lies = orbis.TryGetProperty("base", out var b) && b.ValueKind == JsonValueKind.Object
            ? new OrbisBase(Str(b, "handle"), Words(b, "title"), Str(b, "library") is string id && o.Parts.Any(p => string.Equals(Ids.ToText(p.LibraryId), id, StringComparison.OrdinalIgnoreCase)) ? id : null) : null;
        var builds = List(orbis, "buildsOn").Select(x => new OrbisName(Str(x, "id") ?? "", Str(x, "name") ?? "", Words(x, "title"), Str(x, "kind") ?? "tower")).ToList();
        long? state = orbis.TryGetProperty("state", out var s) && s.ValueKind == JsonValueKind.Number && s.TryGetInt64(out var n) ? n : null;
        var note = layer.Current ? "" : "This snapshot is older than the last change; it is renewed when somebody who writes in the area opens Recreatio.";

        OrbisResult Result(string what, JsonObject? document, IReadOnlyList<OrbisRegion> rs, IReadOnlyList<OrbisTower> ts, int total, int at, int? next) =>
            new(Ids.ToText(layer.LibraryId), layer.Name, layer.AreaName, Str(orbis, "handle"), state, layer.MadeAt, layer.Current, what, document, rs, ts, total, at, next, lies, builds, note);

        /* The head every document has: format, version, part, collection, state. */
        JsonObject Head(string format)
        {
            var head = orbis.TryGetProperty("head", out var h) && h.ValueKind == JsonValueKind.Object ? JsonNode.Parse(h.GetRawText())!.AsObject() : [];
            var out_ = new JsonObject { ["format"] = format };
            foreach (var (key, value) in head) if (key != "format") out_[key] = value?.DeepClone();
            return out_;
        }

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

            if (!string.IsNullOrWhiteSpace(tower))
            {
                var one = One(towers, tower, "tower");
                var doc = Head(TowerFormat);
                if (Str(one, "region") is string home) doc["region"] = home;
                doc["tower"] = await TowerAsync(one);
                return Result("tower", doc, regions.Where(r => r.Name == Str(one, "region")).ToList(), [TowerOf(one)], 1, 0, null);
            }

            if (!string.IsNullOrWhiteSpace(region))
            {
                var one = One(List(orbis, "regions"), region, "region");
                var here = towers.Where(t => Str(t, "region") == Str(one, "name")).ToList();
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
                var doc = Head(RegionFormat);
                doc["region"] = one.TryGetProperty("json", out var head) ? JsonNode.Parse(head.GetRawText()) : new JsonObject { ["name"] = Str(one, "name") };
                if (list.Count > 0) doc["towers"] = list;
                var next = offset + shown.Count < here.Count ? offset + shown.Count : (int?)null;
                return Result("region", doc, regions.Where(r => r.Id == Str(one, "id")).ToList(), shown, here.Count, offset, next);
            }

            if (!string.IsNullOrWhiteSpace(find))
            {
                var terms = AiAccess.Terms(find);
                var hits = towers.Where(t => { var hay = AiAccess.Fold($"{Str(t, "name")} {Words(t, "title")}"); return terms.All(x => AiAccess.Has(hay, x)); }).ToList();
                var page = Math.Clamp(limit ?? 50, 1, 200);
                return Result("find", null, [], hits.Skip(offset).Take(page).Select(TowerOf).ToList(), hits.Count, offset, offset + page < hits.Count ? offset + page : null);
            }

            var world = orbis.TryGetProperty("world", out var w) && w.ValueKind == JsonValueKind.Object ? JsonNode.Parse(w.GetRawText())!.AsObject() : null;
            return Result("world", world, regions, [], towers.Count, 0, null);
        }
        finally { foreach (var doc in pieces.Values) doc.Dispose(); }
    }
}
