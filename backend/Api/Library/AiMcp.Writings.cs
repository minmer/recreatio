using System.ComponentModel;
using System.Text.Json.Nodes;
using Kernel;
using ModelContextProtocol;
using ModelContextProtocol.Server;

namespace Api;

/// <summary>
/// THE WHOLE ARCHIVE OVER MCP (2026-12-23, documentation/SCRIPTORIUM.md). The browser computes it with the app's own code
/// (<c>scriptorium/sermons/sermonBrief.ts</c>) into the snapshot part <c>sermons</c>: <c>writings</c> (every text that is not a
/// building block), <c>projects</c> (with strands and picture), <c>stations</c> (places of service) and <c>blocks</c> (each with
/// its uses: per sermon the include point, skip and order; per delivery each block point said / short / skipped with its
/// stretch in seconds; repeat hints). Here it is only filtered — pure, so it can be checked without a service.
/// <c>get_sermons</c> stays as it was and gains the same facts per sermon.
/// </summary>
public sealed partial class AiMcpTools
{
    public sealed record WritingsResult(
        string CollectionId, string Collection, string? SnapshotMadeAt, bool SnapshotCurrent,
        int Total, int Offset, int? NextOffset, JsonArray Writings, JsonArray Projects, JsonArray Stations, JsonArray StationOverlaps,
        JsonArray Kinds, bool PublicationsKnown, string Note);

    public sealed record BlockUsageResult(
        string CollectionId, string Collection, string? SnapshotMadeAt, bool SnapshotCurrent,
        int Total, int Offset, int? NextOffset, JsonArray Blocks, JsonObject? Block, string Note);

    /// <summary>What is published, by the id of the original (the newest edition counts) — from the public Scriptorium in this access.</summary>
    private static (Dictionary<string, (string At, string In)> Published, int Holders) PublishedOf(IEnumerable<(AiAccess.Snapshot Part, JsonObject Brief)> all)
    {
        var published = new Dictionary<string, (string At, string In)>(StringComparer.OrdinalIgnoreCase);
        var holders = 0;
        foreach (var (part, brief) in all)
        {
            var list = Arr(brief, "published");
            if (list.Count > 0) holders++;
            foreach (var p in list.OfType<JsonObject>())
                if (S(p, "source") is string source && (!published.TryGetValue(source, out var was) || string.CompareOrdinal(was.At, S(p, "at") ?? "") < 0))
                    published[source] = (S(p, "at") ?? "", part.Name);
        }
        return (published, holders);
    }

    private static void MarkPublic(JsonObject o, Dictionary<string, (string At, string In)> published, int holders)
    {
        if (S(o, "id") is not string id || !published.TryGetValue(id, out var p)) { if (holders > 0) o["public"] = false; return; }
        o["public"] = true;
        o["publishedAt"] = p.At;
        o["publishedIn"] = p.In;
        if (S(o, "updatedAt") is string updated && string.CompareOrdinal(updated, p.At) > 0) o["editedSincePublished"] = true;
    }

    /// <summary>
    /// The one Scriptorium whose archive is asked for: by id or name, else the one that holds it. <paramref name="tiers"/> go from
    /// the strongest claim (e.g. non-empty <c>blocks</c>) to the weakest (an old snapshot with only sermons); the first tier any
    /// Scriptorium meets decides, and within it the own Scriptoria come before the public one (the holder of <c>published</c>), so
    /// the public Scriptorium in the same access — every new snapshot carries empty archive lists — never makes it ambiguous.
    /// </summary>
    private static (AiAccess.Snapshot Part, JsonObject Brief, List<(AiAccess.Snapshot Part, JsonObject Brief)> All) ArchiveOf(IReadOnlyList<AiAccess.Snapshot> parts, string? collection, string what, params Func<JsonObject, bool>[] tiers)
    {
        var all = parts.Select(p => (Part: p, Brief: SermonBriefOf(p))).Where(x => x.Brief is not null).Select(x => (x.Part, Brief: x.Brief!)).ToList();
        var pool = all.Where(x => tiers.Any(t => t(x.Brief))).ToList();
        if (!string.IsNullOrWhiteSpace(collection))
        {
            var wanted = collection.Trim();
            pool = pool.Where(x => string.Equals(Ids.ToText(x.Part.LibraryId), wanted, StringComparison.OrdinalIgnoreCase) || AiAccess.Fold(x.Part.Name) == AiAccess.Fold(wanted)).ToList();
        }
        if (pool.Count == 0)
            throw new McpException($"not_found: no shared Scriptorium here holds {what}. See list_collections; a snapshot is rebuilt right after an import and when the owner opens the Scriptorium in Recreatio.");
        var own = pool;
        foreach (var tier in tiers)
        {
            var meet = pool.Where(x => tier(x.Brief)).ToList();
            if (meet.Count == 0) continue;
            var notPublic = meet.Where(x => Arr(x.Brief, "published").Count == 0).ToList();
            own = notPublic.Count > 0 ? notPublic : meet;
            break;
        }
        if (own.Count > 1)
            throw new McpException($"ambiguous: several Scriptoria hold {what} — give collection: {string.Join(", ", own.Select(x => $"„{x.Part.Name}” ({Ids.ToText(x.Part.LibraryId)})"))}.");
        return (own[0].Part, own[0].Brief, all);
    }

    /// <summary>The snapshot's own word on what it left out (a big archive is cut to a budget in the browser).</summary>
    private static string CutNote(JsonObject doc, string list, string totalKey, string what)
    {
        var total = doc[totalKey] is JsonValue v && v.TryGetValue<int>(out var n) ? n : (int?)null;
        var cutHere = total is int t && t > Arr(doc, list).Count;
        if (!cutHere && !Flag(doc, "truncated")) return "";
        return cutHere
            ? $"The snapshot holds {Arr(doc, list).Count} of {total} {what} (cut to a size budget: the newest / most used first) — Total counts only those held; find the rest with search_entries. "
            : "The snapshot cut some long lists (uses, deliveries, points, places) to a size budget — read the texts themselves with get_entry. ";
    }

    private static IEnumerable<string> Words(JsonObject o, string key) => Arr(o, key).Select(x => x is JsonValue v && v.TryGetValue<string>(out var s) ? s : null).OfType<string>();
    private static bool Flag(JsonObject? o, string key) => o?[key] is JsonValue v && v.TryGetValue<bool>(out var b) && b;

    /// <summary>A snapshot from before 2026-12-23 has no <c>writings</c>: its sermons stand in for them (and the note says so).</summary>
    private static List<JsonObject> WritingsIn(JsonObject brief, out bool old)
    {
        old = brief["writings"] is not JsonArray;
        if (!old) return Arr(brief, "writings").OfType<JsonObject>().ToList();
        return Arr(brief, "sermons").OfType<JsonObject>().Select(s =>
        {
            var o = new JsonObject { ["id"] = S(s, "id"), ["title"] = S(s, "title"), ["sermon"] = true };
            foreach (var key in new[] { "key", "date", "place", "kinds", "in", "updatedAt" }) if (s[key] is JsonNode n) o[key] = n.DeepClone();
            return o;
        }).ToList();
    }

    private static bool WritingMatches(JsonObject w, string[] words)
    {
        var text = AiAccess.Fold(string.Join(' ', new[] { "title", "key", "date", "place", "summary", "textType", "fictionNote", "lang" }.Select(k => S(w, k))
            .Concat(Words(w, "kinds")).Concat(Words(w, "strands"))
            .Concat(Arr(w, "in").OfType<JsonObject>().SelectMany(p => new[] { S(p, "structure"), S(p, "nodeTitle"), S(p, "position") }))
            .Append(S(w["project"] as JsonObject, "title")).Append(S(w["station"] as JsonObject, "name"))));
        return words.All(x => text.Contains(x, StringComparison.Ordinal));
    }

    /// <summary>A project by id, key or title (exactly one).</summary>
    private static JsonObject ProjectOf(List<JsonObject> projects, string project)
    {
        var wanted = project.Trim().TrimStart('@');
        var hits = projects.Where(p => string.Equals(S(p, "id"), wanted, StringComparison.OrdinalIgnoreCase) || string.Equals(S(p, "key"), wanted, StringComparison.OrdinalIgnoreCase)).ToList();
        if (hits.Count == 0) hits = projects.Where(p => AiAccess.Fold(S(p, "title")) == AiAccess.Fold(wanted)).ToList();
        if (hits.Count == 0) hits = projects.Where(p => AiAccess.Fold(S(p, "title")).Contains(AiAccess.Fold(wanted), StringComparison.Ordinal)).ToList();
        if (hits.Count == 1) return hits[0];
        throw new McpException($"{(hits.Count == 0 ? "not_found" : "ambiguous")}: project „{project}”. Projects: {string.Join(", ", (hits.Count == 0 ? projects : hits).Take(60).Select(p => $"„{S(p, "title")}” ({S(p, "id")})"))}.");
    }

    /// <summary>Every writing of a Scriptorium, filtered — pure, so it can be checked.</summary>
    public static WritingsResult WritingsOf(IReadOnlyList<AiAccess.Snapshot> parts, string? collection, string? kind, string? project, string? strand, string? lang, string? origin, string? query, int offset, int limit)
    {
        var (from, doc, all) = ArchiveOf(parts, collection, "writings", b => Arr(b, "writings").Count > 0, b => Arr(b, "sermons").Count > 0);
        var (published, holders) = PublishedOf(all);
        var writings = WritingsIn(doc, out var old);
        var projects = Arr(doc, "projects").OfType<JsonObject>().ToList();

        string? projectId = null;
        if (!string.IsNullOrWhiteSpace(project))
        {
            /* An old snapshot knows only the sermon structures. */
            var pool = projects.Count > 0 ? projects : Arr(doc, "structures").OfType<JsonObject>().ToList();
            var chosen = ProjectOf(pool, project);
            projectId = S(chosen, "id");
            projects = [chosen];
        }

        var wantedKind = kind?.Trim();
        var words = AiAccess.Fold(query).Split(' ', StringSplitOptions.RemoveEmptyEntries);
        var rows = writings.Where(w =>
            (string.IsNullOrWhiteSpace(wantedKind)
                || (string.Equals(wantedKind, "sermon", StringComparison.OrdinalIgnoreCase) && Flag(w, "sermon"))
                || Words(w, "kinds").Any(k => string.Equals(k, wantedKind, StringComparison.OrdinalIgnoreCase))
                || AiAccess.Fold(S(w, "textType")) == AiAccess.Fold(wantedKind))
            && (projectId is null || string.Equals(S(w["project"] as JsonObject, "id"), projectId, StringComparison.OrdinalIgnoreCase)
                || Arr(w, "in").OfType<JsonObject>().Any(p => string.Equals(S(p, "project"), projectId, StringComparison.OrdinalIgnoreCase)))
            && (string.IsNullOrWhiteSpace(strand) || Words(w, "strands").Any(k => string.Equals(k, strand.Trim(), StringComparison.OrdinalIgnoreCase)))
            && (string.IsNullOrWhiteSpace(lang) || string.Equals(S(w, "lang"), lang.Trim(), StringComparison.OrdinalIgnoreCase))
            && (string.IsNullOrWhiteSpace(origin) || string.Equals(S(w, "origin") ?? "own", origin.Trim(), StringComparison.OrdinalIgnoreCase))
            && (words.Length == 0 || WritingMatches(w, words)))
            .OrderByDescending(w => S(w, "date") ?? "", StringComparer.Ordinal).ThenBy(w => S(w, "title") ?? "", StringComparer.Ordinal).ToList();
        if (offset < 0 || offset > rows.Count) throw new McpException("invalid_offset: offset must be between 0 and total.");
        var page = new JsonArray();
        foreach (var w in rows.Skip(offset).Take(Math.Clamp(limit, 1, 200))) { var one = Clone(w); MarkPublic(one, published, holders); page.Add(one); }
        int? next = offset + page.Count < rows.Count ? offset + page.Count : null;

        /* The words in use: kinds and text types over the whole archive, the most used first. */
        var kinds = new JsonArray();
        foreach (var g in writings.SelectMany(w => Words(w, "kinds").Concat(S(w, "textType") is string t ? new[] { t } : Array.Empty<string>()))
            .GroupBy(k => k, StringComparer.OrdinalIgnoreCase).OrderByDescending(g => g.Count()).ThenBy(g => g.Key, StringComparer.Ordinal))
            kinds.Add(new JsonObject { ["word"] = g.Key, ["count"] = g.Count() });

        var overlaps = new JsonArray();
        foreach (var pair in Arr(doc, "stationOverlaps")) overlaps.Add(pair?.DeepClone());
        return new(Ids.ToText(from.LibraryId), from.Name, from.MadeAt, from.Current, rows.Count, offset, next, page,
            new JsonArray(projects.Select(p => (JsonNode)Clone(p)).ToArray()),
            new JsonArray(Arr(doc, "stations").OfType<JsonObject>().Select(s => (JsonNode)Clone(s)).ToArray()), overlaps, kinds, holders > 0,
            (from.Current ? "" : "The snapshot is older than the Scriptorium — say so before relying on it. ") +
            (old ? "This snapshot is from before the whole archive (2026-12-23): only sermons are listed, without stations, strands or origin — ask the owner to open the Scriptorium in Recreatio so it is rebuilt. " : "") +
            CutNote(doc, "writings", "writingsTotal", "writings") +
            "A writing without its own place shows the place of service (station) of its date with placeDerived = true — derived, never stored; to set it, send \"place\" on the text or delivery. " +
            "origin: own (left out), adapted (his reworking; source says of what) or quoted (someone else's text kept for reference — never published, never propose publishing it). " +
            "fiction + fictionNote: the line readers see („… jest postacią literacką”). strands: the {strand=key} headings of the body; projects[].strands names them. " +
            "picture: where the shown picture hangs (text, node or project); package = still only a path in an import package. companions: materials with a role on the day (rozważanie, karta, obraz …). " +
            "Read a text in full with get_entry; building blocks and where they were said: get_block_usage. Propose changes as a „scriptorium” import (get_import_format scriptorium) — everything imported waits for the author's check; nothing here publishes. " +
            (holders > 0 ? "" : "Whether something is public is unknown: the public Scriptorium is not shared with this access."));
    }

    /// <summary>The building blocks of a Scriptorium, or one with its uses — pure, so it can be checked.</summary>
    public static BlockUsageResult BlockUsageOf(IReadOnlyList<AiAccess.Snapshot> parts, string? collection, string? block, string? query, int offset, int limit)
    {
        var (from, doc, _) = ArchiveOf(parts, collection, "building blocks", b => Arr(b, "blocks").Count > 0, b => Arr(b, "writings").Count > 0 || Arr(b, "sermons").Count > 0);
        var blocks = Arr(doc, "blocks").OfType<JsonObject>().ToList();
        var head = (from.Current ? "" : "The snapshot is older than the Scriptorium — say so before relying on it. ") +
            (doc["blocks"] is JsonArray ? "" : "This snapshot is from before building blocks (2026-12-23) — ask the owner to open the Scriptorium in Recreatio so it is rebuilt. ") +
            CutNote(doc, "blocks", "blocksTotal", "building blocks");
        limit = Math.Clamp(limit, 1, 200);

        if (string.IsNullOrWhiteSpace(block))
        {
            var words = AiAccess.Fold(query).Split(' ', StringSplitOptions.RemoveEmptyEntries);
            var rows = blocks.Where(b => words.Length == 0 || words.All(w => AiAccess.Fold(string.Join(' ', new[] { S(b, "title"), S(b, "key"), S(b, "summary") }
                .Concat(Words(b, "topics")).Concat(Arr(b, "points").OfType<JsonObject>().Select(p => S(p, "text"))))).Contains(w, StringComparison.Ordinal))).ToList();
            if (offset < 0 || offset > rows.Count) throw new McpException("invalid_offset: offset must be between 0 and total.");
            var list = new JsonArray();
            foreach (var b in rows.Skip(offset).Take(limit))
            {
                var one = new JsonObject();
                foreach (var key in new[] { "id", "key", "title", "summary", "topics", "about", "lang", "usedIn", "deliveries", "lastUsed" }) if (b[key] is JsonNode n) one[key] = n.DeepClone();
                one["points"] = Arr(b, "points").Count;
                one["repeats"] = Arr(b, "repeats").Count;
                list.Add(one);
            }
            int? next = offset + list.Count < rows.Count ? offset + list.Count : null;
            return new(Ids.ToText(from.LibraryId), from.Name, from.MadeAt, from.Current, rows.Count, offset, next, list, null,
                head + "Building blocks — how the author always explains something; the most used first (usedIn = sermons that include it, deliveries = times said). " +
                "Give block (id, @key or title) for its uses table. A block is a text with \"use\": \"block\"; a sermon's plan point takes it with {\"id\": \"z5\", \"include\": \"@key\", \"skip\": [...], \"order\": [...]}, and its points are then \"z5/t3\" in that sermon (coverage, board, notes).");
        }

        var wanted = block.Trim();
        var bare = wanted.TrimStart('@');
        var hits = blocks.Where(b => string.Equals(S(b, "id"), bare, StringComparison.OrdinalIgnoreCase) || string.Equals(S(b, "key"), bare, StringComparison.OrdinalIgnoreCase)).ToList();
        if (hits.Count == 0) hits = blocks.Where(b => AiAccess.Fold(S(b, "title")) == AiAccess.Fold(bare)).ToList();
        if (hits.Count == 0) hits = blocks.Where(b => AiAccess.Fold(S(b, "title")).Contains(AiAccess.Fold(bare), StringComparison.Ordinal)).ToList();
        if (hits.Count != 1)
            throw new McpException($"{(hits.Count == 0 ? "not_found" : "ambiguous")}: building block „{block}”. Blocks: {string.Join(", ", (hits.Count == 0 ? blocks : hits).Take(60).Select(b => $"„{S(b, "title")}” ({S(b, "key") ?? S(b, "id")})"))}.");

        var chosen = Clone(hits[0]);
        var uses = Arr(hits[0], "uses").OfType<JsonObject>().OrderBy(u => S(u, "date") ?? "", StringComparer.Ordinal).ToList();
        if (offset < 0 || offset > uses.Count) throw new McpException("invalid_offset: offset must be between 0 and total.");
        var shown = new JsonArray();
        foreach (var u in uses.Skip(offset).Take(limit)) shown.Add(u.DeepClone());
        chosen["uses"] = shown;
        int? more = offset + shown.Count < uses.Count ? offset + shown.Count : null;
        var usesTotal = hits[0]["usesTotal"] is JsonValue ut && ut.TryGetValue<int>(out var nt) ? nt : uses.Count;
        var usesCut = usesTotal > uses.Count ? $"The snapshot holds {uses.Count} of the {usesTotal} uses of this block (cut to a size budget; usedIn and deliveries on the block count all). " : "";
        return new(Ids.ToText(from.LibraryId), from.Name, from.MadeAt, from.Current, uses.Count, offset, more, [], chosen,
            head + usesCut + "uses: one row per sermon (text) that includes this block, the oldest first — point = its include point in that sermon (\"z2/z5\" when it comes through another block, through = that block), skip = block points it leaves out, order = its own order, inBlock = the user is itself a block, leftOut = the whole include is skipped by an outer use. " +
            "deliveries[].points: one cell per block point (point = the id inside the block): state said | short | skipped (in that delivery) | left (left out by the sermon's plan) | open (taken, but no coverage recorded); at = the minute as written, from/to = the stretch in seconds of that delivery's recording (to missing = until the end), n = its place among the block's points in the spoken order; said = how many block points it said; whole = from the first to the end of the last spoken block point. points[].said (on the block) = how many deliveries said that point. " +
            "repeats: the app's repeat warning — text took the block and an earlier delivery (delivery, date, place) of another text (earlier) already said these points to the same listeners: why = place (same place, audiences fit), structure (the same retreat or series at another step) or audience (place unknown, same audience); within 12 months, inside one structure always; deliveries of one sermon and audience variants of one day are not repeats. derivations: texts the block grew from (basis) or into (derived). " +
            "To propose a new block from repeated passages, or to change what a sermon takes, write a „scriptorium” import (get_import_format scriptorium): the block as a text with \"use\": \"block\" and a plan, the sermon's point with include/skip/order. Read the block's or a sermon's full text with get_entry.");
    }

    /// <summary>2026-12-23 — what the archive knows of each sermon, added to a get_sermons row (place of service, origin, fiction, lang, strands, picture, companions).</summary>
    private static void AddArchiveFacts(JsonObject row, Dictionary<string, JsonObject> writings)
    {
        if (S(row, "id") is not string id || !writings.TryGetValue(id, out var w)) return;
        foreach (var key in new[] { "placeDerived", "station", "origin", "fiction", "fictionNote", "lang", "strands", "picture", "companions", "includes" })
            if (row[key] is null && w[key] is JsonNode n) row[key] = n.DeepClone();
        if (row["place"] is null && S(w, "place") is string place) row["place"] = place;
    }

    [McpServerTool(Name = "get_writings", Title = "Pisma — całe archiwum Skryptorium", ReadOnly = true, Destructive = false, Idempotent = true, OpenWorld = false, UseStructuredContent = true)]
    [Description("Every writing of the author's Scriptorium, of any kind — sermons, articles, devotions (Way of the Cross, adoration), meditations and booklet days, catecheses, interviews, cards — as the app sees them; building blocks are listed by get_block_usage. Per writing: title, kinds and text type, date, place — or the place of service (station) of its date, marked placeDerived — its place in a project (structure, booklet; node and position „Dzień 3/20”), origin (adapted with its source, quoted = someone else's text, never published), fiction (character | story) with the note readers see, lang, strands ({strand=key} sections of the body), where its picture comes from (text, node or project; package = file not attached yet), companions of its day (materials with a role: rozważanie, karta, obraz …), parallels (basis, derived, translation …), included blocks, counts (plan points, body words, deliveries, materials, open notes to improve) and whether it is public. Also every project with its strands and picture, the stations (places of service, with overlaps) and the kinds in use. Filter by kind (a kind word such as article, devotion, booklet, or a text type name, or \"sermon\"), project (id, key or title), strand key, lang, origin and words. Read-only; get_sermons stays for sermon details (shared parts, free places, what is missing).")]
    public static async Task<WritingsResult> GetWritings(
        IHttpContextAccessor http, Db db, IConfiguration config,
        [Description("Scriptorium id or name; empty when only one holds writings.")] string? collection = null,
        [Description("Only this kind: a kind word (sunday, retreat, article, devotion, meditation, catechesis, interview, booklet …), a text type name, or \"sermon\".")] string? kind = null,
        [Description("Only writings in this project (structure, booklet, work): id, key or title.")] string? project = null,
        [Description("Only writings with a section of this strand key (projects[].strands).")] string? strand = null,
        [Description("Only this language, e.g. \"pl\", \"de\".")] string? lang = null,
        [Description("Only this origin: own, adapted or quoted.")] string? origin = null,
        [Description("Words to find in title, date, place, station, summary, kinds, text type, structure and day, e.g. „Roraty 2024”, „Mistrzowice”.")] string? query = null,
        int offset = 0,
        [Description("1–200.")] int limit = 50,
        CancellationToken cancellationToken = default)
    {
        using var o = await OpenAsync(http, db, config, cancellationToken);
        return WritingsOf(o.Parts, collection, kind, project, strand, lang, origin, query, offset, limit);
    }

    [McpServerTool(Name = "get_block_usage", Title = "Klocki — gdzie i jak użyte", ReadOnly = true, Destructive = false, Idempotent = true, OpenWorld = false, UseStructuredContent = true)]
    [Description("Building blocks of the author's Scriptorium — how he always explains something (a text with use = block, e.g. a story told „nieraz”) — and where they were used. Without block: every block with its points count, how many sermons include it (usedIn), how many deliveries said it and when last, the most used first. With block (id, @key or title): the block's points and its uses table — one row per sermon that includes it (date, place or derived station, audience, place in a structure, the include point, skip and order), and per delivery of that sermon one cell per block point: said, short, skipped, left (out by the plan) or open (no coverage), with the minute and the stretch in the recording (from/to seconds); plus the app's repeat warnings (an earlier delivery of another sermon said these points to the same place, structure or audience) and what the block grew from or into. Use it before proposing a block from repeated passages, before including a block in a planned sermon (does it repeat for this parish?), or to see what was left out each time. Read-only.")]
    public static async Task<BlockUsageResult> GetBlockUsage(
        IHttpContextAccessor http, Db db, IConfiguration config,
        [Description("Scriptorium id or name; empty when only one holds writings.")] string? collection = null,
        [Description("The block: id, @key or (part of) its title. Empty: list all blocks.")] string? block = null,
        [Description("Without block: words to find in title, topics and points.")] string? query = null,
        int offset = 0,
        [Description("1–200 (blocks, or uses of the chosen block).")] int limit = 50,
        CancellationToken cancellationToken = default)
    {
        using var o = await OpenAsync(http, db, config, cancellationToken);
        return BlockUsageOf(o.Parts, collection, block, query, offset, limit);
    }
}
