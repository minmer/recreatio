using System.Collections.Concurrent;
using System.ComponentModel;
using System.Text.Json;
using Kernel;
using ModelContextProtocol;
using ModelContextProtocol.Server;

namespace Api;

/// <summary>
/// 2026-11-22 (Eigentümer, „Gute Welten", I2) — DIE KONTROLLE EINER WELT, nur lesend: was eine Baza wiedzy nach dem Leitfaden
/// <c>guide-good-world</c> noch braucht — je Baza, Turm und Pfad ein Befund mit Code, Gewicht (must / should / info), dem Eintrag
/// mit seinem bleibenden Namen und einem Satz, was ihn behebt. Sie blockiert nie einen Import.
///
/// <para>
/// <b>Derselbe Code wie in der App</b> (Tworzenie → Import → „Do zrobienia" → „Kontrola świata"): <c>frontend/src/app/cogita/worldChecks.ts</c>.
/// 2026-12-06 — der Browser, der die Abschrift baut, rechnet ihn mit (aiSnapshot.ts, <c>setup.worldChecks</c>, alle drei Sprachen;
/// ~1 s je Sprache für 10 000 Einträge); hier wird nur gelesen, gefiltert und geblättert (<see cref="WorldChecksOfSnapshot"/>).
/// Eine ältere Abschrift ohne Befunde: gebündelt in <c>ImportCheck.js</c> mit Jint (<see cref="ImportCheck.RunWorldChecksAsync"/>) —
/// nur bis <see cref="WorldChecksServerMaxEntries"/> Einträge (eine grössere lief in Zeitgrenzen und aus dem Speicher); das
/// Ergebnis bleibt je Abschrift und Sprache eine Weile liegen, damit Seiten (<c>offset</c>) nicht jedes Mal neu rechnen.
/// </para>
/// </summary>
public sealed partial class AiMcpTools
{
    public sealed record WorldCheckRef(string Id, string Name, string Label);
    public sealed record WorldFindingInfo(string Code, string Weight, string Message, string Fix, WorldCheckRef? Entity, WorldCheckRef? Tower, WorldCheckRef? Path, string? Step);
    public sealed record WorldCodeCount(string Code, string Weight, int Count);
    public sealed record WorldChecksResult(
        string Collection, string CollectionId, bool? SnapshotCurrent, string? MadeAt, string Note,
        int Towers, int Paths, int Questions, int Slides, int FeedbackOpen,
        int Must, int Should, int Info, IReadOnlyList<WorldCodeCount> Codes,
        int Total, int Offset, int? Next, IReadOnlyList<WorldFindingInfo> Findings, long Milliseconds, bool Cached);

    /// <summary>Höchstens so viele Befunde je Antwort (die übrigen mit <c>offset</c>).</summary>
    private const int WorldChecksMax = 300;
    private const int WorldChecksDefault = 100;
    private static readonly TimeSpan WorldChecksKeep = TimeSpan.FromMinutes(15);
    private static readonly ConcurrentDictionary<string, (DateTime At, string Json, long Ms)> WorldChecksMemo = new();
    private static readonly ConcurrentDictionary<string, Lazy<Task<ImportCheck.Outcome>>> WorldChecksRunning = new();

    private const string WorldChecksNote =
        "World checks of guide-good-world (read it first: get_import_format guide-good-world). Every finding has a code, a weight (must: the app does not work as intended; should: a rule of the guide is broken; info: a hint, look and decide), the entity with its lasting name as an import uses it, its tower and path, the step, the message and how to fix it. Nothing is blocked. " +
        "The checks see the form, not the content: whether a slide explains, whether a question is worth asking, whether a story is worth hearing only reading shows. Together with get_feedback the list is your to-do list; begin with every must, then path.wrongSameAsRight, mistakeTag.noHelp, path.repeatsAtEnd, path.roads, story.noNeeds, tower.longConquest (guide 1.10; what a good part looks like and which check belongs to it: 1.13a). " +
        "The families of codes: world.* (linear, oneLevel, noThreads, dimensions) — is the world many-dimensional or one line like a text (1.2a); region.* (noQuestion) — a region without a question and without a story that raises one (1.8); " +
        "tower.* (noCore, longConquest, sameCount, longestCorrect, shortestCorrect, lengthSpread, positionSkew) — a tower that takes longer than about 6 minutes (30 seconds × \"time\" × \"difficulty\" for each question group; without the two numbers a question counts as 30 seconds), and patterns that give the answers away (1.3, 1.4); " +
        "question.* (flash, centre, foreignFields, untaught, noPath, noTower, noFeedback, noExplanation, noExplainSlide, noCovers, classInTower) — graded by the computer, answerable from what was explained, no option that gives itself away, feedback on every answer (1.4); " +
        "path.* (severalTowers, roads, emptyChoice, noQuestions, wrongSameAsRight, helpRepeatsMain, repeatsAtEnd, slidesInRow, questionsInRow), line.ticket, fork.*, mistakeTag.* — one path to one tower, a choice only where it gives something, help after every mistake that says why, no closing block; the two about steps in a row only ask you to look at the rhythm; lessons (\"use\": \"lesson\") are not measured by the rules of paths (1.6, 1.7); " +
        "story.* (noNeeds, needsBoth, needsGap, needsKind, sayLong), with the steps, media and sync of an episode played through a flow, and layer.* — stories over the towers, bound questions with owner, group and base member, links and media (1.7a, guide-layers, guide-stories part 12); " +
        "laboratory.noCheck (its old name: fortress.noCheck) and workspace.* — laboratories: every task has a question with a right answer or a goal, nothing waits on itself, findings have a task and a value (1.7a, guide-workspaces); " +
        "helper.noTowers, levels.standard, tag.*, slide.long, scene.shippedKit, paths.retired, explore.retired, feedback.open — helpers without towers, other conquest levels than recommended, tags, long slides, a ready-made set of the app where the world should bring its own, old question paths, paths with a step of the former placement test, open feedback; outer* (outerMissing, outerLoop, outerHidden, outerNeed) — what this base needs or proves in ANOTHER world, worked out by the server only among the bases shared with this access; about any other reference nothing is said here, the app shows it to the owner; map.* — the notes of the world map for authors (guide-world-map); flow.preview and preview.* — the import preview's own messages for the whole base. " +
        "Not defects: map.unreachableSteps on a path with help steps (help is reached only from wrong answers); in a story a dead end that returns to its choice, or a second try with another question of the same group; a question bound to a story or a laboratory is not reported as being without a tower because of that. " +
        "The findings are computed together with the base's AI snapshot in the browser of someone who writes there (rebuilt 45 s after a change while such a tab is open, and right after an import) — they are the state of MadeAt; when SnapshotCurrent is false, run it again after the snapshot is rebuilt. Filter with weight, code (exact or a prefix such as \"tower.\"), entity; page with offset.";

    [McpServerTool(Name = "get_world_checks", Title = "Kontrola świata", ReadOnly = true, Destructive = false, Idempotent = true, OpenWorld = false, UseStructuredContent = true)]
    [Description("Check a knowledge base (a Cogita world) against guide-good-world — exactly as the app computes it (one implementation): every finding with code, weight (must / should / info), the entity with its lasting name, its tower, path and step, the message and a fix hint. Never blocks anything. Run it before you start improving a world and again after the owner's import; with get_feedback it is your to-do list. It looks at the four structures: the world (many-dimensional, or one line like a text), regions (a question of their own as the subtitle), TOWERS and their questions (about 4–6 minutes, added up from \"time\" and \"difficulty\", graded by the computer, taught by a slide, feedback on every answer, options that do not give themselves away, no class question in a tower), PATHS (one path to one tower, only choices that give something, a help slide of its own after every wrong answer, nothing asked again at the end), STORIES (what they need and introduce, their steps and media, bound questions — story.* and layer.* codes, guide-layers) and LABORATORIES (every task checkable, nothing that can never open — laboratory.noCheck and workspace.* codes, guide-workspaces); besides tags, conquest levels, open feedback, the notes of the world map for authors and the import preview's messages for the whole base. The checks see the form, not the content. The findings are computed in the browser together with the base's AI snapshot (the same code as the app, the state of SnapshotMadeAt, all three languages) — the server only filters and pages them, so it works for bases of any size; for an older snapshot without them the server computes them itself only for small bases (up to 3000 entries), otherwise the tool says how to get the snapshot rebuilt.")]
    public static async Task<WorldChecksResult> GetWorldChecks(
        IHttpContextAccessor http, Db db, IConfiguration config,
        [Description("Knowledge base id, name or handle; empty when only one knowledge base is authorized.")] string? collection = null,
        [Description("Only these weights: must, should, info (comma-separated).")] string? weight = null,
        [Description("Only this code (exact, e.g. tower.noCore) or codes starting with it (e.g. \"tower.\").")] string? code = null,
        [Description("Only findings about this entity, tower or path: its id, lasting name (\"@…\") or a part of its label.")] string? entity = null,
        [Description("Skip so many findings (paging; the result says the next offset).")] int offset = 0,
        [Description("At most so many findings (default 100, at most 300).")] int limit = WorldChecksDefault,
        [Description("Language of the messages: pl (default), en or de.")] string? language = null,
        CancellationToken cancellationToken = default)
    {
        using var o = await OpenAsync(http, db, config, cancellationToken);
        var p = KnowledgeBaseFor(o, collection)
            ?? throw new McpException("not_found: no knowledge base given — several (or none) are authorized. Give collection (see list_collections).");
        var media = await MediaStatesAsync(db, p, cancellationToken);
        var (outer, outerNote) = await OuterFindingsFor(o, p, language, cancellationToken);
        return await WorldChecksFor(p, weight, code, entity, offset, limit, language, cancellationToken, media,
            () => LabTextsJsonAsync(o, LabTextNeeds(p.Items.Select(x => x.Data.ValueKind == JsonValueKind.Object && x.Data.TryGetProperty("drawing", out var _) ? x.Data.GetRawText() : null).Append(GraphicsOf(p))), cancellationToken), outer, outerNote);
    }

    /// <summary>
    /// 2026-12-11 (Schichten, DECISIONS 32 / P6-5) — die Medien-Dokumente der Abschrift (<c>setup.course.media</c>: <c>id</c> und
    /// <c>file.file</c>) mit ihrer Datei IN DIESER Bibliothek. Eine Datei einer anderen Bibliothek bleibt aussen vor (dort fragt der
    /// Dienst nicht nach).
    /// </summary>
    public static List<(string DocId, Guid File)> MediaFilesOf(AiAccess.Snapshot p)
    {
        var list = new List<(string, Guid)>();
        if (p.Setup.ValueKind != JsonValueKind.Object || !p.Setup.TryGetProperty("course", out var course) || course.ValueKind != JsonValueKind.Object
            || !course.TryGetProperty("media", out var media) || media.ValueKind != JsonValueKind.Array) return list;
        var own = Ids.ToText(p.LibraryId);
        foreach (var m in media.EnumerateArray())
        {
            if (m.ValueKind != JsonValueKind.Object || !m.TryGetProperty("id", out var idEl) || idEl.ValueKind != JsonValueKind.String) continue;
            if (!m.TryGetProperty("file", out var file) || file.ValueKind != JsonValueKind.Object) continue;
            if (!file.TryGetProperty("file", out var fileEl) || fileEl.ValueKind != JsonValueKind.String) continue;
            if (file.TryGetProperty("library", out var lib) && lib.ValueKind == JsonValueKind.String && lib.GetString() != own) continue;
            try { list.Add((idEl.GetString()!, Ids.Parse(fileEl.GetString()!))); } catch (FormatException) { /* keine Kennung: nicht zu prüfen */ }
        }
        return list;
    }

    /// <summary>
    /// 2026-12-11 — ob die Zeile <c>app.library_file</c> jedes Mediums da ist: <c>ok</c> oder <c>missing</c> je Dokument (für
    /// <c>layer.mediaMissing</c>). Öffnen kann der Dienst die Datei nicht (kein Schlüssel) — „unlesbar" sagt nur der Browser.
    /// </summary>
    public static async Task<Dictionary<string, string>?> MediaStatesAsync(Db db, AiAccess.Snapshot p, CancellationToken ct)
    {
        var files = MediaFilesOf(p);
        if (files.Count == 0) return null;
        var there = new HashSet<Guid>();
        await using var connection = await db.OpenAsync(ct);
        foreach (var chunk in files.Select(f => f.File).Distinct().Chunk(500))
        {
            await using var cmd = new Microsoft.Data.SqlClient.SqlCommand(
                $"SELECT id FROM app.library_file WHERE library_id = @library AND id IN ({string.Join(",", chunk.Select((_, i) => $"@f{i}"))});", connection);
            cmd.Parameters.AddWithValue("@library", p.LibraryId);
            for (var i = 0; i < chunk.Length; i++) cmd.Parameters.AddWithValue($"@f{i}", chunk[i]);
            await using var reader = await cmd.ExecuteReaderAsync(ct);
            while (await reader.ReadAsync(ct)) there.Add(reader.GetGuid(0));
        }
        return files.ToDictionary(f => f.DocId, f => there.Contains(f.File) ? "ok" : "missing");
    }

    /// <summary>Der Kern von <c>get_world_checks</c> für eine geöffnete Abschrift — ohne Link prüfbar (<c>Api.Tests</c>).</summary>
    /// <param name="media">2026-12-11 — der Zustand der Dateien je Medien-Dokument (<see cref="MediaStatesAsync"/>); nur wenn der Dienst selbst rechnet.</param>
    public static async Task<WorldChecksResult> WorldChecksFor(AiAccess.Snapshot p, string? weight = null, string? code = null, string? entity = null,
        int offset = 0, int limit = WorldChecksDefault, string? language = null, CancellationToken cancellationToken = default,
        IReadOnlyDictionary<string, string>? media = null, Func<Task<string?>>? labTexts = null, IReadOnlyList<WorldFindingInfo>? outer = null, string outerNote = "")
    {
        var mediaJson = media is null || media.Count == 0 ? null : JsonSerializer.Serialize(media);
        var lang = ImportCheck.LanguageOf(language);

        /* 2026-12-06 — mit der Abschrift im Browser gerechnet (aiSnapshot.ts, setup.worldChecks): nur lesen, filtern, blättern. */
        var inSnapshot = p.Setup.ValueKind == JsonValueKind.Object && p.Setup.TryGetProperty("worldChecks", out var wc) && wc.ValueKind == JsonValueKind.Object ? wc : default;
        if (inSnapshot.ValueKind == JsonValueKind.Object && inSnapshot.TryGetProperty("findings", out var listed) && listed.ValueKind == JsonValueKind.Array)
            return WorldChecksOfSnapshot(inSnapshot, lang, p.Name, Ids.ToText(p.LibraryId), p.Current, p.MadeAt, weight, code, entity, offset, limit, outer, outerNote);
        var failedInBrowser = inSnapshot.ValueKind == JsonValueKind.Object && inSnapshot.TryGetProperty("error", out var err) && err.ValueKind == JsonValueKind.String ? err.GetString() : null;

        /*
          Ohne Befunde in der Abschrift (eine ältere Abschrift, oder die Kontrolle scheiterte im Browser): mit Jint im Dienst — nur
          für kleine Bazy. Eine grosse (Science: ~10 000 Einträge) lief hier in Zeitgrenzen, Bad Gateway und OutOfMemory.
        */
        if (p.Items.Count > WorldChecksServerMaxEntries) throw new McpException(NoChecksMessage(p, failedInBrowser));
        var key = $"{Ids.ToText(p.LibraryId)}|{p.MadeAt}|{lang}|{mediaJson}";
        var cached = WorldChecksMemo.TryGetValue(key, out var had) && DateTime.UtcNow - had.At < WorldChecksKeep;
        string json;
        long ms;
        if (cached) { json = had.Json; ms = had.Ms; }
        else
        {
            ImportCheck.Outcome outcome;
            /* read here, while this access is open (the calculation below may outlive the request) */
            var labTextsJson = labTexts is null ? null : await labTexts();
            /* 2026-11-22 — dieselbe Abschrift in derselben Sprache rechnet nur EINMAL zugleich: wer währenddessen fragt, wartet auf
               dieselbe Rechnung (sonst legt jede gleichzeitige Anfrage ihre eigene Maschine mit der ganzen Baza in den Speicher). */
            var run = WorldChecksRunning.GetOrAdd(key, k => new Lazy<Task<ImportCheck.Outcome>>(async () =>
            {
                try
                {
                    var baseJson = ImportCheck.BaseJsonOf(p);
                    if (baseJson.Length > WorldChecksServerMaxChars) throw new McpException(NoChecksMessage(p, failedInBrowser));
                    return await ImportCheck.RunWorldChecksAsync(baseJson, lang, CancellationToken.None, mediaJson, labTextsJson);
                }
                finally { WorldChecksRunning.TryRemove(k, out var _); }
            }));
            try
            {
                outcome = await run.Value.WaitAsync(cancellationToken);
            }
            catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested) { throw; }
            catch (ImportCheck.BusyException busy) { throw new McpException(busy.Message); }
            catch (Exception e) when (e is not McpException)
            {
                throw new McpException($"check_failed: the world check did not run ({e.GetType().Name}: {e.Message}).");
            }
            json = outcome.Json;
            ms = outcome.Milliseconds;
            foreach (var old in WorldChecksMemo.Where(kv => DateTime.UtcNow - kv.Value.At >= WorldChecksKeep).Select(kv => kv.Key).ToList()) WorldChecksMemo.TryRemove(old, out _);
            if (WorldChecksMemo.Count > 32) WorldChecksMemo.Clear();
            WorldChecksMemo[key] = (DateTime.UtcNow, json, ms);
        }
        return WorldChecksOf(json, p.Name, Ids.ToText(p.LibraryId), p.Current, p.MadeAt, weight, code, entity, offset, limit, ms, cached,
            failedInBrowser is null ? ComputedOnServer : $"{ComputedOnServer} (The browser's own run failed when the snapshot was made: {failedInBrowser})", outer, outerNote);
    }

    /// <summary>
    /// 2026-12-06 — so gross darf eine Baza sein, deren Abschrift keine Befunde trägt, damit der Dienst sie selbst rechnet (Jint):
    /// ~4500 Einträge brauchten ~12 s und Hunderte MB; eine mit ~10 000 lief in Zeitgrenzen und aus dem Speicher.
    /// </summary>
    public const int WorldChecksServerMaxEntries = 3000;
    /// <summary>Dazu höchstens so viele Zeichen Abschrift (Einträge mit langen Daten).</summary>
    public const int WorldChecksServerMaxChars = 12 * 1024 * 1024;

    private const string ComputedInBrowser =
        " SOURCE: computed in the browser of someone who writes in the base together with its AI snapshot (MadeAt; Milliseconds = the time there, for all languages) — the same code as the app; the findings are the state of MadeAt.";
    private const string ComputedOnServer =
        " SOURCE: computed on the server from the AI snapshot (this snapshot predates world checks in snapshots; the next rebuild carries them).";

    /// <summary>Was ein Assistent hört, wenn eine grosse Baza (noch) keine Befunde in ihrer Abschrift hat.</summary>
    internal static string NoChecksMessage(AiAccess.Snapshot p, string? failedInBrowser) =>
        failedInBrowser is not null
            ? $"check_failed: the world check of „{p.Name}” failed in the browser when its AI snapshot was made ({failedInBrowser}), and the base is too large ({p.Items.Count} entries) to compute it on the server. Tell the owner; after a fix in the app the next snapshot carries the findings."
            : $"snapshot_without_checks: the AI snapshot of „{p.Name}” (made {p.MadeAt ?? "?"}) does not carry the world checks yet, and the base is too large ({p.Items.Count} entries; the server computes them itself only up to {WorldChecksServerMaxEntries}). " +
              "Ask the owner to open the base's area in Recreatio once — tab „Dostęp” (AI access) rebuilds old snapshots, or „Odśwież teraz” / Refresh now — or to make any change in the base; the rebuilt snapshot carries the findings. Then call get_world_checks again.";

    /// <summary>Der Kern von <c>get_world_checks</c> — aus dem JSON des Skripts (Jint), ohne Link prüfbar (<c>Api.Tests</c>).</summary>
    public static WorldChecksResult WorldChecksOf(string json, string collection, string collectionId, bool? current, string? madeAt,
        string? weight = null, string? code = null, string? entity = null, int offset = 0, int limit = WorldChecksDefault, long ms = 0, bool cached = false, string? source = null,
        IReadOnlyList<WorldFindingInfo>? outer = null, string outerNote = "")
    {
        using var doc = JsonDocument.Parse(json);
        var root = doc.RootElement;
        root.TryGetProperty("size", out var size);
        return PageOf(FindingsIn(root), size, collection, collectionId, current, madeAt, weight, code, entity, offset, limit, ms, cached, (source ?? "") + outerNote, outer);
    }

    /// <summary>Die Befunde, wie das Skript sie schreibt (<c>findings</c>).</summary>
    private static List<WorldFindingInfo> FindingsIn(JsonElement root)
    {
        static WorldCheckRef? R(JsonElement f, string name) =>
            f.TryGetProperty(name, out var r) && r.ValueKind == JsonValueKind.Object ? new WorldCheckRef(CheckText(r, "id"), CheckText(r, "name"), CheckText(r, "label")) : null;
        var all = new List<WorldFindingInfo>();
        if (root.TryGetProperty("findings", out var list) && list.ValueKind == JsonValueKind.Array)
            foreach (var f in list.EnumerateArray())
                all.Add(new WorldFindingInfo(CheckText(f, "code"), CheckText(f, "weight"), CheckText(f, "message"), CheckText(f, "fix"), R(f, "entity"), R(f, "tower"), R(f, "path"), CheckText(f, "step") is { Length: > 0 } step ? step : null));
        return all;
    }

    /// <summary>
    /// 2026-12-06 — DIE BEFUNDE AUS DER ABSCHRIFT (<c>setup.worldChecks</c>, aiSnapshot.ts <c>worldChecksForAi</c>): Sätze je Sprache in
    /// <c>texts</c> (an derselben Stelle derselbe Satz in jeder Sprache), Dinge in <c>refs</c> (<c>[Kennung, Name, Etikett]</c>), ein
    /// Befund nennt beides mit seiner Stelle. Die Sprache: die gewählte, sonst Englisch, sonst die erste der Abschrift.
    /// </summary>
    public static WorldChecksResult WorldChecksOfSnapshot(JsonElement checks, string lang, string collection, string collectionId, bool? current, string? madeAt,
        string? weight = null, string? code = null, string? entity = null, int offset = 0, int limit = WorldChecksDefault, IReadOnlyList<WorldFindingInfo>? outer = null, string outerNote = "")
    {
        var texts = checks.TryGetProperty("texts", out var t) && t.ValueKind == JsonValueKind.Object ? t : default;
        JsonElement words = default;
        var used = lang;
        foreach (var l in new[] { lang, "en" }.Concat(texts.ValueKind == JsonValueKind.Object ? texts.EnumerateObject().Select(x => x.Name) : []))
            if (texts.ValueKind == JsonValueKind.Object && texts.TryGetProperty(l, out var w) && w.ValueKind == JsonValueKind.Array) { words = w; used = l; break; }
        var sentences = words.ValueKind == JsonValueKind.Array ? words.EnumerateArray().Select(x => x.ValueKind == JsonValueKind.String ? x.GetString() ?? "" : "").ToArray() : [];
        var refs = checks.TryGetProperty("refs", out var r) && r.ValueKind == JsonValueKind.Array
            ? r.EnumerateArray().Select(x => x.ValueKind == JsonValueKind.Array && x.GetArrayLength() == 3
                ? new WorldCheckRef(x[0].GetString() ?? "", x[1].GetString() ?? "", x[2].GetString() ?? "") : null).ToArray()
            : [];
        string Sentence(JsonElement f, string name) => f.TryGetProperty(name, out var v) && v.TryGetInt32(out var i) && i >= 0 && i < sentences.Length ? sentences[i] : "";
        WorldCheckRef? Ref(JsonElement f, string name) => f.TryGetProperty(name, out var v) && v.TryGetInt32(out var i) && i >= 0 && i < refs.Length ? refs[i] : null;
        var all = new List<WorldFindingInfo>();
        if (checks.TryGetProperty("findings", out var list) && list.ValueKind == JsonValueKind.Array)
            foreach (var f in list.EnumerateArray())
                if (f.ValueKind == JsonValueKind.Object)
                    all.Add(new WorldFindingInfo(CheckText(f, "code"), CheckText(f, "weight"), Sentence(f, "message"), Sentence(f, "fix"), Ref(f, "entity"), Ref(f, "tower"), Ref(f, "path"), CheckText(f, "step") is { Length: > 0 } step ? step : null));
        checks.TryGetProperty("size", out var size);
        var ms = checks.TryGetProperty("ms", out var m) && m.TryGetInt64(out var n) ? n : 0;
        var source = ComputedInBrowser
            + (used != lang ? $" The snapshot has no messages in \"{lang}\"; they are in \"{used}\"." : "")
            + (checks.TryGetProperty("dropped", out var d) && d.TryGetInt32(out var dropped) && dropped > 0 ? $" {dropped} more findings did not fit into the snapshot (the last ones, info first)." : "");
        return PageOf(all, size, collection, collectionId, current, madeAt, weight, code, entity, offset, limit, ms, true, source + outerNote, outer);
    }

    private static string CheckText(JsonElement e, string name) => e.ValueKind == JsonValueKind.Object && e.TryGetProperty(name, out var v) && v.ValueKind == JsonValueKind.String ? v.GetString() ?? "" : "";

    /// <summary>
    /// 2026-12-26 — ein Code, der umbenannt ist: eine ältere Abschrift trägt noch den alten Namen, und wer nach dem alten fragt (genau oder als
    /// Anfang), bekommt den neuen. <c>fortress.*</c> heisst <c>laboratory.*</c>.
    /// </summary>
    private static string CodeNow(string code) =>
        code.Equals("fortress", StringComparison.OrdinalIgnoreCase) || code.StartsWith("fortress.", StringComparison.OrdinalIgnoreCase) ? "laboratory" + code["fortress".Length..] : code;

    /// <summary>Filter, Seiten und Zahlen — für beide Herkünfte gleich.</summary>
    private static WorldChecksResult PageOf(List<WorldFindingInfo> all, JsonElement size, string collection, string collectionId, bool? current, string? madeAt,
        string? weight, string? code, string? entity, int offset, int limit, long ms, bool cached, string source, IReadOnlyList<WorldFindingInfo>? outer = null)
    {
        static int N(JsonElement e, string name) => e.ValueKind == JsonValueKind.Object && e.TryGetProperty(name, out var v) && v.TryGetInt32(out var n) ? n : 0;
        var weights = (weight ?? "").Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries).Select(w => w.ToLowerInvariant()).ToHashSet();
        var wantCode = CodeNow((code ?? "").Trim());
        all = all.ConvertAll(f => CodeNow(f.Code) is var now && now != f.Code ? f with { Code = now } : f);
        /* 2026-12-26 — die Befunde zwischen den geteilten Welten (AiMcp.Worlds.cs), an ihrer Stelle nach Gewicht; ohne sie bleibt die Reihe, wie sie war. */
        if (outer is { Count: > 0 }) all = [.. all.Concat(outer).OrderBy(f => f.Weight switch { "must" => 0, "should" => 1, _ => 2 })];
        var wantEntity = (entity ?? "").Trim();
        bool Hits(WorldCheckRef? r) => r is not null && (string.Equals(r.Id, wantEntity, StringComparison.OrdinalIgnoreCase)
            || string.Equals(r.Name, wantEntity, StringComparison.OrdinalIgnoreCase) || string.Equals(r.Name, "@" + wantEntity.TrimStart('@'), StringComparison.OrdinalIgnoreCase)
            || (wantEntity.Length >= 3 && AiAccess.Fold(r.Label).Contains(AiAccess.Fold(wantEntity), StringComparison.Ordinal)));
        var chosen = all.Where(f => (weights.Count == 0 || weights.Contains(f.Weight))
            && (wantCode.Length == 0 || string.Equals(f.Code, wantCode, StringComparison.OrdinalIgnoreCase) || (wantCode.EndsWith('.') && f.Code.StartsWith(wantCode, StringComparison.OrdinalIgnoreCase)) || f.Code.StartsWith(wantCode + ".", StringComparison.OrdinalIgnoreCase))
            && (wantEntity.Length == 0 || Hits(f.Entity) || Hits(f.Tower) || Hits(f.Path))).ToList();

        var skip = Math.Max(0, offset);
        var take = Math.Clamp(limit <= 0 ? WorldChecksDefault : limit, 1, WorldChecksMax);
        var page = chosen.Skip(skip).Take(take).ToList();
        var next = skip + page.Count < chosen.Count ? skip + page.Count : (int?)null;
        var codes = all.GroupBy(f => (f.Code, f.Weight)).Select(g => new WorldCodeCount(g.Key.Code, g.Key.Weight, g.Count())).ToList();
        var note = WorldChecksNote + source + (current == false ? " STALE SNAPSHOT: the knowledge base changed after its AI snapshot was made — the findings may miss the newest changes." : "");
        return new WorldChecksResult(collection, collectionId, current, madeAt, note,
            N(size, "towers"), N(size, "paths"), N(size, "questions"), N(size, "slides"), N(size, "feedbackOpen"),
            all.Count(f => f.Weight == "must"), all.Count(f => f.Weight == "should"), all.Count(f => f.Weight == "info"), codes,
            chosen.Count, skip, next, page, ms, cached);
    }
}
