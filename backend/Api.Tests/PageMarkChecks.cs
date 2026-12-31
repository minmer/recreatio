using System.Reflection;
using System.Text;
using System.Text.Json;
using Api;
using Kernel;
using Microsoft.AspNetCore.Http;
using Microsoft.Data.SqlClient;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;

/// <summary>
/// 2026-12-29 — THE PARTS OF A PAGE, SAVED ON WHAT WAS READ (<c>PUT /workspace/parts</c>, field <c>seen</c>): a page somebody else changed
/// meanwhile is not overwritten unseen; who does not say what was read saves as before; only who may change a page gets its mark.
/// On a LocalDB (<see cref="Phase0Db"/>, never the production). Rows with the prefix <c>zz-mark</c>.
/// </summary>
internal static class PageMarkChecks
{
    public static async Task RunAsync(Action<bool, string> given)
    {
        var count = 0;
        void check(bool ok, string what) { given(ok, what); count++; }

        var (id, module) = (Guid.NewGuid(), Guid.NewGuid());
        Page.PartRow Row(string config = "{}", string layout = "{}", Guid? of = null, Guid? audience = null, string kind = "text") => new(id, kind, layout, config, of ?? id, audience);
        var mark = Page.MarkOf([Row()]);
        check(mark == Page.MarkOf([Row()]) && mark.Length == 64, "mark: the same parts have the same one");
        check(new[] { Row("{\"a\":\"1\"}"), Row(layout: "{\"a\":1}"), Row(audience: module), Row(kind: "notice"), Row(of: module) }.All(r => Page.MarkOf([r]) != mark), "mark: content, place, audience, kind and module change it");
        check(Page.MarkOf([]) != mark && Page.MarkOf([Row(), Row()]) != mark, "mark: so does one more or one less");
        check(Page.MarkOf([Row(of: module)]) == Page.MarkOf([Row("{\"b\":\"2\"}", of: module)]), "mark: not the content of a module that is only a guest here");

        var connection = Phase0Db.Connection("PageMarkChecks");
        if (connection is null) { Console.WriteLine($"PageMarkChecks: {count} checks passed (without database)."); return; }
        var before = Environment.GetEnvironmentVariable("API_CONNECTION");
        Environment.SetEnvironmentVariable("API_CONNECTION", connection);
        try { await new Scenario(connection, check).RunAsync(); }
        finally { Environment.SetEnvironmentVariable("API_CONNECTION", before); }
        Console.WriteLine($"PageMarkChecks: {count} checks passed (with database).");
    }

    private sealed class Scenario(string connectionString, Action<bool, string> check)
    {
        /* The signature of a change has its own checks (ChangeChecks). */
        private static readonly IServiceProvider Services = new ServiceCollection().AddLogging()
            .AddSingleton<IConfiguration>(new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?> { [Changes.Switch] = "false" }).Build())
            .BuildServiceProvider();
        private static readonly byte[] Blob = [1, 2, 3, 4, 5, 6, 7, 8];

        private readonly Db db = new(new ConfigurationBuilder().Build());
        private readonly DateTimeOffset now = DateTimeOffset.UtcNow;
        private readonly string stamp = Guid.NewGuid().ToString("N")[..8];

        private async Task<object?> RunSqlAsync(string sql, params (string Name, object Value)[] args)
        {
            await using var c = new SqlConnection(connectionString);
            await c.OpenAsync();
            await using var cmd = new SqlCommand("SET QUOTED_IDENTIFIER ON; " + sql, c);
            foreach (var (name, value) in args) cmd.Parameters.AddWithValue(name, value);
            return await cmd.ExecuteScalarAsync();
        }

        private async Task<(Guid Person, string Secret)> AccountAsync(string name)
        {
            var (root, person, account, secret) = (Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid(), Token.NewSecret());
            await RunSqlAsync("""
                INSERT INTO app.role (id, kind, wrap_public_key, sign_public_key, created_at, display_name_sealed, sign_private_sealed, wrap_private_sealed)
                VALUES (@root, N'account', @b, @b, @now, @b, @b, @b), (@person, N'person', @b, @b, @now, @b, @b, @b);
                INSERT INTO app.account (id, login_id, password_salt, login_salt, login_verifier, master_key_sealed, created_at, person_role_id)
                VALUES (@id, @login, @b, @b, @b, @b, @now, @root);
                INSERT INTO app.session (id, account_id, token_sha256, created_at, expires_at)
                VALUES (NEWID(), @id, @hash, @now, DATEADD(hour, 2, @now));
                INSERT INTO app.role_edge (id, from_role_id, to_role_id, signer_role_id, signature, created_at, edge_kind)
                VALUES (NEWID(), @root, @person, @root, @b, @now, N'holds');
                INSERT INTO app.key_grant (id, role_id, key_kind, key_ref, sealed_blob, granted_by_role_id, created_at)
                VALUES (NEWID(), @root, N'role', @person, @b, @root, @now);
                """, ("@id", account), ("@login", $"zz-mark-{name}-{stamp}"), ("@b", Blob), ("@now", now), ("@root", root), ("@person", person), ("@hash", Token.HashSecret(secret)));
            return (person, secret);
        }

        private async Task<(int Status, JsonElement Body)> CallAsync(string method, string? secret, params object?[] rest)
        {
            var ctx = new DefaultHttpContext { RequestServices = Services };
            if (secret is not null) ctx.Request.Headers.Cookie = $"{Auth.Cookie}={secret}";
            var response = new MemoryStream();
            ctx.Response.Body = response;
            var m = typeof(Page).GetMethod(method, BindingFlags.NonPublic | BindingFlags.Static) ?? throw new MissingMethodException(nameof(Page), method);
            await (Task)m.Invoke(null, [ctx, db, .. rest])!;
            return (ctx.Response.StatusCode, JsonDocument.Parse(Encoding.UTF8.GetString(response.ToArray())).RootElement);
        }

        private static string? Text(JsonElement of, string name) => of.TryGetProperty(name, out var v) && v.ValueKind == JsonValueKind.String ? v.GetString() : null;

        public async Task RunAsync()
        {
            var (person, secret) = await AccountAsync("one");
            var (_, stranger) = await AccountAsync("stranger");
            var (slug, area, path) = (Guid.NewGuid(), Guid.NewGuid(), $"zz-mark-{stamp}");
            await RunSqlAsync("""
                INSERT INTO app.area (id, name, current_epoch, created_at) VALUES (@a, @p, 1, @now);
                INSERT INTO app.slug (id, path, created_at, claimed_by_role_id, claimed_at) VALUES (@s, @p, @now, @r, @now);
                INSERT INTO app.slug_area (slug_id, area_id) VALUES (@s, @a);
                """, ("@a", area), ("@s", slug), ("@p", path), ("@r", person), ("@now", now));

            var part = Guid.NewGuid();
            Page.PartInput Words(string words, Guid? of = null) => new(Ids.ToText(of ?? part), "text", "{\"doc\":1}", JsonSerializer.Serialize(new { body = words }));
            Task<(int Status, JsonElement Body)> Save(string? seen, params Page.PartInput[] parts) => CallAsync("SavePartsAsync", secret, new ConfigurationBuilder().Build(), new Page.PartsRequest(path, parts, seen));
            async Task<string?> Mark(string? who) { await using var c = new SqlConnection(connectionString); await c.OpenAsync(); return Text((await CallAsync("WritePageAsync", who, new ConfigurationBuilder().Build(), c, path, Array.Empty<string>(), null, true, true)).Body, "partsMark"); }
            async Task<string> Stored() => (string)(await RunSqlAsync("SELECT config FROM app.slug_part WHERE id = @p;", ("@p", part)))!;

            var empty = await Mark(secret);
            check(empty is { Length: 64 }, "mark: comes with the page");
            var first = await Save(empty, Words("one"));
            var one = Text(first.Body, "mark");
            check(first.Status == 200 && one is not null && one != empty, $"mark: saved on what was read (got {first.Status}: {first.Body})");
            check(one == await Mark(secret), "mark: the answer to a save names what the page names afterwards");

            var second = await Save(one, Words("two"));
            check(second.Status == 200, "mark: and again with the mark of the answer");
            var late = await Save(one, Words("from the other window"));
            check(late.Status == 409 && Text(late.Body, "verdict") == "changed" && (await Stored()).Contains("two"), $"mark: a change made on older parts is refused, nothing is written (got {late.Status}: {late.Body})");
            check(Text(second.Body, "mark") == await Mark(secret), "mark: a refused save changes nothing");

            var old = await Save(null, Words("an older app"));
            check(old.Status == 200 && (await Stored()).Contains("older app"), "mark: who does not say what was read saves as before");
            check((await Save(Text(second.Body, "mark"), Words("x"))).Status == 409, "mark: and that is seen by the others");

            /* The content of a form or a module may be changed in its own place: the page would write the old one back. */
            var held = await Mark(secret);
            await RunSqlAsync("UPDATE app.module SET config = N'{\"body\":\"in its own place\"}' WHERE id = @p;", ("@p", part));
            check((await Save(held, Words("y"))).Status == 409, "mark: a module changed in its own place is a change of the page");

            /* Two at the same moment: one of them comes later and hears it. */
            var same = await Mark(secret);
            var both = await Task.WhenAll(Enumerable.Range(0, 5).Select(i => Task.Run(() => Save(same, Words($"at once {i}")))));
            check(both.Count(x => x.Status == 200) == 1 && both.Count(x => x.Status == 409) == 4, $"mark: of five at once one is saved (got {string.Join(", ", both.Select(x => x.Status))})");

            /* A part for the people of a group: a reader who does not see it does not hear of it by the mark either. */
            await RunSqlAsync("DELETE FROM app.slug_area WHERE slug_id = @s;", ("@s", slug));
            check(await Mark(stranger) is null && await Mark(null) is null && await Mark(secret) is not null, "mark: only for who may change the page");
        }
    }
}
