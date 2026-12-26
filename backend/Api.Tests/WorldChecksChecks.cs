using System.Text.Json;
using Api;
using ModelContextProtocol;

/// <summary>
/// 2026-11-22 (Eigentümer, „Gute Welten", I2, I6, I12) — DIE KONTROLLE EINER WELT IM DIENST (<c>get_world_checks</c>, dasselbe
/// gebündelte TypeScript wie in der App, mit Jint auf der Abschrift der Baza), die Uwagi in der Abschrift (eine erledigte mit
/// ihrer Notiz; ein Import, der eine erledigt) und ein Dokument in Teilen für <c>check_import</c>.
/// </summary>
internal static class WorldChecksChecks
{
    private const string Kind = "0199bbbb-0000-7000-8000-000000000001";
    private const string Tower = "0199bbbb-0000-7000-8000-000000000011";
    private const string Flash = "0199bbbb-0000-7000-8000-000000000021";

    private static readonly string Snapshot = """
        { "v": 1, "library": "01a16af6-5a94-718f-b8b5-abdb3ab69302", "part": "knowledge", "name": "Świat", "madeAt": "2026-11-22T10:00:00Z",
          "kinds": [ { "id": "KIND", "name": "Temat nauki" } ],
          "entries": [
            { "id": "TOWER", "kind": "KIND", "kinds": ["KIND"], "title": "Ruch", "ref": "swiat/ruch", "data": { "nazwa": "Ruch" } },
            { "id": "FLASH", "kind": "question", "kinds": ["question"], "title": "Co to jest ruch?", "ref": "swiat/q-flash", "data": { "form": "flash", "prompt": "Co to jest ruch?", "back": "Zmiana położenia.", "about": ["TOWER"] } }
          ],
          "setup": {
            "course": { "format": "recreatio.cogita.course", "version": 1, "name": "Świat",
              "kinds": [ { "ref": "@swiat/temat", "name": "Temat nauki", "label": "{nazwa}", "fields": [ { "key": "nazwa", "label": "Nazwa", "type": "line" } ] } ] },
            "feedback": [
              { "id": "0199bbbb-0000-7000-8000-0000000000f1", "state": "open", "category": "wrong", "means": "content is wrong", "target": { "kind": "question", "entity": "@swiat/q-flash", "shownAs": "Co to jest ruch?" }, "text": "To nie jest pytanie.", "at": "2026-11-21T10:00:00Z" },
              { "id": "0199bbbb-0000-7000-8000-0000000000f2", "state": "done", "category": "language", "means": "language", "target": { "kind": "question", "entity": "@swiat/q-flash", "shownAs": "Co to jest ruch?" }, "text": "Literówka.", "at": "2026-11-20T10:00:00Z", "note": "Poprawione w imporcie.", "doneAt": "2026-11-22T09:00:00Z" }
            ] } }
        """.Replace("KIND", Kind).Replace("TOWER", Tower).Replace("FLASH", Flash);

    public static async Task RunAsync(Action<bool, string> check)
    {
        using var snapDoc = JsonDocument.Parse(Snapshot);
        var snap = AiAccess.ReadSnapshot(Guid.Parse("01a16af6-5a94-718f-b8b5-abdb3ab69302"), "knowledge", snapDoc.RootElement)!;
        var baseJson = ImportCheck.BaseJsonOf(snap);
        check(baseJson.Contains("\"feedback\"") && baseJson.Contains("0199bbbb-0000-7000-8000-0000000000f1"), "the base for the checks carries its feedback (ids, state, target)");

        /* 1. Die Kontrolle der Welt — mit Jint, aus der Abschrift. */
        var outcome = await ImportCheck.RunWorldChecksAsync(baseJson, "en", CancellationToken.None);
        var all = AiMcpTools.WorldChecksOf(outcome.Json, snap.Name, "x", true, snap.MadeAt);
        check(all.Findings.Any(f => f.Code == "question.flash" && f.Weight == "must" && f.Entity?.Name == "@swiat/q-flash" && f.Tower?.Label == "Ruch"),
            $"a flash question is a must, with its lasting name and tower: {string.Join(" | ", all.Findings.Select(f => $"{f.Weight} {f.Code} {f.Entity?.Name}"))}");
        check(all.Findings.Count(f => f.Code == "feedback.open") == 1 && all.FeedbackOpen == 1, "one open feedback item (the done one does not count)");
        check(all.Findings.Any(f => f.Code == "levels.standard" && f.Weight == "info"), "levels different from the standard are only info");
        check(all.Must >= 1 && all.Must + all.Should + all.Info == all.Total && all.Towers == 1 && all.Questions == 1, $"counts and size: must {all.Must}, total {all.Total}, towers {all.Towers}");
        check(all.Codes.Sum(c => c.Count) == all.Total, "the counts per code add up");
        check(outcome.Milliseconds < 60_000, $"it runs in time ({outcome.Milliseconds} ms)");

        /* 2. Filter und Seiten. */
        var must = AiMcpTools.WorldChecksOf(outcome.Json, snap.Name, "x", true, null, weight: "must");
        check(must.Findings.All(f => f.Weight == "must") && must.Total == all.Must, "filter by weight");
        var questions = AiMcpTools.WorldChecksOf(outcome.Json, snap.Name, "x", true, null, code: "question.");
        check(questions.Findings.Count > 0 && questions.Findings.All(f => f.Code.StartsWith("question.", StringComparison.Ordinal)), "filter by a code prefix");
        var exact = AiMcpTools.WorldChecksOf(outcome.Json, snap.Name, "x", true, null, code: "question.flash");
        check(exact.Total == 1, "filter by an exact code");
        var byEntity = AiMcpTools.WorldChecksOf(outcome.Json, snap.Name, "x", false, null, entity: "@swiat/q-flash");
        check(byEntity.Total >= 2 && byEntity.Findings.All(f => f.Entity?.Name == "@swiat/q-flash" || f.Tower?.Name == "@swiat/q-flash" || f.Path?.Name == "@swiat/q-flash"), "filter by entity (lasting name)");
        check(byEntity.Note.Contains("STALE SNAPSHOT"), "a stale snapshot is said");
        var page = AiMcpTools.WorldChecksOf(outcome.Json, snap.Name, "x", true, null, offset: 1, limit: 1);
        check(page.Findings.Count == 1 && page.Offset == 1 && (page.Next == 2 || all.Total <= 2), "paging: offset, limit, next");

        /* 2b. 2026-12-26 — ein umbenannter Code: eine alte Abschrift trägt noch fortress.noCheck; gelesen und gefragt wird er unter beiden Namen. */
        var oldNames = """
            { "findings": [ { "code": "fortress.noCheck", "weight": "should", "message": 0, "fix": 1 }, { "code": "tower.noCore", "weight": "should", "message": 0, "fix": 1 } ], "texts": { "en": ["m", "f"] }, "refs": [], "size": {}, "ms": 1 }
            """;
        using (var oldDoc = JsonDocument.Parse(oldNames))
        {
            AiMcpTools.WorldChecksResult Asked(string? code) => AiMcpTools.WorldChecksOfSnapshot(oldDoc.RootElement, "en", snap.Name, "x", true, null, code: code);
            check(Asked(null).Codes.Select(c => c.Code).Order().SequenceEqual(["laboratory.noCheck", "tower.noCore"]), "an old snapshot: fortress.noCheck is read as laboratory.noCheck");
            check(new[] { "laboratory.noCheck", "fortress.noCheck", "laboratory.", "fortress.", "fortress" }.All(c => Asked(c).Findings is [{ Code: "laboratory.noCheck", Message: "m" }]), "both names find it, exact and as a prefix");
            check(Asked("tower.").Total == 1, "other codes are not touched");
        }

        /* 3. Die Uwagi: get_feedback zeigt die Notiz einer erledigten. */
        var fb = AiMcpTools.FeedbackOf([snap], "all");
        var done = fb.Collections[0].Items.Select(x => x!.AsObject()).First(x => x["state"]!.GetValue<string>() == "done");
        check(done["note"]?.GetValue<string>() == "Poprawione w imporcie.", "get_feedback shows the note of a resolved item");

        /* 4. Ein Import erledigt eine Uwaga (die Prüfung kennt ihre Kennung aus der Abschrift); eine unbekannte ist eine Warnung. */
        var resolve = """{ "format": "recreatio.cogita.course", "version": 1, "name": "Świat", "feedback": [ { "id": "0199bbbb-0000-7000-8000-0000000000f1", "state": "done", "note": "Pytanie zamienione." }, { "id": "nie-ma", "state": "done" } ] }""";
        var r = AiMcpTools.CheckResultOf((await ImportCheck.RunAsync("knowledge-base", resolve, baseJson, "en", CancellationToken.None)).Json, snap.Name, "x", true, 0);
        check(r.Ok && r.Changes.Any(c => c.Contains("Pytanie zamienione.")), $"the import check lists the resolution with its note: {string.Join(" | ", r.Changes)}");
        check(r.Warnings.Any(w => w.Text.Contains("nie-ma")), $"an unknown feedback id is a warning: {string.Join(" | ", r.Warnings.Select(w => w.Text))}");

        /* 5. Ein Dokument in Teilen: abgelegt, bis alle da sind; dann EIN Dokument — dasselbe Ergebnis wie am Stück. */
        var whole = """{ "format": "recreatio/page", "version": 1, "title": "Test w częściach", "modules": [ { "kind": "text", "config": { "title": "A", "body": ["Tekst"] } } ] }""";
        var pieces = new[] { whole[..30], whole[30..70], whole[70..] };
        var (w1, m1) = AiMcpTools.TakePart("caller-a", "strona-1", 3, 3, pieces[2]);
        var (w2, m2) = AiMcpTools.TakePart("caller-a", "strona-1", 1, 3, pieces[0]);
        check(w1 is null && m1.SequenceEqual([1, 2]) && w2 is null && m2.SequenceEqual([2]), "parts in any order: the missing ones are named");
        var (other, _) = AiMcpTools.TakePart("caller-b", "strona-1", 2, 3, pieces[1]);
        check(other is null, "another connection's parts never join");
        var (w3, m3) = AiMcpTools.TakePart("caller-a", "strona-1", 2, 3, pieces[1]);
        check(w3 == whole && m3.Count == 0, "the last part completes the document");
        var asOne = (await ImportCheck.RunAsync("page", whole, null, "pl", CancellationToken.None)).Json;
        var asParts = (await ImportCheck.RunAsync("page", JsonSerializer.Serialize(w3), null, "pl", CancellationToken.None)).Json;
        check(asOne == asParts, "checked in parts = checked as one");
        var refused = false;
        try { AiMcpTools.TakePart("caller-a", "x", 4, 3, "{"); } catch (McpException) { refused = true; }
        check(refused, "a part beyond `of` is refused");
        check(ImportFormats.Find("calendar")?.Where is { Length: > 0 }, "every format says where in the app it is imported (ImportIn)");

        /* 6. 2026-11-22 — ein grosses Dokument an die Adresse von start_upload (auch gzip), dann check_import ohne document. */
        var http = new FixedContext(new Microsoft.AspNetCore.Http.DefaultHttpContext());
        http.HttpContext!.Items["ai.mcp.secrets"] = new List<string> { "geheim-a" };
        http.HttpContext!.Request.Scheme = "https";
        http.HttpContext!.Request.Host = new Microsoft.AspNetCore.Http.HostString("api.example");
        var started = AiMcpTools.StartUpload(http);
        var token = started.Url[(started.Url.LastIndexOf('/') + 1)..];
        check(started.Url.StartsWith("https://api.example/ai/upload/") && token.Length >= 40, $"start_upload gives a one-time address: {started.Url}");
        check(started.BrowserUrl == $"https://recreatio.pl/#/ai-plik/{token}", $"start_upload also gives the page where the owner sends the file from the browser: {started.BrowserUrl}");
        var early = false;
        try { await AiMcpTools.CheckImport(http, null!, null!, "page", upload: started.Upload); } catch (McpException e) { early = e.Message.Contains("nothing has arrived"); }
        check(early, "check_import before the file arrived says so");
        var post = new Microsoft.AspNetCore.Http.DefaultHttpContext();
        var zipped = new MemoryStream();
        using (var gz = new System.IO.Compression.GZipStream(zipped, System.IO.Compression.CompressionLevel.Fastest, leaveOpen: true))
            gz.Write(System.Text.Encoding.UTF8.GetBytes(whole));
        zipped.Position = 0;
        post.Request.Body = zipped;
        post.Request.Headers.ContentEncoding = "gzip";
        await AiMcpTools.ReceiveUploadAsync(post, token);
        var viaUpload = await AiMcpTools.CheckImport(http, null!, null!, "page", upload: started.Upload);
        var direct = AiMcpTools.CheckResultOf(asOne, null, null, null, 0);
        check(viaUpload.Ok == direct.Ok && viaUpload.Changes.SequenceEqual(direct.Changes) && viaUpload.ErrorCount == direct.ErrorCount, "checked via the upload address = checked as one (gzip body)");
        var twice = false;
        try { await AiMcpTools.CheckImport(http, null!, null!, "page", upload: started.Upload); } catch (McpException) { twice = true; }
        check(twice, "an upload is used once");
        var otherCaller = new FixedContext(new Microsoft.AspNetCore.Http.DefaultHttpContext());
        otherCaller.HttpContext!.Items["ai.mcp.secrets"] = new List<string> { "geheim-b" };
        var second = AiMcpTools.StartUpload(http);
        var post2 = new Microsoft.AspNetCore.Http.DefaultHttpContext();
        post2.Request.Body = new MemoryStream(System.Text.Encoding.UTF8.GetBytes(whole));
        await AiMcpTools.ReceiveUploadAsync(post2, second.Url[(second.Url.LastIndexOf('/') + 1)..]);
        var foreign = false;
        try { await AiMcpTools.CheckImport(otherCaller, null!, null!, "page", upload: second.Upload); } catch (McpException) { foreign = true; }
        check(foreign, "another connection cannot use the upload");
        /* 6a. 2026-12-11 (Schichten, P6) — ein ZIP-Paket (course.json + media/…) an dieselbe Adresse: der Dienst liest course.json und die
           Liste der Dateien, nie die Medien; check_import nennt die Pfade aus "media[].package", die das Paket nicht enthält. */
        const string packCourse = """
            { "format": "recreatio.cogita.course", "version": 1, "name": "Paket", "kinds": [], "entities": [],
              "media": [ { "ref": "@p/m/a", "name": "A", "type": "audio", "package": "media/a.mp3" }, { "ref": "@p/m/b", "name": "B", "type": "audio", "package": "media/b.mp3" },
                         { "ref": "@p/m/c", "name": "C", "type": "audio" } ] }
            """;
        var packZip = new MemoryStream();
        using (var archive = new System.IO.Compression.ZipArchive(packZip, System.IO.Compression.ZipArchiveMode.Create, leaveOpen: true))
        {
            using (var w = new StreamWriter(archive.CreateEntry("course.json").Open())) w.Write(packCourse);
            using (var w = archive.CreateEntry("media/a.mp3").Open()) w.Write(new byte[] { 1, 2, 3 });
            using (var w = archive.CreateEntry("media/extra.mp3").Open()) w.Write(new byte[] { 4 });
        }
        var packBytes = packZip.ToArray();
        var (readCourse, readFiles, readError) = AiMcpTools.ReadPackage(new MemoryStream(packBytes));
        check(readError is null && readCourse == packCourse && readFiles.Count == 2 && readFiles.Any(f => f.Path == "media/a.mp3" && f.Size == 3),
            "ZIP package: course.json at the top and the other files (path, size) are read");
        check(AiMcpTools.ReadPackage(new MemoryStream(System.Text.Encoding.UTF8.GetBytes("{}"))).Error is not null && AiMcpTools.IsZipHead(packBytes) && !AiMcpTools.IsZipHead("{ "u8),
            "ZIP package: a JSON is no package; the head tells them apart");
        var (packErrors, packWarnings) = AiMcpTools.PackageProblems(packCourse, readFiles, "en");
        check(packErrors.Count == 0 && packWarnings.Any(g => g.Examples.Count == 1 && g.Examples[0].StartsWith("media/b.mp3") && g.Text.Contains("imports without them"))
            && packWarnings.Count == 3 && packWarnings.Any(g => g.Examples.Contains("@p/m/c")) && packWarnings.Any(g => g.Examples.Contains("media/extra.mp3")),
            "ZIP package (S15): a missing package path, a medium without package and an unused file are warnings — files are optional");
        var packed = AiMcpTools.StartUpload(http);
        var packPost = new Microsoft.AspNetCore.Http.DefaultHttpContext();
        packPost.Request.Body = new MemoryStream(packBytes);
        await AiMcpTools.ReceiveUploadAsync(packPost, packed.Url[(packed.Url.LastIndexOf('/') + 1)..]);
        /* a format without a base (no database here): only the package part is looked at */
        var viaPackage = await AiMcpTools.CheckImport(http, null!, null!, "calendar", upload: packed.Upload, language: "en");
        check((viaPackage.Note ?? "").StartsWith("ZIP package") && !viaPackage.Errors.Any(g => g.Text.Contains("(\"package\") the ZIP package does not contain")) && viaPackage.Warnings.Any(g => g.Text.Contains("(\"package\") the ZIP package does not contain") && g.Examples.Any(x => x.StartsWith("media/b.mp3"))),
            "check_import of an uploaded ZIP: course.json checked, the missing package file named as a warning (S15)");
        /* 6b. 2026-12-11 (P7) — eine Baza wiedzy: die Prüfung kennt die Pfade des Pakets (packageFiles); ein Medium, das ein Odcinek nennt
           und das im Paket fehlt, meldet sie selbst (layer.mediaMissing) — das Paket meldet es dann nicht noch einmal. */
        const string epCourse = """
            { "format": "recreatio.cogita.course", "version": 1, "name": "Paket", "kinds": [], "entities": [],
              "media": [ { "ref": "@p/m/a", "name": "A", "mime": "audio/mpeg", "duration": 60, "package": "media/a.mp3" }, { "ref": "@p/m/b", "name": "B", "mime": "audio/mpeg", "duration": 60, "package": "media/b.mp3" },
                         { "ref": "@p/m/d", "name": "D", "mime": "audio/mpeg", "package": "media/d.mp3" } ],
              "episodes": [ { "ref": "@p/ep", "name": "Odcinek", "kind": "audio", "segments": [ { "id": "s1", "name": "1", "media": "@p/m/a" }, { "id": "s2", "name": "2", "media": "@p/m/b" } ] } ] }
            """;
        var withPaths = await ImportCheck.RunAsync("knowledge-base", epCourse, null, "en", CancellationToken.None, null, """["media/a.mp3"]""");
        var blind = await ImportCheck.RunAsync("knowledge-base", epCourse, null, "en", CancellationToken.None);
        check(withPaths.Json.Contains("media/b.mp3") && !withPaths.Json.Contains("media/a.mp3") && blind.Json.Contains("media/a.mp3"),
            "check_import of a knowledge base: the package paths reach the bundle — a medium in the ZIP is there, the one missing is named");
        var (_, epWarnings) = AiMcpTools.PackageProblems(epCourse, [new AiMcpTools.PackageFile("media/a.mp3", 3)], "en", skipUsed: true);
        check(epWarnings.Any(g => g.Examples.Count == 1 && g.Examples[0].StartsWith("media/d.mp3")),
            "ZIP package of a knowledge base: a missing file of a medium an episode names is not reported twice (the bundle names it); one no episode names still is");
        /* 6b'. 2026-12-13 (Geschichten, P4) — eine VTT-Datei im Paket: ihr Text kommt mit (der Import liest sie in "sync"), sie ist keine
           „ungenutzte Datei"; ein Medium, das ein Schritt eines Ablaufs nennt, meldet die Prüfung der Baza (story.mediaMissing), nicht das Paket. */
        const string storyCourse = """
            { "format": "recreatio.cogita.course", "version": 1, "name": "Sowa", "kinds": [], "entities": [],
              "media": [ { "ref": "@s/m/a1", "name": "A1", "mime": "audio/mpeg", "package": "media/a1.mp3" }, { "ref": "@s/m/img", "name": "Img", "mime": "image/png", "package": "media/img.png" } ],
              "flows": [ { "ref": "@s/f", "name": "Sowa", "use": "episode", "graph": { "nodes": [ { "id": "s1", "type": "show", "config": { "audio": "@s/m/a1", "image": "@s/m/img", "alt": "Jaskinia", "syncFile": "media/s1.vtt" } } ], "edges": [] } } ] }
            """;
        var storyZip = new MemoryStream();
        using (var archive = new System.IO.Compression.ZipArchive(storyZip, System.IO.Compression.ZipArchiveMode.Create, leaveOpen: true))
        {
            using (var w = new StreamWriter(archive.CreateEntry("course.json").Open())) w.Write(storyCourse);
            using (var w = archive.CreateEntry("media/a1.mp3").Open()) w.Write(new byte[] { 1, 2, 3 });
            using (var w = new StreamWriter(archive.CreateEntry("media/s1.vtt").Open())) w.Write("WEBVTT\n\n00:00.000 --> 00:02.400\nKlasa stoi w Jaskini Łokietka.\n");
        }
        var (_, storyFiles, storyError) = AiMcpTools.ReadPackage(new MemoryStream(storyZip.ToArray()));
        var vttFile = storyFiles.SingleOrDefault(x => x.Path == "media/s1.vtt");
        check(storyError is null && vttFile?.Text is string vttText && vttText.StartsWith("WEBVTT") && vttText.Contains("Łokietka") && storyFiles.Single(x => x.Path == "media/a1.mp3").Text is null,
            "ZIP package: the text of a .vtt file is read (UTF-8), the media stay unread");
        using (var pf = JsonDocument.Parse(AiMcpTools.PackageFilesJson(storyFiles)))
            check(pf.RootElement.EnumerateArray().Count(x => x.ValueKind == JsonValueKind.String) == 2
                && pf.RootElement.EnumerateArray().Any(x => x.ValueKind == JsonValueKind.Object && x.GetProperty("path").GetString() == "media/s1.vtt" && x.GetProperty("text").GetString()!.Contains("Łokietka")),
                "check_import hands the bundle every path, and each VTT file as {path, text}");
        var (storyErrors, storyWarnings) = AiMcpTools.PackageProblems(storyCourse, storyFiles, "en", skipUsed: true);
        check(storyErrors.Count == 0 && !storyWarnings.Any(g => g.Examples.Contains("media/s1.vtt")),
            "ZIP package of a story: the VTT file is no unused file; the image a step names (missing in the ZIP) is left to story.mediaMissing");
        var (storyErrorsBlind, storyWarningsBlind) = AiMcpTools.PackageProblems(storyCourse, storyFiles, "en");
        check(storyErrorsBlind.Count == 0 && storyWarningsBlind.Any(g => g.Examples.Count == 1 && g.Examples[0].StartsWith("media/img.png")),
            "ZIP package (any format): the image a step names and the package lacks is a warning without the bundle's check (S15)");
        /* 6c. Der Zustand der Dateizeilen für get_world_checks: aus setup.course.media (id + file.file), nur Dateien dieser Bibliothek. */
        var withMedia = AiAccess.ReadSnapshot(Guid.Parse("01a16af6-5a94-718f-b8b5-abdb3ab69305"), "knowledge", JsonDocument.Parse("""
            { "v": 2, "library": "01a16af6-5a94-718f-b8b5-abdb3ab69305", "name": "M", "kinds": [], "entries": [],
              "setup": { "course": { "media": [
                { "id": "m1", "ref": "@x/m1", "file": { "file": "0193a9a0-0000-7000-8000-000000000001", "pieced": true } },
                { "id": "m2", "ref": "@x/m2", "file": { "file": "0193a9a0-0000-7000-8000-000000000002", "library": "01a16af6-5a94-718f-b8b5-abdb3ab69399" } },
                { "id": "m3", "ref": "@x/m3", "package": "media/m3.mp3" } ] } } }
            """).RootElement)!;
        var mediaFiles = AiMcpTools.MediaFilesOf(withMedia);
        check(mediaFiles.Count == 1 && mediaFiles[0].DocId == "m1" && mediaFiles[0].File == Guid.Parse("0193a9a0-0000-7000-8000-000000000001"),
            "get_world_checks: the media docs with a file of this library are looked up (another library's file and a package-only medium are not)");

        /* 7. Viele Kontrollen zugleich: höchstens MaxParallel rechnen, MaxWaiting warten, der Rest hört „busy" — kein Absturz. */
        var many = Enumerable.Range(0, ImportCheck.MaxParallel + ImportCheck.MaxWaiting + 4)
            .Select(_ => Task.Run(async () =>
            {
                try { await ImportCheck.RunWorldChecksAsync(baseJson, "pl", CancellationToken.None); return "ok"; }
                catch (ImportCheck.BusyException) { return "busy"; }
            })).ToList();
        var said = await Task.WhenAll(many);
        check(said.Count(x => x == "busy") >= 1 && said.Count(x => x == "ok") >= ImportCheck.MaxParallel, $"many at once: some run, the rest are told busy ({string.Join(",", said)})");
        var after = await ImportCheck.RunWorldChecksAsync(baseJson, "pl", CancellationToken.None);
        check(after.Json.Contains("findings"), "after the rush a check runs again");

        await SnapshotChecksAsync(check, snap);
        EntrySchema(check);
    }

    /// <summary>
    /// 2026-12-06 — DIE BEFUNDE MIT DER ABSCHRIFT (aiSnapshot.ts <c>setup.worldChecks</c>): gelesen, gefiltert, geblättert — ohne Jint;
    /// Sätze je Sprache in <c>texts</c>, Dinge in <c>refs</c>. Eine ältere Abschrift ohne Befunde: Jint nur für eine kleine Baza, eine
    /// grosse hört sofort, wie die Abschrift neu entsteht.
    /// </summary>
    private static async Task SnapshotChecksAsync(Action<bool, string> check, AiAccess.Snapshot small)
    {
        var withChecks = """
            { "v": 2, "library": "01a16af6-5a94-718f-b8b5-abdb3ab69303", "part": "knowledge", "name": "Science", "madeAt": "2026-12-06T10:00:00Z",
              "kinds": [], "entries": [],
              "setup": { "course": { "format": "recreatio.cogita.course", "version": 1, "name": "Science" },
                "worldChecks": { "v": 1, "langs": ["pl", "en"], "ms": 2400,
                  "size": { "towers": 233, "paths": 233, "questions": 6990, "slides": 2330, "feedbackOpen": 0 }, "view": "v1",
                  "texts": { "pl": ["Pytanie „A” jest fiszką.", "Zamień na pytanie.", "Wieża „Ruch” nie ma pytania kluczowego.", "Oznacz jedno.", "Pytanie „B” jest fiszką."],
                             "en": ["Question “A” is a flashcard.", "Make it a question.", "Tower “Ruch” has no key question.", "Mark one.", "Question “B” is a flashcard."] },
                  "refs": [ ["id-a", "@sci/a", "A"], ["id-ruch", "@sci/ruch", "Ruch"], ["id-b", "@sci/b", "B"], ["id-f", "@sci/f1", "Droga 1"] ],
                  "findings": [
                    { "code": "question.flash", "weight": "must", "message": 0, "fix": 1, "entity": 0, "tower": 1 },
                    { "code": "question.flash", "weight": "must", "message": 4, "fix": 1, "entity": 2, "tower": 1, "path": 3, "step": "n4" },
                    { "code": "tower.noCore", "weight": "should", "message": 2, "fix": 3, "entity": 1, "tower": 1 } ],
                  "dropped": 7 } } }
            """;
        using var doc = JsonDocument.Parse(withChecks);
        var big = AiAccess.ReadSnapshot(Guid.Parse("01a16af6-5a94-718f-b8b5-abdb3ab69303"), "knowledge", doc.RootElement)!;
        for (var i = 0; i < AiMcpTools.WorldChecksServerMaxEntries + 1; i++) big.Items.Add(new AiAccess.Item { Id = $"x{i}", From = big, Kind = "question" });
        var watch = System.Diagnostics.Stopwatch.StartNew();
        var pl = await AiMcpTools.WorldChecksFor(big);
        check(watch.ElapsedMilliseconds < 2000 && pl.Total == 3 && pl.Must == 2 && pl.Should == 1 && pl.Towers == 233 && pl.Questions == 6990 && pl.Milliseconds == 2400 && pl.Cached,
            $"a large base whose snapshot carries the findings is served from it at once ({watch.ElapsedMilliseconds} ms), with size and the browser's time");
        var first = pl.Findings[0];
        check(first is { Code: "question.flash", Weight: "must", Message: "Pytanie „A” jest fiszką.", Fix: "Zamień na pytanie." } && first.Entity?.Name == "@sci/a" && first.Tower?.Label == "Ruch" && first.Path is null,
            "messages in Polish by default; entity and tower from refs");
        check(pl.Findings[1] is { Step: "n4" } && pl.Findings[1].Path?.Name == "@sci/f1", "path and step");
        check(pl.Note.Contains("SOURCE: computed in the browser") && pl.Note.Contains("7 more findings did not fit"), $"the note says where the findings come from and what was dropped: {pl.Note}");
        var en = await AiMcpTools.WorldChecksFor(big, language: "en");
        check(en.Findings[2].Message == "Tower “Ruch” has no key question.", "English messages");
        var de = await AiMcpTools.WorldChecksFor(big, language: "de");
        check(de.Findings[0].Message == "Question “A” is a flashcard." && de.Note.Contains("no messages in \"de\""), "a language the snapshot lacks falls back to English and says so");
        var filtered = await AiMcpTools.WorldChecksFor(big, code: "question.", entity: "@sci/b", offset: 0, limit: 1);
        check(filtered.Total == 1 && filtered.Findings.Single().Entity?.Id == "id-b" && filtered.Next is null, "filter by code prefix and entity");
        var paged = await AiMcpTools.WorldChecksFor(big, offset: 1, limit: 1);
        check(paged.Findings.Single().Step == "n4" && paged.Next == 2, "paging");

        /* Eine ältere Abschrift ohne Befunde: eine grosse Baza hört sofort, wie es weitergeht (kein Jint, kein OutOfMemory). */
        var old = AiAccess.ReadSnapshot(Guid.Parse("01a16af6-5a94-718f-b8b5-abdb3ab69303"), "knowledge",
            JsonDocument.Parse("""{ "v": 2, "library": "01a16af6-5a94-718f-b8b5-abdb3ab69303", "name": "Science", "madeAt": "2026-11-30T10:00:00Z", "kinds": [], "entries": [], "setup": { "course": {} } }""").RootElement)!;
        for (var i = 0; i < AiMcpTools.WorldChecksServerMaxEntries + 1; i++) old.Items.Add(new AiAccess.Item { Id = $"x{i}", From = old, Kind = "question" });
        watch.Restart();
        string? said = null;
        try { await AiMcpTools.WorldChecksFor(old); } catch (McpException e) { said = e.Message; }
        check(said is not null && said.StartsWith("snapshot_without_checks:") && said.Contains("Dostęp") && watch.ElapsedMilliseconds < 2000,
            $"an old snapshot of a large base: a clear message at once ({watch.ElapsedMilliseconds} ms): {said}");
        var oldFailed = AiAccess.ReadSnapshot(Guid.Parse("01a16af6-5a94-718f-b8b5-abdb3ab69303"), "knowledge",
            JsonDocument.Parse("""{ "v": 2, "library": "01a16af6-5a94-718f-b8b5-abdb3ab69303", "name": "Science", "kinds": [], "entries": [], "setup": { "course": {}, "worldChecks": { "v": 1, "langs": [], "ms": 5, "error": "kaputt" } } }""").RootElement)!;
        for (var i = 0; i < AiMcpTools.WorldChecksServerMaxEntries + 1; i++) oldFailed.Items.Add(new AiAccess.Item { Id = $"x{i}", From = oldFailed, Kind = "question" });
        said = null;
        try { await AiMcpTools.WorldChecksFor(oldFailed); } catch (McpException e) { said = e.Message; }
        check(said is not null && said.StartsWith("check_failed:") && said.Contains("kaputt"), $"a check that failed in the browser is named: {said}");

        /* Eine kleine Baza ohne Befunde in der Abschrift: der Dienst rechnet sie selbst (wie bisher). */
        var server = await AiMcpTools.WorldChecksFor(small, language: "en");
        check(server.Findings.Any(f => f.Code == "question.flash") && server.Note.Contains("SOURCE: computed on the server"), "a small old snapshot is still computed on the server");
    }

    /// <summary>2026-12-06 — get_entry: das Schema nur mit den gefüllten Feldern (Vorgabe), ganz (full) oder gar nicht (none).</summary>
    private static void EntrySchema(Action<bool, string> check)
    {
        using var doc = JsonDocument.Parse("""
            { "v": 2, "library": "01a16af6-5a94-718f-b8b5-abdb3ab69304", "name": "Pytania",
              "kinds": [ { "id": "question", "name": "Pytanie", "fields": [
                { "key": "form", "label": "Forma", "type": "choice" }, { "key": "prompt", "label": "Pytanie", "type": "markup", "says": "Treść pytania" },
                { "key": "options", "label": "Możliwości", "type": "line", "multi": true }, { "key": "correct", "label": "Poprawne", "type": "number", "multi": true },
                { "key": "back", "label": "Odwrót", "type": "markup" }, { "key": "params", "label": "Parametry", "type": "text" }, { "key": "tags", "label": "Tagi błędów", "type": "line", "multi": true } ] } ],
              "entries": [ { "id": "q1", "kind": "question", "kinds": ["question"], "title": "Ile?", "data": { "form": "one", "prompt": "Ile?", "options": ["1", "2"], "correct": [1], "back": "", "tags": [] } } ] }
            """);
        var p = AiAccess.ReadSnapshot(Guid.Parse("01a16af6-5a94-718f-b8b5-abdb3ab69304"), "knowledge", doc.RootElement)!;
        using var o = new AiAccess.Opened { Id = Guid.Empty, Expires = DateTimeOffset.MaxValue, Base = "/ai/T", Area = "Szkoła" };
        o.Parts.Add(p);
        string Keys(AiMcpTools.EntryResult e) => string.Join(",", e.Schema.SelectMany(k => k!["fields"]!.AsArray()).Select(f => f!["key"]!.GetValue<string>()));
        var filled = AiMcpTools.EntryOf(o, "q1");
        check(Keys(filled) == "form,prompt,options,correct" && filled.Schema[0]!["name"]!.GetValue<string>() == "Pytanie" && filled.Schema[0]!["fields"]![1]!["says"]!.GetValue<string>() == "Treść pytania",
            $"get_entry: by default only the filled fields, each with its whole definition ({Keys(filled)})");
        check(Keys(AiMcpTools.EntryOf(o, "q1", "full")) == "form,prompt,options,correct,back,params,tags", "schema = full: every field (as before)");
        check(AiMcpTools.EntryOf(o, "q1", "none").Schema.Count == 0 && AiMcpTools.EntryOf(o, "q1", "none").Data.Count == 6, "schema = none: no schema, the data stays whole");
    }
}

/// <summary>Ein fester Kontext (HttpContextAccessor teilt seinen über AsyncLocal — zwei Verbindungen wären eine).</summary>
internal sealed class FixedContext(Microsoft.AspNetCore.Http.HttpContext ctx) : Microsoft.AspNetCore.Http.IHttpContextAccessor
{
    public Microsoft.AspNetCore.Http.HttpContext? HttpContext { get => ctx; set { } }
}
