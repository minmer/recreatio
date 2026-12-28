using System.ComponentModel;
using System.Text.Json;
using System.Text.Json.Nodes;
using Kernel;
using ModelContextProtocol;
using ModelContextProtocol.Server;

namespace Api;

/// <summary>
/// DIE KAZANIA ÜBER MCP (2026-12-20, documentation/SCRIPTORIUM.md). Der Browser rechnet sie mit dem Code der App
/// (<c>scriptorium/sermons/sermonBrief.ts</c>) in die Abschrift (<c>sermons</c>): Strukturen mit ihrem Gemeinsamen und den
/// Plätzen, Tags, was fehlt, und — im öffentlichen Skryptorium — was veröffentlicht ist. Hier wird gefiltert und das Private
/// mit dem Öffentlichen verbunden, soweit beide im selben Zugang liegen.
/// </summary>
public sealed partial class AiMcpTools
{
    public sealed record SermonsResult(
        string CollectionId, string Collection, string? SnapshotMadeAt, bool SnapshotCurrent,
        JsonArray Structures, JsonObject Vocabulary, int Total, int Offset, int? NextOffset, JsonArray Sermons, bool PublicationsKnown, string Note);

    private static JsonObject? SermonBriefOf(AiAccess.Snapshot part) =>
        part.Sermons.ValueKind == JsonValueKind.Object ? JsonNode.Parse(part.Sermons.GetRawText()) as JsonObject : null;

    /// <summary>Die Kazania eines Skryptorium, gefiltert — rein, darum prüfbar.</summary>
    public static SermonsResult SermonsOf(IReadOnlyList<AiAccess.Snapshot> parts, string? collection, string? structure, string? query, string? missing, int offset, int limit)
    {
        var all = parts.Select(p => (Part: p, Brief: SermonBriefOf(p))).Where(x => x.Brief is not null).Select(x => (x.Part, Brief: x.Brief!)).ToList();
        /* Was veröffentlicht ist, steht im öffentlichen Skryptorium — bei der Kennung des Originals; die jüngste Fassung gilt. */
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

        var own = all.Where(x => Arr(x.Brief, "sermons").Count > 0 || Arr(x.Brief, "structures").Count > 0).ToList();
        if (!string.IsNullOrWhiteSpace(collection))
        {
            var wanted = collection.Trim();
            own = own.Where(x => string.Equals(Ids.ToText(x.Part.LibraryId), wanted, StringComparison.OrdinalIgnoreCase) || AiAccess.Fold(x.Part.Name) == AiAccess.Fold(wanted)).ToList();
        }
        if (own.Count == 0)
            throw new McpException("not_found: no shared Scriptorium here holds sermons. See list_collections; a snapshot is rebuilt right after an import and when the owner opens the Scriptorium in Recreatio.");
        if (own.Count > 1)
            throw new McpException($"ambiguous: several Scriptoria hold sermons — give collection: {string.Join(", ", own.Select(x => $"„{x.Part.Name}” ({Ids.ToText(x.Part.LibraryId)})"))}.");
        var (from, doc) = own[0];

        void Mark(JsonObject o)
        {
            if (S(o, "id") is not string id || !published.TryGetValue(id, out var p)) { if (holders > 0) o["public"] = false; return; }
            o["public"] = true;
            o["publishedAt"] = p.At;
            o["publishedIn"] = p.In;
            if (S(o, "updatedAt") is string updated && string.CompareOrdinal(updated, p.At) > 0) o["editedSincePublished"] = true;
        }

        var structures = Arr(doc, "structures").OfType<JsonObject>().Select(Clone).ToList();
        string? structureId = null;
        if (!string.IsNullOrWhiteSpace(structure))
        {
            var wanted = structure.Trim().TrimStart('@');
            var hits = structures.Where(s => string.Equals(S(s, "id"), wanted, StringComparison.OrdinalIgnoreCase) || string.Equals(S(s, "key"), wanted, StringComparison.OrdinalIgnoreCase)).ToList();
            if (hits.Count == 0) hits = structures.Where(s => AiAccess.Fold(S(s, "title")).Contains(AiAccess.Fold(wanted), StringComparison.Ordinal)).ToList();
            if (hits.Count != 1)
                throw new McpException($"{(hits.Count == 0 ? "not_found" : "ambiguous")}: structure „{structure}”. Structures: {string.Join(", ", (hits.Count == 0 ? structures : hits).Select(s => $"„{S(s, "title")}” ({S(s, "id")})"))}.");
            structures = hits;
            structureId = S(hits[0], "id");
        }
        /* Ohne gewählte Struktur: die Übersicht (Gemeinsames ja, Plätze nur als Zahl) — hundert Plätze je Roraty füllten sonst jede Antwort. */
        foreach (var s in structures)
        {
            Mark(s);
            if (structureId is not null) continue;
            var places = Arr(s, "places");
            var free = places.OfType<JsonObject>().Count(p => p["free"] is not null);
            s["placesTotal"] = places.Count;
            s["placesFree"] = free;
            var kept = new JsonArray();
            foreach (var p in places.OfType<JsonObject>().Where(p => p["free"] is not null).Take(40)) kept.Add(p.DeepClone());
            s["places"] = kept;
        }

        var words = AiAccess.Fold(query).Split(' ', StringSplitOptions.RemoveEmptyEntries);
        var rows = Arr(doc, "sermons").OfType<JsonObject>().Where(s =>
            (structureId is null || Arr(s, "in").OfType<JsonObject>().Any(p => string.Equals(S(p, "project"), structureId, StringComparison.OrdinalIgnoreCase)))
            && (string.IsNullOrWhiteSpace(missing) || Arr(s, "missing").Any(m => string.Equals(m?.GetValue<string>(), missing.Trim(), StringComparison.OrdinalIgnoreCase)))
            && (words.Length == 0 || Matches(s, words))).ToList();
        if (offset < 0 || offset > rows.Count) throw new McpException("invalid_offset: offset must be between 0 and total.");
        /* 2026-12-23 — what the whole archive knows of each sermon (station, origin, fiction, lang, strands, picture, companions). */
        var archive = Arr(doc, "writings").OfType<JsonObject>().Where(w => S(w, "id") is not null).GroupBy(w => S(w, "id")!, StringComparer.OrdinalIgnoreCase).ToDictionary(g => g.Key, g => g.First(), StringComparer.OrdinalIgnoreCase);
        var page = new JsonArray();
        foreach (var s in rows.Skip(offset).Take(Math.Clamp(limit, 1, 100))) { var one = Clone(s); Mark(one); AddArchiveFacts(one, archive); page.Add(one); }
        int? next = offset + page.Count < rows.Count ? offset + page.Count : null;
        return new(Ids.ToText(from.LibraryId), from.Name, from.MadeAt, from.Current, new JsonArray(structures.Select(s => (JsonNode)s).ToArray()),
            doc["vocabulary"] is JsonObject v ? Clone(v) : [], rows.Count, offset, next, page, holders > 0,
            (from.Current ? "" : "The snapshot is older than the Scriptorium — say so before relying on it. ") +
            "What several sermons share stands once in structures[].shared (id = the project or node that holds it) — change it there, never in a sermon. " +
            "Propose with the import format „scriptorium” (get_import_format): use these ids, the words of vocabulary, and a free place (places[].node) by sending that node with „text”. " +
            "Everything an import brings waits for the author's check (unchecked); nothing here publishes — the author does that in Scriptorium → Kazania → Publikacja. " +
            "Read a transcript or a Konspekt in full with get_entry. " +
            (holders > 0 ? "" : "Whether something is public is unknown: the public Scriptorium is not shared with this access."));
    }

    private static bool Matches(JsonObject s, string[] words)
    {
        var text = AiAccess.Fold(string.Join(' ', new[] { "title", "date", "occasion", "place", "litDay", "litDayName", "readings" }.Select(k => S(s, k))
            .Concat(new[] { "kinds", "audience", "topics" }.SelectMany(k => Arr(s, k).Select(x => x?.GetValue<string>())))
            .Concat(Arr(s, "in").OfType<JsonObject>().Select(p => S(p, "structure")))));
        return words.All(w => text.Contains(w, StringComparison.Ordinal));
    }

    [McpServerTool(Name = "get_sermons", Title = "Kazania — struktury, tagi, braki", ReadOnly = true, Destructive = false, Idempotent = true, OpenWorld = false, UseStructuredContent = true)]
    [Description("The author's sermons as the app sees them — read this before proposing a description, tags or a place. A sermon with a recording or a VTT: read guide-sermon first, then guide-boards (get_import_format). Structures (retreats, Roraty, series) with what is shared once on the whole or on a day (introduction, outline = konspekt, readings, characters/symbols/terms, materials) and their places (node, position such as „Dzień 3/5”, audience variant, the sermon there or free); with structure: all places of that one, without: the free ones. Sermons with date, kind and occasion, audience, topics, liturgical day and cycle, readings, their place, deliveries (recording, transcript length, corrections, and contextNotes: words easily misused that carry a note — not mistakes, counted apart), what is missing, what an earlier import proposed and the author has not checked yet (unchecked), and whether it is public (public, publishedAt, editedSincePublished — when the public Scriptorium is shared too). Vocabulary: the kinds, audiences and topics already in use. Filter by words (title, day, readings, tags) or by what is missing. Each sermon also carries what the archive knows of it: the place of service of its date when it has no place (station, placeDerived), origin, fiction, lang, strands, picture, companions of its day and the building blocks it includes. Other kinds of texts (articles, devotions, booklet days …): get_writings; building blocks and where they were said: get_block_usage. Read-only; changes go through the author's import.")]
    public static async Task<SermonsResult> GetSermons(
        IHttpContextAccessor http, Db db, IConfiguration config,
        [Description("Scriptorium id or name; empty when only one holds sermons.")] string? collection = null,
        [Description("Only this structure: id, key or title.")] string? structure = null,
        [Description("Words to find in title, date, occasion, liturgical day, readings, tags and structure, e.g. „J 6”, „Advent”, „youth”.")] string? query = null,
        [Description("Only sermons that lack this: recording, konspekt, kinds, audience, day, readings — or unchecked.")] string? missing = null,
        int offset = 0,
        [Description("1–100.")] int limit = 50,
        CancellationToken cancellationToken = default)
    {
        using var o = await OpenAsync(http, db, config, cancellationToken);
        return SermonsOf(o.Parts, collection, structure, query, missing, offset, limit);
    }
}
