using System.Text.Json;
using System.Text.RegularExpressions;

namespace Api;

/// <summary>
/// 2026-12-21 — WORDS WITH STABLE NUMBERS, exactly as the browser counts them (<c>frontend/src/app/library/words.ts</c>, tokenizer
/// version 1): a word is a run of letters and digits with an apostrophe or a hyphen inside it; page marks, footnotes, uncertain
/// readings, gaps, references and formulas are no words. A text lab, a quotation and an agent name the same words by the same
/// numbers (<c>{"work","loc","words":[a,b]}</c>, counted from 1 in the block of that place). Both sides are checked against the
/// same table, <c>frontend/scripts/fixtures/words-vectors.json</c> (here: <c>TextWordChecks</c>).
/// Known difference: letters outside the BMP are words in the browser only (.NET expressions see UTF-16 units).
/// </summary>
public static partial class AiAccess
{
    [GeneratedRegex(@"\[[^\]\n]{0,40}\]|\$\$[\s\S]*?\$\$|\$[^$\n]*\$|\{\{[^}\n]*\}\}", RegexOptions.CultureInvariant)]
    private static partial Regex NoWord();

    [GeneratedRegex(@"[\p{L}\p{N}][\p{L}\p{N}\p{M}]*(?:['’\-‐][\p{L}\p{N}][\p{L}\p{N}\p{M}]*)*", RegexOptions.CultureInvariant)]
    private static partial Regex OneWord();

    /// <summary>The words of a text, in order: word n is <c>[n - 1]</c>.</summary>
    public static List<string> WordsOf(string text) =>
        OneWord().Matches(NoWord().Replace(text, m => new string(' ', m.Length))).Select(m => text.Substring(m.Index, m.Length)).ToList();

    /// <summary>The numbered words of a block — <c>null</c>: a block without running text (only paragraphs, headings and quotes have some).</summary>
    public static List<string>? WordsOf(TextBlock block)
    {
        if (block.Type is not ("paragraph" or "heading" or "quote")) return null;
        /* the text as it is stored; an older snapshot has only the text as it is shown */
        var stored = block.Src is JsonElement src && src.TryGetProperty("text", out var own) && own.ValueKind == JsonValueKind.String ? own.GetString() : null;
        return WordsOf(stored ?? block.Text);
    }
}
