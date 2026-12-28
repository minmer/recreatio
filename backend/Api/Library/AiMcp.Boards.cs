using System.ComponentModel;
using System.Text.Json;
using System.Text.Json.Nodes;
using Kernel;
using ModelContextProtocol;
using ModelContextProtocol.Server;

namespace Api;

/// <summary>
/// BOARDS AND THE TIMES OF A SERMON OVER MCP (2026-12-27, documentation/MCP.md). The browser puts the cards, issues and boards of a base
/// (<c>cogita/boards/boardsForAi.ts</c>) and what is said when (<c>scriptorium/sermons/passages/passagesForAi.ts</c>) into the snapshots;
/// here they are only filtered and joined: which card was said in which sermon, from when to when. Read-only.
/// </summary>
public sealed partial class AiMcpTools
{
    /// <summary>How many characters of rows one answer carries at most.</summary>
    private const int BoardsBudget = 60_000;
    /// <summary>How many places of one card are listed; the rest is counted.</summary>
    private const int PlacesPerRow = 12;

    public sealed record BoardsResult(
        string CollectionId, string Collection, string? SnapshotMadeAt, bool SnapshotCurrent, JsonObject Counts,
        int Total, int Offset, int? NextOffset, JsonArray Rows, JsonObject Sermons, JsonArray Templates, string Note);
    public sealed record CuesResult(string Delivery, string? Title, int Total, int? NextFrom, IReadOnlyList<string> Lines, string Note);

    private static string Low(string? s) => (s ?? "").Trim().ToLowerInvariant();
    private static double? Num(JsonObject o, string key) => o[key] is JsonValue v && v.TryGetValue<double>(out var n) ? n : null;
    /// <summary>[id, role] → its two words.</summary>
    private static (string First, string Second) Pair(JsonNode? n) => n is JsonArray { Count: > 0 } a ? (Low(Text(a[0])), a.Count > 1 ? Text(a[1]) ?? "" : "") : ("", "");
    private static string? Text(JsonNode? n) => n is JsonValue v && v.TryGetValue<string>(out var s) ? s : null;

    /// <summary>The cards, issues and boards of a base, with the places where they were said — pure, so it can be tested.</summary>
    public static BoardsResult BoardsOf(IReadOnlyList<AiAccess.Snapshot> parts, string? collection, string? show, string? query, string? issue, int offset)
    {
        var bases = parts.Where(p => p.Part == "knowledge" && p.Setup.ValueKind == JsonValueKind.Object && p.Setup.TryGetProperty("boards", out var b) && b.ValueKind == JsonValueKind.Object).ToList();
        if (!string.IsNullOrWhiteSpace(collection))
        {
            var wanted = collection.Trim();
            bases = bases.Where(x => string.Equals(Ids.ToText(x.LibraryId), wanted, StringComparison.OrdinalIgnoreCase) || AiAccess.Fold(x.Name) == AiAccess.Fold(wanted)
                || (x.Handle is string h && wanted.TrimStart('@').ToLowerInvariant() == h)).ToList();
        }
        if (bases.Count == 0)
            throw new McpException("not_found: no shared knowledge base here has boards, cards or issues yet. A new base for them starts from the scheme \"scheme-boards\" (get_import_format guide-boards). A snapshot is rebuilt right after an import and when the owner opens the base in Recreatio.");
        if (bases.Count > 1)
            throw new McpException($"ambiguous: several knowledge bases have boards — give collection: {string.Join(", ", bases.Select(x => $"„{x.Name}” ({Ids.ToText(x.LibraryId)})"))}.");
        var from = bases[0];
        var short_ = JsonNode.Parse(from.Setup.GetProperty("boards").GetRawText()) as JsonObject ?? [];
        var course = from.Setup.TryGetProperty("course", out var c) && c.ValueKind == JsonValueKind.Object && c.TryGetProperty("boards", out var list) && list.ValueKind == JsonValueKind.Array
            ? (JsonNode.Parse(list.GetRawText()) as JsonArray ?? []).OfType<JsonObject>().ToList() : [];

        /* names ↔ ids */
        var idOf = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
        foreach (var key in new[] { "issues", "cards", "boards" })
            foreach (var row in Arr(short_, key).OfType<JsonObject>())
                if (S(row, "ref") is string r && S(row, "id") is string id) { idOf[r] = Low(id); idOf[id] = Low(id); }
        string? Of(string? name) => name is null ? null : idOf.TryGetValue(name, out var id) ? id : null;

        /* what lies on which board: item → card or board, also through „inside” */
        var boards = course.Where(b => b["template"] is null).Select(b => (Row: b, Id: Of(S(b, "ref")) ?? Low(S(b, "id")))).Where(b => b.Id.Length > 0).ToList();
        var items = new Dictionary<string, Dictionary<string, JsonObject>>();
        foreach (var (row, id) in boards)
            items[id] = Arr(row, "items").OfType<JsonObject>().Where(i => S(i, "id") is not null).GroupBy(i => S(i, "id")!).ToDictionary(g => g.Key, g => g.First());
        IEnumerable<string> Targets(string board, string item)
        {
            if (!items.TryGetValue(board, out var on)) yield break;
            var bits = item.Split('/', 2);
            if (!on.TryGetValue(bits[0], out var x)) yield break;
            if (Of(S(x, "card")) is string card) yield return card;
            if (Of(S(x, "board")) is not string child) yield break;
            yield return child;
            if (bits.Length < 2) yield break;
            var inner = x["inside"] is JsonObject inside ? Arr(inside, "items").OfType<JsonObject>().FirstOrDefault(i => S(i, "id") == bits[1]) : null;
            foreach (var t in Targets(child, inner is null ? bits[1] : S(inner, "of") ?? bits[1])) yield return t;
        }

        /* where each of them is said */
        var said = new Dictionary<string, List<JsonObject>>();
        var sermons = new Dictionary<string, JsonObject>();
        var writings = 0;
        foreach (var part in parts)
        {
            if (SermonBriefOf(part) is not JsonObject brief) continue;
            writings++;
            foreach (var d in Arr(brief, "spoken").OfType<JsonObject>())
            {
                var delivery = S(d, "delivery") ?? "";
                sermons[delivery] = new JsonObject(new[] { "sermon", "title", "date", "occasion", "audience", "cues", "boards", "issues" }.Where(k => d[k] is not null).Select(k => KeyValuePair.Create(k, d[k]?.DeepClone())));
                foreach (var p in Arr(d, "passages").OfType<JsonObject>())
                {
                    var hit = new HashSet<string>();
                    foreach (var on in Arr(p, "on")) { var (board, item) = Pair(on); if (board.Length == 0) continue; hit.Add(board); foreach (var t in Targets(board, item)) hit.Add(t); }
                    var roles = Arr(p, "issues").Select(Pair).Where(x => x.First.Length > 0).GroupBy(x => x.First).ToDictionary(g => g.Key, g => g.First().Second);
                    foreach (var id in roles.Keys) hit.Add(id);
                    foreach (var id in hit)
                    {
                        var place = new JsonObject { ["delivery"] = delivery, ["passage"] = S(p, "id"), ["from"] = Num(p, "from"), ["to"] = Num(p, "to") };
                        if (roles.TryGetValue(id, out var role)) place["role"] = role;
                        if (S(p, "state") is string state) place["state"] = state;
                        if (!said.TryGetValue(id, out var places)) said[id] = places = [];
                        places.Add(place);
                    }
                }
            }
        }

        var what = Low(show);
        if (what is not ("" or "all" or "issues" or "cards" or "boards")) throw new McpException("invalid: show is all, issues, cards or boards.");
        string? about = null;
        if (!string.IsNullOrWhiteSpace(issue))
        {
            var fold = AiAccess.Fold(issue.Trim().TrimStart('@'));
            var hits = Arr(short_, "issues").OfType<JsonObject>().Where(i => Low(S(i, "id")) == Low(issue) || AiAccess.Fold(S(i, "ref")?.TrimStart('@')) == fold).ToList();
            if (hits.Count == 0) hits = Arr(short_, "issues").OfType<JsonObject>().Where(i => AiAccess.Fold(S(i, "name")).Contains(fold, StringComparison.Ordinal)).ToList();
            if (hits.Count != 1) throw new McpException($"{(hits.Count == 0 ? "not_found" : "ambiguous")}: issue „{issue}”. Read them with show = issues.");
            about = Low(S(hits[0], "id"));
        }
        var states = Arr(short_, "boards").OfType<JsonObject>().Where(b => S(b, "state") is not null).Select(b => Low(S(b, "id"))).ToHashSet();
        var aboutBoards = boards.Where(b => about is null || Arr(b.Row, "about").Any(a => Of(Text(a)) == about)).Select(b => b.Id).ToHashSet();
        var aboutCards = about is null ? null : aboutBoards.SelectMany(b => items[b].Values.Select(i => Of(S(i, "card")))).OfType<string>().ToHashSet();
        var words = AiAccess.Fold(query).Split(' ', StringSplitOptions.RemoveEmptyEntries);
        bool Fits(JsonObject row) { if (words.Length == 0) return true; var text = AiAccess.Fold(row.ToJsonString(Json)); return words.All(w => text.Contains(w, StringComparison.Ordinal)); }

        var rows = new List<JsonObject>();
        void Put(string type, JsonObject row, string id)
        {
            if (!Fits(row)) return;
            var one = new JsonObject { ["type"] = type };
            foreach (var (k, v) in row) if (k != "id") one[k] = v?.DeepClone();
            one["id"] = id;
            if (said.TryGetValue(id, out var places))
            {
                one["said"] = new JsonArray([.. places.Take(PlacesPerRow).Select(p => (JsonNode)p.DeepClone())]);
                if (places.Count > PlacesPerRow) one["saidTotal"] = places.Count;
            }
            rows.Add(one);
        }
        if (what is "" or "all" or "issues") foreach (var i in Arr(short_, "issues").OfType<JsonObject>()) if (about is null || Low(S(i, "id")) == about) Put("issue", i, Low(S(i, "id")));
        if (what is "" or "all" or "cards") foreach (var i in Arr(short_, "cards").OfType<JsonObject>()) if (aboutCards is null || aboutCards.Contains(Low(S(i, "id")))) Put("card", i, Low(S(i, "id")));
        if (what is "" or "all" or "boards")
            foreach (var (row, id) in boards.Where(b => aboutBoards.Contains(b.Id)))
            {
                var one = Clone(row);
                one.Remove("proposed");
                if (states.Contains(id)) one["state"] = "waits";
                Put("board", one, id);
            }

        if (offset < 0 || offset > rows.Count) throw new McpException("invalid_offset: offset must be between 0 and total.");
        var page = new JsonArray();
        var named = new JsonObject();
        var size = 0;
        foreach (var row in rows.Skip(offset))
        {
            size += row.ToJsonString(Json).Length;
            if (page.Count > 0 && size > BoardsBudget) break;
            foreach (var p in Arr(row, "said").OfType<JsonObject>())
                if (S(p, "delivery") is string d && !named.ContainsKey(d) && sermons.TryGetValue(d, out var facts)) { named[d] = facts.DeepClone(); size += 200; }
            page.Add(row);
        }
        int? next = offset + page.Count < rows.Count ? offset + page.Count : null;
        var templates = new JsonArray([.. course.Where(b => b["template"] is not null).Select(b => (JsonNode)Clone(b))]);
        return new(Ids.ToText(from.LibraryId), from.Name, from.MadeAt, from.Current,
            new JsonObject { ["issues"] = Arr(short_, "issues").Count, ["cards"] = Arr(short_, "cards").Count, ["boards"] = boards.Count, ["sermonsWithPassages"] = sermons.Count },
            rows.Count, offset, next, page, named, templates,
            (from.Current ? "" : "The snapshot is older than the base — say so before relying on it. ") +
            "Use what is there: name an existing card, issue or board by its ref instead of making a second one for the same thought. state = waits: the author has not accepted it yet. gap: a thought of the author is missing here — never fill it yourself. " +
            "said: from–to in seconds, delivery = a key of sermons. " +
            (writings == 0 ? "No Scriptorium is shared with this access, so where something was said is unknown. " : "") +
            "How to write: get_import_format guide-boards, for a sermon first guide-sermon; exact times: get_cues; then check_import.");
    }

    /// <summary>The exact cues of a recording between two times — pure, so it can be tested.</summary>
    public static CuesResult CuesOf(string id, string? title, string? cues, double from, double? to)
    {
        if (string.IsNullOrWhiteSpace(cues))
            throw new McpException("not_found: this delivery has no exact times (cues). They are kept when its subtitle file (VTT, SRT, Whisper JSON) is attached in Recreatio; ask the author for that file — with the transcript alone, passages have only the coarse times of its paragraphs.");
        var lines = new List<string>();
        var total = 0;
        var size = 0;
        int? next = null;
        foreach (var line in cues.Split('\n'))
        {
            var tab = line.IndexOf('\t');
            var bits = (tab < 0 ? line : line[..tab]).Split(' ');
            if (tab < 0 || bits.Length != 2 || !long.TryParse(bits[0], out var at) || !long.TryParse(bits[1], out var length)) continue;
            total++;
            if (next is not null || at + length <= from * 1000 || (to is double end && at >= end * 1000)) continue;
            size += line.Length;
            if (size > BoardsBudget && lines.Count > 0) { next = (int)(at / 1000); continue; }
            lines.Add(line);
        }
        return new(id, title, total, next, lines,
            "One line per cue: start and length in milliseconds, a tab, the words as they were recognised, and — when the file has them — after another tab the start of every word in milliseconds from the start of the cue. " +
            "The words may be misheard; the transcript (get_entry) holds the corrected ones. A passage takes its from and to from here, in seconds with decimals (guide-sermon). " +
            (next is int n ? $"Go on with from = {n}." : ""));
    }

    [McpServerTool(Name = "get_boards", Title = "Tablice — zagadnienia, myśli i gdzie padły", ReadOnly = true, Destructive = false, Idempotent = true, OpenWorld = false, UseStructuredContent = true)]
    [Description("The map of thoughts of a knowledge base, compact: its issues (questions people come with, with other words for them), its cards (one thought each, with role; gap = the author's thought is missing) and its boards (which cards and boards stand in which place, how they are connected), each with where it was said (sermon, from–to in seconds). Call it before preparing boards or the passages of a sermon, and read it whole (follow NextOffset) — a thought that exists already is used again, never made twice. A sermon with a recording or a VTT: read guide-sermon first, then guide-boards (get_import_format). Read-only.")]
    public static async Task<BoardsResult> GetBoards(
        IHttpContextAccessor http, Db db, IConfiguration config,
        [Description("Knowledge base: id, name or handle; empty when only one has boards.")] string? collection = null,
        [Description("all (default), issues, cards or boards.")] string? show = null,
        [Description("Words that must occur (in names, explanations, aliases, labels).")] string? query = null,
        [Description("Only what belongs to this issue: its ref (@…), id or words of its question.")] string? issue = null,
        [Description("NextOffset of the answer before.")] int offset = 0,
        CancellationToken cancellationToken = default)
    {
        using var o = await OpenAsync(http, db, config, cancellationToken);
        return BoardsOf(o.Parts, collection, show, query, issue, offset);
    }

    [McpServerTool(Name = "get_cues", Title = "Dokładne czasy nagrania", ReadOnly = true, Destructive = false, Idempotent = true, OpenWorld = false, UseStructuredContent = true)]
    [Description("The exact times of a recording: every cue of its subtitle file with start and length in milliseconds, and the start of every word when the file has it. Needed for the passages of a sermon (from–to). Which deliveries have them: get_sermons, get_boards (cues: true). A long recording comes in pieces: go on with from = NextFrom. Read-only.")]
    public static async Task<CuesResult> GetCues(
        IHttpContextAccessor http, Db db, IConfiguration config,
        [Description("Id or key of the delivery (get_sermons: deliveries).")] string delivery,
        [Description("From this second.")] double from = 0,
        [Description("Up to this second; empty: to the end.")] double? to = null,
        CancellationToken cancellationToken = default)
    {
        using var o = await OpenAsync(http, db, config, cancellationToken);
        var item = Find(o, delivery);
        return CuesOf(item.Id, item.Title, item.Data.ValueKind == JsonValueKind.Object && item.Data.TryGetProperty("cues", out var c) && c.ValueKind == JsonValueKind.String ? c.GetString() : null, from, to);
    }

    /// <summary>The data of an entry for an answer: the exact times of a recording are as long as the sermon itself, so only how many there are.</summary>
    private static JsonObject DataOf(JsonElement e)
    {
        var o = ObjectOf(e);
        if (o["cues"] is JsonValue v && v.TryGetValue<string>(out var s)) o["cues"] = $"({s.Count(ch => ch == '\n') + 1} cues — get_cues)";
        return o;
    }
}
