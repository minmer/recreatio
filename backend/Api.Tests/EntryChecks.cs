using System.Text.RegularExpressions;
using Api;
using Microsoft.Data.SqlClient;
using Microsoft.Extensions.Logging;
using ModelContextProtocol;

/// <summary>
/// 2026-12-23 — Phase 0 (PEOPLE-AND-GROUPS.md §12.2): A4 (§14.3), B1 (§2.6), B2 (§8.2).
///
/// <para>Ohne Datenbank: keine SQL in <c>backend/Api</c> ruft STRING_AGG auf (die Produktion kennt die Funktion nicht,
/// LocalDB schon — so kann B1 nicht unbemerkt zurückkommen); eine Seitenabfrage, die scheitert, leert <c>search</c>
/// nicht mehr und steht im Protokoll.</para>
///
/// <para>Mit Datenbank (<c>PHASE0_DB</c>, nur LocalDB): ein Formularbereich mit Admin und Schreiber, eine Einsendung,
/// die eine Rolle gab, eine mit Kleinbereich, eine ohne alles — wer ausblenden und löschen darf; das Löschen nimmt den
/// Kleinbereich mit und lässt den Nachbarn stehen; ein Kleinbereich mit Unterbereich hält das Löschen auf; die neue
/// Abfrage der Seiten gibt denselben Text wie die alte und läuft als Ganzes.</para>
/// </summary>
internal static class EntryChecks
{
    public static async Task RunAsync(Action<bool, string> check)
    {
        var count = 0;
        void Counted(bool condition, string message) { check(condition, message); count++; }

        SourceScan(Counted);
        await PagesFailureAsync(Counted);

        var connection = Phase0Db.Connection("EntryChecks");
        if (connection is not null) await new Scenario(connection, Counted).RunAsync();
        Console.WriteLine($"EntryChecks: {count} checks passed ({(connection is null ? "without" : "with")} database).");
    }

    /* -- B1: der Quelltext ------------------------------------------------------------------------ */

    /// <summary>Ein Aufruf — mit Klammer. Die Erwähnung in einem Kommentar („kennt STRING_AGG nicht") ist keiner.</summary>
    private static readonly Regex StringAgg = new(@"\bSTRING_AGG\s*\(", RegexOptions.IgnoreCase | RegexOptions.Compiled);

    /// <summary>
    /// 2026-12-23 — und alles andere, was ein SQL Server vor 2016 nicht kennt: 0148 scheiterte in der Produktion an
    /// SESSION_CONTEXT („not a recognized built-in function name"), LocalDB hatte es angenommen. THROW (2012) läuft dort
    /// (0113). Groß geschrieben, wie die SQL hier — so trifft es kein C#-<c>.Trim(</c>.
    /// </summary>
    private static readonly Regex Newer = new(
        @"(?<![.\w])(SESSION_CONTEXT|sp_set_session_context|STRING_SPLIT|OPENJSON|JSON_VALUE|JSON_QUERY|JSON_MODIFY|ISJSON|STRING_ESCAPE|COMPRESS|DECOMPRESS|CONCAT_WS|TRANSLATE|TRIM|GREATEST|LEAST|DATEDIFF_BIG|APPROX_COUNT_DISTINCT|DATE_BUCKET|GENERATE_SERIES|DATETRUNC)\s*\(|CREATE OR ALTER|DROP (TABLE|INDEX|VIEW|PROCEDURE|FUNCTION|TRIGGER|CONSTRAINT|COLUMN) IF EXISTS|AT TIME ZONE|FOR JSON",
        RegexOptions.Compiled);

    /// <summary>Der Ordner über <c>backend/Api</c> — vom Testprogramm aus nach oben, sonst vom Arbeitsordner aus.</summary>
    private static string? RepoRoot()
    {
        foreach (var start in new[] { AppContext.BaseDirectory, Environment.CurrentDirectory })
        {
            for (var dir = new DirectoryInfo(start); dir is not null; dir = dir.Parent)
            {
                if (Directory.Exists(Path.Combine(dir.FullName, "backend", "Api"))) return dir.FullName;
            }
        }
        return null;
    }

    private static IEnumerable<string> Sources(string dir)
    {
        foreach (var file in Directory.EnumerateFiles(dir))
        {
            if (file.EndsWith(".cs", StringComparison.OrdinalIgnoreCase) || file.EndsWith(".sql", StringComparison.OrdinalIgnoreCase)) yield return file;
        }
        foreach (var sub in Directory.EnumerateDirectories(dir))
        {
            var name = Path.GetFileName(sub);
            if (name is "bin" or "obj" || name.StartsWith('.')) continue;
            foreach (var file in Sources(sub)) yield return file;
        }
    }

    private static void SourceScan(Action<bool, string> check)
    {
        var root = RepoRoot();
        if (root is null)
        {
            check(false, "B1: the source folder backend/Api was not found (walked up from the test binary and from the working folder)");
            return;
        }

        var api = Path.Combine(root, "backend", "Api");
        var hits = new List<string>();
        var newer = new List<string>();
        var files = 0;
        foreach (var file in Sources(api))
        {
            files++;
            var lines = File.ReadAllLines(file);
            for (var i = 0; i < lines.Length; i++)
            {
                if (StringAgg.IsMatch(lines[i])) hits.Add($"backend/Api/{Path.GetRelativePath(api, file).Replace('\\', '/')}:{i + 1}");
                if (Newer.IsMatch(lines[i])) newer.Add($"backend/Api/{Path.GetRelativePath(api, file).Replace('\\', '/')}:{i + 1}");
            }
        }

        check(files > 100 && hits.Count == 0,
            $"B1: no SQL in backend/Api (*.cs, *.sql) calls STRING_AGG — production SQL Server lacks it, LocalDB would hide it ({files} files scanned"
            + (hits.Count == 0 ? ")" : $"; found at {string.Join(", ", hits)})"));
        check(files > 100 && newer.Count == 0,
            "no SQL in backend/Api uses what SQL Server before 2016 lacks (SESSION_CONTEXT, JSON, STRING_SPLIT, TRIM, CREATE OR ALTER, DROP … IF EXISTS …)"
            + (newer.Count == 0 ? "" : $" — found at {string.Join(", ", newer)}"));
    }

    /* -- B1: search ohne Seiten ------------------------------------------------------------------ */

    /// <summary>Ein Protokoll zum Nachsehen.</summary>
    private sealed class Notes : ILogger
    {
        public readonly List<(LogLevel Level, Exception? Error, string Text)> Lines = [];
        public IDisposable? BeginScope<TState>(TState state) where TState : notnull => null;
        public bool IsEnabled(LogLevel logLevel) => true;
        public void Log<TState>(LogLevel logLevel, EventId eventId, TState state, Exception? exception, Func<TState, Exception?, string> formatter) =>
            Lines.Add((logLevel, exception, formatter(state, exception)));
    }

    private static async Task PagesFailureAsync(Action<bool, string> check)
    {
        var log = new Notes();
        var hit = new AiMcpTools.DocHit("page:a", "A (strona)", "https://example.invalid/#/a");

        var passed = await AiMcpTools.PagesOrNothingAsync(() => Task.FromResult(new List<AiMcpTools.DocHit> { hit }), log, "trace-1", default);
        check(passed.Count == 1 && passed[0] == hit && log.Lines.Count == 0, "B1: pages found are passed to search unchanged");

        var broken = await AiMcpTools.PagesOrNothingAsync(() => throw new InvalidOperationException("'STRING_AGG' is not a recognized built-in function name."), log, "trace-2", default);
        check(broken.Count == 0 && log.Lines.Count == 1 && log.Lines[0].Level == LogLevel.Error
              && log.Lines[0].Error is null && !log.Lines[0].Text.Contains("STRING_AGG")
              && log.Lines[0].Text.Contains("InvalidOperationException") && log.Lines[0].Text.Contains("trace-2"),
            "B1: a failing page query gives no pages instead of failing search, and is logged as an error with its kind and the trace id, never its words (D65)");

        var none = await AiMcpTools.PagesOrNothingAsync(() => throw new McpException("no_areas: nothing shared"), log, "trace-3", default);
        check(none.Count == 0 && log.Lines.Count == 1, "B1: no pages shared (McpException) stays a quiet empty answer, without a log line");

        using var cancel = new CancellationTokenSource();
        cancel.Cancel();
        var rethrown = false;
        try { await AiMcpTools.PagesOrNothingAsync(() => throw new OperationCanceledException(cancel.Token), log, "trace-4", cancel.Token); }
        catch (OperationCanceledException) { rethrown = true; }
        check(rethrown && log.Lines.Count == 1, "B1: a cancelled request stays cancelled, it is not swallowed");
    }

    /* -- Mit Datenbank ------------------------------------------------------------------------------ */

    private sealed class Scenario(string connectionString, Action<bool, string> check)
    {
        private readonly DateTimeOffset now = DateTimeOffset.UtcNow;
        private static readonly byte[] Blob = [1, 2, 3, 4, 5, 6, 7, 8];
        private readonly string stamp = Guid.NewGuid().ToString("N")[..8];

        private async Task<SqlConnection> OpenAsync()
        {
            var c = new SqlConnection(connectionString);
            await c.OpenAsync();
            return c;
        }

        private async Task ExecAsync(string sql, params (string Name, object Value)[] args)
        {
            await using var c = await OpenAsync();
            await using var cmd = new SqlCommand("SET QUOTED_IDENTIFIER ON; " + sql, c);
            foreach (var (name, value) in args) cmd.Parameters.AddWithValue(name, value);
            await cmd.ExecuteNonQueryAsync();
        }

        private async Task<int> CountAsync(string sql, params (string Name, object Value)[] args)
        {
            await using var c = await OpenAsync();
            await using var cmd = new SqlCommand(sql, c);
            foreach (var (name, value) in args) cmd.Parameters.AddWithValue(name, value);
            return (int)(await cmd.ExecuteScalarAsync())!;
        }

        private async Task<string?> TextAsync(string sql, Guid slug)
        {
            await using var c = await OpenAsync();
            await using var cmd = new SqlCommand(sql, c);
            cmd.Parameters.AddWithValue("@s", slug);
            return await cmd.ExecuteScalarAsync() as string;
        }

        private static byte[] Token32() => [.. Guid.NewGuid().ToByteArray(), .. Guid.NewGuid().ToByteArray()];

        /* -- Bausteine (wie AreaDeletionChecks) ------------------------------------------------------ */

        private async Task<Guid> RoleAsync(string kind)
        {
            var id = Guid.NewGuid();
            await ExecAsync("""
                INSERT INTO app.role (id, kind, wrap_public_key, sign_public_key, created_at, display_name_sealed, sign_private_sealed, wrap_private_sealed)
                VALUES (@id, @kind, @b, @b, @now, @b, @b, @b);
                """, ("@id", id), ("@kind", kind), ("@b", Blob), ("@now", now));
            return id;
        }

        /// <summary>Ein Konto mit Wurzel (kind account) und einer Person, die sie hält.</summary>
        private async Task<(Guid Account, Guid Root, Guid Person)> AccountAsync(string login)
        {
            var root = await RoleAsync("account");
            var person = await RoleAsync("person");
            var account = Guid.NewGuid();
            await ExecAsync("""
                INSERT INTO app.account (id, login_id, password_salt, login_salt, login_verifier, master_key_sealed, created_at, person_role_id)
                VALUES (@id, @login, @b, @b, @b, @b, @now, @root);
                """, ("@id", account), ("@login", login), ("@b", Blob), ("@now", now), ("@root", root));
            await HoldsAsync(root, person);
            return (account, root, person);
        }

        private async Task HoldsAsync(Guid from, Guid to)
        {
            await ExecAsync("""
                INSERT INTO app.role_edge (id, from_role_id, to_role_id, signer_role_id, signature, created_at, edge_kind)
                VALUES (NEWID(), @from, @to, @from, @b, @now, N'holds');
                INSERT INTO app.key_grant (id, role_id, key_kind, key_ref, sealed_blob, granted_by_role_id, created_at)
                VALUES (NEWID(), @from, N'role', @to, @b, @from, @now);
                """, ("@from", from), ("@to", to), ("@b", Blob), ("@now", now));
        }

        private async Task<Guid> AreaAsync(string name, Guid? parent = null)
        {
            var id = Guid.NewGuid();
            await ExecAsync("""
                INSERT INTO app.area (id, name, current_epoch, created_at, parent_area_id) VALUES (@id, @name, 1, @now, @parent);
                INSERT INTO app.area_epoch (area_id, epoch, reason, created_at) VALUES (@id, 1, N'initial', @now);
                """, ("@id", id), ("@name", name), ("@now", now), ("@parent", (object?)parent ?? DBNull.Value));
            return id;
        }

        /// <summary>Ein Zertifikat und der Epochenschlüssel — wie <c>joinArea</c> im Browser es hinterlässt.</summary>
        private async Task MemberAsync(Guid role, Guid area, string capability, Guid by)
        {
            await ExecAsync("""
                INSERT INTO app.certificate (id, subject_role_id, scope_kind, scope_id, capability, issued_by_role_id, signature, issued_at, expires_at)
                VALUES (NEWID(), @role, N'area', @area, @cap, @by, @b, @now, DATEADD(day, 700, @now));
                INSERT INTO app.key_grant (id, role_id, key_kind, key_ref, key_epoch, sealed_blob, granted_by_role_id, created_at)
                VALUES (NEWID(), @role, N'epoch', @area, 1, @b, @by, @now);
                """, ("@role", role), ("@area", area), ("@cap", capability), ("@by", by), ("@b", Blob), ("@now", now));
        }

        /// <summary>Ein Platz (Mensch mit Link) im Bereich — das Amt öffnet ihn über den Bereich.</summary>
        private async Task<Guid> SeatAsync(Guid area)
        {
            var id = Guid.NewGuid();
            await ExecAsync("""
                INSERT INTO app.access (id, area_id, token_sha256, seat_key_sealed, epoch, created_at, seat_key_for_area)
                VALUES (@id, @area, @tok, @b, 1, @now, @b);
                """, ("@id", id), ("@area", area), ("@tok", Token32()), ("@b", Blob), ("@now", now));
            return id;
        }

        /// <summary>Eine Einsendung — über einen Platz, sonst von der Kanzlei eingetragen.</summary>
        private async Task<Guid> EntryAsync(Guid module, Guid? seat = null)
        {
            var id = Guid.NewGuid();
            await ExecAsync("""
                INSERT INTO app.registration (id, part_id, submitted_at, access_id, by_office) VALUES (@id, @m, @now, @seat, @office);
                """, ("@id", id), ("@m", module), ("@now", now), ("@seat", (object?)seat ?? DBNull.Value), ("@office", seat is null));
            return id;
        }

        /// <summary>Der Kleinbereich einer Einsendung, mit dem, was ein Leiter-Browser und der Alltag hineinlegen.</summary>
        private async Task<Guid> MiniAreaAsync(Guid virtualArea, Guid registration, Guid? seat, Guid leader, Guid ruleRole)
        {
            var id = await AreaAsync($"zz-entries-mini-{stamp}", virtualArea);
            await ExecAsync("""
                INSERT INTO app.area_instance (area_id, virtual_area_id, registration_id, created_by_role_id, created_at)
                VALUES (@id, @v, @r, @by, @now);
                INSERT INTO app.chat (id, area_id, kind, created_at, posting_policy, created_by_role_id) VALUES (@chat, @id, N'area', @now, N'members', @by);
                INSERT INTO app.chat_message (id, chat_id, epoch, body_sha256, signature, signed_at, created_at, author_role_id, body_sealed)
                VALUES (NEWID(), @chat, 1, @b, @b, @now, @now, @by, @b);
                INSERT INTO app.calendar (id, area_id, title, created_at) VALUES (@cal, @id, N'Kalendarz', @now);
                INSERT INTO app.calendar_item (id, calendar_id, owner_role_id, starts_at, ends_at, created_at, updated_at, visibility_area_id)
                VALUES (NEWID(), @cal, @by, @now, DATEADD(hour, 1, @now), @now, @now, @id);
                """, ("@id", id), ("@v", virtualArea), ("@r", registration), ("@by", leader), ("@now", now), ("@b", Blob),
                ("@chat", Guid.NewGuid()), ("@cal", Guid.NewGuid()));
            await MemberAsync(ruleRole, id, "write", leader);
            await MemberAsync(leader, id, "admin", leader);
            if (seat is Guid s)
            {
                await ExecAsync("INSERT INTO app.access_grant (access_id, area_id, epoch, sealed_blob, created_at) VALUES (@s, @a, 1, @b, @now);",
                    ("@s", s), ("@a", id), ("@b", Blob), ("@now", now));
            }
            return id;
        }

        /// <summary>Was in einem Bereich liegt — gezählt über alle Tabellen, die das Löschen anfasst.</summary>
        private async Task<int> RowsOfAreaAsync(Guid area) => await CountAsync("""
            SELECT (SELECT COUNT(*) FROM app.area WHERE id = @a)
                 + (SELECT COUNT(*) FROM app.area_instance WHERE area_id = @a)
                 + (SELECT COUNT(*) FROM app.certificate WHERE scope_kind = N'area' AND scope_id = @a)
                 + (SELECT COUNT(*) FROM app.key_grant WHERE key_kind = N'epoch' AND key_ref = @a)
                 + (SELECT COUNT(*) FROM app.area_epoch WHERE area_id = @a)
                 + (SELECT COUNT(*) FROM app.chat WHERE area_id = @a)
                 + (SELECT COUNT(*) FROM app.chat_message WHERE chat_id IN (SELECT id FROM app.chat WHERE area_id = @a))
                 + (SELECT COUNT(*) FROM app.calendar WHERE area_id = @a)
                 + (SELECT COUNT(*) FROM app.calendar_item WHERE visibility_area_id = @a)
                 + (SELECT COUNT(*) FROM app.access_grant WHERE area_id = @a);
            """, ("@a", area));

        private static async Task<Form.TendRefusal?> RefusalAsync(SqlConnection db, Guid account, Guid registration, bool takesAway) =>
            await Form.TendRefusalAsync(db, account, registration, takesAway, default);

        /* -- Der Ablauf ------------------------------------------------------------------------------ */

        public async Task RunAsync()
        {
            /* Die Leiterin L (admin am Bereich des Formulars), der Helfer H (write), ein Fremder O. */
            var l = await AccountAsync($"zz-entries-l-{stamp}");
            var h = await AccountAsync($"zz-entries-h-{stamp}");
            var o = await AccountAsync($"zz-entries-o-{stamp}");

            var f = await AreaAsync($"zz-entries-form-{stamp}");
            await MemberAsync(l.Person, f, "admin", l.Person);
            await MemberAsync(h.Person, f, "write", l.Person);

            /* Das Formular: es gibt die Gruppe G (0091/0120) und hat einen virtuellen Bereich V. */
            var form = Guid.NewGuid();
            var g = await RoleAsync("group");
            await HoldsAsync(l.Person, g);
            await ExecAsync("""
                INSERT INTO app.module (id, kind, created_at, area_id) VALUES (@m, N'form', @now, @f);
                INSERT INTO app.module_role (module_id, role_id, position, created_at) VALUES (@m, @g, 0, @now);
                """, ("@m", form), ("@now", now), ("@f", f), ("@g", g));
            var v = await AreaAsync($"zz-entries-virtual-{stamp}", f);
            await MemberAsync(l.Person, v, "admin", l.Person);
            await ExecAsync("""
                INSERT INTO app.virtual_area (area_id, module_id, submitter_level, position, created_by_role_id, created_at)
                VALUES (@v, @m, N'write', 0, @l, @now);
                """, ("@v", v), ("@m", form), ("@l", l.Person), ("@now", now));

            /* R1: über einen Platz, der dadurch G hält. R2: mit Kleinbereich M2 (und einer Ergänzung). R3: nichts davon. */
            var s1 = await SeatAsync(f);
            var r1 = await EntryAsync(form, s1);
            await ExecAsync("INSERT INTO app.access_role (access_id, role_id, module_id, granted_at) VALUES (@s, @g, @m, @now);",
                ("@s", s1), ("@g", g), ("@m", form), ("@now", now));

            var s2 = await SeatAsync(f);
            var r2 = await EntryAsync(form, s2);
            var r2Extension = Guid.NewGuid();
            await ExecAsync("INSERT INTO app.registration (id, part_id, submitted_at, base_id) VALUES (@id, @m, @now, @base);",
                ("@id", r2Extension), ("@m", form), ("@now", now), ("@base", r2));
            var m2 = await MiniAreaAsync(v, r2, s2, l.Person, g);

            var r3 = await EntryAsync(form);

            /* Der Nachbar: R4 mit Kleinbereich M4 unter demselben virtuellen Bereich. */
            var s4 = await SeatAsync(f);
            var r4 = await EntryAsync(form, s4);
            var m4 = await MiniAreaAsync(v, r4, s4, l.Person, g);

            /* -- A4: wer fortnehmen darf ----------------------------------------------------------- */

            await using (var db = await OpenAsync())
            {
                check(await Form.GivesAccessAsync(db, r1, default) && await Form.GivesAccessAsync(db, r2, default) && !await Form.GivesAccessAsync(db, r3, default),
                    "A4: an entry gives access when its seat got a role through the form, or when it has a mini area — a plain entry does not");
                var giving = await Form.GivingAccessAsync(db, "SELECT id FROM app.registration WHERE part_id = @part AND base_id IS NULL",
                    cmd => cmd.Parameters.AddWithValue("@part", form), default);
                check(giving.SetEquals([r1, r2, r4]), "A4: the office list marks exactly the entries that give access (givesAccess)");

                check(await RefusalAsync(db, h.Account, r3, takesAway: true) is null, "A4: a helper with write may still hide or delete a plain entry");
                var role = await RefusalAsync(db, h.Account, r1, takesAway: true);
                var mini = await RefusalAsync(db, h.Account, r2, takesAway: true);
                check(role is { Status: 403, Code: "entryGivesAccess" } && mini is { Status: 403, Code: "entryGivesAccess" } && role.Message == Form.GivesAccessWords,
                    "A4: a helper with write may not hide or delete an entry that gave a role or has a mini area (403, Polish message)");
                check(await RefusalAsync(db, h.Account, r1, takesAway: false) is null && await RefusalAsync(db, h.Account, r2, takesAway: false) is null,
                    "A4: what takes nothing away (bring back a hidden entry, correct it) stays with write");
                check(await RefusalAsync(db, l.Account, r1, takesAway: true) is null && await RefusalAsync(db, l.Account, r2, takesAway: true) is null,
                    "A4: the admin of the form's area may hide and delete entries that give access");
                check(await RefusalAsync(db, o.Account, r3, takesAway: true) is { Status: 403, Code: "noWrite" }, "A4: someone without write may do nothing, as before");
                check(await RefusalAsync(db, h.Account, Guid.NewGuid(), takesAway: true) is { Status: 404, Code: "notFound" }, "A4: an unknown entry is 404, as before");
            }

            /* Ein Formular ohne Bereich (an einer Seite): admin an einem Bereich der Antworten zählt. */
            var loose = Guid.NewGuid();
            var answers = await AreaAsync($"zz-entries-answers-{stamp}");
            await MemberAsync(l.Person, answers, "admin", l.Person);
            await MemberAsync(h.Person, answers, "write", l.Person);
            await ExecAsync("""
                INSERT INTO app.module (id, kind, created_at) VALUES (@m, N'form', @now);
                INSERT INTO app.slug_field (id, part_id, kind, position, label_sealed, epoch, created_at, area_id) VALUES (NEWID(), @m, N'text', 0, @b, 1, @now, @a);
                """, ("@m", loose), ("@now", now), ("@b", Blob), ("@a", answers));
            var s5 = await SeatAsync(f);
            var r5 = await EntryAsync(loose, s5);
            await ExecAsync("INSERT INTO app.access_role (access_id, role_id, module_id, granted_at) VALUES (@s, @g, @m, @now);",
                ("@s", s5), ("@g", g), ("@m", loose), ("@now", now));
            await using (var db = await OpenAsync())
            {
                check(await RefusalAsync(db, h.Account, r5, takesAway: true) is { Code: "entryGivesAccess" } && await RefusalAsync(db, l.Account, r5, takesAway: true) is null,
                    "A4: a form without an area — the admin of one of its answer areas leads it, a writer there does not");
            }

            /* -- B2: Löschen ------------------------------------------------------------------------- */

            var formCerts = await CountAsync("SELECT COUNT(*) FROM app.certificate WHERE scope_id IN (@f, @v);", ("@f", f), ("@v", v));
            var neighbour = await RowsOfAreaAsync(m4);
            var removedArea = await RowsOfAreaAsync(m2);
            check(removedArea >= 10 && neighbour == removedArea, "B2: the two mini areas are built alike (area, instance, certificates, keys, chat, calendar, seat key)");

            await using (var db = await OpenAsync())
            {
                var outcome = await Form.RemoveEntryAsync(db, r3, DateTimeOffset.UtcNow, new AreaPurge.Leftovers(), default);
                check(outcome is { Blocked: null, Areas: 0 } && await CountAsync("SELECT COUNT(*) FROM app.registration WHERE id = @r;", ("@r", r3)) == 0,
                    "B2: a plain entry is deleted as before");
            }

            await using (var db = await OpenAsync())
            {
                var outcome = await Form.RemoveEntryAsync(db, r2, DateTimeOffset.UtcNow, new AreaPurge.Leftovers(), default);
                check(outcome is { Blocked: null, Areas: 1 }, "B2: the entry with a mini area is deleted (it failed on a foreign key before), one area with it");
            }
            check(await CountAsync("SELECT COUNT(*) FROM app.registration WHERE id IN (@r, @e);", ("@r", r2), ("@e", r2Extension)) == 0,
                "B2: the entry and its extension are gone");
            check(await RowsOfAreaAsync(m2) == 0, "B2: the mini area and all its rows are gone (instance, certificates, keys, epochs, chat and message, calendar and item, seat key)");
            check(await RowsOfAreaAsync(m4) == neighbour, "B2: the neighbouring mini area is untouched, row for row");
            check(await CountAsync("SELECT COUNT(*) FROM app.certificate WHERE scope_id IN (@f, @v);", ("@f", f), ("@v", v)) == formCerts
                && await CountAsync("SELECT COUNT(*) FROM app.virtual_area WHERE area_id = @v AND module_id = @m;", ("@v", v), ("@m", form)) == 1
                && await CountAsync("SELECT COUNT(*) FROM app.area WHERE (id = @f AND parent_area_id IS NULL) OR (id = @v AND parent_area_id = @f);", ("@f", f), ("@v", v)) == 2,
                "B2: the form's area and its virtual area stay as they were");
            check(await CountAsync("SELECT COUNT(*) FROM app.access WHERE id = @s AND revoked_at IS NULL;", ("@s", s2)) == 1
                && await CountAsync("SELECT COUNT(*) FROM app.access_role WHERE access_id = @s AND role_id = @g;", ("@s", s1), ("@g", g)) == 1
                && await CountAsync("SELECT COUNT(*) FROM app.registration WHERE id IN (@r1, @r4);", ("@r1", r1), ("@r4", r4)) == 2,
                "B2: the person's seat stays (it is their way in, not their entry); other entries and their roles stay");

            /* Ein Kleinbereich mit einem Unterbereich: es träfe einen anderen Bereich — nichts geschieht. */
            var s6 = await SeatAsync(f);
            var r6 = await EntryAsync(form, s6);
            var m6 = await MiniAreaAsync(v, r6, s6, l.Person, g);
            var child = await AreaAsync($"zz-entries-child-{stamp}", m6);
            var before = await RowsOfAreaAsync(m6);
            await using (var db = await OpenAsync())
            {
                var outcome = await Form.RemoveEntryAsync(db, r6, DateTimeOffset.UtcNow, new AreaPurge.Leftovers(), default);
                check(outcome.Blocked is { Count: 1 } && System.Text.Json.JsonSerializer.Serialize(outcome.Blocked).Contains("\"children\""),
                    "B2: a mini area with a child area of its own blocks the deletion (the child would be cut loose) and says why");
            }
            check(await CountAsync("SELECT COUNT(*) FROM app.registration WHERE id = @r;", ("@r", r6)) == 1
                && await RowsOfAreaAsync(m6) == before
                && await CountAsync("SELECT COUNT(*) FROM app.area WHERE id = @c AND parent_area_id = @m;", ("@c", child), ("@m", m6)) == 1,
                "B2: when blocked, nothing changed — the entry, its mini area and the child are all still there");

            /* -- B1: die Seiten ---------------------------------------------------------------------- */

            var other = await AreaAsync($"zz-entries-other-{stamp}");
            var bound = Guid.NewGuid();
            var open = Guid.NewGuid();
            await ExecAsync("""
                INSERT INTO app.slug (id, path, created_at, claimed_by_role_id, claimed_at) VALUES (@p, @pp, @now, @l, @now), (@q, @qp, @now, @l, @now);
                INSERT INTO app.slug_area (slug_id, area_id) VALUES (@p, @f), (@p, @o);
                INSERT INTO app.slug_page (slug_id, title, updated_at) VALUES (@p, N'Strona', @now), (@q, N'Otwarta', @now);
                """, ("@p", bound), ("@pp", $"zz-entries-{stamp}/dostep"), ("@q", open), ("@qp", $"zz-entries-{stamp}/otwarta"),
                ("@now", now), ("@l", l.Person), ("@f", f), ("@o", other));

            const string Old = "SELECT STRING_AGG(CONVERT(nvarchar(36), w.area_id), ',') FROM app.slug_area w WHERE w.slug_id = @s;";
            var fresh = $"SELECT {AiMcpTools.BoundAreasSql} FROM app.slug s WHERE s.id = @s;";
            static string Sorted(string text) => string.Join(",", text.Split(',').Order(StringComparer.Ordinal));
            var oldText = await TextAsync(Old, bound);
            var newText = await TextAsync(fresh, bound);
            check(oldText is not null && newText is not null && newText.Length == oldText.Length && Sorted(newText) == Sorted(oldText) && newText.Split(',').Length == 2,
                $"B1: FOR XML PATH gives the same list of bound areas as STRING_AGG did (old {oldText}, new {newText})");
            check(await TextAsync(Old, open) is null && await TextAsync(fresh, open) is null, "B1: a page without a binding gives NULL in both");

            await using (var db = await OpenAsync())
            {
                var rows = await AiMcpTools.PagesOfAsync(db, [new AiMcpTools.PageArea(f, "F")], default);
                var row = rows.SingleOrDefault(r => r.Id == bound);
                check(row is { Access: "area" } && row.Bound.Count == 2 && row.Bound.Contains(f) && row.Bound.Contains(other) && rows.All(r => r.Id != open),
                    "B1: the whole page query of list_pages/get_page/search runs and reads the bound areas (a public page without a responsible area is not listed)");
            }
        }
    }
}
