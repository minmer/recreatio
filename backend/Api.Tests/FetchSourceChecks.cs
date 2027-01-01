using System.Net;
using System.Net.Http.Headers;
using System.Net.Sockets;
using System.Runtime.CompilerServices;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;
using Api;
using Kernel;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.Data.SqlClient;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;

/// <summary>
/// 0172, block "fetching" — templates for websites (FetchSources.cs). The rules for hosts and addresses with the same examples as the app
/// (<c>frontend/scripts/fixtures/fetch-sources.json</c>); then the service itself, over HTTP: a visitor, somebody with an account, the operator; before the
/// migration and after it; the script up, down and up again.
/// </summary>
internal static class FetchSourceChecks
{
    private static string Source(string path, [CallerFilePath] string here = "") => File.ReadAllText(Path.Combine(Path.GetDirectoryName(here)!, "..", "..", path));

    public static async Task RunAsync(Action<bool, string> given)
    {
        var count = 0;
        void check(bool ok, string what) { given(ok, what); count++; }

        var vectors = JsonNode.Parse(Source("frontend/scripts/fixtures/fetch-sources.json"))!;
        foreach (var good in vectors["good"]!.AsArray()) check(FetchSources.Fault(good!.AsObject()) is null, $"taken: {good["key"]} ({FetchSources.Fault(good.AsObject())})");
        foreach (var bad in vectors["bad"]!.AsArray())
        {
            var body = vectors["good"]![0]!.DeepClone().AsObject();
            foreach (var (name, value) in bad!["set"]?.AsObject() ?? []) body[name] = value?.DeepClone();
            foreach (var (name, value) in bad["read"]?.AsObject() ?? []) body["read"]![name] = value?.DeepClone();
            check(FetchSources.Fault(body) is not null, $"refused: {bad["says"]}");
        }
        check(FetchSources.Fault(JsonNode.Parse("""{"key":"a1","key":"a2"}""")!.AsObject()) == "form", "refused: the same name twice");
        check(FetchSources.Fault(new JsonObject { ["key"] = 5 }) == "key" && FetchSources.Fault([]) == "key", "refused: another kind of value, nothing at all");
        {
            var large = vectors["good"]![0]!.DeepClone().AsObject();
            large["books"]!["Gen"] = new string('x', 70_000);
            check(FetchSources.Fault(large) == "size", "refused: too large");
        }

        var connection = Phase0Db.Connection("FetchSourceChecks");
        if (connection is null) { Console.WriteLine($"FetchSourceChecks: {count} checks passed (no database)."); return; }
        var before = Environment.GetEnvironmentVariable("API_CONNECTION");
        Environment.SetEnvironmentVariable("API_CONNECTION", connection);
        await using var scenario = new Scenario(connection, vectors, check);
        /* The invented websites are looked up nowhere: every name leads outside here, unless a check says otherwise. */
        var asked = FetchSources.Addresses;
        FetchSources.Addresses = (_, _) => Task.FromResult<IPAddress[]>([IPAddress.Parse("192.0.2.1")]);
        try { await scenario.RunAsync(); }
        finally { FetchSources.Addresses = asked; Environment.SetEnvironmentVariable("API_CONNECTION", before); }
        Console.WriteLine($"FetchSourceChecks: {count} checks passed (with database).");
    }

    private sealed record Actor(Guid Person, string Secret);
    private sealed record Reply(int Status, string Body, string Cache)
    {
        public JsonNode Json => JsonNode.Parse(Body)!;
        public string? Verdict => Json["verdict"]?.GetValue<string>();
    }

    private sealed class Scenario(string connectionString, JsonNode vectors, Action<bool, string> check) : IAsyncDisposable
    {
        private static readonly byte[] Blob = [1, 2, 3, 4, 5, 6, 7, 8];
        private readonly DateTimeOffset now = DateTimeOffset.UtcNow;
        private readonly string stamp = Guid.NewGuid().ToString("N")[..8];
        private WebApplication? app;
        private HttpClient? http;

        private async Task<object?> ScalarAsync(string sql, params (string Name, object? Value)[] args)
        {
            await using var c = new SqlConnection(connectionString);
            await c.OpenAsync();
            await using var cmd = new SqlCommand(sql, c) { CommandTimeout = 120 };
            foreach (var (name, value) in args) cmd.Parameters.AddWithValue(name, value ?? DBNull.Value);
            return await cmd.ExecuteScalarAsync();
        }

        private async Task ScriptAsync(string path, bool lose = false)
        {
            var sql = Source($"backend/Api/{path}");
            if (lose) sql = sql.Replace("DECLARE @lose bit = 0;", "DECLARE @lose bit = 1;");
            foreach (var part in Regex.Split("SET QUOTED_IDENTIFIER ON;\nGO\n" + sql, @"^\s*GO\s*$", RegexOptions.Multiline)) if (part.Trim().Length > 0) await ScalarAsync(part);
        }

        private async Task<Guid> RoleAsync(string kind)
        {
            var id = Guid.NewGuid();
            using var rsa = RSA.Create(2048);
            await ScalarAsync("""
                INSERT INTO app.role (id, kind, wrap_public_key, sign_public_key, created_at, display_name_sealed, sign_private_sealed, wrap_private_sealed)
                VALUES (@id, @kind, @spki, @spki, @now, @b, @b, @b);
                """, ("@id", id), ("@kind", kind), ("@spki", rsa.ExportSubjectPublicKeyInfo()), ("@b", Blob), ("@now", now));
            return id;
        }

        private async Task<Actor> AccountAsync(string name)
        {
            Guid root = await RoleAsync("account"), person = await RoleAsync("person"), account = Guid.NewGuid();
            var secret = Token.NewSecret();
            await ScalarAsync("""
                INSERT INTO app.account (id, login_id, password_salt, login_salt, login_verifier, master_key_sealed, created_at, person_role_id) VALUES (@id, @login, @b, @b, @b, @b, @now, @root);
                INSERT INTO app.session (id, account_id, token_sha256, created_at, expires_at) VALUES (NEWID(), @id, @hash, @now, DATEADD(hour, 2, @now));
                INSERT INTO app.role_edge (id, from_role_id, to_role_id, signer_role_id, signature, created_at, edge_kind) VALUES (NEWID(), @root, @person, @root, @b, @now, N'holds');
                INSERT INTO app.key_grant (id, role_id, key_kind, key_ref, sealed_blob, granted_by_role_id, created_at) VALUES (NEWID(), @root, N'role', @person, @b, @root, @now);
                """, ("@id", account), ("@login", $"zz-fetch-{name}-{stamp}"), ("@b", Blob), ("@now", now), ("@root", root), ("@person", person), ("@hash", Token.HashSecret(secret)));
            return new Actor(person, secret);
        }

        private async Task StartAsync(Guid operatorRole)
        {
            var builder = WebApplication.CreateBuilder(new WebApplicationOptions { Args = [] });
            if (Environment.GetEnvironmentVariable("CHECKS_LOG") != "1") builder.Logging.ClearProviders();
            builder.WebHost.UseKestrel().UseUrls("http://127.0.0.1:0");
            builder.Configuration.AddInMemoryCollection(new Dictionary<string, string?> { ["Operator:RoleId"] = operatorRole.ToString() });
            builder.Services.AddSingleton<Db>();
            app = builder.Build();
            app.UseMiddleware<ApiErrorMiddleware>();
            app.UseOriginGuard(["https://recreatio.pl"]);
            FetchSources.Map(app);
            await app.StartAsync();
            http = new HttpClient(new HttpClientHandler { UseCookies = false }) { BaseAddress = new Uri(app.Urls.Single()), Timeout = TimeSpan.FromSeconds(60) };
        }

        public async ValueTask DisposeAsync()
        {
            http?.Dispose();
            if (app is not null) await app.DisposeAsync();
        }

        private async Task<Reply> SendAsync(HttpMethod method, string path, Actor? who = null, JsonNode? body = null, string? origin = null, string? raw = null)
        {
            using var request = new HttpRequestMessage(method, path);
            if (body is not null || raw is not null) request.Content = new ByteArrayContent(Encoding.UTF8.GetBytes(raw ?? body!.ToJsonString())) { Headers = { ContentType = new MediaTypeHeaderValue("application/json") } };
            if (who is not null) request.Headers.Add("Cookie", $"{Auth.Cookie}={who.Secret}");
            if (origin is not null) request.Headers.Add("Origin", origin);
            using var response = await http!.SendAsync(request);
            return new Reply((int)response.StatusCode, await response.Content.ReadAsStringAsync(), response.Headers.CacheControl?.ToString() ?? "");
        }

        private const string List = "/library/fetch-sources", One = "/workspace/fetch-sources/";
        private JsonObject Good(int at) => vectors["good"]![at]!.DeepClone().AsObject();
        private Task<Reply> PutAsync(Actor? who, JsonObject body, int version = 0, string? key = null, string? origin = null, bool open = true) =>
            SendAsync(HttpMethod.Put, One + (key ?? (string)body["key"]!), who, new JsonObject { ["body"] = body, ["version"] = version, ["open"] = open ? true : null }, origin);
        private Task<Reply> CheckAsync(Actor? who, string key, bool ok, int version, JsonArray? rows = null, JsonArray? expects = null) =>
            SendAsync(HttpMethod.Post, $"{One}{key}/check", who, new JsonObject { ["ok"] = ok, ["version"] = version, ["rows"] = rows ?? [], ["expects"] = expects });
        private async Task<JsonObject?> SeenAsync(Actor? who, string key) =>
            (await SendAsync(HttpMethod.Get, List, who)).Json["sources"]!.AsArray().Select(s => s!.AsObject()).FirstOrDefault(s => (string?)s["body"]!["key"] == key);

        public async Task RunAsync()
        {
            Actor lead = await AccountAsync("operator"), other = await AccountAsync("other");
            await StartAsync(lead.Person);

            /* The new service before the migration. */
            await ScriptAsync("Sql/down/0172_sources_down.sql", lose: true);
            Schema.ForgetFetchSources();
            var none = await SendAsync(HttpMethod.Get, List);
            check(none.Status == 200 && !(bool)none.Json["served"]! && none.Json["sources"]!.AsArray().Count == 0, "without the table: nothing is there, and nothing breaks");
            check((await PutAsync(lead, Good(0))).Status == 503, "without the table: the operator is told so");
            await ScriptAsync("Sql/0172_sources.sql");
            await ScriptAsync("Sql/0172_sources.sql");
            check((bool)(await SendAsync(HttpMethod.Get, List)).Json["served"]!, "after the migration, without a restart: served");

            /* Who writes. */
            foreach (var (who, status, name) in new (Actor?, int, string)[] { (null, 401, "a visitor"), (other, 403, "somebody with an account") })
            {
                check((await PutAsync(who, Good(0))).Status == status, $"{name} writes nothing");
                check((await SendAsync(HttpMethod.Delete, $"{One}old-bible?version=1", who)).Status == status, $"{name} takes nothing away");
                check((await CheckAsync(who, "old-bible", true, 1)).Status == status, $"{name} says nothing about a check");
            }
            check((await PutAsync(lead, Good(0), origin: "https://evil.example")).Status == 403, "not from another website in the name of the operator");
            foreach (var at in new[] { 0, 1, 2, 3 }) check((await PutAsync(lead, Good(at))).Status == 200, $"the operator writes {Good(at)["key"]}");

            /* What is refused, by the service itself. */
            foreach (var bad in vectors["bad"]!.AsArray())
            {
                var body = Good(0);
                foreach (var (name, value) in bad!["set"]?.AsObject() ?? []) body[name] = value?.DeepClone();
                foreach (var (name, value) in bad["read"]?.AsObject() ?? []) body["read"]![name] = value?.DeepClone();
                var got = await PutAsync(lead, body, 1, "old-bible");
                check(got.Status == 400, $"refused by the service: {bad["says"]} ({got.Status})");
            }
            /* A name that looks public and leads into somebody's own network. */
            var outside = FetchSources.Addresses;
            foreach (var inner in new[] { "127.0.0.1", "10.1.2.3", "172.20.0.1", "192.168.0.1", "169.254.1.1", "100.64.0.1", "0.0.0.0", "::1", "fe80::1", "fd00::1", "::ffff:192.168.0.1" })
            {
                FetchSources.Addresses = (_, _) => Task.FromResult<IPAddress[]>([IPAddress.Parse("192.0.2.1"), IPAddress.Parse(inner)]);
                check((await PutAsync(lead, Good(0), 1)).Status == 400, $"refused: a name that leads to {inner}");
            }
            check(!FetchSources.IsInner(IPAddress.Parse("172.32.0.1")) && !FetchSources.IsInner(IPAddress.Parse("100.128.0.1")) && !FetchSources.IsInner(IPAddress.Parse("2001:db8::1")), "an address of others is none of these");
            FetchSources.Addresses = (_, _) => throw new SocketException((int)SocketError.HostNotFound);
            check((await PutAsync(lead, Good(0), 9)).Status == 409, "a name nobody can look up just now is let through to the other checks");
            FetchSources.Addresses = outside;
            check((await PutAsync(lead, Good(0), 1, "another")).Status == 400, "refused: another name than its address");
            check((await SendAsync(HttpMethod.Put, One + "old-bible", lead, raw: "{")).Status == 400 && (await SendAsync(HttpMethod.Put, One + "old-bible", lead, raw: "null")).Status == 400, "refused: no JSON, nothing");
            check((await SendAsync(HttpMethod.Put, One + "old-bible", lead, raw: "{\"version\":1,\"body\":{\"key\":\"old-bible\",\"key\":\"x\"}}")).Status == 400, "refused: the same name twice");
            check((await SendAsync(HttpMethod.Put, One + "old-bible", lead, raw: new string(' ', 200_000) + "{}")).Status == 413, "refused: too large");
            var changed = await PutAsync(lead, Good(0), 0);
            check(changed.Status == 409 && changed.Verdict == "changed", "a template that is there is not written over by somebody who did not see it");

            /* Who gets what. Before a check nobody but the operator reads from a website. */
            var visitor = await SendAsync(HttpMethod.Get, List);
            check(visitor.Cache.Contains("no-store") && !(bool)visitor.Json["operator"]!, "the answer is not kept, and a visitor is not the operator");
            check(!visitor.Body.Contains("\"read\"") && !visitor.Body.Contains("api.php") && !visitor.Body.Contains("\"version\"") && !visitor.Body.Contains("the operator"), "before a check: a visitor gets names and links, no rules, no name of whoever allowed it");
            check(visitor.Json["sources"]!.AsArray().All(s => (string?)s!["body"]!["use"] == "link"), "before a check: only links");
            check((await SendAsync(HttpMethod.Get, List, other)).Body == visitor.Body, "somebody with an account gets the same as a visitor");
            check((await SeenAsync(lead, "own-bible"))!["body"]!["read"] is not null && (await SeenAsync(lead, "old-bible"))!["body"]!["read"] is not null, "the operator gets the rules");

            JsonArray rows = [new JsonObject { ["place"] = "Ps 23", ["state"] = "same", ["text"] = "words of the page" }];
            JsonArray expects = [new JsonObject { ["place"] = "Ps 23", ["verses"] = 6, ["letters"] = 500, ["mark"] = "00ff00ff00ff00ff", ["text"] = "words of the page" }];
            check((await CheckAsync(lead, "old-bible", true, 7)).Verdict == "changed", "a check of another version does not count");
            check((await CheckAsync(lead, "old-bible", true, 1, rows, expects)).Status == 200 && (await CheckAsync(lead, "own-bible", true, 1)).Status == 200, "checks are written down");
            check((int)(await ScalarAsync("SELECT COUNT(*) FROM app.fetch_source WHERE body LIKE N'%words of the page%' OR check_says LIKE N'%words of the page%';"))! == 0, "no words of a page are kept, even when they are sent along");
            check((await SeenAsync(null, "old-bible"))!["body"]!["read"] is not null, "allowed and found right: a visitor may read it on their device");
            var closed = (await SeenAsync(null, "own-bible"))!["body"]!;
            check(closed["read"] is null && (string?)closed["use"] == "link" && closed["checked"] is null && (string?)closed["link"] is { Length: > 0 }, "only for the operator: everybody else gets the link, also after a right check");
            check((string?)(await SeenAsync(lead, "own-bible"))!["body"]!["use"] == "me" && (await SeenAsync(other, "own-bible"))!["body"]!["read"] is null, "a check that was confirmed leaves \"only me\" as it is, also for somebody with an account");
            await CheckAsync(lead, "own-bible", true, 2, rows.DeepClone().AsArray(), expects.DeepClone().AsArray());
            check((string?)(await SeenAsync(lead, "own-bible"))!["body"]!["use"] == "me" && (await SeenAsync(null, "own-bible"))!["body"]!["read"] is null, "… also when what was found is expected from now on");
            var wide = (await SeenAsync(lead, "own-bible"))!["body"]!.DeepClone().AsObject();
            wide["use"] = "allowed"; wide["allowed"] = new JsonObject { ["by"] = "the operator", ["on"] = "2026-12-31" };
            var shut = await PutAsync(lead, wide.DeepClone().AsObject(), 3, open: false);
            check(shut.Status == 409 && shut.Verdict == "open" && (await SeenAsync(null, "own-bible"))!["body"]!["read"] is null, "\"everybody\" in a file or in the JSON opens nothing: only the switch does");
            var strange = wide.DeepClone().AsObject(); strange["key"] = "brought";
            check((await PutAsync(lead, strange, 0, open: false)).Verdict == "open" && await SeenAsync(lead, "brought") is null, "… not for a new one either");
            check((await PutAsync(lead, wide.DeepClone().AsObject(), 3)).Status == 200 && (await SeenAsync(null, "own-bible"))!["body"]!["read"] is null && (await CheckAsync(lead, "own-bible", true, 4)).Status == 200
                && (await SeenAsync(null, "own-bible"))!["body"]!["read"] is not null, "the switch, and a right check after it: then a visitor reads it");
            check((await PutAsync(lead, wide.DeepClone().AsObject(), 5, open: false)).Status == 200, "one that is open may be changed without the switch");
            check((await SeenAsync(null, "old-bible"))!["body"]!["expects"] is null && (await SeenAsync(lead, "old-bible"))!["body"]!["expects"]!.AsArray().Count == 1, "what is expected is for the operator");

            check((await CheckAsync(lead, "old-bible", false, 2)).Status == 200, "a check that failed is written down");
            check((await SeenAsync(null, "old-bible"))!["body"]!["read"] is null, "a check that failed: everybody gets the link");
            check((bool?)(await SeenAsync(lead, "old-bible"))!["body"]!["checked"]!["ok"] == false && (await SeenAsync(lead, "old-bible"))!["body"]!["read"] is not null && (string?)(await SeenAsync(lead, "old-bible"))!["body"]!["use"] == "allowed", "… and changes nothing of the template itself");
            await CheckAsync(lead, "old-bible", true, 3);
            check((await PutAsync(lead, Good(0), 4)).Status == 200 && (await SeenAsync(null, "old-bible"))!["body"]!["read"] is null, "a changed template waits for its check");
            check((await CheckAsync(lead, "old-bible", true, 5, new JsonArray([.. Enumerable.Range(0, 41).Select(i => (JsonNode)new JsonObject { ["place"] = "x", ["state"] = "same" })]))).Status == 400, "refused: a check without end");
            check((await CheckAsync(lead, "old-bible", true, 5, null, [new JsonObject { ["place"] = "x", ["verses"] = 1, ["letters"] = 1, ["mark"] = "some words" }])).Status == 400, "refused: words where a mark should be");

            check((await SendAsync(HttpMethod.Delete, $"{One}listen?version=9", lead)).Status == 409, "a template that changed is not taken away");
            check((await SendAsync(HttpMethod.Delete, $"{One}listen?version=1", lead)).Status == 200 && await SeenAsync(lead, "listen") is null, "the operator takes one away");

            /* The way back. */
            var held = false;
            try { await ScriptAsync("Sql/down/0172_sources_down.sql"); } catch (SqlException e) { held = e.Message.Contains("0172 down"); }
            check(held && (int)(await ScalarAsync("SELECT COUNT(*) FROM app.fetch_source;"))! == 3, "the down script refuses while there are templates");
            await ScalarAsync("DELETE FROM app.fetch_source;");
            await ScriptAsync("Sql/down/0172_sources_down.sql", lose: true);
            check(await ScalarAsync("SELECT OBJECT_ID('app.fetch_source', 'U');") is DBNull or null, "the down script takes the table away");
            await ScriptAsync("Sql/0172_sources.sql");
            check(await ScalarAsync("SELECT OBJECT_ID('app.fetch_source', 'U');") is int, "… and up again");
        }
    }
}
