using System.ComponentModel;
using System.Text.Json;
using System.Text.Json.Nodes;
using ModelContextProtocol;
using ModelContextProtocol.Server;

namespace Api;

/// <summary>
/// 2026-12-06 — EINE EBENE EINES WERKS FÜR DIE KI, IN SEITEN. Ein grosses Werk (tausend Knoten) war als ganze Odprawa
/// fast zwei Millionen Zeichen lang. Die KI arbeitet aber eine Ebene nach der anderen: sie braucht die angenommenen
/// Beschreibungen darüber, den Knoten und seine Kinder (bei Bedarf eine Ebene tiefer), die Regeln, die hier gelten, und
/// was vorher schon eingeführt ist — und, damit sie ihre Aufzeichnung prüfen und nur das Besprochene ändern kann, GENAU
/// DAS GESPEICHERTE dieser Ebene als Dokument im Format "recreatio/scriptorium" (dieselbe Gestalt, die sie schreibt).
/// Alles aus der Abschrift; der Dienst rechnet nichts neu.
/// </summary>
public sealed partial class AiMcpTools
{
    public sealed record WorkLevelResult(
        string ProjectId, string Title, string Path, JsonObject Whole, JsonArray Stages, int WorkingLevel,
        JsonObject? Node, JsonArray Chain, JsonArray Children, int ChildrenTotal, int Offset, int? NextOffset,
        JsonArray Rules, JsonArray IntroducedBefore, JsonObject RoundTrip, string Note);

    private const int MaxLevelChildren = 200;

    [McpServerTool(Name = "get_work_level", Title = "Dzieło — jeden poziom", ReadOnly = true, Destructive = false, Idempotent = true, OpenWorld = false, UseStructuredContent = true)]
    [Description("ONE LEVEL of a work, paged — use this instead of the whole briefing for large works. Without node: the whole (what the work is, for whom, why, how it is built, decisions, open questions, its stage) and its top level; with node (id, key, number on the path such as \"2.3\", or title): that node and its children (depth 2: grandchildren too). Per unit: number, title, level, stage (proposed = not yet reviewed by the author / discussion = to revise / accepted / changed = changed after acceptance, re-check / remove), the author's verdict and the conversation (thread), purpose, key thought (synopsis), why it stands here, role and what it brings, budget (words, minutes, pages), the concept plan with how each is introduced (plan: entity, role intro/def/ex/use/recall, how), what the text does not deliver (undelivered), sources, decisions, open questions, whether it has prose and how many words, its working state (state, active, lastAt, balance) and its passages (kind, anchor = exact words, refs to sources / parts / knowledge entries, the author's verdict check state, an AI proposal). Plus: the chain above with the accepted descriptions, the per-level progress, the rules in scope, everything already introduced before this node on the path, and roundTrip — exactly what is stored for this level as a \"recreatio/scriptorium\" document (entries with id, key and data as stored, ids for references): edit it and send back only what was discussed; importing touches only the entries you send (thread notes are added, never replaced). Page children with offset/limit.")]
    public static async Task<WorkLevelResult> GetWorkLevel(
        IHttpContextAccessor http, Db db, IConfiguration config,
        [Description("Project id, key or title; empty when only one work is shared.")] string? project = null,
        [Description("Node id, key, number on the path or title; empty: the whole and its top level.")] string? node = null,
        [Description("1: the children; 2: also the grandchildren (default 1).")] int depth = 1,
        [Description("Path (edition) key or name for numbers and order; empty: the first.")] string? path = null,
        [Description("How many children to skip.")] int offset = 0,
        [Description("Children per page, 1–200 (default 60).")] int limit = 60,
        [Description("Also put the texts of these units (body and plan) into roundTrip (default false).")] bool includeText = false,
        CancellationToken cancellationToken = default)
    {
        using var o = await OpenAsync(http, db, config, cancellationToken);
        return LevelOf(FindWork(o.Parts, project), node, depth, path, offset, limit, includeText, id => o.Get(id) is AiAccess.Item item ? (item.Kind, item.Key, item.Data) : null);
    }

    /// <summary>Der Kern von <c>get_work_level</c> — ohne Link prüfbar; <paramref name="stored"/> liefert den gespeicherten Eintrag.</summary>
    public static WorkLevelResult LevelOf(WorkAt w, string? node, int depth, string? path, int offset, int limit, bool includeText,
        Func<string, (string Kind, string? Key, JsonElement Data)?> stored)
    {
        var brief = w.Brief;
        var chosen = PathOf(brief, path);
        depth = Math.Clamp(depth, 1, 2);
        limit = Math.Clamp(limit, 1, MaxLevelChildren);
        offset = Math.Max(0, offset);
        var all = Arr(brief, "nodes").OfType<JsonObject>().Where(n => S(n, "id") is not null).ToList();
        var byId = all.GroupBy(n => S(n, "id")!).ToDictionary(g => g.Key, g => g.First());
        var order = Arr(chosen, "order").Select(x => x?.GetValue<string>() ?? "").ToList();
        var numbers = Arr(chosen, "numbers").Select(x => x?.GetValue<string>() ?? "").ToList();
        string? NumberOf(string id) { var i = order.IndexOf(id); return i >= 0 && i < numbers.Count ? numbers[i] : null; }
        int Rank(JsonObject n) { var i = order.IndexOf(S(n, "id")!); return i < 0 ? int.MaxValue : i; }
        double Ord(JsonObject n) => n["order"] is JsonValue v && v.TryGetValue<double>(out var d) ? d : 0;
        List<JsonObject> ChildrenOf(string? id) => all.Where(n => S(n, "parent") == id).OrderBy(Rank).ThenBy(Ord).ToList();

        JsonObject? target = string.IsNullOrWhiteSpace(node) ? null : NodeOf(brief, chosen, node);
        var targetId = target is null ? null : S(target, "id");

        JsonObject Unit(JsonObject n, bool deep)
        {
            var x = (JsonObject)n.DeepClone();
            x.Remove("marks");
            x.Remove("usesUnmarked");
            if (NumberOf(S(n, "id")!) is string num) x["number"] = num;
            if (deep)
            {
                var kids = ChildrenOf(S(n, "id"));
                if (kids.Count > 0) x["children"] = new JsonArray(kids.Select(k => (JsonNode?)Unit(k, false)).ToArray());
            }
            return x;
        }

        /* Die Kette darüber: die Beschreibungen, auf denen diese Ebene steht. */
        var chain = new JsonArray();
        var seen = new HashSet<string>();
        for (var up = target is null ? null : S(target, "parent"); up is not null && byId.TryGetValue(up, out var parent) && seen.Add(up); up = S(parent, "parent"))
        {
            var c = new JsonObject { ["id"] = up, ["title"] = S(parent, "title") ?? "" };
            if (NumberOf(up) is string num) c["number"] = num;
            foreach (var k in new[] { "level", "stage", "review", "purpose", "synopsis", "why", "role" }) if (parent[k] is JsonNode v) c[k] = v.DeepClone();
            chain.Insert(0, c);
        }

        var kids = ChildrenOf(targetId);
        var page = kids.Skip(offset).Take(limit).ToList();
        var children = new JsonArray(page.Select(k => (JsonNode?)Unit(k, depth == 2)).ToArray());

        /* Regeln: überall auf dem Weg, dazu die am Knoten. */
        var ctx = targetId is not null && chosen["context"] is JsonObject allCtx && allCtx[targetId] is JsonObject here ? here : null;
        var ruleIds = Arr(chosen, "rulesEverywhere").Select(x => x?.GetValue<string>()).Concat(ctx is null ? [] : Arr(ctx, "rules").Select(x => x?.GetValue<string>())).OfType<string>().Distinct().ToList();
        var rulesById = Arr(brief, "rules").OfType<JsonObject>().Where(r => S(r, "id") is not null).GroupBy(r => S(r, "id")!).ToDictionary(g => g.Key, g => g.First());
        var rules = new JsonArray(ruleIds.Where(rulesById.ContainsKey).Select(r => (JsonNode?)rulesById[r].DeepClone()).ToArray());

        /* Vorher eingeführt: die ersten Einführungen vor der ersten Stelle dieser Ebene. */
        var knowledge = Arr(brief, "knowledge").OfType<JsonObject>().Where(k => S(k, "id") is not null).GroupBy(k => S(k, "id")!).ToDictionary(g => g.Key, g => g.First());
        var start = targetId is not null ? order.IndexOf(targetId) : -1;
        var introduced = new JsonArray();
        if (start > 0 && chosen["firstIntro"] is JsonObject first)
        {
            foreach (var (entity, at) in first)
            {
                var where = at?.GetValue<string>();
                var i = where is null ? -1 : order.IndexOf(where);
                if (i < 0 || i >= start) continue;
                introduced.Add(new JsonObject
                {
                    ["entity"] = entity,
                    ["label"] = knowledge.TryGetValue(entity, out var k) ? S(k, "label") : entity,
                    ["at"] = NumberOf(where!)
                });
            }
        }

        /* Hin und zurück: genau das Gespeicherte dieser Ebene, in der Gestalt des Imports. */
        var entries = new JsonArray();
        void AddStored(string id)
        {
            if (stored(id) is not { } e) return;
            var entry = new JsonObject { ["id"] = id, ["kind"] = e.Kind };
            if (e.Key is not null) entry["key"] = e.Key;
            entry["data"] = e.Data.ValueKind == JsonValueKind.Object ? JsonNode.Parse(e.Data.GetRawText()) : new JsonObject();
            entries.Add(entry);
        }
        if (targetId is not null) AddStored(targetId); else AddStored(S(brief, "project")!);
        foreach (var k in page)
        {
            AddStored(S(k, "id")!);
            if (includeText && S(k, "text") is string tid) AddStored(tid);
            if (depth == 2) foreach (var g in ChildrenOf(S(k, "id"))) { AddStored(S(g, "id")!); if (includeText && S(g, "text") is string gt) AddStored(gt); }
        }
        var roundTrip = new JsonObject { ["format"] = "recreatio/scriptorium", ["version"] = 1, ["entries"] = entries };

        var next = offset + page.Count < kids.Count ? offset + page.Count : (int?)null;
        return new WorkLevelResult(S(brief, "project")!, S(brief, "title") ?? "", S(chosen, "key") ?? "",
            brief["whole"] is JsonObject whole ? (JsonObject)whole.DeepClone() : [],
            brief["stages"] is JsonArray stages ? (JsonArray)stages.DeepClone() : [],
            I(brief, "workingLevel") ?? 0,
            target is null ? null : Unit(target, false), chain, children, kids.Count, offset, next, rules, introduced, roundTrip,
            $"{Note(w.From)} Stages: proposed = waiting for the author; discussion = to revise; accepted = keep (locked: an import may only add notes and text there; ask the author to reopen it); changed = changed after acceptance (re-check what lies below); remove = do not write. Work one level at a time: discuss, then send JSON for this level only. Per unit also: state (notStarted / proposed / discussion / again = the author is not satisfied / accepted / changed / written / read / remove), active, lastAt, balance of its branch, and passages (kind, at = the exact words, plan, says, refs, check, proposal): send passages with the units you write — every passage marked with a kind of the work (passageKinds in get_work_briefing), verdicts only as proposal / proposalNote.");
    }
}
