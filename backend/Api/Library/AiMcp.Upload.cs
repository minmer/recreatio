using System.Collections.Concurrent;
using System.ComponentModel;
using System.IO.Compression;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using ModelContextProtocol;
using ModelContextProtocol.Server;

namespace Api;

/// <summary>
/// 2026-11-22 — EIN GROSSES DOKUMENT AN <c>check_import</c>, OHNE DASS ES DURCH DIE ARGUMENTE EINES WERKZEUGS MUSS.
///
/// <para>
/// Ein Assistent schreibt Argumente in begrenzter Länge; ein Dokument von einigen MB in Teilen durch das Gespräch zu
/// schicken kostet Dutzende Aufrufe. Darum: <c>start_upload</c> gibt eine Adresse mit einem einmaligen Geheimnis
/// (<c>POST {api}/ai/upload/{token}</c>, eine halbe Stunde gültig), an die ein Assistent mit einer Shell die Datei
/// schickt (<c>curl --data-binary @datei.json</c>, gern gzip). Danach <c>check_import(format, upload)</c> ohne
/// <c>document</c>. Das Geheimnis IST die Berechtigung (wie ein Zugangslink) — der OAuth-Ausweis des Assistenten liegt
/// in seinem Programm, nicht bei ihm. Nur im Speicher, nichts in der Datenbank, je Verbindung höchstens vier.
/// </para>
/// </summary>
public sealed partial class AiMcpTools
{
    public sealed record StartUploadResult(string Upload, string Url, string ExpiresAt, int MaxCharacters, string HowTo, string? BrowserUrl = null);

    private sealed class StoredUpload(string caller, string id)
    {
        public readonly string Caller = caller;
        public readonly string Id = id;
        public readonly DateTime At = DateTime.UtcNow;
        public string? Text;
        /// <summary>2026-12-11 (Schichten) — kam ein ZIP-Paket: die Dateien darin (ohne course.json), nur Pfad und Grösse.</summary>
        public IReadOnlyList<PackageFile>? Package;
    }

    /// <summary>
    /// 2026-12-11 — eine Datei eines ZIP-Pakets (Pfad mit „/", Bytes unverpackt). Der Inhalt der Medien wird nie gelesen.
    /// 2026-12-13 (Geschichten, S7) — nur eine WebVTT-Datei (<c>.vtt</c>, Text, höchstens <see cref="MaxVtt"/> Bytes) bringt ihren
    /// <paramref name="Text"/> mit: die Prüfung liest sie wie der Import der App in "sync".
    /// </summary>
    public sealed record PackageFile(string Path, long Size, string? Text = null);

    /// <summary>So gross darf eine VTT-Datei sein, deren Text die Prüfung liest (Zeitangaben eines Hörbuchs).</summary>
    public const long MaxVtt = 2L * 1024 * 1024;

    /// <summary>Ist das eine VTT-Datei (Text–Ton-Zeiten), deren Text die Prüfung braucht?</summary>
    public static bool IsVtt(string path) => path.EndsWith(".vtt", StringComparison.OrdinalIgnoreCase);

    /// <summary>So gross darf ein ZIP-Paket sein (Medien eines Kurses; nur im Speicher gelesen — was eine Bibliothek fasst, sagt Library.Quota.cs).</summary>
    public const long MaxPackage = 2L * 1024 * 1024 * 1024;

    /// <summary>Nach Geheimnis (für die Adresse) — die Kennung <c>Id</c> nennt <c>check_import</c>.</summary>
    private static readonly ConcurrentDictionary<string, StoredUpload> StoredUploads = new();

    private static void DropOldUploads()
    {
        foreach (var old in StoredUploads.Where(kv => DateTime.UtcNow - kv.Value.At > UploadKeep).Select(kv => kv.Key).ToList()) StoredUploads.TryRemove(old, out _);
    }

    [McpServerTool(Name = "start_upload", Title = "Adres do wysłania dużego dokumentu", ReadOnly = false, Destructive = false, Idempotent = false, OpenWorld = false, UseStructuredContent = true)]
    [Description("For a LARGE JSON document (more than ~100 kB) that check_import should check: returns a one-time address. Send the file there with an HTTP POST from a shell — e.g. curl -X POST --data-binary @world.json \"<url>\" (add -H \"Content-Encoding: gzip\" for a gzipped file) — then call check_import with format and upload (this id) and WITHOUT document. Valid 30 minutes, for this connection only, used once by check_import; the address itself is the permission (no Authorization header). Nothing is saved in Recreatio. If the POST is blocked (a cloud session without access to the API host) or there is no shell: give the owner BrowserUrl — a page of the app where they choose the file in their browser and it is sent to the same address; then check_import(format, upload) as above. Or send the document in parts through check_import itself (part/of/upload: 2…500 parts, any size each, up to " + "32 MiB in total). " +
        "A ZIP PACKAGE works too (a knowledge base with media, guide-layers: course.json at the top + the media files at the paths of media[].package; a Scriptorium archive: scriptorium.json at the top + recordings, .vtt, pictures and PDFs at the paths of their \"package\" fields — get_import_format scriptorium; up to 2 GB): POST the .zip the same way (curl -X POST --data-binary @course.zip \"<url>\") or let the owner choose it at BrowserUrl; check_import then checks the document and reports every file the package lacks. Only the document and the list of file names are read — the media are encrypted and stored only when the owner imports the ZIP in the app.")]
    public static StartUploadResult StartUpload(IHttpContextAccessor http)
    {
        var ctx = http.HttpContext ?? throw new McpException("unauthorized: brak kontekstu żądania.");
        var caller = CallerKey(http);
        DropOldUploads();
        if (StoredUploads.Values.Count(u => u.Caller == caller) >= UploadsPerCaller)
            throw new McpException($"invalid: at most {UploadsPerCaller} uploads at once — check or abandon one (they expire after 30 minutes).");
        var token = Convert.ToHexString(RandomNumberGenerator.GetBytes(24)).ToLowerInvariant();
        var id = "u" + Convert.ToHexString(RandomNumberGenerator.GetBytes(5)).ToLowerInvariant();
        StoredUploads[token] = new StoredUpload(caller, id);
        var url = $"{AiAccess.PublicRoot(ctx.Request)}/ai/upload/{token}";
        return new StartUploadResult(id, url, DateTime.UtcNow.Add(UploadKeep).ToString("O"), ImportCheck.MaxDocument,
            $"curl -X POST --data-binary @<file.json or course.zip> \"{url}\"  — then check_import(format, upload: \"{id}\") without document. Without a shell or when the POST is blocked: ask the owner to open BrowserUrl and choose the file there.",
            BrowserUrl(http, token));
    }

    /// <summary>
    /// 2026-12-10 (Fizyka: der POST an die API war aus der Cloud-Sitzung gesperrt) — DIESELBE ADRESSE AUS DEM BROWSER DES EIGENTÜMERS:
    /// eine Seite der App (<c>#/ai-plik/{token}</c>, <c>frontend/src/app/aiAccess/AiUpload.tsx</c>), auf der er die Datei wählt.
    /// </summary>
    private static string BrowserUrl(IHttpContextAccessor http, string token)
    {
        var config = http.HttpContext?.RequestServices?.GetService(typeof(IConfiguration)) as IConfiguration;
        var app = config is null ? "https://recreatio.pl" : AppOrigin(config);
        return $"{app}/#/ai-plik/{token}";
    }

    /// <summary>Den abgelegten Text einer Kennung dieser Verbindung nehmen (einmal) — oder <c>null</c>, wenn es keine gibt.</summary>
    public static string TakeUpload(string caller, string id, out bool started) => TakeUpload(caller, id, out started, out _);

    /// <summary>Dasselbe, dazu die Dateien eines ZIP-Pakets (<c>null</c>: es kam ein JSON).</summary>
    public static string TakeUpload(string caller, string id, out bool started, out IReadOnlyList<PackageFile>? package)
    {
        DropOldUploads();
        var hit = StoredUploads.FirstOrDefault(kv => kv.Value.Caller == caller && kv.Value.Id == id.Trim());
        started = hit.Value is not null;
        package = null;
        if (hit.Value?.Text is not string text) return "";
        package = hit.Value.Package;
        StoredUploads.TryRemove(hit.Key, out _);
        return text;
    }

    /*
      2026-12-11 (Schichten, D30) — EIN ZIP-PAKET (course.json + media/…) AN DIESELBE ADRESSE. Der Dienst liest nur course.json und
      die Liste der Dateien (Pfad, Grösse) — die Medien selbst nie: versiegelt und gespeichert werden sie erst im Browser des
      Eigentümers, der das Paket in der App importiert. Das Paket liegt dafür kurz in einer temporären Datei, die sich beim
      Schliessen selbst löscht (ein ZIP lässt sich nur mit Sprüngen lesen); nichts bleibt liegen.
    */

    /// <summary>Ist das der Anfang eines ZIP (<c>PK\x03\x04</c>; ein leeres ZIP: <c>PK\x05\x06</c>)?</summary>
    public static bool IsZipHead(ReadOnlySpan<byte> head) =>
        head.Length >= 4 && head[0] == 0x50 && head[1] == 0x4B && ((head[2] == 3 && head[3] == 4) || (head[2] == 5 && head[3] == 6));

    private static string PackagePath(string name) => name.Replace('\\', '/').TrimStart('/').TrimStart('.', '/');

    /// <summary>
    /// course.json eines Pakets (oben im ZIP; sonst die einzige .json-Datei oben) und die übrigen Dateien — ohne Netz prüfbar
    /// (<c>Api.Tests</c>). <c>Error</c>: kein ZIP, kein course.json, zu gross.
    /// </summary>
    public static (string? Course, IReadOnlyList<PackageFile> Files, string? Error) ReadPackage(Stream zip)
    {
        try
        {
            using var archive = new ZipArchive(zip, ZipArchiveMode.Read, leaveOpen: true);
            var entries = archive.Entries.Where(e => !e.FullName.EndsWith('/') && !e.FullName.EndsWith('\\')).ToList();
            var top = entries.Where(e => !PackagePath(e.FullName).Contains('/')).ToList();
            /* 2026-12-23 — a Scriptorium package names its document scriptorium.json (scriptorium/sermons/package.ts). */
            var course = top.FirstOrDefault(e => string.Equals(PackagePath(e.FullName), "course.json", StringComparison.OrdinalIgnoreCase))
                ?? top.FirstOrDefault(e => string.Equals(PackagePath(e.FullName), "scriptorium.json", StringComparison.OrdinalIgnoreCase))
                ?? (top.Count(e => e.FullName.EndsWith(".json", StringComparison.OrdinalIgnoreCase)) == 1 ? top.First(e => e.FullName.EndsWith(".json", StringComparison.OrdinalIgnoreCase)) : null);
            if (!top.Any(e => PackagePath(e.FullName).ToLowerInvariant() is "course.json" or "scriptorium.json") && OrbisPackage(entries) is var (joined, beside)) return joined.Length > ImportCheck.MaxDocument ? (null, [], $"The documents have more than {ImportCheck.MaxDocument} characters together.") : (joined, beside, null);
            if (course is null) return (null, [], "The ZIP package has no course.json (a knowledge base) or scriptorium.json (a Scriptorium) at its top level — put the document there under that name.");
            if (course.Length > 4L * ImportCheck.MaxDocument) return (null, [], $"{PackagePath(course.FullName)} has more than {ImportCheck.MaxDocument} characters.");
            string text;
            using (var reader = new StreamReader(course.Open(), Encoding.UTF8)) text = reader.ReadToEnd().TrimStart((char)0xFEFF);
            if (text.Length > ImportCheck.MaxDocument) return (null, [], $"{PackagePath(course.FullName)} has more than {ImportCheck.MaxDocument} characters.");
            var files = entries.Where(e => e != course).Select(e => new PackageFile(PackagePath(e.FullName), e.Length, IsVtt(e.FullName) && e.Length <= MaxVtt ? ReadText(e) : null)).ToList();
            return (text, files, null);
        }
        catch (InvalidDataException) { return (null, [], "The file is not a readable ZIP package."); }
    }

    /// <summary>
    /// 2027-01-02 — a world of Orbis (orbis/import/zip.ts): every JSON wherever it lies, all of them one import; the sounds and pictures beside them by
    /// their path. <c>null</c>: no document of Orbis is among them.
    /// </summary>
    private static (string Joined, IReadOnlyList<PackageFile> Files)? OrbisPackage(List<ZipArchiveEntry> entries)
    {
        var real = entries.Select(e => (Entry: e, Path: PackagePath(e.FullName))).Where(x => !x.Path.StartsWith("__MACOSX/", StringComparison.OrdinalIgnoreCase) && !x.Path.Split('/')[^1].StartsWith('.')).ToList();
        var root = real.Count == 0 ? "" : real[0].Path.Split('/')[0];
        if (root is not ("media" or "regions" or "stories") && real.Count > 0 && real.All(x => x.Path.StartsWith($"{root}/", StringComparison.Ordinal))) real = real.Select(x => (x.Entry, x.Path[(root.Length + 1)..])).ToList();
        var json = real.Where(x => x.Path.EndsWith(".json", StringComparison.OrdinalIgnoreCase)).ToList();
        if (json.Count == 0 || json.Sum(x => x.Entry.Length) > 4L * ImportCheck.MaxDocument) return null;
        var texts = json.Select(x => ReadText(x.Entry).Trim()).ToList();
        if (!texts.Any(t => t.Contains("recreatio/orbis-", StringComparison.Ordinal))) return null;
        var joined = $"[{string.Join(",", texts.Select(t => t.StartsWith('[') && t.EndsWith(']') ? t[1..^1] : t).Where(t => t.Trim().Length > 0))}]";
        return (joined, real.Except(json).Select(x => new PackageFile(x.Path, x.Entry.Length, IsVtt(x.Path) && x.Entry.Length <= MaxVtt ? ReadText(x.Entry) : null)).ToList());
    }

    private static string ReadText(ZipArchiveEntry entry)
    {
        using var reader = new StreamReader(entry.Open(), Encoding.UTF8);
        return reader.ReadToEnd().TrimStart((char)0xFEFF);
    }

    /// <summary>
    /// 2026-12-13 (Geschichten) — was <c>check_import</c> dem Skript als <c>packageFiles</c> gibt: jeden Pfad als Text, dazu je VTT-Datei
    /// <c>{path, text}</c> (importCheck/server.ts liest beides).
    /// </summary>
    public static string PackageFilesJson(IReadOnlyList<PackageFile> files) =>
        JsonSerializer.Serialize(files.Select(f => (object)f.Path).Concat(files.Where(f => f.Text is not null).Select(f => (object)new Dictionary<string, string> { ["path"] = f.Path, ["text"] = f.Text! })).ToList());

    /// <summary>
    /// Was ein Paket den Medien des Dokuments schuldet: jedes <c>media[].package</c> muss im Paket stehen (sonst Fehler); ein Medium
    /// ohne <c>package</c> und ohne <c>file</c>, und eine Datei, die kein Medium nennt, sind Warnungen. In der Sprache der Meldungen.
    /// 2026-12-11 (P7) — <paramref name="skipUsed"/>: ein fehlender Pfad eines Mediums, das ein Odcinek nennt, fällt hier weg — das meldet
    /// die Prüfung der Baza wiedzy schon (<c>packageFiles</c> → <c>layer.mediaMissing</c>), sonst stünde er zweimal da.
    /// </summary>
    public static (IReadOnlyList<CheckGroupInfo> Errors, IReadOnlyList<CheckGroupInfo> Warnings) PackageProblems(string documentText, IReadOnlyList<PackageFile> files, string? language, bool skipUsed = false)
    {
        var lang = ImportCheck.LanguageOf(language);
        var have = files.Select(f => f.Path).ToHashSet(StringComparer.OrdinalIgnoreCase);
        var missing = new List<string>();
        var noPackage = new List<string>();
        var used = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        try
        {
            using var doc = JsonDocument.Parse(documentText);
            HashSet<string> inEpisodes = skipUsed ? MediaNamedByEpisodes(doc.RootElement) : [];
            if (doc.RootElement.ValueKind == JsonValueKind.Object && doc.RootElement.TryGetProperty("media", out var media) && media.ValueKind == JsonValueKind.Array)
                foreach (var m in media.EnumerateArray())
                {
                    if (m.ValueKind != JsonValueKind.Object || (m.TryGetProperty("remove", out var rm) && rm.ValueKind == JsonValueKind.True)) continue;
                    var name = m.TryGetProperty("ref", out var r) && r.ValueKind == JsonValueKind.String ? r.GetString() ?? "" : m.TryGetProperty("name", out var n) && n.ValueKind == JsonValueKind.String ? n.GetString() ?? "" : "?";
                    if (m.TryGetProperty("package", out var pk) && pk.ValueKind == JsonValueKind.String && (pk.GetString() ?? "").Trim().Length > 0)
                    {
                        var path = PackagePath(pk.GetString()!.Trim());
                        used.Add(path);
                        if (!have.Contains(path) && !inEpisodes.Contains(name)) missing.Add($"{path} ({name})");
                    }
                    else if (!m.TryGetProperty("file", out _)) noPackage.Add(name);
                }
        }
        catch (JsonException) { return ([], []); }
        /* 2026-12-13 (Geschichten) — eine VTT-Datei nennt kein Medium: der Import liest sie in "sync" ("syncFile"). */
        var unused = files.Where(f => !used.Contains(f.Path) && !IsVtt(f.Path)).Select(f => f.Path).ToList();
        CheckGroupInfo Group(string text, List<string> list) => new(text, list.Count, list.Take(CheckExamples).ToList(), Math.Min(list.Count, CheckExamples));
        var errors = new List<CheckGroupInfo>();
        var warnings = new List<CheckGroupInfo>();
        /* 2026-12-13 (Geschichten, S15) — Dateien sind eine Zugabe: ein erklärtes Medium ohne Datei im Paket ist ein Hinweis, kein Fehler. */
        if (missing.Count > 0) warnings.Add(Group(lang switch
        {
            "en" => "Media whose file (\"package\") the ZIP package does not contain — the JSON imports without them; attach the files later (the same JSON again) or correct the paths",
            "de" => "Medien, deren Datei („package“) das ZIP-Paket nicht enthält — das JSON lässt sich ohne sie importieren; die Dateien später anhängen (dasselbe JSON noch einmal) oder die Pfade berichtigen",
            _ => "Media, których pliku („package”) paczka ZIP nie zawiera — JSON zaimportuje się bez nich; dołącz pliki później (ten sam JSON jeszcze raz) albo popraw ścieżki"
        }, missing));
        if (noPackage.Count > 0) warnings.Add(Group(lang switch
        {
            "en" => "Media without \"package\" — the import in the app asks for their file unless the medium is already in the base",
            "de" => "Medien ohne „package“ — der Import in der App fragt nach ihrer Datei, ausser das Medium steht schon in der Basis",
            _ => "Media bez „package” — import w aplikacji poprosi o ich plik, chyba że medium jest już w bazie"
        }, noPackage));
        if (unused.Count > 0) warnings.Add(Group(lang switch
        {
            "en" => "Files in the package that no medium names (\"package\") — the import skips them",
            "de" => "Dateien im Paket, die kein Medium nennt („package“) — der Import übergeht sie",
            _ => "Pliki w paczce, których żadne medium nie wskazuje („package”) — import je pominie"
        }, unused));
        return (errors, warnings);
    }

    /// <summary>
    /// Die Medien (<c>@name</c>), die Odcinki des Dokuments nennen — als ganze Datei oder je Segment. 2026-12-13 (Geschichten): dazu die
    /// Medien der Schritte der Abläufe (<c>audio</c>, <c>music</c>, <c>video</c>, <c>image</c>) — fehlt ihre Datei, sagt es <c>story.mediaMissing</c>.
    /// </summary>
    private static HashSet<string> MediaNamedByEpisodes(JsonElement root)
    {
        var named = new HashSet<string>(StringComparer.Ordinal);
        void Take(JsonElement x) { if (x.ValueKind == JsonValueKind.Object && x.TryGetProperty("media", out var m) && m.ValueKind == JsonValueKind.String && m.GetString() is { Length: > 0 } v) named.Add(v); }
        if (root.ValueKind != JsonValueKind.Object) return named;
        if (root.TryGetProperty("episodes", out var eps) && eps.ValueKind == JsonValueKind.Array)
            foreach (var ep in eps.EnumerateArray())
            {
                Take(ep);
                if (ep.ValueKind == JsonValueKind.Object && ep.TryGetProperty("segments", out var segs) && segs.ValueKind == JsonValueKind.Array)
                    foreach (var seg in segs.EnumerateArray()) Take(seg);
            }
        if (root.TryGetProperty("flows", out var flows) && flows.ValueKind == JsonValueKind.Array)
            foreach (var f in flows.EnumerateArray())
            {
                if (f.ValueKind != JsonValueKind.Object || !f.TryGetProperty("graph", out var g) || g.ValueKind != JsonValueKind.Object || !g.TryGetProperty("nodes", out var nodes) || nodes.ValueKind != JsonValueKind.Array) continue;
                foreach (var n in nodes.EnumerateArray())
                {
                    if (n.ValueKind != JsonValueKind.Object || !n.TryGetProperty("config", out var c) || c.ValueKind != JsonValueKind.Object) continue;
                    foreach (var key in new[] { "audio", "music", "video", "image" })
                        if (c.TryGetProperty(key, out var v) && v.ValueKind == JsonValueKind.String && v.GetString() is { Length: > 0 } s) named.Add(s);
                }
            }
        return named;
    }

    /// <summary>
    /// Das Ergebnis von check_import um die Prüfung des Pakets ergänzt (Fehler blockieren wie die des Imports). 2026-12-11 (P7):
    /// <paramref name="mediaChecked"/> — die Prüfung der Baza wiedzy kannte die Pfade (<c>packageFiles</c>) und nannte fehlende Medien,
    /// die Odcinki nennen, schon selbst (<c>layer.mediaMissing</c>); hier dann nur die übrigen, damit kein fehlender Pfad zweimal dasteht.
    /// </summary>
    public static CheckImportResult WithPackage(CheckImportResult result, string documentText, IReadOnlyList<PackageFile> files, string? language, bool mediaChecked = false)
    {
        var (errors, warnings) = PackageProblems(documentText, files, language, skipUsed: mediaChecked);
        var errorCount = result.ErrorCount + errors.Sum(g => g.Count);
        var warningCount = result.WarningCount + warnings.Sum(g => g.Count);
        var ok = result.Ok && errors.Count == 0;
        var summary = (ok ? "OK — the import would go through" : $"BLOCKED — {errorCount} error(s) stop the import") +
            $"; {result.ChangesTotal} change line(s), {result.RemovalsTotal} removal(s), {warningCount} warning(s)" +
            (result.AdviceCount > 0 ? $", {result.AdviceCount} advice (not warnings)" : "") + ". Nothing was written.";
        var note = $"ZIP package: course.json checked, {files.Count} other file(s) listed (paths and sizes only — the media are never read here; they are encrypted and stored when the owner imports the ZIP in the app). {result.Note}".TrimEnd();
        return result with { Ok = ok, Summary = summary, Note = note, ErrorCount = errorCount, Errors = [.. result.Errors, .. errors], WarningCount = warningCount, Warnings = [.. result.Warnings, .. warnings] };
    }

    /// <summary>Die Adresse, an die die Datei geht: der Körper ist der JSON-Text (UTF-8, auch gzip).</summary>
    public static void MapUpload(WebApplication app)
    {
        app.MapPost("/ai/upload/{token}", ReceiveUploadAsync).RequireCors(AiMcp.OpenCors);
    }

    /// <summary>Den Körper ablegen (ohne Netz prüfbar: Api.Tests).</summary>
    public static async Task<IResult> ReceiveUploadAsync(HttpContext ctx, string token)
    {
        DropOldUploads();
        if (!StoredUploads.TryGetValue(token, out var slot))
            return Results.Json(new { error = "not_found", message = "This upload address is unknown or expired — call start_upload again." }, statusCode: 404);
        var limit = ctx.Features.Get<Microsoft.AspNetCore.Http.Features.IHttpMaxRequestBodySizeFeature>();
        /* 2026-12-11 — ein ZIP-Paket mit Medien darf grösser sein als ein JSON; der Text bleibt durch MaxDocument begrenzt. */
        if (limit is { IsReadOnly: false }) limit.MaxRequestBodySize = MaxPackage;
        Stream body = ctx.Request.Body;
        var encoding = ctx.Request.Headers.ContentEncoding.ToString();
        if (encoding.Contains("gzip", StringComparison.OrdinalIgnoreCase)) body = new GZipStream(body, CompressionMode.Decompress);
        var head = new byte[4];
        var got = 0;
        while (got < head.Length) { var r = await body.ReadAsync(head.AsMemory(got), ctx.RequestAborted); if (r == 0) break; got += r; }
        if (IsZipHead(head.AsSpan(0, got))) return await ReceivePackageAsync(ctx, slot, head, body);
        using var reader = new StreamReader(new PrefixStream(head[..got], body), Encoding.UTF8);
        var buffer = new char[81920];
        var sb = new StringBuilder();
        int n;
        while ((n = await reader.ReadAsync(buffer, ctx.RequestAborted)) > 0)
        {
            sb.Append(buffer, 0, n);
            if (sb.Length > ImportCheck.MaxDocument)
                return Results.Json(new { error = "too_large", message = $"The document has more than {ImportCheck.MaxDocument} characters." }, statusCode: 413);
        }
        var text = sb.ToString().TrimStart((char)0xFEFF);
        if (text.Trim().Length == 0) return Results.Json(new { error = "empty", message = "The body is empty — send the JSON file as the body." }, statusCode: 400);
        slot.Text = text;
        return Results.Json(new { ok = true, upload = slot.Id, characters = text.Length, next = $"check_import(format, upload: \"{slot.Id}\") without document" });
    }

    /// <summary>Ein ZIP-Paket: in eine temporäre, sich selbst löschende Datei, dann course.json und die Liste der Dateien.</summary>
    private static async Task<IResult> ReceivePackageAsync(HttpContext ctx, StoredUpload slot, byte[] head, Stream body)
    {
        var path = Path.Combine(Path.GetTempPath(), $"rc-ai-{Convert.ToHexString(RandomNumberGenerator.GetBytes(8)).ToLowerInvariant()}.zip");
        await using var file = new FileStream(path, FileMode.CreateNew, FileAccess.ReadWrite, FileShare.None, 81920, FileOptions.DeleteOnClose | FileOptions.Asynchronous);
        await file.WriteAsync(head, ctx.RequestAborted);
        var buffer = new byte[81920];
        long total = head.Length;
        int n;
        while ((n = await body.ReadAsync(buffer, ctx.RequestAborted)) > 0)
        {
            total += n;
            if (total > MaxPackage)
                return Results.Json(new { error = "too_large", message = $"The package has more than {MaxPackage} bytes." }, statusCode: 413);
            await file.WriteAsync(buffer.AsMemory(0, n), ctx.RequestAborted);
        }
        file.Position = 0;
        var (course, files, error) = ReadPackage(file);
        if (course is null) return Results.Json(new { error = "invalid_package", message = error }, statusCode: 400);
        if (course.Trim().Length == 0) return Results.Json(new { error = "empty", message = "The document of the package (course.json / scriptorium.json) is empty." }, statusCode: 400);
        slot.Text = course;
        slot.Package = files;
        return Results.Json(new { ok = true, upload = slot.Id, characters = course.Length, package = true, files = files.Count, next = $"check_import(format, upload: \"{slot.Id}\") without document — it checks the package document (course.json or scriptorium.json) and lists the files it lacks" });
    }

    /// <summary>Zuerst die schon gelesenen Bytes, dann der Rest des Körpers.</summary>
    private sealed class PrefixStream(byte[] prefix, Stream inner) : Stream
    {
        private int at;
        public override bool CanRead => true;
        public override bool CanSeek => false;
        public override bool CanWrite => false;
        public override long Length => throw new NotSupportedException();
        public override long Position { get => throw new NotSupportedException(); set => throw new NotSupportedException(); }
        public override void Flush() { }
        public override int Read(byte[] buffer, int offset, int count)
        {
            if (at < prefix.Length) { var k = Math.Min(count, prefix.Length - at); Array.Copy(prefix, at, buffer, offset, k); at += k; return k; }
            return inner.Read(buffer, offset, count);
        }
        public override async ValueTask<int> ReadAsync(Memory<byte> buffer, CancellationToken cancellationToken = default)
        {
            if (at < prefix.Length) { var k = Math.Min(buffer.Length, prefix.Length - at); prefix.AsMemory(at, k).CopyTo(buffer); at += k; return k; }
            return await inner.ReadAsync(buffer, cancellationToken);
        }
        public override Task<int> ReadAsync(byte[] buffer, int offset, int count, CancellationToken cancellationToken) => ReadAsync(buffer.AsMemory(offset, count), cancellationToken).AsTask();
        public override long Seek(long offset, SeekOrigin origin) => throw new NotSupportedException();
        public override void SetLength(long value) => throw new NotSupportedException();
        public override void Write(byte[] buffer, int offset, int count) => throw new NotSupportedException();
    }
}
