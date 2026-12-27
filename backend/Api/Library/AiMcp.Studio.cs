using System.ComponentModel;
using System.Globalization;
using System.Text.Json;
using System.Text.Json.Nodes;
using Kernel;
using ModelContextProtocol;
using ModelContextProtocol.Server;

namespace Api;

/// <summary>
/// 2026-12-25 — THE CANTORIUM OVER MCP (documentation/MCP.md "Cantorium", documentation/CANTORIUM.md). The browser of someone who
/// records in a studio builds its snapshot with the app's own code (<c>cantorium/links/aiBrief.ts</c>, snapshot field <c>studio</c>):
/// sessions with their score, tracks with the takes that count, and per note with something to say its bar, beat, syllable, written
/// pitch, the deviation in cents and ms, what is corrected and what is still open. Here it is filtered, paged and said in one line per
/// note, so an assistant can coach ("bar 23, „on” in the bass: 25 ct flat, 40 ms late"). Never audio, never a singer's name.
/// </summary>
public sealed partial class AiMcpTools
{
    public sealed record CantoriumStudio(string CollectionId, string Collection, string? SnapshotMadeAt, bool SnapshotCurrent, int Sessions, int? Cut, int? AnalysisVersion);
    public sealed record CantoriumResult(IReadOnlyList<CantoriumStudio> Studios, int Total, int Offset, int? NextOffset, bool Notes, JsonArray Sessions, string Hint, string Note);

    /// <summary>The shape of the brief this service reads (<c>studio.v</c>, aiBrief.ts <c>BRIEF_VERSION</c>).</summary>
    private const int StudioBriefVersion = 1;

    internal const string CantoriumHint =
        "Units: ct = cents, 100 ct = one semitone; a note's ct is the sung pitch (its stable center) minus the written one — negative = flat, positive = sharp. " +
        "ms = milliseconds: a note's ms is when it was sung (the vowel onset) minus when the score places it, endMs the same for its end — positive = late, negative = early. " +
        "bar is the bar label as printed, beat counts from 1 inside the bar (1.5 = halfway after beat 1); syl is the sung syllable, words the words ending with it; pitch is the written sounding pitch (C4 = middle C). " +
        "limits per track: smaller deviations are left alone. fix = what the edit list already corrects and by how much, after = what remains; open = suggestions nobody decided yet (kind, strength mild/clear, size in ct, ms or dB, conf 0–1, why = reason key); accepted/rejected = what was decided. " +
        "counts = the takes that count (the active take, or the comp's takes with the bars they cover); analysis other than ok: that take is not analysed yet (opening the session in the Cantorium does it). " +
        "transpose = the row is sung that many semitones from the written notes on purpose (−12: an octave lower; note.pitch is what to sing, note.written what is written) — never call it a mistake; singerNo = which row of a written voice that has several singers, whose takes are never compared with each other; counts.sungElsewhere = a take sung as something else than its row says. " +
        "regie (only when the singer worked in the control room) = where the voice stands, as the control room last wrote it (at): phrases with state good / mine (chosen by the singer) / question / again (sing again) / missing (not recorded), the take that plays and its score 0–100; questions = still to be answered (between: take, edit = as sung or corrected, strength, cut); " +
        "marks = where the singer pressed „something is wrong” or „beautiful” while listening, with chips (what they heard) and state open / fixed / left / again; singAgain = places to record once more with why (reason key; weak = weak in every take, cause unknown) and who asked; decided = phrases the singer settled — never suggest changing these unasked. " +
        "Coach with bar numbers and syllables, e.g. „bar 23, „on” in „to był on”: 25 ct flat and 40 ms late — aim higher and come in later”; prefer patterns (stats, todo, singer.tendencies) over single notes, and singing it again over correcting it.";

    private static JsonObject? StudioBriefOf(AiAccess.Snapshot part) =>
        part.Studio.ValueKind == JsonValueKind.Object ? JsonNode.Parse(part.Studio.GetRawText()) as JsonObject : null;

    /// <summary>
    /// The sessions of the shared Cantoria, filtered — pure, so it can be checked. <paramref name="missing"/>: studios of this access
    /// without a snapshot; <paramref name="entry"/> names an entry of this access (the score's Library work) by its id.
    /// </summary>
    public static CantoriumResult CantoriumOf(
        IReadOnlyList<AiAccess.Snapshot> parts, int missing, string app, Func<string, (string Title, string Url)?> entry,
        string? collection, string? session, string? track, bool open, bool? notes, int offset, int limit, int perTrack)
    {
        var studios = parts.Where(p => p.Part == "studio").ToList();
        if (!string.IsNullOrWhiteSpace(collection))
        {
            var wanted = collection.Trim();
            studios = studios.Where(p => string.Equals(Ids.ToText(p.LibraryId), wanted, StringComparison.OrdinalIgnoreCase) || AiAccess.Fold(p.Name) == AiAccess.Fold(wanted)).ToList();
        }
        if (studios.Count == 0)
            throw new McpException(missing > 0 && string.IsNullOrWhiteSpace(collection)
                ? "not_ready: the shared Cantorium has no snapshot yet — it is built in the browser of someone who records there (when they open the Cantorium in Recreatio)."
                : "not_found: no Cantorium (studio) is shared with this access" + (string.IsNullOrWhiteSpace(collection) ? "" : $" under „{collection}”") + ". See list_collections; the owner adds the Cantorium to the AI link in Recreatio.");

        var said = new List<string>();
        var briefs = new List<(AiAccess.Snapshot Part, JsonObject Brief)>();
        foreach (var p in studios)
        {
            var brief = StudioBriefOf(p);
            if (brief is null) { said.Add($"„{p.Name}” has no session summary in its snapshot yet (built by an older app) — it comes with the next rebuild."); continue; }
            if (Cant.Num(brief, "v") is double v && v > StudioBriefVersion) said.Add($"„{p.Name}” was summarised by a newer app (v{v.ToString(CultureInfo.InvariantCulture)}); fields this service does not know are passed on as they are.");
            if (!p.Current) said.Add($"The snapshot of „{p.Name}” is older than the Cantorium — say so before relying on it.");
            briefs.Add((p, brief));
        }
        if (briefs.Count == 0)
            throw new McpException("not_ready: the shared Cantorium's snapshot carries no session summary yet — it is rebuilt in the browser of someone who records there (when they open the Cantorium in Recreatio).");

        var rows = briefs.SelectMany(b => Arr(b.Brief, "sessions").OfType<JsonObject>().Select(s => (b.Part, Session: s)))
            .OrderByDescending(r => S(r.Session, "updatedAt") ?? "", StringComparer.Ordinal).ToList();

        if (!string.IsNullOrWhiteSpace(session))
        {
            var wanted = session.Trim();
            var byId = rows.Where(r => string.Equals(S(r.Session, "id"), wanted, StringComparison.OrdinalIgnoreCase)).ToList();
            var words = AiAccess.Fold(wanted).Split(' ', StringSplitOptions.RemoveEmptyEntries);
            var hits = byId.Count > 0 ? byId : rows.Where(r => words.All(w => Cant.SessionText(r.Session).Contains(w, StringComparison.Ordinal))).ToList();
            if (hits.Count == 0)
                throw new McpException($"not_found: no session „{session}”. Sessions: {string.Join(", ", rows.Take(20).Select(r => $"„{S(r.Session, "title")}” ({S(r.Session, "id")})"))}.");
            rows = hits;
        }

        /* Tracks by id or words; with open only tracks with something open. A session without a track left falls away. */
        var trackWords = AiAccess.Fold(track).Split(' ', StringSplitOptions.RemoveEmptyEntries);
        bool TrackKept(JsonObject t) =>
            (trackWords.Length == 0 || string.Equals(S(t, "id"), track?.Trim(), StringComparison.OrdinalIgnoreCase) || trackWords.All(w => Cant.TrackText(t).Contains(w, StringComparison.Ordinal)))
            && (!open || (Cant.Num(t["open"] as JsonObject, "total") ?? 0) > 0);
        if (trackWords.Length > 0 || open)
            rows = rows.Where(r => Arr(r.Session, "tracks").OfType<JsonObject>().Any(TrackKept)).ToList();

        if (offset < 0 || offset > rows.Count) throw new McpException("invalid_offset: offset must be between 0 and total.");
        var page = rows.Skip(offset).Take(Math.Clamp(limit, 1, 10)).ToList();
        var detailed = notes ?? (!string.IsNullOrWhiteSpace(session) || trackWords.Length > 0 || rows.Count == 1);
        var max = Math.Clamp(perTrack, 1, 200);

        var outRows = new JsonArray();
        foreach (var (part, s) in page)
        {
            var one = Clone(s);
            var lib = Ids.ToText(part.LibraryId);
            one["collectionId"] = lib;
            one["collection"] = part.Name;
            one["url"] = $"{app}/#/workspace/cantorium/{lib}/{S(s, "id")}/edycja";
            if (one["score"] is JsonObject score)
                foreach (var (from, to) in new[] { ("library", "libraryEntry"), ("scriptorium", "scriptoriumEntry") })
                    if (S(score[from] as JsonObject, "entryId") is string entryId && entry(entryId) is { } found)
                        score[to] = new JsonObject { ["title"] = found.Title, ["url"] = found.Url };
            var tracks = new JsonArray();
            foreach (var t in Arr(s, "tracks").OfType<JsonObject>().Where(TrackKept))
            {
                var tr = Clone(t);
                var all = Arr(t, "notes").OfType<JsonObject>().Where(n => !open || Arr(n, "open").Count > 0).ToList();
                foreach (var todo in Arr(tr, "todo").OfType<JsonObject>()) todo["say"] = Cant.TodoSay(todo);
                if (detailed)
                {
                    var kept = all.Count <= max ? all : all.OrderByDescending(Cant.Weight).ThenByDescending(n => Cant.Size(n, t["limits"] as JsonObject)).Take(max).OrderBy(n => Cant.Num(n, "at") ?? 0).ToList();
                    var listed = new JsonArray();
                    foreach (var n in kept) { var note = Clone(n); note["say"] = Cant.NoteSay(n); listed.Add(note); }
                    tr["notes"] = listed;
                    var cut = (open ? 0 : (int)(Cant.Num(t, "cut") ?? 0)) + all.Count - kept.Count;
                    if (cut > 0) tr["cut"] = cut; else tr.Remove("cut");
                    if (open) tr.Remove("other");
                }
                else
                {
                    tr.Remove("notes");
                    tr.Remove("other");
                    tr["notesListed"] = all.Count + (open ? 0 : (int)(Cant.Num(t, "cut") ?? 0));
                }
                tracks.Add(tr);
            }
            one["tracks"] = tracks;
            outRows.Add(one);
        }
        int? next = offset + page.Count < rows.Count ? offset + page.Count : null;

        var analysisMissing = page.Sum(r => Arr(r.Session, "tracks").OfType<JsonObject>().Sum(t => Arr(t, "counts").OfType<JsonObject>().Count(c => S(c, "analysis") is string a && a != "ok")));
        if (analysisMissing > 0) said.Add($"{analysisMissing} take(s) that count have no analysis yet (counts[].analysis) — their notes are missing until the session is opened in the Cantorium.");
        if (!detailed) said.Add("Summary per track only — give session (or track, or notes: true) for the notes, each with a say line.");
        if (missing > 0) said.Add($"{missing} shared Cantorium/Cantoria without a snapshot yet.");

        return new(
            briefs.Select(b => new CantoriumStudio(Ids.ToText(b.Part.LibraryId), b.Part.Name, b.Part.MadeAt, b.Part.Current, Arr(b.Brief, "sessions").Count,
                Cant.Num(b.Brief, "cut") is double c ? (int)c : null, Cant.Num(b.Brief, "analysis") is double a ? (int)a : null)).ToList(),
            rows.Count, offset, next, detailed, outRows, CantoriumHint, string.Join(" ", said));
    }

    /// <summary>Reading and saying the brief's notes — in English, numbers as the brief rounded them.</summary>
    private static class Cant
    {
        public static double? Num(JsonObject? o, string key) => o?[key] is JsonValue v && v.TryGetValue<double>(out var d) && double.IsFinite(d) ? d : null;
        private static bool Flag(JsonObject? o, string key) => o?[key] is JsonValue v && v.TryGetValue<bool>(out var b) && b;
        private static string Fmt(double x) => x.ToString("0.##", CultureInfo.InvariantCulture);
        private static string Signed(double x) => (x > 0 ? "+" : "") + Fmt(x);
        private static string Strs(JsonObject o, string key) => string.Join(", ", Arr(o, key).Select(x => x is JsonValue v && v.TryGetValue<string>(out var s) ? s : null).OfType<string>());

        public static string SessionText(JsonObject s) =>
            AiAccess.Fold(string.Join(' ', S(s, "title"), S(s, "work"), S(s, "number"), S(s["score"] as JsonObject, "title"), S(s["score"] as JsonObject, "file")));
        public static string TrackText(JsonObject t) => AiAccess.Fold(string.Join(' ', S(t, "name"), S(t, "role"), S(t, "voice")));

        /// <summary>The unit of a suggestion's size by its kind (aiBrief.ts: dB kinds one decimal, the rest cents or ms).</summary>
        private static string UnitOf(string? kind) => kind switch
        {
            "pitch" or "drift" or "release" or "interval" => "ct",
            "level" or "clip" or "plosive" or "sibilance" or "breath" or "noise" => "dB",
            _ => "ms"
        };

        /// <summary>How much a note needs saying when the page cuts: open clear 3, open 2, corrected or decided 1.</summary>
        public static int Weight(JsonObject n)
        {
            var open = Arr(n, "open").OfType<JsonObject>().ToList();
            if (open.Any(o => S(o, "strength") == "clear")) return 3;
            if (open.Count > 0) return 2;
            return n["fix"] is JsonObject || Arr(n, "accepted").Count > 0 || Arr(n, "rejected").Count > 0 || Flag(n, "missing") ? 1 : 0;
        }

        /// <summary>How large a note's problem is against the track's thresholds (ct, ms; dB in steps of 3) — as aiBrief.ts orders them.</summary>
        public static double Size(JsonObject n, JsonObject? limits)
        {
            double ct = Num(limits, "ct") is double c && c > 0 ? c : 5, ms = Num(limits, "ms") is double m && m > 0 ? m : 7;
            double Rel(JsonObject o) => (Num(o, "size") ?? 0) / (UnitOf(S(o, "kind")) switch { "ct" => ct, "dB" => 3, _ => ms });
            return Math.Max(Arr(n, "open").OfType<JsonObject>().Select(Rel).DefaultIfEmpty(0).Max(), Math.Max(Math.Abs(Num(n, "ct") ?? 0) / ct, Math.Abs(Num(n, "ms") ?? 0) / ms));
        }

        private static string Place(JsonObject n)
        {
            var bar = S(n, "bar");
            var where = bar is null ? $"{Fmt(Num(n, "at") ?? 0)} s" : Num(n, "beat") is double beat ? $"bar {bar}, beat {Fmt(beat)}" : $"bar {bar}";
            return Num(n, "take") is double take ? $"{where} (take {Fmt(take)})" : where;
        }

        private static string Open(JsonObject o)
        {
            var kind = S(o, "kind");
            var size = Num(o, "size") is double x && x != 0 ? $" {Fmt(x)} {UnitOf(kind)}" : "";
            return $"{kind} {S(o, "strength")}{size}" + (S(o, "why") is string why ? $" ({why})" : "");
        }

        private static string Fix(JsonObject f)
        {
            var parts = new List<string>();
            if (Num(f, "ct") is double ct) parts.Add($"pitch {Signed(ct)} ct");
            if (Num(f, "ms") is double ms) parts.Add($"onset {Signed(ms)} ms");
            if (Num(f, "endMs") is double end) parts.Add($"end {Signed(end)} ms");
            if (Num(f, "db") is double db) parts.Add($"level {Signed(db)} dB");
            if (Num(f, "drift") is double drift) parts.Add($"drift ×{Fmt(drift)}");
            if (Num(f, "vibRate") is double rate) parts.Add($"vibrato rate ×{Fmt(rate)}");
            if (Num(f, "vibDepth") is double depth) parts.Add($"vibrato depth ×{Fmt(depth)}");
            if (Num(f, "retuneMs") is double retune) parts.Add($"retune {Fmt(retune)} ms");
            if (Num(f, "glideTime") is double glide) parts.Add($"glide time ×{Fmt(glide)}");
            if (Num(f, "glideDepth") is double glideDepth) parts.Add($"glide depth ×{Fmt(glideDepth)}");
            if (Num(f, "formant") is double formant) parts.Add($"formant {Signed(formant)} st");
            if (S(f, "tier") is string tier) parts.Add($"renderer {tier}");
            if (Flag(f, "byHand")) parts.Add("by hand");
            return string.Join(", ", parts);
        }

        /// <summary>One line per note: where, what was sung, how far off, what is corrected, what is open.</summary>
        public static string NoteSay(JsonObject n)
        {
            var bits = new List<string> { Place(n) };
            if (S(n, "syl") is string syl) bits.Add(S(n, "words") is string words && AiAccess.Fold(words) != AiAccess.Fold(syl) ? $"„{syl}” in „{words}”" : $"„{syl}”");
            if (S(n, "pitch") is string pitch) bits.Add(pitch);
            if (S(n, "hit") is string hit) bits.Add($"VP {hit}");
            if (Flag(n, "missing")) bits.Add("not sung");
            var off = new List<string>();
            if (Num(n, "ct") is double ct) off.Add($"{Signed(ct)} ct" + (ct < 0 ? " (flat)" : ct > 0 ? " (sharp)" : ""));
            if (Num(n, "ms") is double ms) off.Add($"{Signed(ms)} ms" + (ms > 0 ? " (late)" : ms < 0 ? " (early)" : ""));
            if (Num(n, "endMs") is double end && end != 0) off.Add($"end {Signed(end)} ms" + (end > 0 ? " (late)" : " (early)"));
            if (off.Count > 0) bits.Add(string.Join(", ", off));
            if (Flag(n, "review")) bits.Add("alignment uncertain");
            if (n["fix"] is JsonObject fix && Fix(fix) is { Length: > 0 } fixText)
            {
                var after = n["after"] as JsonObject;
                var left = new List<string>();
                if (Num(after, "ct") is double act) left.Add($"{Signed(act)} ct");
                if (Num(after, "ms") is double ams) left.Add($"{Signed(ams)} ms");
                if (Num(after, "endMs") is double aend) left.Add($"end {Signed(aend)} ms");
                bits.Add($"corrected: {fixText}" + (left.Count > 0 ? $" → now {string.Join(", ", left)}" : ""));
            }
            var open = Arr(n, "open").OfType<JsonObject>().ToList();
            if (open.Count > 0) bits.Add($"open: {string.Join("; ", open.Select(Open))}");
            if (Strs(n, "accepted") is { Length: > 0 } yes) bits.Add($"accepted: {yes}");
            if (Strs(n, "rejected") is { Length: > 0 } no) bits.Add($"rejected: {no}");
            return string.Join(" · ", bits);
        }

        public static string TodoSay(JsonObject t)
        {
            var where = S(t, "bar") is string bar ? (Num(t, "beat") is double beat ? $"bar {bar}, beat {Fmt(beat)}" : $"bar {bar}") : S(t, "note") ?? "";
            var syl = S(t, "syl") is string s ? $" „{s}”" : "";
            var kind = S(t, "kind");
            var size = Num(t, "size") is double x && x != 0 ? $" {Fmt(x)} {UnitOf(kind)}" : "";
            return $"{where}{syl}: {kind} {S(t, "strength")}{size}";
        }
    }

    [McpServerTool(Name = "get_cantorium_sessions", Title = "Cantorium — sesje, ścieżki, nuty", ReadOnly = true, Destructive = false, Idempotent = true, OpenWorld = false, UseStructuredContent = true)]
    [Description("The recording sessions of the shared Cantorium (studio), for coaching singers note by note. Per session: title, work and number, mode (score or free), A4, the score (file, version, its Library work when shared here) and an url to the session in the app. Per track: name, role (lead, harmony, bass, double, vp), score voice, takes and which count, the singer profile's tendencies, the thresholds below which nothing is corrected, stats (pitch and onset: mean, median, worst, how many flat/sharp/late/early), what was corrected, accepted and rejected, what is still open (todo, the clearest first), and regie: the control room's state per phrase, open questions, the singer's own marks with what they heard, the places to sing again with reasons, and what was decided. Per note with something to say (with session or track, or notes: true): bar and beat, syllable and words, the written pitch, the deviation in cents and ms, the correction and what remains, the open suggestions — and a say line, e.g. „bar 23, beat 1 · „on” in „to był on” · D3 · -25 ct (flat), +40 ms (late) · open: pitch clear 25 ct (pitchFlat)”. hint explains the units. Filter by session words, track, only open problems. Never audio. Read-only.")]
    public static async Task<CantoriumResult> GetCantoriumSessions(
        IHttpContextAccessor http, Db db, IConfiguration config,
        [Description("Cantorium (studio) id or name; empty: every shared one.")] string? collection = null,
        [Description("A session id, or words of its title, work, number or score, e.g. „Wieczór”, „nr 3”.")] string? session = null,
        [Description("Only this track: its id, or words of its name, role (lead, harmony, bass, double, vp) or score voice, e.g. „bas”.")] string? track = null,
        [Description("Only notes and tracks with open suggestions.")] bool open = false,
        [Description("true: with the notes; false: only the summary per track; empty: notes when a session or track is chosen or only one session matches.")] bool? notes = null,
        int offset = 0,
        [Description("Sessions per page, 1–10.")] int limit = 5,
        [Description("At most so many notes per track, 1–200; the clearest problems stay.")] int perTrack = 60,
        CancellationToken cancellationToken = default)
    {
        using var o = await OpenAsync(http, db, config, cancellationToken);
        return CantoriumOf(o.Parts, o.Missing.Count(m => m.Part == "studio"), AppOrigin(config),
            id => o.Get(id) is AiAccess.Item item && item.From.Part != "studio" ? (item.Title, o.Url(item)) : null,
            collection, session, track, open, notes, offset, limit, perTrack);
    }
}
