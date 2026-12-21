using System.Text.Json;
using Api;

/// <summary>2026-12-21 — the words of a text, counted as in the browser: the same table as <c>app-text-lab-check.mjs</c>.</summary>
internal static class TextWordChecks
{
    public static void Run(Action<bool, string> check)
    {
        using var table = JsonDocument.Parse(File.ReadAllText(Path.Combine(AppContext.BaseDirectory, "words-vectors.json")));
        var count = 0;
        foreach (var row in table.RootElement.EnumerateArray())
        {
            var text = row.GetProperty("text").GetString()!;
            var want = row.GetProperty("words").EnumerateArray().Select(w => w.GetString()!).ToList();
            var got = AiAccess.WordsOf(text);
            check(got.SequenceEqual(want, StringComparer.Ordinal), $"words of „{text}”: {string.Join("|", got)}");
            count++;
        }
        check(count >= 10, "the shared table of words is there");
        AiAccess.TextBlock Block(string type, string text, string? src = null) =>
            new() { Index = 0, Type = type, Text = text, Src = src is null ? null : JsonDocument.Parse(src).RootElement };
        check(AiAccess.WordsOf(Block("page", "[s. 47]")) is null && AiAccess.WordsOf(Block("note", "Por. J 18"))is null, "a page mark and a note have no numbered words");
        check(AiAccess.WordsOf(Block("quote", "> Dziś spełniły się", """{"type":"quote","text":"Dziś spełniły się"}""")) is ["Dziś", "spełniły", "się"], "a block's words come from its stored text");
    }
}
