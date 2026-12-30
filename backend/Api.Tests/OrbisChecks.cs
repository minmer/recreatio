using System.Diagnostics;
using System.Net;
using System.Net.Http.Json;
using System.Reflection;
using System.Runtime.CompilerServices;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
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
/// 2026-12-29 (0167) — THE LAYERS OF ORBIS WORLDS (documentation/orbis/ARCHITECTURE.md §3–5; <c>Library.Orbis.cs</c>).
///
/// <para><b>Without a database:</b> the kind, that nothing moves, what the scripts may use, which files a removal may name, that AI links do not know the kind.</para>
///
/// <para>
/// <b>With a database</b> (<see cref="Phase0Db"/>, never production): the real routes over HTTP. Before the migration (the answer of
/// <c>features</c>, a refusal instead of a 500); several layers in one area; rights; a stale version writes nothing; what a visitor of a public
/// layer gets, and that nothing in it says that something lies on it; files, one and many; answers of a member, of a learner who is no member,
/// of a seat and of a link; AI links; the end of a layer and of its area. Rows are named <c>zz-orbis</c> and go at the end.
/// </para>
/// </summary>
internal static class OrbisChecks
{
    public static async Task RunAsync(Action<bool, string> given)
    {
        var count = 0;
        void check(bool ok, string what) { given(ok, what); count++; }

        Pure(check);
        Rule(check);

        var connection = Phase0Db.Connection("OrbisChecks");
        if (connection is null) { Console.WriteLine($"OrbisChecks: {count} checks passed (no database)."); return; }

        var before = Environment.GetEnvironmentVariable("API_CONNECTION");
        Environment.SetEnvironmentVariable("API_CONNECTION", connection);
        var folder = Path.Combine(Path.GetTempPath(), $"zz-orbis-{Guid.NewGuid():N}");
        await using var scenario = new Scenario(connection, folder, check);
        try { await scenario.RunAsync(); }
        finally
        {
            await scenario.CleanAsync();
            Environment.SetEnvironmentVariable("API_CONNECTION", before);
            try { Directory.Delete(folder, true); } catch (IOException) { } catch (UnauthorizedAccessException) { }
        }
        Console.WriteLine($"OrbisChecks: {count} checks passed (with database).");
    }

    /* -- the sources ------------------------------------------------------------------------------------------------------ */

    private static string Source(string path, [CallerFilePath] string here = "") =>
        File.ReadAllText(Path.Combine(Path.GetDirectoryName(here)!, "..", "Api", path));

    /// <summary>The script without its comments.</summary>
    private static string Statements(string path) => Regex.Replace(Source(path), @"/\*.*?\*/", "", RegexOptions.Singleline);

    /// <summary>Newer than SQL Server 2014 (production): a LocalDB would take them, so only this finds them.</summary>
    private static readonly string[] TooNew =
    [
        "STRING_AGG", "STRING_SPLIT", "OPENJSON", "JSON_VALUE", "JSON_QUERY", "JSON_MODIFY", "FOR JSON", "ISJSON", "TRIM(", "TRANSLATE(", "CONCAT_WS", "CREATE OR ALTER",
        "SESSION_CONTEXT", "DATEDIFF_BIG", "AT TIME ZONE", "COMPRESS(", "GREATEST(", "LEAST(", "GENERATE_SERIES", "APPROX_COUNT"
    ];

    private static void Pure(Action<bool, string> check)
    {
        check(Library.LibraryKind("orbis") == "orbis", "kind: the service knows orbis");
        check(new[] { "books", "knowledge", "writing", "liturgy", "notes", "studio", "orbis" }.All(k => !Library.MayMove("orbis", k, true) && !Library.MayMove(k, "orbis", true)
            && !Library.MayMove("orbis", k, false) && !Library.MayMove(k, "orbis", false)), "moving: nothing goes into a layer or out of it, not even into another layer");
        check(Library.AllowsOrbis("([kind]=N'studio' OR [kind]=N'orbis')") && !Library.AllowsOrbis("([kind]=N'studio' OR [kind]=N'books')") && !Library.AllowsOrbis(null),
            "features: yes only when the constraint names the kind");

        string One() => Guid.NewGuid().ToString();
        var twice = One();
        check(Library.ReadFileIds([twice, twice, One()]) is { Count: 2 } && Library.ReadFileIds(null) is null && Library.ReadFileIds([]) is null && Library.ReadFileIds([One(), "x"]) is null
            && Library.ReadFileIds([.. Enumerable.Range(0, 500).Select(_ => One())]) is { Count: 500 } && Library.ReadFileIds([.. Enumerable.Range(0, 501).Select(_ => One())]) is null,
            "removing files: 1 to 500 readable ids, each once");

        foreach (var path in new[] { "Sql/0167_orbis.sql", "Sql/down/0167_orbis_down.sql" })
        {
            var sql = Statements(path).ToUpperInvariant();
            var found = TooNew.Where(sql.Contains).ToList();
            check(found.Count == 0 && !Regex.IsMatch(sql, @"DROP\s+(CONSTRAINT|TABLE|INDEX|COLUMN)\s+IF\s+EXISTS"), $"{path}: nothing newer than SQL Server 2012 {string.Join(", ", found)}");
        }
        check(!Statements("Sql/0167_orbis.sql").Contains("CREATE ", StringComparison.OrdinalIgnoreCase), "0167: no index, so several layers per area");
        /* 2026-12-29 (0168) — a link may name a layer; the kinds a link can hold stand in ONE closed list, Orbis only after the migration. */
        var ai = Source("Library/AiAccess.cs");
        check(ai.Split("kind IN ({await PartKindsAsync(connection, tx, ct)})").Length == 4 && ai.Split("kind IN (").Length == 4
            && ai.Contains("\"N'books', N'writing', N'knowledge', N'liturgy', N'studio'\" + (await Schema.ReviewAsync(connection, ct, tx) ? \", N'orbis'\" : \"\")", StringComparison.Ordinal),
            "AI: every list of an area's collections names its kinds, from one closed list (a new kind does not slip in)");
    }

    /// <summary>2026-12-30 — which layers a link or a place opens (Library.OrbisGate.cs), without a database.</summary>
    private static void Rule(Action<bool, string> check)
    {
        Guid klass = Guid.NewGuid(), home = Guid.NewGuid(), world = Guid.NewGuid(), layer = Guid.NewGuid(), other = Guid.NewGuid(), pupils = Guid.NewGuid(), friends = Guid.NewGuid();
        string World(Guid id) => $"world-{Ids.ToText(id)}";
        string Layer(Guid top, Guid low) => $"layer-{Ids.ToText(top)}-{Ids.ToText(low)}";
        var keys = new (Guid, string, Guid?)[] { (klass, World(world), null), (klass, Layer(world, layer), null), (klass, Layer(other, other), null), (klass, "layer-x", null), (klass, "layer-" + new string('z', 73), null) };
        var attached = Library.ReadAttached(keys);
        check(attached.Count == 2 && attached.Contains(new(klass, world)) && attached.Contains(new(klass, layer, true)), "attached: a world and the layers said to lie beneath it; a layer of a world that is not attached, or an unreadable line, says nothing");
        check(Library.ReadAttached([(klass, "base", world), (home, $"base-{Ids.ToText(other)}", other), (home, "world-x", null)]).Count == 2, "attached: the bases of a class or course count too");

        var classes = new HashSet<Guid> { klass };
        Library.Way[] pupil = [new(pupils, klass, false), new(pupils, home, false)];
        bool Opens(Library.Way[] ways, Guid library, Guid at, bool open = false) => Library.OpensLayer(ways, attached, classes, library, at, open);
        check(Opens(pupil, world, home) && Opens(pupil, layer, home) && !Opens(pupil, other, home), "rule: a class opens what is attached to it and what lies beneath, nothing else of that area");
        check(!Opens(pupil, other, klass) && !Opens([new(null, klass, false)], other, klass), "rule: also in its own area only what is attached");
        check(Opens([new(friends, home, false)], other, home), "rule: a link of the group itself opens the layers of the group");
        check(Opens([.. pupil, new(friends, home, false)], other, home), "rule: both ways together open both");
        check(Opens([.. pupil, new(friends, home, true)], other, home), "rule: who writes in an area reads all of it");
        check(!Opens([new(friends, klass, false)], world, home) && Opens([new(friends, klass, false)], world, home, true) && !Opens([new(friends, klass, false)], other, home, true),
            "rule: attaching gives nothing in an area the role does not reach, unless everybody reads the world");
        check(!Opens([], world, home, true), "rule: nobody, nothing");
        check(!Library.OpensLayer(pupil, [], classes, world, home, false) && Library.OpensLayer(pupil, [], new HashSet<Guid>(), world, home, false), "rule: nothing attached any more, the role of a class still in the other area: closed; roles of two ordinary groups read both");
    }

    private static string PathOf(string path, [CallerFilePath] string here = "") => Path.Combine(Path.GetDirectoryName(here)!, "..", "Api", path);

    /* -- with a database -------------------------------------------------------------------------------------------------- */

    private sealed record Actor(Guid Account, Guid Root, Guid Person, string Secret);

    private sealed record Reply(HttpStatusCode Code, byte[] Bytes)
    {
        public int Status => (int)Code;
        public string Body => Encoding.UTF8.GetString(Bytes);
        public JsonElement Json => JsonDocument.Parse(Bytes).RootElement;
        public string? Verdict => Json.TryGetProperty("verdict", out var v) ? v.GetString() : null;
        public List<JsonElement> List(string name) => [.. Json.GetProperty(name).EnumerateArray()];
        public bool Names(Guid id) => Body.Contains(Ids.ToText(id), StringComparison.OrdinalIgnoreCase);
    }

    private sealed class Scenario(string connectionString, string folder, Action<bool, string> check) : IAsyncDisposable
    {
        private static readonly byte[] Blob = [1, 2, 3, 4, 5, 6, 7, 8];
        private readonly DateTimeOffset now = DateTimeOffset.UtcNow;
        private readonly string stamp = Guid.NewGuid().ToString("N")[..8];
        private readonly List<Guid> areas = [];
        private WebApplication? app;
        private HttpClient? http;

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
            var root = await RoleAsync("account");
            var person = await RoleAsync("person");
            var account = Guid.NewGuid();
            var secret = Token.NewSecret();
            await ExecAsync("""
                INSERT INTO app.account (id, login_id, password_salt, login_salt, login_verifier, master_key_sealed, created_at, person_role_id)
                VALUES (@id, @login, @b, @b, @b, @b, @now, @root);
                INSERT INTO app.session (id, account_id, token_sha256, created_at, expires_at) VALUES (NEWID(), @id, @hash, @now, DATEADD(hour, 2, @now));
                INSERT INTO app.role_edge (id, from_role_id, to_role_id, signer_role_id, signature, created_at, edge_kind) VALUES (NEWID(), @root, @person, @root, @b, @now, N'holds');
                INSERT INTO app.key_grant (id, role_id, key_kind, key_ref, sealed_blob, granted_by_role_id, created_at) VALUES (NEWID(), @root, N'role', @person, @b, @root, @now);
                """, ("@id", account), ("@login", $"zz-orbis-{name}-{stamp}"), ("@b", Blob), ("@now", now), ("@root", root), ("@person", person), ("@hash", Token.HashSecret(secret)));
            return new Actor(account, root, person, secret);
        }

        private async Task<Guid> AreaAsync(string name, Guid? personal = null)
        {
            var id = Guid.NewGuid();
            await ExecAsync("""
                INSERT INTO app.area (id, name, current_epoch, created_at, personal_role_id) VALUES (@id, @name, 1, @now, @personal);
                INSERT INTO app.area_epoch (area_id, epoch, reason, created_at) VALUES (@id, 1, N'initial', @now);
                """, ("@id", id), ("@name", $"zz-orbis {name} {stamp}"), ("@now", now), ("@personal", personal));
            areas.Add(id);
            return id;
        }

        private Task MemberAsync(Guid role, Guid area, string capability) => ExecAsync("""
            INSERT INTO app.certificate (id, subject_role_id, scope_kind, scope_id, capability, issued_by_role_id, signature, issued_at, expires_at)
            VALUES (NEWID(), @role, N'area', @area, @cap, @role, @b, @now, DATEADD(day, 700, @now));
            INSERT INTO app.key_grant (id, role_id, key_kind, key_ref, key_epoch, sealed_blob, granted_by_role_id, created_at)
            VALUES (NEWID(), @role, N'epoch', @area, 1, @b, @role, @now);
            """, ("@role", role), ("@area", area), ("@cap", capability), ("@b", Blob), ("@now", now));

        private Task OpenAreaAsync(Guid area, bool open) => ExecAsync(
            "UPDATE app.area SET public_level = @level WHERE id = @a; UPDATE app.area_epoch SET key_public = @key WHERE area_id = @a;",
            ("@a", area), ("@level", open ? "read" : "none"), ("@key", open ? RandomNumberGenerator.GetBytes(32) : System.Data.SqlTypes.SqlBinary.Null));

        private static string Sealed(int size = 96) => Base64Url.Encode(RandomNumberGenerator.GetBytes(size));

        private async Task StartAsync()
        {
            var builder = WebApplication.CreateBuilder(new WebApplicationOptions { Args = [] });
            builder.Logging.ClearProviders();
            builder.WebHost.UseKestrel().UseUrls("http://127.0.0.1:0");
            builder.Configuration.AddInMemoryCollection(new Dictionary<string, string?> { ["Cogita:FileDirectory"] = folder });
            builder.Services.AddSignalR();
            builder.Services.AddSingleton(new Db(new ConfigurationBuilder().Build()));
            app = builder.Build();
            app.UseMiddleware<ApiErrorMiddleware>();
            Library.Map(app);
            Cogita.Map(app);
            AiAccess.Map(app);
            await app.StartAsync();
            http = new HttpClient(new HttpClientHandler { UseCookies = false }) { BaseAddress = new Uri(app.Urls.Single()) };
        }

        public async ValueTask DisposeAsync()
        {
            http?.Dispose();
            if (app is not null) await app.DisposeAsync();
        }

        private async Task<Reply> SendAsync(HttpMethod method, string path, Actor? who, HttpContent? content = null, string? link = null)
        {
            using var request = new HttpRequestMessage(method, path) { Content = content };
            if (who is not null) request.Headers.Add("Cookie", $"{Auth.Cookie}={who.Secret}");
            if (link is not null) request.Headers.Add("X-Recreatio-Links", link);
            using var response = await http!.SendAsync(request);
            return new Reply(response.StatusCode, await response.Content.ReadAsByteArrayAsync());
        }

        private Task<Reply> GetAsync(string path, Actor? who, string? link = null) => SendAsync(HttpMethod.Get, path, who, link: link);
        private Task<Reply> PostAsync(string path, Actor? who, object body, string? link = null) => SendAsync(HttpMethod.Post, path, who, JsonContent.Create(body), link);

        private static object Row(Guid id, string kind, int version = 0) => new { entryId = id.ToString(), kind, epoch = 1, @sealed = Sealed(), version };

        private Task<Reply> SaveAsync(Actor who, Guid library, params object[] rows) => PostAsync($"/workspace/library/{library}/entries/save", who, new { entries = rows });

        private async Task<(Reply Reply, Guid Id)> CreateAsync(Actor who, Guid area, string kind = "orbis")
        {
            var id = Guid.NewGuid();
            return (await PostAsync("/workspace/libraries", who, new { libraryId = id.ToString(), areaId = area.ToString(), epoch = 1, nameSealed = Base64Url.Encode(Blob), kind }), id);
        }

        private async Task<Guid> MadeAsync(Actor who, Guid area, string kind = "orbis")
        {
            var (reply, id) = await CreateAsync(who, area, kind);
            if (reply.Status != 200) throw new InvalidOperationException($"setup: no collection {kind}: {reply.Status} {reply.Body}");
            return id;
        }

        private async Task<(Guid Id, byte[] Bytes)> FileAsync(Actor who, Guid library)
        {
            var id = Guid.NewGuid();
            var bytes = RandomNumberGenerator.GetBytes(200);
            var content = new ByteArrayContent(bytes);
            content.Headers.ContentType = new("application/octet-stream");
            var reply = await SendAsync(HttpMethod.Put, $"/workspace/library/{library}/file/{id}?epoch=1", who, content);
            if (reply.Status != 200) throw new InvalidOperationException($"setup: no file: {reply.Status} {reply.Body}");
            return (id, bytes);
        }

        private static object Answers(Guid library, Guid area, Guid? person) => new
        {
            batches = new[]
            {
                new
                {
                    batchId = Guid.NewGuid().ToString(), libraryId = library.ToString(), areaId = area.ToString(), kind = "answers", holderRoleId = person?.ToString(),
                    @sealed = Sealed(), keyForHolder = Sealed()
                }
            }
        };

        /// <summary>What a visitor is given, without the clock.</summary>
        private async Task<string> VisitAsync(Guid library, string query = "")
        {
            var reply = await GetAsync($"/library/{library}/open{query}", null);
            return $"{reply.Status} {Regex.Replace(reply.Body, "\"now\":\"[^\"]*\"", "")}";
        }

        public async Task CleanAsync()
        {
            foreach (var area in areas)
                await ExecAsync("""
                    SELECT id INTO #l FROM app.library WHERE area_id = @area;
                    DELETE FROM app.ai_access_part WHERE access_id IN (SELECT id FROM app.ai_access WHERE area_id = @area);
                    DELETE FROM app.ai_access WHERE area_id = @area;
                    DELETE FROM app.learn_batch WHERE library_id IN (SELECT id FROM #l) OR area_id = @area;
                    DELETE FROM app.learn_due WHERE library_id IN (SELECT id FROM #l) OR holder_access_id IN (SELECT id FROM app.access WHERE area_id = @area);
                    DELETE FROM app.library_file WHERE library_id IN (SELECT id FROM #l);
                    DELETE v FROM app.library_entry_version v JOIN app.library_entry e ON e.id = v.entry_id WHERE e.library_id IN (SELECT id FROM #l);
                    DELETE FROM app.library_entry WHERE library_id IN (SELECT id FROM #l);
                    DELETE FROM app.library WHERE area_id = @area;
                    DELETE FROM app.area_import_key WHERE area_id = @area;
                    DELETE FROM app.area_profile WHERE area_id = @area;
                    DELETE r FROM app.access_role r JOIN app.access a ON a.id = r.access_id WHERE a.area_id = @area;
                    DELETE g FROM app.access_grant g JOIN app.access a ON a.id = g.access_id WHERE a.area_id = @area;
                    DELETE FROM app.access WHERE area_id = @area;
                    """, ("@area", area));
        }

        /* -- the checks --------------------------------------------------------------------------------------------------- */

        public async Task RunAsync()
        {
            await StartAsync();
            var author = await AccountAsync("author");
            var friend = await AccountAsync("friend");
            var learner = await AccountAsync("learner");
            var below = await AreaAsync("base");
            var above = await AreaAsync("upper");
            var own = await AreaAsync("own", learner.Person);
            await MemberAsync(author.Person, below, "admin");
            await MemberAsync(author.Person, above, "admin");
            await MemberAsync(friend.Person, above, "read");
            await MemberAsync(learner.Person, own, "write");
            await OpenAreaAsync(below, true);

            await BeforeMigrationAsync(author, below);
            var features = await GetAsync("/workspace/library/features", null);
            check(features.Status == 200 && features.Json.GetProperty("orbis").GetBoolean() && features.Json.EnumerateObject().All(p => p.Name is "orbis" or "review"), "features: said without an account, and nothing else");

            var ground = await LayersAsync(author, friend, learner, below, above);
            await VisitorAsync(author, friend, learner, ground.Base, ground.Upper, below);
            await FilesAsync(author, friend, learner, ground.Base, ground.Upper);
            await AnswersAsync(author, friend, learner, ground.Base, ground.Upper, below, above, own);
            await MovesAsync(author, ground.Base, ground.Second, below);
            await DoorsAsync(author);
            await AiAsync(author, below, ground.Base);
            await EndAsync(author, learner, ground.Base, ground.Second, ground.Upper, above, own);
        }

        /// <summary>The service is there, 0167 is not: with the scripts themselves, and only on a database without a layer.</summary>
        private async Task BeforeMigrationAsync(Actor author, Guid area)
        {
            if (await CountAsync("SELECT COUNT(*) FROM app.library WHERE kind = N'orbis';") > 0)
            {
                Console.WriteLine("OrbisChecks: this database holds layers — the checks before the migration are left out.");
                return;
            }
            var remembered = typeof(Library).Assembly.GetType("Api.Schema")!.GetField("orbis", BindingFlags.NonPublic | BindingFlags.Static)!;
            const string definition = "SELECT definition FROM sys.check_constraints WHERE name = 'ck_library_kind' AND parent_object_id = OBJECT_ID('app.library');";
            var with = (string)(await ScalarAsync(definition))!;
            try
            {
                await ExecAsync(Source("Sql/down/0167_orbis_down.sql"));
                remembered.SetValue(null, false);
                check((await GetAsync("/workspace/library/features", null)).Body.Contains("\"orbis\":false", StringComparison.Ordinal), "before 0167: features says no");
                var (refused, id) = await CreateAsync(author, area);
                check(refused.Status == 409 && refused.Verdict == "migration" && refused.Json.GetProperty("error").GetString()!.Contains("0167", StringComparison.Ordinal)
                    && await CountAsync("SELECT COUNT(*) FROM app.library WHERE id = @id;", ("@id", id)) == 0, "before 0167: a layer is refused with words, not with a 500, and nothing is there");
                var other = await CreateAsync(author, area, "knowledge");
                check(other.Reply.Status == 200, "before 0167: the other kinds are made as before");
            }
            finally
            {
                await ExecAsync(Source("Sql/0167_orbis.sql").Replace("\nGO", "\n", StringComparison.Ordinal));
            }
            check((await GetAsync("/workspace/library/features", null)).Body.Contains("\"orbis\":true", StringComparison.Ordinal), "after 0167: features says yes at the next question, without a restart");
            await ExecAsync(Source("Sql/0167_orbis.sql").Replace("\nGO", "\n", StringComparison.Ordinal));
            check((string)(await ScalarAsync(definition))! == with, "0167: down and up again gives the same constraint, once more changes nothing");
        }

        private readonly Guid world = Guid.NewGuid(), region = Guid.NewGuid(), chunk = Guid.NewGuid(), import = Guid.NewGuid();
        private readonly Guid upperWorld = Guid.NewGuid(), over = Guid.NewGuid(), upperImport = Guid.NewGuid();

        private async Task<(Guid Base, Guid Second, Guid Upper)> LayersAsync(Actor author, Actor friend, Actor learner, Guid below, Guid above)
        {
            var first = await MadeAsync(author, below);
            var second = await MadeAsync(author, below);
            check(await CountAsync("SELECT COUNT(*) FROM app.library WHERE area_id = @a AND kind = N'orbis' AND area_rule_at IS NOT NULL;", ("@a", below)) == 2, "layers: several in one area, each follows the area at once");
            check((await CreateAsync(friend, above)).Reply is { Status: 403 } no && no.Body.Contains("Orbis", StringComparison.Ordinal) && (await CreateAsync(learner, above)).Reply.Status == 403,
                "layers: made only by who writes in the area");

            var saved = await SaveAsync(author, first, Row(world, "orbis-world"), Row(region, "orbis-region"), Row(chunk, "orbis-chunk"), Row(import, "orbis-import"));
            check(saved.Status == 200, $"entries: the index of a layer in one save {(saved.Status == 200 ? "" : saved.Body)}");
            async Task<string> StateAsync() => string.Join(" ", new object?[]
            {
                await ScalarAsync("SELECT COUNT(*) FROM app.library_entry WHERE library_id = @l;", ("@l", first)),
                await ScalarAsync("SELECT CHECKSUM_AGG(CHECKSUM(id, kind, version, HASHBYTES('SHA1', CONVERT(varbinary(8000), sealed)), CONVERT(nvarchar(40), updated_at, 127), CONVERT(nvarchar(40), deleted_at, 127))) FROM app.library_entry WHERE library_id = @l;", ("@l", first)),
                await ScalarAsync("SELECT COUNT(*) FROM app.library_entry_version v JOIN app.library_entry e ON e.id = v.entry_id WHERE e.library_id = @l;", ("@l", first))
            });
            check((await SaveAsync(author, first, Row(chunk, "orbis-chunk", 1))).Status == 200, "entries: a change at the version seen");
            var state = await StateAsync();
            var stale = await PostAsync($"/workspace/library/{first}/entries/save", author, new
            {
                entries = new[] { Row(Guid.NewGuid(), "orbis-region"), Row(world, "orbis-world", 1), Row(chunk, "orbis-chunk", 1) },
                remove = new[] { new { entryId = region.ToString(), version = 1 } }
            });
            check(stale.Status == 409 && stale.List("problems").Count == 1 && await StateAsync() == state, "entries: one stale version, and nothing of the whole save is written");
            return (first, second, await MadeAsync(author, above));
        }

        private async Task VisitorAsync(Actor author, Actor friend, Actor learner, Guid ground, Guid upper, Guid below)
        {
            var since = Uri.EscapeDataString(now.AddMinutes(-5).ToString("O"));
            var before = (await VisitAsync(ground), await VisitAsync(ground, $"?since={since}"), await VisitAsync(ground, "?paged=1&light=1"));

            check((await SaveAsync(author, upper, Row(upperWorld, "orbis-world"), Row(over, "orbis-region"), Row(upperImport, "orbis-import"))).Status == 200, "upper layer: saved");
            check((await SaveAsync(author, upper, Row(over, "orbis-region", 1))).Status == 200, "upper layer: changed");
            var upperFile = await FileAsync(author, upper);
            check((await PostAsync("/workspace/learn/batches", author, Answers(upper, await OwnerAreaAsync(upper), author.Person))).Status == 200, "upper layer: somebody has learned in it");

            var open = await GetAsync($"/library/{ground}/open", null);
            check(open.Status == 200 && open.List("entries").Count == 3 && open.Names(world) && open.Names(region) && open.Names(chunk) && open.List("entries").All(e => e.GetProperty("sealed").GetString() is not null),
                "visitor: a layer in a public area is public like a library, index and all");
            check(before == (await VisitAsync(ground), await VisitAsync(ground, $"?since={since}"), await VisitAsync(ground, "?paged=1&light=1")),
                "visitor: with a layer on it the base answers the very same, whole, as changes and in pages");
            check(!open.Names(upper) && !open.Names(upperWorld) && !open.Names(over) && !open.Names(upperFile.Id), "visitor: no id of the upper layer in what the base gives");

            check(!open.Names(import), "import records: not in the whole");
            var byId = await GetAsync($"/library/{ground}/open?ids={import},{world}", null);
            check(byId.Status == 200 && byId.List("entries").Count == 1 && !byId.Names(import), "import records: not by id");
            check((await SaveAsync(author, ground, Row(import, "orbis-import", 1))).Status == 200, "import records: changed");
            check(!(await VisitAsync(ground, $"?since={since}")).Contains(Ids.ToText(import), StringComparison.OrdinalIgnoreCase), "import records: not in the changes");
            var later = Guid.NewGuid();
            check((await SaveAsync(author, ground, Row(later, "orbis-import"))).Status == 200
                && (await PostAsync($"/workspace/library/{ground}/entries/remove", author, new { ids = new[] { later.ToString() } })).Status == 200
                && !(await VisitAsync(ground, $"?since={since}")).Contains(Ids.ToText(later), StringComparison.OrdinalIgnoreCase), "import records: a removed one leaves no mark for a visitor");
            check((await GetAsync($"/workspace/library/{ground}/entries", author)).Names(import), "import records: a member reads them");

            var asked = $"/library/where?ids={world},{import},{upperWorld},{upperImport}";
            var nobody = await GetAsync(asked, null);
            check(nobody.List("found").Count == 1 && nobody.Names(world) && nobody.Names(ground) && !nobody.Names(upper), "where: a visitor finds the entry of the public layer, not its import record, and not the upper one");
            check((await GetAsync(asked, learner)).List("found").Count == 1, "where: nor does somebody with an account who is no member");
            check((await GetAsync(asked, author)).List("found").Count == 4, "where: a member finds all of them");

            foreach (var who in new[] { null, learner })
                check((await GetAsync($"/library/{upper}/open", who)).Status == 404 && (await GetAsync($"/library/{upper}/file/{upperFile.Id}/sealed", who)).Status == 404
                    && (await GetAsync($"/library/{ground}/file/{upperFile.Id}/sealed", who)).Status == 404, "upper layer in a closed area: not there for others, nor its files");
            check((await GetAsync($"/workspace/library/{upper}/entries", learner)).Status == 404 && !(await GetAsync("/workspace/libraries", learner)).Names(upper), "upper layer: not listed and not read by a stranger");
            var listed = (await GetAsync("/workspace/libraries", friend)).List("libraries");
            check(listed.Count == 1 && listed[0].GetProperty("kind").GetString() == "orbis" && !listed[0].GetProperty("writes").GetBoolean() && (await GetAsync($"/workspace/library/{upper}/entries", friend)).List("entries").Count == 3,
                "upper layer: a reader of its area gets it, without the right to write");
            check((await SaveAsync(friend, upper, Row(Guid.NewGuid(), "orbis-region"))).Status == 403, "upper layer: a reader does not write");

            await OpenAreaAsync(below, false);
            check((await GetAsync($"/library/{ground}/open", null)).Status == 404, "visitor: a closed area closes its layer");
            await OpenAreaAsync(below, true);
        }

        private async Task<Guid> OwnerAreaAsync(Guid library) => (Guid)(await ScalarAsync("SELECT area_id FROM app.library WHERE id = @l;", ("@l", library)))!;

        private async Task FilesAsync(Actor author, Actor friend, Actor learner, Guid ground, Guid upper)
        {
            var pack = await FileAsync(author, ground);
            var closed = await FileAsync(author, upper);
            var read = await GetAsync($"/library/{ground}/file/{pack.Id}/sealed", null);
            check(read.Status == 200 && read.Bytes.AsSpan().SequenceEqual(pack.Bytes), "files: a visitor of a public layer gets a pack, sealed as it was stored");
            check((await GetAsync($"/workspace/library/{upper}/file/{closed.Id}", friend)).Bytes.AsSpan().SequenceEqual(closed.Bytes) && (await GetAsync($"/workspace/library/{upper}/file/{closed.Id}", learner)).Status == 404,
                "files: of a closed layer only for who reads its area");

            /* As an import leaves them: 500 old packs, their rows and their files on the disk. */
            var old = Enumerable.Range(0, 498).Select(_ => Guid.NewGuid()).ToList();
            await ExecAsync(string.Join("\n", old.Select(f => $"INSERT INTO app.library_file (id, library_id, epoch, size, created_at) VALUES ('{f}', @l, 1, 8, @now);")), ("@l", ground), ("@now", now));
            string OnDisk(Guid library, Guid file) => Path.Combine(folder, library.ToString("N"), file.ToString("N") + ".sealed");
            foreach (var f in old) await File.WriteAllBytesAsync(OnDisk(ground, f), Blob);
            var path = $"/workspace/library/{ground}/files/remove";
            object Of(IEnumerable<Guid> ids) => new { ids = ids.Select(i => i.ToString()).ToList() };
            check((await PostAsync(path, null, Of(old))).Status == 401 && (await PostAsync(path, learner, Of(old))).Status == 404
                && (await PostAsync($"/workspace/library/{upper}/files/remove", friend, Of([closed.Id]))).Status == 403, "files, many: only for who may write there");
            check((await PostAsync(path, author, Of([.. old, .. Enumerable.Range(0, 3).Select(_ => Guid.NewGuid())]))).Status == 400 && (await PostAsync(path, author, Of([]))).Status == 400
                && (await PostAsync(path, author, new { ids = new[] { "x" } })).Status == 400, "files, many: from 1 to 500 ids");
            check(await CountAsync("SELECT COUNT(*) FROM app.library_file WHERE library_id = @l;", ("@l", ground)) == 499, "files, many: the refusals removed nothing");

            var clock = Stopwatch.StartNew();
            var removed = await PostAsync(path, author, Of([.. old, Guid.NewGuid(), closed.Id]));
            clock.Stop();
            check(removed.Status == 200 && removed.Json.GetProperty("deleted").GetInt32() == 498, "files, many: 498 in one request; an unknown id and one of another collection are passed over");
            check(await CountAsync("SELECT COUNT(*) FROM app.library_file WHERE library_id = @l;", ("@l", ground)) == 1 && old.All(f => !File.Exists(OnDisk(ground, f)))
                && File.Exists(OnDisk(ground, pack.Id)) && File.Exists(OnDisk(upper, closed.Id)), "files, many: rows and disk are clean, everything not named stays");
            check((await PostAsync(path, author, Of(old))).Json.GetProperty("deleted").GetInt32() == 0, "files, many: a second try is no mistake");
            Console.WriteLine($"OrbisChecks: 498 files removed in {clock.ElapsedMilliseconds} ms.");
        }

        private async Task AnswersAsync(Actor author, Actor friend, Actor learner, Guid ground, Guid upper, Guid below, Guid above, Guid own)
        {
            const string path = "/workspace/learn/batches";
            check((await PostAsync(path, friend, Answers(upper, above, friend.Person))).Status == 200, "answers: a member, into the area of the layer");
            check((await PostAsync(path, learner, Answers(ground, own, learner.Person))).Status == 200, "answers: a learner of a public layer who is no member, into an area of their own");
            var mine = await GetAsync($"{path}?libraryId={ground}", learner);
            check(mine.List("batches").Count == 1 && mine.List("batches")[0].GetProperty("areaId").GetString() == Ids.ToText(own), "answers: and gets them back");
            var due = new { libraryId = ground.ToString(), holderRoleId = learner.Person.ToString(), dueAt = now.AddDays(1), dueCount = 3 };
            check((await PostAsync("/workspace/learn/due", learner, due)).Status == 200, "answers: the next date too");
            check((await PostAsync(path, learner, Answers(ground, below, learner.Person))) is { Status: 403, Verdict: "area" }, "answers: never into the area of the base, which the learner does not read as a member");
            check((await PostAsync(path, learner, Answers(upper, own, learner.Person))).Status == 404
                && (await PostAsync("/workspace/learn/due", learner, new { libraryId = upper.ToString(), holderRoleId = learner.Person.ToString(), dueCount = 1 })).Status == 404, "answers: a closed layer is not there for a stranger");
            check((await PostAsync(path, learner, Answers(ground, own, friend.Person))).Status == 403, "answers: only for a person of one's own");
            check((await PostAsync(path, null, Answers(ground, own, learner.Person))).Status == 401, "answers: without an account they stay on the device");

            var old = await MadeAsync(author, below, "knowledge");
            check((await PostAsync(path, learner, Answers(old, own, learner.Person))).Status == 404, "answers: for a knowledge base nothing has changed");
            await OpenAreaAsync(below, false);
            check((await PostAsync(path, learner, Answers(ground, own, learner.Person))).Status == 404, "answers: once the area is closed, no longer");
            await OpenAreaAsync(below, true);

            var author_ = await GetAsync($"/workspace/learn/library/{ground}/areas", author);
            var kept = await GetAsync($"/workspace/learn/area/{below}/batches", author);
            check(author_.Status == 200 && author_.List("areas").Count == 0 && author_.Json.GetProperty("hiddenLearners").GetInt32() == 0 && kept.List("batches").Count == 0,
                "answers: the author of the base learns nothing about who learns, nor that something lies on it");

            /* A seat (a person without an account): in the area of the upper layer. */
            var seat = Guid.NewGuid();
            var token = Token.NewSecret();
            await ExecAsync("""
                INSERT INTO app.access (id, area_id, token_sha256, seat_key_sealed, epoch, created_at, seat_key_for_area, origin, status) VALUES (@id, @area, @tok, @b, 1, @now, @b, N'office', N'active');
                INSERT INTO app.access_grant (access_id, area_id, sealed_blob, epoch, created_at) VALUES (@id, @area, @b, 1, @now);
                """, ("@id", seat), ("@area", above), ("@tok", SHA256.HashData(Encoding.UTF8.GetBytes(token))), ("@b", Blob), ("@now", now));
            check((await GetAsync($"/seat/{token}/library/{upper}", null)) is { Status: 200 } row && row.Json.GetProperty("kind").GetString() == "orbis"
                && (await GetAsync($"/seat/{token}/library/{upper}/entries", null)).List("entries").Count == 3, "seat: reads the layer of its area");
            check((await PostAsync($"/seat/{token}/learn/batches", null, Answers(upper, above, null))).Status == 200 && (await PostAsync($"/seat/{token}/learn/batches", null, Answers(ground, above, null))).Status == 200,
                "seat: stores its answers to the upper layer and to the public base, in its own area");
            check((await GetAsync($"/seat/{token}/learn/batches", null)).List("batches").Count == 2, "seat: and gets them back");

            /* A link: a role that reads the area of the upper layer, held by whoever has the secret. */
            var role = await RoleAsync("role");
            await MemberAsync(role, above, "read");
            var proof = RandomNumberGenerator.GetBytes(32);
            await ExecAsync("""
                INSERT INTO app.invitation (id, role_id, token_sha256, sealed_role_key, created_by_role_id, created_at, expires_at, purpose, max_uses)
                VALUES (NEWID(), @role, @tok, @b, @role, @now, DATEADD(day, 30, @now), N'area-link', 1000);
                """, ("@role", role), ("@tok", SHA256.HashData(proof)), ("@b", Blob), ("@now", now));
            var link = Base64Url.Encode(proof);
            check((await GetAsync("/workspace/libraries", null, link)).Names(upper) && (await GetAsync($"/workspace/library/{upper}/entries", null, link)).Status == 200, "link: lists and reads the layer");
            check((await PostAsync(path, null, Answers(upper, above, friend.Person), link)).Status == 401, "link: without an account its answers stay on the device, as today");
        }

        private async Task MovesAsync(Actor author, Guid ground, Guid second, Guid below)
        {
            var knowledge = await MadeAsync(author, below, "knowledge");
            foreach (var to in new[] { second, knowledge })
            {
                var one = await PostAsync($"/workspace/library/{ground}/entry/{region}/move", author, new { toLibrary = to.ToString(), kind = "orbis-region", epoch = 1, @sealed = Sealed(), version = 1 });
                var many = await PostAsync("/workspace/library/move-together", author, new { moves = new[] { new { entryId = region.ToString(), from = ground.ToString(), to = to.ToString(), version = 1 } } });
                check(one.Status == 400 && many.Status == 400, "moving: refused, one entry and many, into another layer and into a knowledge base");
            }
            check(await CountAsync("SELECT COUNT(*) FROM app.library_entry WHERE id = @e AND library_id = @l AND version = 1;", ("@e", region), ("@l", ground)) == 1, "moving: the entry is where it was");
        }

        /// <summary>A place in a group: its own area, and what its role holds (0091).</summary>
        private async Task<string> PlaceAsync(Guid area, Guid? role)
        {
            var seat = Guid.NewGuid();
            var token = Token.NewSecret();
            await ExecAsync("""
                INSERT INTO app.access (id, area_id, token_sha256, seat_key_sealed, epoch, created_at, seat_key_for_area, origin, status) VALUES (@id, @area, @tok, @b, 1, @now, @b, N'office', N'active');
                INSERT INTO app.access_grant (access_id, area_id, sealed_blob, epoch, created_at) VALUES (@id, @area, @b, 1, @now);
                IF @role IS NOT NULL INSERT INTO app.access_role (access_id, role_id, key_sealed, granted_at) VALUES (@id, @role, @b, @now);
                """, ("@id", seat), ("@area", area), ("@role", (object?)role ?? System.Data.SqlTypes.SqlGuid.Null), ("@tok", SHA256.HashData(Encoding.UTF8.GetBytes(token))), ("@b", Blob), ("@now", now));
            return token;
        }

        private async Task<string> LinkAsync(Guid role)
        {
            var proof = RandomNumberGenerator.GetBytes(32);
            await ExecAsync("""
                INSERT INTO app.invitation (id, role_id, token_sha256, sealed_role_key, created_by_role_id, created_at, expires_at, purpose, max_uses)
                VALUES (NEWID(), @role, @tok, @b, @role, @now, DATEADD(day, 30, @now), N'area-link', 1000);
                """, ("@role", role), ("@tok", SHA256.HashData(proof)), ("@b", Blob), ("@now", now));
            return Base64Url.Encode(proof);
        }

        private Task RememberAsync(Guid klass, string key, Guid? library) => ExecAsync(
            "INSERT INTO app.area_import_key (area_id, item_kind, item_key, ref_id, ref_text, updated_at) VALUES (@a, N'library', @k, @r, NULL, @now);",
            ("@a", klass), ("@k", key), ("@r", (object?)library ?? System.Data.SqlTypes.SqlGuid.Null), ("@now", now));

        private sealed record World(Guid Id, Guid Entry, Guid File);
        private async Task<World> WorldAsync(Actor who, Guid area)
        {
            var id = await MadeAsync(who, area);
            var entry = Guid.NewGuid();
            if ((await SaveAsync(who, id, Row(entry, "orbis-world"))).Status != 200) throw new InvalidOperationException("setup: no world entry");
            if ((await SaveAsync(who, id, Row(entry, "orbis-world", 1))).Status != 200) throw new InvalidOperationException("setup: no second version");
            return new World(id, entry, (await FileAsync(who, id)).Id);
        }

        /// <summary>Every way into a world without an account, asked directly: what opens (a report is let through, only nobody here takes it: 409). <paramref name="token"/> a place, <paramref name="link"/> a held link.</summary>
        private async Task<List<string>> OpenAsync(World world, Guid stores, string? token, string? link)
        {
            var open = new List<string>();
            async Task Ask(string name, Task<Reply> asked) { var got = await asked; if (got.Status == 200 || (name == "report" && got.Status == 409)) open.Add(name); else if (got.Status is not (404 or 401)) open.Add($"{name}:{got.Status}"); }
            var one = new { ids = new[] { world.Entry.ToString() } };
            var way = token is null ? "/workspace" : $"/seat/{token}";
            await Ask("entries", GetAsync($"{way}/library/{world.Id}/entries", null, link));
            await Ask("light", GetAsync($"{way}/library/{world.Id}/entries?light=1&ids={world.Entry}", null, link));
            await Ask("pick", PostAsync($"{way}/library/{world.Id}/entries/pick", null, one, link));
            await Ask("file", GetAsync($"{way}/library/{world.Id}/file/{world.File}", null, link));
            await Ask("report", PostAsync($"{way}/learn/library/{world.Id}/report", null, new { batchId = Guid.NewGuid().ToString(), kind = "flags", @sealed = Sealed(), keyForArea = Sealed() }, link));
            if ((await GetAsync($"{way}/libraries", null, link)).Names(world.Id)) open.Add("list");
            if (token is not null)
            {
                await Ask("row", GetAsync($"{way}/library/{world.Id}", null));
                await Ask("answers", PostAsync($"{way}/learn/batches", null, Answers(world.Id, stores, null)));
                await Ask("due", PostAsync($"{way}/learn/due", null, new { libraryId = world.Id.ToString(), dueAt = now.AddDays(1), dueCount = 1 }));
            }
            else
            {
                await Ask("files", GetAsync($"{way}/library/{world.Id}/files", null, link));
                await Ask("versions", GetAsync($"{way}/library/{world.Id}/entry/{world.Entry}/versions", null, link));
                await Ask("version", GetAsync($"{way}/library/{world.Id}/entry/{world.Entry}/version/1", null, link));
                if ((await GetAsync($"/library/where?ids={world.Entry}", null, link)).Names(world.Id)) open.Add("where");
            }
            return open;
        }

        private static readonly string[] AllOfPlace = ["entries", "light", "pick", "file", "report", "list", "row", "answers", "due"];
        private static readonly string[] AllOfLink = ["entries", "light", "pick", "file", "report", "list", "files", "versions", "version", "where"];

        /// <summary>2026-12-30 (D91) — A LINK OR A PLACE OPENS ONLY THE WORLDS IT WAS MADE FOR: a class with an attached world, its layer, and others around it.</summary>
        private async Task DoorsAsync(Actor author)
        {
            var home = await AreaAsync("worlds");
            var klass = await AreaAsync("class");
            var far = await AreaAsync("elsewhere");
            foreach (var area in new[] { home, klass, far }) await MemberAsync(author.Person, area, "admin");
            World attached = await WorldAsync(author, home), layer = await WorldAsync(author, home), beside = await WorldAsync(author, home), draft = await WorldAsync(author, klass), foreign = await WorldAsync(author, far);
            var earlier = await MadeAsync(author, home, "knowledge");

            /* As the console of a teacher does it: the pupils' role reads the class and the area of the world; the code gives this role. */
            var pupils = await RoleAsync("group");
            await MemberAsync(pupils, klass, "read");
            await MemberAsync(pupils, home, "read");
            var code = await RoleAsync("role");
            await ExecAsync("INSERT INTO app.role_edge (id, from_role_id, to_role_id, signer_role_id, signature, created_at, edge_kind) VALUES (NEWID(), @a, @b, @a, @s, @now, N'holds');",
                ("@a", code), ("@b", pupils), ("@s", Blob), ("@now", now));
            var place = await PlaceAsync(klass, code);
            var link = await LinkAsync(code);
            async Task<string> Place(World w) => string.Join(",", await OpenAsync(w, klass, place, null));
            async Task<string> Link(World w) => string.Join(",", await OpenAsync(w, klass, null, link));
            string whole = string.Join(",", AllOfPlace), wholeLink = string.Join(",", AllOfLink);

            await RememberAsync(klass, $"base-{Ids.ToText(earlier)}", earlier);
            check(await Place(attached) == "" && await Link(attached) == "" && await Place(beside) == "" && await Link(beside) == "",
                "class: only an earlier world is attached, so no world of Orbis opens, neither by a place nor by the code");
            check((await GetAsync($"/seat/{place}/library/{earlier}", null)).Status == 200 && (await GetAsync($"/workspace/library/{earlier}/entries", null, link)).Status == 200, "class: the earlier world opens as before");

            await RememberAsync(klass, $"world-{Ids.ToText(attached.Id)}", null);
            await RememberAsync(klass, $"layer-{Ids.ToText(attached.Id)}-{Ids.ToText(layer.Id)}", null);
            var got = await Place(attached);
            check(got == whole, $"class: the attached world opens for a place, with every way it needs ({got})");
            got = await Link(attached);
            check(got == wholeLink, $"class: and for the code alone, to read ({got})");
            check(await Place(layer) == whole && await Link(layer) == wholeLink, "class: the layer beneath it too");
            check((await GetAsync($"/seat/{place}/libraries", null)).List("libraries").Where(l => l.GetProperty("kind").GetString() == "orbis").Select(l => (l.GetProperty("libraryId").GetString(), l.GetProperty("beneath").GetBoolean())).ToHashSet()
                .SetEquals([(Ids.ToText(attached.Id), false), (Ids.ToText(layer.Id), true)]), "class: the list of a place names the world to learn, and says which layer only lies beneath it");
            foreach (var (world, what) in new[] { (beside, "another world of the same area"), (draft, "a world in the class's own area that nobody attached"), (foreign, "a world of another group") })
            {
                got = $"{await Place(world)}|{await Link(world)}";
                check(got == "|", $"class: {what} opens by no way ({got})");
            }
            check((await GetAsync($"/seat/{place}/library/{foreign.Id}", null)).Body == (await GetAsync($"/seat/{place}/library/{Guid.NewGuid()}", null)).Body
                && (await GetAsync($"/seat/{place}/library/{beside.Id}", null)).Body == (await GetAsync($"/seat/{place}/library/{Guid.NewGuid()}", null)).Body
                && (await GetAsync($"/workspace/library/{beside.Id}/entries", null, link)).Body == (await GetAsync($"/workspace/library/{Guid.NewGuid()}/entries", null, link)).Body
                && (await GetAsync($"/library/{beside.Id}/open", null)).Body == (await GetAsync($"/library/{Guid.NewGuid()}/open", null)).Body, "closed: the same answer as for a world that does not exist");

            /* The answers of a place come back to it, and only to it. */
            var second = await PlaceAsync(klass, code);
            check((await GetAsync($"/seat/{place}/learn/batches?libraryId={attached.Id}", null)).List("batches").Count == 1 && (await GetAsync($"/seat/{second}/learn/batches", null)).List("batches").Count == 0,
                "class: two pupils of one class do not see each other's answers");

            /* A link of the group of the worlds itself, and one that belongs to both. */
            var friends = await RoleAsync("role");
            await MemberAsync(friends, home, "read");
            var ours = await LinkAsync(friends);
            check(string.Join(",", await OpenAsync(beside, home, null, ours)) == wholeLink && (await OpenAsync(draft, home, null, ours)).Count == 0 && (await OpenAsync(foreign, home, null, ours)).Count == 0,
                "link of a group: the worlds of this group, not those of a class or of another group");
            check(string.Join(",", await OpenAsync(beside, home, null, $"{link},{ours}")) == wholeLink, "two links in one browser: each opens its own");

            /* The account is as before. */
            var pupil = await AccountAsync("pupil");
            await ExecAsync("INSERT INTO app.role_edge (id, from_role_id, to_role_id, signer_role_id, signature, created_at, edge_kind) VALUES (NEWID(), @a, @b, @a, @s, @now, N'holds');",
                ("@a", pupil.Person), ("@b", pupils), ("@s", Blob), ("@now", now));
            check((await GetAsync("/workspace/libraries", pupil)).Names(beside.Id) && (await GetAsync($"/workspace/library/{beside.Id}/entries", pupil)).Status == 200, "account: reads the areas its roles read, as before");

            /* A world for everybody, attached: the area of the world never lets the pupils in. */
            await OpenAreaAsync(far, true);
            var visitors = await Place(foreign);
            check(visitors == "report,answers,due", $"public world, not attached: a place may learn with it, but it is not one of its own ({visitors})");
            await RememberAsync(klass, $"world-{Ids.ToText(foreign.Id)}", null);
            visitors = await Place(foreign);
            check(visitors == "report,list,row,answers,due", $"public world, attached: it is one of the class's; its content comes by the way for everybody ({visitors})");
            await OpenAreaAsync(far, false);
            check(await Place(foreign) == "", "public world, attached and closed again: nothing opens any more");

            /* Taken off the class: closed at once, the layer with it. */
            await ExecAsync("DELETE FROM app.area_import_key WHERE area_id = @a AND item_key = @k;", ("@a", klass), ("@k", $"world-{Ids.ToText(attached.Id)}"));
            check(await Place(attached) == "" && await Place(layer) == "" && await Link(attached) == "", "taken off the class: the world and its layer are closed at once");
            check((await GetAsync($"/seat/{place}/learn/batches?libraryId={attached.Id}", null)).List("batches").Count == 1, "… and what the pupil learned stays theirs");
            await ExecAsync("DELETE FROM app.area_import_key WHERE area_id = @a;", ("@a", klass));
            await ExecAsync("INSERT INTO app.area_profile (area_id, kind, created_at, updated_at) VALUES (@a, N'class', @now, @now);", ("@a", klass), ("@now", now));
            check(await Place(attached) == "" && await Link(beside) == "" && await Place(draft) == "", "a class with nothing attached any more: its role stands in the other area, and opens nothing there");
        }

        private async Task AiAsync(Actor author, Guid below, Guid ground)
        {
            var access = Guid.NewGuid();
            await ExecAsync("""
                INSERT INTO app.ai_access (id, area_id, account_id, token_sha256, created_at, expires_at, uses, whole_area, key_wrapped, key_id, epoch, key_sealed, token_sealed)
                VALUES (@id, @area, @account, @hash, @now, DATEADD(day, 30, @now), 0, 1, @b, @key, 1, @b, @b);
                """, ("@id", access), ("@area", below), ("@account", author.Account), ("@hash", RandomNumberGenerator.GetBytes(32)), ("@now", now), ("@b", new byte[64]), ("@key", RandomNumberGenerator.GetBytes(16)));
            /* 2026-12-29 (0168) — "the whole area" means its layers too, the later ones as well; a link never reaches into another area. */
            var bases = await CountAsync("SELECT COUNT(*) FROM app.library WHERE area_id = @a AND kind IN (N'knowledge', N'orbis');", ("@a", below));
            var listed = await GetAsync($"/workspace/area/{below}/ai-access", author);
            check(bases > 1 && listed.Status == 200 && await CountAsync("SELECT COUNT(*) FROM app.ai_access_part WHERE access_id = @a;", ("@a", access)) == bases,
                "AI: a link that follows its area takes its knowledge bases and its layers");
            var layers = "SELECT COUNT(*) FROM app.ai_access_part p JOIN app.library l ON l.id = p.library_id WHERE p.access_id = @a AND l.kind = N'orbis';";
            var had = await CountAsync(layers, ("@a", access));
            await MadeAsync(author, below);
            check(await CountAsync(layers, ("@a", access)) == had + 1, "AI: also a layer made later");
            var named = Guid.NewGuid();
            var asked = await PostAsync($"/workspace/area/{below}/ai-access", author, new { id = named.ToString(), libraries = new[] { ground.ToString() }, days = 30 });
            check((asked.Status == 200) == (await CountAsync("SELECT COUNT(*) FROM app.library WHERE id = @l AND area_id = @a;", ("@l", ground), ("@a", below)) == 1)
                && await CountAsync("SELECT COUNT(*) FROM app.ai_access_part p JOIN app.library l ON l.id = p.library_id JOIN app.ai_access a ON a.id = p.access_id WHERE a.area_id <> l.area_id;") == 0,
                $"AI: a link names layers of its own area only ({asked.Status})");
        }

        private async Task EndAsync(Actor author, Actor learner, Guid ground, Guid second, Guid upper, Guid above, Guid own)
        {
            var mine = await RolesAsync(author);
            await using (var c = new SqlConnection(connectionString))
            {
                await c.OpenAsync();
                var plan = await AreaDeletion.PreviewOfAsync(c, mine, above, default);
                check(plan is not null && plan.Counts["orbis"] == 1 && plan.Counts["libraries"] == 0 && plan.Counts["knowledgeBases"] == 0 && plan.Counts["entries"] == 3 && plan.Counts["files"] == 2,
                    "end of an area: the layer is counted as a layer, not as a library");
            }
            var seen = await VisitAsync(ground);
            await using (var c = new SqlConnection(connectionString))
            {
                await c.OpenAsync();
                await using var tx = (SqlTransaction)await c.BeginTransactionAsync();
                await AreaPurge.PrepareAsync(c, tx, default);
                await using (var dead = new SqlCommand("INSERT INTO #dead (id) VALUES (@a);", c, tx)) { dead.Parameters.AddWithValue("@a", above); await dead.ExecuteNonQueryAsync(); }
                var left = new AreaPurge.Leftovers();
                await AreaPurge.AreasAsync(c, tx, now, left, default);
                await tx.CommitAsync();
                check(left.Libraries.Contains(upper), "end of an area: the folder of the layer's files goes after it (the same way as with a deleted account)");
            }
            check(await CountAsync("""
                SELECT (SELECT COUNT(*) FROM app.library WHERE id = @l) + (SELECT COUNT(*) FROM app.library_entry WHERE library_id = @l) + (SELECT COUNT(*) FROM app.library_file WHERE library_id = @l)
                     + (SELECT COUNT(*) FROM app.library_entry_version WHERE entry_id IN (@w, @o, @i)) + (SELECT COUNT(*) FROM app.learn_batch WHERE library_id = @l);
                """, ("@l", upper), ("@w", upperWorld), ("@o", over), ("@i", upperImport)) == 0, "end of an area: nothing of the layer is left");
            check(await VisitAsync(ground) == seen, "end of an area: the base below is untouched");

            check((await SendAsync(HttpMethod.Delete, $"/workspace/library/{second}", learner)).Status == 404 && (await SendAsync(HttpMethod.Delete, $"/workspace/library/{second}", author)).Status == 200
                && await CountAsync("SELECT COUNT(*) FROM app.library WHERE id IN (@a, @b);", ("@a", ground), ("@b", second)) == 1, "end of a layer: only by who writes there, and only this one");
            check((await GetAsync($"/workspace/learn/batches?libraryId={ground}", learner)).List("batches").Count == 1 && own != Guid.Empty, "end of a layer: the learner's answers to the other one stay");
        }

        private async Task<List<Guid>> RolesAsync(Actor who)
        {
            await using var c = new SqlConnection(connectionString);
            await c.OpenAsync();
            return [.. (await Workspace.RolesOfAsync(c, who.Account, default)).Select(r => r.Id)];
        }
    }
}
