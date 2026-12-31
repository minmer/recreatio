using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Api;
using Kernel;
using Microsoft.AspNetCore.Builder;
using Microsoft.Data.SqlClient;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;

/// <summary>
/// 2026-12-30 (0170) — WHO AGREED TO THE TERMS (<see cref="Agreement"/>), over HTTP against a LocalDB (<see cref="Phase0Db"/>, never the
/// production): an account, a place with a personal link, a link without either, a stranger; a new version beside the old one; many tabs at the
/// same moment; deleting the account, the place or the link takes the lines along; without step 0170 nobody is asked. Rows: prefix <c>zz-agr</c>.
/// </summary>
internal static class AgreementChecks
{
    private static readonly JsonSerializerOptions Web = new(JsonSerializerDefaults.Web);
    private static readonly byte[] Blob = [1, 2, 3, 4, 5, 6, 7, 8];

    public static async Task RunAsync(Action<bool, string> given)
    {
        var count = 0;
        void check(bool ok, string what) { given(ok, "agreement: " + what); count++; }

        var connectionString = Phase0Db.Connection("AgreementChecks");
        if (connectionString is null) return;
        var before = Environment.GetEnvironmentVariable("API_CONNECTION");
        Environment.SetEnvironmentVariable("API_CONNECTION", connectionString);
        Schema.ForgetAgreement();

        var builder = WebApplication.CreateSlimBuilder();
        builder.Logging.ClearProviders();
        builder.Services.AddSingleton<Db>();
        await using var app = builder.Build();
        app.Urls.Add("http://127.0.0.1:0");
        Agreement.Map(app);
        using var http = new HttpClient(new SocketsHttpHandler { UseCookies = false });
        var stamp = Guid.NewGuid().ToString("N")[..8];
        var now = DateTimeOffset.UtcNow;

        async Task<object?> Sql(string sql, params (string Name, object Value)[] args)
        {
            await using var c = new SqlConnection(connectionString);
            await c.OpenAsync();
            await using var cmd = new SqlCommand("SET QUOTED_IDENTIFIER ON; " + sql, c);
            foreach (var (name, value) in args) cmd.Parameters.AddWithValue(name, value);
            return await cmd.ExecuteScalarAsync() is { } found and not DBNull ? found : null;
        }
        async Task<(int Status, JsonElement Json)> Ask(string path, object? body = null, string? session = null, string? links = null)
        {
            using var request = new HttpRequestMessage(body is null ? HttpMethod.Get : HttpMethod.Post, path);
            if (session is not null) request.Headers.Add("Cookie", $"{Auth.Cookie}={session}");
            if (links is not null) request.Headers.Add(Callers.Header, links);
            if (body is not null) request.Content = new StringContent(body as string ?? JsonSerializer.Serialize(body, Web), Encoding.UTF8, "application/json");
            using var response = await http.SendAsync(request);
            return ((int)response.StatusCode, JsonDocument.Parse(await response.Content.ReadAsStringAsync()).RootElement.Clone());
        }
        static string Versions(JsonElement json) => string.Join(",", json.GetProperty("agreed").EnumerateArray().Select(a => $"{a.GetProperty("version").GetInt32()}{a.GetProperty("lang").GetString()}"));
        async Task<int> Lines(string column, Guid id) => (int)(await Sql($"SELECT COUNT(*) FROM app.agreement WHERE {column} = @id;", ("@id", id)))!;

        try
        {
            await app.StartAsync();
            http.BaseAddress = new Uri(app.Urls.First());

            /* -- The people of this check -- */
            Guid account = Guid.NewGuid(), role = Guid.NewGuid(), area = Guid.NewGuid(), seat = Guid.NewGuid(), link = Guid.NewGuid();
            string secret = Token.NewSecret(), token = $"zz-agr-{stamp}-seat";
            var proof = RandomNumberGenerator.GetBytes(32);
            await Sql("""
                INSERT INTO app.role (id, kind, wrap_public_key, sign_public_key, created_at, display_name_sealed, sign_private_sealed, wrap_private_sealed)
                VALUES (@role, N'group', @b, @b, @now, @b, @b, @b);
                INSERT INTO app.account (id, login_id, password_salt, login_salt, login_verifier, master_key_sealed, created_at, person_role_id)
                VALUES (@account, @login, @b, @b, @b, @b, @now, @role);
                INSERT INTO app.session (id, account_id, token_sha256, created_at, expires_at) VALUES (NEWID(), @account, @session, @now, DATEADD(hour, 2, @now));
                INSERT INTO app.area (id, name, current_epoch, created_at) VALUES (@area, @name, 1, @now);
                INSERT INTO app.area_epoch (area_id, epoch, reason, created_at) VALUES (@area, 1, N'initial', @now);
                INSERT INTO app.access (id, area_id, token_sha256, seat_key_sealed, epoch, created_at, seat_key_for_area)
                VALUES (@seat, @area, @token, @b, 1, @now, @b);
                INSERT INTO app.invitation (id, role_id, token_sha256, sealed_role_key, created_by_role_id, created_at, expires_at, purpose)
                VALUES (@link, @role, @lookup, @b, @role, @now, DATEADD(day, 30, @now), N'area-link');
                """, ("@role", role), ("@b", Blob), ("@now", now), ("@account", account), ("@login", $"zz-agr-{stamp}"), ("@session", Token.HashSecret(secret)),
                ("@area", area), ("@name", $"zz-agr {stamp}"), ("@seat", seat), ("@token", SHA256.HashData(Encoding.UTF8.GetBytes(token))),
                ("@link", link), ("@lookup", SHA256.HashData(proof)));
            var links = Base64Url.Encode(proof);
            var seatPath = $"/seat/{token}/agreement";
            object first = new { version = 1, lang = "pl" };

            /* -- Before anybody agreed -- */
            var (status, json) = await Ask("/agreement");
            check(status == 200 && json.GetProperty("ready").GetBoolean() && json.GetProperty("holder").ValueKind == JsonValueKind.Null, "a stranger is nobody, and is asked nothing");
            (_, json) = await Ask("/agreement", null, secret);
            check(json.GetProperty("holder").GetString() == "account" && Versions(json) == "", "an account that has not agreed yet");
            (_, json) = await Ask(seatPath);
            check(json.GetProperty("holder").GetString() == "seat" && json.GetProperty("ids")[0].GetString() == Ids.ToText(seat) && Versions(json) == "", "a place that has not agreed yet");
            (_, json) = await Ask("/agreement", null, null, links);
            check(json.GetProperty("holder").GetString() == "link" && json.GetProperty("ids")[0].GetString() == Ids.ToText(link), "a link without account and place");
            (_, json) = await Ask("/seat/no-such-place/agreement");
            check(json.GetProperty("holder").ValueKind == JsonValueKind.Null, "a place that does not exist is nobody");

            /* -- What is refused -- */
            check((await Ask("/agreement", first)).Status == 401, "nobody cannot agree");
            check((await Ask("/agreement", new { version = 0, lang = "pl" }, secret)).Status == 400 && (await Ask("/agreement", new { version = 1, lang = "xx" }, secret)).Status == 400
                  && (await Ask("/agreement", "no json", secret)).Status == 400, "a version or a language that is none");

            /* -- An account -- */
            (status, json) = await Ask("/agreement", first, secret);
            check(status == 200 && Versions(json) == "1pl" && json.GetProperty("agreed")[0].GetProperty("at").GetDateTimeOffset() > now.AddMinutes(-5), "the account agrees: version, language and moment");
            var tabs = await Task.WhenAll(Enumerable.Range(0, 8).Select(_ => Ask("/agreement", new { version = 2, lang = "de" }, secret)));
            check(tabs.All(t => t.Status == 200) && await Lines("account_id", account) == 2, "eight tabs at the same moment leave one line for the version");
            (_, json) = await Ask("/agreement", null, secret);
            check(Versions(json) == "1pl,2de", "a new version stands beside the old one, the old one is not changed");
            await Ask("/agreement", new { version = 2, lang = "en" }, secret);
            check(Versions((await Ask("/agreement", null, secret)).Json) == "1pl,2de", "agreeing again changes nothing");

            /* -- A place; a place opened by somebody who is signed in -- */
            await Ask(seatPath, first, secret);
            check(await Lines("access_id", seat) == 0, "whoever is signed in agrees for themselves, not for the person of the place");
            (_, json) = await Ask(seatPath, null, secret);
            check(json.GetProperty("holder").GetString() == "account", "and is asked as the account at a place too");
            (_, json) = await Ask(seatPath, first);
            check(Versions(json) == "1pl" && await Lines("access_id", seat) == 1, "the person of the place agrees");
            check(Versions((await Ask(seatPath)).Json) == "1pl", "and is known the next time, on any device");

            /* -- A link: every person who agrees, and nobody hears of the others -- */
            await Ask("/agreement", first, null, links);
            (_, json) = await Ask("/agreement", first, null, links);
            check(await Lines("invitation_id", link) == 2 && Versions(json) == "", "two people with one link: two lines, and no word about each other");
            await Sql("""
                INSERT INTO app.agreement (id, invitation_id, version, lang, agreed_at)
                SELECT TOP (@n) NEWID(), @id, 1, N'pl', @now FROM sys.all_columns;
                """, ("@n", Agreement.MostPerLink), ("@id", link), ("@now", now));
            var full = await Lines("invitation_id", link);
            check((await Ask("/agreement", first, null, links)).Status == 200 && await Lines("invitation_id", link) == full, "a link open to very many stops growing");

            /* -- A database without the step -- */
            await Sql("EXEC sp_rename N'app.agreement', N'agreement_aside';");
            try
            {
                Schema.ForgetAgreement();
                (status, json) = await Ask("/agreement", null, secret);
                check(status == 200 && !json.GetProperty("ready").GetBoolean(), "without step 0170: not ready, nobody is asked");
                check((await Ask("/agreement", first, secret)).Status == 200, "and agreeing there is no fault");
            }
            finally { await Sql("EXEC sp_rename N'app.agreement_aside', N'agreement';"); }
            check((await Ask("/agreement")).Json.GetProperty("ready").GetBoolean(), "right after the step it is there, without a restart");

            /* -- Deleted with whom it is about, by the statements of a service that does not know the table -- */
            await Sql("DELETE FROM app.invitation WHERE id = @id;", ("@id", link));
            await Sql("DELETE FROM app.access WHERE id = @id;", ("@id", seat));
            await Sql("DELETE FROM app.session WHERE account_id = @id; DELETE FROM app.account WHERE id = @id;", ("@id", account));
            check(await Lines("account_id", account) + await Lines("access_id", seat) + await Lines("invitation_id", link) == 0, "the lines go with the account, the place and the link");
            await Sql("DELETE FROM app.area_epoch WHERE area_id = @a; DELETE FROM app.area WHERE id = @a; DELETE FROM app.role WHERE id = @r;", ("@a", area), ("@r", role));
            Console.WriteLine($"AgreementChecks: {count} checks passed (with database).");
        }
        finally
        {
            Environment.SetEnvironmentVariable("API_CONNECTION", before);
            Schema.ForgetAgreement();
        }
    }
}
