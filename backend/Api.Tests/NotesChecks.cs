using System.Reflection;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Api;
using Kernel;
using Microsoft.Data.SqlClient;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;

/// <summary>
/// 0151 — MY OWN NOTES, AND FORGETTING (Library &amp; Scriptorium, package 5).
///
/// <para>
/// <b>Without a database:</b> when a collection <c>notes</c> may be made, the one neutral kind, what a „forget" may name,
/// that notes never move.
/// </para>
///
/// <para>
/// <b>With a database</b> (<see cref="Phase0Db"/>, never production): the real endpoints by reflection. No collection
/// <c>notes</c> can be made yet (own keys say no) nor outside a personal area; one made by hand (as if own keys said yes) is
/// unique per area, shows only to its owner, refuses another account, a link or seat or the public, an AI access by name and
/// one that follows the area, moving, publishing, <c>/library/where</c>, Cogita and another kind word. „Forget" leaves no
/// row and no file with the entry — only the mark with its day, which the next sync passes on without a kind. Rows are
/// prefixed <c>zz-notes</c>; files go to a folder of their own that disappears.
/// </para>
/// </summary>
internal static class NotesChecks
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);

    public static async Task RunAsync(Action<bool, string> given)
    {
        var count = 0;
        void check(bool ok, string what) { given(ok, what); count++; }

        Pure(check);

        var connection = Phase0Db.Connection("NotesChecks");
        if (connection is null) { Console.WriteLine($"NotesChecks: {count} checks passed (no database)."); return; }

        var before = Environment.GetEnvironmentVariable("API_CONNECTION");
        Environment.SetEnvironmentVariable("API_CONNECTION", connection);
        var folder = Path.Combine(Path.GetTempPath(), $"zz-notes-{Guid.NewGuid():N}");
        try
        {
            await new Scenario(connection, folder, check).RunAsync();
        }
        finally
        {
            Environment.SetEnvironmentVariable("API_CONNECTION", before);
            try { Directory.Delete(folder, true); } catch (IOException) { } catch (UnauthorizedAccessException) { }
        }
        Console.WriteLine($"NotesChecks: {count} checks passed (with database).");
    }

    private static void Pure(Action<bool, string> check)
    {
        check(Library.LibraryKind("notes") == "notes", "notes: a kind of collection the service knows");
        check(Library.NotesCreateRefusal(true, true, true, false) is null, "notes: made only in a personal area, by its owner, with own keys, the first one");
        check(Library.NotesCreateRefusal(false, true, true, false) is not null && Library.NotesCreateRefusal(true, false, true, false) is not null
              && Library.NotesCreateRefusal(true, true, false, false) is not null && Library.NotesCreateRefusal(true, true, true, true) is not null,
            "notes: refused outside a personal area, for another account, without own keys, and a second one");
        check(Library.NoteKindFits("notes", "note") && !Library.NoteKindFits("notes", "text") && Library.NoteKindFits("writing", "text"),
            "notes: every entry carries the one neutral kind; other collections keep their kinds");
        check(!Library.MayMove("notes", "notes", true) && !Library.MayMove("notes", "books", false) && !Library.MayMove("books", "notes", false),
            "notes: never moved in or out");
        var ok = Library.ReadForget(new Library.ForgetRequest([Guid.NewGuid().ToString()], [], null));
        var none = Library.ReadForget(new Library.ForgetRequest([], null, null));
        var many = Library.ReadForget(new Library.ForgetRequest(Enumerable.Range(0, Library.MaxForget + 1).Select(_ => Guid.NewGuid().ToString()).ToList(), null, null));
        var odd = Library.ReadForget(new Library.ForgetRequest(["x"], null, null));
        check(ok.Entries is { Count: 1 } && none.Entries is null && many.Entries is null && odd.Entries is null,
            "forget: from 1 to MaxForget readable ids");
    }

    private sealed record Key(Guid Id, RSA Rsa);
    private sealed record Actor(string Name, Guid Account, Key Root, Key Person, string Secret);
    private sealed record Reply(int Status, string Body);

    private sealed class Scenario(string connectionString, string folder, Action<bool, string> check)
    {
        private static readonly IServiceProvider Services = new ServiceCollection().AddLogging().BuildServiceProvider();
        private static readonly byte[] Blob = [1, 2, 3, 4, 5, 6, 7, 8];

        private readonly Db db = new(new ConfigurationBuilder().Build());
        private readonly IConfiguration config = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?> { ["Cogita:FileDirectory"] = folder }).Build();
        private readonly DateTimeOffset now = DateTimeOffset.UtcNow;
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

        private async Task<Key> RoleAsync(string kind)
        {
            var key = new Key(Guid.NewGuid(), RSA.Create(2048));
            await ExecAsync("""
                INSERT INTO app.role (id, kind, wrap_public_key, sign_public_key, created_at, display_name_sealed, sign_private_sealed, wrap_private_sealed)
                VALUES (@id, @kind, @b, @spki, @now, @b, @b, @b);
                """, ("@id", key.Id), ("@kind", kind), ("@b", Blob), ("@spki", key.Rsa.ExportSubjectPublicKeyInfo()), ("@now", now));
            return key;
        }

        private async Task HoldsAsync(Guid from, Guid to) =>
            await ExecAsync("""
                INSERT INTO app.role_edge (id, from_role_id, to_role_id, signer_role_id, signature, created_at, edge_kind)
                VALUES (NEWID(), @from, @to, @from, @b, @now, N'holds');
                INSERT INTO app.key_grant (id, role_id, key_kind, key_ref, sealed_blob, granted_by_role_id, created_at)
                VALUES (NEWID(), @from, N'role', @to, @b, @from, @now);
                """, ("@from", from), ("@to", to), ("@b", Blob), ("@now", now));

        private async Task<Actor> AccountAsync(string name)
        {
            var root = await RoleAsync("account");
            var person = await RoleAsync("person");
            var account = Guid.NewGuid();
            var secret = Token.NewSecret();
            await ExecAsync("""
                INSERT INTO app.account (id, login_id, password_salt, login_salt, login_verifier, master_key_sealed, created_at, person_role_id)
                VALUES (@id, @login, @b, @b, @b, @b, @now, @root);
                INSERT INTO app.session (id, account_id, token_sha256, created_at, expires_at)
                VALUES (NEWID(), @id, @hash, @now, DATEADD(hour, 2, @now));
                """, ("@id", account), ("@login", $"zz-notes-{name}-{stamp}"), ("@b", Blob), ("@now", now), ("@root", root.Id),
                ("@hash", Token.HashSecret(secret)));
            await HoldsAsync(root.Id, person.Id);
            return new Actor(name, account, root, person, secret);
        }

        private async Task<Guid> AreaAsync(string name, Guid? personal = null)
        {
            var id = Guid.NewGuid();
            await ExecAsync("""
                INSERT INTO app.area (id, name, current_epoch, created_at, personal_role_id) VALUES (@id, @name, 1, @now, @personal);
                INSERT INTO app.area_epoch (area_id, epoch, reason, created_at) VALUES (@id, 1, N'initial', @now);
                """, ("@id", id), ("@name", $"zz-notes {name} {stamp}"), ("@now", now), ("@personal", (object?)personal ?? DBNull.Value));
            return id;
        }

        private async Task MemberAsync(Guid role, Guid area, string capability) =>
            await ExecAsync("""
                INSERT INTO app.certificate (id, subject_role_id, scope_kind, scope_id, capability, issued_by_role_id, signature, issued_at, expires_at)
                VALUES (NEWID(), @role, N'area', @area, @cap, @role, @b, @now, DATEADD(day, 700, @now));
                INSERT INTO app.key_grant (id, role_id, key_kind, key_ref, key_epoch, sealed_blob, granted_by_role_id, created_at)
                VALUES (NEWID(), @role, N'epoch', @area, 1, @b, @role, @now);
                """, ("@role", role), ("@area", area), ("@cap", capability), ("@b", Blob), ("@now", now));

        private async Task<Guid> LibraryRowAsync(Guid area, string kind)
        {
            var id = Guid.NewGuid();
            await ExecAsync("""
                INSERT INTO app.library (id, area_id, epoch, name_sealed, created_at, updated_at, kind) VALUES (@id, @area, 1, @b, @now, @now, @kind);
                """, ("@id", id), ("@area", area), ("@b", Blob), ("@now", now), ("@kind", kind));
            return id;
        }

        private async Task<Reply> CallAsync(Type type, string method, Actor? who, bool withConfig, params object?[] rest)
        {
            var ctx = new Microsoft.AspNetCore.Http.DefaultHttpContext { RequestServices = Services };
            if (who is not null) ctx.Request.Headers.Cookie = $"{Auth.Cookie}={who.Secret}";
            ctx.Request.Body = new MemoryStream();
            var response = new MemoryStream();
            ctx.Response.Body = response;
            var m = type.GetMethod(method, BindingFlags.NonPublic | BindingFlags.Static) ?? throw new MissingMethodException(type.Name, method);
            object?[] args = withConfig ? [ctx, db, config, .. rest] : [ctx, db, .. rest];
            await (Task)m.Invoke(null, args)!;
            return new Reply(ctx.Response.StatusCode, Encoding.UTF8.GetString(response.ToArray()));
        }

        private static string Sealed() => Base64Url.Encode(RandomNumberGenerator.GetBytes(96));

        private Task<Reply> SaveAsync(Actor who, Guid library, Guid entry, string kind, int version) =>
            CallAsync(typeof(Library), "SaveAsync", who, false, library, entry, new Library.EntryRequest(kind, 1, Sealed(), version));

        private Task<Reply> EntriesAsync(Actor who, Guid library, string? since = null) =>
            CallAsync(typeof(Library), "EntriesAsync", who, false, library, since, null, null, null, null, null);

        private async Task<T> PrivateAsync<T>(Type type, string method, params object?[] args)
        {
            var m = type.GetMethod(method, BindingFlags.NonPublic | BindingFlags.Static) ?? throw new MissingMethodException(type.Name, method);
            var task = (Task)m.Invoke(null, args)!;
            await task;
            return (T)task.GetType().GetProperty("Result")!.GetValue(task)!;
        }

        public async Task RunAsync()
        {
            if (await CountAsync("SELECT CASE WHEN OBJECT_ID(N'app.library_forgotten', N'U') IS NULL THEN 0 ELSE 1 END;") == 0)
            {
                check(false, "0151: app.library_forgotten exists on the test database");
                return;
            }

            var a = await AccountAsync("a");
            var b = await AccountAsync("b");
            var mine = await AreaAsync("mine", a.Person.Id);
            var group = await AreaAsync("group");
            await MemberAsync(a.Person.Id, mine, "write");
            await MemberAsync(a.Person.Id, group, "write");

            /* 1. No collection notes can be made yet: own keys say no; and never outside a personal area. */
            var made = await CallAsync(typeof(Library), "CreateAsync", a, false,
                new Library.LibraryRequest(Guid.NewGuid().ToString(), mine.ToString(), 1, Base64Url.Encode(Blob), "notes"));
            var outside = await CallAsync(typeof(Library), "CreateAsync", a, false,
                new Library.LibraryRequest(Guid.NewGuid().ToString(), group.ToString(), 1, Base64Url.Encode(Blob), "notes"));
            check(made.Status == 403 && outside.Status == 403
                  && await CountAsync("SELECT COUNT(*) FROM app.library WHERE area_id IN (@m, @g) AND kind = N'notes';", ("@m", mine), ("@g", group)) == 0,
                "create: refused while own keys say no, and outside a personal area");
            var otherMakes = await CallAsync(typeof(Library), "CreateAsync", b, false,
                new Library.LibraryRequest(Guid.NewGuid().ToString(), mine.ToString(), 1, Base64Url.Encode(Blob), "notes"));
            check(otherMakes.Status == 403, "create: another account never makes notes in my personal area");

            /* As if own keys said yes: one made by hand. A second one in the same area is refused by the database. */
            var notes = await LibraryRowAsync(mine, "notes");
            var second = false;
            try { await LibraryRowAsync(mine, "notes"); } catch (SqlException e) when (e.Number is 2601 or 2627) { second = true; }
            check(second, "create: one collection notes per area, also against two requests at once (unique index)");

            /* 2. Only the owner sees it and writes in it, only with the neutral kind. */
            var e1 = Guid.NewGuid();
            var saved = await SaveAsync(a, notes, e1, "note", 0);
            var wrongKind = await SaveAsync(a, notes, Guid.NewGuid(), "text", 0);
            check(saved.Status == 200 && wrongKind.Status == 400, "owner: saves with the neutral kind; any other kind word is refused");
            var list = await CallAsync(typeof(Library), "ListAsync", a, false);
            check(list.Status == 200 && list.Body.Contains(Ids.ToText(notes), StringComparison.OrdinalIgnoreCase), "owner: the list names the collection");

            /* Another account, even one that somehow holds write on the area: nothing. */
            await MemberAsync(b.Person.Id, mine, "write");
            var bRead = await EntriesAsync(b, notes);
            var bSave = await SaveAsync(b, notes, Guid.NewGuid(), "note", 0);
            var bList = await CallAsync(typeof(Library), "ListAsync", b, false);
            check(bRead.Status == 404 && bSave.Status == 404 && !bList.Body.Contains(Ids.ToText(notes), StringComparison.OrdinalIgnoreCase),
                "another account: not listed, not read, not written (404)");

            /* A link, a seat, the public, a page session: the library does not exist for them. */
            await using (var c = await OpenAsync())
            {
                var forNobody = await PrivateAsync<(Guid, int)?>(typeof(Library), "LibraryAsync", c, notes, CancellationToken.None, null);
                var forOwner = await PrivateAsync<(Guid, int)?>(typeof(Library), "LibraryAsync", c, notes, CancellationToken.None, (Guid?)a.Account);
                check(forNobody is null && forOwner is not null, "links, seats, the public: the library is found only for its owner's account");
                check(!await Library.ReadableAsync(c, null, notes, mine, CancellationToken.None), "a page session never reads it");
                var cogita = await PrivateAsync<Guid?>(typeof(Cogita), "LibraryAreaAsync", c, notes, CancellationToken.None);
                check(cogita is null, "Cogita: never learned from, answered in or played");
            }
            await ExecAsync("UPDATE app.area SET public_level = N'read' WHERE id = @m;", ("@m", mine));
            var open = await CallAsync(typeof(Library), "OpenEntriesAsync", null, false, notes, null, null, null, null, null);
            check(open.Status == 404, "public: even in an open area nothing is read without an account");
            await ExecAsync("UPDATE app.area SET public_level = N'none' WHERE id = @m;", ("@m", mine));

            /* 3. AI: by name and following the area. */
            await using (var c = await OpenAsync())
            {
                var byName = await PrivateAsync<bool>(typeof(AiAccess), "OwnLibrariesAsync", c, null, mine, new List<Guid> { notes }, CancellationToken.None);
                check(!byName, "AI access by name: a collection notes is never one of the area's collections");
            }
            var access = Guid.NewGuid();
            await ExecAsync("""
                INSERT INTO app.ai_access (id, area_id, account_id, token_sha256, created_at, expires_at, uses, whole_area)
                VALUES (@id, @area, @account, @hash, @now, DATEADD(day, 30, @now), 0, 1);
                """, ("@id", access), ("@area", mine), ("@account", a.Account), ("@hash", RandomNumberGenerator.GetBytes(32)), ("@now", now));
            await using (var c = await OpenAsync())
            {
                var follow = typeof(AiAccess).GetMethod("FollowAreaAsync", BindingFlags.NonPublic | BindingFlags.Static)!;
                await (Task)follow.Invoke(null, [c, null, mine, CancellationToken.None])!;
            }
            check(await CountAsync("SELECT COUNT(*) FROM app.ai_access_part WHERE access_id = @a AND library_id = @l;", ("@a", access), ("@l", notes)) == 0,
                "AI access that follows the area: never takes the notes in");

            /* 4. Moving, publishing, /library/where. */
            var target = await LibraryRowAsync(group, "writing");
            var move = await CallAsync(typeof(Library), "MoveAsync", a, false, notes, e1, new Library.MoveRequest(target.ToString(), "text", 1, Sealed(), 1));
            check(move.Status == 400 && await CountAsync("SELECT COUNT(*) FROM app.library_entry WHERE id = @e AND library_id = @l;", ("@e", e1), ("@l", notes)) == 1,
                "moving out: refused, the entry stays");
            var foreign = Guid.NewGuid();
            await ExecAsync("""
                INSERT INTO app.library_entry (id, library_id, kind, epoch, sealed, version, created_at, updated_at) VALUES (@e, @l, N'text', 1, @b, 1, @now, @now);
                """, ("@e", foreign), ("@l", target), ("@b", Blob), ("@now", now));
            var moveIn = await CallAsync(typeof(Library), "MoveAsync", a, false, target, foreign, new Library.MoveRequest(notes.ToString(), "note", 1, Sealed(), 1));
            check(moveIn.Status == 400, "moving in: refused");
            var publish = await CallAsync(typeof(Library), "PublishAsync", a, false, notes, new Library.PublishRequest(null, [e1.ToString()]));
            check(publish.Status == 400, "publishing (and withdrawing): refused");
            var where = await CallAsync(typeof(Library), "WhereAsync", a, false, e1.ToString());
            check(!where.Body.Contains(Ids.ToText(e1), StringComparison.OrdinalIgnoreCase), "/library/where: never finds a note");

            /* 5. Forget: versions, files (also pieces), the import record's old versions, the trash entry. */
            check((await SaveAsync(a, notes, e1, "note", 1)).Status == 200, "forget, setup: a second version of the note");
            var trash = Guid.NewGuid();
            var log = Guid.NewGuid();
            check((await SaveAsync(a, notes, trash, "note", 0)).Status == 200 && (await SaveAsync(a, notes, log, "note", 0)).Status == 200
                  && (await SaveAsync(a, notes, log, "note", 1)).Status == 200, "forget, setup: a trash entry and an import record with an old version");
            var file = Guid.NewGuid();
            var dir = Path.Combine(folder, notes.ToString("N"));
            Directory.CreateDirectory(dir);
            var whole = Path.Combine(dir, file.ToString("N") + ".sealed");
            var piece = Path.Combine(dir, "media-" + file.ToString("N") + ".part-0");
            await File.WriteAllBytesAsync(whole, Blob);
            await File.WriteAllBytesAsync(piece, Blob);
            await ExecAsync("INSERT INTO app.library_file (id, library_id, epoch, size, created_at) VALUES (@f, @l, 1, 8, @now);", ("@f", file), ("@l", notes), ("@now", now));
            var otherNote = Guid.NewGuid();
            check((await SaveAsync(a, notes, otherNote, "note", 0)).Status == 200, "forget, setup: a note that stays");
            var before = DateTimeOffset.UtcNow.AddMinutes(-1).ToString("O");

            var stranger = await CallAsync(typeof(Library), "ForgetAsync", b, true, notes, new Library.ForgetRequest([e1.ToString()], null, null));
            check(stranger.Status == 404, "forget: another account cannot");
            var stale = await CallAsync(typeof(Library), "ForgetAsync", a, true, notes,
                new Library.ForgetRequest([e1.ToString(), trash.ToString()], [file.ToString()], [new Library.SaveManyEntry(log.ToString(), "note", 1, Sealed(), 1)]));
            check(stale.Status == 409 && await CountAsync("SELECT COUNT(*) FROM app.library_entry WHERE id = @e;", ("@e", e1)) == 1,
                "forget: a stale import record refuses the whole forget, nothing gone");
            var forgot = await CallAsync(typeof(Library), "ForgetAsync", a, true, notes,
                new Library.ForgetRequest([e1.ToString(), trash.ToString()], [file.ToString()], [new Library.SaveManyEntry(log.ToString(), "note", 1, Sealed(), 2)]));
            check(forgot.Status == 200 && forgot.Body.Contains("\"forgotten\":2", StringComparison.Ordinal), "forget: the note and its trash entry go");

            /* No table still has the entry: every uniqueidentifier column of every table, except the mark. */
            var left = new List<string>();
            await using (var c = await OpenAsync())
            {
                var columns = new List<(string Table, string Column)>();
                await using (var cmd = new SqlCommand("""
                    SELECT s.name + '.' + t.name, c.name FROM sys.columns c JOIN sys.tables t ON t.object_id = c.object_id
                    JOIN sys.schemas s ON s.schema_id = t.schema_id JOIN sys.types y ON y.user_type_id = c.user_type_id
                    WHERE y.name = 'uniqueidentifier' AND t.name <> 'library_forgotten';
                    """, c))
                await using (var r = await cmd.ExecuteReaderAsync())
                    while (await r.ReadAsync()) columns.Add((r.GetString(0), r.GetString(1)));
                foreach (var (table, column) in columns)
                {
                    await using var one = new SqlCommand($"SELECT COUNT(*) FROM {table} WHERE [{column}] IN (@e, @t);", c);
                    one.Parameters.AddWithValue("@e", e1);
                    one.Parameters.AddWithValue("@t", trash);
                    if ((int)(await one.ExecuteScalarAsync())! > 0) left.Add($"{table}.{column}");
                }
            }
            check(left.Count == 0, $"forget: no table has the entry any more{(left.Count == 0 ? "" : " — " + string.Join(", ", left))}");
            check(await CountAsync("SELECT COUNT(*) FROM app.library_entry_version WHERE entry_id = @l;", ("@l", log)) == 0
                  && await CountAsync("SELECT version FROM app.library_entry WHERE id = @l;", ("@l", log)) == 3,
                "forget: the import record is written again, its old versions (which named the note) are gone");
            check(await CountAsync("SELECT COUNT(*) FROM app.library_file WHERE id = @f;", ("@f", file)) == 0 && !File.Exists(whole) && !File.Exists(piece),
                "forget: the file row and the file on disk go, every piece too");
            check(await CountAsync("SELECT COUNT(*) FROM app.library_entry WHERE id = @o AND deleted_at IS NULL;", ("@o", otherNote)) == 1,
                "forget: another note stays");
            check(await CountAsync("""
                SELECT COUNT(*) FROM app.library_forgotten
                 WHERE library_id = @l AND entry_id IN (@e, @t) AND forgotten_on = CAST(SYSUTCDATETIME() AS date);
                """, ("@l", notes), ("@e", e1), ("@t", trash)) == 2, "forget: the mark keeps the id and the day, nothing else");
            var sync = await EntriesAsync(a, notes, before);
            check(sync.Status == 200 && sync.Body.Contains(Ids.ToText(e1), StringComparison.OrdinalIgnoreCase)
                  && sync.Body.Contains($"\"kind\":\"{Library.ForgottenRowKind}\"", StringComparison.Ordinal) && !sync.Body.Contains("\"kind\":\"note\",\"epoch\":1,\"sealed\":null", StringComparison.Ordinal),
                "sync: the other devices get the mark without a kind and drop their copy");

            /* 6. The account's deletion counts the notes. */
            await ExecAsync("DELETE FROM app.certificate WHERE subject_role_id = @b AND scope_id = @m; DELETE FROM app.key_grant WHERE role_id = @b AND key_ref = @m;", ("@b", b.Person.Id), ("@m", mine));
            var preview = await CallAsync(typeof(AccountDeletion), "PreviewAsync", a, false);
            check(preview.Status == 200 && preview.Body.Contains("\"notes\":2", StringComparison.Ordinal), $"account deletion: the preview counts my notes (2 left){(preview.Body.Contains("\"notes\":2", StringComparison.Ordinal) ? "" : " — " + preview.Status + " " + preview.Body[..Math.Min(400, preview.Body.Length)])}");

            /* Cleanup: the rows of this run. */
            await ExecAsync("""
                DELETE FROM app.ai_access_part WHERE access_id = @access;
                DELETE FROM app.ai_access WHERE id = @access;
                DELETE FROM app.library_entry_version WHERE entry_id IN (SELECT id FROM app.library_entry WHERE library_id IN (@n, @t));
                DELETE FROM app.library_entry WHERE library_id IN (@n, @t);
                DELETE FROM app.library WHERE id IN (@n, @t);
                """, ("@access", access), ("@n", notes), ("@t", target));
        }
    }
}
