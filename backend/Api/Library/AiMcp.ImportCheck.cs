using System.Collections.Concurrent;
using System.ComponentModel;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using Kernel;
using ModelContextProtocol;
using ModelContextProtocol.Server;

namespace Api;

/// <summary>
/// 2026-11-22 (A1) — EIN IMPORT GEPRÜFT, BEVOR DER MENSCH IHN MACHT: <c>check_import</c> führt die Vorschau der App im Dienst
/// aus (<see cref="ImportCheck"/>, dasselbe gebündelte TypeScript) und sagt, was das Dokument täte — angelegt, geändert,
/// gelöscht —, mit ALLEN Fehlern und Warnungen auf einmal, gleiche zusammengefasst. Nichts wird geschrieben. Für eine
/// Baza wiedzy gegen ihre Abschrift (die des Zugangs), sonst gegen einen leeren Stand.
/// </summary>
public sealed partial class AiMcpTools
{
    public sealed record CheckGroupInfo(string Text, int Count, IReadOnlyList<string> Examples, int ExamplesShown);
    public sealed record CheckImportResult(
        string Format, bool Ok, string Summary, string? Collection, string? CollectionId, bool? SnapshotCurrent, string? Note,
        IReadOnlyList<string> Changes, int ChangesTotal, IReadOnlyList<string> Removals, int RemovalsTotal,
        int ErrorCount, IReadOnlyList<CheckGroupInfo> Errors, int WarningCount, IReadOnlyList<CheckGroupInfo> Warnings, long Milliseconds,
        string? ImportIn = null, string? Upload = null, IReadOnlyList<int>? PartsMissing = null,
        /* 2026-12-20 — the scenes of the document, run ("run"): values, events, what is right, whether each goal can be reached. */
        JsonNode? Runs = null,
        /* 2026-12-23 (WB-KITS-20) — advice: a hint for the author (the calculator's one line), never counted as a warning. */
        int AdviceCount = 0, IReadOnlyList<CheckGroupInfo>? Advice = null,
        /* 2026-12-29 — a knowledge base: how full it is, would be and may be (Library.Room.cs). */
        CheckRoom? Room = null);

    /// <summary>Entries of every kind (flows, templates and settings too) now, after this import and at most; what one import writes and may write.</summary>
    public sealed record CheckRoom(int Entries, int EntriesAfter, int MaxEntries, int Items, int MaxItems);

    /// <summary>2026-12-29 — the limits, as the service would apply them to this document; over one of them: an error.</summary>
    public static CheckImportResult WithRoom(CheckImportResult result, int grows, int items, int entries, int max)
    {
        var room = new CheckRoom(entries, entries + grows, max, items, Library.MaxStagedItems);
        var over = items > room.MaxItems ? $"This document writes {items} items (new, changed and removed). One import can write {room.MaxItems} at most: split it into smaller documents."
            : !Library.EntriesFit(entries, grows, max) ? $"The knowledge base holds {entries} entries (of every kind, flows and settings too) and would hold {room.EntriesAfter} after this import. The limit is {max}."
            : null;
        if (over is null) return result with { Room = room };
        return result with
        {
            Ok = false, Room = room, ErrorCount = result.ErrorCount + 1, Errors = [new CheckGroupInfo(over, 1, [], 0), .. result.Errors],
            Summary = result.Ok ? result.Summary.Replace("OK — the import would go through", $"BLOCKED — {over}") : $"{result.Summary} {over}"
        };
    }

    private static (int Grows, int Items)? SizeOf(string json)
    {
        using var doc = JsonDocument.Parse(json);
        return doc.RootElement.TryGetProperty("size", out var s) && s.ValueKind == JsonValueKind.Object
            && s.TryGetProperty("grows", out var g) && g.TryGetInt32(out var grows) && s.TryGetProperty("items", out var i) && i.TryGetInt32(out var items) ? (grows, items) : null;
    }

    /*
      2026-11-22 (I12) — EIN GROSSES DOKUMENT IN TEILEN: was ein Aufruf eines Werkzeugs nicht tragen kann (ein Assistent schreibt
      Argumente in begrenzter Länge), kommt als Text in Teilen (part 1…of, dieselbe upload-Kennung) und wird geprüft, sobald alle da
      sind — als EIN Dokument. Nur im Speicher, je Verbindung, eine halbe Stunde.
    */
    private sealed class UploadParts(int of)
    {
        public readonly string?[] Parts = new string?[of];
        public DateTime At = DateTime.UtcNow;
    }
    private static readonly ConcurrentDictionary<string, UploadParts> Uploads = new();
    private static readonly TimeSpan UploadKeep = TimeSpan.FromMinutes(30);
    private const int UploadMaxParts = 500;
    private const int UploadsPerCaller = 4;

    /// <summary>
    /// Wer ruft (die Geheimnisse seiner Verbindung, gehasht) — Teile verschiedener Verbindungen treffen sich nie. 2026-11-30 —
    /// dazu die Kennung einer Verbindung (0138): zwei Verbindungen ohne geltenden Bereich hätten sonst denselben (leeren) Schlüssel.
    /// </summary>
    private static string CallerKey(IHttpContextAccessor http)
    {
        var secrets = http.HttpContext?.Items[AiMcp.SecretsKey] as List<string> ?? [];
        var connection = http.HttpContext?.Items[AiMcpConnections.ConnectionKey] is AiMcpConnections.Opened opened ? Ids.ToText(opened.Id) + "#" : "";
        return Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(connection + string.Join("|", secrets.Order(StringComparer.Ordinal)))))[..32];
    }

    /// <summary>
    /// Einen Teil ablegen; sind alle da, das ganze Dokument (als JSON-Text) — sonst <c>null</c> und welche fehlen. Ohne Netz prüfbar.
    /// </summary>
    public static (string? Whole, IReadOnlyList<int> Missing) TakePart(string caller, string upload, int part, int of, string text)
    {
        if (of < 2 || of > UploadMaxParts) throw new McpException($"invalid: of must be 2…{UploadMaxParts}.");
        if (part < 1 || part > of) throw new McpException($"invalid: part must be 1…{of}.");
        var id = upload.Trim();
        if (id.Length is < 1 or > 80) throw new McpException("invalid: upload (an id you choose for this document, 1–80 characters) is needed with part/of.");
        foreach (var old in Uploads.Where(kv => DateTime.UtcNow - kv.Value.At > UploadKeep).Select(kv => kv.Key).ToList()) Uploads.TryRemove(old, out _);
        var key = $"{caller}|{id}";
        if (!Uploads.ContainsKey(key) && Uploads.Keys.Count(k => k.StartsWith(caller + "|", StringComparison.Ordinal)) >= UploadsPerCaller)
            throw new McpException($"invalid: at most {UploadsPerCaller} unfinished uploads at once — finish or abandon one (they expire after 30 minutes).");
        var up = Uploads.GetOrAdd(key, _ => new UploadParts(of));
        lock (up)
        {
            if (up.Parts.Length != of) throw new McpException($"invalid: this upload was started with of = {up.Parts.Length}.");
            up.Parts[part - 1] = text;
            up.At = DateTime.UtcNow;
            var size = up.Parts.Sum(x => (long)(x?.Length ?? 0));
            if (size > ImportCheck.MaxDocument) { Uploads.TryRemove(key, out _); throw new McpException($"invalid: the parts together have more than {ImportCheck.MaxDocument} characters."); }
            var missing = Enumerable.Range(1, of).Where(i => up.Parts[i - 1] is null).ToList();
            if (missing.Count > 0) return (null, missing);
            Uploads.TryRemove(key, out _);
            return (string.Concat(up.Parts), []);
        }
    }

    /// <summary>So viele Zeilen der Änderungen und Löschungen, so viele Beispiele je Gruppe kommen mit (die Zahlen immer ganz).</summary>
    private const int CheckLines = 200;
    private const int CheckExamples = 12;

    /// <summary>Die Formate, die als Baza wiedzy geprüft werden (mit ihrer Abschrift, wenn eine genannt oder die einzige ist).</summary>
    private static bool IsKnowledgeFormat(string format)
    {
        var f = format.Trim().ToLowerInvariant();
        return f is "knowledge-base" or "knowledge-forms" || f.StartsWith("scheme-", StringComparison.Ordinal)
            || (f.StartsWith("example-", StringComparison.Ordinal) && !f.StartsWith("example-community-", StringComparison.Ordinal) && !f.StartsWith("example-work-", StringComparison.Ordinal) && f is not ("example-sermon-boards" or "example-world-page" or "example-story-page" or "example-space-page" or "example-liturgy"));
    }

    [McpServerTool(Name = "check_import", Title = "Sprawdź import JSON", ReadOnly = true, Destructive = false, Idempotent = true, OpenWorld = false, UseStructuredContent = true)]
    [Description("A sermon with a recording or a VTT: read guide-sermon first, then guide-boards. Check a JSON document BEFORE the user imports it — for every import format (ids from list_import_formats: knowledge-base, knowledge-forms, orbis-world, orbis-region, orbis-tower, orbis-filter, orbis-story, page, form, area, community, library, work-with-text, source-text, quotes, liturgy, scriptorium, calendar, calendar-scheme, calendar-plan, tasks, masses, bookings, registry, form-entries, contacts, roles, chat, lamps, persons, addresses, workspace-view, learn-progress; schemes and examples are checked as their format). It runs the app's own import preview on the server and returns what the import would do (changes: the preview's lines, also every changed field of an existing item; removals: every item it would delete, by name), ALL errors at once (an error blocks the import) and all warnings, identical messages grouped with a count and examples. Nothing is written. A knowledge-base document is checked against that knowledge base as its AI snapshot shows it (collection: id, name or handle; may be empty when only one knowledge base is authorized) — if SnapshotCurrent is false the base changed after the snapshot and the check may miss the newest changes; without an authorized base, or for other formats, it is checked against an empty state (the note says what was checked against; for an Orbis document also which things outside it could not be checked). Check, fix every error, check again, then hand the document to the user. ImportIn says where in the app the user imports it — and so what they choose there (the calendar, the library, the page, the form …); the check itself assumes what the note says. A document too long for one call goes as its JSON text in parts: document = a string with one piece, part = 1…of (2…500 parts, any size each — as large as one call of yours can carry, e.g. 50–200 kB; in any order; sending a part again replaces it), the same upload id; the check runs when the last part arrives (PartsMissing until then); up to 32 MiB in total. Instead of parts: start_upload gives an address — POST the file there from a shell, or, when that is blocked, let the owner send it from their browser (BrowserUrl of start_upload) — then check_import with upload and without document. A ZIP package sent there (course.json + media files and .vtt timing files, guide-layers) is checked as its course.json (its .vtt files are read into sync like the app's import); a media file it names in media[].package but does not contain is a warning — files are optional, the JSON alone imports and the files can be attached later by importing the same JSON again with them. A Scriptorium package (format scriptorium: scriptorium.json at the top + recordings, .vtt, pictures, PDFs) is checked as its scriptorium.json with the paths of the package: every \"package\" path that is missing, x.vtt paired with x.mp3, PDFs no field names (they become materials of their project, role original).")]
    public static async Task<CheckImportResult> CheckImport(
        IHttpContextAccessor http, Db db, IConfiguration config,
        [Description("Format id from list_import_formats, e.g. knowledge-base, page, calendar, scriptorium.")] string format,
        [Description("The JSON document to check — as a JSON object, or as a string holding the JSON text. Leave it out when the document was sent to the address of start_upload (then give upload).")] JsonElement? document = null,
        [Description("For knowledge-base / knowledge-forms, for a scriptorium document with a \"knowledge\" section, and for a collection-set or scriptorium document that names boards or issues: the knowledge base to check against (id, name or handle); for orbis-region, orbis-tower, orbis-filter and orbis-story: the Orbis world it goes into, so that the language and the other towers of that world are known. Empty: the base the section names, else the only authorized knowledge base, if there is exactly one; otherwise an empty base.")] string? collection = null,
        [Description("Language of the messages: pl (default), en or de.")] string? language = null,
        [Description("A long document in parts: this part's number (1…of). Send the JSON TEXT split into pieces as strings in document, every part with the same upload id; the check runs when the last missing part arrives.")] int? part = null,
        [Description("A long document in parts: how many parts there are (2…500).")] int? of = null,
        [Description("A long document in parts: an id you choose for this document (the same in every part, 1–80 characters). Or, without document and part/of: the id from start_upload whose address received the file.")] string? upload = null,
        [Description("Knowledge bases only (2026-12-20): also RUN every scene of the document (interactive questions, graphics, slides whose world uses kits) for so many seconds of its own time, at most 120 — a question with a \"run\" of its own for that long. Runs then lists per scene: values over time, events (a part lights, gets hot, is damaged …), right/wrong/open of every element, the goal, and reachable (the author's \"solved\" reaches it, the untouched scene does not); skipped names scenes there was no time for — run them one by one with check_drawing.")] double? run = null,
        CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(format)) throw new McpException("invalid: podaj format (id z list_import_formats).");
        var importIn = ImportFormats.Find(format.Trim())?.Where;
        string documentJson;
        /* 2026-12-11 (Schichten) — kam an die Adresse von start_upload ein ZIP-Paket: seine Dateien (ohne course.json). */
        IReadOnlyList<PackageFile>? package = null;
        string? packageCourse = null;
        if (of is > 1)
        {
            if (document is not { ValueKind: JsonValueKind.String } piece) throw new McpException("invalid: in parts, document is a string with a piece of the JSON text.");
            var (whole, missing) = TakePart(CallerKey(http), upload ?? "", part ?? 0, of.Value, piece.GetString() ?? "");
            if (whole is null)
                return new CheckImportResult(format.Trim(), false, $"PART {part} of {of} stored for upload „{upload}” — waiting for {missing.Count} more part(s); nothing was checked yet.",
                    null, null, null, null, [], 0, [], 0, 0, [], 0, [], 0, importIn, upload, missing);
            documentJson = JsonSerializer.Serialize(whole);
        }
        else if (document is null or { ValueKind: JsonValueKind.Undefined or JsonValueKind.Null })
        {
            /* 2026-11-22 — die Datei kam an die Adresse von start_upload: als JSON-Text (ein String), wie ein Dokument in Teilen. */
            if (string.IsNullOrWhiteSpace(upload)) throw new McpException("invalid: give document — or, for a large file, call start_upload, send the file to its address and give upload here.");
            var text = TakeUpload(CallerKey(http), upload, out var started, out package);
            if (text.Length == 0)
                throw new McpException(started
                    ? $"invalid: nothing has arrived yet at the address of upload „{upload}” — send the file first (POST the JSON as the body)."
                    : $"invalid: no upload „{upload}” for this connection (unknown, already checked, or expired after 30 minutes) — call start_upload again.");
            documentJson = JsonSerializer.Serialize(text);
            if (package is not null) packageCourse = text;
        }
        else
        {
            documentJson = document.Value.ValueKind switch
            {
                JsonValueKind.Object or JsonValueKind.Array or JsonValueKind.String => document.Value.GetRawText(),
                _ => throw new McpException("invalid: document musi być obiektem JSON albo napisem z tekstem JSON.")
            };
        }
        if (documentJson.Length > ImportCheck.MaxDocument) throw new McpException($"invalid: dokument ma {documentJson.Length} znaków — więcej niż {ImportCheck.MaxDocument}.");

        string? baseJson = null;
        string? name = null, id = null, labTexts = null, worldRefs = null, additions = null;
        bool? current = null;
        /* 2026-12-06 (C49) — ein Dokument des Skryptorium mit dem Abschnitt "knowledge": das Wissen gegen die genannte Baza. */
        var section = KnowledgeSectionBase(format, documentJson);
        var boards = SpeaksOfBoards(format, documentJson);
        if (IsKnowledgeFormat(format) || section is not null || boards)
        {
            using var o = await OpenAsync(http, db, config, cancellationToken);
            AiAccess.Snapshot? p;
            /* 2026-12-27 — a set or a sermon that speaks of boards: against the only base, or the one that is named; without one the check says so itself. */
            if (section is null && boards && string.IsNullOrWhiteSpace(collection)) p = BoardsBaseOf(o);
            else if (section is not null && string.IsNullOrWhiteSpace(collection))
            {
                try { p = KnowledgeBaseFor(o, string.IsNullOrWhiteSpace(section) ? null : section); }
                catch (McpException) { p = null; }
            }
            else p = KnowledgeBaseFor(o, collection);
            if (p is not null)
            {
                baseJson = ImportCheck.BaseJsonOf(p, CourseForCheck(o, p));
                name = p.Name;
                id = Ids.ToText(p.LibraryId);
                current = p.Current;
            }
            /* 2026-12-21 — the words of its text labs, out of the libraries of this access; a question may also show a graphic that stands in the base. */
            labTexts = await LabTextsJsonAsync(o, LabTextNeeds([documentJson, documentJson.Contains("\"drawing\"", StringComparison.Ordinal) ? GraphicsOf(p) : null]), cancellationToken);
            /* 2026-12-26 — what its references into other worlds lead to, among the shared bases (AiMcp.Worlds.cs). */
            worldRefs = WorldRefsJson(o, p, documentJson);
            additions = AdditionsJson(o, p);
        }

        /* 2026-12-10 — ein Text der Bibliothek: gegen den gespeicherten Text (Korrekturen, Teilen, Zusammenlegen), wie die Abschrift ihn zeigt. */
        string? textsJson = null;
        if (string.Equals(format.Trim(), "source-text", StringComparison.OrdinalIgnoreCase))
        {
            using var o = await OpenAsync(http, db, config, cancellationToken);
            textsJson = await StoredTextsJsonAsync(o, documentJson, cancellationToken);
        }

        /* 2027-01-01 — an Orbis document: what it cannot know of its world (language, the other towers), if this access reads that world. */
        string? orbis = null;
        if (format.Trim().StartsWith("orbis-", StringComparison.OrdinalIgnoreCase))
        {
            using var o = await OpenAsync(http, db, config, cancellationToken);
            if (!string.IsNullOrWhiteSpace(collection) && AiOrbisTools.AroundFor(o, collection) is var (world, worldId, fresh, around)) (name, id, current, orbis) = (world, worldId, fresh, around);
        }

        ImportCheck.Outcome outcome;
        try
        {
            outcome = await ImportCheck.RunAsync(format.Trim(), documentJson, baseJson, language ?? "pl", cancellationToken, textsJson,
                package is null ? null : PackageFilesJson(package), run, labTexts, worldRefs, additions, orbis);
        }
        catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested) { throw; }
        catch (ImportCheck.BusyException busy) { throw new McpException(busy.Message); }
        catch (Exception e) when (e is not McpException)
        {
            throw new McpException($"check_failed: sprawdzenie nie powiodło się ({e.GetType().Name}: {e.Message}). Dokument nie został zapisany.");
        }
        var result = CheckResultOf(outcome.Json, name, id, current, outcome.Milliseconds) with { ImportIn = importIn, Upload = of is > 1 ? upload : null };
        if (id is not null && IsKnowledgeFormat(format) && SizeOf(outcome.Json) is (int grows, int items))
        {
            await using var connection = await db.OpenAsync(cancellationToken);
            result = WithRoom(result, grows, items, await Library.LiveEntriesAsync(connection, null, Guid.Parse(id), cancellationToken), Library.MaxEntriesOf(config));
        }
        /* 2026-12-11 (P7) — eine Baza wiedzy prüft die Pfade des Pakets schon selbst (`packageFiles`, layer.mediaMissing je Medium): nicht doppelt. */
        /* 2026-12-23 — a Scriptorium package is checked by the scriptorium checker itself (packageFiles → package.ts: "package" paths,
           x.vtt beside x.mp3, unnamed PDFs); WithPackage reads media[] and would call every file unused. */
        if (package is not null && packageCourse is not null && format.Trim().Equals("scriptorium", StringComparison.OrdinalIgnoreCase))
            return result with { Note = $"ZIP package: scriptorium.json checked with the {package.Count} file(s) of the package (paths only — the files are never read here, except .vtt; they are stored when the owner imports the ZIP in the app). {result.Note}".TrimEnd() };
        /* 2027-01-02 — a ZIP of an Orbis world: its own check knows which path is missing and which file nobody names (orbis/import/stories.ts). */
        if (package is not null && format.Trim().StartsWith("orbis-", StringComparison.OrdinalIgnoreCase))
            return result with { Note = $"ZIP package: all its JSON documents checked as one import, with the {package.Count} file(s) beside them (paths only, except .vtt). {result.Note}".TrimEnd() };
        return package is not null && packageCourse is not null ? WithPackage(result, packageCourse, package, language, mediaChecked: IsKnowledgeFormat(format) && !format.Trim().Equals("knowledge-forms", StringComparison.OrdinalIgnoreCase)) : result;
    }

    /// <summary>
    /// 2026-12-06 (C49) — die Baza, die der Abschnitt "knowledge" eines Dokuments "scriptorium" nennt ("" ohne "base"), oder null,
    /// wenn es keiner ist (anderes Format, kein Abschnitt, kein JSON). Das Dokument kann auch als JSON-Text kommen.
    /// </summary>
    public static string? KnowledgeSectionBase(string format, string documentJson)
    {
        if (!string.Equals(format.Trim(), "scriptorium", StringComparison.OrdinalIgnoreCase)) return null;
        try
        {
            using var d = JsonDocument.Parse(documentJson);
            if (d.RootElement.ValueKind != JsonValueKind.String) return SectionBaseOf(d.RootElement);
            using var inner = JsonDocument.Parse(d.RootElement.GetString() ?? "");
            return SectionBaseOf(inner.RootElement);
        }
        catch (JsonException) { return null; }
    }

    private static string? SectionBaseOf(JsonElement root) =>
        root.ValueKind == JsonValueKind.Object && root.TryGetProperty("knowledge", out var k) && k.ValueKind == JsonValueKind.Object
            ? (k.TryGetProperty("base", out var b) && b.ValueKind == JsonValueKind.String ? b.GetString() ?? "" : "")
            : null;

    /// <summary>2026-12-27 — a set of collections or a Scriptorium document in which boards, issues or passages stand: they name what lies in a base.</summary>
    public static bool SpeaksOfBoards(string format, string documentJson) =>
        format.Trim().ToLowerInvariant() is "collection-set" or "example-sermon-boards"
        || string.Equals(format.Trim(), "scriptorium", StringComparison.OrdinalIgnoreCase) && System.Text.RegularExpressions.Regex.IsMatch(documentJson, "\\\\?\"(boards|issues|passages)\\\\?\"\\s*:");

    /// <summary>The only base, else the only one that has boards.</summary>
    private static AiAccess.Snapshot? BoardsBaseOf(AiAccess.Opened o)
    {
        var bases = o.Parts.Where(x => x.Part == "knowledge").ToList();
        if (bases.Count == 1) return bases[0];
        var with = bases.Where(x => x.Setup.ValueKind == JsonValueKind.Object && x.Setup.TryGetProperty("boards", out var b) && b.ValueKind == JsonValueKind.Object).ToList();
        return with.Count == 1 ? with[0] : null;
    }

    /// <summary>Welche Baza: die genannte (Kennung, Name, Handle), sonst die einzige — oder keine (dann gegen eine leere).</summary>
    private static AiAccess.Snapshot? KnowledgeBaseFor(AiAccess.Opened o, string? collection)
    {
        var bases = o.Parts.Where(x => x.Part == "knowledge").ToList();
        if (string.IsNullOrWhiteSpace(collection)) return bases.Count == 1 ? bases[0] : null;
        var wanted = collection.Trim();
        return bases.FirstOrDefault(x => string.Equals(Ids.ToText(x.LibraryId), wanted, StringComparison.OrdinalIgnoreCase) || AiAccess.Fold(x.Name) == AiAccess.Fold(wanted)
                || (x.Handle is string h && wanted.TrimStart('@').ToLowerInvariant() == h))
            ?? throw new McpException($"not_found: wśród udostępnionych baz wiedzy nie ma „{collection}”. Zobacz list_collections.");
    }

    /// <summary>
    /// Das Ergebnis des Skripts als Antwort — ohne Link und Netz prüfbar (<c>Api.Tests</c>): die Zahlen ganz, Zeilen und
    /// Beispiele gekürzt, Fehler vor Warnungen, ein Satz vorweg.
    /// </summary>
    public static CheckImportResult CheckResultOf(string json, string? collection, string? collectionId, bool? current, long ms)
    {
        using var doc = JsonDocument.Parse(json);
        var root = doc.RootElement;
        static List<string> Strings(JsonElement e, string name) =>
            e.TryGetProperty(name, out var v) && v.ValueKind == JsonValueKind.Array ? v.EnumerateArray().Where(x => x.ValueKind == JsonValueKind.String).Select(x => x.GetString()!).ToList() : [];
        var changes = Strings(root, "changes");
        var removals = Strings(root, "removals");
        var errors = new List<CheckGroupInfo>();
        var warnings = new List<CheckGroupInfo>();
        var advice = new List<CheckGroupInfo>();
        int errorCount = 0, warningCount = 0, adviceCount = 0;
        if (root.TryGetProperty("groups", out var groups) && groups.ValueKind == JsonValueKind.Array)
        {
            foreach (var g in groups.EnumerateArray())
            {
                var examples = Strings(g, "examples");
                var count = g.TryGetProperty("count", out var c) && c.TryGetInt32(out var n) ? n : 1;
                var info = new CheckGroupInfo(g.TryGetProperty("text", out var t) ? t.GetString() ?? "" : "", count, examples.Take(CheckExamples).ToList(), Math.Min(examples.Count, CheckExamples));
                var level = g.TryGetProperty("level", out var l) && l.ValueKind == JsonValueKind.String ? l.GetString() : null;
                if (level == "error") { errors.Add(info); errorCount += count; }
                /* 2026-12-23 (WB-KITS-20) — advice is said apart and never counted as a warning. */
                else if (level == "advice") { advice.Add(info); adviceCount += count; }
                else { warnings.Add(info); warningCount += count; }
            }
        }
        var ok = root.TryGetProperty("ok", out var okEl) && okEl.ValueKind == JsonValueKind.True;
        var format = root.TryGetProperty("format", out var f) ? f.GetString() ?? "" : "";
        var note = root.TryGetProperty("note", out var noteEl) && noteEl.ValueKind == JsonValueKind.String ? noteEl.GetString() : null;
        if (current == false) note = $"STALE SNAPSHOT: the knowledge base changed after its AI snapshot was made — the check may miss the newest changes. {note}";
        var summary = (ok ? "OK — the import would go through" : $"BLOCKED — {errorCount} error(s) stop the import") +
            $"; {changes.Count} change line(s), {removals.Count} removal(s), {warningCount} warning(s)" +
            (adviceCount > 0 ? $", {adviceCount} advice (not warnings)" : "") + ". Nothing was written.";
        return new CheckImportResult(format, ok, summary, collection, collectionId, current, note,
            changes.Take(CheckLines).ToList(), changes.Count, removals.Take(CheckLines).ToList(), removals.Count,
            errorCount, errors, warningCount, warnings, ms,
            Runs: root.TryGetProperty("runs", out var runs) ? JsonNode.Parse(runs.GetRawText()) : null,
            AdviceCount: adviceCount, Advice: advice);
    }
}
