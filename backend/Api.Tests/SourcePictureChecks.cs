using System.Net.Http.Headers;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Api;
using Kernel;
using Microsoft.AspNetCore.Builder;
using Microsoft.Data.SqlClient;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;

/// <summary>
/// 2026-12-31 — THE PICTURES OF A SOURCE TEXT GO ONLY TO WHOEVER READS ITS LIBRARY. The entry of the kind <c>figures</c> and the picture itself, asked of
/// the real endpoints over HTTP: by the owner, a member of the group, somebody who was removed, a member of another group, a seat, a stranger and a
/// token like the one of a connected AI. Then the group becomes public: a visitor reads the text, but not the pictures.
/// Only with a database (<see cref="Phase0Db"/>, never the production). Rows with the prefix <c>zz-src</c>.
/// </summary>
internal static class SourcePictureChecks
{
    private static readonly byte[] Blob = [1, 2, 3, 4, 5, 6, 7, 8];

    public static async Task RunAsync(Action<bool, string> check)
    {
        var connection = Phase0Db.Connection("SourcePictureChecks");
        if (connection is null) return;
        var folder = Path.Combine(Path.GetTempPath(), $"zz-src-{Guid.NewGuid():N}");
        var before = Environment.GetEnvironmentVariable("API_CONNECTION");
        Environment.SetEnvironmentVariable("API_CONNECTION", connection);
        try { await ScenarioAsync(connection, folder, check); }
        finally
        {
            Environment.SetEnvironmentVariable("API_CONNECTION", before);
            try { Directory.Delete(folder, true); } catch (IOException) { } catch (UnauthorizedAccessException) { }
        }
    }

    private static async Task ScenarioAsync(string connectionString, string folder, Action<bool, string> check)
    {
        var builder = WebApplication.CreateSlimBuilder();
        builder.Configuration.AddInMemoryCollection(new Dictionary<string, string?> { ["Cogita:FileDirectory"] = folder, [Changes.Switch] = "false" });
        builder.Logging.ClearProviders();
        builder.Services.AddSingleton<Db>();
        await using var app = builder.Build();
        app.Urls.Add("http://127.0.0.1:0");
        Library.Map(app);
        await app.StartAsync();
        using var http = new HttpClient(new SocketsHttpHandler { UseCookies = false }) { BaseAddress = new Uri(app.Urls.First()) };
        var now = DateTimeOffset.UtcNow;
        var stamp = Guid.NewGuid().ToString("N")[..8];

        async Task ExecAsync(string sql, params (string Name, object Value)[] args)
        {
            await using var c = new SqlConnection(connectionString);
            await c.OpenAsync();
            await using var cmd = new SqlCommand("SET QUOTED_IDENTIFIER ON; " + sql, c);
            foreach (var (name, value) in args) cmd.Parameters.AddWithValue(name, value);
            await cmd.ExecuteNonQueryAsync();
        }
        async Task<Guid> RoleAsync(string kind)
        {
            var id = Guid.NewGuid();
            await ExecAsync("""
                INSERT INTO app.role (id, kind, wrap_public_key, sign_public_key, created_at, display_name_sealed, sign_private_sealed, wrap_private_sealed)
                VALUES (@id, @kind, @b, @b, @now, @b, @b, @b);
                """, ("@id", id), ("@kind", kind), ("@b", Blob), ("@now", now));
            return id;
        }
        async Task<(Guid Person, string Secret)> AccountAsync(string name)
        {
            var root = await RoleAsync("account");
            var person = await RoleAsync("person");
            var secret = Token.NewSecret();
            await ExecAsync("""
                INSERT INTO app.account (id, login_id, password_salt, login_salt, login_verifier, master_key_sealed, created_at, person_role_id)
                VALUES (@id, @login, @b, @b, @b, @b, @now, @root);
                INSERT INTO app.session (id, account_id, token_sha256, created_at, expires_at) VALUES (NEWID(), @id, @hash, @now, DATEADD(hour, 2, @now));
                INSERT INTO app.role_edge (id, from_role_id, to_role_id, signer_role_id, signature, created_at, edge_kind)
                VALUES (NEWID(), @root, @person, @root, @b, @now, N'holds');
                """, ("@id", Guid.NewGuid()), ("@login", $"zz-src-{name}-{stamp}"), ("@b", Blob), ("@now", now), ("@root", root), ("@person", person), ("@hash", Token.HashSecret(secret)));
            return (person, secret);
        }
        async Task<Guid> AreaAsync(string name)
        {
            var id = Guid.NewGuid();
            await ExecAsync("""
                INSERT INTO app.area (id, name, current_epoch, created_at) VALUES (@id, @name, 1, @now);
                INSERT INTO app.area_epoch (area_id, epoch, reason, created_at) VALUES (@id, 1, N'initial', @now);
                """, ("@id", id), ("@name", $"zz-src {name} {stamp}"), ("@now", now));
            return id;
        }
        Task MayAsync(Guid role, Guid area, string capability) => ExecAsync("""
            INSERT INTO app.certificate (id, subject_role_id, scope_kind, scope_id, capability, issued_by_role_id, signature, issued_at, expires_at)
            VALUES (NEWID(), @role, N'area', @area, @cap, @role, @b, @now, DATEADD(day, 700, @now));
            """, ("@role", role), ("@area", area), ("@cap", capability), ("@b", Blob), ("@now", now));
        async Task<(int Status, string Body)> AskAsync(HttpMethod method, string path, string? cookie = null, HttpContent? body = null, string? bearer = null)
        {
            using var request = new HttpRequestMessage(method, path) { Content = body };
            if (cookie is not null) request.Headers.Add("Cookie", $"{Auth.Cookie}={cookie}");
            if (bearer is not null) request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", bearer);
            using var response = await http.SendAsync(request);
            return ((int)response.StatusCode, await response.Content.ReadAsStringAsync());
        }

        var owner = await AccountAsync("owner");
        var member = await AccountAsync("member");
        var removed = await AccountAsync("removed");
        var other = await AccountAsync("other");
        var area = await AreaAsync("mine");
        var elsewhere = await AreaAsync("another");
        await MayAsync(owner.Person, area, "admin");
        await MayAsync(member.Person, area, "read");
        await MayAsync(removed.Person, area, "read");
        await MayAsync(other.Person, elsewhere, "admin");
        await ExecAsync("UPDATE app.certificate SET revoked_at = SYSDATETIMEOFFSET() WHERE subject_role_id = @r;", ("@r", removed.Person));
        var seat = Token.NewSecret();
        await ExecAsync("INSERT INTO app.access (id, area_id, token_sha256, seat_key_sealed, epoch, created_at, seat_key_for_area) VALUES (NEWID(), @a, @t, @b, 1, @now, @b);",
            ("@a", elsewhere), ("@t", SHA256.HashData(Encoding.UTF8.GetBytes(seat))), ("@b", Blob), ("@now", now));

        var library = Guid.NewGuid();
        await ExecAsync("INSERT INTO app.library (id, area_id, kind, epoch, name_sealed, created_at, updated_at, area_rule_at) VALUES (@id, @a, N'books', 1, @b, @now, @now, @now);", ("@id", library), ("@a", area), ("@b", Blob), ("@now", now));

        /* The owner brings a text, its pictures and one picture in, through the service as the browser does. */
        Guid text = Guid.NewGuid(), figures = Guid.NewGuid(), file = Guid.NewGuid();
        foreach (var (id, kind) in new[] { (text, "sourcetext"), (figures, "figures") })
        {
            var body = new StringContent(JsonSerializer.Serialize(new { kind, epoch = 1, @sealed = Base64Url.Encode(RandomNumberGenerator.GetBytes(200)), version = 0 }), Encoding.UTF8, "application/json");
            var saved = await AskAsync(HttpMethod.Put, $"/workspace/library/{library}/entry/{id}", owner.Secret, body);
            check(saved.Status == 200, $"pictures: the service takes an entry of the kind {kind} without a new script ({saved.Status})");
        }
        var bytes = new ByteArrayContent(RandomNumberGenerator.GetBytes(4000));
        bytes.Headers.ContentType = new MediaTypeHeaderValue("application/octet-stream");
        check((await AskAsync(HttpMethod.Put, $"/workspace/library/{library}/file/{file}?epoch=1", owner.Secret, bytes)).Status == 200, "pictures: a sealed picture goes up");

        string entries = $"/workspace/library/{library}/entries", one = $"{entries}?ids={figures}", picture = $"/workspace/library/{library}/file/{file}";
        foreach (var (who, name) in new[] { (owner.Secret, "the owner"), (member.Secret, "a member") })
        {
            check((await AskAsync(HttpMethod.Get, entries, who)).Body.Contains(Ids.ToText(figures)), $"pictures: {name} gets the entry");
            check((await AskAsync(HttpMethod.Get, picture, who)).Status == 200, $"pictures: {name} gets the picture");
        }
        foreach (var (who, name) in new[] { (other.Secret, "a member of another group"), (removed.Secret, "somebody who was removed"), ((string?)null, "a stranger") })
            foreach (var path in new[] { entries, one, picture })
            {
                var got = await AskAsync(HttpMethod.Get, path, who);
                check(got.Status is 401 or 403 or 404 && !got.Body.Contains(Ids.ToText(figures)), $"pictures: {name} gets nothing at {path} ({got.Status})");
            }
        foreach (var path in new[] { $"/library/{library}/open", $"/library/{library}/file/{file}/sealed", $"/seat/{seat}/library/{library}/entries", $"/seat/{seat}/library/{library}/file/{file}" })
            check((await AskAsync(HttpMethod.Get, path)).Status is 401 or 403 or 404, $"pictures: neither a visitor nor a seat of another group at {path}");
        foreach (var path in new[] { entries, picture })
            check((await AskAsync(HttpMethod.Get, path, bearer: Token.NewSecret())).Status is 401 or 403 or 404, $"pictures: a token opens nothing at {path}");
        check(!(await AskAsync(HttpMethod.Get, $"/library/where?ids={figures}", other.Secret)).Body.Contains(Ids.ToText(library)), "pictures: another group does not even learn where they lie");
        check((await AskAsync(HttpMethod.Delete, picture, member.Secret)).Status is 403 or 404, "pictures: whoever only reads takes none away");

        /* The group becomes public: its text is read, its pictures are not handed out. */
        await ExecAsync("UPDATE app.area SET public_level = N'read' WHERE id = @a; UPDATE app.area_epoch SET key_public = @k WHERE area_id = @a;", ("@a", area), ("@k", RandomNumberGenerator.GetBytes(32)));
        foreach (var query in new[] { "", $"?ids={text},{figures}", "?light=1", $"?since={Uri.EscapeDataString(now.AddDays(-1).ToString("O"))}" })
        {
            var open = await AskAsync(HttpMethod.Get, $"/library/{library}/open{query}");
            check(open.Status == 200 && open.Body.Contains(Ids.ToText(text)) && !open.Body.Contains(Ids.ToText(figures)), $"pictures: a public group shows its text, not the entry of its pictures ({query}, {open.Status})");
        }
    }
}
