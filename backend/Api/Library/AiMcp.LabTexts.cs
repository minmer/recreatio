using System.Text.Json;
using System.Text.Json.Nodes;

namespace Api;

/// <summary>
/// 2026-12-21 — THE TEXTS OF A TEXT LAB FOR A CHECK. A scene names a work and a place (<c>"world": {"texts": [{"id","work","loc"}]}</c>);
/// its words stand in the Library. <c>check_import</c>, <c>check_drawing</c> and <c>get_world_checks</c> hand the script the blocks of
/// those places — out of the collections THIS access may read, and only those, located exactly as <c>read_text</c> does — so that
/// the addresses of the segments and the author's solution are tried on the real words. What cannot be read comes with its reason;
/// the script then says that the solution was not tried. The verses themselves are not part of the answer (read_text gives them).
/// The other side: <c>frontend/src/app/cogita/labTexts.ts</c> (<c>useLabTexts</c>).
/// </summary>
public sealed partial class AiMcpTools
{
    /// <summary>At most so many places in one check (a text lab has at most four texts).</summary>
    public const int MaxLabTexts = 40;

    public sealed record LabTextNeed(string Work, string Loc);

    /// <summary>The places the scenes of a JSON value name without writing out their verses — also in drawings kept as text. Without the net.</summary>
    public static List<LabTextNeed> LabTextNeeds(IEnumerable<string?> documents)
    {
        var found = new List<LabTextNeed>();
        foreach (var json in documents)
        {
            /* most documents have no text lab: they are not even parsed ("texts" also stands escaped inside a drawing kept as text) */
            if (json is null || !json.Contains("texts", StringComparison.Ordinal)) continue;
            try { using var d = JsonDocument.Parse(json); Walk(d.RootElement); }
            catch (JsonException) { /* the check itself says what is wrong with the document */ }
        }
        return found.Distinct().ToList();

        void Walk(JsonElement e)
        {
            switch (e.ValueKind)
            {
                case JsonValueKind.Array:
                    foreach (var x in e.EnumerateArray()) Walk(x);
                    break;
                case JsonValueKind.Object:
                    if (e.TryGetProperty("world", out var world) && world.ValueKind == JsonValueKind.Object && world.TryGetProperty("texts", out var texts) && texts.ValueKind == JsonValueKind.Array)
                        foreach (var t in texts.EnumerateArray())
                            if (t.ValueKind == JsonValueKind.Object && !(t.TryGetProperty("verses", out var own) && own.ValueKind == JsonValueKind.Array) && CheckText(t, "work") is { Length: > 0 } work)
                                found.Add(new LabTextNeed(work, CheckText(t, "loc")));
                    foreach (var p in e.EnumerateObject()) Walk(p.Value);
                    break;
                case JsonValueKind.String:
                    var text = e.GetString()!;
                    if (!text.Contains("\"texts\"", StringComparison.Ordinal) || !text.TrimStart().StartsWith('{')) break;
                    try { using var inner = JsonDocument.Parse(text); Walk(inner.RootElement); } catch (JsonException) { /* no drawing */ }
                    break;
            }
        }
    }

    /// <summary>The graphics of a base, as its snapshot has them.</summary>
    private static string? GraphicsOf(AiAccess.Snapshot? p) =>
        p is not null && p.Setup.ValueKind == JsonValueKind.Object && p.Setup.TryGetProperty("course", out var c) && c.ValueKind == JsonValueKind.Object
        && c.TryGetProperty("graphics", out var g) && g.ValueKind == JsonValueKind.Array ? g.GetRawText() : null;

    /// <summary>The blocks of those places as the input <c>labTexts</c> of the script: <c>[{work, loc, blocks} | {work, loc, why}]</c> — <c>null</c>: none is named.</summary>
    public static async Task<string?> LabTextsJsonAsync(AiAccess.Opened o, IReadOnlyList<LabTextNeed> needs, CancellationToken ct)
    {
        if (needs.Count == 0) return null;
        var list = new JsonArray();
        foreach (var need in needs.Take(MaxLabTexts))
        {
            var one = new JsonObject { ["work"] = need.Work, ["loc"] = need.Loc };
            try
            {
                if (o.Text(need.Work) is not AiAccess.TextDoc t) one["why"] = "no full text of this work in the collections of this access";
                else if (!t.Readable) one["why"] = AiAccess.UnreadableWhy(t);
                else if (await PlaceAsync(t, need.Loc, ct) is { Count: > 0 } blocks)
                    one["blocks"] = new JsonArray(blocks.Select(b => b.Src is JsonElement src ? JsonNode.Parse(src.GetRawText())
                        /* an older snapshot has the text only as it is shown */
                        : new JsonObject { ["type"] = b.Type, ["loc"] = b.Loc, ["text"] = b.Text }).ToArray());
                else one["why"] = "the place is not in the text";
            }
            catch (AiAccess.TextUnavailable e) { one["why"] = e.Message; }
            list.Add(one);
        }
        return list.ToJsonString();
    }

    private static async Task<List<AiAccess.TextBlock>?> PlaceAsync(AiAccess.TextDoc t, string loc, CancellationToken ct)
    {
        /* the parts whose first place begins like the one that is asked for („Łk 4,16": the part from „Łk 1,1") come first — a Bible is not read from Genesis on */
        var word = new string(loc.TrimStart().TakeWhile(c => !char.IsWhiteSpace(c)).ToArray());
        foreach (var p in t.Parts.OrderBy(p => word.Length > 0 && p.First is string first && first.StartsWith(word + " ", StringComparison.OrdinalIgnoreCase) ? 0 : 1))
        {
            await AiAccess.EnsureAsync(t, p, ct);
            if (loc.Trim().Length == 0) return p.Blocks;
            if (AiAccess.Locate(p, loc, t.Scheme) is (int first, int last)) return p.Blocks.Skip(first).Take(last - first + 1).ToList();
        }
        return null;
    }
}
