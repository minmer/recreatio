using System.Text.Json;
using System.Text.Json.Nodes;
using Api;
using ModelContextProtocol;

/// <summary>
/// 2026-12-25 — <c>get_cantorium_sessions</c>: the studio's snapshot (<c>studio</c>, cantorium/links/aiBrief.ts) filtered, paged and
/// said per note — "bar 23, „on” in the bass: 25 ct flat, 40 ms late".
/// </summary>
internal static class StudioMcpChecks
{
    public static void Run(Action<bool, string> check)
    {
        static AiAccess.Snapshot Part(string part, string name, string studio, bool current = true)
        {
            var id = Guid.NewGuid();
            var doc = JsonDocument.Parse($$"""{ "v": 2, "library": "{{id}}", "part": "{{part}}", "name": "{{name}}", "madeAt": "2026-12-25T10:00:00Z", "notes": "", "kinds": [], "entries": [{ "id": "s1", "kind": "session", "title": "Wieczór", "data": { "title": "Wieczór" } }], "studio": {{studio}} }""");
            var snap = AiAccess.ReadSnapshot(id, part, doc.RootElement)!;
            snap.Current = current;
            return snap;
        }
        const string brief = """
        { "v": 1, "analysis": 1, "total": 2, "sessions": [
          { "id": "s1", "title": "Wieczór", "work": "Pieśni wieczorne", "number": "3", "mode": "score", "a4": 440, "stacked": true, "updatedAt": "2026-12-25T09:00:00Z",
            "score": { "file": "wieczor.musicxml", "title": "Wieczór", "from": "library", "library": { "libraryId": "L1", "entryId": "e-score" }, "measures": 16, "voices": ["Sopran", "Bas"] },
            "totals": { "tracks": 2, "takes": 3, "notes": 60, "listed": 3, "open": 2, "corrected": 1, "accepted": 0, "rejected": 1 },
            "tracks": [
              { "id": "tb", "name": "Bas", "role": "bass", "voice": "Bas", "takes": 2, "counts": [{ "lane": 2, "take": "k2", "recorded": "2026-12-24", "analysis": "ok" }],
                "limits": { "ct": 5, "ms": 7 }, "stats": { "notes": 30, "missing": 0, "pitch": { "n": 30, "meanAbs": 4.2, "median": -2, "worst": -25, "flat": 3, "sharp": 0 } },
                "corrected": { "notes": 1 }, "decided": { "accepted": 0, "rejected": 1 }, "open": { "total": 2, "clear": 1, "byKind": { "pitch": 1, "timing": 1 } },
                "todo": [{ "note": "t40", "bar": "12", "beat": 1, "syl": "on", "kind": "pitch", "strength": "clear", "size": 25 }],
                "notes": [
                  { "id": "t12", "at": 20.1, "bar": "5", "beat": 3, "syl": "nad", "words": "nad", "pitch": "D3", "ct": -9, "ms": 3, "fix": { "ct": 9 }, "after": { "ct": 0 } },
                  { "id": "t31", "at": 33.4, "bar": "9", "beat": 2.5, "syl": "la", "pitch": "B2", "ct": 6, "rejected": ["pitch"] },
                  { "id": "t40", "at": 41.2, "bar": "12", "beat": 1, "syl": "on", "words": "to był on", "pitch": "D3", "ct": -25, "ms": 40,
                    "open": [{ "kind": "pitch", "strength": "clear", "size": 25, "conf": 0.9, "why": "pitchFlat" }, { "kind": "timing", "strength": "mild", "size": 40, "conf": 0.8, "why": "onsetLate" }] } ] },
              { "id": "ts", "name": "Sopran", "role": "lead", "voice": "Sopran", "takes": 1, "counts": [{ "lane": 1, "take": "k3", "recorded": "2026-12-24", "analysis": "missing" }],
                "limits": { "ct": 8, "ms": 10 }, "stats": { "notes": 0, "missing": 0 }, "corrected": { "notes": 0 }, "decided": { "accepted": 0, "rejected": 0 },
                "open": { "total": 0, "clear": 0, "byKind": {} }, "todo": [], "notes": [] } ] },
          { "id": "s2", "title": "Rozgrzewka", "mode": "free", "a4": 442, "stacked": false, "updatedAt": "2026-12-20T09:00:00Z",
            "totals": { "tracks": 0, "takes": 0, "notes": 0, "listed": 0, "open": 0, "corrected": 0, "accepted": 0, "rejected": 0 }, "tracks": [] } ] }
        """;
        var studio = Part("studio", "Chór", brief);
        check(studio.Studio.ValueKind == JsonValueKind.Object && Part("writing", "Skryptorium", brief).Studio.ValueKind == JsonValueKind.Undefined,
            "get_cantorium_sessions: the snapshot's studio brief is read only for a studio");
        (string Title, string Url)? Entry(string id) => id == "e-score" ? ("Wieczór (nuty)", "https://recreatio.pl/#/workspace/library/L1/e-score") : null;
        AiMcpTools.CantoriumResult Of(string? session = null, string? track = null, bool open = false, bool? notes = null, int offset = 0, int limit = 5, int perTrack = 60, IReadOnlyList<AiAccess.Snapshot>? parts = null, int missing = 0) =>
            AiMcpTools.CantoriumOf(parts ?? [studio], missing, "https://recreatio.pl", Entry, null, session, track, open, notes, offset, limit, perTrack);
        static JsonObject Track(AiMcpTools.CantoriumResult r, int s, int t) => (JsonObject)((JsonArray)r.Sessions[s]!["tracks"]!)[t]!;
        static JsonArray Notes(JsonObject track) => (JsonArray)track["notes"]!;

        var all = Of();
        check(all.Total == 2 && !all.Notes && Track(all, 0, 0)["notes"] is null && Track(all, 0, 0)["notesListed"]!.GetValue<int>() == 3 && Track(all, 0, 0)["todo"]![0]!["say"]!.GetValue<string>() == "bar 12, beat 1 „on”: pitch clear 25 ct",
            "get_cantorium_sessions: several sessions give the summary per track, with what is open");
        check(all.Sessions[0]!["title"]!.GetValue<string>() == "Wieczór" && all.Sessions[0]!["url"]!.GetValue<string>().EndsWith("/s1/edycja", StringComparison.Ordinal)
            && all.Sessions[0]!["score"]!["libraryEntry"]!["title"]!.GetValue<string>() == "Wieczór (nuty)" && all.Studios[0].Sessions == 2,
            "get_cantorium_sessions: newest first, the session's address, the score's Library work when it is shared");
        var one = Of("wieczor");
        var say = Notes(Track(one, 0, 0))[2]!["say"]!.GetValue<string>();
        check(one.Total == 1 && one.Notes && say == "bar 12, beat 1 · „on” in „to był on” · D3 · -25 ct (flat), +40 ms (late) · open: pitch clear 25 ct (pitchFlat); timing mild 40 ms (onsetLate)",
            "get_cantorium_sessions: one session by its words gives the notes, each said with bar, syllable, cents and ms");
        check(Notes(Track(one, 0, 0))[0]!["say"]!.GetValue<string>() == "bar 5, beat 3 · „nad” · D3 · -9 ct (flat), +3 ms (late) · corrected: pitch +9 ct → now 0 ct"
            && Notes(Track(one, 0, 0))[1]!["say"]!.GetValue<string>().EndsWith("rejected: pitch", StringComparison.Ordinal), "get_cantorium_sessions: says what is corrected, what remains and what was rejected");
        check(Of("s1", open: true) is { } open && ((JsonArray)open.Sessions[0]!["tracks"]!).Count == 1 && Notes(Track(open, 0, 0)).Count == 1 && Of(open: true).Total == 1,
            "get_cantorium_sessions: open keeps only notes and tracks with open suggestions");
        check(Of(track: "bas") is { Total: 1, Notes: true } bass && ((JsonArray)bass.Sessions[0]!["tracks"]!).Count == 1 && Of(track: "harmony") is { Total: 0 },
            "get_cantorium_sessions: a track by its name or role");
        check(Of("s1", perTrack: 1) is { } cut && Notes(Track(cut, 0, 0)).Count == 1 && Notes(Track(cut, 0, 0))[0]!["id"]!.GetValue<string>() == "t40" && Track(cut, 0, 0)["cut"]!.GetValue<int>() == 2,
            "get_cantorium_sessions: the note limit keeps the clearest problem and says how many it cut");
        check(Of(limit: 1).NextOffset == 1 && Of(offset: 1, limit: 1).NextOffset is null && Of(notes: false, session: "s1").Notes == false, "get_cantorium_sessions: pages end; notes: false keeps the summary");
        check(Of("s1").Note.Contains("no analysis yet", StringComparison.Ordinal) && Of("s1", parts: [Part("studio", "Chór", brief, current: false)]).Note.Contains("older than the Cantorium", StringComparison.Ordinal),
            "get_cantorium_sessions: says when a take is not analysed and when the snapshot is old");
        check(Fails(() => Of("brak"), "not_found") && Fails(() => Of(parts: []), "not_found") && Fails(() => Of(parts: [], missing: 1), "not_ready")
            && Fails(() => Of(parts: [Part("studio", "Pusty", "null")]), "not_ready"), "get_cantorium_sessions: says when there is nothing");
        check(AiMcp.Instructions.Contains("get_cantorium_sessions", StringComparison.Ordinal) && AiMcpTools.CantoriumHint.Contains("negative = flat", StringComparison.Ordinal),
            "get_cantorium_sessions: the instructions lead to it; the hint explains the units");
    }

    private static bool Fails(Action action, string code)
    {
        try { action(); return false; } catch (McpException e) { return e.Message.StartsWith(code + ":", StringComparison.Ordinal); }
    }
}
