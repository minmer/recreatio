using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using Kernel;
using ModelContextProtocol;

namespace Api;

/// <summary>
/// 2026-12-26 — MEHRERE WELTEN NEBENEINANDER (documentation/COGITA-WORLDS.md, 4e; documentation/MCP.md): was die Werkzeuge über den Platz
/// einer Baza unter den anderen sagen — ihre Gruppen, ihr Zuhause, woher sie stammt —, und was der Browser sonst durch Öffnen der anderen
/// Baza herausfindet: ob ein bindender Verweis dort etwas trifft und ob Welten einander im Kreis brauchen.
///
/// <para>
/// <b>Nur unter den Bazy EINES Zugangs</b> (<c>AiAccess.Worlds.cs</c>). Über jede andere fällt kein Wort: kein Name, keine Kennung, keine
/// Zahl; nicht geteilt und unbekannt sind dieselbe Antwort. Ein Zuhause sagt nie, dass es eine Ergänzung hat. Gerechnet wird mit dem Code der
/// App (<c>frontend/src/app/importCheck/outer.ts</c>, im Bündel <c>ImportCheck.js</c>).
/// </para>
/// </summary>
public sealed partial class AiMcpTools
{
    /// <summary>Eine andere Baza dieses Zugangs.</summary>
    public sealed record SharedWorld(string? Handle, string Id, string Name);
    /// <summary>Eine Gruppe von Welten und ihre Mitglieder unter den Bazy dieses Zugangs (diese eingeschlossen).</summary>
    public sealed record WorldGroupInfo(string Id, string Name, IReadOnlyList<SharedWorld> Worlds);

    private static SharedWorld SharedWorldOf(AiAccess.Snapshot s) => new(s.Handle, Ids.ToText(s.LibraryId), s.Name);

    /// <summary>Die anderen Bazy, auf die diese verweist: die geteilten mit Kennung und Namen; ein Name aus ihrem Inhalt, unter dem keine geteilt ist, nur als er selbst.</summary>
    private static List<WorldInfo> WorldsShown(AiAccess.Opened o, AiAccess.Snapshot p) =>
        [.. AiAccess.WorldsOf(p).Select(w => (w.Handle, Snap: o.Shared(w.Id))).Where(w => w.Snap is not null && w.Snap != p).Select(w => new WorldInfo(w.Handle, Ids.ToText(w.Snap!.LibraryId), w.Snap.Name, true)),
         .. o.HandlesOutside(p).Select(h => new WorldInfo(h, null, null, false))];

    private static List<WorldGroupInfo> GroupsShown(AiAccess.Opened o, AiAccess.Snapshot p) =>
        o.Groups().Where(g => g.Members.Contains(p)).Select(g => new WorldGroupInfo(g.Group.Id, g.Group.Name, g.Members.Select(SharedWorldOf).ToList())).ToList();

    private static List<SharedWorld>? NullIfNone(List<SharedWorld> list) => list.Count == 0 ? null : list;

    /// <summary>
    /// Die Ustawienia ohne die Namen von Bazy, die nicht geteilt sind: "worlds" nur die geteilten (ein Import fügt hinzu und nimmt keine weg,
    /// frontend cogita/worlds/settingsFile.ts), eine Quelle ("sources") behält ihre Kennung — sonst nähme ein Import sie weg —, nicht ihren Namen.
    /// </summary>
    private static void OnlySharedNames(JsonObject course, AiAccess.Opened? o)
    {
        static Guid IdOf(JsonNode? n) => n is JsonObject x && x["id"] is JsonValue v && v.TryGetValue<string>(out var s) && Guid.TryParse(s, out var id) ? id : Guid.Empty;
        if (course["settings"] is not JsonArray settings) return;
        foreach (var one in settings.OfType<JsonObject>())
        {
            if (one["worlds"] is JsonArray worlds)
            {
                foreach (var w in worlds.Where(w => o?.Shared(IdOf(w)) is null).ToList()) worlds.Remove(w);
                if (worlds.Count == 0) one.Remove("worlds");
            }
            if (one["sources"] is JsonArray sources)
                foreach (var s in sources.OfType<JsonObject>().Where(s => o is null || o.Parts.All(p => p.LibraryId != IdOf(s)))) s.Remove("name");
        }
    }

    /// <summary>Der Kurs einer Baza, gegen die ein Import geprüft wird: eine Zeile „alt → neu" der Ustawienia nennt keine Baza, die nicht geteilt ist.</summary>
    public static JsonObject? CourseForCheck(AiAccess.Opened o, AiAccess.Snapshot p)
    {
        if (p.Setup.ValueKind != JsonValueKind.Object || !p.Setup.TryGetProperty("course", out var el) || el.ValueKind != JsonValueKind.Object) return null;
        var course = JsonNode.Parse(el.GetRawText())!.AsObject();
        OnlySharedNames(course, o);
        return course;
    }

    /* -- get_world_checks: die Befunde zwischen den Welten ----------------------------------------- */

    /// <summary>Was das Bündel dafür bekommt — <c>null</c>: diese Baza braucht und beweist nichts in einer geteilten.</summary>
    public static string? OuterInput(AiAccess.Opened o, AiAccess.Snapshot p)
    {
        if (AiAccess.WorldPart(p) is not JsonElement own) return null;
        var uses = new JsonArray();
        foreach (var (key, how) in new[] { ("outer", "needs"), ("proves", "covers") })
        {
            if (!own.TryGetProperty(key, out var rows) || rows.ValueKind != JsonValueKind.Array) continue;
            foreach (var row in rows.EnumerateArray())
            {
                if (row.ValueKind != JsonValueKind.Object || !row.TryGetProperty("refs", out var refs) || refs.ValueKind != JsonValueKind.Array) continue;
                foreach (var r in refs.EnumerateArray())
                {
                    if (r.ValueKind != JsonValueKind.String || AiAccess.CrossOf(r.GetString()) is not (string handle, string target)) continue;
                    var at = o.WorldOf(p, handle).Snap;
                    if (at is null) continue;
                    var hit = o.Resolve(p, new AiAccess.CrossRef("", handle, target, null));
                    /* in eine Welt gegangen, die mit geteilt ist: der Verweis führt dorthin, es fehlt nichts */
                    if (hit.Ok && hit.World.Snap != at) continue;
                    uses.Add(new JsonObject
                    {
                        ["id"] = CheckText(row, "id"), ["name"] = CheckText(row, "name"), ["label"] = CheckText(row, "label"), ["sort"] = CheckText(row, "sort"),
                        ["how"] = how, ["ref"] = r.GetString(), ["there"] = hit.Ok
                    });
                }
            }
        }
        if (uses.Count == 0) return null;
        var worlds = new JsonArray();
        foreach (var s in o.Parts.Where(x => x.Part == "knowledge"))
        {
            var one = new JsonObject
            {
                ["id"] = Ids.ToText(s.LibraryId), ["name"] = s.Name, ["handle"] = s.Handle,
                ["open"] = s.Setup.ValueKind == JsonValueKind.Object && CheckText(s.Setup, "readers") == "everyone",
                ["worlds"] = new JsonArray(AiAccess.WorldsOf(s).Where(w => o.Shared(w.Id) is not null).Select(w => (JsonNode?)new JsonObject { ["id"] = Ids.ToText(w.Id), ["handle"] = w.Handle, ["name"] = w.Name }).ToArray())
            };
            if (AiAccess.WorldPart(s) is JsonElement w && w.TryGetProperty("towers", out var towers) && towers.ValueKind == JsonValueKind.Object) one["towers"] = JsonNode.Parse(towers.GetRawText());
            worlds.Add(one);
        }
        return new JsonObject { ["here"] = Ids.ToText(p.LibraryId), ["worlds"] = worlds, ["uses"] = uses }.ToJsonString(Json);
    }

    /// <summary>
    /// Die Befunde (<c>outerMissing</c>, <c>outerLoop</c>, <c>outerHidden</c>, <c>outerNeed</c>) und ein Satz, wenn sie nicht zu rechnen waren — die
    /// übrige Kontrolle hängt nicht daran.
    /// </summary>
    public static async Task<(IReadOnlyList<WorldFindingInfo> Findings, string Note)> OuterFindingsFor(AiAccess.Opened o, AiAccess.Snapshot p, string? language, CancellationToken ct)
    {
        if (OuterInput(o, p) is not string input) return ([], "");
        var lang = ImportCheck.LanguageOf(language);
        var key = $"outer|{lang}|{Ids.ToText(p.LibraryId)}|{Convert.ToHexString(System.Security.Cryptography.SHA256.HashData(Encoding.UTF8.GetBytes(input)))}";
        try
        {
            var json = WorldChecksMemo.TryGetValue(key, out var had) && DateTime.UtcNow - had.At < WorldChecksKeep ? had.Json : null;
            if (json is null)
            {
                var outcome = await ImportCheck.RunOuterChecksAsync(input, lang, ct);
                json = outcome.Json;
                WorldChecksMemo[key] = (DateTime.UtcNow, json, outcome.Milliseconds);
            }
            using var doc = JsonDocument.Parse(json);
            return (FindingsIn(doc.RootElement), "");
        }
        catch (Exception e) when (e is not OperationCanceledException)
        {
            return ([], $" The checks between this base and the other shared ones (outer*) did not run this time ({(e is ImportCheck.BusyException ? e.Message : e.GetType().Name)}); everything else is complete.");
        }
    }

    /* -- check_import: worauf „@@…" zeigt --------------------------------------------------------- */

    /// <summary>
    /// Was die Verweise „@@name:@ziel" eines Dokuments unter den geteilten Bazy treffen: <c>{"@@historia:@…": {"state": "ok"|"missing", "world": "Historia"}}</c>.
    /// Was unter keinem geteilten Namen steht, fehlt hier — gleich, ob es die Baza gibt. <c>null</c>: kein solcher Verweis im Dokument.
    /// </summary>
    public static string? WorldRefsJson(AiAccess.Opened o, AiAccess.Snapshot? p, string documentJson)
    {
        if (!documentJson.Contains("@@", StringComparison.Ordinal)) return null;
        var tokens = new HashSet<(string Handle, string Ref)>();
        var also = new Dictionary<string, Guid>(StringComparer.Ordinal);
        void Walk(JsonElement e, int depth)
        {
            if (depth > 40) return;
            switch (e.ValueKind)
            {
                case JsonValueKind.String:
                    if (e.GetString() is string s && s.Contains("@@", StringComparison.Ordinal) && AiAccess.CrossOf(s) is (string h, string r)) tokens.Add((h, r));
                    break;
                case JsonValueKind.Array:
                    foreach (var x in e.EnumerateArray()) Walk(x, depth + 1);
                    break;
                case JsonValueKind.Object:
                    foreach (var x in e.EnumerateObject()) Walk(x.Value, depth + 1);
                    break;
            }
        }
        void Settings(JsonElement e)
        {
            if (e.ValueKind == JsonValueKind.Array) { foreach (var x in e.EnumerateArray()) Settings(x); return; }
            if (e.ValueKind != JsonValueKind.Object || !e.TryGetProperty("worlds", out var worlds) || worlds.ValueKind != JsonValueKind.Array) return;
            foreach (var w in worlds.EnumerateArray())
                if (CheckText(w, "handle").Trim().TrimStart('@').ToLowerInvariant() is { Length: > 0 } h && Guid.TryParse(CheckText(w, "id"), out var id)) also.TryAdd(h, id);
        }
        try
        {
            using var doc = JsonDocument.Parse(documentJson);
            using var inner = doc.RootElement.ValueKind == JsonValueKind.String ? JsonDocument.Parse((doc.RootElement.GetString() ?? "").TrimStart('\uFEFF')) : null;
            var root = inner?.RootElement ?? doc.RootElement;
            Walk(root, 0);
            if (root.ValueKind == JsonValueKind.Object && root.TryGetProperty("settings", out var settings)) Settings(settings);
        }
        catch (JsonException) { return null; }
        if (tokens.Count == 0) return null;
        var found = new JsonObject();
        foreach (var (handle, target) in tokens)
        {
            var hit = o.Resolve(p, new AiAccess.CrossRef("", handle, target, null), also);
            if (hit.State != "outside") found[$"@@{handle}:{target}"] = new JsonObject { ["state"] = hit.Ok ? "ok" : "missing", ["world"] = hit.World.Name };
        }
        return found.ToJsonString(Json);
    }

    /// <summary>Die Ergänzungen dieser Baza, die mit geteilt sind: ein Dokument, das eine nennt, hält die App an (ein Zuhause nennt keine).</summary>
    public static string? AdditionsJson(AiAccess.Opened o, AiAccess.Snapshot? p)
    {
        if (p is null) return null;
        var list = o.Parts.Where(x => x.Part == "knowledge" && x != p && AiAccess.HomeOf(x) == p.LibraryId)
            .Select(x => (JsonNode?)new JsonObject { ["id"] = Ids.ToText(x.LibraryId), ["name"] = x.Name, ["handle"] = x.Handle }).ToArray();
        return list.Length == 0 ? null : new JsonArray(list).ToJsonString(Json);
    }

    /// <summary><c>search_entries</c>, <c>group</c>: die Bazy einer Gruppe (Kennung oder Name) unter denen dieses Zugangs.</summary>
    private static HashSet<AiAccess.Snapshot> GroupMembers(AiAccess.Opened o, string group)
    {
        var wanted = group.Trim();
        var found = o.Groups().Where(g => string.Equals(g.Group.Id, wanted, StringComparison.OrdinalIgnoreCase) || AiAccess.Fold(g.Group.Name) == AiAccess.Fold(wanted)).SelectMany(g => g.Members).ToHashSet();
        return found.Count > 0 ? found : throw new McpException($"not_found: none of the shared knowledge bases belongs to a group „{wanted}” (get_knowledge_setup lists the groups of a base).");
    }
}
