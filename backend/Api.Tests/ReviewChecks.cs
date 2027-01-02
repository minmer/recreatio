using System.IO.Compression;
using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Reflection;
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
using Microsoft.AspNetCore.Http;
using Microsoft.Data.SqlClient;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using ModelContextProtocol;
using ModelContextProtocol.Server;

/// <summary>
/// 2026-12-29 (0168) — THE REVIEW LOG AND ORBIS FOR ASSISTANTS (documentation/orbis/REVIEW-LOG.md; <c>ReviewStore.cs</c>,
/// <c>Library.Review.cs</c>, <c>AiAccess.Review.cs</c>, <c>AiMcp.ReviewLog.cs</c>, <c>AiMcp.Orbis.cs</c>, <c>AiMcpExtra.cs</c>).
///
/// <para><b>Without a database:</b> what the scripts may use and that they only add; labels, slots and seals against the browser's fixture; what „changed" means.</para>
///
/// <para>
/// <b>With a database</b> (<see cref="Phase0Db"/>, never production): the real routes and the real MCP over HTTP, with real seals. Before the
/// migration nothing is different; the present tools are those of the commit before (<c>fixtures/mcp-before-review.json</c>, made by its own
/// build) with the additions named here and no other; the right is off, given, taken back; neither C nor R lies
/// anywhere in the database; a record is never changed or deleted; of many who ask at once exactly one gets a target; who left cannot open what
/// comes later, with every key they had, C too; the log file of the service, written by its own provider at the lowest level, holds nothing of
/// any call; everything goes with its collection. Rows are named <c>zz-review</c> and go at the end.
/// </para>
/// </summary>
internal static class ReviewChecks
{
    public static async Task RunAsync(Action<bool, string> given)
    {
        var count = 0;
        void check(bool ok, string what) { given(ok, what); count++; }

        Pure(check);

        var connection = Phase0Db.Connection("ReviewChecks");
        if (connection is null) { Console.WriteLine($"ReviewChecks: {count} checks passed (no database)."); return; }

        var before = Environment.GetEnvironmentVariable("API_CONNECTION");
        Environment.SetEnvironmentVariable("API_CONNECTION", connection);
        await using var scenario = new Scenario(connection, check);
        try { await scenario.RunAsync(); }
        finally
        {
            await scenario.CleanAsync();
            Environment.SetEnvironmentVariable("API_CONNECTION", before);
        }
        Console.WriteLine($"ReviewChecks: {count} checks passed (with database).");
    }

    /* -- without a database ------------------------------------------------------------------------------------------------ */

    private static string PathOf(string path, [CallerFilePath] string here = "") => Path.Combine(Path.GetDirectoryName(here)!, "..", "Api", path);
    private static string Source(string path) => File.ReadAllText(PathOf(path));
    private static string Statements(string path) => Regex.Replace(Source(path), @"/\*.*?\*/", "", RegexOptions.Singleline);

    private static readonly string[] TooNew =
    [
        "STRING_AGG", "STRING_SPLIT", "OPENJSON", "JSON_VALUE", "JSON_QUERY", "JSON_MODIFY", "FOR JSON", "ISJSON", "TRIM(", "TRANSLATE(", "CONCAT_WS", "CREATE OR ALTER",
        "SESSION_CONTEXT", "DATEDIFF_BIG", "AT TIME ZONE", "COMPRESS(", "GREATEST(", "LEAST(", "GENERATE_SERIES", "APPROX_COUNT", "IS DISTINCT FROM"
    ];

    private static AiAccess.ReviewTarget Tower(string id, string print, params string[] rests) => new(id, null, null, null, print, rests);

    private static void Pure(Action<bool, string> check)
    {
        foreach (var path in new[] { "Sql/0168_review_log.sql", "Sql/down/0168_review_log_down.sql", "Library/ReviewStore.cs", "Library/Library.Review.cs", "Library/AiAccess.Review.cs", "Library/AiAccess.Renew.cs", "Library/AiMcpExtra.cs" })
        {
            var sql = Statements(path).ToUpperInvariant();
            var found = TooNew.Where(sql.Contains).ToList();
            check(found.Count == 0 && !Regex.IsMatch(sql, @"DROP\s+(CONSTRAINT|TABLE|INDEX|COLUMN)\s+IF\s+EXISTS"), $"{path}: nothing newer than SQL Server 2012 {string.Join(", ", found)}");
        }
        var up = Statements("Sql/0168_review_log.sql").ToUpperInvariant();
        check(!Regex.IsMatch(up, @"\bDROP\b|\bTRUNCATE\b|ALTER\s+COLUMN|\bUPDATE\s+APP|\bDELETE\s+(FROM\s+)?APP|INSERT\s+INTO"), "0168: only adds, touches no row");
        check(Regex.Matches(up, @"IF (NOT EXISTS|OBJECT_ID|COL_LENGTH)").Count == 10, "0168: every step asks first whether it is done");
        check(!Regex.IsMatch(Source("Library/ReviewStore.cs"), @"(UPDATE|DELETE\s+FROM|DELETE)\s+app\.review_note", RegexOptions.IgnoreCase), "records: no statement changes or deletes one");

        /* The same bytes as in the browser (frontend/scripts/app-review-check.mjs reads and makes this file). */
        using var fixture = JsonDocument.Parse(File.ReadAllText(PathOf("../../frontend/scripts/fixtures/review-vectors.json")));
        var f = fixture.RootElement;
        var (library, note, key, slotKey) = (Guid.Parse(f.GetProperty("library").GetString()!), Guid.Parse(f.GetProperty("note").GetString()!), Base64Url.Decode(f.GetProperty("key").GetString()!), Base64Url.Decode(f.GetProperty("slotKey").GetString()!));
        check(ReviewStore.KeyAad(library, 3).Text == f.GetProperty("keyAad").GetString() && ReviewStore.NoteAad(library, note).Text == f.GetProperty("noteAad").GetString() && ReviewStore.PartAad(library).Text == f.GetProperty("partAad").GetString(),
            "labels: key, record and part are named as in the browser");
        check(f.GetProperty("slots").EnumerateObject().All(s => Base64Url.Encode(ReviewStore.SlotOf(slotKey, s.Name)) == s.Value.GetString()), "slots: the same as in the browser");
        var row = new ReviewStore.NoteRow(1, note, 3, "human", null, null, null, Base64Url.Decode(f.GetProperty("sealedNote").GetString()!), DateTimeOffset.UtcNow);
        var opened = AiReviewTools.OpenRecord(key, library, row);
        check(opened is { Kind: "check", Result: "changes", State: 12, By.Name: "Ala" } && opened.Text == f.GetProperty("text").GetString() && opened.Prints!.Count == 2 && opened.Targets!.Count == 1, "records: one the browser sealed opens here, word for word");
        check(AiReviewTools.OpenRecord(key, Guid.NewGuid(), row) is null && AiReviewTools.OpenRecord(key, library, row with { Id = Guid.NewGuid() }) is null && AiReviewTools.OpenRecord(slotKey, library, row) is null,
            "records: not under another collection, another id or another key");

        check(AiAccess.ReviewMarkOf("12.-5.2026-12-29T00:00:00.1+00:00.-:e3:f1") is ("12.-5.2026-12-29T00:00:00.1+00:00.-", 3) && AiAccess.ReviewMarkOf("1.2:e3:r0123456789abcdef:f1") is ("1.2", 3)
            && AiAccess.ReviewMarkOf("1.2:f1") is null && AiAccess.ReviewMarkOf("1.2:e3:r0123:f1") is null, "marks: the state of the collection and the epoch are read out of a review part's mark");

        /* What changed. */
        var prints = new Dictionary<string, string> { ["t"] = "1", ["a"] = "5", ["b"] = "6" };
        string? Now(string id) => id switch { "a" => "5", "b" => "7", "c" => "9", _ => null };
        check(AiReviewTools.ChangedSince(Tower("t", "1", "a"), prints, Now).Count == 0, "changed: nothing");
        check(AiReviewTools.ChangedSince(Tower("t", "2", "a"), prints, Now).SequenceEqual(["t"]), "changed: the target itself");
        check(AiReviewTools.ChangedSince(Tower("t", "1", "a", "b"), prints, Now).SequenceEqual(["b"]), "changed: only a Lexicon entry it builds on");
        check(AiReviewTools.ChangedSince(Tower("t", "1", "c", "z"), prints, Now).Count == 0 && AiReviewTools.ChangedSince(Tower("t", "1"), null, Now).SequenceEqual(["t"]), "changed: what a record cannot know is no change; without a fingerprint a record holds for nothing");
    }

    /* -- with a database --------------------------------------------------------------------------------------------------------- */

    private sealed record Actor(Guid Account, Guid Root, Guid Person, string Secret);
    private sealed record Reply(HttpStatusCode Code, byte[] Bytes)
    {
        public int Status => (int)Code;
        public string Body => Encoding.UTF8.GetString(Bytes);
        public JsonElement Json => JsonDocument.Parse(Bytes).RootElement;
        public string? Verdict => Json.TryGetProperty("verdict", out var v) ? v.GetString() : null;
        public List<JsonElement> List(string name) => [.. Json.GetProperty(name).EnumerateArray()];
    }

    /// <summary>Tools that fail in every way, with words that must not be found anywhere afterwards.</summary>
    [McpServerToolType]
    private sealed class Failing
    {
        [McpServerTool(Name = "zz_expected")] public static string Expected(string words) => throw new McpException($"refused {words}", new InvalidOperationException($"inner {words}"));
        [McpServerTool(Name = "zz_unexpected")] public static string Unexpected(string words) => throw new InvalidOperationException($"outer {words}", new FormatException($"middle {words}", new ArgumentException($"deep {words}")));
        [McpServerTool(Name = "zz_fine")] public static string Fine(string words) => $"result {words}";
    }

    private sealed class Scenario(string connectionString, Action<bool, string> check) : IAsyncDisposable
    {
        private readonly string logs = Directory.CreateTempSubdirectory("review-log-").FullName;
        private WebApplication? failing;
        /// <summary>One for all, as in the service: it is the only one that writes its files.</summary>
        private FileLoggerProvider? file;
        private static readonly JsonElement Before = JsonDocument.Parse(File.ReadAllText(PathOf("../Api.Tests/fixtures/mcp-before-review.json"))).RootElement;
        private static List<string> OldNames => [.. Before.GetProperty("tools").EnumerateArray().Select(t => t.GetProperty("name").GetString()!)];
        private static readonly byte[] Blob = [1, 2, 3, 4, 5, 6, 7, 8];
        private readonly DateTimeOffset now = DateTimeOffset.UtcNow;
        private readonly string stamp = Guid.NewGuid().ToString("N")[..8];
        private readonly List<Guid> areas = [];
        private readonly List<Guid> accounts = [];
        private WebApplication? app, plain;
        private HttpClient? http, plainHttp;

        private async Task ExecAsync(string sql, params (string Name, object? Value)[] args)
        {
            await using var c = new SqlConnection(connectionString);
            await c.OpenAsync();
            await using var cmd = new SqlCommand("SET QUOTED_IDENTIFIER ON; " + sql, c) { CommandTimeout = 120 };
            foreach (var (name, value) in args) cmd.Parameters.AddWithValue(name, value ?? DBNull.Value);
            await cmd.ExecuteNonQueryAsync();
        }

        private async Task<object?> ScalarAsync(string sql, params (string Name, object? Value)[] args)
        {
            await using var c = new SqlConnection(connectionString);
            await c.OpenAsync();
            await using var cmd = new SqlCommand(sql, c) { CommandTimeout = 120 };
            foreach (var (name, value) in args) cmd.Parameters.AddWithValue(name, value ?? DBNull.Value);
            return await cmd.ExecuteScalarAsync();
        }

        private async Task<int> CountAsync(string sql, params (string Name, object? Value)[] args) => (int)(await ScalarAsync(sql, args))!;

        private async Task<string> RefusedAsync(string sql, params (string Name, object? Value)[] args)
        {
            try { await ExecAsync(sql, args); return "done"; } catch (SqlException e) { return e.Number.ToString(); }
        }

        private async Task MigrateAsync()
        {
            foreach (var batch in Regex.Split(Source("Sql/0168_review_log.sql"), @"^GO\s*$", RegexOptions.Multiline))
                if (!string.IsNullOrWhiteSpace(Regex.Replace(batch, @"/\*.*?\*/", "", RegexOptions.Singleline))) await ExecAsync(batch);
        }

        private static void Forget() => typeof(Library).Assembly.GetType("Api.Schema")!.GetField("review", BindingFlags.NonPublic | BindingFlags.Static)!.SetValue(null, false);

        private async Task<Guid> RoleAsync(string kind)
        {
            var id = Guid.NewGuid();
            await ExecAsync("""
                INSERT INTO app.role (id, kind, wrap_public_key, sign_public_key, created_at, display_name_sealed, sign_private_sealed, wrap_private_sealed)
                VALUES (@id, @kind, @b, @b, @now, @b, @b, @b);
                """, ("@id", id), ("@kind", kind), ("@b", Blob), ("@now", now));
            return id;
        }

        private async Task<Actor> AccountAsync(string name)
        {
            var (root, person, account, secret) = (await RoleAsync("account"), await RoleAsync("person"), Guid.NewGuid(), Token.NewSecret());
            await ExecAsync("""
                INSERT INTO app.account (id, login_id, password_salt, login_salt, login_verifier, master_key_sealed, created_at, person_role_id)
                VALUES (@id, @login, @b, @b, @b, @b, @now, @root);
                INSERT INTO app.session (id, account_id, token_sha256, created_at, expires_at) VALUES (NEWID(), @id, @hash, @now, DATEADD(hour, 2, @now));
                INSERT INTO app.role_edge (id, from_role_id, to_role_id, signer_role_id, signature, created_at, edge_kind) VALUES (NEWID(), @root, @person, @root, @b, @now, N'holds');
                INSERT INTO app.key_grant (id, role_id, key_kind, key_ref, sealed_blob, granted_by_role_id, created_at) VALUES (NEWID(), @root, N'role', @person, @b, @root, @now);
                """, ("@id", account), ("@login", $"zz-review-{name}-{stamp}"), ("@b", Blob), ("@now", now), ("@root", root), ("@person", person), ("@hash", Token.HashSecret(secret)));
            accounts.Add(account);
            return new Actor(account, root, person, secret);
        }

        private async Task<Guid> AreaAsync(string name)
        {
            var id = Guid.NewGuid();
            await ExecAsync("""
                INSERT INTO app.area (id, name, current_epoch, created_at) VALUES (@id, @name, 1, @now);
                INSERT INTO app.area_epoch (area_id, epoch, reason, created_at) VALUES (@id, 1, N'initial', @now);
                """, ("@id", id), ("@name", $"zz-review {name} {stamp}"), ("@now", now));
            areas.Add(id);
            return id;
        }

        private Task MemberAsync(Guid role, Guid area, string capability) => ExecAsync("""
            INSERT INTO app.certificate (id, subject_role_id, scope_kind, scope_id, capability, issued_by_role_id, signature, issued_at, expires_at)
            VALUES (NEWID(), @role, N'area', @area, @cap, @role, @b, @now, DATEADD(day, 700, @now));
            """, ("@role", role), ("@area", area), ("@cap", capability), ("@b", Blob), ("@now", now));

        private async Task<Guid> LibraryAsync(Actor who, Guid area, string kind)
        {
            var id = Guid.NewGuid();
            var reply = await PostAsync("/workspace/libraries", who, new { libraryId = id.ToString(), areaId = area.ToString(), epoch = 1, nameSealed = Base64Url.Encode(Blob), kind });
            if (reply.Status != 200) throw new InvalidOperationException($"setup: no collection: {reply.Status} {reply.Body}");
            return id;
        }

        private async Task StartAsync()
        {
            WebApplicationBuilder Builder()
            {
                var builder = WebApplication.CreateBuilder(new WebApplicationOptions { Args = [] });
                /* The log of the service as in Program.cs, into a folder of its own, and as open as a configuration can make it. */
                builder.Logging.ClearProviders();
                builder.Configuration.AddInMemoryCollection(new Dictionary<string, string?>
                {
                    ["Logging:LogLevel:Default"] = "Trace", ["Logging:LogLevel:Microsoft.AspNetCore"] = "Trace", ["Logging:LogLevel:ModelContextProtocol"] = "Trace", ["Logging:File:LogLevel:Default"] = "Trace", ["Logging:File:Directory"] = logs
                });
                builder.Logging.AddProvider(file ??= new FileLoggerProvider(builder.Environment.ContentRootPath, builder.Configuration.GetSection("Logging:File")));
                builder.WebHost.UseKestrel().UseUrls("http://127.0.0.1:0");
                builder.Services.AddSignalR();
                builder.Services.AddSingleton(new Db(new ConfigurationBuilder().Build()));
                return builder;
            }
            var real = Builder();
            AiMcp.AddServices(real.Services);
            app = real.Build();
            app.UseMiddleware<ApiErrorMiddleware>();
            app.UseRouting();
            app.UseCors();
            Library.Map(app);
            AiAccess.Map(app);
            AiMcpConnections.Map(app);
            AiMcp.Map(app);
            await app.StartAsync();
            http = new HttpClient(new HttpClientHandler { UseCookies = false }) { BaseAddress = new Uri(app.Urls.Single()) };

            /* The same server without its gate, as the fixture of the commit before was made. */
            var bare = Builder();
            AiMcp.AddServices(bare.Services);
            plain = bare.Build();
            plain.UseRouting();
            plain.UseCors();
            plain.MapMcp("/mcp");
            await plain.StartAsync();
            plainHttp = new HttpClient { BaseAddress = new Uri(plain.Urls.Single()) };
        }

        /// <summary>Everything the service has written so far.</summary>
        private string Written() => string.Concat(Directory.EnumerateFiles(logs).Select(f => { using var s = new StreamReader(new FileStream(f, FileMode.Open, FileAccess.Read, FileShare.ReadWrite)); return s.ReadToEnd(); }));

        /// <summary>
        /// NOTHING OF A CALL STANDS IN THE LOG FILE: written by the service's own provider, every level open. First tools that do nothing but fail, and
        /// faults on the way to a tool; what the real tools said during all other checks is looked for at the end (<see cref="LogAtTheEndAsync"/>).
        /// </summary>
        private async Task LogAsync()
        {
            var words = $"Tajemnica{stamp}";
            var builder = WebApplication.CreateBuilder(new WebApplicationOptions { Args = [] });
            builder.Logging.ClearProviders();
            builder.Configuration.AddInMemoryCollection(new Dictionary<string, string?> { ["Logging:LogLevel:Default"] = "Trace", ["Logging:LogLevel:ModelContextProtocol"] = "Trace", ["Logging:LogLevel:Microsoft.AspNetCore"] = "Trace" });
            builder.Logging.AddProvider(file!);
            builder.WebHost.UseKestrel().UseUrls("http://127.0.0.1:0");
            builder.Services.AddMcpServer().WithHttpTransport(o => o.Stateless = true).WithTools<Failing>().WithRequestFilters(AiMcpLog.Quiet);
            AiMcpLog.GuardLoggers(builder.Services);
            failing = builder.Build();
            failing.UseMiddleware<ApiErrorMiddleware>();
            failing.MapMcp("/mcp");
            failing.MapGet("/ai/zz", string () => throw new InvalidOperationException($"way {words}", new FormatException($"inner {words}")));
            failing.MapGet("/ai/begun", async (HttpContext ctx) => { await ctx.Response.WriteAsync("x"); await ctx.Response.Body.FlushAsync(); throw new InvalidOperationException($"begun {words}"); });
            await failing.StartAsync();
            using var client = new HttpClient { BaseAddress = new Uri(failing.Urls.Single()) };
            var expected = await RpcAsync(client, null, "tools/call", new { name = "zz_expected", arguments = new { words } });
            var unexpected = await RpcAsync(client, null, "tools/call", new { name = "zz_unexpected", arguments = new { words } });
            var fine = await RpcAsync(client, null, "tools/call", new { name = "zz_fine", arguments = new { words } });
            await RpcAsync(client, null, "tools/call", new { name = "zz_fine", arguments = new { words = new { words } } });
            await RpcAsync(client, null, "tools/call", new { name = $"zz_{words}", arguments = new { words } });
            await RpcAsync(client, null, $"zz/{words}", new { words });
            using (var way = await client.GetAsync("/ai/zz")) check((int)way.StatusCode == 500, "log: a fault on the way to an assistant is still answered");
            try { await client.GetStringAsync("/ai/begun"); } catch (HttpRequestException) { /* it broke off, as it should */ }
            var log = Written();
            check(expected.Contains($"refused {words}", StringComparison.Ordinal) && fine.Contains($"result {words}", StringComparison.Ordinal) && !unexpected.Contains(words, StringComparison.Ordinal), "log: the assistant is told why; of an unexpected fault it learns no words either");
            var trace = Regex.Match(unexpected, "Trace: ([0-9a-f]{12})").Groups[1].Value;
            check(log.Contains("Tool zz_expected refused: McpException.", StringComparison.Ordinal) && trace.Length == 12 && log.Contains($"Tool zz_unexpected failed: InvalidOperationException < FormatException < ArgumentException; trace {trace}.", StringComparison.Ordinal),
                "log: it names the tool, the kind of the fault with the inner ones, and the trace number the assistant got");
            check(log.Contains("kind: InvalidOperationException < FormatException", StringComparison.Ordinal) && log.Contains("API answer broke off", StringComparison.Ordinal), "log: a fault beside the tools too, also when the answer had begun");
            check(!log.Contains(words, StringComparison.OrdinalIgnoreCase), "log: no message, no argument, no result, at no level");
        }

        private async Task LogAtTheEndAsync()
        {
            /* The words of the real tools, old and new: arguments, refusals that repeat them, what was found, what was recorded. */
            var before = (await CallAsync(readOnly.Token, "get_import_format", new { format = $"Tajny{stamp}" })).Error;
            var entry = (await CallAsync(readOnly.Token, "get_entry", new { id = $"Tajny{stamp}" })).Error;
            await CallAsync(readOnly.Token, "search_entries", new { query = $"Tajny{stamp}", limit = $"Tajny{stamp}" });
            await CallAsync(readOnly.Token, "get_orbis", new { tower = $"Tajny{stamp}" });
            var log = Written();
            check(before.Contains($"Tajny{stamp}", StringComparison.Ordinal) && entry.Length > 0 && log.Contains("Tool get_import_format refused: McpException.", StringComparison.Ordinal) && log.Contains("Tool get_entry refused: McpException.", StringComparison.Ordinal)
                && Regex.IsMatch(log, "Tool search_entries failed: [A-Za-z <]+; trace [0-9a-f]{12}\\.") && log.Contains("Tool review_record refused: McpException.", StringComparison.Ordinal), "log: old and new tools say only that they refused or failed");
            var found = new[] { $"Tajny{stamp}", "Sprawdzone", "Pytanie", "Po odejściu", "Wieża", "bezwładność", "raz dwa", Token(readOnly.Token), Token(reviewing.Token), link.Secret, Base64Url.Encode(link.C), Base64Url.Encode(r1) }.Where(w => log.Contains(w, StringComparison.OrdinalIgnoreCase)).ToList();
            check(log.Length > 10_000 && found.Count == 0, $"log: after all these checks it holds no word of a call, no content, no key ({log.Length} characters) {string.Join(", ", found)}");
            static string Token(string t) => t[(t.IndexOf('~') + 1)..];
        }

        public async ValueTask DisposeAsync()
        {
            http?.Dispose();
            plainHttp?.Dispose();
            if (app is not null) await app.DisposeAsync();
            if (plain is not null) await plain.DisposeAsync();
            if (failing is not null) await failing.DisposeAsync();
            try { Directory.Delete(logs, true); } catch (IOException) { /* a temporary folder */ }
        }

        private async Task<Reply> SendAsync(HttpMethod method, string path, Actor? who, HttpContent? content = null)
        {
            using var request = new HttpRequestMessage(method, path) { Content = content };
            if (who is not null) request.Headers.Add("Cookie", $"{Auth.Cookie}={who.Secret}");
            using var response = await http!.SendAsync(request);
            return new Reply(response.StatusCode, await response.Content.ReadAsByteArrayAsync());
        }

        private Task<Reply> GetAsync(string path, Actor? who) => SendAsync(HttpMethod.Get, path, who);
        private Task<Reply> PostAsync(string path, Actor? who, object body) => SendAsync(HttpMethod.Post, path, who, JsonContent.Create(body));
        private Task<Reply> PutAsync(string path, Actor? who, object body) => SendAsync(HttpMethod.Put, path, who, JsonContent.Create(body));
        private Task<Reply> PutBytesAsync(string path, Actor who, byte[] bytes)
        {
            var content = new ByteArrayContent(bytes);
            content.Headers.ContentType = new("application/octet-stream");
            return SendAsync(HttpMethod.Put, path, who, content);
        }

        /* -- MCP over HTTP -- */

        private static async Task<string> RpcAsync(HttpClient client, string? token, string method, object? args)
        {
            using var request = new HttpRequestMessage(HttpMethod.Post, "/mcp") { Content = JsonContent.Create(new { jsonrpc = "2.0", id = 1, method, @params = args ?? new { } }) };
            request.Headers.Accept.Add(new MediaTypeWithQualityHeaderValue("application/json"));
            request.Headers.Accept.Add(new MediaTypeWithQualityHeaderValue("text/event-stream"));
            if (token is not null) request.Headers.Authorization = new("Bearer", token);
            using var response = await client.SendAsync(request);
            var body = await response.Content.ReadAsStringAsync();
            var data = body.Split('\n').FirstOrDefault(l => l.StartsWith("data:", StringComparison.Ordinal));
            return data is null ? $"{(int)response.StatusCode} {body}" : data[5..].Trim();
        }

        private Task<string> ToolsAsync(string token) => RpcAsync(http!, token, "tools/list", null);
        private static List<string> NamesIn(string list) => [.. JsonDocument.Parse(list).RootElement.GetProperty("result").GetProperty("tools").EnumerateArray().Select(t => t.GetProperty("name").GetString()!)];

        /// <summary>The structured result of a tool, or „error: …".</summary>
        private async Task<(JsonElement? Data, string Error)> CallAsync(string token, string tool, object args)
        {
            var root = JsonDocument.Parse(await RpcAsync(http!, token, "tools/call", new { name = tool, arguments = args })).RootElement;
            if (root.TryGetProperty("error", out var error)) return (null, $"rpc {error.GetProperty("message").GetString()}");
            var result = root.GetProperty("result");
            if (result.TryGetProperty("isError", out var bad) && bad.GetBoolean()) return (null, result.GetProperty("content")[0].GetProperty("text").GetString()!);
            return (result.GetProperty("structuredContent"), "");
        }

        private static byte[] Gzip(object value)
        {
            using var out_ = new MemoryStream();
            using (var gz = new GZipStream(out_, CompressionLevel.Fastest, true)) gz.Write(JsonSerializer.SerializeToUtf8Bytes(value));
            return out_.ToArray();
        }

        /// <summary>A link with real keys: its secret, its C.</summary>
        private async Task<(Guid Id, string Secret, byte[] C)> LinkAsync(Actor leader, Guid area, params Guid[] libraries)
        {
            var (id, secret, c) = (Guid.NewGuid(), Token.NewSecret(), RandomNumberGenerator.GetBytes(32));
            await ExecAsync("""
                INSERT INTO app.ai_access (id, area_id, account_id, token_sha256, created_at, expires_at, uses, whole_area, key_wrapped, key_id, epoch, key_sealed, token_sealed)
                VALUES (@id, @area, @account, @hash, @now, DATEADD(day, 30, @now), 0, 0, @wrapped, @key, 1, @b, @b);
                """, ("@id", id), ("@area", area), ("@account", leader.Account), ("@hash", Token.HashSecret(secret)), ("@now", now),
                ("@wrapped", Crypto.Seal(AiAccess.LinkKey(secret, id), AiAccess.WrapAad(id), c)), ("@key", Crypto.KeyId(c)), ("@b", new byte[64]));
            foreach (var library in libraries) await ExecAsync("INSERT INTO app.ai_access_part (access_id, library_id) VALUES (@a, @l);", ("@a", id), ("@l", library));
            return (id, secret, c);
        }

        private async Task<(Guid Id, string Token)> ConnectAsync(Actor owner, string client, params (Guid, string)[] links)
        {
            await using var c = new SqlConnection(connectionString);
            await c.OpenAsync();
            var made = await AiMcpConnections.CreateAsync(c, owner.Account, "zz-review", client, links, CancellationToken.None);
            await AiMcpConnections.ClaimAsync(c, made.Token, CancellationToken.None);
            return made;
        }

        public async Task CleanAsync()
        {
            foreach (var area in areas)
                await ExecAsync("""
                    DELETE FROM app.ai_access_part WHERE access_id IN (SELECT id FROM app.ai_access WHERE area_id = @area);
                    DELETE FROM app.ai_access WHERE area_id = @area;
                    DELETE v FROM app.library_entry_version v JOIN app.library_entry e ON e.id = v.entry_id WHERE e.library_id IN (SELECT id FROM app.library WHERE area_id = @area);
                    DELETE FROM app.library_entry WHERE library_id IN (SELECT id FROM app.library WHERE area_id = @area);
                    DELETE FROM app.library WHERE area_id = @area;
                    """, ("@area", area));
            foreach (var account in accounts) await ExecAsync("DELETE FROM app.ai_mcp_connection WHERE account_id = @a; DELETE FROM app.session WHERE account_id = @a;", ("@a", account));
        }

        /* -- the checks --------------------------------------------------------------------------------------------------------------- */

        private Actor author = null!, writer = null!, reader = null!, stranger = null!;
        private Guid area, orbis, basis;
        private readonly byte[] k1 = RandomNumberGenerator.GetBytes(32), k2 = RandomNumberGenerator.GetBytes(32), r1 = RandomNumberGenerator.GetBytes(32), r2 = RandomNumberGenerator.GetBytes(32);
        private (Guid Id, string Secret, byte[] C) link;
        private readonly Guid lexicon = Guid.NewGuid();

        private string Log => $"/workspace/library/{orbis}/review";
        private string PartPath(Guid library) => $"/workspace/area/{area}/ai-access/{link.Id}/part/{library}";
        private static string Towers(int n) => $"zz:{n}";

        public async Task RunAsync()
        {
            await StartAsync();
            author = await AccountAsync("author");
            writer = await AccountAsync("writer");
            reader = await AccountAsync("reader");
            stranger = await AccountAsync("stranger");
            area = await AreaAsync("world");
            await MemberAsync(author.Person, area, "admin");
            await MemberAsync(writer.Person, area, "write");
            await MemberAsync(reader.Person, area, "read");
            orbis = await LibraryAsync(author, area, "orbis");
            basis = await LibraryAsync(author, area, "knowledge");
            link = await LinkAsync(author, area, orbis, basis);

            await BeforeAsync();
            await LogAsync();
            await KeysAsync();
            await RecordsAsync();
            await HoldsAsync();
            await RightAsync();
            await AssistantAsync();
            await OrbisAsync();
            await LeavingAsync();
            await OwnerAsync();
            await FloodAsync();
            await ConsentAsync();
            await LogAtTheEndAsync();
            await EndAsync();
        }

        private async Task BeforeAsync()
        {
            if (await CountAsync("IF OBJECT_ID('app.review_note', 'U') IS NULL SELECT 0; ELSE EXEC('SELECT COUNT(*) FROM app.review_note;');") > 0) Console.WriteLine("ReviewChecks: this database holds records — the checks before the migration are left out.");
            else
            {
                await ExecAsync(Source("Sql/down/0168_review_log_down.sql"));
                Forget();
                check((await GetAsync("/workspace/library/features", null)).Json.GetProperty("review").GetBoolean() == false, "before 0168: features says no");
                var asked = await GetAsync(Log, author);
                var put = await PutAsync($"{Log}/key", author, new { epoch = 1, @sealed = Base64Url.Encode(Crypto.Seal(k1, ReviewStore.KeyAad(orbis, 1), r1)) });
                check(asked.Status == 409 && asked.Verdict == "migration" && put.Status == 409, "before 0168: the log is refused with words, not with a 500");
                var connected = await ConnectAsync(author, "Before", (link.Id, link.Secret));
                var names = NamesIn(await ToolsAsync(connected.Token));
                check(names.Contains("list_collections") && !names.Any(n => n.StartsWith("review_", StringComparison.Ordinal)), "before 0168: an assistant connects and works as before");
                var toggled = await PostAsync($"/workspace/ai-connections/{connected.Id}/links/{link.Id}/review", author, new { allowed = true });
                var listed = await GetAsync("/workspace/ai-connections", author);
                var accesses = await GetAsync($"/workspace/area/{area}/ai-access", author);
                check(toggled.Status == 503 && listed.Status == 200 && accesses.Status == 200 && !accesses.List("accesses")[0].GetProperty("review").GetBoolean(), "before 0168: the lists of AI access work, the right cannot be given");
                check((await SendAsync(HttpMethod.Delete, $"/workspace/ai-connections/{connected.Id}/links/{link.Id}", author)).Status == 200 && (await SendAsync(HttpMethod.Delete, $"/workspace/ai-connections/{connected.Id}", author)).Status == 200, "before 0168: links and connections go as before");
            }
            await MigrateAsync();
            const string shape = """
                SELECT CHECKSUM_AGG(BINARY_CHECKSUM(o.name, c.name, c.system_type_id, c.max_length, c.is_nullable)) + (SELECT COUNT(*) FROM sys.objects)
                FROM sys.objects o JOIN sys.columns c ON c.object_id = o.object_id WHERE o.name LIKE 'review[_]%' OR o.name IN ('ai_mcp_link', 'ai_access_part', 'ai_access');
                """;
            var once = await ScalarAsync(shape);
            await MigrateAsync();
            check(Equals(once, await ScalarAsync(shape)), "0168: once more changes nothing");
            check((await GetAsync("/workspace/library/features", null)).Json.GetProperty("review").GetBoolean(), "after 0168: features says yes at the next question");
        }

        private async Task KeysAsync()
        {
            var mine = Base64Url.Encode(Crypto.Seal(k1, ReviewStore.KeyAad(orbis, 1), [.. r1, .. r1]));
            object Key(int epoch, string text) => new { epoch, @sealed = text };
            check((await PutAsync($"{Log}/key", null, Key(1, mine))).Status == 401 && (await PutAsync($"{Log}/key", stranger, Key(1, mine))).Status == 404 && (await PutAsync($"{Log}/key", reader, Key(1, mine))).Status == 403,
                "key: only who writes makes it");
            check((await PutAsync($"{Log}/key", author, Key(2, mine))).Verdict == "epoch" && (await PutAsync($"{Log}/key", author, Key(1, "AAAA"))).Status == 400, "key: only for the present epoch, only a seal");
            var first = await PutAsync($"{Log}/key", author, Key(1, mine));
            var second = await PutAsync($"{Log}/key", writer, Key(1, Base64Url.Encode(Crypto.Seal(k1, ReviewStore.KeyAad(orbis, 1), [.. r2, .. r2]))));
            check(first.Json.GetProperty("created").GetBoolean() && !second.Json.GetProperty("created").GetBoolean() && second.Json.GetProperty("sealed").GetString() == mine, "key: the first one stays, the second browser gets it back");
            var given = Base64Url.Decode((await GetAsync(Log, reader)).List("keys")[0].GetProperty("sealed").GetString()!);
            var got = Crypto.Open(k1, ReviewStore.KeyAad(orbis, 1), given);
            check(got.Take(32).SequenceEqual(r1) && got.Length == 64, "key: a reader of the area opens it");

            /* A key that opens for nobody is replaced by a leader who names it, and only then. */
            var other = $"/workspace/library/{basis}/review/key";
            string Sealed(byte[] r) => Base64Url.Encode(Crypto.Seal(k1, ReviewStore.KeyAad(basis, 1), [.. r, .. r]));
            var (lost, fresh, late) = (Sealed(r1), Sealed(r2), Sealed(r2));
            await PutAsync(other, writer, Key(1, lost));
            var byWriter = await PutAsync(other, writer, new { epoch = 1, @sealed = fresh, replaces = lost });
            var replaced = await PutAsync(other, author, new { epoch = 1, @sealed = fresh, replaces = lost });
            var tooLate = await PutAsync(other, author, new { epoch = 1, @sealed = late, replaces = lost });
            check(byWriter.Status == 403 && replaced.Json.GetProperty("created").GetBoolean() && !tooLate.Json.GetProperty("created").GetBoolean() && tooLate.Json.GetProperty("sealed").GetString() == fresh, "key: a lost one is replaced by a leader who names it; the second leader gets the first one's");
            check((await PutAsync(other, author, new { epoch = 2, @sealed = late, replaces = fresh })).Verdict == "epoch", "key: also then only for the present epoch");
        }

        private static byte[] SealNote(byte[] key, Guid library, Guid id, object record) => Crypto.Seal(key, ReviewStore.NoteAad(library, id), JsonSerializer.SerializeToUtf8Bytes(record));

        private Task<Reply> NoteAsync(Actor? who, byte[] key, int epoch, object record, Guid? named = null)
        {
            var id = named ?? Guid.NewGuid();
            return PostAsync($"{Log}/notes", who, new { id = id.ToString(), epoch, @sealed = Base64Url.Encode(SealNote(key, orbis, id, record)) });
        }

        private static object Check(string target, string print, string result = "good", string text = "zz") =>
            new { v = 1, kind = "check", targets = new[] { target }, result, text, by = new { name = "Ala" }, prints = new Dictionary<string, string> { [target] = print } };

        private async Task RecordsAsync()
        {
            var secret = $"Zażółć {stamp}";
            var id = Guid.NewGuid();
            check((await NoteAsync(null, r1, 1, Check(Towers(1), "p1"))).Status == 401 && (await NoteAsync(stranger, r1, 1, Check(Towers(1), "p1"))).Status == 404 && (await NoteAsync(reader, r1, 1, Check(Towers(1), "p1"))).Status == 403, "records: only who writes adds one");
            check((await NoteAsync(author, r1, 1, Check(Towers(1), "p1", "good", secret), id)).Status == 200, "records: a person adds one");
            check((await NoteAsync(author, r1, 1, Check(Towers(1), "p1"), id)).Verdict == "twice" && (await NoteAsync(author, r1, 2, Check(Towers(1), "p1"))).Verdict == "epoch", "records: never over one that is there, only under the present epoch");
            for (var i = 0; i < 4; i++) await NoteAsync(writer, r1, 1, new { v = 1, kind = "message", text = $"m{i}", by = new { name = "Ola" } });
            var page = await GetAsync($"{Log}?limit=3", reader);
            var rest = await GetAsync($"{Log}?limit=3&before={page.Json.GetProperty("next").GetInt64()}", reader);
            check(page.List("notes").Count == 3 && rest.List("notes").Count == 2 && rest.Json.GetProperty("next").ValueKind == JsonValueKind.Null && rest.List("notes")[1].GetProperty("id").GetString() == Ids.ToText(id), "records: in pages, the newest first");
            var row = rest.List("notes")[1];
            check(row.GetProperty("actor").GetString() == "human" && row.GetProperty("roleId").GetString() == Ids.ToText(author.Person)
                && Encoding.UTF8.GetString(Crypto.Open(r1, ReviewStore.NoteAad(orbis, id), Base64Url.Decode(row.GetProperty("sealed").GetString()!))).Contains(stamp, StringComparison.Ordinal), "records: the service says who, the seal says what");
            check((await GetAsync(Log, stranger)).Status == 404 && (await GetAsync(Log, null)).Status == 401, "records: nobody outside the area reads the log");
            await ExecAsync("UPDATE app.area SET public_level = N'read' WHERE id = @a; UPDATE app.area_epoch SET key_public = @k WHERE area_id = @a;", ("@a", area), ("@k", k1));
            check((await GetAsync(Log, stranger)).Status == 404 && (await GetAsync(Log, null)).Status == 401, "records: not even when the area is public and its key open");
            await ExecAsync("UPDATE app.area SET public_level = N'none' WHERE id = @a; UPDATE app.area_epoch SET key_public = NULL WHERE area_id = @a;", ("@a", area));

            check(await RefusedAsync("UPDATE app.review_note SET sealed = 0x01 WHERE id = @id;", ("@id", id)) == "51680" && await RefusedAsync("DELETE FROM app.review_note WHERE id = @id;", ("@id", id)) == "51681"
                && await CountAsync("SELECT COUNT(*) FROM app.review_note WHERE library_id = @l;", ("@l", orbis)) == 5, "records: the database itself refuses to change or delete one");
            foreach (var method in new[] { HttpMethod.Delete, HttpMethod.Put, HttpMethod.Patch })
                check((await SendAsync(method, $"{Log}/notes/{id}", author)).Status is 404 or 405, $"records: there is no way to {method} one");
        }

        private string Slot(int n) => Base64Url.Encode(ReviewStore.SlotOf(r1, Towers(n)));
        private async Task<JsonElement> HoldAsync(Actor who, string action, int n) => (await PostAsync($"{Log}/holds", who, new { action, slots = new[] { Slot(n) } })).List("results")[0].Clone();
        private static bool Ok(JsonElement one) => one.GetProperty("ok").GetBoolean();

        private async Task HoldsAsync()
        {
            check((await PostAsync($"{Log}/holds", reader, new { action = "take", slots = new[] { Slot(1) } })).Status == 403 && (await PostAsync($"{Log}/holds", author, new { action = "steal", slots = new[] { Slot(1) } })).Status == 400
                && (await PostAsync($"{Log}/holds", author, new { action = "take", slots = new[] { "AAAA" } })).Status == 400, "reservations: only who writes, only known words, only whole slots");
            var asked = await Task.WhenAll(Enumerable.Range(0, 24).Select(i => HoldAsync(i % 2 == 0 ? author : writer, "take", 1)));
            check(asked.Count(Ok) == 1 && asked.Where(a => !Ok(a)).All(a => a.GetProperty("verdict").GetString() == "taken"), "reservations: of 24 at once exactly one gets it");
            var (holder, other) = asked.ToList().FindIndex(Ok) % 2 == 0 ? (author, writer) : (writer, author);
            var until = (DateTimeOffset)(await ScalarAsync("SELECT until FROM app.review_hold WHERE library_id = @l;", ("@l", orbis)))!;
            check(until > now.AddHours(47.9) && until < DateTimeOffset.UtcNow.AddHours(48.1), "reservations: 48 hours");
            check(!Ok(await HoldAsync(other, "prolong", 1)) && !Ok(await HoldAsync(other, "giveBack", 1)) && Ok(await HoldAsync(holder, "prolong", 1)) && Ok(await HoldAsync(holder, "waiting", 1)), "reservations: only the holder prolongs, gives back, says that a JSON waits");
            var row = (await GetAsync(Log, other)).List("holds")[0];
            check(row.GetProperty("state").GetString() == "waiting" && !row.GetProperty("mine").GetBoolean() && row.GetProperty("until").GetDateTimeOffset() > DateTimeOffset.UtcNow.AddDays(29.9), "reservations: waiting for 30 days");
            check(!Ok(await HoldAsync(other, "waiting", 9)) && !Ok(await HoldAsync(author, "imported", 9)) && await CountAsync("SELECT COUNT(*) FROM app.review_hold WHERE library_id = @l;", ("@l", orbis)) == 1, "reservations: what nobody holds can neither wait nor be imported");
            check(Ok(await HoldAsync(other, "imported", 1)) && (await GetAsync(Log, other)).List("holds")[0].GetProperty("state").GetString() == "imported" && Ok(await HoldAsync(other, "take", 1)), "reservations: who imports says so; imported work can be taken again");
            check(Ok(await HoldAsync(holder, "free", 1)) && (await GetAsync(Log, holder)).List("holds").Count == 0, "reservations: an author frees anything");
            await HoldAsync(author, "take", 1);
            await ExecAsync("UPDATE app.review_hold SET until = DATEADD(second, -1, SYSDATETIMEOFFSET()) WHERE library_id = @l;", ("@l", orbis));
            check((await GetAsync(Log, author)).List("holds").Count == 0 && !Ok(await HoldAsync(author, "prolong", 1)) && Ok(await HoldAsync(writer, "take", 1)), "reservations: what ran out is free");
            await HoldAsync(author, "free", 1);

            /* Seventy at once: the limit holds, because they stand in line. */
            var many = await Task.WhenAll(Enumerable.Range(100, 70).Select(n => HoldAsync(writer, "take", n)));
            check(many.Count(Ok) == ReviewStore.MaxOpenHolds && many.Where(m => !Ok(m)).All(m => m.GetProperty("verdict").GetString() == "tooMany"), "reservations: of 70 by one person at once exactly 50 are given");
            check(Ok(await HoldAsync(author, "take", 169)) || Ok(await HoldAsync(author, "take", 1)), "reservations: another person is not shut out by them");
            await ExecAsync("UPDATE app.review_hold SET until = DATEADD(day, -3, SYSDATETIMEOFFSET()) WHERE library_id = @l;", ("@l", orbis));
            await HoldAsync(author, "take", 1);
            check(await CountAsync("SELECT COUNT(*) FROM app.review_hold WHERE library_id = @l;", ("@l", orbis)) == 1, "reservations: what ended long ago is cleared away when somebody takes one");
            await HoldAsync(author, "free", 1);
            await ExecAsync("""
                INSERT INTO app.review_hold (library_id, slot, id, actor, role_id, state, until, created_at, changed_at)
                SELECT TOP (1203) @l, CONVERT(binary(32), HASHBYTES('SHA2_256', CONVERT(varchar(20), ROW_NUMBER() OVER (ORDER BY (SELECT 1))))), NEWID(), 'human', @r, 'imported', NULL, SYSDATETIMEOFFSET(), SYSDATETIMEOFFSET()
                FROM sys.all_columns a CROSS JOIN sys.all_columns b;
                """, ("@l", orbis), ("@r", author.Person));
            var (sizes, seen, after) = (new List<int>(), new HashSet<string>(), (string?)null);
            do
            {
                var pageOf = await GetAsync($"{Log}?limit=1{(after is null ? "" : $"&holdsAfter={after}")}", reader);
                sizes.Add(pageOf.List("holds").Count);
                foreach (var h in pageOf.List("holds")) seen.Add(h.GetProperty("slot").GetString()!);
                after = pageOf.Json.GetProperty("holdsNext").GetString();
            } while (after is not null && sizes.Count < 9);
            check(string.Join(",", sizes) == "500,500,203" && seen.Count == 1203 && (await GetAsync($"{Log}?holdsAfter=AAAA", reader)).Status == 400, "reservations: never more than 500 in one answer, and all of them in pages");
            await ExecAsync("DELETE FROM app.review_hold WHERE library_id = @l;", ("@l", orbis));
        }

        private (Guid Id, string Token) reviewing, readOnly;

        /// <summary>The snapshot of the layer as the browser builds it, small: two regions, four towers, one piece.</summary>
        private async Task SnapshotAsync()
        {
            if (words == Guid.Empty)
            {
                var elsewhere = await AreaAsync("words");
                await MemberAsync(author.Person, elsewhere, "admin");
                words = await LibraryAsync(author, elsewhere, "knowledge");
            }
            var piece = JsonSerializer.SerializeToUtf8Bytes(new { towers = Enumerable.Range(1, 4).Select(n => new { id = Towers(n), tower = new { name = $"t{n}", title = $"Wieża {n}", needs = Array.Empty<string>() } }) });
            var hash = Convert.ToHexString(SHA256.HashData(piece)).ToLowerInvariant();
            using var packed = new MemoryStream();
            using (var gz = new GZipStream(packed, CompressionLevel.Fastest, true)) gz.Write(piece);
            var put = await PutBytesAsync($"{PartPath(orbis)}/text/{hash}", author, Crypto.Seal(link.C, AiAccess.TextAad(orbis), packed.ToArray()));
            var doc = new
            {
                v = 2, library = Ids.ToText(orbis), name = "Świat", madeAt = "2026-12-29T00:00:00Z", kinds = Array.Empty<object>(), entries = Array.Empty<object>(),
                orbis = new
                {
                    v = 1, handle = "swiat", state = 7, head = new { version = 1, part = "orbis", collection = "swiat", state = 7 },
                    world = new { format = "recreatio/orbis-world", version = 1, part = "orbis", collection = "swiat", state = 7, world = new { title = "Świat", language = "pl" } },
                    regions = new[] { new { id = "zz:100", name = "r1", title = "Pierwszy", json = new { name = "r1", title = "Pierwszy" } }, new { id = "zz:101", name = "r2", title = "Drugi", json = new { name = "r2", title = "Drugi" } } },
                    towers = Enumerable.Range(1, 4).Select(n => new { id = Towers(n), name = $"t{n}", title = $"Wieża {n}", region = n < 4 ? "r1" : "r2", print = $"p{n}", piece = hash }),
                    @base = new { library = Guid.NewGuid().ToString(), handle = "podstawa", title = "Podstawa" }, buildsOn = new[] { new { id = "yy:1", name = "podstawa:x", title = "X", kind = "tower" } }
                }
            };
            var up = await PutBytesAsync($"{PartPath(orbis)}?mark={Uri.EscapeDataString((await MarkAsync(orbis)) + ":f1")}&entries=4", author, Crypto.Seal(link.C, AiAccess.SnapshotAad(orbis), Gzip(doc)));
            var entry = Guid.NewGuid();
            var baza = new { v = 2, library = Ids.ToText(basis), name = "Baza", madeAt = "2026-12-29T00:00:00Z", kinds = Array.Empty<object>(), entries = new[] { new { id = entry, kind = "fact", title = "Fakt", data = new { text = "raz dwa" } } } };
            var also = await PutBytesAsync($"{PartPath(basis)}?mark={Uri.EscapeDataString((await MarkAsync(basis)) + ":f1")}&entries=1", author, Crypto.Seal(link.C, AiAccess.SnapshotAad(basis), Gzip(baza)));
            if (put.Status != 200 || up.Status != 200 || also.Status != 200) throw new InvalidOperationException($"setup: no snapshot: {put.Body} {up.Body} {also.Body}");
        }

        private async Task<string> MarkAsync(Guid library)
        {
            var parts = (await GetAsync($"/workspace/area/{area}/ai-access", author)).List("accesses").First(a => a.GetProperty("id").GetString() == Ids.ToText(link.Id)).GetProperty("parts").EnumerateArray();
            return parts.First(p => p.GetProperty("libraryId").GetString() == Ids.ToText(library)).GetProperty("mark").GetString()!;
        }

        /// <summary>The collection the towers build on; it lies in another area, which only the author reads.</summary>
        private Guid words;
        private async Task<string> WordsMarkAsync() => (await GetAsync($"/workspace/library/marks?ids={words}", author)).Json.GetProperty("marks").GetProperty(Ids.ToText(words)).GetString()!;

        /// <summary>As the browser does it: the marks first, then the part, with what it rests on sealed in front.</summary>
        private async Task<Reply> UploadReviewAsync(int epoch, byte[] slotKey, string print1 = "p1", string lexiconPrint = "l1", params (int Epoch, byte[] Key)[] keys)
        {
            var rests = new Dictionary<string, string> { [Ids.ToText(words)] = await WordsMarkAsync() };
            var digest = Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(string.Join("\n", rests.Select(r => $"{r.Key}={r.Value}")))))[..16].ToLowerInvariant();
            var part = new
            {
                v = 1, library = Ids.ToText(orbis), name = "Świat", madeAt = "2026-12-29T00:00:00Z", state = 7, slotKey = Base64Url.Encode(slotKey),
                keys = keys.Select(k => new { epoch = k.Epoch, key = Base64Url.Encode(k.Key) }),
                targets = Enumerable.Range(1, 4).Select(n => new { id = Towers(n), name = $"t{n}", title = $"Wieża {n}", @in = "r1", print = n == 1 ? print1 : $"p{n}", rests = n < 3 ? new[] { Ids.ToText(lexicon) } : [] }),
                others = new Dictionary<string, object> { [Ids.ToText(lexicon)] = new { name = "bezwładność", print = lexiconPrint } },
                rests
            };
            var front = Crypto.Seal(link.C, Aad.Create("ai", "review_rests", orbis, Field.ReviewPart, 1), JsonSerializer.SerializeToUtf8Bytes(rests));
            return await PutBytesAsync($"{PartPath(orbis)}/review?mark={Uri.EscapeDataString($"{await MarkAsync(orbis)}:e{epoch}:r{digest}:f1")}&rests={front.Length}", author, [.. front, .. Crypto.Seal(link.C, ReviewStore.PartAad(orbis), Gzip(part))]);
        }

        private async Task RightAsync()
        {
            await SnapshotAsync();
            readOnly = await ConnectAsync(author, "Reader", (link.Id, link.Secret));
            reviewing = await ConnectAsync(author, "Checker", (link.Id, link.Secret));
            var links = await LinkAsync(author, area, basis);
            var onlyBase = await ConnectAsync(author, "Base", (links.Id, links.Secret));
            await SameAsBeforeAsync(onlyBase.Token, links.Secret);
            check(NamesIn(await ToolsAsync(readOnly.Token)).SequenceEqual([.. OldNames, "get_orbis", "get_orbis_names", "get_orbis_checks"]), "tools: a link that shows a layer adds the three of Orbis, behind all others");

            var unknown = (await CallAsync(readOnly.Token, "zz_nothing", new { })).Error.Replace("zz_nothing", "X");
            var hidden = (await CallAsync(readOnly.Token, "review_read", new { })).Error.Replace("review_read", "X");
            check(unknown == hidden && unknown.Length > 0, $"right: without it a review tool does not exist ({hidden})");
            check((await UploadReviewAsync(1, r1, keys: (1, r1))).Status == 409 && await CountAsync("SELECT COUNT(*) FROM app.ai_access_part WHERE access_id = @a AND review_sealed IS NOT NULL;", ("@a", link.Id)) == 0,
                "right: for a link without it no review key is taken in");
            check(!(await GetAsync("/workspace/ai-connections", author)).List("connections").Any(c => c.GetProperty("areas").EnumerateArray().Any(a => a.GetProperty("mayReview").GetBoolean())), "right: off for every connection");

            var toggle = $"/workspace/ai-connections/{reviewing.Id}/links/{link.Id}/review";
            check((await PostAsync(toggle, writer, new { allowed = true })).Status == 404 && (await PostAsync(toggle, null, new { allowed = true })).Status == 401 && (await PostAsync(toggle, author, new { allowed = true })).Status == 200, "right: only the owner of the connection gives it");
            check((await UploadReviewAsync(1, r1, keys: (1, r1))).Status == 200, "right: then an author's browser brings what the assistant needs");
            var wrong = await PutBytesAsync($"{PartPath(orbis)}/review?mark=x:f1", author, Crypto.Seal(r2, ReviewStore.PartAad(orbis), Gzip(new { v = 1 })));
            check(wrong.Status == 400, "right: only under the key of this link");
            var names = NamesIn(await ToolsAsync(reviewing.Token));
            check(names.SequenceEqual([.. OldNames, "get_orbis", "get_orbis_names", "get_orbis_checks", "review_read", "review_take", "review_record", "review_message"]), "right: now the assistant has the four tools, behind all others");
            check(NamesIn(await ToolsAsync(readOnly.Token)).Count == names.Count - 4 && NamesIn(await ToolsAsync(onlyBase.Token)).SequenceEqual(OldNames), "right: the other connections over the same link have none, and their list is unchanged");
            check((await CallAsync(readOnly.Token, "review_read", new { })).Error.Replace("review_read", "X") == unknown, "right: nor do the tools answer them");
            var overview = (await CallAsync(reviewing.Token, "get_access_overview", new { })).Data!.Value.GetProperty("areas")[0].GetProperty("permissions").ToString();
            var plainView = (await CallAsync(readOnly.Token, "get_access_overview", new { })).Data!.Value.GetProperty("areas")[0].GetProperty("permissions").ToString();
            check(overview == "[\"read\",\"review\"]" && plainView == "[\"read\"]", "right: the overview says so");
        }

        /// <summary>What was added on purpose to what the commit before said: where, and the words. Everything else must be equal.</summary>
        private static readonly (string Tool, string Added)[] Added =
        [
            ("check_import", "orbis-world, orbis-region, orbis-tower, orbis-filter, orbis-story, "),
            ("check_import", "; for orbis-region, orbis-tower, orbis-filter and orbis-story: the Orbis world it goes into, so that the language and the other towers of that world are known"),
            ("check_import", "; for an Orbis document also which things outside it could not be checked"),
            ("list_import_formats", "an Orbis world with its regions and towers, "),
            ("get_import_format", "orbis-world, orbis-region, orbis-tower, orbis-filter, orbis-story, guide-orbis, ")
        ];

        /// <summary>Renamed on purpose, 2026-12-29: people read "grupa", never "obszar". Exactly this title of exactly this tool.</summary>
        private static readonly (string Tool, string Now, string Then) Renamed = ("get_access_overview", "Udostępnione grupy", "Udostępnione obszary");

        /// <summary>The same renaming in two sentences: with the old words they must be the ones of the commit before.</summary>
        private static string OldWords(string said) => said
            .Replace("w mojej własnej grupie", "w moim własnym obszarze", StringComparison.Ordinal)
            .Replace("nie prowadzi już grupy", "nie prowadzi już obszaru", StringComparison.Ordinal);

        private static void RenameBack(JsonNode tool, List<string> different)
        {
            var places = new[] { tool, tool["annotations"] }.Where(x => x?["title"]?.GetValue<string>() == Renamed.Now).ToList();
            if (places.Count == 0) different.Add($"{Renamed.Tool}: the new title is not there");
            foreach (var place in places) place!["title"] = Renamed.Then;
        }

        /// <summary>
        /// AGAINST THE COMMIT BEFORE (<c>403d21ef3</c>): names, order, titles, descriptions, schemas and annotations of its tools, its instructions and its answers
        /// to calls that fail, kept in a file its own build wrote. Not against what the present code makes by itself.
        /// </summary>
        private async Task SameAsBeforeAsync(params string[] tokens)
        {
            foreach (var token in tokens)
            {
                var now = JsonNode.Parse(await ToolsAsync(token))!["result"]!["tools"]!.AsArray();
                var then = JsonNode.Parse(Before.GetProperty("tools").GetRawText())!.AsArray();
                var different = new List<string>();
                for (var i = 0; i < Math.Max(now.Count, then.Count); i++)
                {
                    var (a, b) = (i < then.Count ? then[i] : null, i < now.Count ? now[i] : null);
                    var name = (a ?? b)!["name"]!.GetValue<string>();
                    var text = b?.ToJsonString() ?? "null";
                    foreach (var (tool, added) in Added.Where(x => x.Tool == name))
                        if (text.Split(added).Length == 2) text = text.Replace(added, "", StringComparison.Ordinal); else different.Add($"{name}: what was to be added is not there once");
                    var renamed = JsonNode.Parse(text);
                    if (name == Renamed.Tool && renamed is not null) RenameBack(renamed, different);
                    if (!JsonNode.DeepEquals(a, renamed)) different.Add(name);
                }
                check(then.Count == 36 && different.Count == 0, $"tools: all 36 of the commit before, in its order, with its words and schemas; only the named additions {string.Join(", ", different)}");
            }

            var said = JsonNode.Parse(await RpcAsync(http!, tokens[0], "initialize", new { protocolVersion = "2025-06-18", capabilities = new { }, clientInfo = new { name = "zz", version = "1" } }))!["result"]!["instructions"]!.GetValue<string>();
            said = OldWords(said);
            var orbisWords = Regex.Matches(said, "Orbis is a separate, newer kind of learning world .*? one region, tower or story at a time\\. ");
            var without = orbisWords.Count == 1 ? said.Replace(orbisWords[0].Value, "", StringComparison.Ordinal) : said;
            check(without.Split("an Orbis world, ").Length == 2 && without.Replace("an Orbis world, ", "", StringComparison.Ordinal) == Before.GetProperty("instructions").GetString(), "instructions: those of the commit before, one paragraph and three words added");

            foreach (var one in Before.GetProperty("answers").EnumerateArray())
            {
                var then = JsonNode.Parse(one.GetProperty("answer").GetRawText());
                var now = JsonNode.Parse(await RpcAsync(plainHttp!, null, "tools/call", new { name = one.GetProperty("tool").GetString(), arguments = one.GetProperty("arguments") }));
                var text = now?["result"]?["content"]?[0]?["text"];
                /* An unexpected fault also names the number to find it by. */
                if (text is not null) now!["result"]!["content"]![0]!["text"] = OldWords(Regex.Replace(text.GetValue<string>(), " Trace: [0-9a-f]{12}$", ""));
                check(JsonNode.DeepEquals(then, now), $"answers: {one.GetProperty("tool").GetString()} fails in the words of the commit before");
            }
        }

        /// <summary>Do these bytes lie anywhere in what 0126–0168 store?</summary>
        private async Task<bool> LiesOpenAsync(byte[] secret)
        {
            foreach (var (table, column) in new[]
            {
                ("review_key", "sealed"), ("review_note", "sealed"), ("review_hold", "slot"), ("ai_access_part", "review_sealed"), ("ai_access_part", "snapshot"), ("ai_access", "key_sealed"), ("ai_access", "key_wrapped"), ("ai_access", "key_before"), ("ai_access_part", "review_rests"),
                ("ai_access", "token_sealed"), ("ai_access", "key_id"), ("ai_access_text", "blob"), ("ai_mcp_link", "secret_wrapped"), ("ai_mcp_connection", "private_sealed"), ("ai_mcp_connection", "public_key"), ("ai_oauth_grant", "secrets_sealed")
            })
                foreach (var form in new[] { secret, Encoding.UTF8.GetBytes(Base64Url.Encode(secret)) })
                    if (await CountAsync($"SELECT COUNT(*) FROM app.{table} WHERE CHARINDEX(@s, {column}) > 0;", ("@s", form)) > 0) return true;
            return false;
        }

        private async Task AssistantAsync()
        {
            var read = (await CallAsync(reviewing.Token, "review_read", new { filter = "all" })).Data!.Value;
            var items = read.GetProperty("targets").EnumerateArray().ToList();
            check(items.Count == 4 && items[0].GetProperty("check").GetString() == "checked" && items[0].GetProperty("lastByPerson").GetProperty("by").GetString() == "Ala" && items[0].GetProperty("lastByAssistant").ValueKind == JsonValueKind.Null
                && items.Skip(1).All(i => i.GetProperty("check").GetString() == "never"), "review_read: what a person checked, what nobody did");
            var needs = (await CallAsync(reviewing.Token, "review_read", new { })).Data!.Value;
            check(needs.GetProperty("total").GetInt32() == 3 && needs.GetProperty("records").GetArrayLength() == 5 && needs.GetProperty("records")[4].GetProperty("from").GetString() == "person", "review_read: what needs checking, and the records");

            /* People and assistants ask for the same target at once: the same slot, one winner. */
            var second = await ConnectAsync(author, "Second", (link.Id, link.Secret));
            await PostAsync($"/workspace/ai-connections/{second.Id}/links/{link.Id}/review", author, new { allowed = true });
            async Task<bool> ByAi(string token) => (await CallAsync(token, "review_take", new { action = "take", targets = new[] { "t2" } })).Data!.Value.GetProperty("results")[0].GetProperty("ok").GetBoolean();
            async Task<bool> ByPerson() => Ok(await HoldAsync(writer, "take", 2));
            var race = await Task.WhenAll(Enumerable.Range(0, 15).Select(i => (i % 3) switch { 0 => ByAi(reviewing.Token), 1 => ByAi(second.Token), _ => ByPerson() }));
            check(race.Count(x => x) == 1, "review_take: of two assistants and a person at once exactly one gets the target");
            await HoldAsync(author, "free", 2);

            var took = (await CallAsync(reviewing.Token, "review_take", new { action = "take", targets = new[] { "t2", Towers(3) } })).Data!.Value.GetProperty("results").EnumerateArray().Select(r => r.GetProperty("hold").GetString()!).ToArray();
            var foreign = (await CallAsync(second.Token, "review_take", new { action = "give_back", holds = took })).Data!.Value.GetProperty("results").EnumerateArray().Any(r => r.GetProperty("ok").GetBoolean());
            var seen = (await CallAsync(reviewing.Token, "review_read", new { filter = "taken" })).Data!.Value;
            check(!foreign && seen.GetProperty("total").GetInt32() == 2 && !took.Any(t => seen.ToString().Contains(t, StringComparison.Ordinal)), "review_take: another connection cannot give it back, and the ticket is shown only once");
            check((await CallAsync(reviewing.Token, "review_take", new { action = "take", targets = new[] { "t2" } })).Data!.Value.GetProperty("results")[0].GetProperty("ok").GetBoolean() == false, "review_take: nor does the same connection get it twice");

            var stale = await CallAsync(reviewing.Token, "review_record", new { targets = new[] { "t2" }, result = "good", text = "ok", prints = new Dictionary<string, string> { [Towers(2)] = "old" } });
            check(stale.Error.Contains("changed", StringComparison.Ordinal), "review_record: refused when the content is another one than was read");
            async Task<string> Record(string result, string[] targets, params int[] with) =>
                (await CallAsync(reviewing.Token, "review_record", new { targets, result, text = "zz", prints = with.ToDictionary(Towers, n => $"p{n}") })).Error;
            var refused = new[] { await Record("good", ["t3"]), await Record("changes", ["t3", "t4"], 3), await Record("problem", ["t3"], 4) };
            check(refused.All(e => e.Contains("prints: ", StringComparison.Ordinal)) && refused[1].Contains("t4", StringComparison.Ordinal) && !refused[1].Contains("t3", StringComparison.Ordinal), "review_record: good, changes and problem need the fingerprint of every target");
            check(await Record("open", ["t3"]) == "", "review_record: a check that was not finished needs none");
            var recorded = (await CallAsync(reviewing.Token, "review_record", new { targets = new[] { "t2" }, result = "changes", text = $"Sprawdzone {stamp}", model = "m-1", prints = new Dictionary<string, string> { [Towers(2)] = "p2" }, holds = new[] { took[0] }, after = "waiting" })).Data!.Value;
            var log = await GetAsync(Log, reader);
            var note = log.List("notes")[0];
            var record = JsonDocument.Parse(Crypto.Open(r1, ReviewStore.NoteAad(orbis, Guid.Parse(note.GetProperty("id").GetString()!)), Base64Url.Decode(note.GetProperty("sealed").GetString()!))).RootElement;
            check(recorded.GetProperty("holds")[0].GetProperty("ok").GetBoolean() && note.GetProperty("actor").GetString() == "ai" && record.GetProperty("by").GetProperty("name").GetString() == "Checker"
                && record.GetProperty("prints").GetProperty(Ids.ToText(lexicon)).GetString() == "l1" && record.GetProperty("state").GetInt32() == 7 && record.GetProperty("text").GetString()!.Contains(stamp, StringComparison.Ordinal),
                "review_record: sealed for the people of the area, with the prints of the target and of what it builds on, under the name of its connection");
            check(log.List("holds").Any(h => h.GetProperty("state").GetString() == "waiting" && h.GetProperty("client").GetString() == "Checker"), "review_record: the JSON waits for the author");
            var message = (await CallAsync(second.Token, "review_message", new { text = "Pytanie", to = recorded.GetProperty("id").GetString() })).Data!.Value;
            check(message.GetProperty("id").GetString() is not null && (await CallAsync(second.Token, "review_message", new { text = "x", to = Guid.NewGuid().ToString() })).Error.Contains("not_found: ", StringComparison.Ordinal), "review_message: an answer to a record that is there");
            /* The layer changed and only the review part was made anew: what the assistant read is not what the fingerprints say. */
            async Task Touch(Guid library) => await ExecAsync("INSERT INTO app.library_entry (id, library_id, kind, epoch, sealed, version, created_at, updated_at) VALUES (NEWID(), @l, N'zz', 1, @b, 1, SYSDATETIMEOFFSET(), SYSDATETIMEOFFSET());", ("@l", library), ("@b", Blob));
            await Touch(orbis);
            var behind = await Record("good", ["t3"], 3);
            await UploadReviewAsync(1, r1, keys: (1, r1));
            var apart = await Record("good", ["t3"], 3);
            var told = (await CallAsync(reviewing.Token, "review_read", new { })).Data!.Value;
            check(behind == "" && apart.Contains("not_ready: ", StringComparison.Ordinal) && !told.GetProperty("collections")[0].GetProperty("current").GetBoolean() && await Record("open", ["t3"], 3) == "", "review_record: refused when snapshot and fingerprints are of different states");
            await SnapshotAsync();
            check(await Record("good", ["t3"], 3) == "", "review_record: taken again when both are of one state");

            /* Somebody wrote in the Lexicon the towers build on, in another area. */
            async Task<bool> Current() => (await CallAsync(reviewing.Token, "review_read", new { })).Data!.Value.GetProperty("collections")[0].GetProperty("current").GetBoolean();
            var (wasMark, was) = (await WordsMarkAsync(), await Current());
            await Touch(words);
            check(was && !await Current() && await WordsMarkAsync() != wasMark, "Lexicon: a change there says at once that the fingerprints are old");
            var strange = (await GetAsync($"/workspace/library/marks?ids={words},{orbis}", reader)).Json.GetProperty("marks");
            check(!strange.TryGetProperty(Ids.ToText(words), out _) && strange.TryGetProperty(Ids.ToText(orbis), out _) && (await GetAsync($"/workspace/library/marks?ids={words}", null)).Status == 401, "Lexicon: its mark is told only to who reads it");
            await UploadReviewAsync(1, r1, keys: (1, r1));
            var parts = (await GetAsync($"/workspace/area/{area}/ai-access", author)).List("accesses").First(a => a.GetProperty("id").GetString() == Ids.ToText(link.Id)).GetProperty("parts").EnumerateArray().First(p => p.GetProperty("libraryId").GetString() == Ids.ToText(orbis));
            check(await Current() && parts.GetProperty("reviewRests").GetString() is { Length: > 40 } && !await LiesOpenAsync(Encoding.UTF8.GetBytes(Ids.ToText(words))), "Lexicon: with the new part it is current again; what rests on what lies sealed");
            check((await CallAsync(reviewing.Token, "review_record", new { targets = new[] { "t2" }, result = "fine", text = "x" })).Error.Contains("result: ", StringComparison.Ordinal)
                && (await CallAsync(reviewing.Token, "review_record", new { targets = new[] { "nope" }, result = "good", text = "x" })).Error.Contains("not_found: ", StringComparison.Ordinal)
                && (await CallAsync(reviewing.Token, "review_message", new { text = new string('x', 8001) })).Error.Contains("too_long: ", StringComparison.Ordinal), "tools: every refusal says why");

            /* Only a Lexicon entry changed. */
            await UploadReviewAsync(1, r1, lexiconPrint: "l2", keys: (1, r1));
            var after = (await CallAsync(reviewing.Token, "review_read", new { target = "t2" })).Data!.Value.GetProperty("targets")[0];
            check(after.GetProperty("check").GetString() == "changed" && after.GetProperty("changed")[0].GetString() == "bezwładność" && !after.GetProperty("lastByAssistant").GetProperty("stillHolds").GetBoolean(), "review_read: a changed Lexicon entry makes the tower due, by name");
            await UploadReviewAsync(1, r1, print1: "p9", keys: (1, r1));
            check((await CallAsync(reviewing.Token, "review_read", new { target = "t1" })).Data!.Value.GetProperty("targets")[0].GetProperty("changed")[0].GetString() == "itself", "review_read: a changed tower too");
            await UploadReviewAsync(1, r1, keys: (1, r1));

            check(!await LiesOpenAsync(r1) && !await LiesOpenAsync(link.C) && !await LiesOpenAsync(k1) && !await LiesOpenAsync(Encoding.UTF8.GetBytes(stamp)), "the database holds neither C nor R, nor the area key, nor a word of a record");
            await ExecAsync("INSERT INTO app.ai_access_text (access_id, library_id, hash, blob, size) VALUES (@a, @l, @h, @b, 1);", ("@a", link.Id), ("@l", basis), ("@h", new string('0', 64)), ("@b", (byte[])[.. Blob, .. r1]));
            check(await LiesOpenAsync(r1), "and this check would find them");
            await ExecAsync("DELETE FROM app.ai_access_text WHERE hash = @h AND library_id = @l;", ("@h", new string('0', 64)), ("@l", basis));

            /* Taken back from both: the keys are gone at once, although nobody opened anything. */
            async Task<int> Parts() => await CountAsync("SELECT COUNT(*) FROM app.ai_access_part WHERE access_id = @a AND review_sealed IS NOT NULL;", ("@a", link.Id));
            await PostAsync($"/workspace/ai-connections/{second.Id}/links/{link.Id}/review", author, new { allowed = false });
            var still = await Parts();
            await PostAsync($"/workspace/ai-connections/{reviewing.Id}/links/{link.Id}/review", author, new { allowed = false });
            check(still == 1 && await Parts() == 0, "right: the last one taken back deletes the keys of the link");
            check((await CallAsync(reviewing.Token, "review_message", new { text = "x" })).Error.Length > 0 && !NamesIn(await ToolsAsync(reviewing.Token)).Contains("review_read"), "right: and the tools are gone at the next call");
            await PostAsync($"/workspace/ai-connections/{second.Id}/links/{link.Id}/review", author, new { allowed = true });
            await UploadReviewAsync(1, r1, keys: (1, r1));
            await SendAsync(HttpMethod.Delete, $"/workspace/ai-connections/{second.Id}", author);
            check(await Parts() == 0, "right: a connection that is revoked takes the keys along");
            await PostAsync($"/workspace/ai-connections/{reviewing.Id}/links/{link.Id}/review", author, new { allowed = true });
            await UploadReviewAsync(1, r1, keys: (1, r1));
        }

        private async Task OrbisAsync()
        {
            var list = (await CallAsync(readOnly.Token, "list_collections", new { })).Data!.Value.GetProperty("collections").EnumerateArray().First(c => c.GetProperty("part").GetString() == "orbis");
            check(list.GetProperty("entries").GetInt32() == 4 && list.GetProperty("ready").GetBoolean() && list.GetProperty("name").GetString() == "Świat" && list.GetProperty("snapshotCurrent").GetBoolean(), "Orbis: listed among the collections, with its towers");
            var world = (await CallAsync(readOnly.Token, "get_orbis", new { })).Data!.Value;
            check(world.GetProperty("document").GetProperty("format").GetString() == "recreatio/orbis-world" && world.GetProperty("regions").GetArrayLength() == 2 && world.GetProperty("regions")[0].GetProperty("towers").GetInt32() == 3
                && world.GetProperty("base").GetProperty("handle").GetString() == "podstawa" && world.GetProperty("base").GetProperty("collectionId").ValueKind == JsonValueKind.Null && world.GetProperty("buildsOn").GetArrayLength() == 1, "get_orbis: the world, its regions, its base only by name");
            var region = (await CallAsync(readOnly.Token, "get_orbis", new { region = "r1", limit = 2 })).Data!.Value;
            var next = (await CallAsync(readOnly.Token, "get_orbis", new { region = "r1", limit = 2, offset = region.GetProperty("nextOffset").GetInt32() })).Data!.Value;
            var doc = region.GetProperty("document");
            check(string.Join(",", doc.EnumerateObject().Select(p => p.Name)) == "format,version,part,collection,state,region,towers" && doc.GetProperty("format").GetString() == "recreatio/orbis-region" && doc.GetProperty("towers").GetArrayLength() == 2
                && next.GetProperty("document").GetProperty("towers")[0].GetProperty("name").GetString() == "t3" && next.GetProperty("nextOffset").ValueKind == JsonValueKind.Null, "get_orbis: a region as the author's JSON, in pages");
            var tower = (await CallAsync(readOnly.Token, "get_orbis", new { tower = "t4", collection = "swiat" })).Data!.Value;
            check(tower.GetProperty("document").GetProperty("tower").GetProperty("title").GetString() == "Wieża 4" && tower.GetProperty("document").GetProperty("region").GetString() == "r2" && tower.GetProperty("towers")[0].GetProperty("print").GetString() == "p4", "get_orbis: a tower with its fingerprint");
            check((await CallAsync(readOnly.Token, "get_orbis", new { find = "wieza 2" })).Data!.Value.GetProperty("total").GetInt32() == 1 && (await CallAsync(readOnly.Token, "get_orbis", new { tower = "zz" })).Error.Contains("not_found: ", StringComparison.Ordinal), "get_orbis: found by words; what is not there is said");
            var names = (await CallAsync(readOnly.Token, "get_orbis_names", new { limit = 3 })).Data!.Value;
            check(names.GetProperty("total").GetInt32() == 4 && names.GetProperty("towers").GetArrayLength() == 3 && names.GetProperty("nextOffset").GetInt32() == 3, "get_orbis_names: over the wire, in pages");
            var open = (await CallAsync(readOnly.Token, "get_orbis_checks", new { })).Data!.Value;
            check(open.GetProperty("total").GetInt32() == 2 && open.GetProperty("regions").GetArrayLength() == 2, "get_orbis_checks: over the wire, per region");
            /* Who has no Orbis world in their connection hears of none: the three tools are not there, and the answer does not name it. */
            var bare = await ConnectAsync(author, "Bare", await BareAsync());
            foreach (var tool in new[] { "get_orbis", "get_orbis_names", "get_orbis_checks" })
            {
                var error = (await CallAsync(bare.Token, tool, new { collection = orbis.ToString() })).Error;
                check(!NamesIn(await ToolsAsync(bare.Token)).Contains(tool) && error.Length > 0 && !error.Contains("Świat", StringComparison.Ordinal) && !error.Contains("swiat", StringComparison.Ordinal), $"{tool}: without access it does not exist and names nothing");
            }
            var listed = (await CallAsync(bare.Token, "list_collections", new { })).Data!.Value.ToString();
            check(!listed.Contains("Świat", StringComparison.Ordinal), "without access: the world is not listed");
            var found = (await CallAsync(readOnly.Token, "search_entries", new { query = "raz" })).Data!.Value;
            check(found.GetProperty("total").GetInt32() == 1, "Orbis: the present tools read the other collections as before");
        }

        /// <summary>A link of the same author that shows only the knowledge base.</summary>
        private async Task<(Guid, string)> BareAsync() { var l = await LinkAsync(author, area, basis); return (l.Id, l.Secret); }

        private async Task LeavingAsync()
        {
            /* The writer leaves: the area gets a new key K2, which they do not get. */
            await ExecAsync("""
                UPDATE app.certificate SET revoked_at = SYSDATETIMEOFFSET() WHERE subject_role_id = @who AND scope_id = @area;
                INSERT INTO app.area_epoch (area_id, epoch, reason, created_at) VALUES (@area, 2, N'member_left', @now);
                UPDATE app.area SET current_epoch = 2 WHERE id = @area;
                """, ("@who", writer.Person), ("@area", area), ("@now", now));
            const string waits = "waits until a leader opens the app";
            var tried = new[]
            {
                (await CallAsync(reviewing.Token, "review_message", new { text = "x" })).Error, (await CallAsync(reviewing.Token, "review_record", new { targets = new[] { "t2" }, result = "open", text = "x" })).Error,
                (await CallAsync(reviewing.Token, "review_take", new { action = "take", targets = new[] { "t2" } })).Error, (await CallAsync(reviewing.Token, "review_read", new { collection = orbis.ToString() })).Error
            };
            var listed = (await CallAsync(reviewing.Token, "review_read", new { })).Data?.GetProperty("collections").ToString() ?? "";
            check(listed.Contains(waits, StringComparison.Ordinal) && !listed.Contains("\"ready\":true", StringComparison.Ordinal), $"leaving: the list of what can be reviewed says why nothing is ready");
            check(tried.All(e => e.Contains("not_ready: ", StringComparison.Ordinal) && e.Contains(waits, StringComparison.Ordinal)) && (await NoteAsync(author, r1, 1, Check(Towers(1), "p1"))).Verdict == "epoch",
                "leaving: from then on nothing of the log is opened or taken in under the old key C, and it says what it waits for");
            check((await NoteAsync(author, r2, 2, Check(Towers(1), "p1"))).Verdict == "noKey", "leaving: nor from people before the new key is there");
            await PutAsync($"{Log}/key", author, new { epoch = 2, @sealed = Base64Url.Encode(Crypto.Seal(k2, ReviewStore.KeyAad(orbis, 2), [.. r2, .. r1])) });

            /* C itself: who left knows it. Nothing new goes under it - no review part, no snapshot, no piece of a text. */
            var oldC = link.C;
            async Task<int> Bytes() => await CountAsync("SELECT CHECKSUM_AGG(CHECKSUM(CONVERT(varchar(64), HASHBYTES('SHA2_256', CONVERT(varbinary(8000), snapshot)), 2), mark, review_mark)) FROM app.ai_access_part WHERE access_id = @a;", ("@a", link.Id));
            var had = await Bytes();
            var part = await UploadReviewAsync(2, r1, keys: [(1, r1), (2, r2)]);
            var snapshot = await PutBytesAsync($"{PartPath(orbis)}?mark=9.9:f1&entries=4", author, Crypto.Seal(oldC, AiAccess.SnapshotAad(orbis), Gzip(new { v = 2 })));
            var piece = await PutBytesAsync($"{PartPath(orbis)}/text/{new string('a', 64)}", author, Crypto.Seal(oldC, AiAccess.TextAad(orbis), Gzip(new { x = 1 })));
            check(new[] { part, snapshot, piece }.All(r => r.Status == 409 && r.Verdict == "epoch") && had == await Bytes() && await CountAsync("SELECT COUNT(*) FROM app.ai_access_text WHERE hash = @h;", ("@h", new string('a', 64))) == 0,
                "leaving: the service takes neither review part nor snapshot nor text under the C they know");
            check((await CallAsync(reviewing.Token, "get_orbis", new { tower = "t1" })).Error == "", "leaving: what the assistant could read before it still reads");

            /* The bell of those who lead the area names it, so that their next opened app renews it (Notify.cs, renewals.waiting). */
            async Task<int> Due(Guid role)
            {
                await using var c = new SqlConnection(connectionString);
                await c.OpenAsync();
                return await CountAsync($"SELECT COUNT(*) FROM app.certificate m WHERE m.subject_role_id = @r AND m.scope_id = @a AND m.revoked_at IS NULL AND (1 = 0 {await AiAccess.DueKeysSqlAsync(c, "m", CancellationToken.None)});", ("@r", role), ("@a", area), ("@now", DateTimeOffset.UtcNow));
            }
            /* Only the one link this check renews; the others of the area would be named as well. */
            await ExecAsync("UPDATE app.ai_access SET epoch = 2 WHERE area_id = @a AND id <> @link;", ("@a", area), ("@link", link.Id));
            var due = (await Due(author.Person), await Due(reader.Person));

            /* A leader's browser makes a new C. The secret of the link stays. */
            var newC = RandomNumberGenerator.GetBytes(32);
            var renew = $"/workspace/area/{area}/ai-access/{link.Id}/renew";
            object With(string secret, int epoch, byte[] c, byte[] areaKey) => new
            {
                token = secret, epoch, keySealed = Base64Url.Encode(Crypto.Seal(areaKey, Aad.Create("ai", "access", link.Id, Field.AiAccessKey, 1), c)),
                tokenSealed = Base64Url.Encode(Crypto.Seal(areaKey, Aad.Create("ai", "access", link.Id, Field.AiAccessLink, 1), Encoding.UTF8.GetBytes(secret))),
                keyWrapped = Base64Url.Encode(Crypto.Seal(AiAccess.LinkKey(secret, link.Id), AiAccess.WrapAad(link.Id), c))
            };
            var body = With(link.Secret, 2, newC, k2);
            check((await PostAsync(renew, writer, body)).Status is 403 or 404 && (await PostAsync(renew, reader, body)).Status == 403 && (await PostAsync(renew, null, body)).Status == 401 && (await PostAsync(renew, author, With(Token.NewSecret(), 2, newC, k2))).Status == 404
                && !(await PostAsync(renew, author, With(link.Secret, 1, newC, k1))).Json.GetProperty("renewed").GetBoolean() && !(await PostAsync(renew, author, With(link.Secret, 3, newC, k2))).Json.GetProperty("renewed").GetBoolean(),
                "leaving: only a leader renews it, only with the link's own secret, only for the present epoch");
            var both = await Task.WhenAll(PostAsync(renew, author, body), PostAsync(renew, author, With(link.Secret, 2, RandomNumberGenerator.GetBytes(32), k2)));
            check(both.Count(r => r.Json.GetProperty("renewed").GetBoolean()) == 1, "leaving: of two leaders at once one renews");
            check(due == (1, 0) && await Due(author.Person) == 0, "leaving: the bell of who leads the area says so until it is done, of nobody else");
            if (!both[0].Json.GetProperty("renewed").GetBoolean())
            {
                /* The other one won: set it to the C known here, so that the checks below can seal with it. */
                await ExecAsync("UPDATE app.ai_access SET key_wrapped = @w, key_id = @k WHERE id = @id;", ("@id", link.Id), ("@w", Crypto.Seal(AiAccess.LinkKey(link.Secret, link.Id), AiAccess.WrapAad(link.Id), newC)), ("@k", Crypto.KeyId(newC)));
            }
            check((await CallAsync(reviewing.Token, "get_orbis", new { tower = "t1" })).Error == "" && (await CallAsync(readOnly.Token, "search_entries", new { query = "raz" })).Data!.Value.GetProperty("total").GetInt32() == 1,
                "leaving: every connection goes on without a step of anybody, also before the snapshots are made anew");
            var waiting = (await CallAsync(reviewing.Token, "review_message", new { text = "x" })).Error;
            check(waiting.Contains("not_ready: ", StringComparison.Ordinal) && !waiting.Contains(waits, StringComparison.Ordinal), "leaving: the review part of before is gone with the old C");
            link = link with { C = newC };
            check((await PutBytesAsync($"{PartPath(orbis)}?mark=9.9:f1&entries=4", author, Crypto.Seal(oldC, AiAccess.SnapshotAad(orbis), Gzip(new { v = 2 })))).Status == 400, "leaving: under the old C nothing is ever taken again");
            await SnapshotAsync();
            await UploadReviewAsync(2, r1, keys: [(1, r1), (2, r2)]);

            /* Everything they had - k1, r1, the old C - against everything that came later. */
            async Task<byte[]> Stored(string sql) => (byte[])(await ScalarAsync(sql, ("@a", link.Id), ("@l", orbis)))!;
            var later = new List<(byte[] Blob, Aad Label)>
            {
                (await Stored("SELECT review_sealed FROM app.ai_access_part WHERE access_id = @a AND library_id = @l;"), ReviewStore.PartAad(orbis)),
                (await Stored("SELECT review_rests FROM app.ai_access_part WHERE access_id = @a AND library_id = @l;"), Aad.Create("ai", "review_rests", orbis, Field.ReviewPart, 1)),
                (await Stored("SELECT snapshot FROM app.ai_access_part WHERE access_id = @a AND library_id = @l;"), AiAccess.SnapshotAad(orbis)),
                (await Stored("SELECT TOP 1 blob FROM app.ai_access_text WHERE access_id = @a AND library_id = @l;"), AiAccess.TextAad(orbis)),
                (await Stored("SELECT key_sealed FROM app.ai_access WHERE id = @a;"), Aad.Create("ai", "access", link.Id, Field.AiAccessKey, 1)),
                (await Stored("SELECT token_sealed FROM app.ai_access WHERE id = @a;"), Aad.Create("ai", "access", link.Id, Field.AiAccessLink, 1))
            };
            static bool OpensWith(byte[] key, (byte[] Blob, Aad Label) one) { try { Crypto.Open(key, one.Label, one.Blob); return true; } catch (DecryptException) { return false; } }
            check(later.All(one => !new[] { k1, r1, oldC }.Any(key => OpensWith(key, one))) && later.Take(4).All(one => OpensWith(newC, one)), "leaving: with the old area key, the old review key and the old C they open none of it: review part, snapshot, text, the new C, the secret of the link");
            var before = await CountAsync("SELECT COUNT(*) FROM app.ai_access_text WHERE access_id = @a AND SUBSTRING(blob, 5, 16) = @k;", ("@a", link.Id), ("@k", Crypto.KeyId(oldC)));
            check(before == 0, "leaving: a piece of a text that is needed again is sealed anew");
            var said = await CallAsync(reviewing.Token, "review_message", new { text = "Po odejściu" });
            var row = (await GetAsync(Log, author)).List("notes")[0];
            var (id, bytes) = (Guid.Parse(row.GetProperty("id").GetString()!), Base64Url.Decode(row.GetProperty("sealed").GetString()!));
            bool Opens(byte[] key) { try { Crypto.Open(key, ReviewStore.NoteAad(orbis, id), bytes); return true; } catch (DecryptException) { return false; } }
            var sealedKey = Base64Url.Decode((await GetAsync(Log, author)).List("keys").First(k => k.GetProperty("epoch").GetInt32() == 2).GetProperty("sealed").GetString()!);
            bool OldKeyOpens() { try { Crypto.Open(k1, ReviewStore.KeyAad(orbis, 2), sealedKey); return true; } catch (DecryptException) { return false; } }
            check(said.Error == "" && row.GetProperty("epoch").GetInt32() == 2 && Opens(r2) && !Opens(r1) && !OldKeyOpens() && (await GetAsync(Log, writer)).Status == 404, "leaving: who left opens nothing that comes later, with every key they had, and gets nothing");
            var all = (await CallAsync(reviewing.Token, "review_read", new { records = 50 })).Data!.Value;
            check(all.GetProperty("records").GetArrayLength() == await CountAsync("SELECT COUNT(*) FROM app.review_note WHERE library_id = @l;", ("@l", orbis)) && Ok(await HoldAsync(author, "take", 4))
                && !(await CallAsync(reviewing.Token, "review_take", new { action = "take", targets = new[] { "t4" } })).Data!.Value.GetProperty("results")[0].GetProperty("ok").GetBoolean(), "leaving: who stays reads everything, and the slots are still the same");
        }

        /// <summary>A connection whose owner leads no more, and a link that ran out: neither reviews, and the keys go at the next question, whoever asks.</summary>
        private async Task OwnerAsync()
        {
            var second = await AccountAsync("second");
            await MemberAsync(second.Person, area, "admin");
            async Task<((Guid Id, string Secret, byte[] C) Link, (Guid Id, string Token) Connection)> Reviewed(string client)
            {
                var l = await LinkAsync(second, area, orbis);
                await ExecAsync("UPDATE app.ai_access SET epoch = 2 WHERE id = @a;", ("@a", l.Id));
                var c = await ConnectAsync(second, client, (l.Id, l.Secret));
                await PostAsync($"/workspace/ai-connections/{c.Id}/links/{l.Id}/review", second, new { allowed = true });
                return (l, c);
            }
            async Task<int> PartOf(Guid access) => (await PutBytesAsync($"/workspace/area/{area}/ai-access/{access}/part/{orbis}/review?mark={Uri.EscapeDataString($"{await MarkAsync(orbis)}:e2:f1")}", author,
                Crypto.Seal((access == one.Link.Id ? one : two).Link.C, ReviewStore.PartAad(orbis), Gzip(new { v = 1 })))).Status;
            async Task<int> Held(Guid access) => await CountAsync("SELECT COUNT(*) FROM app.ai_access_part WHERE access_id = @a AND (review_sealed IS NOT NULL OR review_mark IS NOT NULL);", ("@a", access));
            one = await Reviewed("Owner");
            two = await Reviewed("Expired");
            check(await PartOf(one.Link.Id) == 200 && await PartOf(two.Link.Id) == 200 && await Held(one.Link.Id) == 1 && await Held(two.Link.Id) == 1, "owner: while they lead, their links review");
            await ExecAsync("UPDATE app.ai_access SET expires_at = DATEADD(minute, -1, SYSDATETIMEOFFSET()) WHERE id = @a;", ("@a", two.Link.Id));
            await ToolsAsync(two.Connection.Token);
            check(await Held(two.Link.Id) == 0 && await Held(one.Link.Id) == 1, "link: run out, the next call of its assistant takes the review keys away, and only these");
            await ExecAsync("UPDATE app.certificate SET revoked_at = SYSDATETIMEOFFSET() WHERE subject_role_id = @who AND scope_id = @area;", ("@who", second.Person), ("@area", area));
            check(await PartOf(one.Link.Id) == 409, "owner: leads no more, nothing is taken in for their connection");
            var listed = (await GetAsync($"/workspace/area/{area}/ai-access", author)).List("accesses").First(a => a.GetProperty("id").GetString() == Ids.ToText(one.Link.Id));
            check(!listed.GetProperty("review").GetBoolean() && await Held(one.Link.Id) == 0 && await Held(link.Id) == 1, "owner: and the keys go when anybody of the area looks at its links; those of the others stay");
        }
        private ((Guid Id, string Secret, byte[] C) Link, (Guid Id, string Token) Connection) one, two;

        /// <summary>One connection over all its collections, not only per collection.</summary>
        private async Task FloodAsync()
        {
            var many = $"SELECT TOP ({ReviewStore.NotesOfConnectionPerDay}) ROW_NUMBER() OVER (ORDER BY (SELECT 1)) AS n FROM sys.all_columns a CROSS JOIN sys.all_columns b";
            await ExecAsync($"INSERT INTO app.review_hold (library_id, slot, id, actor, access_id, connection_id, state, until, created_at, changed_at) SELECT @l, CONVERT(binary(32), HASHBYTES('SHA2_256', CONVERT(varchar(20), n))), NEWID(), 'ai', @a, @c, 'taken', DATEADD(day, 1, SYSDATETIMEOFFSET()), SYSDATETIMEOFFSET(), SYSDATETIMEOFFSET() FROM ({many}) x WHERE n <= {ReviewStore.MaxHoldsOfConnection};",
                ("@l", basis), ("@a", link.Id), ("@c", reviewing.Id));
            var take = await CallAsync(reviewing.Token, "review_take", new { action = "take", targets = new[] { "t1" } });
            check(take.Error == "" && !take.Data!.Value.GetProperty("results")[0].GetProperty("ok").GetBoolean() && take.Data.Value.ToString().Contains("too many", StringComparison.Ordinal), "flooding: what a connection holds elsewhere counts too");
            check(Ok(await HoldAsync(author, "take", 1)), "flooding: people are not shut out by it");
            await ExecAsync($"INSERT INTO app.review_note (id, library_id, epoch, actor, access_id, connection_id, sealed, created_at) SELECT NEWID(), @l, 1, 'ai', @a, @c, @b, SYSDATETIMEOFFSET() FROM ({many}) x;",
                ("@l", basis), ("@a", link.Id), ("@c", reviewing.Id), ("@b", Blob));
            check((await CallAsync(reviewing.Token, "review_message", new { text = "x" })).Error.Contains("too_many: ", StringComparison.Ordinal) && (await NoteAsync(author, r2, 2, Check(Towers(1), "p1"))).Status == 200, "flooding: nor does a connection write more by going on in another collection");
        }

        private async Task ConsentAsync()
        {
            async Task<Guid> GrantAsync()
            {
                var id = Guid.NewGuid();
                await ExecAsync("""
                    INSERT INTO app.ai_oauth_grant (id, client_id, client_name, issuer, redirect_uri, code_challenge, created_at, expires_at)
                    VALUES (@id, 'zz-review', N'Consent', N'http://x', N'http://x/back', 'c', @now, DATEADD(hour, 1, SYSDATETIMEOFFSET()));
                    """, ("@id", id), ("@now", now));
                return id;
            }
            async Task<bool> MayAsync() => (bool)(await ScalarAsync("SELECT TOP 1 l.may_review FROM app.ai_mcp_link l JOIN app.ai_mcp_connection c ON c.id = l.connection_id WHERE c.client_name = N'Consent' AND c.account_id = @a ORDER BY c.created_at DESC;", ("@a", author.Account)))!;
            var without = await PostAsync("/oauth/approve", author, new { grant = (await GrantAsync()).ToString(), secrets = new[] { link.Secret } });
            var first = await MayAsync();
            var with = await PostAsync("/oauth/approve", author, new { grant = (await GrantAsync()).ToString(), secrets = new[] { link.Secret }, review = new[] { link.Secret } });
            check(without.Status == 200 && !first && with.Status == 200 && await MayAsync(), "consent: the right is given only with its own tick");
            await ExecAsync("DELETE FROM app.ai_oauth_grant WHERE client_id = 'zz-review';");

            var add = $"/workspace/ai-connections/{readOnly.Id}/links";
            await PostAsync(add, author, new { secret = link.Secret });
            var kept = (bool)(await ScalarAsync("SELECT may_review FROM app.ai_mcp_link WHERE connection_id = @c;", ("@c", readOnly.Id)))!;
            await PostAsync(add, author, new { secret = link.Secret, mayReview = true });
            check(!kept && (bool)(await ScalarAsync("SELECT may_review FROM app.ai_mcp_link WHERE connection_id = @c;", ("@c", readOnly.Id)))!, "adding an area: the right only when it is asked for");
        }

        private async Task EndAsync()
        {
            async Task<int> Rows() => await CountAsync("SELECT (SELECT COUNT(*) FROM app.review_note WHERE library_id = @l) + (SELECT COUNT(*) FROM app.review_key WHERE library_id = @l) + (SELECT COUNT(*) FROM app.review_hold WHERE library_id = @l);", ("@l", orbis));
            var refused = false;
            try { await ExecAsync(Source("Sql/down/0168_review_log_down.sql")); } catch (SqlException e) { refused = e.Message.Contains("0168 down", StringComparison.Ordinal); }
            check(refused && await Rows() > 5, "down: refuses while there are records");
            check((await SendAsync(HttpMethod.Delete, $"/workspace/library/{orbis}", author)).Status == 200 && await Rows() == 0, "end: keys, records and reservations go with their collection");
        }
    }
}
