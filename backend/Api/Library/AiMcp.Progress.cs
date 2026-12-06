using System.ComponentModel;
using System.Text.Json.Nodes;
using ModelContextProtocol.Server;

namespace Api;

/// <summary>
/// 2026-12-06 (C49) — WO EIN WERK STEHT UND WAS ALS NÄCHSTES, und DIE QUELLEN EINES KNOTENS ZUM PRÜFEN. Beides aus der
/// Abschrift, die der Browser mit demselben Code wie die App rechnet (<c>workBrief.ts</c>: <c>workProgress</c>,
/// <c>workGuide</c>, <c>analysePassages</c>); hier wird nur ausgewählt, in Lesereihenfolge gebracht und in Seiten geteilt.
/// Die Quellen werden auf die Bibliothek dieses Zugangs aufgelöst (Kennung des Werks, Stelle, voller Text ja/nein), damit
/// die KI selbst <c>read_text</c> / <c>search_text</c> aufruft, vergleicht und im Import nur VORSCHLÄGT (<c>proposal</c>) —
/// das Urteil bleibt beim Autor.
/// </summary>
public sealed partial class AiMcpTools
{
    public sealed record WorkProgressResult(
        string ProjectId, string Title, string Path, JsonObject Whole, JsonObject Counts, JsonArray Levels, JsonArray Recent,
        JsonObject? Guide, JsonObject Open, JsonArray Nodes, int NodesTotal, int Offset, int? NextOffset, string Note);

    public sealed record WorkSourcesResult(
        string ProjectId, string Path, string? NodeId, string? Number, string Title, JsonArray Passages, JsonArray NodeSources,
        JsonArray Inherited, JsonArray WholeSources, JsonObject Counts, string Note);

    private const int MaxProgressNodes = 300;

    private static readonly string[] DoneStates = ["accepted", "written", "read"];
    private static readonly string[] WorkingStates = ["proposed", "discussion", "again", "changed", "remove"];

    [McpServerTool(Name = "get_work_progress", Title = "Dzieło — gdzie jesteśmy", ReadOnly = true, Destructive = false, Idempotent = true, OpenWorld = false, UseStructuredContent = true)]
    [Description("CALL THIS FIRST when you start or resume work on a work (a Scriptorium project): where it stands and where to continue — exactly what the app's overview and guide show. The whole (state, stage, balance done / working / open, active or resting, last change), counts per node state (notStarted, proposed, discussion = to revise, again = done but the author is not satisfied, accepted, changed = changed after acceptance, written = has prose, read = the author read this version, remove), the balance per level, the recent activity (newest first, with number and title — \"we last worked on …\"), what is open (units in discussion / again / changed, open author notes, must-findings, passages not supported / contradicted / stale / waiting proposals) and the guide's next step (action such as describeWhole, reviewLevel, planBelow, writeText, readText, answerNotes, reviseAgain, checkSources, fixFindings, with the node, its number and title) plus up to three further steps. Then the nodes in reading order, paged (state, stage, active, last change, words, read, balance of the branch, passages), filterable by state, by group (done / working / open) or active / resting. Say to the author where you continue and why before writing anything.")]
    public static async Task<WorkProgressResult> GetWorkProgress(
        IHttpContextAccessor http, Db db, IConfiguration config,
        [Description("Project id, key or title; empty when only one work is shared.")] string? project = null,
        [Description("Path (edition) key or name for the reading order; empty: the first.")] string? path = null,
        [Description("Only nodes in this state (notStarted, proposed, discussion, again, accepted, changed, written, read, remove), group (done, working, open) or active / resting; empty: all.")] string? state = null,
        [Description("How many nodes to skip.")] int offset = 0,
        [Description("Nodes per page, 1–300 (default 100).")] int limit = 100,
        CancellationToken cancellationToken = default)
    {
        using var o = await OpenAsync(http, db, config, cancellationToken);
        return ProgressOf(FindWork(o.Parts, project), path, state, offset, limit);
    }

    [McpServerTool(Name = "get_work_sources", Title = "Dzieło — źródła węzła do sprawdzenia", ReadOnly = true, Destructive = false, Idempotent = true, OpenWorld = false, UseStructuredContent = true)]
    [Description("The passages of one node of a work for checking against their sources: each passage (kind with its requirements, at = its exact words in the text, plan = a planned passage without words yet, says, the author's verdict and check state — confirmed / unsupported / contradicts / check / stale = changed since the verdict / open —, an AI proposal waiting) with every source reference resolved in this access: the Library entry (id, kind, title, collection), its work (workId, workTitle), the place (locator), whether a full text is readable (hasFullText, textId) — then call read_text(text = workId, locator = place) or search_text yourself, compare what the passage says with the source, and PROPOSE a verdict in the scriptorium import (the node's passages item with the same id: \"proposal\": confirmed | unsupported | contradicts | check, \"proposalNote\": why, with the quoted place). Never set verdict, verdictNote or verdictSig — the author decides; accepted units stay locked. Also the sources listed on the node, on the nodes above it and on the whole (a passage may cite only these when the work lists sources). Without node: the whole's sources.")]
    public static async Task<WorkSourcesResult> GetWorkSources(
        IHttpContextAccessor http, Db db, IConfiguration config,
        [Description("Project id, key or title; empty when only one work is shared.")] string? project = null,
        [Description("Node id, key, number on the path (e.g. \"2.3\") or title; empty: the whole.")] string? node = null,
        [Description("Path (edition) key or name for numbers; empty: the first.")] string? path = null,
        CancellationToken cancellationToken = default)
    {
        using var o = await OpenAsync(http, db, config, cancellationToken);
        return SourcesOf(FindWork(o.Parts, project), node, path, (id, work) => SourceInAccess(o, id, work));
    }

    /* -- Kerne (ohne Link prüfbar) ------------------------------------------------------------------ */

    private static bool True(JsonObject? o, string key) => o?[key] is JsonValue v && v.TryGetValue<bool>(out var b) && b;

    private static int OpenNotesOf(JsonObject n) =>
        Arr(n, "thread").OfType<JsonObject>().Count(x => !True(x, "done"));

    /// <summary>Der Zustand eines Knotens — aus der Abschrift; eine ältere (ohne <c>state</c>) aus Stufe, Text und Urteil.</summary>
    private static string StateOf(JsonObject n)
    {
        if (S(n, "state") is string s) return s;
        if (S(n, "review") == "remove") return "remove";
        if (True(n, "prose")) return "written";
        return S(n, "stage") switch
        {
            "accepted" => "accepted",
            "discussion" => "discussion",
            "changed" => "changed",
            "again" => "again",
            _ => S(n, "purpose") is null && S(n, "synopsis") is null && S(n, "review") is null ? "notStarted" : "proposed"
        };
    }

    /// <summary>Der Kern von <c>get_work_progress</c>.</summary>
    public static WorkProgressResult ProgressOf(WorkAt w, string? path, string? state, int offset, int limit)
    {
        var brief = w.Brief;
        var chosen = PathOf(brief, path);
        limit = Math.Clamp(limit, 1, MaxProgressNodes);
        offset = Math.Max(0, offset);
        var order = Arr(chosen, "order").Select(x => x?.GetValue<string>() ?? "").ToList();
        var numbers = Arr(chosen, "numbers").Select(x => x?.GetValue<string>() ?? "").ToList();
        string? NumberOf(string id) { var i = order.IndexOf(id); return i >= 0 && i < numbers.Count ? numbers[i] : null; }
        int Rank(JsonObject n) { var i = order.IndexOf(S(n, "id")!); return i < 0 ? int.MaxValue : i; }
        var nodes = Arr(brief, "nodes").OfType<JsonObject>().Where(n => S(n, "id") is not null).OrderBy(Rank).ToList();
        var byId = nodes.GroupBy(n => S(n, "id")!).ToDictionary(g => g.Key, g => g.First());
        var progress = brief["progress"] as JsonObject;

        /* Das Ganze, die Zahlen, die Ebenen — aus der Abschrift; ohne `progress` (ältere Abschrift) aus den Knoten gezählt. */
        var counts = progress?["counts"] is JsonObject c ? (JsonObject)c.DeepClone() : new JsonObject();
        if (progress is null) foreach (var n in nodes) { var s = StateOf(n); counts[s] = (I(counts, s) ?? 0) + 1; }
        var whole = progress?["whole"] is JsonObject wh ? (JsonObject)wh.DeepClone() : new JsonObject();
        if (brief["whole"] is JsonObject bw && S(bw, "stage") is string ws && whole["stage"] is null) whole["stage"] = ws;
        if (whole["balance"] is null)
        {
            int done = 0, working = 0, open = 0;
            foreach (var n in nodes) { var s = StateOf(n); if (DoneStates.Contains(s)) done++; else if (WorkingStates.Contains(s)) working++; else open++; }
            whole["balance"] = new JsonObject { ["done"] = done, ["working"] = working, ["open"] = open, ["total"] = nodes.Count };
        }
        var levels = progress?["levels"] is JsonArray lv ? (JsonArray)lv.DeepClone() : [];
        var recent = new JsonArray();
        foreach (var r in Arr(progress ?? [], "recent").OfType<JsonObject>())
        {
            var x = (JsonObject)r.DeepClone();
            if (S(r, "node") is string nid)
            {
                if (x["number"] is null && NumberOf(nid) is string num) x["number"] = num;
                if (byId.TryGetValue(nid, out var rn)) { x["title"] = S(rn, "title") ?? ""; x["state"] = StateOf(rn); }
            }
            recent.Add(x);
        }
        var guide = brief["guide"] is JsonObject g ? (JsonObject)g.DeepClone() : null;

        /* Was offen ist: Einheiten in Arbeit, Notizen des Autors, Befunde „must", Abschnitte. */
        JsonObject Brief(JsonObject n, string s)
        {
            var x = new JsonObject { ["id"] = S(n, "id"), ["title"] = S(n, "title") ?? "", ["state"] = s };
            if (NumberOf(S(n, "id")!) is string num) x["number"] = num;
            var notes = OpenNotesOf(n);
            if (notes > 0) x["openNotes"] = notes;
            return x;
        }
        var openNodes = nodes.Select(n => (n, s: StateOf(n))).Where(t => t.s is "discussion" or "again" or "changed" || OpenNotesOf(t.n) > 0).ToList();
        var findings = Arr(chosen, "findings");
        var (must, should, _) = Counts(findings);
        var open_ = new JsonObject
        {
            ["discussion"] = openNodes.Count(t => t.s == "discussion"),
            ["again"] = openNodes.Count(t => t.s == "again"),
            ["changed"] = openNodes.Count(t => t.s == "changed"),
            ["openNotes"] = nodes.Sum(OpenNotesOf),
            ["findingsMust"] = must,
            ["findingsShould"] = should,
            ["units"] = new JsonArray(openNodes.Take(30).Select(t => (JsonNode?)Brief(t.n, t.s)).ToArray())
        };
        if (brief["passages"] is JsonObject ps && ps["total"] is JsonObject total) open_["passages"] = total.DeepClone();

        /* Die Knoten in Lesereihenfolge, gefiltert, in Seiten. */
        var wanted = (state ?? "").Trim();
        bool Keep(JsonObject n)
        {
            var s = StateOf(n);
            return wanted.ToLowerInvariant() switch
            {
                "" => true,
                "done" => DoneStates.Contains(s),
                "working" => WorkingStates.Contains(s),
                "open" => s == "notStarted",
                "active" => True(n, "active"),
                "resting" => !True(n, "active"),
                _ => string.Equals(s, wanted, StringComparison.OrdinalIgnoreCase)
            };
        }
        var kept = nodes.Where(Keep).ToList();
        var page = kept.Skip(offset).Take(limit).Select(n =>
        {
            var s = StateOf(n);
            var x = new JsonObject { ["id"] = S(n, "id") };
            if (NumberOf(S(n, "id")!) is string num) x["number"] = num; else x["onPath"] = false;
            x["title"] = S(n, "title") ?? "";
            x["depth"] = I(n, "depth") ?? 0;
            if (S(n, "level") is string level) x["level"] = level;
            x["state"] = s;
            if (S(n, "stage") is string stage) x["stage"] = stage;
            if (True(n, "active")) x["active"] = true;
            if (S(n, "lastAt") is string at) x["lastAt"] = at;
            if (S(n, "lastWhat") is string what) x["lastWhat"] = what;
            if (I(n, "words") is int words && words > 0) x["words"] = words;
            if (True(n, "read")) x["read"] = true;
            var notes = OpenNotesOf(n);
            if (notes > 0) x["openNotes"] = notes;
            if (n["balance"] is JsonObject bal) x["balance"] = bal.DeepClone();
            var pass = Arr(n, "passages").Count;
            if (pass > 0) x["passages"] = pass;
            return (JsonNode?)x;
        }).ToArray();
        var next = offset + page.Length < kept.Count ? offset + page.Length : (int?)null;
        var stale = progress is null ? " This snapshot was built before the progress view: states are estimated from stages; the next rebuild gives the app's own." : "";
        return new WorkProgressResult(S(brief, "project")!, S(brief, "title") ?? "", S(chosen, "key") ?? "", whole, counts, levels, recent, guide, open_,
            new JsonArray(page), kept.Count, offset, next,
            $"{Note(w.From)}{stale} Say to the author where you continue (guide.next, or the most recent unit) before writing. Groups: done = accepted / written / read; working = proposed / discussion / again / changed / remove; open = notStarted. again = the author marked it done but not satisfied — ask what is missing.");
    }

    /// <summary>Eine Quelle in diesem Zugang: Eintrag der Bibliothek, sein Werk, ob ein voller Text lesbar ist.</summary>
    private static JsonObject? SourceInAccess(AiAccess.Opened o, string id, string? work)
    {
        var item = o.Get(id);
        if (item is null) return null;
        var workId = work ?? (item.Kind == "work" ? item.Id : null);
        var text = workId is null ? null : o.Text(workId);
        var x = new JsonObject
        {
            ["id"] = item.Id, ["kind"] = item.Kind, ["title"] = item.Title,
            ["collectionId"] = Kernel.Ids.ToText(item.From.LibraryId), ["collection"] = item.From.Name, ["url"] = o.Url(item)
        };
        if (workId is not null)
        {
            x["workId"] = workId;
            x["workTitle"] = o.Get(workId)?.Title ?? text?.WorkTitle;
        }
        x["hasFullText"] = text is not null && text.Readable;
        if (text is not null) { x["textId"] = text.Id; x["scheme"] = text.Scheme; if (!text.Readable) x["textState"] = text.State; }
        return x;
    }

    /// <summary>Der Kern von <c>get_work_sources</c>. <paramref name="resolve"/>: (Kennung, Werk) → die Quelle im Zugang, oder null.</summary>
    public static WorkSourcesResult SourcesOf(WorkAt w, string? node, string? path, Func<string, string?, JsonObject?> resolve)
    {
        var brief = w.Brief;
        var chosen = PathOf(brief, path);
        var index = brief["sourceIndex"] as JsonObject ?? [];
        var kinds = Arr(brief, "passageKinds").OfType<JsonObject>().Where(k => S(k, "key") is not null).GroupBy(k => S(k, "key")!).ToDictionary(g => g.Key, g => g.First());
        var order = Arr(chosen, "order").Select(x => x?.GetValue<string>() ?? "").ToList();
        var numbers = Arr(chosen, "numbers").Select(x => x?.GetValue<string>() ?? "").ToList();
        string? NumberOf(string id) { var i = order.IndexOf(id); return i >= 0 && i < numbers.Count ? numbers[i] : null; }
        var byId = Arr(brief, "nodes").OfType<JsonObject>().Where(n => S(n, "id") is not null).GroupBy(n => S(n, "id")!).ToDictionary(g => g.Key, g => g.First());
        int resolved = 0, outside = 0, withText = 0;

        /* Eine genannte Quelle, wie geschrieben → was sie in diesem Zugang ist. */
        JsonObject Source(string token, string? place)
        {
            var info = index[token] as JsonObject;
            var id = S(info, "id");
            var found = id is null ? resolve(token, null) : resolve(id, S(info, "work"));
            if (found is null)
            {
                outside++;
                return new JsonObject
                {
                    ["unresolved"] = true,
                    ["why"] = id is null
                        ? "Not found in the author's Library when the snapshot was built (a missing or misspelled key)."
                        : "The source exists, but its collection is not shared with this access — ask the author to add it to the AI access."
                };
            }
            resolved++;
            var locator = !string.IsNullOrWhiteSpace(place) ? place : S(info, "locator");
            if (!string.IsNullOrWhiteSpace(locator)) found["locator"] = locator;
            if (True(found, "hasFullText"))
            {
                withText++;
                found["read"] = string.IsNullOrWhiteSpace(locator)
                    ? $"search_text(text: \"{S(found, "workId")}\", query: <words of the passage>)"
                    : $"read_text(text: \"{S(found, "workId")}\", locator: \"{locator}\")";
            }
            return found;
        }
        JsonArray Listed(JsonObject? owner) => new(Arr(owner ?? [], "sources").OfType<JsonObject>().Select(s =>
        {
            var x = (JsonObject)s.DeepClone();
            if (S(s, "source") is string token && token.Length > 0) x["resolved"] = Source(token, S(s, "locator"));
            return (JsonNode?)x;
        }).ToArray());

        JsonObject? target = string.IsNullOrWhiteSpace(node) ? null : NodeOf(brief, chosen, node);
        var passages = new JsonArray();
        if (target is not null)
        {
            foreach (var p in Arr(target, "passages").OfType<JsonObject>())
            {
                var x = (JsonObject)p.DeepClone();
                if (S(p, "kind") is string k && kinds.TryGetValue(k, out var kind)) x["kindRules"] = kind.DeepClone();
                var refs = new JsonArray();
                foreach (var r in Arr(p, "refs").OfType<JsonObject>())
                {
                    var rx = (JsonObject)r.DeepClone();
                    if (S(r, "to") == "source" && S(r, "target") is string token) rx["source"] = Source(token, S(r, "place"));
                    else if (S(r, "to") == "part" && S(r, "target") is string part && byId.TryGetValue(part.TrimStart('@'), out var pn))
                    { rx["title"] = S(pn, "title") ?? ""; if (NumberOf(S(pn, "id")!) is string num) rx["number"] = num; }
                    refs.Add(rx);
                }
                x["refs"] = refs;
                passages.Add(x);
            }
        }
        var inherited = new JsonArray();
        var seen = new HashSet<string>();
        for (var up = target is null ? null : S(target, "parent"); up is not null && byId.TryGetValue(up, out var parent) && seen.Add(up); up = S(parent, "parent"))
        {
            var listed = Listed(parent);
            if (listed.Count == 0) continue;
            var x = new JsonObject { ["node"] = up, ["title"] = S(parent, "title") ?? "", ["sources"] = listed };
            if (NumberOf(up) is string num) x["number"] = num;
            inherited.Insert(0, x);
        }
        var nodeSources = target is null ? [] : Listed(target);
        var wholeSources = Listed(brief);
        var countsObj = new JsonObject
        {
            ["passages"] = passages.Count,
            ["withSource"] = passages.OfType<JsonObject>().Count(p => Arr(p, "refs").OfType<JsonObject>().Any(r => S(r, "to") == "source")),
            ["resolved"] = resolved, ["outside"] = outside, ["withFullText"] = withText
        };
        foreach (var state in new[] { "confirmed", "unsupported", "contradicts", "check", "stale", "open" })
        {
            var n = passages.OfType<JsonObject>().Count(p => S(p, "check") == state);
            if (n > 0) countsObj[state] = n;
        }
        var proposals = passages.OfType<JsonObject>().Count(p => S(p, "proposal") is not null);
        if (proposals > 0) countsObj["proposals"] = proposals;
        var id = target is null ? null : S(target, "id");
        return new WorkSourcesResult(S(brief, "project")!, S(chosen, "key") ?? "", id, id is null ? null : NumberOf(id),
            target is null ? S(brief, "title") ?? "" : S(target, "title") ?? "", passages, nodeSources, inherited, wholeSources, countsObj,
            $"{Note(w.From)} For each passage with a source: read the place (the \"read\" hint), compare it with the passage's exact words (at) and says, then propose in the scriptorium import — the node's \"passages\" item with the same id and only \"proposal\" (confirmed / unsupported / contradicts / check), \"proposalNote\" (why, quoting the source), \"proposalAt\". Never send verdict, verdictNote, verdictAt or verdictSig: the author decides in the app. A passage whose kind requires a source but has none: propose \"check\" and name a source you found. Units the author accepted stay locked: an import does not change their description — write a thread note if something there must change.");
    }
}
