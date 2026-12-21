using System.Text.Json;
using Api;

/// <summary>2026-12-21 — the words of a text, counted as in the browser: the same table as <c>app-text-lab-check.mjs</c>.</summary>
internal static class TextWordChecks
{
    /// <summary>2026-12-21 — the texts of a text lab, found in a document and read out of the collections of an access — then the solution tried by the script.</summary>
    public static async Task LabAsync(Action<bool, string> check)
    {
        const string snapshot = """
            { "v": 1, "library": "01a16af6-5b29-76c6-8d33-426fc1048c6b", "name": "Teksty", "texts": [ { "id": "tx", "work": "w1", "workKey": "test-bt", "scheme": "bible", "parts": [
              { "key": "Mt", "label": "Mateusz", "order": 1, "first": "Mt 1,1", "blocks": [ { "type": "paragraph", "loc": "Mt 1,1", "at": "Mt 1,1", "text": "Rodowód.", "src": { "type": "paragraph", "loc": "Mt 1,1", "text": "Rodowód." } } ] },
              { "key": "Lk", "label": "Łukasz", "order": 2, "first": "Łk 4,16", "blocks": [
                { "type": "paragraph", "loc": "Łk 4,16", "at": "Łk 4,16", "text": "Wszedł do synagogi i wstał.", "src": { "type": "paragraph", "loc": "Łk 4,16", "text": "Wszedł do synagogi i wstał." } },
                { "type": "paragraph", "loc": "Łk 4,17", "at": "Łk 4,17", "text": "Podano mu księgę.", "src": { "type": "paragraph", "loc": "Łk 4,17", "text": "Podano mu księgę." } } ] } ] } ] }
            """;
        using var doc = JsonDocument.Parse(snapshot);
        using var o = new AiAccess.Opened { Id = Guid.Empty, Expires = DateTimeOffset.MaxValue, Base = "/ai/T", Area = "Szkoła" };
        o.Parts.Add(AiAccess.ReadSnapshot(Guid.Parse("01a16af6-5b29-76c6-8d33-426fc1048c6b"), "books", doc.RootElement)!);
        static string Question(string loc, string work, int last) => $$"""
            { "form": "interactive", "prompt": "Pokoloruj czynność", "drawing": { "size": [360, 640], "alt": "tekst", "elements": [ { "type": "world" } ],
              "world": { "textKit": { "kind": "text", "unit": "word", "categories": [ { "id": "act", "label": "Czynność", "color": "accent", "letter": "A" } ] },
                "texts": [ { "id": "lk", "work": "{{work}}", "loc": "{{loc}}" } ],
                "segments": [ { "id": "s1", "text": "lk", "loc": "Łk 4,16", "words": [1, {{last}}], "cat": "act" } ] } } }
            """;
        var good = Question("Łk 4,16-17", "@test-bt", 3);
        var needs = AiMcpTools.LabTextNeeds([good, $"{{\"a\":[{{\"drawing\":{JsonSerializer.Serialize(JsonDocument.Parse(good).RootElement.GetProperty("drawing").GetRawText())}}}]}}", """{"texts":"no lab"}""", null, "no json texts"]);
        check(needs is [("@test-bt", "Łk 4,16-17")], $"the texts of the labs of a document, each once, also in a drawing kept as text: {string.Join("; ", needs)}");
        var texts = await AiMcpTools.LabTextsJsonAsync(o, needs, CancellationToken.None);
        check(texts is not null && texts.Contains("Podano") && !texts.Contains("Rodow") && texts.Contains("\"blocks\""), $"their blocks, only those of the place: {texts}");
        async Task<AiMcpTools.CheckDrawingResult> CheckAsync(string question, string? given) => AiMcpTools.DrawingResultOf((await ImportCheck.RunDrawingAsync(
            $"{{\"question\":{question},\"lang\":\"en\",\"devices\":[\"phone\"],\"maxBoxes\":0{(given is null ? "" : $",\"labTexts\":{given}")}}}", "en", CancellationToken.None)).Json, null, null, null, null, 0);
        async Task<string?> For(string question) => await AiMcpTools.LabTextsJsonAsync(o, AiMcpTools.LabTextNeeds([question]), CancellationToken.None);
        var clean = await CheckAsync(good, texts);
        check(!clean.Problems.Any(p => p.Contains("Łk")), $"with its texts nothing is missing: {string.Join(" | ", clean.Problems)}");
        var away = Question("Mk 1,1", "@test-bt", 3);
        var lost = await CheckAsync(away, await For(away));
        check(lost.Problems.Any(p => p.Contains("Mk 1,1 (the place is not in the text)") && p.Contains("not tried")), $"a place that is not there is named with its reason: {string.Join(" | ", lost.Problems)}");
        var unknown = Question("Łk 4,16", "@other", 3);
        check((await For(unknown))!.Contains("no full text of this work"), "a work outside the collections of this access: no words, a reason");
        var far = Question("Łk 4,16-17", "@test-bt", 40);
        var beyond = await CheckAsync(far, await For(far));
        check(beyond.Problems.Any(p => p.Contains("segments[0]")), $"an address beyond the words of its verse: {string.Join(" | ", beyond.Problems)}");
    }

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
