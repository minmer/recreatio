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
/// 2026-12-27 (0162, documentation/LIBRARY.md „Voices of a recording") — A SINGER WHO WAS NOT ASKED IS NOT PUBLISHED. Without a database: what a
/// request must say. With one (PHASE0_DB, a LocalDB): the real endpoints by reflection — a changed request, a stranger, a foreign file; a reader
/// without an account is told exactly the declared files; „take all voices of a singer out" removes rows and files, and only hers.
/// </summary>
internal static class VoiceChecks
{
    public static async Task RunAsync(Action<bool, string> given)
    {
        var count = 0;
        void check(bool ok, string what) { given(ok, what); count++; }

        var singer = Base64Url.Encode(new byte[32]);
        var file = Guid.NewGuid().ToString();
        check(Library.ReadVoices(new(singer, true, [file, file])) is { Error: null, Files.Count: 1 }, "voices: a singer who agreed, each file once");
        check(Library.ReadVoices(new(singer, false, [file])).Error is not null && Library.ReadVoices(new(singer, null, [file])).Error is not null && Library.ReadVoices(null).Error is not null,
            "voices: without „yes\" nothing is declared");
        check(Library.ReadVoices(new("Anna", true, [file])).Error is not null && Library.ReadVoices(new(null, true, [file])).Error is not null, "voices: a singer is 32 bytes, never a name");
        check(Library.ReadVoices(new(singer, true, [])).Error is not null && Library.ReadVoices(new(singer, true, ["x"])).Error is not null
            && Library.ReadVoices(new(singer, true, Enumerable.Range(0, 201).Select(_ => Guid.NewGuid().ToString()).ToList())).Error is not null, "voices: from 1 to 200 readable files");
        check(Library.ReadVoices(new(null, true, [file], [file])) is { Error: null, Of.Count: 1 } && Library.ReadVoices(new(singer, true, [file], [file])).Error is not null
            && Library.ReadVoices(new(null, true, [file], [])).Error is not null && Library.ReadVoices(new(null, null, [file], [file])).Error is not null, "voices: a mix names the voices in it, or a singer — never both, never nobody");

        var connection = Phase0Db.Connection("VoiceChecks");
        if (connection is null) { Console.WriteLine($"VoiceChecks: {count} checks passed (no database)."); return; }
        var before = Environment.GetEnvironmentVariable("API_CONNECTION");
        Environment.SetEnvironmentVariable("API_CONNECTION", connection);
        var folder = Path.Combine(Path.GetTempPath(), $"zz-voices-{Guid.NewGuid():N}");
        try { await new Scenario(connection, folder, check).RunAsync(); }
        finally
        {
            Environment.SetEnvironmentVariable("API_CONNECTION", before);
            try { Directory.Delete(folder, true); } catch (IOException) { } catch (UnauthorizedAccessException) { }
        }
        Console.WriteLine($"VoiceChecks: {count} checks passed (with database).");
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
                """, ("@id", account), ("@login", $"zz-voices-{name}-{stamp}"), ("@b", Blob), ("@now", now), ("@root", root.Id),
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
                """, ("@id", id), ("@name", $"zz-voices {name} {stamp}"), ("@now", now), ("@personal", (object?)personal ?? DBNull.Value));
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

        private async Task<Guid> FileAsync(Guid library)
        {
            var id = Guid.NewGuid();
            Directory.CreateDirectory(Path.Combine(folder, library.ToString("N")));
            await File.WriteAllBytesAsync(Path.Combine(folder, library.ToString("N"), id.ToString("N") + ".sealed"), Blob);
            await ExecAsync("INSERT INTO app.library_file (id, library_id, epoch, size, created_at) VALUES (@f, @l, 1, 8, @now);", ("@f", id), ("@l", library), ("@now", now));
            return id;
        }

        public async Task RunAsync()
        {
            var a = await AccountAsync("a");
            var b = await AccountAsync("b");
            var area = await AreaAsync("public");
            var closed = await AreaAsync("closed");
            await MemberAsync(a.Person.Id, area, "write");
            await MemberAsync(b.Person.Id, area, "read");
            await MemberAsync(b.Person.Id, closed, "write");
            await ExecAsync("UPDATE app.area SET public_level = N'read' WHERE id = @a; UPDATE app.area_epoch SET key_public = @k WHERE area_id = @a;", ("@a", area), ("@k", new byte[32]));
            var library = await LibraryRowAsync(area, "books");
            var other = await LibraryRowAsync(closed, "books");
            await ExecAsync("UPDATE app.library SET area_rule_at = @now WHERE id IN (@l, @o);", ("@l", library), ("@o", other), ("@now", now));
            Guid anna1 = await FileAsync(library), anna2 = await FileAsync(library), piotr = await FileAsync(library), quiet = await FileAsync(library), far = await FileAsync(other);
            string Singer(byte n) => Base64Url.Encode(Enumerable.Repeat(n, 32).ToArray());
            Task<Reply> Declare(Actor? who, Guid at, string singer, bool? agreed, params Guid[] files) =>
                CallAsync(typeof(Library), "DeclareVoicesAsync", who, false, at, new Library.VoicesRequest(singer, agreed, [.. files.Select(f => f.ToString())]));
            Task<int> Rows() => CountAsync("SELECT COUNT(*) FROM app.library_voice WHERE library_id IN (@l, @o);", ("@l", library), ("@o", other));
            async Task<string> OpenAsVisitor() => (await CallAsync(typeof(Library), "OpenEntriesAsync", null, false, library, null, null, null, null, null)).Body;
            try
            {
                check((await Declare(a, library, Singer(1), false, quiet)).Status == 400 && (await Declare(a, library, Singer(1), null, quiet)).Status == 400 && await Rows() == 0,
                    "a changed request without the singer's „yes\": refused, nothing written");
                check((await Declare(null, library, Singer(1), true, anna1)).Status == 401 && (await Declare(b, library, Singer(1), true, anna1)).Status == 403 && await Rows() == 0,
                    "who only reads, and who is nobody, declares nothing");
                check((await Declare(a, library, Singer(1), true, anna1, far)).Status == 404 && await Rows() == 0, "a file of another collection: all or none");
                check((await Declare(a, library, Singer(1), true, anna1, anna2)).Status == 200 && (await Declare(a, library, Singer(2), true, piotr)).Status == 200 && await Rows() == 3, "two singers who agreed");
                check((await Declare(a, library, Singer(1), true, anna1, anna2)).Status == 200 && await Rows() == 3, "said twice, it stands once");
                var seen = await OpenAsVisitor();
                check(seen.Contains(Ids.ToText(anna1)) && seen.Contains(Ids.ToText(anna2)) && seen.Contains(Ids.ToText(piotr)) && !seen.Contains(Ids.ToText(quiet)),
                    "a reader without an account is told the declared voices, and no other");
                check(!seen.Contains(Singer(1)), "and never which of them are the same singer");
                var mix = await FileAsync(library);
                check((await Declare(a, library, Singer(1), true, mix)).Status == 200 && (await Declare(a, library, Singer(2), true, mix)).Status == 200 && await Rows() == 5, "a mix holds two singers: declared for each");

                /* A mix with finished voices of others in it: the service takes over who sings there. */
                Task<Reply> Mixed(Actor? who, Guid at, Guid mixed, params Guid[] of) =>
                    CallAsync(typeof(Library), "DeclareVoicesAsync", who, false, at, new Library.VoicesRequest(null, true, [mixed.ToString()], [.. of.Select(f => f.ToString())]));
                var over = await FileAsync(library);
                check((await Mixed(a, library, over, anna1, quiet)).Status == 404 && await Rows() == 5, "a voice in a mix that nobody declared: refused, nothing written");
                check((await Mixed(b, library, over, anna1)).Status == 403, "who only reads declares no mix");
                check((await Mixed(a, library, over, anna1, piotr)).Status == 200 && await Rows() == 7 && await CountAsync("SELECT COUNT(DISTINCT singer) FROM app.library_voice WHERE file_id = @f;", ("@f", over)) == 2,
                    "a mix takes over both singers of the voices in it");
                await ExecAsync("DELETE FROM app.library_file WHERE id = @f;", ("@f", over));

                await ExecAsync("INSERT INTO app.library_voice (file_id, library_id, singer, agreed_at) VALUES (@f, @l, @s, @now);", ("@f", far), ("@l", other), ("@s", Enumerable.Repeat((byte)1, 32).ToArray()), ("@now", now));
                var gone = await CallAsync(typeof(Library), "WithdrawVoicesAsync", a, true, new Library.WithdrawVoicesRequest(Singer(1)));
                string Disk(Guid at, Guid f) => Path.Combine(folder, at.ToString("N"), f.ToString("N") + ".sealed");
                check(gone.Body.Contains(Ids.ToText(anna1)) && gone.Body.Contains(Ids.ToText(anna2)) && gone.Body.Contains(Ids.ToText(mix)) && !gone.Body.Contains(Ids.ToText(piotr)) && !gone.Body.Contains(Ids.ToText(far)), "all voices of one singer go, the mix she sings in too, and are named");
                check(gone.Body.Contains("\"hidden\":1"), "in an area of others the voice is no longer shown to visitors");
                check(!File.Exists(Disk(library, anna1)) && !File.Exists(Disk(library, anna2)) && File.Exists(Disk(library, piotr)) && File.Exists(Disk(other, far)) && await Rows() == 1,
                    "their files are gone; another singer's, and those in an area of others, stay");
                var hidden = await CallAsync(typeof(Library), "WithdrawVoicesAsync", b, true, new Library.WithdrawVoicesRequest(Singer(2)));
                check(hidden.Body.Contains("\"files\":[]") && File.Exists(Disk(library, piotr)) && !(await OpenAsVisitor()).Contains(Ids.ToText(piotr)), "who may not write there takes no file out, but the „no\" counts: visitors do not get the voice");
                await Declare(a, library, Singer(2), true, piotr);
                await ExecAsync("DELETE FROM app.library_file WHERE id = @f;", ("@f", piotr));
                check(!(await OpenAsVisitor()).Contains(Ids.ToText(piotr)), "a file that goes takes its declaration with it");
            }
            finally
            {
                await ExecAsync("""
                    DELETE FROM app.library_file WHERE library_id IN (@l, @o); DELETE FROM app.library WHERE id IN (@l, @o);
                    """, ("@l", library), ("@o", other));
            }
        }
    }
}
