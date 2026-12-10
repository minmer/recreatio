using System.ComponentModel;
using System.Text.Json;
using System.Text.Json.Nodes;
using ModelContextProtocol;
using ModelContextProtocol.Server;

namespace Api;

/// <summary>
/// 2026-12-10 — EINEN GESPEICHERTEN TEXT ZUM KORRIGIEREN HOLEN (<c>export_text</c>).
///
/// <para>
/// Der Text kommt genau im Format, in dem er importiert wird (<c>recreatio/source-text</c>), Block für Block wie gespeichert
/// (die Abschrift trägt seit heute je Block <c>src</c>), dazu der Stand: <c>base</c> (ganzer Text) und je Teil <c>rev</c>.
/// Die Korrektur (<c>edits</c>, <c>take</c>, <c>remove</c>, <c>replace</c> …, textEdit.ts) wird gegen diesen Stand gerechnet —
/// ist der Text inzwischen ein anderer, weist der Import sie ab. Nichts wird hier gespeichert: der Besitzer importiert in der App.
/// </para>
/// <para>
/// Lange Texte kommen seitenweise (an Grenzen oberster Blöcke, eine Aussage nie zerschnitten); ein Teil, der nicht ganz
/// drin ist, trägt <c>partial</c> — der Import nimmt ihn nie als ganze <c>blocks</c> zurück.
/// </para>
/// </summary>
public sealed partial class AiMcpTools
{
    public sealed record TextExportResult(
        string TextId, string WorkId, string WorkTitle, bool Complete, string? NextPart, int? NextStart,
        JsonObject Document, string Note);

    private const int ExportDefaultChars = 300_000;

    [McpServerTool(Name = "export_text", Title = "Eksport tekstu do poprawek", ReadOnly = true, Destructive = false, Idempotent = true, OpenWorld = false, UseStructuredContent = true)]
    [Description("Export a stored full text (list_texts) in the exact import format \"recreatio/source-text\", block for block as stored, with its state: \"base\" (the whole text) and per part \"rev\". Use it to CORRECT a text that is already in the Library: write a document with the same \"work\" and send it to check_import (format source-text), then the owner imports it in the app. Per part one of: \"blocks\" (the part whole, replaced), \"edits\" [{\"n\":12,\"block\":{…},\"was\":\"words now in it\"} | {\"n\":12,\"delete\":true} | {\"after\":12 or -1,\"blocks\":[…]} | {\"into\":12,\"blocks\":[…]} (inside a statement)] — n as in the indexed export, all counted in the stored state —, \"take\" [{\"key\":\"…\",\"first\":0,\"last\":9,\"work\":\"@other\",\"move\":true}] (split, merge, join texts), \"remove\": true, or nothing (\"portion\": {\"key\":\"new\",\"oldKey\":\"old\",\"label\",\"order\"} renames/relabels). \"edits\" and \"remove\" need the part's \"rev\"; \"replace\": [{\"find\",\"with\",\"count\",\"parts\"}] corrects the whole text and needs \"base\". indexed=true gives flat blocks with \"n\" (for edits/take); default nested (statements with their blocks). Long texts come in pages: continue with part=NextPart, start=NextStart. A part marked \"partial\" must not be sent back as \"blocks\".")]
    public static async Task<TextExportResult> ExportText(
        IHttpContextAccessor http, Db db, IConfiguration config,
        [Description("Text id, or the work's id or citation key.")] string text,
        [Description("Part key to start from (default: the first part).")] string? part = null,
        [Description("First stored block of that part (default 0).")] int start = 0,
        [Description("Flat blocks numbered with \"n\" (for edits and take) instead of nested statements.")] bool indexed = false,
        [Description("At most this many characters of blocks, 20 000–1 500 000 (default 300 000); the rest via NextPart/NextStart.")] int maxChars = ExportDefaultChars,
        CancellationToken cancellationToken = default)
    {
        using var o = await OpenAsync(http, db, config, cancellationToken);
        var t = FindText(o, text);
        if (!t.Readable) throw new McpException($"unreadable: {AiAccess.UnreadableWhy(t)}");
        maxChars = Math.Clamp(maxChars, 20_000, 1_500_000);
        var from = 0;
        if (!string.IsNullOrWhiteSpace(part))
        {
            from = t.Parts.FindIndex(p => string.Equals(p.Key, part.Trim(), StringComparison.OrdinalIgnoreCase));
            if (from < 0) throw new McpException($"not_found: this text has no part „{part}”. Parts: {string.Join(", ", t.Parts.Select(p => p.Key))}.");
        }
        var portions = new JsonArray();
        var used = 0;
        string? nextPart = null;
        int? nextStart = null;
        for (var i = from; i < t.Parts.Count; i += 1)
        {
            var p = t.Parts[i];
            await EnsureOrSay(t, p, cancellationToken);
            if (p.Rev is null || p.Blocks.Any(b => b.Src is null))
                throw new McpException($"old_snapshot: the snapshot of „{t.From.Name}” was built before texts could be exported for corrections. Ask the owner to open Recreatio (the Library) once — the snapshot is rebuilt within a minute — then call export_text again.");
            var first = i == from ? Math.Clamp(start, 0, Math.Max(0, p.Blocks.Count - 1)) : 0;
            var units = TopUnits(p.Blocks, first);
            var taken = new List<AiAccess.TextBlock>();
            var cut = false;
            foreach (var unit in units)
            {
                var size = unit.Sum(b => b.Src!.Value.GetRawText().Length + 2);
                if (used + size > maxChars && (portions.Count > 0 || taken.Count > 0)) { cut = true; break; }
                taken.AddRange(unit);
                used += size;
            }
            if (taken.Count > 0)
            {
                var portion = new JsonObject
                {
                    ["portion"] = new JsonObject { ["key"] = p.Key, ["label"] = p.Label, ["order"] = p.Order },
                    ["rev"] = p.Rev,
                    ["blocks"] = indexed ? FlatBlocks(taken) : NestedBlocks(taken)
                };
                if (first > 0 || taken.Count < p.Blocks.Count - first)
                    portion["partial"] = new JsonObject { ["first"] = taken[0].Index, ["last"] = taken[^1].Index, ["of"] = p.Blocks.Count };
                portions.Add(portion);
            }
            if (cut || taken.Count < p.Blocks.Count - first)
            {
                nextPart = p.Key;
                nextStart = first + taken.Count;
                break;
            }
        }
        var work = t.WorkKey ?? o.Get(t.Work)?.Key;
        var document = new JsonObject
        {
            ["format"] = "recreatio/source-text",
            ["version"] = 1,
            ["work"] = work is null ? t.Work : "@" + work,
            ["scheme"] = t.Scheme
        };
        if (t.Edition.ValueKind == JsonValueKind.Object) document["edition"] = JsonNode.Parse(t.Edition.GetRawText());
        if (t.Rev is not null) document["base"] = t.Rev;
        document["portions"] = portions;
        var complete = nextPart is null && from == 0 && start <= 0;
        var note = (nextPart is null ? "" : $"Continue with part=\"{nextPart}\", start={nextStart}. ")
            + "To correct: keep \"work\" and \"base\", send per part only what changes (edits with \"rev\" are the smallest), check with check_import (format source-text) — it checks against the stored text — and give the owner the document to import (Library → the work → Import text).";
        return new TextExportResult(t.Id, t.Work, o.WorkTitle(t), complete, nextPart, nextStart, document, note);
    }

    /// <summary>Die obersten Einheiten ab <paramref name="first"/>: ein Block, oder eine Aussage mit allem, was in ihr steht.</summary>
    private static List<List<AiAccess.TextBlock>> TopUnits(List<AiAccess.TextBlock> blocks, int first)
    {
        var units = new List<List<AiAccess.TextBlock>>();
        var i = first;
        while (i < blocks.Count)
        {
            var b = blocks[i];
            var end = b.Type == "statement" && b.End is int e && e > i ? Math.Min(e, blocks.Count - 1) : i;
            units.Add(blocks.GetRange(i, end - i + 1));
            i = end + 1;
        }
        return units;
    }

    private static JsonArray FlatBlocks(IEnumerable<AiAccess.TextBlock> blocks)
    {
        var list = new JsonArray();
        foreach (var b in blocks)
        {
            var node = new JsonObject { ["n"] = b.Index };
            foreach (var prop in JsonNode.Parse(b.Src!.Value.GetRawText())!.AsObject().ToList())
                node[prop.Key] = prop.Value?.DeepClone();
            list.Add(node);
        }
        return list;
    }

    /// <summary>Wie <c>nestBlocks</c> (sourceText.ts): Aussagen mit <c>id</c> nehmen die Blöcke mit <c>in</c> = id in ihre <c>blocks</c>.</summary>
    public static JsonArray NestedBlocks(IEnumerable<AiAccess.TextBlock> blocks)
    {
        var top = new JsonArray();
        var open = new Dictionary<string, JsonArray>();
        foreach (var b in blocks)
        {
            var node = JsonNode.Parse(b.Src!.Value.GetRawText())!.AsObject();
            var inside = node["in"]?.GetValue<string>();
            node.Remove("in");
            var into = inside is not null && open.TryGetValue(inside, out var parent) ? parent : top;
            if (node["type"]?.GetValue<string>() == "statement" && node["id"]?.GetValue<string>() is string id)
            {
                node.Remove("id");
                var children = new JsonArray();
                node["blocks"] = children;
                open[id] = children;
            }
            into.Add(node);
        }
        return top;
    }

    /* -- 2026-12-10 — check_import "source-text" gegen den gespeicherten Text ----------------------------------------------- */

    /// <summary>
    /// Was ein Dokument "source-text" vom Gespeicherten braucht: je Werk (wie geschrieben) die Schlüssel seiner Teile — beim
    /// Werk des Dokuments mit <c>base</c>/<c>replace</c> alle (<c>null</c>). Ohne Netz prüfbar.
    /// </summary>
    public static Dictionary<string, HashSet<string>?> TextNeeds(string documentJson)
    {
        var needs = new Dictionary<string, HashSet<string>?>(StringComparer.OrdinalIgnoreCase);
        JsonDocument? inner = null;
        try
        {
            using var d = JsonDocument.Parse(documentJson);
            var root = d.RootElement;
            if (root.ValueKind == JsonValueKind.String) { inner = JsonDocument.Parse(root.GetString() ?? ""); root = inner.RootElement; }
            var docs = root.ValueKind == JsonValueKind.Array ? root.EnumerateArray().ToList() : [root];
            static string? S(JsonElement e, string name) => e.ValueKind == JsonValueKind.Object && e.TryGetProperty(name, out var v) && v.ValueKind == JsonValueKind.String && v.GetString()!.Trim().Length > 0 ? v.GetString()!.Trim() : null;
            void Want(string work, string? key)
            {
                if (!needs.TryGetValue(work, out var keys)) needs[work] = keys = [];
                if (keys is not null && key is not null) keys.Add(key);
            }
            foreach (var doc in docs)
            {
                if (S(doc, "work") is not string work) continue;
                Want(work, null);
                if (doc.TryGetProperty("base", out _) || doc.TryGetProperty("replace", out _)) needs[work] = null;
                var list = doc.TryGetProperty("portions", out var ps) && ps.ValueKind == JsonValueKind.Array ? ps.EnumerateArray().ToList() : [doc];
                foreach (var one in list)
                {
                    var portion = one.ValueKind == JsonValueKind.Object && one.TryGetProperty("portion", out var po) ? po : one;
                    Want(work, S(portion, "key"));
                    Want(work, S(portion, "oldKey"));
                    if (one.ValueKind != JsonValueKind.Object || !one.TryGetProperty("take", out var take) || take.ValueKind != JsonValueKind.Array) continue;
                    foreach (var x in take.EnumerateArray()) Want(S(x, "work") ?? work, S(x, "key"));
                }
            }
        }
        catch (JsonException) { }
        finally { inner?.Dispose(); }
        return needs;
    }

    /// <summary>
    /// Die gespeicherten Texte, die ein Dokument "source-text" ändert, für die Prüfung (importCheck/storedTexts.ts): je Werk sein
    /// Verzeichnis, und die gebrauchten Teile mit ihren Blöcken wie gespeichert. <c>null</c>: keiner betroffen.
    /// </summary>
    public static async Task<string?> StoredTextsJsonAsync(AiAccess.Opened o, string documentJson, CancellationToken ct)
    {
        var needs = TextNeeds(documentJson);
        if (needs.Count == 0) return null;
        var texts = new JsonArray();
        var notes = new List<string>();
        foreach (var (reference, keys) in needs)
        {
            if (o.Text(reference) is not AiAccess.TextDoc t) continue;
            if (!t.Readable) { notes.Add($"{t.WorkTitle ?? t.Work}: {AiAccess.UnreadableWhy(t)}"); continue; }
            var parts = new JsonArray();
            foreach (var p in t.Parts)
            {
                var part = new JsonObject { ["key"] = p.Key, ["label"] = p.Label, ["order"] = p.Order };
                if (p.First is not null) part["first"] = p.First;
                if (p.Last is not null) part["last"] = p.Last;
                if (p.Pages is { Length: 2 }) part["pages"] = new JsonArray(p.Pages[0], p.Pages[1]);
                if (keys is null || keys.Contains(p.Key))
                {
                    try
                    {
                        await AiAccess.EnsureAsync(t, p, ct);
                        if (p.Blocks.All(b => b.Src is not null)) part["blocks"] = new JsonArray(p.Blocks.Select(b => JsonNode.Parse(b.Src!.Value.GetRawText())).ToArray());
                        else notes.Add($"{t.WorkTitle ?? t.Work}: the snapshot is older than export_text — the owner opens the Library once to rebuild it");
                    }
                    catch (AiAccess.TextUnavailable e) { notes.Add($"{t.WorkTitle ?? t.Work} [{p.Key}]: {e.Message}"); }
                }
                parts.Add(part);
            }
            var one = new JsonObject
            {
                ["ref"] = reference, ["workId"] = t.Work, ["workTitle"] = o.WorkTitle(t), ["scheme"] = t.Scheme, ["collection"] = t.From.Name, ["parts"] = parts
            };
            if ((t.WorkKey ?? o.Get(t.Work)?.Key) is string key) one["workKey"] = key;
            if (t.Edition.ValueKind == JsonValueKind.Object) one["edition"] = JsonNode.Parse(t.Edition.GetRawText());
            texts.Add(one);
        }
        if (texts.Count == 0 && notes.Count == 0) return null;
        var result = new JsonObject { ["texts"] = texts };
        if (notes.Count > 0) result["note"] = string.Join("; ", notes.Distinct().Take(8));
        return result.ToJsonString();
    }
}
